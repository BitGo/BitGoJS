import bs58check from 'bs58check';
import assert from 'assert';
import { secp256k1 } from '@noble/curves/secp256k1';
import { getAddressFromPublicKey, isValidAddress } from '../../src/lib/address';
import { computeFee, feeSizeTemplate } from '../../src/lib/fee';
import { buildPreimage, computeHashText, signingDigest } from '../../src/lib/hash';
import { decodeSignature, encodeSignature, verifySignature } from '../../src/lib/signature';
import { toDecimalText } from '../../src/lib/amount';
import { docsAddress, mined, nodeHashed } from '../resources/vfx';

const vectors = [...Object.entries(mined), ['nodeHashed', nodeHashed] as const];

describe('VFX transaction hash', function () {
  vectors.forEach(([name, vector]) => {
    it(`reproduces the node's hash of ${name}`, function () {
      assert.strictEqual(computeHashText(vector.fields), vector.hash);
    });
  });

  it('ends a native transfer preimage with TX (null Data adds nothing)', function () {
    assert.match(buildPreimage(nodeHashed.fields), /0TX$/);
  });

  it('changes when the amount spelling changes', function () {
    const respelled = { ...nodeHashed.fields, Amount: '0.50' };
    assert.notStrictEqual(computeHashText(respelled), nodeHashed.hash);
  });
});

describe('VFX fee', function () {
  vectors.forEach(([name, vector]) => {
    it(`reproduces the node's size and fee of ${name}`, function () {
      const f = vector.fields;
      const params = {
        from: f.FromAddress,
        to: f.ToAddress,
        amountText: f.Amount,
        nonce: f.Nonce,
        timestamp: f.Timestamp,
      };
      assert.strictEqual(feeSizeTemplate(params).length, vector.feeSize);
      assert.strictEqual(toDecimalText(computeFee(params)), f.Fee);
    });
  });

  it('rounds up at the eighth decimal', function () {
    // 307 chars → 0.0000059960…, rounded up to 0.000006; 308 chars → 0.0000060156…, up to 0.00000602.
    const f = nodeHashed.fields;
    const params = {
      from: f.FromAddress,
      to: f.ToAddress,
      amountText: f.Amount,
      nonce: f.Nonce,
      timestamp: f.Timestamp,
    };
    assert.strictEqual(computeFee(params), '600');
    assert.strictEqual(computeFee({ ...params, nonce: 10 }), '602');
  });
});

describe('VFX signature envelope', function () {
  it('decodes, verifies and re-encodes the HSM-signed on-chain signature byte for byte', function () {
    const { hash, signature } = mined.hsmSigned;
    const digest = signingDigest(hash);
    assert.strictEqual(verifySignature(signature, digest), true);
    const { r, s, publicKey } = decodeSignature(signature);
    assert.strictEqual(encodeSignature(r, s, publicKey), signature);
    assert.strictEqual(encodeSignature(r, s, secp256k1.ProjectivePoint.fromHex(publicKey).toHex(true)), signature);
  });

  it('normalises a high-s signature to low-s', function () {
    const { r, s, publicKey } = decodeSignature(mined.funding.signature);
    const highS = (secp256k1.CURVE.n - BigInt(`0x${s}`)).toString(16).padStart(64, '0');
    assert.strictEqual(encodeSignature(r, highS, publicKey), mined.funding.signature);
  });

  it('rejects a signature over a different digest', function () {
    assert.strictEqual(verifySignature(mined.hsmSigned.signature, signingDigest(mined.funding.hash)), false);
  });

  it('rejects a malformed field', function () {
    assert.throws(() => decodeSignature('no-dot'));
    assert.throws(() => decodeSignature(`${mined.hsmSigned.signature.split('.')[0]}.abc`));
    const [der, pub] = mined.hsmSigned.signature.split('.');
    assert.throws(() => decodeSignature(`${der.replace('=', '')}.${pub}`), /canonical base64/);
    assert.throws(() => decodeSignature(`${der.slice(0, 10)}!${der.slice(10)}.${pub}`), /canonical base64/);
  });
});

describe('VFX address', function () {
  it('derives the docs mainnet example', function () {
    assert.strictEqual(getAddressFromPublicKey(docsAddress.publicKey, 'mainnet'), docsAddress.address);
  });

  it('derives the MPC sender address from the key in its on-chain signature (compressed or not)', function () {
    const { publicKey } = decodeSignature(mined.hsmSigned.signature);
    const compressed = secp256k1.ProjectivePoint.fromHex(publicKey).toHex(true);
    assert.strictEqual(getAddressFromPublicKey(publicKey, 'testnet'), mined.hsmSigned.fields.FromAddress);
    assert.strictEqual(getAddressFromPublicKey(compressed, 'testnet'), mined.hsmSigned.fields.FromAddress);
  });

  it('validates per network', function () {
    assert.strictEqual(isValidAddress(docsAddress.address, 'mainnet'), true);
    assert.strictEqual(isValidAddress(docsAddress.address, 'testnet'), false);
    assert.strictEqual(isValidAddress(mined.hsmSigned.fields.FromAddress, 'testnet'), true);
    assert.strictEqual(isValidAddress(mined.hsmSigned.fields.FromAddress, 'mainnet'), false);
  });

  it('rejects a bad checksum, garbage and reserve addresses', function () {
    const address = mined.hsmSigned.fields.FromAddress;
    const tampered = address.slice(0, -1) + (address.endsWith('a') ? 'b' : 'a');
    assert.strictEqual(isValidAddress(tampered, 'testnet'), false);
    assert.strictEqual(isValidAddress('', 'testnet'), false);
    assert.strictEqual(isValidAddress('not-an-address', 'testnet'), false);
    // Core's reserve encoding: prefix 0x89 0xB9 0x21 + the first 18 bytes of the key hash (21 bytes).
    const keyHash = Buffer.from('a16adb8cccf42ae946e5291c9d35efe815450cf2', 'hex');
    const reserve = bs58check.encode(Buffer.concat([Buffer.from([0x89, 0xb9, 0x21]), keyHash]).subarray(0, 21));
    assert.strictEqual(reserve, 'xRBXC4EbMcQhFhXEs4w5mesa3mLiEPaWhY');
    assert.strictEqual(isValidAddress(reserve, 'testnet'), false);
  });
});
