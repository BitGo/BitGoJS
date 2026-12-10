import assert from 'assert';
import * as pgp from 'openpgp';
import * as EddsaMpsComms from '../../../src/tss/eddsa-mps/commsLayer';
import * as RedPallasMpsComms from '../../../src/tss/redpallas-mps/commsLayer';

const MINUTE_MS = 60 * 1000;
const PAYLOAD = Buffer.from('deadbeefcafebabe', 'hex');

type MpsComms = typeof EddsaMpsComms | typeof RedPallasMpsComms;
type KeyPair = { privateKey: pgp.PrivateKey; publicKey: pgp.PublicKey };

async function generateKeyPair(name: string, date?: Date): Promise<KeyPair> {
  const { privateKey, publicKey } = await pgp.generateKey({
    userIDs: [{ name }],
    curve: 'ed25519',
    format: 'object',
    date,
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

const FUTURE_SIGNATURE_ERROR = /Signature creation time is in the future/;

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
      assert.strictEqual(comms.MPS_SIGNATURE_CLOCK_SKEW_TOLERANCE_MS, 24 * 60 * MINUTE_MS);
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
        new Date(Date.now() + comms.MPS_SIGNATURE_CLOCK_SKEW_TOLERANCE_MS + 5 * MINUTE_MS)
      );
      await assert.rejects(
        comms.verifyMpsMessage(msg, signer.publicKey, { allowClockSkew: true }),
        FUTURE_SIGNATURE_ERROR
      );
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
