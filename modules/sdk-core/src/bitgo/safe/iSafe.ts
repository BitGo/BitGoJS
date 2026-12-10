/**
 * @prettier
 *
 * @experimental The safe client surface is experimental and may change (including breaking
 * changes) before the public release.
 */
// Wire/data shapes are owned by @bitgo/public-types — import them where needed rather than
// re-exporting from sdk-core.
import type {
  FreezeSafeBody,
  MultisigRootKeyType,
  SafeData,
  SafePermission,
  SafeRootKeys,
  SafeShareData,
  SafeShareKeychain,
  SafeShareState,
  WebAuthnOtpDevice,
} from '@bitgo/public-types';
import type { EncryptionVersion } from '../../api/types';
import type { Wallet, WalletShare } from '../wallet';
import type { WebAuthnProvider } from '../webauthn';
import type { RequestKeycardAccessResult, SafeKeycardMaterial } from './keycard';
import type { BackupKeyProviderOptions } from './iSafes';

/** @experimental */
export interface InitializeSafeOptions {
  label: string;
  /**
   * Multisig slots whose backup root is external, i.e. not generated and encrypted by the SDK.
   * Omit when every backup root is local.
   */
  externalBackupSlots?: MultisigRootKeyType[];
  /** KRS provider holding the declared slots' backup roots. Omit for BYOK or local backup roots. */
  backupKeyProvider?: BackupKeyProviderOptions['provider'];
}

/** @experimental */
export interface UpdateSafeOptions {
  label: string;
}

/**
 * Phase 3 — the client hands back the 12 key ids it created in Phase 2.
 * @experimental
 */
export interface FinalizeSafeOptions {
  rootKeys: SafeRootKeys;
}

/**
 * Sharing ONE safe wallet with a non-member rides the existing wallet-share handshake,
 * so the result is the existing WalletShare shape.
 */
export type WalletShareData = WalletShare;

// ---- per-safe operation options ----

export interface CreateSafeWalletOptions {
  coin: string;
  label: string;
  passphrase: string;
  type?: 'hot';
  /**
   * Mint scheme: `onchain` (default) uses the independent multisig root slot for the coin's
   * curve; `tss` uses the MPC root slot. Independent of the coin's default wallet multisig type.
   */
  multisigType?: 'onchain' | 'tss';
}

interface AddSafeMemberBase {
  permissions: SafePermission[];
  /** required when 'spend' is included — the 4 root user keys ECDH-re-encrypted to the invitee */
  keychains?: SafeShareKeychain[];
  message?: string;
  /** when true, suppress the invitation email that would otherwise be sent to `email` */
  disableEmail?: boolean;
}

/** Add a member by either `userId` or `email` — exactly one is required. */
export type AddSafeMemberOptions =
  | (AddSafeMemberBase & { userId: string; email?: never })
  | (AddSafeMemberBase & { email: string; userId?: never });

export interface AddSafeWalletMemberOptions {
  walletId: string;
  /** required — sharing re-encrypts the user key, which needs hardened derivation from the passphrase */
  walletPassphrase: string;
  email?: string;
  permissions?: string[];
  message?: string;
}

export type AcceptSafeShareAsSpenderOptions = {
  safeShareId: string;
  userPassword: string;
  newWalletPassphrase?: string;
};
export type AcceptSafeShareAsNonSpenderOptions = {
  safeShareId: string;
};
export type AcceptSafeShareOptions = AcceptSafeShareAsSpenderOptions | AcceptSafeShareAsNonSpenderOptions;

/**
 * Register a PRF passkey on every user root of the safe. The device must be PRF-capable
 * and already enrolled on the caller's account.
 * @experimental
 */
export interface RegisterSafePasskeyOptions {
  device: WebAuthnOtpDevice;
  safePassphrase: string;
  provider: WebAuthnProvider;
  /** Encryption version for the PRF-wrapped blobs; defaults to the SDK default (mirrors wallet attach). */
  encryptionVersion?: EncryptionVersion;
}

/**
 * Remove a PRF passkey from every user root. `safePassphrase` is verified client-side
 * (decrypts a user root) before the server is called.
 * @experimental
 */
export interface RemoveSafePasskeyOptions {
  device: WebAuthnOtpDevice;
  safePassphrase: string;
}

export interface RegisterSafePasskeyResponse {
  otpDeviceId: string;
  updatedKeys: string[];
}

/**
 * @experimental
 */
export interface ISafe {
  id(): string;
  enterpriseId(): string;
  label(): string;
  status(): SafeData['status'];
  url(extra?: string): string;
  createWallet(params: CreateSafeWalletOptions): Promise<Wallet>;
  update(params: UpdateSafeOptions): Promise<SafeData>;
  // whole-safe: view/admin/spend/dapp; spend opens a key share (also how a spender services a
  // safeShareRequests entry in UMS orgs)
  addMember(params: AddSafeMemberOptions): Promise<SafeData>;
  // share ONE safe wallet, not the whole safe
  addMemberToWallet(params: AddSafeWalletMemberOptions): Promise<WalletShareData>;
  listShares(params?: { state?: SafeShareState }): Promise<SafeShareData[]>;
  acceptShare(params: AcceptSafeShareOptions): Promise<SafeShareData>;
  registerPasskey(params: RegisterSafePasskeyOptions): Promise<RegisterSafePasskeyResponse>;
  removePasskey(params: RemoveSafePasskeyOptions): Promise<void>;
  /**
   * Request keycard regeneration access for this safe (WCN-3921 route contract). Returns the
   * granted access window, the pending approval the request created when another enterprise
   * admin must approve, or the id of the approval already pending from an earlier request.
   * Gated server-side by the `wp_safe_keycard_access` flag.
   * @experimental
   */
  requestKeycardAccess(): Promise<RequestKeycardAccessResult>;
  /**
   * Claim the safe's keycard material (root triplets + optional passcode encryption code)
   * once keycard access has been granted. Wire shapes are decoded minimally; the exact PA
   * serialization is owned by the WP routes. The material also carries the safe's
   * `externalBackupSlots`; `buildSafeKeycardRoots` reads it from the material, and callers pass
   * it to `generateSafeQrData`.
   * @experimental
   */
  claimKeycardMaterial(): Promise<SafeKeycardMaterial>;
  freeze(params?: FreezeSafeBody): Promise<SafeData>;
  archive(): Promise<SafeData>;
  toJSON(): SafeData;
}
