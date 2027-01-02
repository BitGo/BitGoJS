import assert from 'node:assert';
import { afterEach, before, describe, it, mock } from 'node:test';
import { BitGoAPI } from '@bitgo/sdk-api';
import { ErrorNoInputToRecover, RecoveryProviderError } from '@bitgo/sdk-core';
import { TestBitGoAPI, TestBitGo } from '@bitgo/sdk-test';
import * as _ from 'lodash';
import nock from 'nock';
import { Trx, Ttrx, Utils } from '../../src';
import { signTxOptions, mockTx } from '../fixtures';
import {
  baseAddressBalance,
  SampleRawTokenSendTxn,
  receiveAddressBalance,
  TestRecoverData,
  TssTestRecoverData,
  creationTransaction,
} from '../resources';

describe('TRON:', function () {
  const bitgo: TestBitGoAPI = TestBitGo.decorate(BitGoAPI, { env: 'test' });
  bitgo.initializeTestVars();
  bitgo.safeRegister('trx', Trx.createInstance);
  bitgo.safeRegister('ttrx', Ttrx.createInstance);

  let basecoin;

  // Test data from wallet 693b011a3ec26986f569b02140c7627e
  const testWalletData = {
    rootAddress: 'TAf36b36eqoMCzJJm3jwSsP81UvkMxrPbi',
    receiveAddress: 'TFaD6DeKFMcBuGuDD7LbbqxTnKunhXfdya',
    receiveAddressIndex: 2,
    keychains: [
      {
        id: '693b0110271fc3f5749754097793bb8d',
        pub: 'xpub661MyMwAqRbcFsVAdZyN2m8p21WHXg8NRNkqKApyS5gwmFsPdRTrmHYCnzR9vYe8DQ4uWGCBcAAsWE3r97HsFS3K2faZ2ejXNhHxdEoAEWC',
      },
      {
        id: '693b011065b9c4674825ce1f849b7bef',
        pub: 'xpub661MyMwAqRbcErKpZr9ztTFJk6fzXWatMFgRnpXfsjybWBfE9847EVGrHHBsGP8fcnzJmJuevAbPUEpjHTjEEWfYUWNMEDahvssQein848o',
      },
      {
        id: '693b01117c41846abb04818815b89b6c',
        pub: 'xpub661MyMwAqRbcFqZd7XU9DFW4f29VJzQt7UCA51ypaWa5ymhQ2pRZDTgViw3vZ56PqZ8dj1cracN3fAWhaiG1QKj9mvyt9Cba4nM2tPibNKw',
      },
    ],
  };

  before(function () {
    basecoin = bitgo.coin('ttrx');
  });

  it('should instantiate the coin', function () {
    const basecoin = bitgo.coin('trx');
    assert.ok(basecoin instanceof Trx);
  });

  it('explain a txHex', async function () {
    const txHex = JSON.stringify(mockTx);
    const explainParams = {
      txHex,
      feeInfo: { fee: 1 },
      txID: mockTx.txID,
    };
    const explanation = await basecoin.explainTransaction(explainParams);
    const toAddress = Utils.getBase58AddressFromHex(mockTx.raw_data.contract[0].parameter.value.to_address);
    assert.equal(explanation.id, mockTx.txID);
    assert.equal(explanation.outputs.length, 1);
    assert.equal(explanation.outputs[0].amount, '10');
    assert.equal(explanation.outputs[0].address, toAddress);
    assert.equal(explanation.outputAmount, '10');
    assert.equal(explanation.changeAmount, '0');
    assert.equal(explanation.changeOutputs.length, 0);
    assert.equal(explanation.fee.fee, 1);
    assert.equal(explanation.expiration, mockTx.raw_data.expiration);
    assert.equal(explanation.timestamp, mockTx.raw_data.timestamp);
  });

  it('should check valid addresses', function () {
    const badAddresses = [
      '',
      null,
      'xxxx',
      'YZ09fd-',
      '412C2BA4A9FF6C53207DC5B686BFECF75EA7B805772', // 43 hex chars — too long
      '412C2BA4A9FF6C53207DC5B686BFECF75EA7B80', // too short
      'TBChwKYNaTo4a4N68Me1qEiiKsRDspXqLLZ', // invalid base58 checksum
      '0x341qg3922b1', // non-hex
      '96be113992bdc3be24c11f6017085b605d253649', // bare 20-byte — not an on-chain address form
    ];
    // base58 and hex (0x / 41) are alternative encodings of the same address (COINS-1575)
    const goodAddresses = [
      'TBChwKYNaTo4a4N68Me1qEiiKsRDspXqLp',
      'TPcf5jtYUhCN1X14tN577zF4NepbDZbxT7',
      '0x96be113992bdc3be24c11f6017085b605d253649',
      '41E0C0F581D7D02D40826C1C6CBEE71F625D6344D0',
      '412C2BA4A9FF6C53207DC5B686BFECF75EA7B80577',
      '418840E6C55B9ADA326D211D818C34A994AECED808',
      '412A2B9F7641D0750C1E822D0E49EF765C8106524B',
      '41A614F803B6FD780986A42C78EC9C7F77E6DED13C',
    ];

    badAddresses.map((addr) => {
      assert.equal(basecoin.isValidAddress(addr as string), false);
    });
    goodAddresses.map((addr) => {
      assert.equal(basecoin.isValidAddress(addr), true);
    });
  });

  it('should canonicalize hex addresses to base58 (COINS-1575)', function () {
    const base58 = 'TGai5uHgBcoLERrzDXMepqZB8Et7D8nV8K';
    const hex41 = '414887974f42a789ef6d4dfc7ba28b1583219434b3';
    const hex0x = '0x4887974f42a789ef6d4dfc7ba28b1583219434b3';

    assert.equal(basecoin.canonicalAddress(base58), base58);
    assert.equal(basecoin.canonicalAddress(hex41), base58);
    assert.equal(basecoin.canonicalAddress(hex0x), base58);
    assert.equal(basecoin.canonicalAddress('not-an-address'), 'not-an-address');
  });

  it('should reject hex forms in strict Base58 mode', function () {
    const base58 = 'TGai5uHgBcoLERrzDXMepqZB8Et7D8nV8K';
    const hex41 = '414887974f42a789ef6d4dfc7ba28b1583219434b3';
    const hex0x = '0x4887974f42a789ef6d4dfc7ba28b1583219434b3';

    // default behavior unchanged: all three forms accepted
    assert.equal(basecoin.isValidAddress(base58), true);
    assert.equal(basecoin.isValidAddress(hex41), true);
    assert.equal(basecoin.isValidAddress(hex0x), true);

    // strictBase58: only canonical Base58 accepted
    assert.equal(basecoin.isValidAddress(base58, { strictBase58: true }), true);
    assert.equal(basecoin.isValidAddress(hex41, { strictBase58: true }), false);
    assert.equal(basecoin.isValidAddress(hex0x, { strictBase58: true }), false);
    assert.equal(basecoin.isValidAddress('', { strictBase58: true }), false);
    assert.equal(basecoin.isValidAddress('TBChwKYNaTo4a4N68Me1qEiiKsRDspXqLLZ', { strictBase58: true }), false);

    // explicit false keeps lenient behavior
    assert.equal(basecoin.isValidAddress(hex0x, { strictBase58: false }), true);
  });

  it('should throw if the params object is missing parameters', async function () {
    const explainParams = {
      feeInfo: { fee: 1 },
      txID: mockTx.txID,
      txHex: null,
    };
    await assert.rejects(basecoin.explainTransaction(explainParams), {
      message: 'missing explain tx parameters',
    });
  });

  it('explain an half-signed/fully signed transaction', async function () {
    const txHex = JSON.stringify(mockTx);
    const explainParams = {
      halfSigned: { txHex },
      feeInfo: { fee: 1 },
      txID: mockTx.txID,
    };
    const explanation = await basecoin.explainTransaction(explainParams);
    const toAddress = Utils.getBase58AddressFromHex(mockTx.raw_data.contract[0].parameter.value.to_address);
    assert.equal(explanation.id, mockTx.txID);
    assert.equal(explanation.outputs.length, 1);
    assert.equal(explanation.outputs[0].amount, '10');
    assert.equal(explanation.outputs[0].address, toAddress);
    assert.equal(explanation.outputAmount, '10');
    assert.equal(explanation.changeAmount, '0');
    assert.equal(explanation.changeOutputs.length, 0);
    assert.equal(explanation.fee.fee, 1);
    assert.equal(explanation.expiration, mockTx.raw_data.expiration);
    assert.equal(explanation.timestamp, mockTx.raw_data.timestamp);
  });

  it('should sign a half signed tx', async function () {
    const tx = await basecoin.signTransaction(signTxOptions);
    const unsignedTxJson = JSON.parse(signTxOptions.txPrebuild.txHex);
    const signedTxJson = JSON.parse(tx.halfSigned.txHex);

    assert.equal(signedTxJson.txID, unsignedTxJson.txID);
    assert.equal(signedTxJson.raw_data_hex, unsignedTxJson.raw_data_hex);
    assert.deepStrictEqual(JSON.stringify(signedTxJson.raw_data), JSON.stringify(unsignedTxJson.raw_data));
    assert.equal(signedTxJson.signature.length, 1);
    assert.equal(
      signedTxJson.signature[0],
      '0a9944316924ec7fba4895f1ea1e7cc95f9e2b828ae268a48a8dbeddef40c6f5e127170a95aed9f3f5425b13058d0cb6ef1f5c2213190e482e87043691f22e6800'
    );
  });

  it('should sign with an Xprv a half signed tx', async function () {
    const p = {
      prv: 'xprv9s21ZrQH143K2sg2Cukk5XqLQdrYnMCDah3y1FFVy6Hz9bQfqMSfmUiHPVHKhcUyft3N1emE5FudJVxgFm5N12MAg5o7DTPsDATTkwNgr73',
      txPrebuild: {
        txHex: signTxOptions.txPrebuild.txHex,
      },
    };
    const tx = await basecoin.signTransaction(p);
    const unsignedTxJson = JSON.parse(signTxOptions.txPrebuild.txHex);
    const signedTxJson = JSON.parse(tx.halfSigned.txHex);

    assert.equal(signedTxJson.txID, unsignedTxJson.txID);
    assert.equal(signedTxJson.raw_data_hex, unsignedTxJson.raw_data_hex);
    assert.deepStrictEqual(JSON.stringify(signedTxJson.raw_data), JSON.stringify(unsignedTxJson.raw_data));
    assert.equal(signedTxJson.signature.length, 1);
    assert.equal(
      signedTxJson.signature[0],
      '65e56f53a458c6f82d1ef39b2cf5be685a906ad22bb02699f907fcb72ef26f1e91cfc2b6a43bf5432faa0b63bdc5aebf1dc2f49a675d28d23fd7e038b3358b0600'
    );
  });

  it('should add feeLimit to recipient', async function () {
    const feeLimit = 100;
    const buildParams = {
      recipients: [{ data: 'test' }],
      feeLimit,
    };
    basecoin.getExtraPrebuildParams(buildParams);
    assert.equal((buildParams as any).recipients[0].feeLimit, feeLimit);
  });

  it('should`t add any new field', async function () {
    const buildParams = {
      recipients: [{ data: 'test' }],
    };
    const unmodifiedBuildParams = _.cloneDeep(buildParams);
    await basecoin.getExtraPrebuildParams(buildParams);
    assert.deepStrictEqual(buildParams, unmodifiedBuildParams);
  });

  describe('Keypairs:', () => {
    it('should generate a keypair from random seed', function () {
      const keyPair = basecoin.generateKeyPair();
      assert.ok(Object.prototype.hasOwnProperty.call(keyPair, 'pub'));
      assert.ok(Object.prototype.hasOwnProperty.call(keyPair, 'prv'));
      assert.equal(basecoin.isValidPub(keyPair.pub), true);
    });

    it('should generate a keypair from a seed', function () {
      const seedText =
        '80350b4208d381fbfe2276a326603049fe500731c46d3c9936b5ce036b51377f24bab7dd0c2af7f107416ef858ff79b0670c72406dad064e72bb17fc0a9038bb';
      const seed = Buffer.from(seedText, 'hex');
      const keyPair = basecoin.generateKeyPair(seed);
      assert.equal(
        keyPair.pub,
        'xpub661MyMwAqRbcFAwqvSGbk35kJf7CQqdN1w4CMUBBTqH5e3ivjU6D8ugv9hRSgRbRenC4w3ahXdLVahwjgjXhSuQKMdNdn55Y9TNSagBktws'
      );
      assert.equal(
        keyPair.prv,
        'xprv9s21ZrQH143K2gsNpQjbNu91kdGi1NuWei8bZ5mZuVk6mFPnBvmxb7NSJQdbZW3FGpK3Ycn7jorAXcEzMvviGtbyBz5tBrjfnWyQp3g75FK'
      );
    });
  });

  describe('Build Unsigned Sweep', () => {
    afterEach(() => {
      mock.reset();
    });

    it('should recover trx from base address to recovery address', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.baseAddress) {
          return Promise.resolve(baseAddressBalance(3000000));
        }

        return undefined;
      });

      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);
      const destinationHex = Utils.getHexAddressFromBase58Address(TestRecoverData.recoveryDestination);

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === destinationHex && args[1] === baseAddrHex && args[2] === 900000) {
          return Promise.resolve(creationTransaction(baseAddrHex, destinationHex, 900000));
        }

        return undefined;
      });

      const res = await basecoin.recover({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        recoveryDestination: TestRecoverData.recoveryDestination,
      });
      assert.notEqual(res.length, 0);
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'feeInfo'));
      const rawData = JSON.parse(res.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData, 'contract'));
      const value = rawData.contract[0].parameter.value;
      assert.equal(value.amount, 900000);
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TestRecoverData.baseAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.to_address), TestRecoverData.recoveryDestination);
    });

    it('should recover trx from base address to recovery address with scan passed as valid integer string', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.baseAddress) {
          return Promise.resolve(baseAddressBalance(3000000));
        }

        return undefined;
      });

      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);
      const destinationHex = Utils.getHexAddressFromBase58Address(TestRecoverData.recoveryDestination);

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === destinationHex && args[1] === baseAddrHex && args[2] === 900000) {
          return Promise.resolve(creationTransaction(baseAddrHex, destinationHex, 900000));
        }

        return undefined;
      });

      const res = await basecoin.recover({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        recoveryDestination: TestRecoverData.recoveryDestination,
        scan: '10',
      });
      assert.notEqual(res.length, 0);
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'feeInfo'));
      const rawData = JSON.parse(res.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData, 'contract'));
      const value = rawData.contract[0].parameter.value;
      assert.equal(value.amount, 900000);
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TestRecoverData.baseAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.to_address), TestRecoverData.recoveryDestination);
    });

    it('should fail recover trx from base address to recovery address with scan passed as valid integer string', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.baseAddress) {
          return Promise.resolve(baseAddressBalance(3000000));
        }

        return undefined;
      });

      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);
      const destinationHex = Utils.getHexAddressFromBase58Address(TestRecoverData.recoveryDestination);

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === destinationHex && args[1] === baseAddrHex && args[2] === 900000) {
          return Promise.resolve(creationTransaction(baseAddrHex, destinationHex, 900000));
        }

        return undefined;
      });

      await assert.rejects(
        basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
          scan: 'abc',
        }),
        {
          message: 'Invalid scanning factor',
        }
      );
    });

    it('should recover trx from receive address to base address', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.baseAddress) {
          return Promise.resolve(baseAddressBalance(2000000));
        }

        if (args.length > 0 && args[0] === TestRecoverData.firstReceiveAddress) {
          return Promise.resolve(receiveAddressBalance(102100000, TestRecoverData.firstReceiveAddress));
        }

        return undefined;
      });

      const firstReceiveAddressHex = Utils.getHexAddressFromBase58Address(TestRecoverData.firstReceiveAddress);
      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === baseAddrHex && args[1] === firstReceiveAddressHex && args[2] === 100000000) {
          return Promise.resolve(creationTransaction(firstReceiveAddressHex, baseAddrHex, 100000000));
        }

        return undefined;
      });

      const res = await basecoin.recover({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        recoveryDestination: TestRecoverData.recoveryDestination,
      });
      assert.notEqual(res.length, 0);
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'feeInfo'));
      const rawData = JSON.parse(res.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData, 'contract'));
      const value = rawData.contract[0].parameter.value;
      assert.equal(value.amount, 100000000);
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TestRecoverData.firstReceiveAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.to_address), TestRecoverData.baseAddress);
    });

    it('should recover token from base address to recovery address', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.baseAddress) {
          return Promise.resolve(
            baseAddressBalance(100000000, [
              {
                TSdZwNqpHofzP6BsBKGQUWdBeJphLmF6id: '1000000000',
              },
              {
                TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs: '1100000000',
              },
            ])
          );
        }

        return undefined;
      });

      mock.method(Trx.prototype as any, 'getTriggerSmartContractTransaction', (...args) => {
        return Promise.resolve(SampleRawTokenSendTxn);
      });

      const res = await basecoin.recover({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        tokenContractAddress: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
        recoveryDestination: TestRecoverData.recoveryDestination,
      });
      assert.notEqual(res.length, 0);
      assert.equal(res.recoveryAmount, 1100000000);
      assert.equal(res.feeInfo.fee, '100000000');
      const expirationDuration = res.tx.raw_data.expiration - res.tx.raw_data.timestamp;
      assert.ok(expirationDuration >= 86400000);
      assert.equal(res.addressInfo, undefined);
      const rawData = JSON.parse(res.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData, 'contract'));
      const value = rawData.contract[0].parameter.value;
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TestRecoverData.baseAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.contract_address), 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs');
    });

    it('should throw if trx balance at base address is not sufficient to cover token send', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.baseAddress) {
          return Promise.resolve(
            baseAddressBalance(1000000, [
              {
                TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs: '1100000000',
              },
            ])
          );
        }

        return undefined;
      });

      mock.method(Trx.prototype as any, 'getTriggerSmartContractTransaction', (...args) => {
        return Promise.resolve(SampleRawTokenSendTxn);
      });

      await assert.rejects(
        basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          tokenContractAddress: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
          recoveryDestination: TestRecoverData.recoveryDestination,
        }),
        {
          message:
            "Amount of funds to recover 1000000 is less than 100000000 and wouldn't be able to fund a trc20 send",
        }
      );
    });
  });

  describe('Build Unsigned Consolidation Recoveries', () => {
    afterEach(() => {
      mock.reset();
    });

    it('should throw if startingScanIndex is not ge to 1', async () => {
      await assert.rejects(
        basecoin.recoverConsolidations({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          startingScanIndex: -1,
        }),
        {
          message:
            'Invalid starting or ending index to scan for addresses. startingScanIndex: -1, endingScanIndex: 19.',
        }
      );
    });

    it('should throw if scan factor is too high', async () => {
      await assert.rejects(
        basecoin.recoverConsolidations({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          startingScanIndex: 1,
          endingScanIndex: 300,
        }),
        {
          message:
            'Invalid starting or ending index to scan for addresses. startingScanIndex: 1, endingScanIndex: 300.',
        }
      );
    });

    it('should build consolidate recoveries', async () => {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.firstReceiveAddress) {
          return Promise.resolve(receiveAddressBalance(102100000, TestRecoverData.firstReceiveAddress));
        }

        if (args.length > 0 && args[0] === TestRecoverData.secondReceiveAddress) {
          return Promise.resolve(receiveAddressBalance(50000000, TestRecoverData.secondReceiveAddress));
        }

        return undefined;
      });

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === baseAddrHex && args[1] === firstReceiveAddrHex && args[2] === 100000000) {
          return Promise.resolve(creationTransaction(firstReceiveAddrHex, baseAddrHex, 100000000));
        }

        if (args.length > 0 && args[0] === baseAddrHex && args[1] === secondReceiveAddrHex && args[2] === 47900000) {
          return Promise.resolve(creationTransaction(secondReceiveAddrHex, baseAddrHex, 47900000));
        }

        return undefined;
      });

      const firstReceiveAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.firstReceiveAddress);
      const secondReceiveAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.secondReceiveAddress);
      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);

      const res = await basecoin.recoverConsolidations({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        startingScanIndex: 1,
        endingScanIndex: 3,
      });

      assert.notEqual(res.length, 0);
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'transactions'));
      assert.equal(res.transactions.length, 2);
      const txn1 = res.transactions[0];
      const rawData1 = JSON.parse(txn1.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData1, 'contract'));
      const value1 = rawData1.contract[0].parameter.value;
      assert.equal(value1.amount, 100000000);
      assert.equal(Utils.getBase58AddressFromHex(value1.owner_address), TestRecoverData.firstReceiveAddress);
      assert.equal(Utils.getBase58AddressFromHex(value1.to_address), TestRecoverData.baseAddress);
      const txn2 = res.transactions[1];
      const rawData2 = JSON.parse(txn2.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData2, 'contract'));
      const value2 = rawData2.contract[0].parameter.value;
      assert.equal(value2.amount, 47900000);
      assert.equal(Utils.getBase58AddressFromHex(value2.owner_address), TestRecoverData.secondReceiveAddress);
      assert.equal(Utils.getBase58AddressFromHex(value2.to_address), TestRecoverData.baseAddress);
    });

    it('should build consolidate token recoveries', async () => {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.firstReceiveAddress) {
          return Promise.resolve(
            receiveAddressBalance(202100000, TestRecoverData.firstReceiveAddress, [
              {
                TSdZwNqpHofzP6BsBKGQUWdBeJphLmF6id: '1100000000',
              },
            ])
          );
        }

        if (args.length > 0 && args[0] === TestRecoverData.secondReceiveAddress) {
          return Promise.resolve(receiveAddressBalance(500, TestRecoverData.secondReceiveAddress));
        }

        return undefined;
      });

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === baseAddrHex && args[1] === firstReceiveAddrHex && args[2] === 1100000000) {
          return Promise.resolve(creationTransaction(firstReceiveAddrHex, baseAddrHex, 1100000000));
        }

        return undefined;
      });

      const firstReceiveAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.firstReceiveAddress);
      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);

      const res = await basecoin.recoverConsolidations({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        tokenContractAddress: 'TSdZwNqpHofzP6BsBKGQUWdBeJphLmF6id',
        startingScanIndex: 1,
        endingScanIndex: 3,
      });

      assert.notEqual(res.length, 0);
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'transactions'));
      assert.equal(res.transactions.length, 1);
      const txn = res.transactions[0];
      const rawData = JSON.parse(txn.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData, 'contract'));
      const value = rawData.contract[0].parameter.value;
      assert.equal(
        value.data,
        'a9059cbb000000000000000000000000c25420255c2c5a2dd54ef69f92ef261e6bd4216a000000000000000000000000000000000000000000000000000000004190ab00'
      );
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TestRecoverData.firstReceiveAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.contract_address), 'TSdZwNqpHofzP6BsBKGQUWdBeJphLmF6id');
    });

    it('should skip building consolidate transaction if balance is lower than reserved fee', async () => {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', (...args) => {
        if (args.length > 0 && args[0] === TestRecoverData.firstReceiveAddress) {
          return Promise.resolve(receiveAddressBalance(102100000, TestRecoverData.firstReceiveAddress));
        }

        if (args.length > 0 && args[0] === TestRecoverData.secondReceiveAddress) {
          return Promise.resolve(receiveAddressBalance(2000000, TestRecoverData.secondReceiveAddress));
        }

        return undefined;
      });

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args.length > 0 && args[0] === baseAddrHex && args[1] === firstReceiveAddrHex && args[2] === 100000000) {
          return Promise.resolve(creationTransaction(firstReceiveAddrHex, baseAddrHex, 100000000));
        }

        return undefined;
      });

      const firstReceiveAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.firstReceiveAddress);
      const baseAddrHex = Utils.getHexAddressFromBase58Address(TestRecoverData.baseAddress);

      const res = await basecoin.recoverConsolidations({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        startingScanIndex: 1,
        endingScanIndex: 3,
      });

      assert.notEqual(res.length, 0);
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'transactions'));
      assert.equal(res.transactions.length, 1);
      const txn1 = res.transactions[0];
      const rawData1 = JSON.parse(txn1.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData1, 'contract'));
      const value1 = rawData1.contract[0].parameter.value;
      assert.equal(value1.amount, 100000000);
      assert.equal(Utils.getBase58AddressFromHex(value1.owner_address), TestRecoverData.firstReceiveAddress);
      assert.equal(Utils.getBase58AddressFromHex(value1.to_address), TestRecoverData.baseAddress);
    });
  });

  describe('TSS Recovery', () => {
    afterEach(() => {
      mock.reset();
    });

    const walletAddrHex = Utils.getHexAddressFromBase58Address(TssTestRecoverData.walletAddress);
    const destinationHex = Utils.getHexAddressFromBase58Address(TssTestRecoverData.recoveryDestination);

    it('should recover TRX from TSS wallet (unsigned sweep)', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(baseAddressBalance(3000000));
      });

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args[0] === destinationHex && args[1] === walletAddrHex && args[2] === 900000) {
          return Promise.resolve(creationTransaction(walletAddrHex, destinationHex, 900000));
        }
        return undefined;
      });

      const res = await basecoin.recover({
        userKey: TssTestRecoverData.userKey,
        backupKey: TssTestRecoverData.backupKey,
        bitgoKey: TssTestRecoverData.bitgoKey,
        recoveryDestination: TssTestRecoverData.recoveryDestination,
        isTss: true,
      });

      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'feeInfo'));
      assert.equal(res.recoveryAmount, 900000);
      const rawData = JSON.parse(res.txHex).raw_data;
      assert.ok(Object.prototype.hasOwnProperty.call(rawData, 'contract'));
      const value = rawData.contract[0].parameter.value;
      assert.equal(value.amount, 900000);
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TssTestRecoverData.walletAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.to_address), TssTestRecoverData.recoveryDestination);
      // unsigned sweep: no signatures
      const sig = JSON.parse(res.txHex).signature;
      assert.ok(!sig || sig.length === 0);
    });

    it('should recover TRX from TSS wallet (signed recovery)', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(baseAddressBalance(3000000));
      });

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        if (args[0] === destinationHex && args[1] === walletAddrHex && args[2] === 900000) {
          return Promise.resolve(creationTransaction(walletAddrHex, destinationHex, 900000));
        }
        return undefined;
      });

      mock.method(bitgo as any, 'decrypt', () => {
        return Promise.resolve(TssTestRecoverData.userPrvKey);
      });

      const res = await basecoin.recover({
        userKey: TssTestRecoverData.encryptedUserKey,
        backupKey: TssTestRecoverData.encryptedUserKey,
        bitgoKey: TssTestRecoverData.bitgoKey,
        recoveryDestination: TssTestRecoverData.recoveryDestination,
        walletPassphrase: TssTestRecoverData.walletPassphrase,
        isTss: true,
      });

      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.ok(Object.prototype.hasOwnProperty.call(res, 'feeInfo'));
      assert.equal(res.recoveryAmount, 900000);
      const rawData = JSON.parse(res.txHex).raw_data;
      const value = rawData.contract[0].parameter.value;
      assert.equal(value.amount, 900000);
      assert.equal(Utils.getBase58AddressFromHex(value.owner_address), TssTestRecoverData.walletAddress);
      assert.equal(Utils.getBase58AddressFromHex(value.to_address), TssTestRecoverData.recoveryDestination);
      // signed recovery: should have exactly 1 signature
      const sig = JSON.parse(res.txHex).signature;
      assert.equal(sig.length, 1);
    });

    it('should recover TRC-20 token from TSS wallet (unsigned sweep)', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(
          baseAddressBalance(100000000, [
            {
              TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs: '1100000000',
            },
          ])
        );
      });

      mock.method(Trx.prototype as any, 'getTriggerSmartContractTransaction', () => {
        return Promise.resolve(SampleRawTokenSendTxn);
      });

      const res = await basecoin.recover({
        userKey: TssTestRecoverData.userKey,
        backupKey: TssTestRecoverData.backupKey,
        bitgoKey: TssTestRecoverData.bitgoKey,
        tokenContractAddress: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
        recoveryDestination: TssTestRecoverData.recoveryDestination,
        isTss: true,
      });

      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.equal(res.recoveryAmount, 1100000000);
      assert.equal(res.feeInfo.fee, '100000000');
      const expirationDuration = res.tx.raw_data.expiration - res.tx.raw_data.timestamp;
      assert.ok(expirationDuration >= 86400000);
      // unsigned sweep: no signatures
      const sig = JSON.parse(res.txHex).signature;
      assert.ok(!sig || sig.length === 0);
    });

    it('should recover TRC-20 token from TSS wallet (signed recovery)', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(
          baseAddressBalance(100000000, [
            {
              TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs: '1100000000',
            },
          ])
        );
      });

      mock.method(Trx.prototype as any, 'getTriggerSmartContractTransaction', () => {
        return Promise.resolve(SampleRawTokenSendTxn);
      });

      mock.method(bitgo as any, 'decrypt', () => {
        return Promise.resolve(TssTestRecoverData.userPrvKey);
      });

      const res = await basecoin.recover({
        userKey: TssTestRecoverData.encryptedUserKey,
        backupKey: TssTestRecoverData.encryptedUserKey,
        bitgoKey: TssTestRecoverData.bitgoKey,
        tokenContractAddress: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
        recoveryDestination: TssTestRecoverData.recoveryDestination,
        walletPassphrase: TssTestRecoverData.walletPassphrase,
        isTss: true,
      });

      assert.ok(Object.prototype.hasOwnProperty.call(res, 'txHex'));
      assert.equal(res.recoveryAmount, 1100000000);
      assert.equal(res.feeInfo.fee, '100000000');
      // signed recovery: should have exactly 1 signature
      const sig = JSON.parse(res.txHex).signature;
      assert.equal(sig.length, 1);
    });

    it('should throw if TSS wallet has insufficient balance', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(baseAddressBalance(1000000)); // less than SAFE_TRON_TRANSACTION_FEE (2.1e6)
      });

      await assert.rejects(
        basecoin.recover({
          userKey: TssTestRecoverData.userKey,
          backupKey: TssTestRecoverData.backupKey,
          bitgoKey: TssTestRecoverData.bitgoKey,
          recoveryDestination: TssTestRecoverData.recoveryDestination,
          isTss: true,
        }),
        {
          message: "Amount of funds to recover 1000000 is less than 2100000 and wouldn't be able to fund a send",
        }
      );
    });

    it('should throw if TRC-20 token not found for TSS wallet', async function () {
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(baseAddressBalance(100000000, []));
      });

      await assert.rejects(
        basecoin.recover({
          userKey: TssTestRecoverData.userKey,
          backupKey: TssTestRecoverData.backupKey,
          bitgoKey: TssTestRecoverData.bitgoKey,
          tokenContractAddress: 'TG3XXyExBkPp9nzdajDZsozEu4BkaSJozs',
          recoveryDestination: TssTestRecoverData.recoveryDestination,
          isTss: true,
        }),
        ErrorNoInputToRecover
      );
    });
  });

  describe('Recover Provider Failure', () => {
    afterEach(() => {
      mock.reset();
      nock.cleanAll();
    });

    it('should throw RecoveryProviderError with HTTP status and body when the Tron node returns non-2xx', async () => {
      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(500, { error: 'node unavailable' });

      await assert.rejects(
        basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
        }),
        (err: any) => {
          assert.ok(err instanceof RecoveryProviderError);
          assert.ok(err.message.includes('HTTP 500'), `Expected HTTP 500 in message, got: ${err.message}`);
          assert.ok(err.message.includes('node unavailable'), `Expected body in message, got: ${err.message}`);
          return true;
        }
      );
    });

    it('should send TRON-PRO-API-KEY header on recovery GET when apiKey is provided', async () => {
      const apiKey = 'test-api-key-12345';
      let capturedHeaders: Record<string, string> = {};

      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(function () {
          capturedHeaders = this.req.headers as any;
          return [200, JSON.stringify({ data: [{ balance: 3000000 }] })];
        });

      // Will fail later due to missing permission data, but we only care about the header
      try {
        await basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
          apiKey,
        });
      } catch {
        // expected — we only care that the header was sent
      }

      assert.equal(capturedHeaders['tron-pro-api-key'], apiKey);
    });

    it('should send TRON-PRO-API-KEY header on recovery POST when apiKey is provided', async () => {
      const apiKey = 'test-post-api-key';
      let capturedHeaders: Record<string, string> = {};

      // First mock the GET for account balances
      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(baseAddressBalance(3000000));
      });

      nock('https://api.shasta.trongrid.io')
        .post('/wallet/createtransaction')
        .reply(function () {
          capturedHeaders = this.req.headers as any;
          return [200, JSON.stringify(creationTransaction('41addr1', '41addr2', 900000))];
        });

      try {
        await basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
          apiKey,
        });
      } catch {
        // expected — we only care that the header was sent
      }

      assert.equal(capturedHeaders['tron-pro-api-key'], apiKey);
    });

    it('should retry on 429 honoring TronGrid suspended body', async () => {
      const timer = mock.method(global, 'setTimeout');

      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(429, 'Your IP has been suspended for 2 s')
        .get(/\/v1\/accounts\/.*/)
        .reply(200, JSON.stringify({ data: [{ balance: 3000000 }] }));

      try {
        await basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
        });
      } catch {
        // may fail later due to missing permission data — that's fine
      }

      assert.ok(nock.isDone(), 'Expected both nock interceptors to be used (retry after 429)');
      // 2s delay proves the "suspended for N s" body was parsed (exponential backoff would be 1s)
      assert.ok(
        timer.mock.calls.some((call) => call.arguments[1] === 2000),
        'Expected a 2000ms delay from suspended body parsing'
      );
    });

    it('should retry on 429 with exponential backoff when no Retry-After or suspension info', async () => {
      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(429, 'rate limited')
        .get(/\/v1\/accounts\/.*/)
        .reply(200, JSON.stringify({ data: [{ balance: 3000000 }] }));

      try {
        await basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
        });
      } catch {
        // may fail later — we only care about retry behavior
      }

      assert.ok(nock.isDone(), 'Expected retry after 429 with exponential backoff');
    });

    it('should honor Retry-After header on POST 429', async () => {
      const timer = mock.method(global, 'setTimeout');

      mock.method(Trx.prototype as any, 'getAccountBalancesFromNode', () => {
        return Promise.resolve(baseAddressBalance(3000000));
      });

      nock('https://api.shasta.trongrid.io')
        .post('/wallet/createtransaction')
        .reply(429, 'rate limited', { 'Retry-After': '3' })
        .post('/wallet/createtransaction')
        .reply(200, JSON.stringify(creationTransaction('41addr1', '41addr2', 900000)));

      try {
        await basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
        });
      } catch {
        // may fail later — we only care about retry behavior
      }

      assert.ok(nock.isDone(), 'Expected retry after 429 honoring Retry-After header');
      // 3s delay proves the Retry-After header was honored (exponential backoff would be 1s)
      assert.ok(
        timer.mock.calls.some((call) => call.arguments[1] === 3000),
        'Expected a 3000ms delay from Retry-After header'
      );
    });

    it('should surface HTTP 429 and body when retries are exhausted; API key must not leak', async () => {
      const apiKey = 'secret-api-key-do-not-leak';

      // 5 total attempts (1 initial + 4 retries) — all return 429
      const scope = nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .times(5)
        .reply(429, 'rate limit exceeded');

      await assert.rejects(
        basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
          apiKey,
        }),
        (err: any) => {
          assert.ok(err instanceof RecoveryProviderError);
          assert.ok(err.message.includes('429'), `Expected 429 in message, got: ${err.message}`);
          assert.ok(err.message.includes('rate limit exceeded'), `Expected body in message, got: ${err.message}`);
          // API key must not leak in error message or cause
          const serialized = JSON.stringify(err);
          assert.ok(!serialized.includes(apiKey), 'API key leaked in error serialization');
          return true;
        }
      );

      scope.done();
    });

    it('should surface error.code for network errors with empty message', async () => {
      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .replyWithError({ code: 'ETIMEDOUT', message: '' });

      await assert.rejects(
        basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
        }),
        (err: any) => {
          assert.ok(err instanceof RecoveryProviderError);
          assert.ok(err.message.includes('ETIMEDOUT'), `Expected ETIMEDOUT in message, got: ${err.message}`);
          return true;
        }
      );
    });

    it('should fail fast when server-requested delay exceeds MAX_BACKOFF_MS', async () => {
      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(429, 'Your IP has been suspended for 60 s');

      await assert.rejects(
        basecoin.recover({
          userKey: TestRecoverData.userKey,
          backupKey: TestRecoverData.backupKey,
          bitgoKey: TestRecoverData.bitgoKey,
          recoveryDestination: TestRecoverData.recoveryDestination,
        }),
        (err: any) => {
          assert.ok(err instanceof RecoveryProviderError);
          assert.ok(
            err.message.includes('retry after 60s'),
            `Expected retry-after hint in message, got: ${err.message}`
          );
          assert.ok(
            err.message.includes('provide a TronGrid API key'),
            `Expected API key hint in message, got: ${err.message}`
          );
          return true;
        }
      );
    });

    it('should send TRON-PRO-API-KEY and retry 429 during recoverConsolidations', async () => {
      const apiKey = 'consolidation-api-key';
      let getRequestCount = 0;
      const capturedApiKeys: string[] = [];

      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(function () {
          getRequestCount++;
          capturedApiKeys.push((this.req.headers as any)['tron-pro-api-key']);
          // First request returns 429, retry succeeds with empty account (no balance)
          if (getRequestCount === 1) {
            return [429, 'rate limited'];
          }
          return [200, JSON.stringify({ data: [{}] })];
        })
        .persist();

      const res = await basecoin.recoverConsolidations({
        userKey: TestRecoverData.userKey,
        backupKey: TestRecoverData.backupKey,
        bitgoKey: TestRecoverData.bitgoKey,
        startingScanIndex: 1,
        endingScanIndex: 2,
        apiKey,
      });

      nock.cleanAll();
      // Should have retried and completed without error
      assert.ok(res);
      assert.ok(getRequestCount >= 2, `Expected at least 2 requests (429 + retry), got ${getRequestCount}`);
      // Every request should have the API key header
      assert.ok(
        capturedApiKeys.every((k) => k === apiKey),
        'Expected TRON-PRO-API-KEY on every consolidation request'
      );
    });

    it('should send TRON-PRO-API-KEY during TSS recovery', async () => {
      const apiKey = 'tss-api-key';
      let capturedApiKey: string | undefined;

      nock('https://api.shasta.trongrid.io')
        .get(/\/v1\/accounts\/.*/)
        .reply(function () {
          capturedApiKey = (this.req.headers as any)['tron-pro-api-key'];
          return [200, JSON.stringify({ data: [{ balance: 3000000 }] })];
        });

      mock.method(Trx.prototype as any, 'getBuildTransaction', (...args) => {
        return Promise.resolve(
          creationTransaction(
            Utils.getHexAddressFromBase58Address(TssTestRecoverData.walletAddress),
            Utils.getHexAddressFromBase58Address(TssTestRecoverData.recoveryDestination),
            900000
          )
        );
      });

      try {
        await basecoin.recover({
          userKey: TssTestRecoverData.userKey,
          backupKey: TssTestRecoverData.backupKey,
          bitgoKey: TssTestRecoverData.bitgoKey,
          recoveryDestination: TssTestRecoverData.recoveryDestination,
          isTss: true,
          apiKey,
        });
      } catch {
        // may fail later — we only care that the header was sent
      }

      assert.equal(capturedApiKey, apiKey, 'Expected TRON-PRO-API-KEY on TSS recovery request');
    });
  });

  describe('isWalletAddress', () => {
    it('should verify root address (index 0)', async function () {
      const result = await basecoin.isWalletAddress({
        address: testWalletData.rootAddress,
        keychains: testWalletData.keychains,
        index: 0,
      });
      assert.equal(result, true);
    });

    it('should verify receive address (index > 0)', async function () {
      const result = await basecoin.isWalletAddress({
        address: testWalletData.receiveAddress,
        keychains: testWalletData.keychains,
        index: testWalletData.receiveAddressIndex,
        chain: 0,
      });
      assert.equal(result, true);
    });

    it('should verify address with index in coinSpecific', async function () {
      const result = await basecoin.isWalletAddress({
        address: testWalletData.rootAddress,
        keychains: testWalletData.keychains,
        coinSpecific: { index: 0 },
      });
      assert.equal(result, true);
    });

    it('should verify address with string index', async function () {
      const result = await basecoin.isWalletAddress({
        address: testWalletData.rootAddress,
        keychains: testWalletData.keychains,
        index: '0',
      });
      assert.equal(result, true);
    });

    it('should return false for wrong address at index 0', async function () {
      const result = await basecoin.isWalletAddress({
        address: testWalletData.receiveAddress, // wrong address for index 0
        keychains: testWalletData.keychains,
        index: 0,
      });
      assert.equal(result, false);
    });

    it('should return false for wrong address at receive index', async function () {
      const result = await basecoin.isWalletAddress({
        address: testWalletData.rootAddress, // wrong address for index 1
        keychains: testWalletData.keychains,
        index: testWalletData.receiveAddressIndex,
        chain: 0,
      });
      assert.equal(result, false);
    });

    it('should throw for invalid address', async function () {
      await assert.rejects(
        basecoin.isWalletAddress({
          address: 'invalid-address',
          keychains: testWalletData.keychains,
          index: 0,
        }),
        {
          message: 'Invalid address: invalid-address',
        }
      );
    });

    it('should throw for missing index', async function () {
      await assert.rejects(
        basecoin.isWalletAddress({
          address: testWalletData.rootAddress,
          keychains: testWalletData.keychains,
        }),
        {
          message: 'Invalid or missing index for address verification',
        }
      );
    });

    it('should throw for missing bitgo key on root address verification', async function () {
      await assert.rejects(
        basecoin.isWalletAddress({
          address: testWalletData.rootAddress,
          keychains: testWalletData.keychains.slice(0, 2), // only user and backup keys
          index: 0,
        }),
        {
          message: 'BitGo public key required for root address verification',
        }
      );
    });

    it('should throw for missing user key on receive address verification', async function () {
      await assert.rejects(
        basecoin.isWalletAddress({
          address: testWalletData.receiveAddress,
          keychains: [], // no keys
          index: testWalletData.receiveAddressIndex,
        }),
        {
          message: 'User public key required for receive address verification',
        }
      );
    });
  });
});
