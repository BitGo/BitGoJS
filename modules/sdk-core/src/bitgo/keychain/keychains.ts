import { TssSettings, type KeyBulkUpdateBody, KeyBulkUpdateResponse } from '@bitgo/public-types';
import assert from 'assert';
import * as _ from 'lodash';
import * as common from '../../common';
import { IBaseCoin, KeychainsTriplet, KeyPair } from '../baseCoin';
import { BitGoBase } from '../bitgoBase';
import {
  ApiResponseError,
  IncorrectPasswordError,
  MissingEncryptedKeychainError,
  SafeMpcCeremonyUnsupportedError,
} from '../errors';
import {
  decodeEd25519StrKeyPublicKey,
  encodeDerivableEd25519Pub,
  generateEd25519ChainCode,
  isValidEd25519StrKeyPublicKey,
} from '@bitgo/sdk-lib-safes';
import { decodeOrElse, ECDSAUtils, EDDSAUtils, generateRandomPassword, RequestTracer } from '../utils';
import {
  AddKeychainOptions,
  ApiKeyShare,
  ChangedKeychains,
  CreateBackupOptions,
  CreateBitGoOptions,
  CreateMpcOptions,
  DecryptedRetrofitPayload,
  GetKeychainOptions,
  GetKeysForSigningOptions,
  GetDecryptedRetrofitKeysWithPasswordOptions,
  IKeychains,
  Keychain,
  ListKeychainOptions,
  ListKeychainsResult,
  RecreateMpcOptions,
  RetrofitMpcWithPasswordOptions,
  RotateKeychainOptions,
  UpdatePasswordOptions,
  UpdateSingleKeychainPasswordOptions,
  KeyEncryptionUpgradeFailureReason,
  KeyEncryptionUpgradeResult,
  KeyEncryptionUpgradeSkipReason,
  UpgradeKeychainEncryptionOptions,
} from './iKeychains';
import { BitGoKeyFromOvcShares, BitGoToOvcJSON, OvcToBitGoJSON } from './ovcJsonCodec';
import { EncryptionVersion, IEncryptionSession } from '../../api';

const debug = require('debug')('bitgo:v2:keychains');

/** Server-side transaction budget for one bulk key update: each write is sub-KB, so hundreds of
 * envelopes fit in one Mongo transaction. Only batches past this size are chunked, at the cost
 * of all-or-nothing across chunks. */
const BULK_KEY_UPDATE_BATCH_SIZE = 500;

/** An upgradeEncryption request whose keychain id and v1 envelope have already been validated. */
type ValidatedKeyEncryptionUpgrade = UpgradeKeychainEncryptionOptions & { keyId: string; oldEncryptedPrv: string };

export class Keychains implements IKeychains {
  private readonly bitgo: BitGoBase;
  private readonly baseCoin: IBaseCoin;
  /**
   * Pending upgradeEncryption outcomes on this instance, by keychain id. A call for a key that is
   * already being upgraded shares the pending outcome instead of starting a second write.
   */
  private readonly upgradesInFlight = new Map<string, Promise<KeyEncryptionUpgradeResult>>();

  constructor(bitgo: BitGoBase, baseCoin: IBaseCoin) {
    this.bitgo = bitgo;
    this.baseCoin = baseCoin;
  }

  /**
   * Get a keychain by ID
   * @param params
   * @param params.id
   * @param params.xpub (optional)
   * @param params.ethAddress (optional)
   * @param params.reqId (optional)
   */
  async get(params: GetKeychainOptions): Promise<Keychain> {
    common.validateParams(params, [], ['xpub', 'ethAddress']);

    if (_.isUndefined(params.id)) {
      throw new Error('id must be defined');
    }

    const id = params.id;
    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }
    return await this.bitgo.get(this.baseCoin.url('/key/' + encodeURIComponent(id))).result();
  }

  /**
   * list the users keychains
   * @param params
   * @param params.limit - Max number of results in a single call.
   * @param params.prevId - Continue iterating (provided by nextBatchPrevId in the previous list)
   * @param params.safeId - Optional safe id; scopes the listing to the safe's keys (requires safe
   *   admin). The result set is coin-independent — the same safe yields the same keys through any
   *   coin's keychains().
   * @returns {*}
   */
  async list(params: ListKeychainOptions = {}): Promise<ListKeychainsResult> {
    const queryObject: any = {};

    if (!_.isUndefined(params.limit)) {
      if (!_.isNumber(params.limit)) {
        throw new Error('invalid limit argument, expecting number');
      }
      queryObject.limit = params.limit;
    }
    if (!_.isUndefined(params.prevId)) {
      if (!_.isString(params.prevId)) {
        throw new Error('invalid prevId argument, expecting string');
      }
      queryObject.prevId = params.prevId;
    }
    if (!_.isUndefined(params.safeId)) {
      if (!_.isString(params.safeId)) {
        throw new Error('invalid safeId argument, expecting string');
      }
      queryObject.safeId = params.safeId;
    }
    if (!_.isUndefined(params.envelopeOnly)) {
      if (!_.isBoolean(params.envelopeOnly)) {
        throw new Error('invalid envelopeOnly argument, expecting boolean');
      }
      if (params.envelopeOnly) {
        queryObject.envelopeOnly = 'true';
      }
    }

    return this.bitgo.get(this.baseCoin.url('/key')).query(queryObject).result();
  }

  /**
   * Change the decryption password for keychains. One method, two modes — the optional `safeId`
   * parameter flips BOTH the error philosophy and the persistence story, so pick the mode
   * deliberately:
   *
   * **Legacy mode (no `safeId`)** — login-password sync. Walks all keychains associated with the
   * user for this coin, decrypts each one with `oldPassword` and re-encrypts it with
   * `newPassword`, silently skipping keychains that fail to decrypt (e.g. wallets that never
   * matched the login password). Persists NOTHING: the returned `changedKeys` map
   * (`{ xpub|keyId → newEncryptedPrv }`) is the caller's job to persist.
   *
   * **Safe mode (`safeId` present)** — safe passphrase rotation. Requires safe admin. Walks the
   * safe's keychains (all slots plus every minted MPC wallet's user key; keychains without an
   * `encryptedPrv` are skipped), decrypts every envelope with `oldPassword` BEFORE any write and
   * fails fast with `IncorrectPasswordError` on the first undecryptable one — so a wrong
   * passphrase results in zero writes instead of a half-rotated safe. Re-encrypts through a
   * single shared encryption session (one Argon2 for the whole fan-out) and persists everything
   * atomically server-side via the coinless batch endpoint `PUT /api/v2/key/bulk`, per-key
   * compare-and-swap against the old envelope (a stale envelope — e.g. after an in-flight mint —
   * is rejected with a 409 naming the key; within one batch the write is all-or-nothing, so
   * re-running the rotation recovers). Batches past {@link BULK_KEY_UPDATE_BATCH_SIZE} items are
   * chunked and each chunk commits independently: a failure after an earlier chunk has committed
   * leaves mixed old/new envelopes that a re-run with the old passphrase cannot recover from.
   * Resolves with the batch response, NOT a `changedKeys` map. In this mode envelopes are
   * emitted at the shared session's version (`encryptionVersion`, default v2), not
   * per-keychain source versions; when both `encryptionSession` and `encryptionVersion` are
   * supplied, the provided session wins and `encryptionVersion` is ignored.
   *
   * Keychains that cannot be decrypted with `oldPassword` are silently skipped
   * (absent from the result): wrong password, a different passphrase, or
   * corrupt input. An empty result is not an error.
   *
   * @param params
   * @param params.oldPassword - The old password used for encrypting the key
   * @param params.newPassword - The new password to be used for encrypting the key
   * @param params.safeId - Optional safe id; switches to safe mode (see above)
   * @returns legacy mode: changedKeys Object - e.g.:
   *  {
   *    xpub1: encryptedPrv,
   *    ...
   *  }
   * @returns safe mode: the batch response, one `{ keyId, updated }` item per rotated key
   */
  async updatePassword(params: UpdatePasswordOptions & { safeId: string }): Promise<KeyBulkUpdateResponse>;
  async updatePassword(params: UpdatePasswordOptions): Promise<ChangedKeychains>;
  async updatePassword(params: UpdatePasswordOptions): Promise<ChangedKeychains | KeyBulkUpdateResponse> {
    common.validateParams(params, ['oldPassword', 'newPassword'], ['safeId']);
    common.validateYieldEvery(params.yieldEvery);
    if (!_.isUndefined(params.safeId)) {
      return this.updateSafePassword(params as UpdatePasswordOptions & { safeId: string });
    }
    const changedKeys: ChangedKeychains = {};
    let total: number | undefined;
    const notifyProgress = (status: 'updated' | 'skipped', currentKeychainId?: string) => {
      if (!_.isFunction(params.progressCallback)) {
        return;
      }
      try {
        params.progressCallback({ status, currentKeychainId, total });
      } catch (e) {
        // ignore observer exceptions so a throwing callback never affects rotation results
      }
    };
    const observationId = (key: Keychain): string | undefined =>
      key.type === 'tss' || Keychains.isMultiUserKey(key) ? key.id : key.pub;
    // The prefetch runs while the previous page's crypto is still awaited; attach a no-op
    // catch immediately so a rejected fetch cannot become an unhandled rejection before
    // the next iteration awaits it (Node's default handler would kill the process).
    const startFetch = (prevId?: string): Promise<ListKeychainsResult> => {
      const fetch = this.list({ limit: 500, envelopeOnly: true, ...(prevId ? { prevId } : {}) });
      fetch.catch(_.noop);
      return fetch;
    };
    let pendingFetch: Promise<ListKeychainsResult> | undefined = startFetch();
    // Opt-in cooperative-yielding boundary: every `yieldEvery` listed keychain records —
    // updated, skipped, and missing-envelope alike — yields to a new macrotask so the host
    // event loop can process I/O, worker messages, or repaints between bounded stretches of
    // keychain crypto. `undefined` preserves the existing behavior exactly (no timer is ever
    // allocated and no await is inserted).
    let processedRecords = 0;
    while (pendingFetch !== undefined) {
      const result: ListKeychainsResult = await pendingFetch;
      if (total === undefined && result.totalCount !== undefined) {
        total = result.totalCount;
      }
      // Pipeline: start the next page's fetch while this page's re-encryption runs.
      // Page N's records are all processed before page N+1's, so progress-event order
      // stays deterministic. Last page → no prefetch.
      pendingFetch = result.nextBatchPrevId ? startFetch(result.nextBatchPrevId) : undefined;
      for (const key of result.keys) {
        const oldEncryptedPrv = key.encryptedPrv;
        if (_.isUndefined(oldEncryptedPrv)) {
          // Every listed record reports an outcome, so `completed` reaches the server's
          // `totalCount` on any account composition.
          // A record with no serialized material is reported as skipped rather than
          // silently dropped — it is counted by the list total, and the walk still
          // leaves it untouched (no re-encryption, no entry in the changedKeys map).
          notifyProgress('skipped', observationId(key));
        } else {
          try {
            const updatedKeychain = await this.updateSingleKeychainPassword({
              keychain: key,
              oldPassword: params.oldPassword,
              newPassword: params.newPassword,
              encryptionVersion: params.encryptionVersion,
              encryptionSession: params.encryptionSession,
            });
            if (updatedKeychain.encryptedPrv) {
              // Both TSS and multi-user-ofc keys have multiple public keys in their key document and thus need to use objectID
              const changedKeyIdentifier =
                updatedKeychain.type === 'tss' || Keychains.isMultiUserKey(updatedKeychain)
                  ? updatedKeychain.id
                  : updatedKeychain.pub;
              if (changedKeyIdentifier) {
                changedKeys[changedKeyIdentifier] = updatedKeychain.encryptedPrv;
                notifyProgress('updated', changedKeyIdentifier);
              } else {
                notifyProgress('skipped', observationId(key));
              }
            } else {
              notifyProgress('skipped', observationId(key));
            }
          } catch (e) {
            // A decrypt failure is usually not a wrong password — the keychain may be
            // encrypted under a different passphrase. updateSingleKeychainPassword wraps
            // such failures as 'failed to update keychain password: ...'; rethrow the rest.
            if (
              !e.message.includes('private key is incorrect') &&
              !e.message.includes('failed to update keychain password')
            ) {
              throw e;
            }
            notifyProgress('skipped', observationId(key));
          }
        }
        processedRecords++;
        if (params.yieldEvery !== undefined && processedRecords % params.yieldEvery === 0) {
          await common.yieldToEventLoop();
        }
      }
    }
    return changedKeys;
  }

  /**
   * Safe-mode implementation of {@link Keychains.updatePassword} (`params.safeId` present).
   *
   * Walks the safe's keychains page by page (`GET /:coin/key?safeId=...`), decrypts every
   * envelope with the old password as it goes (the fail-fast preflight — the first
   * undecryptable envelope aborts with zero writes, so old and new envelopes can never be
   * mixed by a half-rotation), re-encrypts through one shared encryption session, and persists
   * the whole fan-out through the coinless batch endpoint (chunked past
   * {@link BULK_KEY_UPDATE_BATCH_SIZE} items; each chunk commits independently, so a mid-chunk
   * failure leaves mixed old/new envelopes that re-running the walk with the old passphrase
   * cannot recover — callers must resume deliberately).
   */
  private async updateSafePassword(params: UpdatePasswordOptions & { safeId: string }): Promise<KeyBulkUpdateResponse> {
    const updates: KeyBulkUpdateBody['updates'] = [];
    let session: IEncryptionSession | undefined;
    let ownSession = false;
    try {
      let prevId: string | undefined;
      let keysLeft = true;
      // Opt-in cooperative-yielding boundary, same contract as the legacy loop: every
      // `yieldEvery` listed records (including missing-envelope records that are skipped
      // without re-encryption) yields to a new macrotask. Safe mode remains progress-silent,
      // but the boundary still applies so the opt-in option is never silently ignored here.
      // `undefined` preserves the existing behavior exactly.
      let processedRecords = 0;
      while (keysLeft) {
        const result: ListKeychainsResult = await this.list({ limit: 500, prevId, safeId: params.safeId });
        for (const key of result.keys) {
          const oldEncryptedPrv = key.encryptedPrv;
          if (!_.isUndefined(oldEncryptedPrv)) {
            // One session (one Argon2 run) is shared across the whole fan-out; created lazily so
            // a safe with nothing to rotate pays no KDF.
            if (!session) {
              session =
                params.encryptionSession ??
                (await this.bitgo.createEncryptionSession(params.newPassword, params.encryptionVersion));
              ownSession = !params.encryptionSession;
            }
            let decryptedPrv: string;
            try {
              decryptedPrv = await this.bitgo.decrypt({ input: oldEncryptedPrv, password: params.oldPassword });
            } catch (e) {
              // Deliberate divergence from the legacy path's skip-and-continue: a key that no
              // longer decrypts with the old passphrase would silently split the passphrase space
              // if left behind.
              const errorDetail = e instanceof Error ? e.message : String(e);
              throw new IncorrectPasswordError(
                `failed to decrypt keychain ${key.id} with the old passphrase: ${errorDetail}`
              );
            }
            updates.push({
              keyId: key.id,
              encryptedPrv: await session.encrypt(decryptedPrv),
              // Compare-and-swap against the exact envelope we decrypted, so an in-flight mint
              // racing the rotation is detected instead of silently mixing envelopes.
              expectedOldEncryptedPrv: oldEncryptedPrv,
            });
          }
          // Public-only multisig children and MPC child backup/bitgo placeholders carry no
          // user-held envelope — nothing to rotate, but they still count toward the yield
          // boundary so the loop's spacing is a function of listed records, not outcomes.
          processedRecords++;
          if (params.yieldEvery !== undefined && processedRecords % params.yieldEvery === 0) {
            await common.yieldToEventLoop();
          }
        }
        if (result.nextBatchPrevId) {
          prevId = result.nextBatchPrevId;
        } else {
          keysLeft = false;
        }
      }

      if (updates.length === 0) {
        return { updates: [] };
      }

      const responses: KeyBulkUpdateResponse[] = [];
      for (const chunk of _.chunk(updates, BULK_KEY_UPDATE_BATCH_SIZE)) {
        const response = await this.bitgo.put(this.bitgo.url('/key/bulk', 2)).send({ updates: chunk }).result();
        // Validate the wire contract instead of trusting whatever shape the transport hands back.
        responses.push(
          decodeOrElse(KeyBulkUpdateResponse.name, KeyBulkUpdateResponse, response, (errors) => {
            throw new Error(`invalid key bulk update response: ${errors}`);
          })
        );
      }
      return { updates: responses.flatMap((response) => response.updates) };
    } finally {
      if (ownSession) {
        session?.destroy();
      }
    }
  }

  /**
   * Determine the encryption version of a ciphertext by inspecting its "v" field.
   *   - v1 (SJCL / PBKDF2-SHA256 + AES-256-CCM): "v" absent or explicitly 1
   *   - v2 (Argon2id + AES-256-GCM): "v" === 2
   * Throws on unrecognized values so callers cannot silently mis-handle unknown envelopes.
   */
  getEncryptionVersion(ciphertext: string): EncryptionVersion {
    let envelope: { v?: unknown };
    try {
      envelope = JSON.parse(ciphertext);
    } catch (e) {
      throw new Error(`Failed to parse ciphertext envelope: ${(e as Error).message}`);
    }
    if (envelope.v === 2) {
      return 2;
    }
    if (envelope.v === undefined || envelope.v === 1) {
      return 1;
    }
    throw new Error(`Unrecognized encryption version: ${String(envelope.v)}`);
  }

  /**
   * Update the password used to decrypt a single keychain. Defaults to preserving the
   * source envelope version (v1 stays v1, v2 stays v2), so this is a no-op with respect to
   * encryption version unless the caller opts in. Pass `encryptionVersion: 2` to explicitly
   * upgrade a v1 (SJCL) keychain to v2 (Argon2id + AES-256-GCM) as part of the password change
   * (e.g. once a caller is ready, after the Sept 15 breaking-change window closes).
   * @param params
   * @param params.keychain - The keychain whose password should be updated
   * @param params.oldPassword - The old password used for encrypting the key
   * @param params.newPassword - The new password to be used for encrypting the key
   * @param params.encryptionVersion - Optional envelope version to emit; defaults to the source envelope's version
   * @returns {Promise<Keychain>}
   */
  async updateSingleKeychainPassword(params: UpdateSingleKeychainPasswordOptions = {}): Promise<Keychain> {
    if (!_.isString(params.oldPassword)) {
      throw new Error('expected old password to be a string');
    }

    if (!_.isString(params.newPassword)) {
      throw new Error('expected new password to be a string');
    }

    if (!_.isObject(params.keychain) || !_.isString(params.keychain.encryptedPrv)) {
      throw new Error('expected keychain to be an object with an encryptedPrv property');
    }

    const oldEncryptedPrv = params.keychain.encryptedPrv;
    try {
      const decryptedPrv = await this.bitgo.decrypt({ input: oldEncryptedPrv, password: params.oldPassword });
      const newEncryptedPrv = params.encryptionSession
        ? await params.encryptionSession.encrypt(decryptedPrv)
        : await this.bitgo.encrypt({
            input: decryptedPrv,
            password: params.newPassword,
            encryptionVersion: params.encryptionVersion ?? this.getEncryptionVersion(oldEncryptedPrv),
          });
      return _.assign({}, params.keychain, { encryptedPrv: newEncryptedPrv });
    } catch (e) {
      // decryption failed: wrong password, different passphrase, or corrupt input
      const errorDetail = e instanceof Error ? e.message : String(e);
      throw new Error(`failed to update keychain password: ${errorDetail}`);
    }
  }

  /**
   * Decrypt an encrypted private key with `passphrase` and re-encrypt it as a v2
   * (Argon2id + AES-256-GCM) envelope with the same passphrase.
   *
   * Used to upgrade legacy v1 (SJCL) envelopes to v2 without changing the passphrase.
   * Callers that need to try a fallback passphrase (e.g. an original passphrase from
   * before a password rotation) should handle that themselves — this primitive does one
   * thing and lets decryption errors surface directly.
   */
  async reencryptAsV2(encryptedPrv: string, passphrase: string): Promise<string> {
    const prv = await this.bitgo.decrypt({ input: encryptedPrv, password: passphrase });
    return this.bitgo.encrypt({ input: prv, password: passphrase, encryptionVersion: 2 });
  }

  /**
   * Upgrades the stored encryption of this key to the latest format, using the same passphrase.
   * Never throws; returns what happened, so it can be shown to the user or ignored.
   * Concurrent calls for the same key share one upgrade and all receive its outcome.
   *
   * @param params.keychain - the keychain as read from BitGo
   * @param params.passphrase - the passphrase that decrypts the key
   * @param params.reqId - optional request tracer
   * @returns the outcome of the upgrade
   */
  async upgradeEncryption(params: UpgradeKeychainEncryptionOptions): Promise<KeyEncryptionUpgradeResult> {
    const { keychain, passphrase } = params;
    const keyId = keychain?.id;
    const oldEncryptedPrv = keychain?.encryptedPrv;
    if (!_.isString(keyId) || !_.isString(passphrase)) {
      return { upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error };
    }
    if (!_.isString(oldEncryptedPrv)) {
      return { upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.NoPrivateKey };
    }
    let encryptionVersion: EncryptionVersion;
    try {
      encryptionVersion = this.getEncryptionVersion(oldEncryptedPrv);
    } catch (e) {
      return { upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error };
    }
    if (encryptionVersion !== 1) {
      return { upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.AlreadyUpgraded };
    }
    const inFlight = this.upgradesInFlight.get(keyId);
    if (inFlight) {
      return inFlight;
    }
    // Registered before any await so concurrent calls for the same key share this outcome.
    const upgrade = this.runEncryptionUpgrade({ ...params, keyId, oldEncryptedPrv });
    this.upgradesInFlight.set(keyId, upgrade);
    const release = () => {
      if (this.upgradesInFlight.get(keyId) === upgrade) {
        this.upgradesInFlight.delete(keyId);
      }
    };
    upgrade.then(release, release);
    return upgrade;
  }

  /**
   * Re-encrypts a validated v1 envelope as v2, checks it decrypts back to the same key, and writes it
   * only if the stored envelope is still the one that was read. Never rejects.
   */
  private async runEncryptionUpgrade(params: ValidatedKeyEncryptionUpgrade): Promise<KeyEncryptionUpgradeResult> {
    const { keychain, passphrase, reqId, keyId, oldEncryptedPrv } = params;
    try {
      const prv = await this.bitgo.decrypt({ input: oldEncryptedPrv, password: passphrase });
      const newEncryptedPrv = await this.bitgo.encrypt({ input: prv, password: passphrase, encryptionVersion: 2 });
      // Decrypt the new envelope again and compare before anything is written.
      const roundTrip = await this.bitgo.decrypt({ input: newEncryptedPrv, password: passphrase });
      if (roundTrip !== prv) {
        debug('upgradeEncryption: v2 round-trip mismatch for key %s, not writing', keyId);
        return { upgraded: false, failed: KeyEncryptionUpgradeFailureReason.VerificationFailed };
      }
      if (reqId) {
        this.bitgo.setRequestTracer(reqId);
      }
      // The server replaces the stored envelope only if it still equals the one read here (409 otherwise),
      // so a concurrent password change is never rolled back.
      await this.bitgo
        .put(this.baseCoin.url('/key/' + encodeURIComponent(keyId)))
        .send({
          encryptedPrv: newEncryptedPrv,
          existingEncryptedPrv: oldEncryptedPrv,
          encryptionUpgrade: true,
          ...(Keychains.isMultiUserKey(keychain) && keychain.pub ? { pub: keychain.pub } : {}),
        })
        .result();
      debug('upgradeEncryption: upgraded key %s to v2', keyId);
      return { upgraded: true };
    } catch (e) {
      debug('upgradeEncryption: failed for key %s: %s', keyId, e instanceof Error ? e.message : String(e));
      const status = (e as Partial<Pick<ApiResponseError, 'status'>>)?.status;
      if (status === 409) {
        return { upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.KeyChanged };
      }
      if (status === 503) {
        return { upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Unavailable };
      }
      return { upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error };
    }
  }

  /**
   * Create a public/private key pair
   * @param params - optional params
   * @param params.seed optional - seed to use for keypair generation
   * @param params.isRootKey optional - whether the resulting keypair should be a root key
   * @returns {KeyPair} - the generated keypair
   */
  create(params: { seed?: Buffer; isRootKey?: boolean } = {}): KeyPair {
    if (params?.isRootKey) {
      return this.baseCoin.generateRootKeyPair(params.seed);
    }
    return this.baseCoin.generateKeyPair(params.seed);
  }

  /**
   * Add a keychain to BitGo's records
   * @param params
   */
  async add(params: AddKeychainOptions = {}): Promise<Keychain> {
    params = params || {};
    common.validateParams(
      params,
      [],
      [
        'pub',
        'encryptedPrv',
        'keyType',
        'type',
        'source',
        'originalPasscodeEncryptionCode',
        'enterprise',
        'derivedFromParentWithSeed',
        'derivedFromParentWithPath',
        'parent',
        'safeId',
      ]
    );

    if (!_.isUndefined(params.disableKRSEmail)) {
      if (!_.isBoolean(params.disableKRSEmail)) {
        throw new Error('invalid disableKRSEmail argument, expecting boolean');
      }
    }

    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }

    return await this.bitgo
      .post(this.baseCoin.url('/key'))
      .send({
        pub: params.pub,
        commonPub: params.commonPub,
        commonKeychain: params.commonKeychain,
        encryptedPrv: params.encryptedPrv,
        type: params.type,
        keyType: params.keyType,
        source: params.source,
        provider: params.provider,
        originalPasscodeEncryptionCode: params.originalPasscodeEncryptionCode,
        enterprise: params.enterprise,
        derivedFromParentWithSeed: params.derivedFromParentWithSeed,
        derivedFromParentWithPath: params.derivedFromParentWithPath,
        parent: params.parent,
        disableKRSEmail: params.disableKRSEmail,
        krsSpecific: params.krsSpecific,
        keyShares: params.keyShares,
        userGPGPublicKey: params.userGPGPublicKey,
        backupGPGPublicKey: params.backupGPGPublicKey,
        algoUsed: params.algoUsed,
        isDistributedCustody: params.isDistributedCustody,
        isMPCv2: params.isMPCv2,
        coinSpecific: params.coinSpecific,
        webauthnDevices: params.webauthnDevices,
        webauthnInfo: params.webauthnInfo,
        safeId: params.safeId,
      })
      .result();
  }

  /**
   * Create a BitGo key
   * @param params (empty)
   */
  async createBitGo(params: CreateBitGoOptions = {}): Promise<Keychain> {
    params.source = 'bitgo';

    this.baseCoin.preCreateBitGo(params as any);
    return await this.add(params);
  }

  /**
   * Create a backup key
   * @param params
   * @param params.provider (optional)
   */
  async createBackup(params: CreateBackupOptions = {}): Promise<Keychain> {
    params.source = 'backup';

    const isTssBackupKey = params.prv && (params.commonKeychain || params.commonPub);

    if (_.isUndefined(params.provider) && !isTssBackupKey) {
      // if the provider is undefined, we generate a local key and add the source details
      const key = this.create();
      _.extend(params, key);
      if (params.passphrase !== undefined) {
        _.extend(params, {
          encryptedPrv: await this.bitgo.encrypt({
            input: key.prv,
            password: params.passphrase,
            encryptionVersion: params.encryptionVersion,
          }),
        });
      }
    }

    // Wallet Safes v1 slot ④ (`ed25519Multisig`): store neutral raw derivation material as
    // publicKey32 || chainCode32, serialized together as canonical unpadded RFC 4648 base32
    // (exactly 103 uppercase characters). The root is deliberately not encoded as a
    // Stellar/Algorand/HBAR public key; coin-specific encoding happens after public soft
    // derivation when the wallet child is minted.
    const withKey = params as CreateBackupOptions & { pub?: string };
    if (params.safeId !== undefined && withKey.pub !== undefined && isValidEd25519StrKeyPublicKey(withKey.pub)) {
      withKey.pub = encodeDerivableEd25519Pub(decodeEd25519StrKeyPublicKey(withKey.pub), generateEd25519ChainCode());
    }

    const serverResponse = await this.add(params);
    return _.extend({}, serverResponse, _.pick(params, ['prv', 'encryptedPrv', 'provider', 'source']));
  }

  /**
   * Gets keys for signing from a wallet
   * @param params
   * @returns {Promise<Keychain[]>}
   */
  async getKeysForSigning(params: GetKeysForSigningOptions = {}): Promise<Keychain[]> {
    if (!_.isObject(params.wallet)) {
      throw new Error('missing required param wallet');
    }
    const wallet = params.wallet;
    const reqId = params.reqId || new RequestTracer();
    const ids = wallet.baseCoin.keyIdsForSigning();
    const keychainQueriesBluebirds = ids.map((id) => this.get({ id: wallet.keyIds()[id], reqId }));
    return Promise.all(keychainQueriesBluebirds);
  }

  /**
   * Convenience function to create and store MPC keychains with BitGo.
   * @param params passphrase used to encrypt secret materials
   * @return {Promise<KeychainsTriplet>} newly created User, Backup, and BitGo keys
   */
  async createMpc(params: CreateMpcOptions): Promise<KeychainsTriplet> {
    if (params.multisigType !== 'tss') {
      throw new Error('Unsupported multi-sig type');
    }

    const tssSettings: TssSettings = await this.bitgo
      .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
      .query({ enterprise: params.enterprise })
      .result();
    const multisigTypeVersion =
      tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings?.multiSigTypeVersion;

    const isMPCv2 = multisigTypeVersion === 'MPCv2';
    // The MPCv1 ceremonies never read the retrofit payload — they would mint an unrelated
    // key set that the retrofit finalize rejects only after the DKG ran. Fail fast instead.
    if (params.retrofit && !isMPCv2) {
      throw new Error('retrofit requires the MPCv2 ceremony (enterprise TSS settings did not select MPCv2)');
    }
    if (params.safeId && !isMPCv2) {
      // The legacy MPCv1 ceremonies accept a safeId for signature compatibility but silently
      // ignore it (see EDDSAUtils.default.createKeychains / ECDSAUtils.EcdsaUtils.createKeychains),
      // so the resulting keys never get tagged with the safe and WP's finalize step rejects them
      // with a generic 400. Fail fast here instead of letting that confusing error surface later.
      throw new SafeMpcCeremonyUnsupportedError(this.baseCoin.getFamily());
    }

    // A safeId on a keygen ceremony selects the VRF variant, which additionally runs the
    // VRF DKG alongside the signing DKG. Ordinary TSS wallet creation never sets safeId
    // and keeps the plain MPCv2 flow.
    let MpcUtils;
    if (this.baseCoin.getMPCAlgorithm() === 'eddsa') {
      MpcUtils = isMPCv2
        ? params.safeId
          ? EDDSAUtils.EddsaVrfMPCv2Utils
          : EDDSAUtils.EddsaMPCv2Utils
        : EDDSAUtils.default;
    } else {
      MpcUtils = isMPCv2
        ? params.safeId
          ? ECDSAUtils.EcdsaVrfMPCv2Utils
          : ECDSAUtils.EcdsaMPCv2Utils
        : ECDSAUtils.EcdsaUtils;
    }

    const mpcUtils = new MpcUtils(this.bitgo, this.baseCoin);
    return await mpcUtils.createKeychains({
      passphrase: params.passphrase,
      enterprise: params.enterprise,
      originalPasscodeEncryptionCode: params.originalPasscodeEncryptionCode,
      retrofit: params.retrofit,
      webauthnInfo: params.webauthnInfo,
      encryptionVersion: params.encryptionVersion,
      safeId: params.safeId,
    });
  }

  async recreateMpc(params: RecreateMpcOptions): Promise<KeychainsTriplet> {
    assert(params.walletId, new Error('missing required param walletId'));
    assert(params.otp, new Error('missing required param otp'));
    assert(params.passphrase, new Error('missing required param passphrase'));

    // A pre-decrypted payload (database key retrieval) and the keycard boxes are mutually
    // exclusive inputs; the asserts run before the unlock so a malformed request never
    // consumes the OTP.
    let retrofit = params.retrofit;
    let coin: string | undefined;
    let material: NonNullable<RecreateMpcOptions['encryptedMaterial']> | undefined;
    if (retrofit) {
      assert(
        retrofit.walletId === params.walletId,
        new Error('retrofit payload walletId must match the walletId parameter')
      );
      assert(retrofit.decryptedUserKey, new Error('missing required param decryptedUserKey'));
      assert(retrofit.decryptedBackupKey, new Error('missing required param decryptedBackupKey'));
    } else {
      assert(params.coin, new Error('missing required param coin'));
      coin = params.coin;
      assert(params.encryptedMaterial, new Error('missing required param encryptedMaterial'));
      material = params.encryptedMaterial;
      assert(material.encryptedWalletPassphrase, new Error('missing required param encryptedWalletPassphrase'));
      assert(material.encryptedUserKey, new Error('missing required param encryptedUserKey'));
      assert(material.encryptedBackupKey, new Error('missing required param encryptedBackupKey'));

      // passcoderecovery requires the unlocked session
      await this.bitgo.post(this.bitgo.microservicesUrl('/api/v1/user/unlock')).send({ otp: params.otp }).result();
    }
    if (!retrofit && coin && material) {
      const { recoveryInfo } = await this.bitgo
        .post(this.bitgo.microservicesUrl(`/api/v2/${coin}/wallet/${params.walletId}/passcoderecovery`))
        .result();

      if (!recoveryInfo || !('passcodeEncryptionCode' in recoveryInfo)) {
        throw new Error('failed to get recovery info');
      }

      const decryptedWalletPassphrase = await this.bitgo.decrypt({
        input: material.encryptedWalletPassphrase,
        password: recoveryInfo.passcodeEncryptionCode,
      });

      const decryptedUserKey = await this.bitgo.decrypt({
        input: material.encryptedUserKey,
        password: decryptedWalletPassphrase,
      });

      const decryptedBackupKey = await this.bitgo.decrypt({
        input: material.encryptedBackupKey,
        password: decryptedWalletPassphrase,
      });

      retrofit = {
        decryptedUserKey,
        decryptedBackupKey,
        walletId: params.walletId,
      };
    }

    return this.createMpc({
      ...params,
      multisigType: 'tss',
      retrofit,
    });
  }

  /**
   * Fetches this wallet's user and backup keychains from the server and decrypts their
   * stored encrypted private keys with the current wallet passphrase, producing the
   * retrofit payload for createMpc — the password-based alternative to decrypting the
   * keycard boxes.
   *
   * Hot self-custodial wallets only: they carry server-stored envelopes under the wallet
   * passphrase. Cold wallets (air-gapped shares) and S3-resident keys (safes, Frankfurt
   * residency) have no inline envelope and fail with MissingEncryptedKeychainError — use
   * the keycard flow for those.
   */
  async getDecryptedRetrofitKeysWithPassword(
    params: GetDecryptedRetrofitKeysWithPasswordOptions
  ): Promise<DecryptedRetrofitPayload> {
    common.validateParams(params, ['walletId', 'userKeychainId', 'backupKeychainId', 'passphrase'], []);
    const reqId = params.reqId || new RequestTracer();
    // Bind the keychain ids to the wallet: wrong ids would otherwise burn a full DKG
    // ceremony and mint orphaned MPCv2 keys before the server rejects the mismatched
    // commonKeychain at retrofit finalize.
    const wallet = await this.baseCoin.wallets().get({ id: params.walletId, reqId });
    const walletKeyIds = wallet.keyIds();
    for (const [keychainId, label] of [
      [params.userKeychainId, 'user'],
      [params.backupKeychainId, 'backup'],
    ] as const) {
      if (!walletKeyIds.includes(keychainId)) {
        throw new Error(`${label} keychain ${keychainId} is not a key of wallet ${params.walletId}`);
      }
    }
    const [userKeychain, backupKeychain] = await Promise.all([
      this.get({ id: params.userKeychainId, reqId }),
      this.get({ id: params.backupKeychainId, reqId }),
    ]);
    // Swap guard: if the server labels the keychains, a swapped id pair must not silently
    // seed the user DKG with the backup share — signing would break after the retrofit.
    for (const [keychain, expected] of [
      [userKeychain, 'user'],
      [backupKeychain, 'backup'],
    ] as const) {
      if (keychain.source && keychain.source !== expected) {
        throw new Error(`expected keychain ${keychain.id} to be the ${expected} keychain`);
      }
    }
    const decryptOrFail = async (keychain: Keychain, label: 'user' | 'backup'): Promise<string> => {
      if (!keychain.encryptedPrv) {
        throw new MissingEncryptedKeychainError(
          `${label} keychain ${keychain.id} has no server-stored encrypted private key; use the keycard-based retrofit flow`
        );
      }
      try {
        return await this.bitgo.decrypt({ input: keychain.encryptedPrv, password: params.passphrase });
      } catch (e) {
        // bitgo.decrypt (modules/sdk-api bitgoAPI.ts) normalizes a wrong-passphrase auth
        // failure to 'incorrect password'; any other failure (corrupt or unknown-version
        // envelope) is a data problem
        if (e instanceof Error && e.message === 'incorrect password') {
          throw new IncorrectPasswordError(undefined, e);
        }
        throw new Error(
          `failed to decrypt ${label} keychain ${keychain.id}: ${e instanceof Error ? e.message : String(e)}`
        );
      }
    };
    return {
      walletId: params.walletId,
      decryptedUserKey: await decryptOrFail(userKeychain, 'user'),
      decryptedBackupKey: await decryptOrFail(backupKeychain, 'backup'),
    };
  }

  /**
   * Retrofit an MPCv1 hot self-custodial wallet to MPCv2 using the current wallet password
   * instead of the keycard: fetches and decrypts the stored user/backup keys, unlocks the session
   * with the OTP, and runs the ceremony through recreateMpc, which encrypts the new MPCv2
   * keys under newPassphrase (password rotation, as in the keycard flow). Returns the new
   * keychain triplet; the caller finalizes with POST /api/v2/wallet/{walletId}/retrofit.
   */
  async retrofitMpcWithPassword(params: RetrofitMpcWithPasswordOptions): Promise<KeychainsTriplet> {
    common.validateParams(
      params,
      ['walletId', 'userKeychainId', 'backupKeychainId', 'passphrase', 'newPassphrase', 'otp', 'enterprise'],
      []
    );
    const retrofit = await this.getDecryptedRetrofitKeysWithPassword({
      walletId: params.walletId,
      userKeychainId: params.userKeychainId,
      backupKeychainId: params.backupKeychainId,
      passphrase: params.passphrase,
    });
    // Decrypt first so a wrong passphrase fails without consuming the OTP; no step in
    // this chain needs an unlocked session before the ceremony.
    await this.bitgo.post(this.bitgo.microservicesUrl('/api/v1/user/unlock')).send({ otp: params.otp }).result();
    // recreateMpc skips its own unlock when a retrofit payload is supplied.
    return this.recreateMpc({
      walletId: params.walletId,
      passphrase: params.newPassphrase,
      otp: params.otp,
      enterprise: params.enterprise,
      encryptionVersion: params.encryptionVersion,
      webauthnInfo: params.webauthnInfo,
      originalPasscodeEncryptionCode: params.originalPasscodeEncryptionCode,
      retrofit,
    });
  }

  /**
   * It parses the JSON downloaded from the OVC for platform (BitGo),
   * and creates a corresponding TSS BitGo key. It also returns the JSON that needs
   * to be uploaded back to the OVCs containing the BitGo -> OVC shares.
   * @param ovcOutputJson JSON format of the file downloaded from the OVC for platform
   * @param enterprise Optional enterprise ID associated with the key
   * @returns {BitGoKeyFromOvcShares}
   */
  async createTssBitGoKeyFromOvcShares(ovcOutputJson: unknown, enterprise?: string): Promise<BitGoKeyFromOvcShares> {
    const decodedOvcOutput = decodeOrElse(OvcToBitGoJSON.name, OvcToBitGoJSON, ovcOutputJson, (errors) => {
      throw new Error(`Error(s) parsing OVC JSON: ${errors}`);
    });

    if (decodedOvcOutput.state !== 1) {
      throw new Error('State expected to be "1". Please complete the first two OVC operations');
    }

    // OVC-1 is responsible for the User key
    const ovc1 = decodedOvcOutput.ovc[1];
    // OVC-2 is responsible for the Backup key
    const ovc2 = decodedOvcOutput.ovc[2];

    const keyShares: ApiKeyShare[] = [
      {
        from: 'user',
        to: 'bitgo',
        publicShare: ovc1.ovcToBitgoShare.publicShare,
        privateShare: ovc1.ovcToBitgoShare.privateShare,
        privateShareProof: ovc1.ovcToBitgoShare.uSig.toString() ?? '',
        vssProof: ovc1.ovcToBitgoShare.vssProof ?? '',
      },
      {
        from: 'backup',
        to: 'bitgo',
        publicShare: ovc2.ovcToBitgoShare.publicShare,
        privateShare: ovc2.ovcToBitgoShare.privateShare,
        privateShareProof: ovc2.ovcToBitgoShare.uSig.toString() ?? '',
        vssProof: ovc2.ovcToBitgoShare.vssProof ?? '',
      },
    ];

    const key = await this.baseCoin.keychains().add({
      source: 'bitgo',
      keyShares,
      keyType: 'tss',
      userGPGPublicKey: ovc1.gpgPubKey,
      backupGPGPublicKey: ovc2.gpgPubKey,
      enterprise,
    });
    assert(key.keyShares);
    assert(key.commonKeychain);
    assert(key.walletHSMGPGPublicKeySigs);

    const bitgoToUserShare = key.keyShares.find(
      (value: { from: string; to: string }) => value.from === 'bitgo' && value.to === 'user'
    );
    assert(bitgoToUserShare);
    assert(bitgoToUserShare.vssProof);
    assert(bitgoToUserShare.paillierPublicKey);
    const bitgoToBackupShare = key.keyShares.find(
      (value: { from: string; to: string }) => value.from === 'bitgo' && value.to === 'backup'
    );
    assert(bitgoToBackupShare);
    assert(bitgoToBackupShare.vssProof);
    assert(bitgoToBackupShare.paillierPublicKey);

    // Create JSON data with platform shares for OVC-1 and OVC-2
    const bitgoToOvcOutput: BitGoToOvcJSON = {
      wallet: {
        ...decodedOvcOutput,
        platform: {
          commonKeychain: key.commonKeychain,
          walletGpgPubKeySigs: key.walletHSMGPGPublicKeySigs,
          ovc: {
            // BitGo to User (OVC-1)
            1: {
              bitgoToOvcShare: {
                i: 1,
                j: 3,
                publicShare: bitgoToUserShare.publicShare,
                privateShare: bitgoToUserShare.privateShare,
                paillierPublicKey: bitgoToUserShare.paillierPublicKey,
                vssProof: bitgoToUserShare.vssProof,
              },
            },
            // BitGo to Backup (OVC-2)
            2: {
              bitgoToOvcShare: {
                i: 2,
                j: 3,
                publicShare: bitgoToBackupShare.publicShare,
                privateShare: bitgoToBackupShare.privateShare,
                paillierPublicKey: bitgoToBackupShare.paillierPublicKey,
                vssProof: bitgoToBackupShare.vssProof,
              },
            },
          },
        },
      },
    };

    // Mark it ready for next operation, should be 2
    bitgoToOvcOutput.wallet.state += 1;

    const output: BitGoKeyFromOvcShares = {
      bitGoKeyId: key.id,
      bitGoOutputJsonForOvc: bitgoToOvcOutput,
    };

    return decodeOrElse(BitGoKeyFromOvcShares.name, BitGoKeyFromOvcShares, output, (errors) => {
      throw new Error(`Error producing the output: ${errors}`);
    });
  }

  /**
   * Create user keychain, encrypt the private key with the wallet passphrase and store it in BitGo.
   * @param walletPassphrase
   * @returns Keychain including the decrypted private key
   */
  async createUserKeychain(
    walletPassphrase: string,
    encryptionVersion?: EncryptionVersion,
    session?: IEncryptionSession
  ): Promise<Keychain> {
    const keychains = this.baseCoin.keychains();
    const newKeychain = keychains.create();
    const originalPasscodeEncryptionCode = generateRandomPassword(5);

    // When a session is threaded in (typically from a bulk operation that already ran the KDF
    // once), reuse it so this envelope's AES key derives via HKDF instead of another Argon2.
    const encryptedPrv = session
      ? await session.encrypt(newKeychain.prv)
      : await this.bitgo.encrypt({
          password: walletPassphrase,
          input: newKeychain.prv,
          encryptionVersion,
        });

    return {
      ...(await keychains.add({
        encryptedPrv,
        originalPasscodeEncryptionCode,
        pub: newKeychain.pub,
        source: 'user',
      })),
      prv: newKeychain.prv,
    };
  }

  /**
   * Rotate an ofc multi-user-keychain by recreating a new keypair, encrypt it using the user password and sent it to WP
   * This is only meant to be called by ofc multi-user-wallet's key, and will throw if otherwise.
   *
   * Requires 2fa auth before calling. Call the bitgo.unlock() SDK method to unlock the session first.
   * @param params parameters for the rotate keychain method
   * @return rotatedKeychain
   */
  async rotateKeychain(params: RotateKeychainOptions): Promise<Keychain> {
    const keyChain = await this.get({ id: params.id });
    if (!Keychains.isMultiUserKey(keyChain)) {
      throw new Error(`rotateKeychain is only permitted for ofc multi-user-key wallet`);
    }

    let pub: string, encryptedPrv: string;
    if ('encryptedPrv' in params) {
      // client passed in pub and encryptedPrv directly
      pub = params.pub;
      encryptedPrv = params.encryptedPrv;
    } else {
      // bitgo generate pub and prv and encrypt it
      const { pub: keyPub, prv: keyPrv } = this.create();
      if (!keyPub) {
        throw Error('Expected a public key to be generated');
      }
      pub = keyPub;
      encryptedPrv = await this.bitgo.encrypt({
        input: keyPrv,
        password: params.password,
        encryptionVersion: params.encryptionVersion,
      });
    }

    return this.bitgo
      .put(this.baseCoin.url(`/key/${params.id}`))
      .send({
        encryptedPrv,
        pub,
        reqId: params.reqId,
      })
      .result();
  }

  /**
   * Static helper method to determine if a keychain is a ofc multi-user-key
   * @param keychain
   */
  static isMultiUserKey(keychain: Pick<Keychain, 'coinSpecific'>): boolean {
    return (keychain.coinSpecific?.ofc?.['features'] ?? []).includes('multi-user-key');
  }
}
