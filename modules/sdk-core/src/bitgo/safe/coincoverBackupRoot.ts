/**
 * @prettier
 *
 * Checks a Safe backup root CoinCover holds: its issuance proof when it is registered or used, and
 * that a minted backup child derives from it.
 */

import { bip32, BIP32Interface } from '@bitgo/secp256k1';
import {
  type DerivedFromParentWithHardenedPath,
  deriveSoftPathRelative,
  encodeEd25519StrKeyPublicKey,
  getEd25519MultisigCoinEncoders,
  toSoftTwinPath,
} from '@bitgo/sdk-lib-safes';
import type { Keychain } from '../keychain';
import { verifyCoinCoverStoredRootProof } from './coincoverRootProof';
import { softDeriveChildPubEd25519AtPath } from './derivableEd25519Pub';

type CoinCoverSlot = 'secp256k1Multisig' | 'ed25519Multisig';

/**
 * Verifies a CoinCover backup root's stored issuance proof (`providerMetadata`) against the pinned
 * attestation keys and returns the verified root pub and CoinCover key id. Throws
 * `CoinCoverRootProofError` when the proof fails, and `Error` when the root is not a CoinCover root
 * or carries no proof.
 */
export async function verifyCoinCoverBackupRoot(params: {
  backupKeychain: Keychain;
  slot: CoinCoverSlot;
  enterpriseId: string;
  safeId: string;
  attestationPublicKeys: readonly string[];
}): Promise<{ pub: string; keyId: string }> {
  const { backupKeychain, slot, enterpriseId, safeId, attestationPublicKeys } = params;
  if (backupKeychain.provider !== 'coincover') {
    throw new Error('the backup root is not identified as a CoinCover root');
  }
  const { pub, providerMetadata } = backupKeychain;
  if (
    typeof pub !== 'string' ||
    typeof providerMetadata?.keyId !== 'string' ||
    typeof providerMetadata.signedPayload !== 'string' ||
    typeof providerMetadata.signature !== 'string'
  ) {
    throw new Error(
      'the backup root is missing its pub or issuance proof (providerMetadata keyId, signedPayload, signature)'
    );
  }
  await verifyCoinCoverStoredRootProof({
    pub,
    slot,
    keyId: providerMetadata.keyId,
    signedPayload: providerMetadata.signedPayload,
    signature: providerMetadata.signature,
    enterpriseId,
    safeId,
    attestationPublicKeys,
  });
  return { pub, keyId: providerMetadata.keyId };
}

/**
 * Throws unless `childPub` is the CoinCover root's soft derivation at the soft twin of `path`, in
 * the format wallet platform stores for the coin.
 */
export async function assertCoinCoverBackupChild(params: {
  coinChain: string;
  slot: CoinCoverSlot;
  rootPub: string;
  childPub: string | undefined;
  path: DerivedFromParentWithHardenedPath;
}): Promise<void> {
  const { coinChain, slot, rootPub, childPub, path } = params;
  const mismatch = () =>
    new Error(
      `Safe wallet minted for ${slot} at ${path}: the backup child does not derive from the CoinCover backup root`
    );
  const softPath = toSoftTwinPath(path);
  if (childPub === undefined) {
    throw mismatch();
  }

  if (slot === 'secp256k1Multisig') {
    const expected = deriveSoftPathRelative(bip32.fromBase58(rootPub), softPath);
    let minted: BIP32Interface;
    try {
      minted = bip32.fromBase58(childPub);
    } catch {
      throw mismatch();
    }
    // Compare the key and the chain code: addresses derive from the child, and raw bytes ignore
    // version-byte differences.
    if (!minted.publicKey.equals(expected.publicKey) || !minted.chainCode.equals(expected.chainCode)) {
      throw mismatch();
    }
    return;
  }

  const raw = await softDeriveChildPubEd25519AtPath(rootPub, softPath);
  const encoders = getEd25519MultisigCoinEncoders(coinChain);
  if (encoders === undefined) {
    throw new Error(
      `cannot verify the CoinCover backup child for ${slot}: coin '${coinChain}' has no ed25519 multisig encoders`
    );
  }
  // Wallet platform stores a StrKey for XLM, an Algo key for ALGO, and the DER-prefix-stripped raw
  // hex for HBAR. Every encoding is injective, so membership proves the bytes are equal.
  const accepted = [encodeEd25519StrKeyPublicKey(raw), encoders.encodePub(raw), raw.toString('hex')];
  if (!accepted.includes(childPub)) {
    throw mismatch();
  }
}
