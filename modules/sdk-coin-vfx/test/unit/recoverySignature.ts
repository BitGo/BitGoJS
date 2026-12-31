import assert from 'assert';
import { secp256k1 } from '@noble/curves/secp256k1';
import { Ecdsa, ECDSAUtils } from '@bitgo/sdk-core';
import { DklsTypes, DklsUtils } from '@bitgo/sdk-lib-mpc';
import { coins } from '@bitgo/statics';
import { computeHashText, decodeSignature, getAddressFromPublicKey, signingDigest, Transaction } from '../../src/lib';
import { mined } from '../resources/vfx';

/**
 * Recovery signs without BitGo: the user and backup DKLS shares produce the signature, the way the
 * other MPCv2 coins recover (ECDSAUtils.signRecoveryMpcV2, path m/0). The VFX envelope must verify
 * over SHA-256 of the hash text, carry low-s, and name the key that derives the sender address.
 */
describe('VFX recovery signature (user + backup)', function () {
  let userKeyShare: Buffer;
  let backupKeyShare: Buffer;
  let commonKeyChain: string;
  let senderPublicKey: string;
  let sender: string;

  before('runs a 2-of-3 DKLS DKG', async function () {
    const [user, backup] = await DklsUtils.generateDKGKeyShares();
    userKeyShare = user.getKeyShare();
    backupKeyShare = backup.getKeyShare();
    commonKeyChain = DklsTypes.getCommonKeychain(userKeyShare);
    assert.strictEqual(DklsTypes.getCommonKeychain(backupKeyShare), commonKeyChain);
    senderPublicKey = new Ecdsa().deriveUnhardened(commonKeyChain, 'm/0').slice(0, 66);
    sender = getAddressFromPublicKey(senderPublicKey, 'testnet');
  });

  it('produces a broadcastable transfer from the wallet root address', async function () {
    const fields = { ...mined.hsmSigned.fields, FromAddress: sender };
    const hash = computeHashText(fields);
    const tx = new Transaction(coins.get('tvfx'));
    tx.fromRawTransaction(Buffer.from(JSON.stringify({ ...fields, Hash: hash }), 'utf8').toString('hex'));

    const { r, s } = await ECDSAUtils.signRecoveryMpcV2(
      signingDigest(hash),
      userKeyShare,
      backupKeyShare,
      commonKeyChain
    );
    // addSignature rejects a key that does not derive FromAddress and a signature that does not verify.
    tx.addSignature(r, s, senderPublicKey);

    const broadcast = JSON.parse(tx.toBroadcastFormat());
    assert.strictEqual(broadcast.Hash, hash);
    assert.strictEqual(broadcast.FromAddress, sender);
    const decoded = decodeSignature(broadcast.Signature);
    assert.strictEqual(getAddressFromPublicKey(decoded.publicKey, 'testnet'), sender);
    assert.ok(BigInt(`0x${decoded.s}`) <= secp256k1.CURVE.n / BigInt(2), 'signature must be low-s');
  });

  it('is rejected for a transaction from another address', async function () {
    const hash = computeHashText(mined.hsmSigned.fields);
    const tx = new Transaction(coins.get('tvfx'));
    tx.fromRawTransaction(
      Buffer.from(JSON.stringify({ ...mined.hsmSigned.fields, Hash: hash }), 'utf8').toString('hex')
    );
    const { r, s } = await ECDSAUtils.signRecoveryMpcV2(
      signingDigest(hash),
      userKeyShare,
      backupKeyShare,
      commonKeyChain
    );
    assert.throws(() => tx.addSignature(r, s, senderPublicKey), /does not derive the sender address/);
  });
});
