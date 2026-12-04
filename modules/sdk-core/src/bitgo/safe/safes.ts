/**
 * @prettier
 *
 * @experimental The safe client surface is experimental and may change (including breaking
 * changes) before the public release.
 */
import * as t from 'io-ts';
import {
  FinalizeSafeBody,
  InitializeSafeBody,
  InitializeSafeResponse,
  MultisigRootKeyType,
  RootKeysByType,
  RootKeyType,
  SafeData,
} from '@bitgo/public-types';
import { BitGoBase } from '../bitgoBase';
import { krsProviders } from '../config';
import { ApiResponseError } from '../errors';
import { decodeWithCodec } from '../utils/codecs';
import {
  decodeEd25519StrKeyPublicKey,
  encodeDerivableEd25519Pub,
  generateEd25519ChainCode,
  isDerivableEd25519Pub,
  isValidEd25519StrKeyPublicKey,
} from '@bitgo/sdk-lib-safes';
import { IBaseCoin, type KeychainsTriplet } from '../baseCoin';
import { Keychain } from '../keychain';
import { postWithCodec } from '../utils/postWithCodec';
import { FinalizeSafeOptions, InitializeSafeOptions } from './iSafe';
import {
  CreateSafeOptions,
  GetSafeOptions,
  ISafes,
  ListSafesOptions,
  SafeCreationHandle,
  SafeCreationResult,
  SafeKeys,
  SafeMultisigRootKeyOptions,
  SafeMultisigRootKeys,
} from './iSafes';
import { coinForRoot, SAFE_ROOT_SLOTS } from './rootCoin';
import { Safe } from './safe';
import type { SafeKeychainRoots } from './keycard';

/**
 * Result of one root ceremony: the triplet, plus the prepared caller-supplied pub when the slot's
 * backup registration was deferred to {@link Safes.createSafeKeys} phase 2.
 */
type MultisigRootCeremonyResult = {
  triplet: Omit<KeychainsTriplet, 'backupKeychain'> & { backupKeychain?: Keychain };
  externalBackupPub?: string;
  /** Set when the slot's backup root is held by `backupKeyProvider`; registered in phase 2. */
  providerBackup?: boolean;
};

/**
 * Wire shape of the paginated `GET /enterprise/:eId/safes` response. WP paginates with the v2
 * `prevId`/`nextBatchPrevId` convention; the SDK re-exposes it as an opaque `cursor`/`nextCursor`
 * (see `list`).
 * @experimental
 */
const ListSafesResponse = t.intersection([
  t.type({ safes: t.array(SafeData) }),
  t.partial({ nextBatchPrevId: t.string }),
]);

/** The only slots whose backup root can be caller-supplied; MPC slots have no pub-only backup. */
const MULTISIG_ROOT_SLOTS: MultisigRootKeyType[] = ['secp256k1Multisig', 'ed25519Multisig'];

/**
 * Validates `multisigRoots` and returns the slots, in canonical order, that carry a caller-supplied
 * backup root. Throws for any key that is not a multisig slot, so an MPC slot can never reach a
 * ceremony.
 */
function externalBackupSlotsOf(multisigRoots: SafeMultisigRootKeys | undefined): MultisigRootKeyType[] {
  if (multisigRoots === undefined) {
    return [];
  }
  const unsupported = Object.keys(multisigRoots).filter((key) => !MULTISIG_ROOT_SLOTS.some((slot) => slot === key));
  if (unsupported.length > 0) {
    throw new Error(
      `multisigRoots only supports the multisig slots (${MULTISIG_ROOT_SLOTS.join(', ')}); got: ${unsupported.join(
        ', '
      )}`
    );
  }
  const slots = MULTISIG_ROOT_SLOTS.filter((slot) => multisigRoots[slot] !== undefined);
  for (const slot of slots) {
    const backupXpub = multisigRoots[slot]?.backupXpub;
    if (typeof backupXpub !== 'string' || backupXpub.length === 0) {
      throw new Error(`multisigRoots.${slot}.backupXpub must be a non-empty string`);
    }
  }
  return slots;
}

/**
 * Validates a caller-supplied backup root and returns the pub to register.
 *
 * Slot ①: must be a valid xpub (never a private key). Slot ④: an ed25519 StrKey is converted to the
 * derivable format (`pub32 || chainCode32`) by appending a fresh chain code, exactly as
 * `Keychains.createBackup` does for a local key; a 103-character derivable pub is used as is. The
 * derivable pub, including its chain code, is what goes on the keycard.
 */
function prepareExternalBackupPub(
  slot: MultisigRootKeyType,
  coin: IBaseCoin,
  external: SafeMultisigRootKeyOptions
): string {
  const { backupXpub } = external;
  if (slot === 'secp256k1Multisig') {
    // The coin's own check: a valid xpub in BitGo's key encoding, never a private key.
    if (!coin.isValidPub(backupXpub)) {
      throw new Error('Safe secp256k1Multisig backupXpub must be a valid xpub (a private key is never accepted)');
    }
    return backupXpub;
  }
  const pub = isValidEd25519StrKeyPublicKey(backupXpub)
    ? encodeDerivableEd25519Pub(decodeEd25519StrKeyPublicKey(backupXpub), generateEd25519ChainCode())
    : backupXpub;
  if (!isDerivableEd25519Pub(pub)) {
    throw new Error(
      'Safe ed25519Multisig backupXpub must be an ed25519 public key (StrKey) or a 103-character derivable public key'
    );
  }
  return pub;
}

/**
 * Validates the `backupKeyProvider` option before initialize and returns the slots it names, in
 * canonical order. When `slots` is omitted both multisig slots are named, because the wire contract
 * requires a non-empty `externalBackupSlots` alongside `backupKeyProvider` and the enabled slots are
 * only known after initialize; the server rejects a slot the safe does not enable, and its echo is
 * authoritative for every later step. Throws for a provider that is not registered, or an MPC slot,
 * so an MPC ceremony can never see the option.
 */
function backupKeyProviderSlots(params: CreateSafeOptions): MultisigRootKeyType[] {
  const { backupKeyProvider, multisigRoots } = params;
  if (backupKeyProvider === undefined) {
    return [];
  }
  if (multisigRoots !== undefined) {
    throw new Error(
      'backupKeyProvider and multisigRoots are mutually exclusive: the backup roots are either KRS-held or caller-supplied, not both'
    );
  }
  if (!(backupKeyProvider.provider in krsProviders)) {
    throw new Error(
      `backupKeyProvider.provider must be a registered KRS provider (${Object.keys(krsProviders).join(', ')}); got: ${
        backupKeyProvider.provider
      }`
    );
  }
  const slots: readonly MultisigRootKeyType[] = backupKeyProvider.slots ?? MULTISIG_ROOT_SLOTS;
  const unsupported = slots.filter((slot) => !MULTISIG_ROOT_SLOTS.some((multisigSlot) => multisigSlot === slot));
  if (unsupported.length > 0) {
    throw new Error(
      `backupKeyProvider.slots only supports the multisig slots (${MULTISIG_ROOT_SLOTS.join(
        ', '
      )}); got: ${unsupported.join(', ')}`
    );
  }
  return MULTISIG_ROOT_SLOTS.filter((slot) => slots.includes(slot));
}

/** The multisig slots among the enabled root slots; absent (older WP) means every slot is enabled. */
function enabledMultisigSlots(enabledRootSlots: RootKeyType[] | undefined): MultisigRootKeyType[] {
  const enabled = new Set<RootKeyType>(enabledRootSlots ?? SAFE_ROOT_SLOTS);
  return MULTISIG_ROOT_SLOTS.filter((slot) => enabled.has(slot));
}

/**
 * Runs `fn` again on a 5xx server error, up to `attempts` calls in total. Provider-held roots are
 * scoped to (provider, safeId), so retrying a request that the server may have committed does not
 * mint a second root.
 */
async function retryOnServerError<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const status = e instanceof ApiResponseError ? e.status : undefined;
      if (attempt >= attempts || status === undefined || status < 500) {
        throw e;
      }
    }
  }
}

/**
 * Collection accessor for a single enterprise's safes, mirroring Wallets / Enterprises.
 * Safe routes are enterprise-scoped (/api/v2/enterprise/:eId/safes), so the accessor is
 * constructed with the enterprise id (see Enterprise.safes()).
 *
 * @experimental
 */
export class Safes implements ISafes {
  private readonly bitgo: BitGoBase;
  private readonly enterpriseId: string;

  constructor(bitgo: BitGoBase, enterpriseId: string) {
    this.bitgo = bitgo;
    this.enterpriseId = enterpriseId;
  }

  /**
   * Enterprise-scoped v2 URL for the safes collection, e.g. /api/v2/enterprise/:eId/safes
   * @param extra
   */
  private url(extra = ''): string {
    return this.bitgo.url(`/enterprise/${this.enterpriseId}/safes${extra}`, 2);
  }

  /**
   * One-call convenience wrapper chaining the three creation phases:
   * initialize (Phase 1) → createSafeKeys (Phase 2, enabled-slot ceremonies) →
   * finalize (Phase 3). HOT custody only in v1. Returns the finalized safe plus
   * the root keychain triplets the caller needs to generate the safe keycard.
   *
   * With `multisigRoots`, the listed multisig slots take a caller-supplied backup root public key
   * (BYOK) instead of a locally generated backup key; they are declared to the server at initialize.
   * With `backupKeyProvider`, the provider holds those slots' backup roots instead; leaving its
   * `slots` unset defaults to the enabled multisig slots, which the server decides at initialize.
   *
   * If a key ceremony fails, `createSafeKeys` archives the safe before throwing, so a failed run
   * leaves no half-created safe behind — create a new safe and retry.
   * @experimental
   */
  async generateSafe(params: CreateSafeOptions): Promise<SafeCreationResult> {
    // Validate before initialize so a bad option never leaves a half-created safe behind.
    const providerSlots = backupKeyProviderSlots(params);
    const provider = params.backupKeyProvider?.provider;
    const externalBackupSlots = provider === undefined ? externalBackupSlotsOf(params.multisigRoots) : providerSlots;
    if (provider === undefined) {
      for (const slot of externalBackupSlots) {
        // A malformed key must fail before the safe exists: nothing is registered yet, so the caller's
        // keys are not burned and the same ones work on the replacement safe.
        prepareExternalBackupPub(slot, coinForRoot(this.bitgo, slot), params.multisigRoots![slot]!);
      }
    }
    const safe = await this.initializeSafe({
      label: params.label,
      ...(externalBackupSlots.length > 0 ? { externalBackupSlots } : {}),
      ...(provider === undefined ? {} : { backupKeyProvider: provider }),
    });
    // The server's echo is authoritative; when it does not echo (older WP) fall back to the slots
    // the caller named, or to the enabled multisig slots when they were left to default.
    const declaredExternalSlots =
      provider !== undefined && safe.externalBackupSlots === undefined
        ? externalBackupSlots.length > 0
          ? externalBackupSlots
          : enabledMultisigSlots(safe.enabledRootSlots)
        : safe.externalBackupSlots;
    const created = await this.createSafeKeys({
      ...params,
      safeId: safe.id,
      enabledRootSlots: safe.enabledRootSlots,
      externalBackupSlots: declaredExternalSlots,
    });
    const finalized = await this.finalizeSafe(safe.id, { rootKeys: created.rootKeys });
    return { safe: finalized, rootKeychains: created.rootKeychains };
  }

  /**
   * Phase 1 — initialize a safe (metadata only, no key material).
   * POST /api/v2/enterprise/:eId/safes { label, externalBackupSlots?, backupKeyProvider? }
   * Response is `{ id, status }` plus optional `enabledRootSlots` and `externalBackupSlots`
   * (absent on older WP).
   * @experimental
   */
  async initializeSafe(params: InitializeSafeOptions): Promise<InitializeSafeResponse> {
    // Encoding does not validate, so reject an MPC slot name here rather than at the server.
    if (params.externalBackupSlots !== undefined && !t.array(MultisigRootKeyType).is(params.externalBackupSlots)) {
      throw new Error(`externalBackupSlots only supports the multisig slots (${MULTISIG_ROOT_SLOTS.join(', ')})`);
    }
    const response = await postWithCodec(this.bitgo, this.url(), InitializeSafeBody, params).result();
    return decodeWithCodec(InitializeSafeResponse, response, 'InitializeSafeResponse');
  }

  /**
   * Phase 2 — run the enabled root key ceremonies tagged with `safeId`; returns the ordered
   * [user, backup, bitgo] id triplets `finalizeSafe` consumes, plus the full keychain triplets
   * for those slots (including `encryptedPrv` / `reducedEncryptedPrv`, and the stored
   * `originalPasscodeEncryptionCode` when `params.passcodeEncryptionCode` is set).
   * HOT custody only in v1.
   *
   * Absent `enabledRootSlots` (older WP, pre-gating) runs all 4 slots. Enabled ceremonies
   * (2.1 multisig ①④, 2.2 MPC ②③) run in parallel. If any of them fail, the
   * partially-created safe is archived (a legal `initializing → archived` transition, so the
   * orphaned tagged keys are inert) and an error listing every ceremony failure is thrown —
   * create a new safe and retry.
   *
   * Not independently idempotent: re-running against a safe that already has some roots hits WP's
   * unique root-slot index.
   *
   * `multisigRoots` must agree with the `externalBackupSlots` the server recorded at initialize (a
   * slot with a supplied backup key that was not declared, or the reverse, throws before any key is
   * created, and the safe is archived).
   *
   * With `backupKeyProvider`, every declared external slot's backup root is held by that provider
   * (mutually exclusive with `multisigRoots`): no local backup is generated and the provider root is
   * registered through `keychains.createBackup` after the other ceremonies succeed.
   * @experimental
   */
  async createSafeKeys(params: CreateSafeOptions & SafeCreationHandle): Promise<SafeKeys> {
    const { safeId, passphrase, passcodeEncryptionCode, enabledRootSlots, multisigRoots, backupKeyProvider } = params;
    const enterprise = this.enterpriseId;
    const provider = backupKeyProvider?.provider;
    const providerHeld = provider !== undefined;

    if (providerHeld && multisigRoots !== undefined) {
      throw new Error(
        'backupKeyProvider and multisigRoots are mutually exclusive: the backup roots are either KRS-held or caller-supplied, not both'
      );
    }

    const suppliedSlots = externalBackupSlotsOf(multisigRoots);
    const declaredSlots = new Set(
      params.externalBackupSlots ?? (providerHeld ? enabledMultisigSlots(enabledRootSlots) : [])
    );
    const nonMultisigDeclared = [...declaredSlots].filter(
      (slot) => !MULTISIG_ROOT_SLOTS.some((multisigSlot) => multisigSlot === slot)
    );
    if (providerHeld && nonMultisigDeclared.length > 0) {
      throw new Error(
        `backupKeyProvider only supports the multisig slots (${MULTISIG_ROOT_SLOTS.join(
          ', '
        )}); got: ${nonMultisigDeclared.join(', ')}`
      );
    }
    // A provider-held slot has no caller-supplied pub, so the BYOK matching rules do not apply; the
    // only requirement is that every declared slot is enabled (MPC slots were rejected above).
    const externalSlots = providerHeld ? MULTISIG_ROOT_SLOTS.filter((slot) => declaredSlots.has(slot)) : suppliedSlots;
    const notDeclared = suppliedSlots.filter((slot) => !declaredSlots.has(slot));
    const notSupplied = providerHeld ? [] : [...declaredSlots].filter((slot) => !suppliedSlots.includes(slot));
    const notEnabled =
      enabledRootSlots === undefined ? [] : externalSlots.filter((slot) => !enabledRootSlots.includes(slot));
    if (notDeclared.length > 0 || notSupplied.length > 0 || notEnabled.length > 0) {
      const problems = [
        notDeclared.length > 0 ? `backup key supplied but not declared at initialize: ${notDeclared.join(', ')}` : '',
        notSupplied.length > 0
          ? `declared at initialize but no backup key supplied: ${notSupplied.join(', ')}` +
            ' (if the safe was created against a wallet platform deployment that does not support external backup roots, it will not echo them at initialize)'
          : '',
        notEnabled.length > 0
          ? `${
              providerHeld ? 'backup root declared' : 'backup key supplied'
            } for a slot that is not enabled: ${notEnabled.join(', ')}`
          : '',
      ].filter((problem) => problem !== '');
      const optionName = providerHeld ? 'backupKeyProvider' : 'multisigRoots';
      let message = `${optionName} does not match the safe's external backup slots (${problems.join('; ')}).`;
      // No key exists yet, but leave no initializing safe behind.
      try {
        await this.archiveSafe(safeId);
        message += ` The safe (${safeId}) has been archived; create a new safe and retry.`;
        if (notDeclared.length > 0) {
          // No ceremony ran, so no caller-supplied pub could have been bound to the safe.
          message += ' No backup xpub was registered, so the same keys work on the new safe.';
        }
      } catch (e) {
        message += ` NOTE: archiving the safe (${safeId}) also failed (${
          e instanceof Error ? e.message : String(e)
        }); archive it manually before retrying.`;
      }
      throw new Error(message);
    }

    // Prepare every supplied BYOK pub before any ceremony starts: a malformed key must fail while
    // nothing is registered, so the caller's keys are not burned on the archived safe.
    const preparedExternal: Partial<Record<MultisigRootKeyType, string>> = {};
    for (const slot of suppliedSlots) {
      preparedExternal[slot] = prepareExternalBackupPub(slot, coinForRoot(this.bitgo, slot), multisigRoots![slot]!);
    }

    // Absent `enabledRootSlots` (older WP, pre-gating) ⇒ all 4, preserving current behavior.
    // Ordered by scheme: the two multisig roots first, then the two MPC roots.
    const enabled = new Set(enabledRootSlots ?? SAFE_ROOT_SLOTS);
    const slots = SAFE_ROOT_SLOTS.filter((slot) => enabled.has(slot));
    const providerSlots = new Set<MultisigRootKeyType>(providerHeld ? externalSlots : []);
    const ceremonies: Record<RootKeyType, () => Promise<MultisigRootCeremonyResult>> = {
      // Phase 2.1 — multisig roots (①④): local user/backup keypairs + BitGo key, all safeId-tagged.
      secp256k1Multisig: () =>
        this.createMultisigRoot(
          'secp256k1Multisig',
          safeId,
          passphrase,
          enterprise,
          passcodeEncryptionCode,
          preparedExternal.secp256k1Multisig,
          providerSlots.has('secp256k1Multisig')
        ),
      ed25519Multisig: () =>
        this.createMultisigRoot(
          'ed25519Multisig',
          safeId,
          passphrase,
          enterprise,
          passcodeEncryptionCode,
          preparedExternal.ed25519Multisig,
          providerSlots.has('ed25519Multisig')
        ),
      // Phase 2.2 — MPC roots (②③): the existing DKLS (②) and EdDSA (③) ceremonies, safeId threaded.
      ecdsaMpc: async () => ({
        triplet: await this.createMpcRoot('ecdsaMpc', safeId, passphrase, enterprise, passcodeEncryptionCode),
      }),
      eddsaMpc: async () => ({
        triplet: await this.createMpcRoot('eddsaMpc', safeId, passphrase, enterprise, passcodeEncryptionCode),
      }),
    };
    const results = await Promise.allSettled(slots.map((slot) => ceremonies[slot]()));

    // Single pass over the settled results: rejections are collected per-slot for the error below;
    // a fulfilled BYOK or provider-held ceremony defers its backup registration to phase 2.
    const settledTriplets: {
      slot: RootKeyType;
      triplet: KeychainsTriplet;
      externalBackupPub?: string;
      providerBackup?: boolean;
    }[] = [];
    const failures: string[] = [];
    results.forEach((result, i) => {
      if (result.status === 'fulfilled') {
        settledTriplets.push({
          slot: slots[i],
          triplet: result.value.triplet as KeychainsTriplet,
          externalBackupPub: result.value.externalBackupPub,
          providerBackup: result.value.providerBackup,
        });
      } else {
        const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
        // ApiResponseError carries the server-echoed `Request-ID` header — include it (when
        // present) so a failed ceremony can be correlated with WP's server-side logs.
        const requestId = result.reason instanceof ApiResponseError ? result.reason.requestId : undefined;
        failures.push(`${slots[i]}: ${reason}${requestId ? ` (requestId: ${requestId})` : ''}`);
      }
    });

    if (failures.length > 0) {
      // Best-effort abandon the partially-created safe so a retry starts from a clean slate. Keep
      // the ceremony failures as the primary error; note it if the cleanup archive also failed.
      let archiveError: Error | undefined;
      try {
        await this.archiveSafe(safeId);
      } catch (e) {
        archiveError = e instanceof Error ? e : new Error(String(e));
      }
      let message =
        `Safe key generation failed for ${failures.length} root ceremony/ies ` +
        `[${failures.join('; ')}]. The safe (${safeId}) has been archived; create a new safe and retry.`;
      if (providerHeld) {
        // Provider roots bind only in phase 2 too, so nothing was registered with the provider yet.
        message += ' No backup root was registered with the provider, so a retry starts clean.';
      } else if (suppliedSlots.length > 0) {
        // BYOK pubs bind only in phase 2, so a failure here left every caller key unbound.
        message += ' No backup xpub was registered, so the same keys work on the new safe.';
      }
      if (archiveError) {
        message += ` NOTE: archiving the safe also failed (${archiveError.message}); archive it manually before retrying.`;
      }
      throw new Error(message);
    }

    // Phase 2 — an external backup root (a caller pub or a provider-held root) binds only after
    // every other ceremony succeeded: any failure above archives the safe with nothing bound, so the
    // same keys work on the replacement safe. Registrations run sequentially so a failure names
    // exactly which roots are consumed.
    for (const registration of settledTriplets) {
      if (registration.providerBackup === true) {
        // The provider mints and custody-splits its own backup root for the safe; a 5xx is retried
        // because the creation is scoped to (provider, safeId) and cannot mint a second root.
        try {
          registration.triplet.backupKeychain = await retryOnServerError(() =>
            coinForRoot(this.bitgo, registration.slot).keychains().createBackup({ provider, safeId })
          );
        } catch (e) {
          const reasonText = e instanceof Error ? e.message : String(e);
          const requestId = e instanceof ApiResponseError ? e.requestId : undefined;
          try {
            await this.archiveSafe(safeId);
          } catch (archiveError) {
            // The primary error carries the registration failure; note it if the cleanup also failed.
          }
          throw new Error(
            `unable to register the ${provider} backup root for ${registration.slot}: ${reasonText}` +
              `${requestId ? ` (requestId: ${requestId})` : ''}. The safe (${safeId}) has been archived; ` +
              'backup roots registered before this failure are consumed — create a new safe and retry'
          );
        }
        continue;
      }
      if (registration.externalBackupPub === undefined) {
        continue;
      }
      try {
        const backupKeychain = await coinForRoot(this.bitgo, registration.slot)
          .keychains()
          .add({ pub: registration.externalBackupPub, source: 'backup', safeId, enterprise });
        registration.triplet.backupKeychain = backupKeychain;
      } catch (e) {
        const reasonText = e instanceof Error ? e.message : String(e);
        // Wallet platform rejects an already-registered pub with a server-specific message; name the
        // cause and remedy so the caller does not retry with the same key.
        const remedy = /already|duplicate|in use/i.test(reasonText)
          ? 'The supplied backup xpub is already a safe root — supply a fresh one. '
          : '';
        try {
          await this.archiveSafe(safeId);
        } catch (archiveError) {
          // The primary error carries the registration failure; note it if the cleanup also failed.
        }
        throw new Error(
          `unable to register the supplied backup xpub for ${registration.slot}: ${reasonText}. ${remedy}` +
            `The safe (${safeId}) has been archived; backup xpubs registered before this failure are consumed — ` +
            'supply fresh backup xpubs for the new safe'
        );
      }
    }

    const hot: RootKeysByType = {};
    const rootKeychains: SafeKeychainRoots = {};
    for (const { slot, triplet } of settledTriplets) {
      if (triplet.backupKeychain === undefined) {
        throw new Error(`internal error: ${slot} backup keychain was not registered`);
      }
      hot[slot] = [triplet.userKeychain.id, triplet.backupKeychain.id, triplet.bitgoKeychain.id];
      rootKeychains[slot] = triplet as KeychainsTriplet;
    }

    return { rootKeys: { hot }, rootKeychains };
  }

  /**
   * Archive a safe. Also the abandonment path for a stuck 'initializing' safe (used by
   * `createSafeKeys` to clean up after a failed ceremony).
   * POST /api/v2/enterprise/:eId/safes/:safeId/archive
   * @experimental
   */
  async archiveSafe(safeId: string): Promise<Safe> {
    const response = await this.bitgo
      .post(this.url(`/${safeId}/archive`))
      .send()
      .result();
    const safeData = decodeWithCodec(SafeData, response, 'SafeData');
    return new Safe(this.bitgo, safeData);
  }

  /**
   * Phase 3 — finalize a safe with the minted root key ids as ordered [user, backup, bitgo] triplets.
   * POST /api/v2/enterprise/:eId/safes/:safeId/finalize { rootKeys }.
   * Idempotent: re-finalizing with the same `rootKeys` returns the active safe again (200).
   * @experimental
   */
  async finalizeSafe(safeId: string, params: FinalizeSafeOptions): Promise<Safe> {
    const response = await postWithCodec(
      this.bitgo,
      this.url(`/${safeId}/finalize`),
      FinalizeSafeBody,
      params
    ).result();
    const safeData = decodeWithCodec(SafeData, response, 'SafeData');
    return new Safe(this.bitgo, safeData);
  }

  /**
   * Phase 2.1 helper — mint one onchain-multisig root (cold model, as wallet creation does today):
   * generate user/backup keypairs locally, encrypt with `passphrase`, register via POST /:coin/key
   * with `safeId`; the BitGo key is created through the same route's `source:'bitgo'` path.
   * With `externalBackupPub`, the backup is the caller-supplied public key (BYOK) added as a
   * pub-only `source: 'backup'` key. With `providerBackup`, the provider holds the backup root.
   * Either way no backup private key is generated or encrypted here, and the backup registration is
   * deferred to `createSafeKeys` phase 2.
   * Returns the [user, backup, bitgo] keychain triplet.
   * @experimental
   */
  private async createMultisigRoot(
    slot: MultisigRootKeyType,
    safeId: string,
    passphrase: string,
    enterprise: string,
    passcodeEncryptionCode?: string,
    externalBackupPub?: string,
    providerBackup = false
  ): Promise<MultisigRootCeremonyResult> {
    const coin = coinForRoot(this.bitgo, slot);
    const keychains = coin.keychains();

    const userKeyPair = keychains.create();
    const userKeychainPromise = keychains.add({
      pub: userKeyPair.pub,
      encryptedPrv: await this.bitgo.encrypt({ input: userKeyPair.prv, password: passphrase }),
      source: 'user',
      safeId,
      originalPasscodeEncryptionCode: passcodeEncryptionCode,
    });
    // An external backup root (caller pub or provider-held) binds only after every other ceremony
    // succeeded, so its registration is deferred to createSafeKeys phase 2 — any earlier failure
    // archives the safe with the root still unbound and usable on a replacement safe.
    const backupKeychainPromise: Promise<Keychain | undefined> =
      externalBackupPub !== undefined || providerBackup
        ? Promise.resolve(undefined)
        : keychains.createBackup({ passphrase, safeId, originalPasscodeEncryptionCode: passcodeEncryptionCode });
    const bitgoKeychainPromise = keychains.createBitGo({ enterprise, safeId });

    const [userKeychain, localBackupKeychain, bitgoKeychain] = await Promise.all([
      userKeychainPromise,
      backupKeychainPromise,
      bitgoKeychainPromise,
    ]);

    // Slot ④ roots use neutral raw public derivation material (32-byte public key plus 32-byte
    // chain code), serialized together as canonical unpadded RFC 4648 base32 (103 characters).
    // Coin-specific child encoding is performed by Wallet Platform after soft derivation. The
    // caller's pub was validated in prepareExternalBackupPub before any ceremony ran; the local
    // backup and BitGo pubs are checked here.
    if (
      slot === 'ed25519Multisig' &&
      (!bitgoKeychain.pub ||
        !isDerivableEd25519Pub(bitgoKeychain.pub) ||
        (localBackupKeychain !== undefined &&
          (!localBackupKeychain.pub || !isDerivableEd25519Pub(localBackupKeychain.pub))))
    ) {
      throw new Error('Safe ed25519Multisig roots are not derivable: expected 64-byte canonical base32 material');
    }

    if (localBackupKeychain === undefined) {
      return { triplet: { userKeychain, bitgoKeychain }, externalBackupPub, providerBackup };
    }

    // createBackup echoes the locally generated plaintext `prv`; the keycard needs only the
    // encryptedPrv, so drop the plaintext before it escapes into the returned triplets.
    const sanitizedBackupKeychain = { ...localBackupKeychain };
    delete sanitizedBackupKeychain.prv;

    return { triplet: { userKeychain, backupKeychain: sanitizedBackupKeychain, bitgoKeychain } };
  }

  /**
   * Phase 2.2 helper — run one MPC ceremony (DKLS for ecdsaMpc, EdDSA for eddsaMpc) via the
   * existing `createMpc` flow with `safeId` threaded through, so the resulting user/backup/bitgo
   * keys land tagged. Returns the [user, backup, bitgo] keychain triplet.
   * @experimental
   */
  private async createMpcRoot(
    slot: 'ecdsaMpc' | 'eddsaMpc',
    safeId: string,
    passphrase: string,
    enterprise: string,
    passcodeEncryptionCode?: string
  ): Promise<KeychainsTriplet> {
    const { userKeychain, backupKeychain, bitgoKeychain } = await coinForRoot(this.bitgo, slot).keychains().createMpc({
      multisigType: 'tss',
      passphrase,
      enterprise,
      safeId,
      originalPasscodeEncryptionCode: passcodeEncryptionCode,
    });
    return { userKeychain, backupKeychain, bitgoKeychain };
  }

  /**
   * List the enterprise's safes the caller is a member of (cursor pagination).
   * GET /api/v2/enterprise/:eId/safes?limit&prevId
   *
   * `cursor` is the opaque `nextCursor` returned by a previous call; page forward until
   * `nextCursor` is absent.
   * @experimental
   */
  async list(params: ListSafesOptions = {}): Promise<{ safes: Safe[]; nextCursor?: string }> {
    // SDK exposes an opaque cursor; WP speaks prevId/nextBatchPrevId (v2 list convention).
    const query: { limit?: number; prevId?: string } = {};
    if (params.limit !== undefined) {
      query.limit = params.limit;
    }
    if (params.cursor !== undefined) {
      query.prevId = params.cursor;
    }
    const response = await this.bitgo.get(this.url()).query(query).result();
    const { safes, nextBatchPrevId } = decodeWithCodec(ListSafesResponse, response, 'ListSafesResponse');
    return {
      safes: safes.map((safeData) => new Safe(this.bitgo, safeData)),
      nextCursor: nextBatchPrevId,
    };
  }

  /**
   * Fetch a single safe by id. Non-members get a 404 (existence is not leaked).
   * GET /api/v2/enterprise/:eId/safes/:safeId
   * @experimental
   */
  async get(params: GetSafeOptions): Promise<Safe> {
    const response = await this.bitgo.get(this.url(`/${params.id}`)).result();
    const safeData = decodeWithCodec(SafeData, response, 'SafeData');
    return new Safe(this.bitgo, safeData);
  }
}
