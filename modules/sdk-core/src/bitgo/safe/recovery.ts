/**
 * @prettier
 *
 * @experimental WRW-facing safe recovery entry points.
 */
import { Buffer } from 'buffer';
import { randomBytes } from 'crypto';
import { bip32 } from '@bitgo/utxo-lib';
import { coins, MAX_BIP32_INDEX, UtxoCoin } from '@bitgo/statics';
import type { RootKeyType } from '@bitgo/public-types';
import {
  buildSafeBip44Path,
  decodeDerivableEd25519Pub,
  decodeEd25519StrKeyPublicKey,
  deriveSafeChildEd25519Hardened,
  deriveSafeChildTriplet,
  Ed25519ChainCodeEntryCodec,
  encodeEd25519ChainCode,
  ExternalBackupEntryCodec,
  getSafeBip44CoinType,
  parseSafeBip44Path,
  parseSafeKeycardBox,
  toSoftTwinPath,
  getEd25519MultisigCoinEncoders,
  type ExternalBackupRoot,
  type SafeKeycardRootEntry,
  type SafeKeycardRoots,
} from '@bitgo/sdk-lib-safes';
import {
  assertValidExternalEd25519Signer,
  signEd25519Extended,
  softDeriveChildPubEd25519AtPath,
  softDeriveChildPrvEd25519AtPath,
  type Ed25519ExtendedKeyParts,
  type ExternalEd25519Signer,
} from './derivableEd25519Pub';
import { DklsVrfUtils, MpsVrfUtils } from '@bitgo/sdk-lib-mpc';
import { BitGoBase } from '../bitgoBase';
import { IncorrectPasswordError } from '../errors';
import { parseSafeMpcKeyEnvelopes } from '../utils/tss/keyShareEnvelope';

export type DecryptedMpcSafeRoot = { signing: Buffer; vrf: Buffer };

export type OnchainSafeRoot = { user: string; backup: string; bitgo: string };
/**
 * `backup` is the decrypted xprv for a local backup root, or {@link ExternalBackupRoot} (public key
 * only) when the backup root is external: caller-supplied (BYOK) or provider-held.
 */
export type OnchainSafeRootWithExternal = { user: string; backup: string | ExternalBackupRoot; bitgo: string };
export type MpcSafeRoot = { user: DecryptedMpcSafeRoot; backup: DecryptedMpcSafeRoot; bitgo: string };
export type Ed25519MultisigSafeRoot = {
  user: string;
  backup: { prv: string; chainCode: string };
  bitgo: string;
};
export type Ed25519MultisigSafeRootWithExternal = {
  user: string;
  backup: { prv: string; chainCode: string } | ExternalBackupRoot;
  bitgo: string;
};

export type Secp256k1MultisigChildKeys = {
  user: { prv: string; pub: string };
  backup: { prv: string; pub: string };
  bitgo: { pub: string };
};

/** `backup.prv` is absent for an external backup root unless `externalBackupRootPrv` was supplied. */
export type Secp256k1ExternalBackupChildKeys = {
  user: { prv: string; pub: string };
  backup: { prv?: string; pub: string };
  bitgo: { pub: string };
};

export type MpcChildKeys = {
  commonKeychain: string;
  user: string;
  backup: string;
};

export type EcdsaMpcChildKeys = MpcChildKeys;

export type EddsaMpcChildKeys = MpcChildKeys;

/**
 * A hardened (SLIP-0010) ed25519 child. The `kind` discriminator prevents a raw seed from being
 * mistaken for an extended key downstream — both are 32-byte values that `isValidPub` would accept.
 */
export type SafeEd25519SeedKey = {
  readonly kind: 'seed';
  readonly seed: string; // 32-byte child seed (hex) — the signer input
  readonly pub: string; // 32-byte public key (hex)
};

/**
 * A soft (BIP32-Ed25519) ed25519 child. No 32-byte seed maps back to a soft-derived child, so the
 * signer needs both halves directly: `kL` (the clamped scalar) and `kR` (the nonce prefix).
 */
export type SafeEd25519ExtendedKey = { readonly kind: 'extended' } & Ed25519ExtendedKeyParts<string>; // hex

/**
 * An external ed25519 backup child: only the soft-derived public key is known. The private key
 * stays with its holder, who signs through an {@link ExternalEd25519Signer}.
 */
export type SafeEd25519ExternalKey = { readonly kind: 'external'; readonly pub: string }; // hex

/** The three ed25519 co-signer children. BitGo is pub-only: its private key stays in the HSM. */
export type Ed25519MultisigChildKeys = {
  user: SafeEd25519SeedKey;
  backup: SafeEd25519ExtendedKey;
  bitgo: { readonly pub: string };
};

/**
 * As {@link Ed25519MultisigChildKeys}, for a safe whose backup root may be external. The backup
 * child is an extended key when `externalBackupRootPrv` was supplied, pub-only otherwise.
 */
export type Ed25519ExternalBackupChildKeys = {
  user: SafeEd25519SeedKey;
  backup: SafeEd25519ExtendedKey | SafeEd25519ExternalKey;
  bitgo: { readonly pub: string };
};

export type DerivedSafeWalletKeys =
  | { slot: 'secp256k1Multisig'; path: string; keys: Secp256k1MultisigChildKeys }
  | { slot: 'ecdsaMpc'; path: string; keys: EcdsaMpcChildKeys }
  | { slot: 'eddsaMpc'; path: string; keys: EddsaMpcChildKeys }
  | { slot: 'ed25519Multisig'; path: string; keys: Ed25519MultisigChildKeys };

/**
 * Derived keys for a safe whose backup root may be external. Slots other than the two multisig
 * ones are unchanged.
 */
export type DerivedSafeWalletKeysWithExternal =
  | Exclude<DerivedSafeWalletKeys, { slot: 'secp256k1Multisig' | 'ed25519Multisig' }>
  | { slot: 'secp256k1Multisig'; path: string; keys: Secp256k1ExternalBackupChildKeys }
  | { slot: 'ed25519Multisig'; path: string; keys: Ed25519ExternalBackupChildKeys };

export type SecpSafeRecoverKeyParams =
  | {
      slot: 'secp256k1Multisig';
      /** Absent for signed and unsigned params; present only on the KRS member, so `mode` narrows. */
      mode?: undefined;
      userKey: string;
      backupKey: string;
      bitgoKey: string;
      walletPassphrase?: string;
      /**
       * An address recorded for the wallet, passed through to `coin.recover()`; coins that derive
       * addresses from the keys (UTXO) use it to fail closed on wrong key material.
       */
      walletAddress?: string;
    }
  | {
      slot: 'secp256k1Multisig';
      mode: 'krs';
      /** Re-encrypted user child xprv (SJCL v1 under `walletPassphrase`). */
      userKey: string;
      /** Backup child xpub: the provider holds the private key. */
      backupKey: string;
      bitgoKey: string;
      walletPassphrase: string;
      krsProvider: 'coincover';
      walletAddress?: string;
    };

/**
 * Safe recovery key params for the MPC slots (`ecdsaMpc`, `eddsaMpc`). A discriminated union on
 * `mode`, so the invalid combos are not representable: signed mode always carries the re-encrypted
 * child reduced shares and the ephemeral passphrase; unsigned mode carries only the child common
 * keychain.
 *
 * `broadcast: false` is always set so Safe recovery never auto-broadcasts: WRW's coin-agnostic
 * engine spreads these params into `coin.recover()`, and ICP is the one coin whose `recover()`
 * would otherwise submit the sweep to the network.
 */
type MpcSafeRecoverKeyParams<Slot extends 'ecdsaMpc' | 'eddsaMpc'> =
  | {
      slot: Slot;
      mode: 'signed';
      userKey: string;
      backupKey: string;
      bitgoKey: string;
      walletPassphrase: string;
      isTss: true;
      broadcast: false;
    }
  | {
      slot: Slot;
      mode: 'unsigned';
      bitgoKey: string;
      isTss: true;
      broadcast: false;
    };

export type EcdsaMpcSafeRecoverKeyParams = MpcSafeRecoverKeyParams<'ecdsaMpc'>;
export type EddsaMpcSafeRecoverKeyParams = MpcSafeRecoverKeyParams<'eddsaMpc'>;

/**
 * Slot-2 (ed25519Multisig) safe recovery key params. A discriminated union on `mode`, so the invalid
 * combos are not representable: signed mode always carries the lazy signer and never a `backupKey`,
 * unsigned mode always carries the encoded `backupKey` and never a signer or passphrase.
 *
 * `rootAddress` is the wallet's on-chain address. For ALGO it's the 2-of-3 multisig address over the
 * three child pubs — derivable here, but `recover()` still requires it as input. Note this is
 * *derived*, not independently verified against a known wallet address; callers with a recorded
 * address should cross-check it themselves. For HBAR this field is omitted so the caller's
 * network-assigned account ID is neither overwritten nor re-derived; the same goes for XLM, whose
 * base address is network-assigned too. For both, the caller must pass `rootAddress` to `recover()`.
 *
 * KRS mode carries the encrypted user seed, the encoded backup pub and `krsProvider`, and never a
 * signer, so `coin.recover()` takes its KRS path.
 */
export type Ed25519SafeRecoverKeyParams =
  | {
      slot: 'ed25519Multisig';
      mode: 'signed';
      userKey: string;
      bitgoKey: string;
      walletPassphrase: string;
      rootAddress?: string;
      /**
       * Lazy signer for the seedless backup child. The backup child has no seed, so it cannot be
       * seed-signed; and its signature must cover `tx.bytesToSign()`, which only exists once
       * `recover()` builds the tx. So instead of a pre-made signature we pass a closure that holds
       * the private `kL`/`kR` and signs on demand — the private halves never leave it.
       */
      externalBackupSigner: ExternalEd25519Signer;
    }
  | {
      slot: 'ed25519Multisig';
      mode: 'unsigned';
      userKey: string;
      backupKey: string;
      bitgoKey: string;
      rootAddress?: string;
    }
  | {
      slot: 'ed25519Multisig';
      mode: 'krs';
      /** Re-encrypted user child seed in the coin's seed encoding, under `walletPassphrase`. */
      userKey: string;
      /** Backup child pub in the coin's pub encoding: the provider holds the private key. */
      backupKey: string;
      bitgoKey: string;
      walletPassphrase: string;
      krsProvider: 'coincover';
      rootAddress?: string;
    };

export type SafeRecoverKeyParams =
  | SecpSafeRecoverKeyParams
  | Ed25519SafeRecoverKeyParams
  | EcdsaMpcSafeRecoverKeyParams
  | EddsaMpcSafeRecoverKeyParams;

export type DecryptedSafeRoots = {
  secp256k1Multisig: OnchainSafeRoot;
  ed25519Multisig: Ed25519MultisigSafeRoot;
  ecdsaMpc: MpcSafeRoot;
  eddsaMpc: MpcSafeRoot;
};

/**
 * The decrypted roots of a safe keycard whose backup roots may be external (public key only).
 * Assignable from {@link DecryptedSafeRoots}.
 */
export type DecryptedSafeRootsWithExternal = {
  secp256k1Multisig?: OnchainSafeRootWithExternal;
  ed25519Multisig?: Ed25519MultisigSafeRootWithExternal;
  ecdsaMpc?: MpcSafeRoot;
  eddsaMpc?: MpcSafeRoot;
};

export async function decryptSafeKeycard(params: {
  bitgo: BitGoBase;
  userKeyBox: string;
  backupKeyBox: string;
  bitgoKeyBox: string;
  password: string;
}): Promise<Partial<DecryptedSafeRootsWithExternal>> {
  const { bitgo, userKeyBox, backupKeyBox, bitgoKeyBox, password } = params;

  const userRoots = parseSafeKeycardBox(userKeyBox);
  const backupRoots = parseSafeKeycardBox(backupKeyBox);
  const bitgoRoots = parseSafeKeycardBox(bitgoKeyBox);

  // A keycard carries a slot only when all three boxes declare it; anything else is a torn
  // write, not a subset.
  const declaredSlots = new Set(Object.keys(userRoots));
  const sameSet = (other: SafeKeycardRoots) =>
    declaredSlots.size === Object.keys(other).length && Object.keys(other).every((key) => declaredSlots.has(key));
  if (!sameSet(backupRoots) || !sameSet(bitgoRoots)) {
    throw new Error('safe keycard boxes declare inconsistent root slots');
  }

  const decryptRoot = async (root: string): Promise<string> => {
    try {
      return await bitgo.decrypt({ input: root, password });
    } catch (e) {
      throw new IncorrectPasswordError('unable to decrypt the safe keycard with the provided password', e);
    }
  };

  const unwrapMpcRoot = (decrypted: string): DecryptedMpcSafeRoot => {
    try {
      return parseSafeMpcKeyEnvelopes(decrypted);
    } catch (e) {
      throw new IncorrectPasswordError('unable to decrypt the safe keycard with the provided password', e);
    }
  };

  // Only box B's ed25519Multisig slot may carry the derivable `{ prv, chainCode }` object; every
  // other entry — all of boxes A and C, and every non-ed25519 slot in box B — is a bare string and
  // fails closed if it carries the object instead.
  const requireBareString = (entry: SafeKeycardRootEntry): string => {
    if (Ed25519ChainCodeEntryCodec.is(entry)) {
      throw new Error('unexpected ed25519 chain-code entry where a bare string was required');
    }
    if (typeof entry !== 'string') {
      throw new Error('unexpected external backup entry where a bare string was required');
    }
    return entry;
  };

  // An external backup entry carries only the root public key: nothing to decrypt, and no password
  // is needed to read it. Only box B's multisig slots may carry one.
  const toExternalBackupRoot = (entry: SafeKeycardRootEntry): ExternalBackupRoot | undefined => {
    if (!ExternalBackupEntryCodec.is(entry)) {
      return undefined;
    }
    return {
      external: true,
      pub: entry.pub,
      ...(entry.provider === undefined ? {} : { provider: entry.provider }),
      ...(entry.keyId === undefined ? {} : { keyId: entry.keyId }),
    };
  };

  const decryptSecp256k1Backup = async (entry: SafeKeycardRootEntry): Promise<string | ExternalBackupRoot> =>
    toExternalBackupRoot(entry) ?? (await decryptRoot(requireBareString(entry)));

  const decryptEd25519Backup = async (
    entry: SafeKeycardRootEntry
  ): Promise<{ prv: string; chainCode: string } | ExternalBackupRoot> => {
    const external = toExternalBackupRoot(entry);
    if (external) {
      return external;
    }
    if (!Ed25519ChainCodeEntryCodec.is(entry)) {
      throw new Error('ed25519 backup root must carry a chain code');
    }
    return { prv: await decryptRoot(entry.prv), chainCode: entry.chainCode };
  };

  // Only the slots the keycard declares are built — a partial-slot safe yields a subset.
  const has = (slot: keyof DecryptedSafeRoots): boolean => declaredSlots.has(slot);
  const decrypted: Partial<DecryptedSafeRootsWithExternal> = {};

  if (has('secp256k1Multisig')) {
    decrypted.secp256k1Multisig = {
      user: await decryptRoot(requireBareString(userRoots.secp256k1Multisig!)),
      backup: await decryptSecp256k1Backup(backupRoots.secp256k1Multisig!),
      bitgo: requireBareString(bitgoRoots.secp256k1Multisig!),
    };
  }
  if (has('ed25519Multisig')) {
    decrypted.ed25519Multisig = {
      user: await decryptRoot(requireBareString(userRoots.ed25519Multisig!)),
      backup: await decryptEd25519Backup(backupRoots.ed25519Multisig!),
      bitgo: requireBareString(bitgoRoots.ed25519Multisig!),
    };
  }
  if (has('ecdsaMpc')) {
    decrypted.ecdsaMpc = {
      user: unwrapMpcRoot(await decryptRoot(requireBareString(userRoots.ecdsaMpc!))),
      backup: unwrapMpcRoot(await decryptRoot(requireBareString(backupRoots.ecdsaMpc!))),
      bitgo: requireBareString(bitgoRoots.ecdsaMpc!),
    };
  }
  if (has('eddsaMpc')) {
    decrypted.eddsaMpc = {
      user: unwrapMpcRoot(await decryptRoot(requireBareString(userRoots.eddsaMpc!))),
      backup: unwrapMpcRoot(await decryptRoot(requireBareString(backupRoots.eddsaMpc!))),
      bitgo: requireBareString(bitgoRoots.eddsaMpc!),
    };
  }

  return decrypted;
}

/**
 * Derives a Safe wallet's child keys at the BIP44 path for a given slot and account.
 * Supports all four slots: `secp256k1Multisig`, `ed25519Multisig`, `ecdsaMpc`, and `eddsaMpc`.
 *
 * With an external backup root the backup child is derived from the public key alone (relative soft
 * derivation, so a non-master root works). For the two multisig slots `externalBackupRootPrv` — the
 * caller's own backup root private key (xprv for `secp256k1Multisig`, root seed StrKey `S…` for
 * `ed25519Multisig`) — adds the backup child private key for signed recovery, checked against the
 * external root pub; an `ed25519Multisig` holder without it signs via `ExternalEd25519Signer` (see
 * `buildSafeRecoverKeyParams`).
 */
export async function deriveSafeWalletKeys(params: {
  coin: string;
  slot: RootKeyType;
  account: number;
  roots: Partial<DecryptedSafeRoots>;
}): Promise<DerivedSafeWalletKeys>;
export async function deriveSafeWalletKeys(params: {
  coin: string;
  slot: RootKeyType;
  account: number;
  roots: Partial<DecryptedSafeRootsWithExternal>;
  externalBackupRootPrv?: string;
}): Promise<DerivedSafeWalletKeysWithExternal>;
export async function deriveSafeWalletKeys(params: {
  coin: string;
  slot: RootKeyType;
  account: number;
  roots: Partial<DecryptedSafeRootsWithExternal>;
  externalBackupRootPrv?: string;
}): Promise<DerivedSafeWalletKeysWithExternal> {
  if (!Number.isInteger(params.account) || params.account < 0 || params.account > MAX_BIP32_INDEX) {
    throw new Error(`deriveSafeWalletKeys: invalid account '${params.account}'`);
  }

  const { account, roots } = params;
  const path = buildSafeBip44Path(getSafeBip44CoinType(params.coin), params.slot, account);
  const { coinType, slotOrdinal } = parseSafeBip44Path(path);

  if (
    params.externalBackupRootPrv !== undefined &&
    params.slot !== 'secp256k1Multisig' &&
    params.slot !== 'ed25519Multisig'
  ) {
    throw new Error(`deriveSafeWalletKeys: externalBackupRootPrv only applies to the multisig slots`);
  }

  if (params.slot === 'secp256k1Multisig') {
    const root = roots.secp256k1Multisig;
    if (!root) {
      throw new Error("safe keycard is missing the 'secp256k1Multisig' root");
    }
    if (typeof root.backup === 'string') {
      if (params.externalBackupRootPrv !== undefined) {
        throw new Error(
          'deriveSafeWalletKeys: externalBackupRootPrv was given but the safe backup root is not external'
        );
      }
      return {
        slot: 'secp256k1Multisig',
        path,
        keys: deriveSafeChildTriplet({ user: root.user, backup: root.backup, bitgo: root.bitgo }, path),
      };
    }
    return {
      slot: 'secp256k1Multisig',
      path,
      keys: deriveSafeChildTriplet(root, path, { externalBackupRootPrv: params.externalBackupRootPrv }),
    };
  }

  if (params.slot === 'ecdsaMpc') {
    if (!roots.ecdsaMpc) {
      throw new Error("safe keycard is missing the 'ecdsaMpc' root");
    }
    const { commonKeychain, userChild, backupChild } = await DklsVrfUtils.deriveSafeEcdsaMpcChild({
      userRoot: roots.ecdsaMpc.user,
      backupRoot: roots.ecdsaMpc.backup,
      account,
      coinType,
      safeSlotOrdinal: slotOrdinal,
    });
    return {
      slot: 'ecdsaMpc',
      path,
      keys: { commonKeychain, user: userChild, backup: backupChild },
    };
  }

  if (params.slot === 'eddsaMpc') {
    if (!roots.eddsaMpc) {
      throw new Error("safe keycard is missing the 'eddsaMpc' root");
    }
    const { commonKeychain, userChild, backupChild } = await MpsVrfUtils.deriveSafeEddsaMpcChild({
      userRoot: roots.eddsaMpc.user,
      backupRoot: roots.eddsaMpc.backup,
      account,
      coinType,
      safeSlotOrdinal: slotOrdinal,
    });
    return {
      slot: 'eddsaMpc',
      path,
      keys: { commonKeychain, user: userChild, backup: backupChild },
    };
  }

  if (params.slot === 'ed25519Multisig') {
    if (!roots.ed25519Multisig) {
      throw new Error("safe keycard is missing the 'ed25519Multisig' root");
    }
    const root = roots.ed25519Multisig;
    const cosignerPath = toSoftTwinPath(path);

    if (!('external' in root.backup) && params.externalBackupRootPrv !== undefined) {
      throw new Error('deriveSafeWalletKeys: externalBackupRootPrv was given but the safe backup root is not external');
    }

    const user = deriveSafeChildEd25519Hardened(root.user, path);
    const bitgo = await softDeriveChildPubEd25519AtPath(root.bitgo, cosignerPath);
    const userKey: SafeEd25519SeedKey = {
      kind: 'seed',
      seed: user.prv,
      pub: decodeEd25519StrKeyPublicKey(user.pub).toString('hex'),
    };

    // External root: derive the child pub alone, or from the caller's root seed (chain code read
    // off the composite pub), checking the private derivation against the pub-only one.
    if ('external' in root.backup) {
      const backupPub = await softDeriveChildPubEd25519AtPath(root.backup.pub, cosignerPath);
      if (params.externalBackupRootPrv === undefined) {
        return {
          slot: 'ed25519Multisig',
          path,
          keys: {
            user: userKey,
            backup: { kind: 'external', pub: backupPub.toString('hex') },
            bitgo: { pub: bitgo.toString('hex') },
          },
        };
      }
      const { chainCode } = decodeDerivableEd25519Pub(root.backup.pub);
      const backup = await softDeriveChildPrvEd25519AtPath({
        seedStrKey: params.externalBackupRootPrv,
        chainCode: encodeEd25519ChainCode(chainCode),
        path: cosignerPath,
      });
      if (backup.pub.toString('hex') !== backupPub.toString('hex')) {
        throw new Error('deriveSafeWalletKeys: externalBackupRootPrv does not match the external backup root pub');
      }
      return {
        slot: 'ed25519Multisig',
        path,
        keys: {
          user: userKey,
          backup: {
            kind: 'extended',
            kL: backup.kL.toString('hex'),
            kR: backup.kR.toString('hex'),
            pub: backup.pub.toString('hex'),
          },
          bitgo: { pub: bitgo.toString('hex') },
        },
      };
    }

    const backup = await softDeriveChildPrvEd25519AtPath({
      seedStrKey: root.backup.prv,
      chainCode: root.backup.chainCode,
      path: cosignerPath,
    });

    return {
      slot: 'ed25519Multisig',
      path,
      keys: {
        user: userKey,
        backup: {
          kind: 'extended',
          kL: backup.kL.toString('hex'),
          kR: backup.kR.toString('hex'),
          pub: backup.pub.toString('hex'),
        },
        bitgo: { pub: bitgo.toString('hex') },
      },
    };
  }

  throw new Error(`deriveSafeWalletKeys: slot '${params.slot}' is not supported yet`);
}

const ED25519_32_BYTE_HEX = /^[0-9a-f]{64}$/i;

/** The KRS provider that holds provider-issued Safe backup roots. */
const SAFE_KRS_PROVIDER = 'coincover' as const;

/** ed25519Multisig coins whose `recover()` has a KRS (half-signed) path. ALGO and HBAR do not. */
const SAFE_KRS_ED25519_COINS: ReadonlySet<string> = new Set(['xlm', 'txlm']);

/** `krs`: user child re-encrypted, backup child public only, for a KRS provider to countersign. */
export type SafeRecoverMode = 'signed' | 'unsigned' | 'krs';

/**
 * The request shape for `buildSafeRecoverKeyParams`. The `slot` literal is the discriminant that
 * ties each slot to its own `keys` shape, so TypeScript narrows `params.keys` automatically and a
 * slot added without a branch is a compile error rather than a silent cast.
 */
export type SafeRecoverKeyParamsRequest = {
  bitgo: BitGoBase;
  coin: string;
  mode: SafeRecoverMode;
} & (
  | { slot: 'secp256k1Multisig'; keys: Secp256k1ExternalBackupChildKeys; walletAddress?: string }
  | {
      slot: 'ed25519Multisig';
      keys: Ed25519ExternalBackupChildKeys;
      /**
       * Required for signed recovery of a pub-only backup child: the holder's signer for the
       * soft-derived child, whose `publicKey` must equal `keys.backup.pub`. Rejected when the child
       * is extended, i.e. `externalBackupRootPrv` was supplied.
       */
      externalBackupSigner?: ExternalEd25519Signer;
    }
  | { slot: 'ecdsaMpc'; keys: EcdsaMpcChildKeys }
  | { slot: 'eddsaMpc'; keys: EddsaMpcChildKeys }
);

/**
 * Builds the key fields `coin.recover()` expects from derived Safe child keys.
 * Supports all four slots. Signed mode re-encrypts the child secrets under a fresh ephemeral
 * passphrase (v1/SJCL); unsigned mode returns pubs / the child common keychain. Where supported,
 * `rootAddress` is derived from the child keys, not independently verified; otherwise it is
 * omitted so the caller can supply it. MPC-slot params always carry `broadcast: false` so Safe
 * recovery never auto-broadcasts.
 *
 * KRS mode re-encrypts only the user child and returns the backup child public key with
 * `krsProvider: 'coincover'`; it applies to `secp256k1Multisig` UTXO coins (half-signed PSBT) and
 * to the `ed25519Multisig` coins whose `recover()` has a KRS path (XLM, half-signed XDR). The
 * derived child keys do not carry the backup root's provider, so the caller must confirm the safe's
 * backup root was issued by CoinCover (the keycard's external backup entry) before using KRS mode.
 *
 * In signed and KRS modes the fresh `walletPassphrase` is returned so `coin.recover()` can decrypt
 * the re-encrypted keys; treat the encrypted keys together with it as the plaintext keys.
 */
export async function buildSafeRecoverKeyParams(
  params: Extract<SafeRecoverKeyParamsRequest, { slot: 'secp256k1Multisig' }>
): Promise<SecpSafeRecoverKeyParams>;
export async function buildSafeRecoverKeyParams(
  params: Extract<SafeRecoverKeyParamsRequest, { slot: 'ed25519Multisig' }>
): Promise<Ed25519SafeRecoverKeyParams>;
export async function buildSafeRecoverKeyParams(
  params: Extract<SafeRecoverKeyParamsRequest, { slot: 'ecdsaMpc' }>
): Promise<EcdsaMpcSafeRecoverKeyParams>;
export async function buildSafeRecoverKeyParams(
  params: Extract<SafeRecoverKeyParamsRequest, { slot: 'eddsaMpc' }>
): Promise<EddsaMpcSafeRecoverKeyParams>;
export async function buildSafeRecoverKeyParams(params: SafeRecoverKeyParamsRequest): Promise<SafeRecoverKeyParams>;
export async function buildSafeRecoverKeyParams(params: SafeRecoverKeyParamsRequest): Promise<SafeRecoverKeyParams> {
  const { bitgo, mode } = params;

  // Untyped (JS) callers can pass values the types forbid; fail closed rather than fall through.
  if (mode !== 'signed' && mode !== 'unsigned' && mode !== 'krs') {
    throw new Error(`buildSafeRecoverKeyParams: unknown mode '${mode}'`);
  }

  if (params.slot === 'ed25519Multisig') {
    return buildEd25519MultisigRecoverKeyParams(bitgo, params.coin, params.keys, mode, params.externalBackupSigner);
  }

  if (params.slot === 'ecdsaMpc') {
    if (mode === 'krs') {
      throw new Error('buildSafeRecoverKeyParams: KRS recovery does not apply to the ecdsaMpc slot');
    }
    return buildMpcRecoverKeyParams(bitgo, 'ecdsaMpc', params.keys, mode);
  }

  if (params.slot === 'eddsaMpc') {
    if (mode === 'krs') {
      throw new Error('buildSafeRecoverKeyParams: KRS recovery does not apply to the eddsaMpc slot');
    }
    return buildMpcRecoverKeyParams(bitgo, 'eddsaMpc', params.keys, mode);
  }

  // Every other typed slot returned above. The runtime guard keeps an unknown slot from falling
  // into slot-1 handling; the narrowing makes a slot added without a branch a compile error below.
  const slot: string = params.slot;
  if (slot !== 'secp256k1Multisig') {
    throw new Error(`buildSafeRecoverKeyParams: slot '${slot}' is not supported yet`);
  }

  const keys = params.keys;
  const walletAddress = params.walletAddress !== undefined ? { walletAddress: params.walletAddress } : {};

  if (mode === 'unsigned') {
    return {
      slot: 'secp256k1Multisig',
      userKey: keys.user.pub,
      backupKey: keys.backup.pub,
      bitgoKey: keys.bitgo.pub,
      ...walletAddress,
    };
  }

  if (mode === 'krs') {
    // Gate on the statics UtxoCoin class: those coins share abstract-utxo's backupKeyRecovery, whose
    // KRS path builds the half-signed PSBT the provider countersigns. Other secp coins either have no
    // KRS path in `recover()` or no agreed transaction format with the provider.
    if (!(coins.getOrUndefined(params.coin) instanceof UtxoCoin)) {
      throw new Error(`buildSafeRecoverKeyParams: KRS recovery is not supported for coin '${params.coin}'`);
    }
    const userPrv = bip32.fromBase58(keys.user.prv);
    if (!userPrv.privateKey) {
      throw new Error('buildSafeRecoverKeyParams: keys.user.prv must be a private xprv');
    }
    if (bip32.fromBase58(keys.backup.pub).privateKey) {
      throw new Error('buildSafeRecoverKeyParams: keys.backup.pub must be a public xpub');
    }
    if (bip32.fromBase58(keys.bitgo.pub).privateKey) {
      throw new Error('buildSafeRecoverKeyParams: keys.bitgo.pub must be a public xpub');
    }
    const walletPassphrase = randomBytes(32).toString('hex');
    const userKey = await bitgo.encrypt({ input: keys.user.prv, password: walletPassphrase, encryptionVersion: 1 });
    return {
      slot: 'secp256k1Multisig',
      mode: 'krs',
      userKey,
      backupKey: keys.backup.pub,
      bitgoKey: keys.bitgo.pub,
      walletPassphrase,
      krsProvider: SAFE_KRS_PROVIDER,
      ...walletAddress,
    };
  }

  if (keys.backup.prv === undefined) {
    throw new Error(
      'buildSafeRecoverKeyParams: signed recovery of an external backup root needs the backup private key; ' +
        'pass externalBackupRootPrv to deriveSafeWalletKeys'
    );
  }

  const userPrv = bip32.fromBase58(keys.user.prv);
  const backupPrv = bip32.fromBase58(keys.backup.prv);
  if (!userPrv.privateKey || !backupPrv.privateKey) {
    throw new Error('buildSafeRecoverKeyParams: keys.user.prv and keys.backup.prv must be private xprvs');
  }

  const walletPassphrase = randomBytes(32).toString('hex');
  const [userKey, backupKey] = await Promise.all([
    bitgo.encrypt({ input: keys.user.prv, password: walletPassphrase, encryptionVersion: 1 }),
    bitgo.encrypt({ input: keys.backup.prv, password: walletPassphrase, encryptionVersion: 1 }),
  ]);

  return {
    slot: 'secp256k1Multisig',
    userKey,
    backupKey,
    bitgoKey: keys.bitgo.pub,
    walletPassphrase,
    ...walletAddress,
  };
}

async function buildMpcRecoverKeyParams<Slot extends 'ecdsaMpc' | 'eddsaMpc'>(
  bitgo: BitGoBase,
  slot: Slot,
  keys: MpcChildKeys,
  mode: 'signed' | 'unsigned'
): Promise<MpcSafeRecoverKeyParams<Slot>> {
  if (mode === 'unsigned') {
    return { slot, mode, bitgoKey: keys.commonKeychain, isTss: true, broadcast: false };
  }

  const walletPassphrase = randomBytes(32).toString('hex');
  const [userKey, backupKey] = await Promise.all([
    bitgo.encrypt({ input: keys.user, password: walletPassphrase, encryptionVersion: 1 }),
    bitgo.encrypt({ input: keys.backup, password: walletPassphrase, encryptionVersion: 1 }),
  ]);

  return {
    slot,
    mode,
    userKey,
    backupKey,
    bitgoKey: keys.commonKeychain,
    walletPassphrase,
    isTss: true,
    broadcast: false,
  };
}

async function buildEd25519MultisigRecoverKeyParams(
  bitgo: BitGoBase,
  coin: string,
  keys: Ed25519ExternalBackupChildKeys,
  mode: SafeRecoverMode,
  externalBackupSigner?: ExternalEd25519Signer
): Promise<Ed25519SafeRecoverKeyParams> {
  const encoders = getEd25519MultisigCoinEncoders(coin);
  if (!encoders) {
    throw new Error(`buildSafeRecoverKeyParams: coin '${coin}' ed25519Multisig is not supported yet`);
  }
  if (mode === 'krs') {
    if (!SAFE_KRS_ED25519_COINS.has(coin)) {
      throw new Error(`buildSafeRecoverKeyParams: KRS recovery is not supported for coin '${coin}'`);
    }
    // The provider signs the backup leg itself, so a local backup signer is a caller mistake.
    if (externalBackupSigner !== undefined) {
      throw new Error('buildSafeRecoverKeyParams: externalBackupSigner does not apply to KRS recovery');
    }
  }

  for (const pub of [keys.user.pub, keys.backup.pub, keys.bitgo.pub]) {
    // strict hex, not length-only: Buffer.from(pub, 'hex') truncates at the first bad pair, so a
    // length check alone would accept trailing garbage
    if (!ED25519_32_BYTE_HEX.test(pub)) {
      throw new Error('buildSafeRecoverKeyParams: ed25519 child public keys must be 32 bytes');
    }
  }

  const userPub = Buffer.from(keys.user.pub, 'hex');
  const backupPub = Buffer.from(keys.backup.pub, 'hex');
  const bitgoPub = Buffer.from(keys.bitgo.pub, 'hex');

  // The root address is derivable from child pubs for ALGO (version-1 2-of-3 multisig), but
  // not for HBAR (Hedera account IDs are network-assigned). Each coin declares, via its registry
  // entry, whether it can derive one; the caller supplies it otherwise.
  const rootAddress = encoders.deriveRootAddress?.(userPub, backupPub, bitgoPub);
  const rootAddressParams = rootAddress === undefined ? {} : { rootAddress };

  if (mode === 'unsigned') {
    return {
      slot: 'ed25519Multisig',
      mode: 'unsigned',
      userKey: encoders.encodePub(userPub),
      backupKey: encoders.encodePub(backupPub),
      bitgoKey: encoders.encodePub(bitgoPub),
      ...rootAddressParams,
    };
  }

  // The user child is a hardened SLIP-0010 seed, so it re-encrypts exactly like slot 1. The backup
  // child is a seedless soft extended key: it cannot be re-encrypted as a seed, so it becomes a lazy
  // external signer over the tx bytes (WCN-2895's extended-key signer, invoked by the coin).
  // strict hex: Buffer.from(seed, 'hex') truncates at the first bad pair, which would silently
  // encode a wrong private key
  if (!ED25519_32_BYTE_HEX.test(keys.user.seed)) {
    throw new Error('buildSafeRecoverKeyParams: ed25519 user seed must be 32 bytes');
  }
  const walletPassphrase = randomBytes(32).toString('hex');
  const userKey = await bitgo.encrypt({
    input: encoders.encodeSeed(Buffer.from(keys.user.seed, 'hex')),
    password: walletPassphrase,
    encryptionVersion: 1,
  });

  if (mode === 'krs') {
    return {
      slot: 'ed25519Multisig',
      mode: 'krs',
      userKey,
      backupKey: encoders.encodePub(backupPub),
      bitgoKey: encoders.encodePub(bitgoPub),
      walletPassphrase,
      krsProvider: SAFE_KRS_PROVIDER,
      ...rootAddressParams,
    };
  }

  // An external backup child has no key material here: the holder's own signer must cover it.
  if (keys.backup.kind === 'external') {
    if (externalBackupSigner === undefined) {
      throw new Error(
        'buildSafeRecoverKeyParams: signed recovery of an external ed25519 backup root needs externalBackupSigner'
      );
    }
    assertValidExternalEd25519Signer(externalBackupSigner);
    if (externalBackupSigner.publicKey.toLowerCase() !== keys.backup.pub.toLowerCase()) {
      throw new Error('buildSafeRecoverKeyParams: externalBackupSigner.publicKey does not match the backup child pub');
    }
    return {
      slot: 'ed25519Multisig',
      mode: 'signed',
      userKey,
      bitgoKey: encoders.encodePub(bitgoPub),
      walletPassphrase,
      ...rootAddressParams,
      externalBackupSigner,
    };
  }
  if (externalBackupSigner !== undefined) {
    throw new Error('buildSafeRecoverKeyParams: externalBackupSigner only applies to an external backup root');
  }
  const backupKey = keys.backup;

  return {
    slot: 'ed25519Multisig',
    mode: 'signed',
    userKey,
    bitgoKey: encoders.encodePub(bitgoPub),
    walletPassphrase,
    ...rootAddressParams,
    externalBackupSigner: {
      publicKey: backupKey.pub,
      sign: async (message) => ({
        signature: (
          await signEd25519Extended(
            Buffer.from(message),
            Buffer.from(backupKey.kL, 'hex'),
            Buffer.from(backupKey.kR, 'hex')
          )
        ).toString('hex'),
      }),
    },
  };
}
