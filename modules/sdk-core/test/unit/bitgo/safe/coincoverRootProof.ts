import 'should';
import { p256 } from '@noble/curves/p256';
import { bip32, crypto, networks } from '@bitgo/utxo-lib';
import bs58 from 'bs58';
import { encodeDerivableEd25519Pub } from '@bitgo/sdk-lib-safes';
import {
  buildCoinCoverRootPub,
  type CoinCoverDerivedRoot,
  type CoinCoverRootProof,
  type CoinCoverStoredRootProof,
  CoinCoverRootProofError,
  verifyCoinCoverSafeRootProof,
  verifyCoinCoverStoredRootProof,
} from '../../../../src/bitgo/safe/coincoverRootProof';

const ENTERPRISE_ID = 'enterprise-id';
const SAFE_ID = 'safe-id';
const KEY_ID = 'coincover-key-id';
const SIGNED_FIELDS = ['external_customer_id', 'external_package_id', 'key_id'];

// Fixed scalars keep the fixtures (and so the negative signature cases) deterministic.
const ATTESTATION_PRIVATE_KEY = Buffer.from('c9afa9d845ba75166b5c215767b1d6934e50c3db36e89b127b8a622b120f6721', 'hex');
const OTHER_ATTESTATION_PRIVATE_KEY = Buffer.from(
  '6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296',
  'hex'
);
const ATTESTATION_PUBLIC_KEY = p256.getPublicKey(ATTESTATION_PRIVATE_KEY, true);
const ATTESTATION_PUBLIC_KEY_UNCOMPRESSED = p256.getPublicKey(ATTESTATION_PRIVATE_KEY, false);
const ATTESTATION_PUBLIC_KEY_HEX = Buffer.from(ATTESTATION_PUBLIC_KEY).toString('hex');
// P-256 SubjectPublicKeyInfo.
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
// Same key and chain code, other encodings of the root.
const SECP_TPUB = bip32.fromPublicKey(SECP_ROOT.publicKey, SECP_ROOT.chainCode, networks.testnet).toBase58();
/** The same key as a depth-1 xpub with a non-zero parent fingerprint, the shape of derived_root.xpub. */
function issuerXpub(root: { neutered(): { toBase58(): string } }): string {
  const raw = Buffer.from(bs58.decode(root.neutered().toBase58())).subarray(0, 78);
  raw[4] = 1; // depth
  raw.writeUInt32BE(1, 5); // parent fingerprint
  return bs58.encode(Buffer.concat([raw, crypto.hash256(raw).subarray(0, 4)]));
}
const ISSUER_XPUB = issuerXpub(SECP_ROOT);

const OTHER_SECP_ROOT = bip32.fromSeed(Buffer.alloc(32, 2));
const OTHER_SECP_XPUB = OTHER_SECP_ROOT.neutered().toBase58();
const OTHER_SECP_PUBLIC_KEY_HEX = Buffer.concat([OTHER_SECP_ROOT.publicKey, OTHER_SECP_ROOT.chainCode]).toString('hex');

const ED25519_RAW_PUB = Buffer.alloc(32, 7);
const ED25519_CHAIN_CODE = Buffer.alloc(32, 8);
const ED25519_ROOT_PUB = encodeDerivableEd25519Pub(ED25519_RAW_PUB, ED25519_CHAIN_CODE);
const ED25519_PUBLIC_KEY_HEX = Buffer.concat([ED25519_RAW_PUB, ED25519_CHAIN_CODE]).toString('hex');

function signPayload(payload: string, privateKey: Uint8Array = ATTESTATION_PRIVATE_KEY): string {
  return Buffer.from(
    p256.sign(Buffer.from(payload, 'utf8'), privateKey, { prehash: true, lowS: false }).toDERRawBytes()
  ).toString('base64');
}

/** Canonical (RFC 8785) payload: keys in sorted order, as CoinCover emits them. */
function signedPayloadWith(overrides: Record<string, unknown> = {}): string {
  const merged: Record<string, unknown> = {
    external_customer_id: ENTERPRISE_ID,
    external_package_id: SAFE_ID,
    key_id: KEY_ID,
    public_key: SECP_PUBLIC_KEY_HEX,
    ...overrides,
  };
  return JSON.stringify(Object.fromEntries(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : 1))));
}

/** An ed25519 proof; overrides apply on top. */
function buildEd25519Proof(overrides: Partial<CoinCoverRootProof> = {}): CoinCoverRootProof {
  return buildProof({
    signedPayload: signedPayloadWith({ public_key: ED25519_PUBLIC_KEY_HEX }),
    pub: ED25519_ROOT_PUB,
    slot: 'ed25519Multisig',
    derivedRoot: { pub: ED25519_ROOT_PUB },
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
    signedFields: SIGNED_FIELDS,
    derivedRoot: { xpub: SECP_XPUB },
    ...overrides,
  };
}

describe('buildCoinCoverRootPub', function () {
  it('encodes the stored secp256k1 xpub from public_key, with xpub version bytes', function () {
    const pub = buildCoinCoverRootPub({ publicKey: SECP_PUBLIC_KEY_HEX, slot: 'secp256k1Multisig' });
    pub.should.match(/^xpub/);
    // Same bytes utxo-lib produces from the same key material: the two encoders must not drift.
    pub.should.equal(SECP_XPUB);
  });

  it('derives the same child from the rebuilt xpub as from the issuer root', function () {
    const rebuilt = bip32.fromBase58(
      buildCoinCoverRootPub({ publicKey: SECP_PUBLIC_KEY_HEX, slot: 'secp256k1Multisig' })
    );
    rebuilt.derivePath('m/44/0/1/7').publicKey.should.deepEqual(SECP_ROOT.derivePath('m/44/0/1/7').publicKey);
  });

  it('encodes the ed25519 composite from public_key', function () {
    buildCoinCoverRootPub({ publicKey: ED25519_PUBLIC_KEY_HEX, slot: 'ed25519Multisig' }).should.equal(
      ED25519_ROOT_PUB
    );
  });

  it('rejects public_key material of the wrong length or shape', function () {
    (() => buildCoinCoverRootPub({ publicKey: SECP_PUBLIC_KEY_HEX.slice(2), slot: 'secp256k1Multisig' })).should.throw(
      /compressed secp256k1/
    );
    (() => buildCoinCoverRootPub({ publicKey: 'ff'.repeat(65), slot: 'ed25519Multisig' })).should.throw(/ed25519 key/);
    // Odd-length hex would otherwise be truncated silently by Buffer.from.
    (() => buildCoinCoverRootPub({ publicKey: `${ED25519_PUBLIC_KEY_HEX}0`, slot: 'ed25519Multisig' })).should.throw(
      CoinCoverRootProofError
    );
  });

  it('rejects a well-formed secp256k1 public_key that is not on the curve', function () {
    const offCurve = `02${'ff'.repeat(32)}${'01'.repeat(32)}`;
    (() => buildCoinCoverRootPub({ publicKey: offCurve, slot: 'secp256k1Multisig' })).should.throw(
      CoinCoverRootProofError
    );
    (() => buildCoinCoverRootPub({ publicKey: offCurve, slot: 'secp256k1Multisig' })).should.throw(
      /public_key is not a valid secp256k1 key/
    );
  });
});

describe('verifyCoinCoverSafeRootProof', function () {
  it('accepts a valid secp256k1 proof', async function () {
    await verifyCoinCoverSafeRootProof(buildProof());
  });

  it('accepts a valid ed25519 proof', async function () {
    await verifyCoinCoverSafeRootProof(buildEd25519Proof());
  });

  it('accepts a proof signed by the second of two pinned keys (rotation)', async function () {
    await verifyCoinCoverSafeRootProof(
      buildProof({ attestationPublicKeys: [OTHER_ATTESTATION_PUBLIC_KEY_HEX, ATTESTATION_PUBLIC_KEY_HEX] })
    );
  });

  it('skips a malformed pinned key so rotation still verifies with the valid one', async function () {
    await verifyCoinCoverSafeRootProof(
      buildProof({ attestationPublicKeys: ['not-a-key', `02${'ff'.repeat(32)}`, ATTESTATION_PUBLIC_KEY_HEX] })
    );
  });

  it('rejects when no pinned key parses', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ attestationPublicKeys: ['not-a-key'] })).should.be.rejectedWith(
      /signature/
    );
  });

  it('checks the signature before reading the payload', async function () {
    // Unauthenticated input that also has a wrong key_id fails on the signature, not the field.
    await verifyCoinCoverSafeRootProof(
      buildProof({ keyId: 'some-other-key', attestationPublicKeys: [OTHER_ATTESTATION_PUBLIC_KEY_HEX] })
    ).should.be.rejectedWith(/proof failed: signature$/);
  });

  it('rejects a signed public_key that is not on the curve with the typed error', async function () {
    const signedPayload = signedPayloadWith({ public_key: `02${'ff'.repeat(32)}${'01'.repeat(32)}` });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload })).should.be.rejectedWith(
      /public_key is not a valid secp256k1 key/
    );
  });

  it('accepts derived_root for each slot', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ derivedRoot: { xpub: SECP_XPUB } }));
    await verifyCoinCoverSafeRootProof(buildEd25519Proof({ derivedRoot: { pub: ED25519_ROOT_PUB } }));
  });

  it("accepts CoinCover's own depth-1 derived_root.xpub", async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ derivedRoot: { xpub: ISSUER_XPUB } }));
  });

  it('derives the same child from the stored depth-0 xpub as from the depth-1 issuer xpub', function () {
    const stored = bip32.fromBase58(
      buildCoinCoverRootPub({ publicKey: SECP_PUBLIC_KEY_HEX, slot: 'secp256k1Multisig' })
    );
    const issuer = bip32.fromBase58(ISSUER_XPUB);
    issuer.derivePath('44/0/1/7').publicKey.should.deepEqual(stored.derivePath('44/0/1/7').publicKey);
    // m/ paths fail on a non-master node.
    (() => issuer.derivePath('m/44/0/1/7')).should.throw(/Expected master, got child/);
  });

  it('rejects a missing derived_root', async function () {
    const proof = buildProof({ derivedRoot: undefined as unknown as CoinCoverDerivedRoot });
    await verifyCoinCoverSafeRootProof(proof).should.be.rejectedWith(CoinCoverRootProofError);
    await verifyCoinCoverSafeRootProof(proof).should.be.rejectedWith(/derived_root/);
  });

  it('rejects a derived_root that encodes a different key', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ derivedRoot: { xpub: OTHER_SECP_XPUB } })).should.be.rejectedWith(
      /derived_root\.xpub does not encode public_key/
    );

    const otherEd25519 = encodeDerivableEd25519Pub(Buffer.alloc(32, 9), ED25519_CHAIN_CODE);
    await verifyCoinCoverSafeRootProof(
      buildEd25519Proof({ derivedRoot: { pub: otherEd25519 } })
    ).should.be.rejectedWith(/derived_root\.pub does not encode public_key/);
  });

  it('rejects a malformed derived_root', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ derivedRoot: { xpub: 'not-an-xpub' } })).should.be.rejectedWith(
      /derived_root\.xpub encoding/
    );
    await verifyCoinCoverSafeRootProof(buildProof({ derivedRoot: {} })).should.be.rejectedWith(/derived_root\.xpub/);
    await verifyCoinCoverSafeRootProof(buildEd25519Proof({ derivedRoot: { pub: 'nope' } })).should.be.rejectedWith(
      /derived_root\.pub/
    );
    await verifyCoinCoverSafeRootProof(
      buildEd25519Proof({ derivedRoot: { pub: ED25519_ROOT_PUB.slice(0, -1) } })
    ).should.be.rejectedWith(/derived_root\.pub/);
  });

  it('rejects a derived_root of the wrong shape for the slot', async function () {
    await verifyCoinCoverSafeRootProof(
      buildProof({ derivedRoot: { xpub: SECP_XPUB, pub: ED25519_ROOT_PUB } })
    ).should.be.rejectedWith(/derived_root has pub for the secp256k1 slot/);
    await verifyCoinCoverSafeRootProof(buildProof({ derivedRoot: { pub: SECP_XPUB } })).should.be.rejectedWith(
      /derived_root has pub for the secp256k1 slot/
    );
    await verifyCoinCoverSafeRootProof(
      buildEd25519Proof({ derivedRoot: { pub: ED25519_ROOT_PUB, xpub: SECP_XPUB } })
    ).should.be.rejectedWith(/derived_root has xpub for the ed25519 slot/);
  });

  it('rejects a top-level signed_fields that is not exactly the three fields', async function () {
    const lists = [
      [...SIGNED_FIELDS, 'public_key'],
      ['external_customer_id', 'external_package_id'],
      ['key_id', 'key_id', 'external_package_id'],
      ['external_customer_id', 'external_package_id', 'user_id'],
    ];
    for (const signedFields of lists) {
      await verifyCoinCoverSafeRootProof(buildProof({ signedFields })).should.be.rejectedWith(
        /proof failed: signed_fields$/
      );
    }
  });

  it('accepts a top-level signed_fields in another order', async function () {
    await verifyCoinCoverSafeRootProof(buildProof({ signedFields: [...SIGNED_FIELDS].reverse() }));
  });

  it('rejects a signed payload that also carries signed_fields, since only public_key and the three fields are signed', async function () {
    const signedPayload = signedPayloadWith({ signed_fields: SIGNED_FIELDS });
    await verifyCoinCoverSafeRootProof(buildProof({ signedPayload })).should.be.rejectedWith(/signed payload fields/);
  });

  it('rejects a signed payload with a missing, extra or renamed key', async function () {
    for (const overrides of [
      { key_id: undefined },
      { external_package_id: undefined },
      { public_key: undefined },
      { user_id: 'u1' },
      { customer_id: ENTERPRISE_ID },
    ]) {
      const signedPayload = signedPayloadWith(overrides);
      await verifyCoinCoverSafeRootProof(buildProof({ signedPayload })).should.be.rejectedWith(/signed payload fields/);
    }
  });

  it('accepts a high-S signature', async function () {
    const signedPayload = signedPayloadWith();
    const signature = p256.sign(Buffer.from(signedPayload, 'utf8'), ATTESTATION_PRIVATE_KEY, {
      prehash: true,
      lowS: false,
    });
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

  it('rejects a pub with the same key in another encoding', async function () {
    for (const pub of [SECP_TPUB, ISSUER_XPUB]) {
      await verifyCoinCoverSafeRootProof(buildProof({ pub })).should.be.rejectedWith(
        /public_key does not match root pub/
      );
    }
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
      signed_fields: SIGNED_FIELDS,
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

describe('verifyCoinCoverStoredRootProof', function () {
  /** A stored root: wallet platform keeps neither derived_root nor the top-level signed_fields. */
  function stored(proof: CoinCoverRootProof): CoinCoverStoredRootProof {
    const { pub, slot, keyId, signedPayload, signature, enterpriseId, safeId, attestationPublicKeys } = proof;
    return { pub, slot, keyId, signedPayload, signature, enterpriseId, safeId, attestationPublicKeys };
  }

  it('accepts a valid secp256k1 stored proof', async function () {
    await verifyCoinCoverStoredRootProof(stored(buildProof()));
  });

  it('accepts a valid ed25519 stored proof', async function () {
    await verifyCoinCoverStoredRootProof(stored(buildEd25519Proof()));
  });

  it('rejects a proof for another safe', async function () {
    await verifyCoinCoverStoredRootProof(stored(buildProof({ safeId: 'other-safe' }))).should.be.rejectedWith(
      /external_package_id/
    );
  });

  it('rejects a signature from a key that is not pinned', async function () {
    await verifyCoinCoverStoredRootProof(
      stored(buildProof({ attestationPublicKeys: [OTHER_ATTESTATION_PUBLIC_KEY_HEX] }))
    ).should.be.rejectedWith(/signature/);
  });

  it('rejects an empty pinned attestation key list', async function () {
    await verifyCoinCoverStoredRootProof(stored(buildProof({ attestationPublicKeys: [] }))).should.be.rejectedWith(
      /no pinned attestation public keys/
    );
  });
});
