import * as t from 'io-ts';
import { httpRoute, httpRequest, optional } from '@api-ts/io-ts-http';
import { MultisigRootKeyType } from '@bitgo/public-types';
import { BitgoExpressError } from '../../schemas/error';

/**
 * A caller-supplied multisig backup root (bring your own key). The backup private key never reaches
 * BitGo Express.
 */
export const SafeMultisigRootKeyOptions = t.type({
  /** Slot ①: the backup root xpub. Slot ④: an ed25519 StrKey, or a 103-character derivable public key */
  backupXpub: t.string,
});

/**
 * Caller-supplied backup roots, keyed by multisig slot. Only `secp256k1Multisig` and `ed25519Multisig`
 * are accepted; any other slot decodes here but is rejected in `sdk-core` (`createSafeKeys`) before a
 * ceremony runs.
 */
export const SafeMultisigRoots = t.partial({
  secp256k1Multisig: SafeMultisigRootKeyOptions,
  ed25519Multisig: SafeMultisigRootKeyOptions,
});

/**
 * KRS-held backup roots: the provider mints and custodies the backup root for the named multisig
 * slots; the SDK never sees its private key. Mutually exclusive with `multisigRoots` — rejected in
 * `sdk-core` before the safe is created. `slots` defaults to both multisig slots.
 */
export const SafeBackupKeyProvider = t.intersection([
  t.type({
    /** Registered KRS provider name, e.g. `coincover` */
    provider: t.string,
  }),
  // `optional()` inside `t.type` yields a required key typed `| undefined`, which a JSON body
  // cannot carry; `t.partial` makes `slots` genuinely absent-able.
  t.partial({
    /** Multisig slots whose backup root the provider holds; defaults to both multisig slots */
    slots: t.array(MultisigRootKeyType),
  }),
]);

/**
 * Path parameters for one-shot Safe generation.
 */
export const GenerateSafeParams = {
  /** Enterprise public id that owns the safe */
  enterpriseId: t.string,
} as const;

/**
 * Request body for one-shot Safe generation.
 *
 * `enabledRootSlots` is decided by the server at initialize (Flipt); do not send it here.
 */
export const GenerateSafeBody = {
  /** Safe label */
  label: t.string,
  /** Passphrase used to encrypt locally generated root user/backup keys and to run MPC ceremonies */
  passphrase: t.string,
  /**
   * Bring-your-own backup key per multisig slot. A listed slot gets this backup root public key instead
   * of a locally generated backup key; the SDK never sees its private key. Declared to BitGo at
   * initialize, so it also needs the external backup root feature enabled for the enterprise.
   */
  multisigRoots: optional(SafeMultisigRoots),
  /**
   * KRS-held backup roots. A provider is used instead of `multisigRoots`, never with it; `slots`
   * defaults to both multisig slots.
   */
  backupKeyProvider: optional(SafeBackupKeyProvider),
} as const;

/**
 * Response body for one-shot Safe generation.
 */
export const GenerateSafeResponse = {
  /** The newly created, finalized safe */
  200: t.UnknownRecord,
  /** Bad request */
  400: BitgoExpressError,
} as const;

/**
 * Generate Safe
 *
 * One-shot Wallet Safe creation for hot custody. Runs locally on BitGo Express:
 *
 * 1. Initialize the safe on BitGo (metadata only).
 * 2. Run the enabled root-key ceremonies on this machine (multisig keygen + MPC), encrypted with `passphrase`.
 * 3. Finalize the safe with the minted root key ids.
 *
 * If a ceremony fails, the SDK archives the half-created safe and throws with the per-slot failure list.
 * Create a new safe and retry.
 *
 * ⓘ This endpoint must be called through BitGo Express. `POST /api/v2/enterprise/{enterpriseId}/safes`
 * (without `/generate`) is the server-side initialize-only call and does not run local crypto.
 *
 * ⓘ Production Express requires TLS. The passphrase never leaves the Express host.
 *
 * @operationId express.v2.safes.generate
 * @tag Express
 * @private
 */
export const PostGenerateSafe = httpRoute({
  path: '/api/v2/enterprise/{enterpriseId}/safes/generate',
  method: 'POST',
  request: httpRequest({
    params: GenerateSafeParams,
    body: GenerateSafeBody,
  }),
  response: GenerateSafeResponse,
});
