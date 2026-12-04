import 'should';
import { createHash } from 'crypto';
import { p256 } from '@noble/curves/p256';
import { bip32 } from '@bitgo/utxo-lib';
import { encodeDerivableEd25519Pub } from '@bitgo/sdk-lib-safes';
import { type CoinCoverRootProof, verifyCoinCoverSafeRootProof } from '../../../../src/bitgo/safe/coincoverRootProof';

const ENTERPRISE_ID = 'enterprise-id';
const SAFE_ID = 'safe-id';
const KEY_ID = 'coincover-key-id';

// Fixed scalars keep the fixtures (and so the negative signature cases) deterministic.
const ATTESTATION_PRIVATE_KEY = Buffer.from('c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721', 'hex');
const OTHER_ATTESTATION_PRIVATE_KEY = Buffer.from(
  '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296',
  'hex'
);
const ATTESTATION_PUBLIC_KEY = p256.getPublicKey(ATTESTATION_PRIVATE_KEY, true);
const ATTESTATION_PUBLIC_KEY_UNCOMPRESSED = p256.getPublicKey(ATTESTATION_PRIVATE_KEY, false);
const ATTESTATION_PUBLIC_KEY_HEX = Buffer.from(ATTESTATION_PUBLIC_KEY).toString('hex');
// P-256 SubjectPublicKeyInfo, the form the guide's illustrative `crypto.verify` call implies.
const ATTESTATION_SPKI = Buffer.concat([
  Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex'),
  Buffer.from(ATTESTATION_PUBLIC_KEY_UNCOMPRESSED),
]);
const ATTESTATION_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  ...(ATTESTATION_SPKI.toString('base64').match(/.{1,64}/g) ?? []),
  '-----END PUBLIC KEY-----',
].join('\n');
const OTHER_ATTESTATION_PUBLIC_KEY_HEX = Buffer.from(p256.getPublicKey(OTHER_ATTESTATION_PRIVATE_KEY, true)).toString(
  'hex'
);

const SECP_ROOT = bip32.fromSeed(Buffer.alloc(32, 1));
const SECP_XPUB = SECP_ROOT.neutered().toBase58();
const SECP_PUBLIC_KEY_HEX = Buffer.concat([SECP_ROOT.publicKey, SECP_ROOT.chainCode]).toString('hex');

const OTHER_SECP_ROOT = bip32.fromSeed(Buffer.alloc(32, 2));
const OTHER_SECP_XPUB = OTHER_SECP_ROOT.neutered().toBase58();
const OTHER_SECP_PUBLIC_KEY_HEX = Buffer.concat([OTHER_SECP_ROOT.publicKey, OTHER_SECP_ROOT.chainCode]).toString('hex');

const ED25519_RAW_PUB = Buffer.alloc(32, 7);
const ED25519_CHAIN_CODE = Buffer.alloc(32, 8);
const ED25519_ROOT_PUB = encodeDerivableEd25519Pub(ED25519_RAW_PUB, ED25519_CHAIN_CODE);
const ED25519_PUBLIC_KEY_HEX = Buffer.concat([ED25519_RAW_PUB, ED25519_CHAIN_CODE]).toString('hex');

function signPayload(payload: string, privateKey: Uint8Array = ATTESTATION_PRIVATE_KEY): string {
  // noble's p256 takes the message hash, not the message: the signature is over SHA-256(payload).
  const hash = createHash('sha256').update(Buffer.from(payload, 'utf8')).digest();
  return Buffer.from(p256.sign(hash, privateKey, { lowS: false }).toDERRawBytes()).toString('base64');
}

/** Canonical (RFC 8785) payload: keys in sorted order, as CoinCover emits them. */
function signedPayloadWith(overrides: Record<string, string> = {}): string {
  return JSON.stringify({
    external_customer_id: ENTERPRISE_ID,
    external_package_id: SAFE_ID,
    key_id: KEY_ID,
    public_key: SECP_PUBLIC_KEY_HEX,
    ...overrides,
  });
}

function buildProof(overrides: Partial<CoinCoverRootProof> = {}): CoinCoverRootProof {
  const signedPayload = overrides.signedPayload ?? signedPayloadWith();
  return {
    pub: SECP_XPUB,
    slot: 'secp256k1Multisig',
    keyId: KEY_ID,
    signedPayload,
    signature: signPayload(signedPayload),
    enterpriseId: ENTERPRISE_ID,
    safeId: SAFE_ID,
    attestationPublicKeys: [ATTESTATION_PUBLIC_KEY_HEX],
    ...overrides,
  };
}

describe('verifyCoinCoverSafeRootProof', function () {
  it('accepts a valid secp256k1 proof', async function () {
    await verifyCoinCoverSafeRootProof(buildProof());
  });

  it('accepts a valid ed25519 proof', async function () {
    const signedPayload = signedPayloadWith({ public_key: ED25519_PUBLIC_KEY_HEX });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload, pub: ED25519_ROOT_PUB, slot: 'ed25519Multisig' }));
  });

  it('accepts a high-S signature', async function () {
    const signedPayload = signedPayloadWith();
    const hash = createHash('sha256').update(Buffer.from(signedPayload, 'utf8')).digest();
    const signature = p256.sign(hash, ATTESTATION_PRIVATE_KEY, { lowS: false });
    const highS = signature.hasHighS() ? signature : new p256.Signature(signature.r, p256.CURVE.n - signature.s);
    highS.hasHighS().should.be.true();
    await verifyCoinCoverSafeRootProof(
      buildProof({ signature: Buffer.from(highS.toDERRawBytes()).toString('base64') })
    );
  });

  it('accepts every supported attestation public key encoding', async function () {
    const encodings = [
      ATTESTATION_PUBLIC_KEY_HEX,
      ATTESTATION_PUBLIC_KEY_HEX.toUpperCase(),
      Buffer.from(ATTESTATION_PUBLIC_KEY_UNCOMPRESSED).toString('hex'),
      Buffer.from(ATTESTATION_PUBLIC_KEY_UNCOMPRESSED.subarray(1)).toString('base64'),
      ATTESTATION_SPKI.toString('base64'),
      ATTESTATION_PEM,
    ];
    for (const encoding of encodings) {
      await verifyCoinCoverSafeRootProof(buildProof({ attestationPublicKeys: [encoding] }));
    }
  });

  it('rejects a public_key that does not match the stored root pub', async function () {
    const signedPayload = signedPayloadWith({ public_key: OTHER_SECP_PUBLIC_KEY_HEX });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload })).should.be.rejectedWith(
      /public_key does not match root pub/
    );
  });

  it('rejects a pub that does not match public_key', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ pub: OTHER_SECP_XPUB })).should.be.rejectedWith(
      /public_key does not match root pub/
    );
  });

  it('rejects a wrong key_id', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ keyId: 'some-other-key' })).should.be.rejectedWith(/key_id/);
  });

  it('rejects a wrong enterprise id', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ enterpriseId: 'some-other-enterprise' })).should.be.rejectedWith(
      /external_customer_id/
    );
  });

  it('rejects a wrong safe id', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ safeId: 'some-other-safe' })).should.be.rejectedWith(
      /external_package_id/
    );
  });

  it('rejects an extra signed payload field', async function () {
    const signedPayload = signedPayloadWith({ unexpected_field: 'value' });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload })).should.be.rejectedWith(/signed payload fields/);
  });

  it('rejects a missing signed payload field', async function () {
    const signedPayload = JSON.stringify({
      external_customer_id: ENTERPRISE_ID,
      external_package_id: SAFE_ID,
      key_id: KEY_ID,
    });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload })).should.be.rejectedWith(/signed payload fields/);
  });

  it('rejects a re-serialised payload with a different key order', async function () {
    const signature = signPayload(signedPayloadWith());
    const signedPayload = JSON.stringify({
      key_id: KEY_ID,
      public_key: SECP_PUBLIC_KEY_HEX,
      external_customer_id: ENTERPRISE_ID,
      external_package_id: SAFE_ID,
    });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload, signature })).should.be.rejectedWith(/signature/);
  });

  it('rejects a signature from a key that is not pinned', async function () {
    await verifyCoinCoverSafeRootProof(
      buildProof({ attestationPublicKeys: [OTHER_ATTESTATION_PUBLIC_KEY_HEX] })
    ).should.be.rejectedWith(/signature/);
  });

  it('rejects a compact (P1363) signature', async function () {
    const der = p256.Signature.fromDER(Buffer.from(signPayload(signedPayloadWith()), 'base64'));
    const compact = Buffer.from(der.toCompactRawBytes()).toString('base64');
    await verifyCoinCoverSafeRootProof(buildProof({ signature: compact })).should.be.rejectedWith(/signature encoding/);
  });

  it('rejects an empty pinned attestation key list', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ attestationPublicKeys: [] })).should.be.rejectedWith(
      /no pinned attestation public keys/
    );
  });
});
