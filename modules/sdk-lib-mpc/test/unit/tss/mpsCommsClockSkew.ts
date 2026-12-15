import assert from 'assert';
import * as pgp from 'openpgp';
import * as EddsaMpsComms from '../../../src/tss/eddsa-mps/commsLayer';
import * as RedPallasMpsComms from '../../../src/tss/redpallas-mps/commsLayer';
import * as DklsComms from '../../../src/tss/ecdsa-dkls/commsLayer';
import * as PgpComms from '../../../src/tss/pgpComms';

const MINUTE_MS = 60 * 1000;
const PAYLOAD = Buffer.from('deadbeefcafebabe', 'hex');

type MpsComms = typeof EddsaMpsComms | typeof RedPallasMpsComms;
type KeyPair = { privateKey: pgp.PrivateKey; publicKey: pgp.PublicKey };

async function generateKeyPair(name: string, date?: Date, keyExpirationTime?: number): Promise<KeyPair> {
  const { privateKey, publicKey } = await pgp.generateKey({
    userIDs: [{ name }],
    curve: 'ed25519',
    format: 'object',
    date,
    keyExpirationTime,
  });
  return { privateKey, publicKey };
}

async function signAt(rawBytes: Buffer, signingKey: pgp.PrivateKey, date: Date) {
  const signature = await pgp.sign({
    message: await pgp.createMessage({ binary: rawBytes }),
    signingKeys: signingKey,
    detached: true,
    date,
  });
  return { message: rawBytes.toString('base64'), signature: signature as string };
}

// pgp.sign cannot set a signature expiration, so build the signature packet directly.
async function signWithLifetime(rawBytes: Buffer, signingKey: pgp.PrivateKey, created: Date, lifetimeMs: number) {
  const literal = (await pgp.createMessage({ binary: rawBytes })).packets[0] as pgp.LiteralDataPacket;
  const keyPacket = signingKey.keyPacket as pgp.SecretKeyPacket;
  const packet = Object.assign(new pgp.SignaturePacket(), {
    signatureType: pgp.enums.signature.binary,
    publicKeyAlgorithm: keyPacket.algorithm,
    hashAlgorithm: pgp.enums.hash.sha256,
    signatureExpirationTime: lifetimeMs / 1000,
    signatureNeverExpires: false,
  });
  // openpgp's typings declare `data: Uint8Array`, but the implementation hashes a LiteralDataPacket.
  await packet.sign(keyPacket, literal as unknown as Uint8Array, created, true);
  const packets = new pgp.PacketList<pgp.SignaturePacket>();
  packets.push(packet);
  return { message: rawBytes.toString('base64'), signature: new pgp.Signature(packets).armor() };
}

const FUTURE_SIGNATURE_ERROR = /Signature creation time is in the future/;
const EXPIRED_SIGNATURE_ERROR = /Signature is expired/;
const DAY_MS = 24 * 60 * MINUTE_MS;

for (const [name, comms] of [
  ['EdDSA MPS', EddsaMpsComms],
  ['RedPallas MPS', RedPallasMpsComms],
] as [string, MpsComms][]) {
  describe(`${name} verifyMpsMessage clock skew`, function () {
    let signer: KeyPair;
    let other: KeyPair;

    before(async function () {
      signer = await generateKeyPair('signer');
      other = await generateKeyPair('other');
    });

    it('bounds the tolerance at 24 hours', function () {
      assert.strictEqual(comms.SIGNATURE_DATE_TOLERANCE_MS, 24 * 60 * MINUTE_MS);
    });

    it('accepts a current signature with and without the option', async function () {
      const msg = await comms.detachSignMpsMessage(PAYLOAD, signer.privateKey);
      assert.deepStrictEqual(await comms.verifyMpsMessage(msg, signer.publicKey), PAYLOAD);
      assert.deepStrictEqual(await comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: true }), PAYLOAD);
    });

    it('rejects a signature dated ahead of the local clock by default', async function () {
      const msg = await signAt(PAYLOAD, signer.privateKey, new Date(Date.now() + 5 * MINUTE_MS));
      await assert.rejects(comms.verifyMpsMessage(msg, signer.publicKey), FUTURE_SIGNATURE_ERROR);
      await assert.rejects(
        comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: false }),
        FUTURE_SIGNATURE_ERROR
      );
    });

    it('accepts a signature dated slightly ahead when allowClockSkew is set', async function () {
      const msg = await signAt(PAYLOAD, signer.privateKey, new Date(Date.now() + 5 * MINUTE_MS));
      assert.deepStrictEqual(await comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: true }), PAYLOAD);
    });

    it('accepts a signature from a key that was also created ahead of the local clock', async function () {
      const ahead = new Date(Date.now() + 5 * MINUTE_MS);
      const freshSigner = await generateKeyPair('fresh-signer', ahead);
      const msg = await signAt(PAYLOAD, freshSigner.privateKey, ahead);
      await assert.rejects(comms.verifyMpsMessage(msg, freshSigner.publicKey), FUTURE_SIGNATURE_ERROR);
      assert.deepStrictEqual(
        await comms.verifyMpsMessage(msg, freshSigner.publicKey, { allowClockSkew: true }),
        PAYLOAD
      );
    });

    it('rejects a signature dated beyond the tolerance even when allowClockSkew is set', async function () {
      const msg = await signAt(
        PAYLOAD,
        signer.privateKey,
        new Date(Date.now() + comms.SIGNATURE_DATE_TOLERANCE_MS + 5 * MINUTE_MS)
      );
      await assert.rejects(
        comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: true }),
        FUTURE_SIGNATURE_ERROR
      );
    });

    it('rejects an expired signature when allowClockSkew is set', async function () {
      const oldSigner = await generateKeyPair('old-signer', new Date(Date.now() - 3 * DAY_MS));
      const msg = await signWithLifetime(PAYLOAD, oldSigner.privateKey, new Date(Date.now() - 2 * DAY_MS), DAY_MS);
      await assert.rejects(comms.verifyMpsMessage(msg, oldSigner.publicKey), EXPIRED_SIGNATURE_ERROR);
      await assert.rejects(
        comms.verifyMpsMessage(msg, oldSigner.publicKey, { allowClockSkew: true }),
        EXPIRED_SIGNATURE_ERROR
      );
    });

    it('accepts an unexpired signature with a lifetime when allowClockSkew is set', async function () {
      const msg = await signWithLifetime(PAYLOAD, signer.privateKey, new Date(), DAY_MS);
      assert.deepStrictEqual(await comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: true }), PAYLOAD);
    });

    it('rejects a skewed signature from a different key when allowClockSkew is set', async function () {
      const msg = await signAt(PAYLOAD, other.privateKey, new Date(Date.now() + 5 * MINUTE_MS));
      await assert.rejects(
        comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: true }),
        /Could not find signing key/
      );
    });

    it('rejects a skewed signature over a tampered payload when allowClockSkew is set', async function () {
      const msg = await signAt(PAYLOAD, signer.privateKey, new Date(Date.now() + 5 * MINUTE_MS));
      const tampered = { ...msg, message: Buffer.from('00', 'hex').toString('base64') };
      await assert.rejects(
        comms.verifyMpsMessage(tampered, signer.publicKey, { allowClockSkew: true }),
        /Signed digest did not match|Signature verification failed/
      );
    });
  });
}

describe('MPC comms layers share one PGP implementation', function () {
  it('EdDSA and RedPallas MPS use the shared signer and verifier', function () {
    for (const comms of [EddsaMpsComms, RedPallasMpsComms]) {
      assert.strictEqual(comms.detachSignMpsMessage, PgpComms.detachSignMpsMessage);
      assert.strictEqual(comms.verifyMpsMessage, PgpComms.verifyMpsMessage);
      assert.strictEqual(comms.extractEd25519PublicKey, PgpComms.extractEd25519PublicKey);
      assert.strictEqual(comms.extractEd25519KeyPair, PgpComms.extractEd25519KeyPair);
    }
  });

  it('ECDSA DKLS uses the shared clock-skew tolerance', function () {
    assert.strictEqual(DklsComms.SIGNATURE_DATE_TOLERANCE_MS, PgpComms.SIGNATURE_DATE_TOLERANCE_MS);
  });
});

describe('pgpComms extractEd25519PublicKey clock skew', function () {
  it('extracts a current key without the option', async function () {
    const peer = await generateKeyPair('current-peer');
    const pk = await PgpComms.extractEd25519PublicKey(peer.publicKey);
    assert.strictEqual(pk.length, 32);
  });

  it('rejects a key generated ahead of the local clock by default', async function () {
    const ahead = await generateKeyPair('ahead-peer', new Date(Date.now() + 5 * MINUTE_MS));
    await assert.rejects(PgpComms.extractEd25519PublicKey(ahead.publicKey), FUTURE_SIGNATURE_ERROR);
  });

  it('accepts a key generated ahead when allowClockSkew is set', async function () {
    const ahead = await generateKeyPair('ahead-peer', new Date(Date.now() + 5 * MINUTE_MS));
    const pk = await PgpComms.extractEd25519PublicKey(ahead.publicKey, { allowClockSkew: true });
    assert.strictEqual(pk.length, 32);
  });

  it('extracts a private key pair generated ahead when allowClockSkew is set', async function () {
    const ahead = await generateKeyPair('ahead-peer', new Date(Date.now() + 5 * MINUTE_MS));
    const [pk, sk] = await PgpComms.extractEd25519KeyPair(ahead.privateKey, { allowClockSkew: true });
    assert.strictEqual(pk.length, 32);
    assert.strictEqual(sk.length, 32);
  });

  it('accepts a key generated behind the local clock with and without the option', async function () {
    const behind = await generateKeyPair('behind-peer', new Date(Date.now() - 6 * 60 * MINUTE_MS));
    assert.strictEqual((await PgpComms.extractEd25519PublicKey(behind.publicKey)).length, 32);
    assert.strictEqual((await PgpComms.extractEd25519PublicKey(behind.publicKey, { allowClockSkew: true })).length, 32);
  });

  it('accepts a currently valid key that expires within the tolerance window when allowClockSkew is set', async function () {
    const expiring = await generateKeyPair('expiring-peer', undefined, 60 * 60);
    assert.strictEqual((await PgpComms.extractEd25519PublicKey(expiring.publicKey)).length, 32);
    assert.strictEqual(
      (await PgpComms.extractEd25519PublicKey(expiring.publicKey, { allowClockSkew: true })).length,
      32
    );
  });

  it('accepts a skewed key with a short lifetime when allowClockSkew is set', async function () {
    const shortLived = await generateKeyPair('short-lived-ahead-peer', new Date(Date.now() + 5 * MINUTE_MS), 10 * 60);
    const pk = await PgpComms.extractEd25519PublicKey(shortLived.publicKey, { allowClockSkew: true });
    assert.strictEqual(pk.length, 32);
  });

  it('still rejects a key that has already expired when allowClockSkew is set', async function () {
    const expired = await generateKeyPair('expired-peer', new Date(Date.now() - 2 * 60 * MINUTE_MS), 60 * 60);
    await assert.rejects(PgpComms.extractEd25519PublicKey(expired.publicKey, { allowClockSkew: true }), /expired/i);
  });

  it('rejects a key generated beyond the tolerance even when allowClockSkew is set', async function () {
    const ahead = await generateKeyPair(
      'far-ahead-peer',
      new Date(Date.now() + PgpComms.SIGNATURE_DATE_TOLERANCE_MS + 5 * MINUTE_MS)
    );
    await assert.rejects(
      PgpComms.extractEd25519PublicKey(ahead.publicKey, { allowClockSkew: true }),
      FUTURE_SIGNATURE_ERROR
    );
  });
});
