/**
 * Shared CoinCover issuance-proof fixtures for the safe creation and mint tests. Tests pin
 * ATTESTATION_PUBLIC_KEY_HEX with
 * `sinon.replace(Environments.test, 'coincoverSafeRootAttestationPublicKeys', [ATTESTATION_PUBLIC_KEY_HEX])`.
 */
import { ed25519 } from '@noble/curves/ed25519';
import { p256 } from '@noble/curves/p256';
import { bip32 } from '@bitgo/secp256k1';
import { encodeDerivableEd25519Pub } from '@bitgo/sdk-lib-safes';

// A fixed scalar keeps the signatures deterministic.
const ATTESTATION_PRIVATE_KEY = Buffer.from('c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721', 'hex');
export const ATTESTATION_PUBLIC_KEY_HEX = Buffer.from(p256.getPublicKey(ATTESTATION_PRIVATE_KEY, true)).toString('hex');

/** Signs a canonical (sorted-key) safe-root payload, as CoinCover returns it. */
export function signCoinCoverRoot(params: {
  enterpriseId: string;
  safeId: string;
  keyId: string;
  publicKeyHex: string;
}): {
  signedPayload: string;
  signature: string;
} {
  const signedPayload = JSON.stringify({
    external_customer_id: params.enterpriseId,
    external_package_id: params.safeId,
    key_id: params.keyId,
    public_key: params.publicKeyHex,
    signed_fields: ['external_customer_id', 'external_package_id', 'key_id'],
  });
  const signature = Buffer.from(
    p256
      .sign(Buffer.from(signedPayload, 'utf8'), ATTESTATION_PRIVATE_KEY, { prehash: true, lowS: false })
      .toDERRawBytes()
  ).toString('base64');
  return { signedPayload, signature };
}

export const SECP_ROOT = bip32.fromSeed(Buffer.alloc(32, 0x31));
/** The depth-0 xpub wallet platform stores for the root. */
export const SECP_ROOT_PUB = SECP_ROOT.neutered().toBase58();
/** CoinCover's `public_key` for the root: publicKey || chainCode, hex. */
export const SECP_PUBLIC_KEY_HEX = Buffer.concat([SECP_ROOT.publicKey, SECP_ROOT.chainCode]).toString('hex');

// A real curve point: soft derivation rejects bytes that do not decode as one.
const ED_RAW_PUB = Buffer.from(ed25519.getPublicKey(Buffer.alloc(32, 7)));
const ED_CHAIN_CODE = Buffer.alloc(32, 8);
export const ED_ROOT_PUB = encodeDerivableEd25519Pub(ED_RAW_PUB, ED_CHAIN_CODE);
export const ED_PUBLIC_KEY_HEX = Buffer.concat([ED_RAW_PUB, ED_CHAIN_CODE]).toString('hex');
