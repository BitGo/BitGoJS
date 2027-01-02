import assert from 'assert';
import should from 'should';
import { STACKS_MAINNET, STACKS_TESTNET } from '@stacks/network';
import { MultiSigSpendingCondition } from '@stacks/transactions';
import { TransactionType, rawPrvToExtendedKeys } from '@bitgo/sdk-core';

import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { BitGoAPI } from '@bitgo/sdk-api';
import { coins } from '@bitgo/statics';

import { Stx, Tstx, StxLib } from '../../../src';
import * as testData from '../resources';

const { KeyPair } = StxLib;

describe('Stacks: Send Many Builder', function () {
  const coinName = 'stx';
  const coinNameTest = 'tstx';
  let bitgo: TestBitGoAPI;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, {
      env: 'mock',
    });
    bitgo.initializeTestVars();
    bitgo.safeRegister('stx', Stx.createInstance);
    bitgo.safeRegister('tstx', Tstx.createInstance);
  });
  describe('Stx Transfer Builder', () => {
    const factory = new StxLib.TransactionBuilderFactory(coins.get(coinNameTest));
    const factoryProd = new StxLib.TransactionBuilderFactory(coins.get(coinName));

    const initTxBuilder = () => {
      const txBuilder = factory.getTransferBuilder();
      txBuilder.fee({ fee: '180' });
      txBuilder.nonce(0);
      txBuilder.to(testData.TX_RECIEVER.address);
      txBuilder.amount('1000');
      return txBuilder;
    };

    describe('transfer builder environment', function () {
      it('should select the right network', function () {
        should.equal(factory.getTransferBuilder().coinName(), 'tstx');
        should.equal(factoryProd.getTransferBuilder().coinName(), 'stx');
        // used type any to access protected properties
        const txBuilder: any = factory.getTransferBuilder();
        const txBuilderProd: any = factoryProd.getTransferBuilder();

        txBuilder._network.should.deepEqual(STACKS_TESTNET);
        txBuilderProd._network.should.deepEqual(STACKS_MAINNET);
      });
    });

    describe('signing key validation', () => {
      const pubs = [testData.pub1, testData.pub2, testData.pub3];
      const foreignPrv = testData.secretKey1;
      const notOwnKey = { name: 'SigningError', message: /is not one of the transaction's keys/ };

      const buildUnsignedHex = async (pubKeys: string | string[], numberSignatures: number) => {
        const builder = initTxBuilder();
        builder.fromPubKey(pubKeys);
        builder.numberSignatures(numberSignatures);
        return (await builder.build()).toBroadcastFormat();
      };
      const getCondition = (tx: unknown) =>
        (tx as { stxTransaction: { auth: { spendingCondition: MultiSigSpendingCondition } } }).stxTransaction.auth
          .spendingCondition;

      [testData.prv1, testData.prv2, testData.prv3].forEach((prv, index) => {
        it(`should sign a 2-of-3 with own key ${index + 1}`, async () => {
          const unsignedHex = await buildUnsignedHex(pubs, 2);
          const builder = factory.from(unsignedHex);
          builder.sign({ key: prv });
          const tx = await builder.build();
          should.equal(tx.signature.length, 1);
          should.equal(getCondition(tx).fields.length, 3);
          should.equal(tx.toJson().from, (await factory.from(unsignedHex).build()).toJson().from);
        });
      });

      it('should reject a foreign key on an unsigned 2-of-3 and leave its keys unchanged', async () => {
        const unsignedHex = await buildUnsignedHex(pubs, 2);
        const builder = factory.from(unsignedHex);
        assert.throws(() => builder.sign({ key: foreignPrv }), notOwnKey);
        should.deepEqual((builder as any)._fromPubKeys, pubs);
        should.equal((await builder.build()).toBroadcastFormat(), unsignedHex);
      });

      it('should reject a foreign key on a half-signed 2-of-3', async () => {
        const builder = factory.from(await buildUnsignedHex(pubs, 2));
        builder.sign({ key: testData.prv1 });
        const halfSigned = await builder.build();
        const secondBuilder = factory.from(halfSigned.toBroadcastFormat());
        assert.throws(() => secondBuilder.sign({ key: foreignPrv }), notOwnKey);
      });

      it('should reject a foreign key whether it signs before or after fromPubKey', () => {
        const signLast = initTxBuilder();
        signLast.fromPubKey(pubs);
        assert.throws(() => signLast.sign({ key: foreignPrv }), notOwnKey);

        const signFirst = initTxBuilder();
        signFirst.sign({ key: foreignPrv });
        assert.throws(() => signFirst.fromPubKey(pubs), notOwnKey);
      });

      it('should reject a foreign key on a single-sig transaction', async () => {
        const unsignedHex = await buildUnsignedHex(testData.pub1, 1);
        assert.throws(() => factory.from(unsignedHex).sign({ key: foreignPrv }), notOwnKey);

        const builder = factory.from(unsignedHex);
        builder.sign({ key: testData.prv1 });
        const signedHex = (await builder.build()).toBroadcastFormat();
        assert.throws(() => factory.from(signedHex).sign({ key: foreignPrv }), notOwnKey);
      });

      it('should not append the signer as an extra key when the public keys are uncompressed', async () => {
        // Only pins that the key set is left alone. Such a transaction still does not verify, see
        // 'does not verify an uncompressed-key multisig tx'.
        const builder = initTxBuilder();
        builder.fromPubKey(
          [testData.prv1, testData.prv2, testData.prv3].map((prv) => new KeyPair({ prv }).getKeys().pub)
        );
        builder.sign({ key: testData.prv1 });
        const tx = await builder.build();
        should.equal(tx.signature.length, 1);
        should.equal(getCondition(tx).fields.length, 3);
      });

      it('should sign a 3-of-5', async () => {
        const prvs = ['04', '05'].map((byte) => byte.repeat(32) + '01');
        const fivePubs = [...pubs, ...prvs.map((prv) => new KeyPair({ prv }).getKeys(true).pub)];
        const builder = factory.from(await buildUnsignedHex(fivePubs, 3));
        [testData.prv1, testData.prv3, prvs[1]].forEach((key) => builder.sign({ key }));
        const tx = await builder.build();
        should.equal(tx.signature.length, 3);
        should.equal(getCondition(tx).fields.length, 5);
        should.equal(getCondition(tx).signaturesRequired, 3);
      });

      it('should keep exactly 3 auth fields through a 2-of-3 signing round trip', async () => {
        const unsignedHex = await buildUnsignedHex(pubs, 2);
        const firstBuilder = factory.from(unsignedHex);
        firstBuilder.sign({ key: testData.prv1 });
        const halfSigned = await firstBuilder.build();
        const secondBuilder = factory.from(halfSigned.toBroadcastFormat());
        secondBuilder.sign({ key: testData.prv2 });
        const signed = await secondBuilder.build();
        should.equal(signed.signature.length, 2);
        should.equal(getCondition(signed).fields.length, 3);
        should.exist((signed as any).stxTransaction.verifyOrigin());
        should.equal(signed.toJson().from, halfSigned.toJson().from);
      });
    });

    describe('should build ', () => {
      it('a signed transfer transaction', async () => {
        const builder = initTxBuilder();
        builder.fromPubKey(testData.TX_SENDER.pub);
        builder.sign({ key: testData.TX_SENDER.prv });
        const tx = await builder.build();

        const txJson = tx.toJson();
        // should.deepEqual(tx.signature.length, 1);
        should.deepEqual(txJson.payload.to, testData.TX_RECIEVER.address);
        should.deepEqual(txJson.payload.amount, '1000');
        should.deepEqual(txJson.from, testData.TX_SENDER.address);
        should.deepEqual(txJson.nonce, 0);
        should.deepEqual(txJson.fee.toString(), '180');
        should.deepEqual(tx.toBroadcastFormat(), testData.SIGNED_TRANSACTION);
        tx.type.should.equal(TransactionType.Send);

        tx.outputs.length.should.equal(1);
        tx.outputs[0].address.should.equal(testData.TX_RECIEVER.address);
        tx.outputs[0].value.should.equal('1000');
        tx.inputs.length.should.equal(1);
        tx.inputs[0].address.should.equal(testData.TX_SENDER.address);
        tx.inputs[0].value.should.equal('1000');
      });

      it('a transfer transaction with memo', async () => {
        const builder = initTxBuilder();
        builder.fromPubKey(testData.TX_SENDER.pub);
        builder.memo('This is an example');
        builder.sign({ key: testData.TX_SENDER.prv });
        const tx = await builder.build();
        const txJson = tx.toJson();
        should.deepEqual(txJson.payload.to, testData.TX_RECIEVER.address);
        should.deepEqual(txJson.payload.amount, '1000');
        should.deepEqual(txJson.payload.memo, 'This is an example');
        should.deepEqual(txJson.from, testData.TX_SENDER.address);
        should.deepEqual(txJson.nonce, 0);
        should.deepEqual(txJson.fee.toString(), '180');
      });

      it('an unsigned multisig signed and verified', async () => {
        const destination = 'STDE7Y8HV3RX8VBM2TZVWJTS7ZA1XB0SSC3NEVH0';
        const amount = '1000';
        const memo = 'test';
        const kp = new KeyPair({ prv: '21d43d2ae0da1d9d04cfcaac7d397a33733881081f0b2cd038062cf0ccbb752601' });
        const kp1 = new KeyPair({ prv: 'c71700b07d520a8c9731e4d0f095aa6efb91e16e25fb27ce2b72e7b698f8127a01' });
        const kp2 = new KeyPair({ prv: 'e75dcb66f84287eaf347955e94fa04337298dbd95aa0dbb985771104ef1913db01' });
        const txBuilder = factory.getTransferBuilder();
        txBuilder.fee({
          fee: '180',
        });
        txBuilder.to(destination);
        txBuilder.amount(amount);
        txBuilder.nonce(1);
        txBuilder.fromPubKey([kp.getKeys().pub, kp1.getKeys().pub, kp2.getKeys().pub]);
        txBuilder.numberSignatures(2);
        txBuilder.memo(memo);
        const tx = await txBuilder.build(); // unsigned multisig tx

        const txBuilder2 = factory.getTransferBuilder();
        txBuilder2.from(tx.toBroadcastFormat());
        txBuilder2.sign({ key: '21d43d2ae0da1d9d04cfcaac7d397a33733881081f0b2cd038062cf0ccbb752601' });
        txBuilder2.sign({ key: 'c71700b07d520a8c9731e4d0f095aa6efb91e16e25fb27ce2b72e7b698f8127a01' });
        txBuilder.fromPubKey([kp.getKeys().pub, kp1.getKeys().pub, kp2.getKeys().pub]);
        const signedTx = await txBuilder2.build(); // signed multisig tx

        const txBuilder3 = factory.getTransferBuilder();
        txBuilder3.from(signedTx.toBroadcastFormat());
        const remake = await txBuilder3.build();
        should.deepEqual(remake.toBroadcastFormat(), signedTx.toBroadcastFormat());
      });

      it('an half signed tx', async () => {
        const destination = 'STDE7Y8HV3RX8VBM2TZVWJTS7ZA1XB0SSC3NEVH0';
        const amount = '1000';
        const memo = 'test';
        const kp = new KeyPair({ prv: '21d43d2ae0da1d9d04cfcaac7d397a33733881081f0b2cd038062cf0ccbb752601' });
        const kp1 = new KeyPair({ prv: 'c71700b07d520a8c9731e4d0f095aa6efb91e16e25fb27ce2b72e7b698f8127a01' });
        const kp2 = new KeyPair({ prv: 'e75dcb66f84287eaf347955e94fa04337298dbd95aa0dbb985771104ef1913db01' });
        const txBuilder = factory.getTransferBuilder();
        txBuilder.fee({
          fee: '180',
        });
        txBuilder.to(destination);
        txBuilder.amount(amount);
        txBuilder.nonce(1);
        txBuilder.sign({ key: '21d43d2ae0da1d9d04cfcaac7d397a33733881081f0b2cd038062cf0ccbb752601' });
        txBuilder.fromPubKey([kp.getKeys(true).pub, kp1.getKeys(true).pub, kp2.getKeys(true).pub]);
        txBuilder.numberSignatures(2);
        txBuilder.memo(memo);
        const tx = await txBuilder.build(); // half signed multisig tx
        should.deepEqual(tx.signature.length, 1);
        const txBuilder2 = factory.getTransferBuilder();
        txBuilder2.from(tx.toBroadcastFormat());
        txBuilder2.sign({ key: 'c71700b07d520a8c9731e4d0f095aa6efb91e16e25fb27ce2b72e7b698f8127a01' });
        txBuilder2.fromPubKey([kp.getKeys(true).pub, kp1.getKeys(true).pub, kp2.getKeys(true).pub]);
        const signedTx = await txBuilder2.build();
        should.deepEqual(
          signedTx.toBroadcastFormat(),
          '808000000004012fe507c09dbb23c3b7e5d166c81fc4b87692510b000000000000000100000000000000b4000000030201091538373641a50a4ebd6f653bb7b477489aceec50eff963072a838d2eaf50e4784c7c6d1490f57b899f0f04c215fce9176d9bb4ce19bfb07499c48878675a1f02008074202e04a7c777b4cdd26ad3fd35194311536113666d81a3840148e59eb43f274d88768ef1202d55633bfdcde8c6057932107354f406af6c378b6ea6b75d1a00038e3c4529395611be9abf6fa3b6987e81d402385e3d605a073f42f407565a4a3d000203020000000000051a1ae3f911d8f1d46d7416bfbe4b593fd41eac19cb00000000000003e874657374000000000000000000000000000000000000000000000000000000000000'
        );
        should.deepEqual(signedTx.signature.length, 2);
      });

      it('an half signed tx with xprv', async () => {
        const destination = 'STDE7Y8HV3RX8VBM2TZVWJTS7ZA1XB0SSC3NEVH0';
        const amount = '1000';
        const memo = 'test';
        const kp = new KeyPair({ prv: '21d43d2ae0da1d9d04cfcaac7d397a33733881081f0b2cd038062cf0ccbb752601' });
        const kp1 = new KeyPair({ prv: 'c71700b07d520a8c9731e4d0f095aa6efb91e16e25fb27ce2b72e7b698f8127a01' });
        const kp2 = new KeyPair({ prv: 'e75dcb66f84287eaf347955e94fa04337298dbd95aa0dbb985771104ef1913db01' });
        const txBuilder = factory.getTransferBuilder();
        txBuilder.fee({
          fee: '180',
        });
        txBuilder.to(destination);
        txBuilder.amount(amount);
        txBuilder.nonce(1);
        txBuilder.sign({ key: '21d43d2ae0da1d9d04cfcaac7d397a33733881081f0b2cd038062cf0ccbb752601' });
        txBuilder.fromPubKey([kp.getKeys(true).pub, kp1.getKeys(true).pub, kp2.getKeys(true).pub]);
        txBuilder.numberSignatures(2);
        txBuilder.memo(memo);
        const tx = await txBuilder.build(); // half signed multisig tx
        should.deepEqual(tx.signature.length, 1);
        const txBuilder2 = factory.getTransferBuilder();
        txBuilder2.from(tx.toBroadcastFormat());
        txBuilder2.fromPubKey([kp.getKeys(true).pub, kp1.getKeys(true).pub, kp2.getKeys(true).pub]);
        const extendedKey = rawPrvToExtendedKeys(kp1.getKeys(false).prv!);
        txBuilder2.sign({ key: extendedKey.xprv });
        const signedTx = await txBuilder2.build();
        should.deepEqual(
          signedTx.toBroadcastFormat(),
          '808000000004012fe507c09dbb23c3b7e5d166c81fc4b87692510b000000000000000100000000000000b4000000030201091538373641a50a4ebd6f653bb7b477489aceec50eff963072a838d2eaf50e4784c7c6d1490f57b899f0f04c215fce9176d9bb4ce19bfb07499c48878675a1f02008074202e04a7c777b4cdd26ad3fd35194311536113666d81a3840148e59eb43f274d88768ef1202d55633bfdcde8c6057932107354f406af6c378b6ea6b75d1a00038e3c4529395611be9abf6fa3b6987e81d402385e3d605a073f42f407565a4a3d000203020000000000051a1ae3f911d8f1d46d7416bfbe4b593fd41eac19cb00000000000003e874657374000000000000000000000000000000000000000000000000000000000000'
        );
        should.deepEqual(signedTx.signature.length, 2);
      });

      it('a multisig transfer transaction', async () => {
        const builder = initTxBuilder();
        builder.memo('test memo');
        builder.sign({ key: testData.prv1 });
        builder.sign({ key: testData.prv2 });
        builder.fromPubKey([testData.pub1, testData.pub2, testData.pub3]);
        const tx = await builder.build();
        should.deepEqual(tx.toBroadcastFormat(), testData.MULTI_SIG_SIGNED_TRANSACTION);
        should.deepEqual(tx.signature.length, 2);
      });

      it('a multisig serialized transfer transaction', async () => {
        const builder = factory.from(testData.MULTI_SIG_SIGNED_TRANSACTION);
        const tx = await builder.build();
        should.deepEqual(tx.toBroadcastFormat(), testData.MULTI_SIG_SIGNED_TRANSACTION);
      });

      it('builds an uncompressed-key multisig transfer byte-identically to the v2 fixture', async () => {
        // Pins the appendOrigin encoding for uncompressed keys against a v2.0.1-generated fixture:
        // the key is appended as given (uncompressed tag) while the serialized key stays 33 bytes.
        const uncompressedPubs = [testData.prv1, testData.prv2, testData.prv3].map(
          (prv) => new KeyPair({ prv }).getKeys().pub
        );
        uncompressedPubs.forEach((pub) => should.equal(pub.length, 130));

        const unsignedBuilder = initTxBuilder();
        unsignedBuilder.fromPubKey(uncompressedPubs);
        unsignedBuilder.numberSignatures(2);
        const unsigned = await unsignedBuilder.build();
        should.deepEqual(unsigned.toBroadcastFormat(), testData.UNCOMPRESSED_MULTISIG_UNSIGNED_TRANSFER);

        const signingBuilder = factory.getTransferBuilder();
        signingBuilder.from(unsigned.toBroadcastFormat());
        signingBuilder.sign({ key: testData.prv1 });
        signingBuilder.sign({ key: testData.prv2 });
        signingBuilder.fromPubKey(uncompressedPubs);
        const signed = await signingBuilder.build();
        should.deepEqual(signed.toBroadcastFormat(), testData.UNCOMPRESSED_MULTISIG_SIGNED_TRANSFER);
        should.deepEqual(signed.signature.length, 2);
      });

      it('re-derives the sender from compressed keys when rebuilding an uncompressed-key multisig tx', async () => {
        // Known limitation, pre-existing (v2 behaves the same — its deserialized signature fields
        // recover the compressed key and the appended origin field deserializes to a 33-byte key, so
        // `initBuilder` always repopulates compressed pubkeys). A `from(hex)` rebuild therefore
        // re-derives the sender from the compressed keys and is not byte-identical to the original
        // uncompressed-key tx. The fresh build path above is unaffected.
        const rebuiltBuilder = factory.from(testData.UNCOMPRESSED_MULTISIG_SIGNED_TRANSFER);
        const rebuilt = await rebuiltBuilder.build();
        const rebuiltSender = (
          rebuilt as never as { stxTransaction: { auth: { spendingCondition: { signer: string } } } }
        ).stxTransaction.auth.spendingCondition.signer;
        should.equal(rebuiltSender, '2fe507c09dbb23c3b7e5d166c81fc4b87692510b');
        should.notEqual(rebuilt.toBroadcastFormat(), testData.UNCOMPRESSED_MULTISIG_SIGNED_TRANSFER);
      });

      it('a compressed-key multisig tx verifies and round-trips byte-identically', async () => {
        // The standard path: compressed keys make the signer hash match the keys recoverable from the
        // auth fields, so the tx verifies and the `from(hex)` rebuild is byte-identical.
        const builder = initTxBuilder();
        builder.memo('test memo');
        builder.sign({ key: testData.prv1 });
        builder.sign({ key: testData.prv2 });
        builder.fromPubKey([testData.pub1, testData.pub2, testData.pub3]);
        builder.numberSignatures(2);
        const tx = await builder.build();
        should.deepEqual(tx.toBroadcastFormat(), testData.MULTI_SIG_SIGNED_TRANSACTION);
        const verify = (t: unknown) =>
          (t as never as { stxTransaction: { verifyOrigin: () => string } }).stxTransaction.verifyOrigin();
        should.exist(verify(tx));

        const rebuilt = await factory.from(tx.toBroadcastFormat()).build();
        should.deepEqual(rebuilt.toBroadcastFormat(), testData.MULTI_SIG_SIGNED_TRANSACTION);
        should.equal(verify(rebuilt), verify(tx));
      });

      it('does not verify an uncompressed-key multisig tx (pre-existing, v2-identical)', async () => {
        // The signer hash is derived from the uncompressed keys, but the auth fields only carry the
        // compressed key bytes, so a re-derivation from the tx's own fields can never match the
        // signer — such txs are invalid by construction (stacks.js v2 behaves the same). Pinned so
        // the limitation is explicit instead of assumed working.
        const uncompressedPubs = [testData.prv1, testData.prv2, testData.prv3].map(
          (prv) => new KeyPair({ prv }).getKeys().pub
        );
        const builder = factory.getTransferBuilder();
        builder.fee({ fee: '180' });
        builder.nonce(0);
        builder.to(testData.TX_RECIEVER.address);
        builder.amount('1000');
        builder.sign({ key: testData.prv1 });
        builder.sign({ key: testData.prv2 });
        builder.fromPubKey(uncompressedPubs);
        builder.numberSignatures(2);
        const tx = await builder.build();
        should.throws(
          () => (tx as never as { stxTransaction: { verifyOrigin: () => string } }).stxTransaction.verifyOrigin(),
          /Signer hash does not equal hash of public key/
        );
      });

      it('a transfer transaction signed multiple times', async () => {
        const builder = initTxBuilder();
        builder.memo('test memo');
        builder.sign({ key: testData.prv1 });
        builder.sign({ key: testData.prv2 });
        builder.fromPubKey([testData.pub1, testData.pub2, testData.pub3]);
        builder.numberSignatures(2);
        const tx = await builder.build();
        const txJson = tx.toJson();
        should.deepEqual(tx.signature.length, 2);
        should.deepEqual(txJson.fee.toString(), '180');
        should.deepEqual(txJson.payload.to, testData.TX_RECIEVER.address);
        should.deepEqual(txJson.payload.memo, 'test memo');
        should.deepEqual(txJson.payload.amount, '1000');
      });

      it('a transfer transaction with amount 0', async () => {
        const builder = initTxBuilder();
        builder.amount('0');
        builder.fromPubKey(testData.TX_SENDER.pub);
        builder.sign({ key: testData.TX_SENDER.prv });
        const tx = await builder.build();
        const txJson = tx.toJson();
        should.deepEqual(txJson.payload.to, testData.TX_RECIEVER.address);
        should.deepEqual(txJson.payload.amount, '0');
        should.deepEqual(txJson.from, testData.TX_SENDER.address);
        should.deepEqual(txJson.fee.toString(), '180');
      });

      it('get pubkey of a transfer transaction signed 1', async () => {
        const txBuilder2: any = factory.getTransferBuilder();
        txBuilder2.from(testData.SIGNED_TRANSACTION_PK_1_3);
        should.deepEqual(txBuilder2._fromPubKeys, [testData.pub1, testData.pub2, testData.pub3]);
      });

      it('get pubkey of a transfer transaction signed 2', async () => {
        const txBuilder2: any = factory.getTransferBuilder();
        txBuilder2.from(testData.SIGNED_TRANSACTION_PK_2_3);
        should.deepEqual(txBuilder2._fromPubKeys, [testData.pub1, testData.pub2, testData.pub3]);
      });

      it('a transfer transaction signed multiple times with mid key no signer', async () => {
        const builder = initTxBuilder();
        builder.memo('test');
        builder.sign({ key: testData.prv1 });
        builder.fromPubKey([testData.pub1, testData.pub2, testData.pub3]);
        builder.numberSignatures(2);
        const tx = await builder.build();
        const txBuilder2 = factory.getTransferBuilder();
        txBuilder2.from(tx.toBroadcastFormat());
        txBuilder2.sign({ key: testData.prv3 });
        const signedTx = await txBuilder2.build();

        const txJson = signedTx.toJson();
        should.deepEqual(signedTx.toBroadcastFormat(), testData.SIGNED_TRANSACTION_PK_1_3);

        should.deepEqual(signedTx.signature.length, 2);
        should.deepEqual(txJson.fee.toString(), '180');
        should.deepEqual(txJson.payload.to, testData.TX_RECIEVER.address);
        should.deepEqual(txJson.payload.memo, 'test');
        should.deepEqual(txJson.payload.amount, '1000');
      });

      it('a transfer transaction signed multiple times with first key no signer', async () => {
        const builder = initTxBuilder();
        builder.memo('test');
        builder.sign({ key: testData.prv2 });
        builder.fromPubKey([testData.pub1, testData.pub2, testData.pub3]);
        builder.numberSignatures(2);
        const tx = await builder.build();
        const txBuilder2 = factory.getTransferBuilder();
        txBuilder2.from(tx.toBroadcastFormat());
        txBuilder2.sign({ key: testData.prv3 });
        const signedTx = await txBuilder2.build();

        const txJson = signedTx.toJson();
        should.deepEqual(signedTx.toBroadcastFormat(), testData.SIGNED_TRANSACTION_PK_2_3);

        should.deepEqual(signedTx.signature.length, 2);
        should.deepEqual(txJson.fee.toString(), '180');
        should.deepEqual(txJson.payload.to, testData.TX_RECIEVER.address);
        should.deepEqual(txJson.payload.memo, 'test');
        should.deepEqual(txJson.payload.amount, '1000');
      });

      describe('serialized transactions', () => {
        it('a non signed transfer transaction from serialized', async () => {
          const builder = factory.from(testData.RAW_TX_UNSIGNED);
          builder.sign({ key: testData.TX_SENDER.prv });
          const tx2 = await builder.build();
          should.deepEqual(tx2.toBroadcastFormat(), testData.SIGNED_TRANSACTION);
          tx2.type.should.equal(TransactionType.Send);
        });

        it('a signed transfer transaction from serialized', async () => {
          const txBuilder = factory.from(testData.SIGNED_TRANSACTION);
          const tx = await txBuilder.build();
          should.deepEqual(tx.toBroadcastFormat(), testData.SIGNED_TRANSACTION);
          tx.type.should.equal(TransactionType.Send);
        });

        it('a signed transfer transaction from serilaized 1', async () => {
          const txBuilder = factory.from(testData.SIGNED_TRANSACTION_PK_2_3);
          const tx = await txBuilder.build();
          should.deepEqual(tx.toBroadcastFormat(), testData.SIGNED_TRANSACTION_PK_2_3);
          tx.type.should.equal(TransactionType.Send);
        });

        it('a signed transfer transaction from serilaized 2', async () => {
          const txBuilder = factory.from(testData.SIGNED_TRANSACTION_PK_1_3);
          const tx = await txBuilder.build();
          should.deepEqual(tx.toBroadcastFormat(), testData.SIGNED_TRANSACTION_PK_1_3);
          tx.type.should.equal(TransactionType.Send);
        });
      });

      describe('should fail', () => {
        it('a transfer transaction with an invalid key', () => {
          const builder = initTxBuilder();
          assert.throws(() => builder.sign({ key: 'invalidKey' }), /Unsupported private key/);
        });

        it('a transfer transaction with an invalid destination address', () => {
          const txBuilder = factory.getTransferBuilder();
          assert.throws(() => txBuilder.to('invalidaddress'), /Invalid address/);
        });

        it('a transfer transaction with an invalid amount: text value', () => {
          const txBuilder = factory.getTransferBuilder();
          assert.throws(() => txBuilder.amount('invalidamount'), /Invalid amount/);
        });

        it('a transfer transaction with an invalid amount: negative value', () => {
          const txBuilder = factory.getTransferBuilder();
          assert.throws(() => txBuilder.amount('-5'), /Invalid amount/);
        });

        it('a transfer transaction with an invalid memo', async () => {
          const txBuilder = factory.getTransferBuilder();
          assert.throws(() => txBuilder.memo('This is a memo that is too long for a transaction'), /Memo is too long/);
        });
      });
    });
  });
});
