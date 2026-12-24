import type { KeyBulkUpdateResponse } from '@bitgo/public-types';
import { EncryptionVersion, IEncryptionSession, IRequestTracer } from '../../api';
import { KeychainsTriplet, KeyPair } from '../baseCoin';
import { BitgoPubKeyType } from '../utils/tss/baseTypes';
import { IWallet } from '../wallet';
import { BitGoKeyFromOvcShares, OvcToBitGoJSON } from './ovcJsonCodec';

export type KeyType = 'tss' | 'independent' | 'blsdkg';

export interface WebauthnInfo {
  prfSalt: string;
  otpDeviceId: string;
  encryptedPrv: string;
  /** Required by POST /key to validate the PRF salt; not needed on the PUT /key/:id update path. */
  enterpriseId?: string;
}

import type { WebauthnKeyEncryptionInfo } from '../wallet/iWallets';
export type { WebauthnKeyEncryptionInfo };

export type SourceType = 'bitgo' | 'backup' | 'user' | 'cold';

export type WebauthnFmt = 'none' | 'packed' | 'fido-u2f';

export interface WebauthnAuthenticatorInfo {
  credID: string;
  fmt: WebauthnFmt;
  publicKey: string;
}

export interface KeychainWebauthnDevice {
  otpDeviceId: string;
  authenticatorInfo: WebauthnAuthenticatorInfo;
  // salt for the webauthn prf extension
  prfSalt: string;
  // Wallet private key encrypted to webauthn derived password
  encryptedPrv: string;
}

export interface Keychain {
  id: string;
  pub?: string;
  prv?: string;
  provider?: string;
  encryptedPrv?: string;
  // Required for MPCV2 keys where we reduce the amount of data needed for the keycard.
  // Contains the party's private scalar (s_i) as private key material, CBOR-encoded
  // and encrypted with the wallet passphrase. This is only generated client side and
  // is not sent to WP.
  reducedEncryptedPrv?: string;
  derivationPath?: string;
  derivedFromParentWithSeed?: string;
  /** BIP44 path from the safe parent: `m/44'/<coinType>'/<slot>'/<account>'` (user / MPC children) or its soft twin `m/44/<coinType>/<slot>/<account>` (multisig co-signers). @experimental */
  derivedFromParentWithPath?: string;
  /** Safe root key id this child key was derived from (WCN-1172). */
  parent?: string;
  /**
   * The KRS provider's id for this key (`Key.providerMetadata.keyId` in wallet-platform).
   * Set only on a provider-issued backup root of a Safe, where `provider` names the KRS.
   * The safe keycard prints it and recovery uses it to match the card against the root the
   * provider holds. @experimental
   */
  keyId?: string;
  /**
   * The KRS provider's issuance proof for a Safe backup root, as wallet platform serializes it
   * (`Key.providerMetadata`). The SDK re-verifies it before the root is used.
   * @experimental
   */
  providerMetadata?: { keyId: string; signedPayload: string; signature: string };
  commonPub?: string;
  commonKeychain?: string;
  keyShares?: ApiKeyShare[];
  walletHSMGPGPublicKeySigs?: string;
  hsmType?: BitgoPubKeyType;
  type: KeyType;
  source?: SourceType;
  coinSpecific?: { [coinName: string]: unknown };
  // Alternative encryptedPrv using webauthn and the prf extension
  webauthnDevices?: KeychainWebauthnDevice[];
  // Ethereum address derived from xpub
  ethAddress?: string;
}

export type OptionalKeychainEncryptedKey = Pick<Keychain, 'encryptedPrv' | 'webauthnDevices'>;

export type KeychainWithEncryptedPrv = Omit<Keychain, 'encryptedPrv'> & {
  encryptedPrv: string;
};

export interface ChangedKeychains {
  [pubkey: string]: string;
}

export interface ListKeychainsResult {
  keys: Keychain[];
  nextBatchPrevId?: string;
  /** Total of the listed keychains — the count of the list's own query (WCN-2084 total-count support). */
  totalCount?: number;
}

export interface GetKeychainOptions {
  id: string;
  xpub?: string;
  ethAddress?: string;
  reqId?: IRequestTracer;
}

export interface ListKeychainOptions {
  limit?: number;
  prevId?: string;
  /**
   * When present, the listing is scoped to the keys of the safe with this public id instead of
   * the caller's coin-wide key set. Requires safe admin; the response still carries only the
   * caller's own `users[]` envelopes. The result set is coin-independent (the same safe yields
   * the same keys for any coin's keychains()), so any coin may be used for the walk.
   */
  safeId?: string;
  /**
   * Opt-in slim response for the password-rotation walk (WCI-2309). Forwarded as the
   * `envelopeOnly=true` query param; the server then returns a slim key shape (a subset
   * of `Keychain` sufficient for password rotation: id, pub, type, source, the caller's
   * encryptedPrv, coinSpecific.ofc.features). Older servers ignore the param and return
   * full keychains, so opting in degrades gracefully.
   */
  envelopeOnly?: boolean;
}

export type KeychainPasswordUpdateStatus = 'updated' | 'skipped';

export interface KeychainPasswordUpdateProgress {
  status: KeychainPasswordUpdateStatus;
  currentKeychainId?: string;
  /**
   * Truthful total of the listed keychains (`totalCount` from the backend, WCN-2084).
   * Every listed record reports an outcome (updated | skipped), so `completed` reaches
   * this total exactly on any account composition.
   */
  total?: number;
}

export type KeychainPasswordUpdateProgressCallback = (progress: KeychainPasswordUpdateProgress) => void;

export interface UpdatePasswordOptions {
  oldPassword: string;
  newPassword: string;
  /**
   * Envelope version to emit for the re-encrypted keychains. Defaults to preserving each
   * keychain's existing envelope version (no forced migration). Pass `2` to opt in to the
   * Argon2id upgrade for v1 (SJCL) keychains once the caller is ready (e.g. after the
   * Sept 15 breaking-change window closes).
   */
  encryptionVersion?: EncryptionVersion;
  /** Reuse one password-derived session across all matching keychains. */
  encryptionSession?: IEncryptionSession;
  /**
   * Rotate the passphrase of the safe with this public id instead of the caller's
   * coin-wide key set. This flips the method's contract — the two modes are NOT interchangeable:
   *
   * - WITHOUT `safeId` (legacy): walks all of the caller's coin-scoped keychains, silently
   *   skips keychains that fail to decrypt, returns a `changedKeys` map, and persists NOTHING —
   *   persistence is the caller's job.
   * - WITH `safeId` (safe mode): walks only the safe's keychains (requires safe admin),
   *   decrypts every envelope up-front and fails FAST with `IncorrectPasswordError` on the
   *   first undecryptable one (zero writes), re-encrypts with a single shared encryption
   *   session, and persists everything ATOMICALLY server-side via the batch endpoint
   *   (`PUT /api/v2/key/bulk`, per-key compare-and-swap against the old envelope). Resolves
   *   with the batch response, not a `changedKeys` map. Note that in this mode the envelopes
   *   are emitted at the shared session's version (`encryptionVersion`, default v2), not
   *   per-keychain source versions.
   */
  safeId?: string;
  /**
   * Optional observer invoked once per listed keychain record (`updated` or `skipped`) during password
   * rotation. Legacy mode (no `safeId`) only: safe mode persists through the bulk key endpoint and never
   * invokes it.
   */
  progressCallback?: KeychainPasswordUpdateProgressCallback;
  /**
   * Opt-in cooperative-yielding boundary: after every N listed keychain records handled by a rotation
   * loop (updated, skipped, or missing-envelope), yield control back to the host event loop so it can
   * process I/O, worker messages, or repaints between bounded stretches of keychain crypto. The yield
   * is always a macrotask, chosen per host environment by the SDK's shared `yieldToEventLoop` helper:
   * - Node-like runtimes (`process.versions.node` present): `setTimeout(0)` — an unclamped macrotask.
   * - Browser user agents and dedicated web workers (no `process.versions.node`):
   *   `MessageChannel.postMessage` — a macrotask that, unlike nested `setTimeout(0)` chains, is
   *   neither clamped to >=4ms after five nesting levels nor throttled in background tabs.
   * Must be a positive safe integer. When omitted, no yield is ever scheduled and the existing
   * behavior is preserved exactly.
   */
  yieldEvery?: number;
}

export interface UpdateSingleKeychainPasswordOptions {
  keychain?: Keychain;
  oldPassword?: string;
  newPassword?: string;
  /**
   * Envelope version to emit. Defaults to preserving the source envelope's version.
   * Pass `2` to opt in to the Argon2id upgrade.
   */
  encryptionVersion?: EncryptionVersion;
  /** Reuse one password-derived session for this keychain's new envelope. */
  encryptionSession?: IEncryptionSession;
}

/**
 * Parameters for Keychains.upgradeEncryption
 * @property {Keychain} keychain - the keychain as read from BitGo; its `encryptedPrv` is the envelope to upgrade.
 *   Only `id`, `encryptedPrv`, `pub` and `coinSpecific` are read.
 * @property {string} passphrase - the passphrase that decrypts `keychain.encryptedPrv`
 * @property {IRequestTracer} reqId - optional reqId
 */
export interface UpgradeKeychainEncryptionOptions {
  keychain: Pick<Keychain, 'id' | 'encryptedPrv' | 'pub' | 'coinSpecific'>;
  passphrase: string;
  reqId?: IRequestTracer;
}

/** Why an upgrade of a key's stored encryption was not attempted or not needed. */
export enum KeyEncryptionUpgradeSkipReason {
  /** The key already uses the latest format. */
  AlreadyUpgraded = 'alreadyUpgraded',
  /** The key was changed elsewhere since it was read, so it was left as is. */
  KeyChanged = 'keyChanged',
  /** There is no stored private key to upgrade. */
  NoPrivateKey = 'noPrivateKey',
}

/** Why an upgrade of a key's stored encryption failed. The key is left unchanged and can be upgraded later. */
export enum KeyEncryptionUpgradeFailureReason {
  /** The re-encrypted key did not check out, so it was not saved. */
  VerificationFailed = 'verificationFailed',
  /** BitGo is not accepting upgrades right now. Try again later. */
  Unavailable = 'unavailable',
  /** Any other failure, such as a wrong passphrase or a network error. */
  Error = 'error',
}

/**
 * Outcome of upgrading the stored encryption of a key.
 * - `{ upgraded: true }`: the key now uses the latest format.
 * - `{ upgraded: false, skipped }`: no upgrade was attempted or needed; `skipped` says why.
 * - `{ upgraded: false, failed }`: the key was left unchanged and can be upgraded on a later attempt;
 *   `failed` says why.
 */
export type KeyEncryptionUpgradeResult =
  | { upgraded: true }
  | { upgraded: false; skipped: KeyEncryptionUpgradeSkipReason }
  | { upgraded: false; failed: KeyEncryptionUpgradeFailureReason };

/**
 * Parameters for the rotateKeychain method for ofc multi-user-key
 * @property {string} id - the public id of the keychain
 * @property {string} password - the user password use to encrypt/decrypt the private key
 * @property {IRequestTracer} reqId - optional reqId
 */
export type RotateKeychainOptions =
  | {
      id: string;
      password: string;
      reqId?: IRequestTracer;
      encryptionVersion?: EncryptionVersion;
    }
  | {
      id: string;
      pub: string;
      encryptedPrv: string;
      reqId?: IRequestTracer;
    };

export interface AddKeychainOptions {
  pub?: string;
  commonPub?: string;
  commonKeychain?: string;
  encryptedPrv?: string;
  type?: string;
  keyType?: KeyType;
  source?: string;
  originalPasscodeEncryptionCode?: string;
  enterprise?: string;
  derivedFromParentWithSeed?: string;
  /** BIP44 path from the safe parent: `m/44'/<coinType>'/<slot>'/<account>'` (user / MPC children) or its soft twin `m/44/<coinType>/<slot>/<account>` (multisig co-signers). @experimental */
  derivedFromParentWithPath?: string;
  /** Safe user-root key id this child was derived from. @experimental */
  parent?: string;
  disableKRSEmail?: boolean;
  provider?: string;
  reqId?: IRequestTracer;
  krsSpecific?: any;
  keyShares?: ApiKeyShare[];
  userGPGPublicKey?: string;
  backupGPGPublicKey?: string;
  algoUsed?: string;
  isDistributedCustody?: boolean;
  // indicates if the key is MPCv2 or not
  isMPCv2?: boolean;
  coinSpecific?: { [coinName: string]: unknown };
  /** WebAuthn devices that have an additional encrypted copy of the private key, keyed by PRF-derived passphrases.
   *  @deprecated Use {@link webauthnInfo} instead — the backend reads `webauthnInfo` (single object), not `webauthnDevices`. */
  webauthnDevices?: WebauthnInfo[];
  /** Single webauthn device to atomically attach during key creation.
   *  Sent as `webauthnInfo` in the POST /key body so the backend can link
   *  the passkey to the keychain in the same request. */
  webauthnInfo?: WebauthnInfo;
  /** Public id of the safe this key is a root of (Wallet Safes v1). When set, the backend tags
   *  the key with the safe and stamps its curve server-side. @experimental */
  safeId?: string;
}

export interface ApiKeyShare {
  from: 'user' | 'backup' | 'bitgo';
  to: 'user' | 'backup' | 'bitgo';
  publicShare: string;
  privateShare: string;
  privateShareProof?: string;
  paillierPublicKey?: string;
  n?: string;
  vssProof?: string;
}

export interface CreateBackupOptions {
  provider?: string;
  source?: string;
  disableKRSEmail?: boolean;
  krsSpecific?: any;
  type?: string;
  keyType?: KeyType;
  reqId?: IRequestTracer;
  commonPub?: string;
  commonKeychain?: string;
  prv?: string;
  encryptedPrv?: string;
  passphrase?: string;
  encryptionVersion?: EncryptionVersion;
  /** Code the backup root's encryptedPrv is additionally wrapped under server-side, so a
   *  regenerated keycard can re-derive it (WCN-3922). Forwarded by `add` on the wire. @experimental */
  originalPasscodeEncryptionCode?: string;
  /** Public id of the safe this backup key is a root of (Wallet Safes v1). @experimental */
  safeId?: string;
  /** Enterprise the backup key is created for; forwarded by `add` on the wire. */
  enterprise?: string;
}

export interface CreateBitGoOptions {
  source?: 'bitgo';
  enterprise?: string;
  reqId?: IRequestTracer;
  keyType?: KeyType;
  isDistributedCustody?: boolean;
  /** Public id of the safe this BitGo key is a root of (Wallet Safes v1). @experimental */
  safeId?: string;
}

export type DecryptedRetrofitPayload = {
  decryptedUserKey: string;
  decryptedBackupKey: string;
  walletId: string;
};

export interface CreateMpcOptions {
  multisigType: 'onchain' | 'tss';
  passphrase?: string;
  originalPasscodeEncryptionCode?: string;
  enterprise?: string;
  retrofit?: DecryptedRetrofitPayload;
  webauthnInfo?: WebauthnKeyEncryptionInfo;
  encryptionVersion?: EncryptionVersion;
  /** Public id of the safe these MPC root keys belong to (Wallet Safes v1). Threaded through the
   *  ceremony so the resulting user/backup/bitgo keys land tagged. @experimental */
  safeId?: string;
}

/**
 * Keycard flow: recreateMpc derives the MPCv1 seed material from the wallet's keycard boxes,
 * unlocking the session and fetching the passcode encryption code via passcoderecovery before
 * decrypting the boxes locally.
 */
export interface RecreateMpcKeycardOptions extends Omit<CreateMpcOptions, 'retrofit' | 'multisigType'> {
  /** Names the coin in the passcoderecovery URL. */
  coin: string;
  walletId: string;
  /** New wallet password the recreated MPC keys are encrypted under. */
  passphrase: string;
  otp: string;
  enterprise: string;
  /** Keycard boxes — A: user key, B: backup key, D: wallet passphrase. */
  encryptedMaterial: {
    encryptedUserKey: string;
    encryptedBackupKey: string;
    encryptedWalletPassphrase: string;
  };
  /** Mutually exclusive with the retrofit payload; never sent on the keycard flow. */
  retrofit?: never;
}

/**
 * Pre-decrypted flow: recreateMpc consumes a caller-supplied retrofit payload directly and
 * skips its own OTP unlock, passcoderecovery, and keycard decrypt steps. The caller must
 * already hold an unlocked session.
 */
export interface RecreateMpcRetrofitOptions extends Omit<CreateMpcOptions, 'retrofit' | 'multisigType'> {
  walletId: string;
  /** New wallet password the recreated MPC keys are encrypted under. */
  passphrase: string;
  otp: string;
  enterprise: string;
  /** Pre-decrypted MPCv1 signing materials; replaces the passcoderecovery and keycard
   *  decrypt steps. */
  retrofit: DecryptedRetrofitPayload;
  /** Mutually exclusive with the keycard flow; never sent on the payload flow. */
  coin?: never;
  encryptedMaterial?: never;
}

/** The two seed sources are mutually exclusive: keycard boxes or a pre-decrypted retrofit payload. */
export type RecreateMpcOptions = RecreateMpcKeycardOptions | RecreateMpcRetrofitOptions;

export interface GetDecryptedRetrofitKeysWithPasswordOptions {
  /** Hot self-custodial MPCv1 wallet being retrofitted; both keychain ids must belong to it. */
  walletId: string;
  userKeychainId: string;
  backupKeychainId: string;
  /** Current wallet passphrase; decrypts the stored v1 envelopes. */
  passphrase: string;
  reqId?: IRequestTracer;
}

export interface RetrofitMpcWithPasswordOptions {
  /** Hot self-custodial MPCv1 wallet being retrofitted; both keychain ids must belong to it. */
  walletId: string;
  userKeychainId: string;
  backupKeychainId: string;
  /** Current wallet passphrase; decrypts the stored v1 envelopes. */
  passphrase: string;
  /** New wallet password the new MPCv2 keys are encrypted under; pass the same value as
   *  passphrase to keep the wallet password unchanged. */
  newPassphrase: string;
  /** Unlocks the session after the keychain fetch and decrypt, before the ceremony. */
  otp: string;
  enterprise: string;
  /** Envelope version for the new MPCv2 keys; forwarded so the regenerated keycard matches. */
  encryptionVersion?: EncryptionVersion;
  /** Passkey envelope for the new user key, forwarded like wallet creation; validated at
   *  key creation, after the DKG. */
  webauthnInfo?: WebauthnKeyEncryptionInfo;
  /** Wires the new keycard's box-D recovery, as the keycard flow passes to recreateMpc. */
  originalPasscodeEncryptionCode?: string;
}

export interface GetKeysForSigningOptions {
  reqId?: IRequestTracer;
  wallet?: IWallet;
}

export interface GetSigningKeyApi {
  userId: string;
  userEmail: string;
  derivedPubkey: string;
  // These are present when user fetches their own ecdh keychain for signing.
  derivationPath?: string;
  ecdhKeychain?: string;
}

export interface EcdhDerivedKeypair {
  derivedPubKey: string; // Hex string
  derivationPath: string; // Derivation path of the keypair
  xprv: string;
}

export enum KeyIndices {
  USER = 0,
  BACKUP = 1,
  BITGO = 2,
}

export interface IKeychains {
  get(params: GetKeychainOptions): Promise<Keychain>;
  list(params?: ListKeychainOptions): Promise<ListKeychainsResult>;
  updatePassword(params: UpdatePasswordOptions & { safeId: string }): Promise<KeyBulkUpdateResponse>;
  updatePassword(params: UpdatePasswordOptions): Promise<ChangedKeychains>;
  updateSingleKeychainPassword(params?: UpdateSingleKeychainPasswordOptions): Promise<Keychain>;
  getEncryptionVersion(ciphertext: string): EncryptionVersion;
  reencryptAsV2(encryptedPrv: string, passphrase: string): Promise<string>;
  /**
   * Upgrades the stored encryption of this key to the latest format, using the same passphrase.
   * Never throws; returns what happened.
   */
  upgradeEncryption(params: UpgradeKeychainEncryptionOptions): Promise<KeyEncryptionUpgradeResult>;
  create(params?: { seed?: Buffer; isRootKey?: boolean }): KeyPair;
  add(params?: AddKeychainOptions): Promise<Keychain>;
  createBitGo(params?: CreateBitGoOptions): Promise<Keychain>;
  createBackup(params?: CreateBackupOptions): Promise<Keychain>;
  getKeysForSigning(params?: GetKeysForSigningOptions): Promise<Keychain[]>;
  createMpc(params: CreateMpcOptions): Promise<KeychainsTriplet>;
  recreateMpc(params: RecreateMpcOptions): Promise<KeychainsTriplet>;
  getDecryptedRetrofitKeysWithPassword(
    params: GetDecryptedRetrofitKeysWithPasswordOptions
  ): Promise<DecryptedRetrofitPayload>;
  retrofitMpcWithPassword(params: RetrofitMpcWithPasswordOptions): Promise<KeychainsTriplet>;
  createTssBitGoKeyFromOvcShares(ovcOutput: OvcToBitGoJSON, enterprise?: string): Promise<BitGoKeyFromOvcShares>;
  createUserKeychain(
    userPassword: string,
    encryptionVersion?: EncryptionVersion,
    session?: IEncryptionSession
  ): Promise<Keychain>;
  rotateKeychain(params: RotateKeychainOptions): Promise<Keychain>;
}
