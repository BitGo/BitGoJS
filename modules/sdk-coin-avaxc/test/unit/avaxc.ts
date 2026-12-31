import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { BitGoAPI } from '@bitgo/sdk-api';
import { AvaxC, AvaxCToken, TavaxC, TransactionBuilder } from '../../src';
import { getBuilder } from './getBuilder';
import * as secp256k1 from 'secp256k1';
import { bip32 } from '@bitgo/secp256k1';
import * as nock from 'nock';
import { InvalidAddressError, common, RecoveryProviderError, TransactionType, Util, Wallet } from '@bitgo/sdk-core';
import { Eth, optionalDeps, TssVerifyEthAddressOptions, VerifyEthAddressOptions } from '@bitgo/sdk-coin-eth';
import { RecoverySweepTxInfo } from '@bitgo/abstract-eth';
import { AvaxSignTransactionOptions } from '../../src/iface';
import * as assert from 'node:assert';
import * as should from 'should';
import { EXPORT_C, IMPORT_C, endpointResponses, recoveryUsers } from '../resources/avaxc';
import { TavaxP } from '@bitgo/sdk-coin-avaxp';
import { decodeTransaction, parseTransaction, walletSimpleABI } from './helpers';
import * as sinon from 'sinon';
import request from 'superagent';
import { BN } from 'ethereumjs-util';
import { EthereumNetwork } from '@bitgo/statics';

nock.enableNetConnect();

describe('Avalanche C-Chain', function () {
  let bitgo: TestBitGoAPI;
  let tavaxCoin;
  let avaxCoin;
  let hopTxBitgoSignature;
  let hopExportTxBitgoSignature;

  const address1 = '0x174cfd823af8ce27ed0afee3fcf3c3ba259116be';
  const address2 = '0x7e85bdc27c050e3905ebf4b8e634d9ad6edd0de6';
  const hopContractAddress = '0x47ce7cc86efefef19f8fb516b11735d183da8635';
  const hopDestinationAddress = '0x9c7e8ce6825bD48278B3Ab59228EE26f8BE7925b';
  const hopTx =
    '0xf86b808504a817c8ff8252ff949c7e8ce6825bd48278b3ab59228ee26f8be7925b87038d7ea4c68000801ca011bc22c664570133dfca4f08a0b8d02339cf467046d6a4152f04f368d0eaf99ea01d6dc5cf0c897c8d4c3e1df53d0d042784c424536a4cc5b802552b7d64fee8b5';
  const hopTxid = '0x4af65143bc77da2b50f35b3d13cacb4db18f026bf84bc0743550bc57b9b53351';
  const userReqSig =
    '0x404db307f6147f0d8cd338c34c13906ef46a6faa7e0e119d5194ef05aec16e6f3d710f9b7901460f97e924066b62efd74443bd34402c6d40b49c203a559ff2c8';
  const hopExportTx =
    '0x000000000001000000057fc93d85c6d62c5b2ac0b519c87010ea5294012d1e407030d6acd0021cac10d50000000000000000000000000000000000000000000000000000000000000000000000011fe3de7886be9e53072d6762e9fa1fc27dddfb0500000000061465b23d9bdac0ed1d761330cf680efdeb1a42159eb387d6d2950c96f7d28f61bbe2aa0000000000000000000000013d9bdac0ed1d761330cf680efdeb1a42159eb387d6d2950c96f7d28f61bbe2aa000000070000000006052340000000000000000000000002000000038b2ce3381003fdf86900280a4ec86b384b5d5c99b7fc1f65220b9a0b2f431578b8bb6ee130bf563af1fab1503135fbd423e442d5e9b73abd5622fe02000000010000000900000001af20066197fa3b72bea3d7cc503c60918c098378b958fbb5da8c6f438d0f4e380e506bb2c38dc88dd97c81e982706c48623937c2fe22b31248ed9fd34951480b0173b4e9ca';
  const hopExportTxId = '0xc4b5ca6e7d8c9c24bb9934afcb5c87e6db472dbe31111b778445f8f9c5352966';

  before(function () {
    const bitgoKeyXprv =
      'xprv9s21ZrQH143K3tpWBHWe31sLoXNRQ9AvRYJgitkKxQ4ATFQMwvr7hHNqYRUnS7PsjzB7aK1VxqHLuNQjj1sckJ2Jwo2qxmsvejwECSpFMfC';
    const bitgoKey = bip32.fromBase58(bitgoKeyXprv);
    if (!bitgoKey.privateKey) {
      throw new Error('no privateKey');
    }
    const bitgoXpub = bitgoKey.neutered().toBase58();

    hopTxBitgoSignature =
      '0xaa' +
      Buffer.from(secp256k1.ecdsaSign(Buffer.from(hopTxid.slice(2), 'hex'), bitgoKey.privateKey).signature).toString(
        'hex'
      );

    hopExportTxBitgoSignature =
      '0xaa' +
      Buffer.from(
        secp256k1.ecdsaSign(Buffer.from(hopExportTxId.slice(2), 'hex'), bitgoKey.privateKey).signature
      ).toString('hex');

    const env = 'test';
    bitgo = TestBitGo.decorate(BitGoAPI, { env });
    bitgo.safeRegister('avaxc', AvaxC.createInstance);
    bitgo.safeRegister('tavaxc', TavaxC.createInstance);
    bitgo.safeRegister('teth', Eth.createInstance);
    bitgo.safeRegister('tavaxp', TavaxP.createInstance);
    common.Environments[bitgo.getEnv()].hsmXpub = bitgoXpub;
    bitgo.initializeTestVars();
  });

  beforeEach(() => {
    tavaxCoin = bitgo.coin('tavaxc') as TavaxC;
    avaxCoin = bitgo.coin('avaxc') as AvaxC;
  });

  after(function () {
    nock.cleanAll();
  });

  describe('Instantiate & Statics', () => {
    it('should instantiate the coin', function () {
      let localBasecoin = bitgo.coin('tavaxc');
      localBasecoin.should.be.an.instanceof(TavaxC);

      localBasecoin = bitgo.coin('avaxc');
      localBasecoin.should.be.an.instanceof(AvaxC);
    });

    it('should get hop digest', () => {
      const digest = AvaxC.getHopDigest(['1', '2', '3']);
      digest.toString('hex').should.equal('231cda5f050c841322b9df536afb633ca062400a8f393bf654a48bdd1dfd825b');
    });
  });

  describe('KeyPair', () => {
    it('should generate tavax keyPair without aguments', () => {
      const kp = tavaxCoin.generateKeyPair();
      kp.should.have.property('prv');
      kp.should.have.property('pub');
    });

    it('should generate avax keyPair without aguments', () => {
      const kp = avaxCoin.generateKeyPair();
      kp.should.have.property('prv');
      kp.should.have.property('pub');
    });

    it('should generate avax keyPair from seed', () => {
      const seed = '4b3b89f6ca897cb729d2146913877f71';
      const tAvaxKeyPair = tavaxCoin.generateKeyPair(Buffer.from(seed, 'hex'));
      const avaxKeyPair = avaxCoin.generateKeyPair(Buffer.from(seed, 'hex'));
      tAvaxKeyPair.should.have.property('prv');
      tAvaxKeyPair.should.have.property('pub');
      tAvaxKeyPair.prv.should.equals(
        'xprv9s21ZrQH143K2MJE1yvV8UhjfLQcaDPPipMYvfYjrPbHLptLsnt1FbbCrCT9E5LCmRrS593YZ1CKgf3rf3C2hYTynZN5au3VvBvLcWh8sV2'
      );
      tAvaxKeyPair.pub!.should.equals(
        'xpub661MyMwAqRbcEqNh81TVVceUDNF6yg7F63H9j3xMQj8GDdDVRLCFoPughSdgGs4X1n89iPXFKPMy3f45Y7E63kXGAZKuZ1fhLqsKtkoB3yZ'
      );
      tAvaxKeyPair.should.deepEqual(avaxKeyPair);
    });
  });

  describe('keys validations success cases', () => {
    it('validate valid eth uncompressed public key', () => {
      const uncompressedPublicKey =
        '043BE650E2C11F36D201C9173BE37BC028AF495CF78CA05F78FEE192F5D339A9E227874E8075353564D83047566EEA6CF5A7313816AF004DDA8CA529DE8C94BC6A';
      tavaxCoin.isValidPub(uncompressedPublicKey).should.be.true();
      avaxCoin.isValidPub(uncompressedPublicKey).should.be.true();
    });

    it('validate valid eth compressed public key', () => {
      const compressedPublicKey = '023BE650E2C11F36D201C9173BE37BC028AF495CF78CA05F78FEE192F5D339A9E2';
      tavaxCoin.isValidPub(compressedPublicKey).should.be.true();
      avaxCoin.isValidPub(compressedPublicKey).should.be.true();
    });

    it('validate valid extended public key', () => {
      const extendedPublicKey =
        'xpub661MyMwAqRbcEqNh81TVVceUDNF6yg7F63H9j3xMQj8GDdDVRLCFoPughSdgGs4X1n89iPXFKPMy3f45Y7E63kXGAZKuZ1fhLqsKtkoB3yZ';
      tavaxCoin.isValidPub(extendedPublicKey).should.be.true();
      avaxCoin.isValidPub(extendedPublicKey).should.be.true();
    });

    it('validate valid eth address', () => {
      const address = '0x1374a2046661f914d1687d85dbbceb9ac7910a29';
      tavaxCoin.isValidAddress(address).should.be.true();
      avaxCoin.isValidAddress(address).should.be.true();
    });

    it('should validate an array of p-chain addresses', function () {
      const address = [
        'P-fuji15x3z4rvk8e7vwa6g9lkyg89v5dwknp44858uex',
        'P-avax143q8lsy3y4ke9d6zeltre8u2ateed6uk9ka0nu',
        'NodeID-143q8lsy3y4ke9d6zeltre8u2ateed6uk9ka0nu',
      ];

      tavaxCoin.isValidAddress(address).should.be.true();
      avaxCoin.isValidAddress(address).should.be.true();
    });

    it('should validate a p-chain multsig address string', function () {
      const address =
        'P-fuji1yzpfsdalhfwkq2ceewgs9wv7k0uft40ydpuj59~P-fuji103cmntssp6qnucejahddy42wcy4qty0uj42822~P-fuji1hdk7ntw0huhqmlhlheme9t7scsy9lhfhw3ywy4';
      tavaxCoin.isValidAddress(address).should.be.true();
      avaxCoin.isValidAddress(address).should.be.true();
    });
  });

  describe('keys validations failure cases', () => {
    it('validate empty eth public key', () => {
      tavaxCoin.isValidPub('').should.be.false();
      avaxCoin.isValidPub('').should.be.false();

      tavaxCoin.isValidPub(undefined).should.be.false();
      avaxCoin.isValidPub(undefined).should.be.false();
    });

    it('validate empty eth address', () => {
      tavaxCoin.isValidAddress(undefined).should.be.false();
      avaxCoin.isValidAddress(undefined).should.be.false();
    });

    it('validate eth uncompressed public key too short', () => {
      const uncompressedPublicKey =
        '043BE650E2C11F36D201C9173BE37BC028AF495CF78CA05F78FEE192F5D339A9E227874E8075353564D83047566EEA6CF5A7313816AF004DDA8CA529DE8C94BC6A';

      tavaxCoin.isValidPub(uncompressedPublicKey.slice(1)).should.be.false();
      avaxCoin.isValidPub(uncompressedPublicKey.slice(1)).should.be.false();
    });

    it('validate eth compressed public key too short', () => {
      const compressedPublicKey = '023BE650E2C11F36D201C9173BE37BC028AF495CF78CA05F78FEE192F5D339A9E2';

      tavaxCoin.isValidPub(compressedPublicKey.slice(1)).should.be.false();
      avaxCoin.isValidPub(compressedPublicKey.slice(1)).should.be.false();
    });

    it('validate invalid extended private key', () => {
      const extendedPublicKey =
        'xpub661MyMwAqRbcEqNh81TVVceUDNF6yg7F63H9j3xMQj8GDdDVRLCFoPughSdgGs4X1n89iPXFKPMy3f45Y7E63kXGAZKuZ1fhLqsKtkoB3yZ';

      tavaxCoin.isValidPub(extendedPublicKey.substr(0, extendedPublicKey.length - 1)).should.be.false();
      avaxCoin.isValidPub(extendedPublicKey.substr(0, extendedPublicKey.length - 1)).should.be.false();
    });

    it('validate eth address too short', () => {
      const address = '0x1374a2046661f914d1687d85dbbceb9ac7910a29';

      tavaxCoin.isValidAddress(address.slice(1)).should.be.false();
      avaxCoin.isValidAddress(address.slice(1)).should.be.false();
    });

    it('validate eth uncompressed public key too long', () => {
      const uncompressedPublicKey =
        '043BE650E2C11F36D201C9173BE37BC028AF495CF78CA05F78FEE192F5D339A9E227874E8075353564D83047566EEA6CF5A7313816AF004DDA8CA529DE8C94BC6A';

      tavaxCoin.isValidPub(uncompressedPublicKey + '00').should.be.false();
      avaxCoin.isValidPub(uncompressedPublicKey + '00').should.be.false();
    });

    it('validate eth compressed public key too long', () => {
      const compressedPublicKey = '023BE650E2C11F36D201C9173BE37BC028AF495CF78CA05F78FEE192F5D339A9E2';

      tavaxCoin.isValidPub(compressedPublicKey + '00').should.be.false();
      avaxCoin.isValidPub(compressedPublicKey + '00').should.be.false();
    });

    it('validate extended public key too long', () => {
      const extendedPublicKey =
        'xpub661MyMwAqRbcEqNh81TVVceUDNF6yg7F63H9j3xMQj8GDdDVRLCFoPughSdgGs4X1n89iPXFKPMy3f45Y7E63kXGAZKuZ1fhLqsKtkoB3yZ';

      tavaxCoin.isValidPub(extendedPublicKey + '00').should.be.false();
      avaxCoin.isValidPub(extendedPublicKey + '00').should.be.false();
    });

    it('validate eth address too long', () => {
      const address = '0x1374a2046661f914d1687d85dbbceb9ac7910a29';

      tavaxCoin.isValidAddress(address + '00').should.be.false();
      avaxCoin.isValidAddress(address + '00').should.be.false();
    });
  });

  describe('Sign Transaction', () => {
    const account_1 = {
      address: '0xeeaf0F05f37891ab4a21208B105A0687d12c5aF7',
      owner_1: '4ee089aceabf3ddbf748db79b1066c33b7d3ea1ab3eb7e325121bba2bff2f5ca',
      owner_2: '5ca116d25aec5f765465432cc421ff25ef9ffdc330b10bb3d9ad61e3baad88d7',
      owner_3: '1fae946cc84af8bd74d610a88537e24e19c3349d478d86fc5bb59ba4c88fb9cc',
    };

    const account_2 = {
      address: '0x8Ce59c2d1702844F8EdED451AA103961bC37B4e8',
      owner_1: '4ee089aceabf3ddbf748db79b1066c33b7d3ea1ab3eb7e325121bba2bff2f5ca',
      owner_2: '5c7e4efff7304d4dfff6d5f1591844ec6f2adfa6a47e9fece6a3c1a4d755f1e3',
      owner_3: '4421ab25dd91e1a3180d03d57c323a7886dcc313d3b3a4b4256a5791572bf597',
    };

    it('should use recipients from txPrebuild when available including data field', async function () {
      const builder = getBuilder('tavaxc') as TransactionBuilder;
      builder.fee({
        fee: '280000000000',
        gasLimit: '7000000',
      });
      builder.counter(1);
      builder.type(TransactionType.Send);
      builder.contract(account_1.address);
      builder.transfer().amount('1').to(account_2.address).expirationTime(10000).contractSequenceId(1);

      const unsignedTx = await builder.build();
      const unsignedTxForBroadcasting = unsignedTx.toBroadcastFormat();

      // Test with recipients in txPrebuild including data field
      const customRecipients = [
        { address: '0x1234567890123456789012345678901234567890', amount: '500', data: '0xa9059cbb' },
        { address: '0x0987654321098765432109876543210987654321', amount: '300', data: '0x23b872dd' },
      ];

      const halfSignedRawTx = await tavaxCoin.signTransaction({
        txPrebuild: {
          txHex: unsignedTxForBroadcasting,
          recipients: customRecipients,
        },
        prv: account_1.owner_2,
      });

      // Should use recipients from txPrebuild, not from transaction outputs
      halfSignedRawTx.halfSigned.recipients.length.should.equals(2);
      halfSignedRawTx.halfSigned.recipients[0].address.should.equals(customRecipients[0].address);
      halfSignedRawTx.halfSigned.recipients[0].amount.should.equals(customRecipients[0].amount);
      halfSignedRawTx.halfSigned.recipients[0].data.should.equals(customRecipients[0].data);
      halfSignedRawTx.halfSigned.recipients[1].address.should.equals(customRecipients[1].address);
      halfSignedRawTx.halfSigned.recipients[1].amount.should.equals(customRecipients[1].amount);
      halfSignedRawTx.halfSigned.recipients[1].data.should.equals(customRecipients[1].data);
    });

    it('should sign an unsigned test tx with eip1559', async function () {
      const builder = getBuilder('tavaxc') as TransactionBuilder;
      builder.fee({
        fee: '280000000000',
        gasLimit: '7000000',
        eip1559: {
          maxFeePerGas: '7593123',
          maxPriorityFeePerGas: '150',
        },
      });
      builder.counter(1);
      builder.type(TransactionType.Send);
      builder.contract(account_1.address);
      builder.transfer().amount('1').to(account_2.address).expirationTime(10000).contractSequenceId(1);

      const unsignedTx = await builder.build();
      const unsignedTxForBroadcasting = unsignedTx.toBroadcastFormat();

      const halfSignedRawTx = await tavaxCoin.signTransaction({
        txPrebuild: {
          txHex: unsignedTxForBroadcasting,
          eip1559: {
            maxFeePerGas: '7593123',
            maxPriorityFeePerGas: '150',
          },
        },
        prv: account_1.owner_2,
      });

      builder.transfer().key(account_1.owner_2);
      const halfSignedTx = await builder.build();
      const halfSignedTxForBroadcasting = halfSignedTx.toBroadcastFormat();

      halfSignedRawTx.halfSigned.txHex.should.equals(halfSignedTxForBroadcasting);
      halfSignedRawTx.halfSigned.recipients.length.should.equals(1);
      halfSignedRawTx.halfSigned.recipients[0].address.toLowerCase().should.equals(account_2.address.toLowerCase());
      halfSignedRawTx.halfSigned.recipients[0].amount.toLowerCase().should.equals('1');
      halfSignedRawTx.halfSigned.eip1559.maxFeePerGas.should.equal('7593123');
      halfSignedRawTx.halfSigned.eip1559.maxPriorityFeePerGas.should.equal('150');
    });

    it('should preserve data field from txPrebuild recipients for contract interactions', async function () {
      const builder = getBuilder('avaxc') as TransactionBuilder;
      builder.fee({
        fee: '280000000000',
        gasLimit: '7000000',
      });
      builder.counter(1);
      builder.type(TransactionType.Send);
      builder.contract(account_1.address);
      builder.transfer().amount('1').to(account_2.address).expirationTime(10000).contractSequenceId(1);

      const unsignedTx = await builder.build();
      const unsignedTxForBroadcasting = unsignedTx.toBroadcastFormat();

      // Test with complex contract interaction data
      const contractCallData =
        '0xa9059cbb000000000000000000000000abcdef1234567890abcdef1234567890abcdef120000000000000000000000000000000000000000000000000de0b6b3a7640000';
      const customRecipients = [
        {
          address: '0x1234567890123456789012345678901234567890',
          amount: '0', // Contract call with 0 value
          data: contractCallData,
        },
      ];

      const halfSignedRawTx = await avaxCoin.signTransaction({
        txPrebuild: {
          txHex: unsignedTxForBroadcasting,
          recipients: customRecipients,
        },
        prv: account_1.owner_2,
      });

      // Should preserve the contract call data in half-signed transaction
      halfSignedRawTx.halfSigned.recipients.length.should.equals(1);
      halfSignedRawTx.halfSigned.recipients[0].address.should.equals(customRecipients[0].address);
      halfSignedRawTx.halfSigned.recipients[0].amount.should.equals(customRecipients[0].amount);
      halfSignedRawTx.halfSigned.recipients[0].data.should.equals(customRecipients[0].data);
    });

    it('should include isBatch, contractSequenceId, and sequenceId in half-signed txParams for batch transactions', async function () {
      const builder = getBuilder('tavaxc') as TransactionBuilder;
      builder.fee({
        fee: '280000000000',
        gasLimit: '7000000',
      });
      builder.counter(1);
      builder.type(TransactionType.Send);
      builder.contract(account_1.address);
      builder.transfer().amount('1').to(account_2.address).expirationTime(10000).contractSequenceId(1);

      const unsignedTx = await builder.build();
      const unsignedTxForBroadcasting = unsignedTx.toBroadcastFormat();

      const halfSignedRawTx = await tavaxCoin.signTransaction({
        txPrebuild: {
          txHex: unsignedTxForBroadcasting,
          isBatch: true,
          nextContractSequenceId: 42,
        },
        prv: account_1.owner_2,
        sequenceId: '7',
      });

      halfSignedRawTx.halfSigned.isBatch.should.equal(true);
      halfSignedRawTx.halfSigned.contractSequenceId.should.equal(42);
      halfSignedRawTx.halfSigned.sequenceId.should.equal('7');
    });
  });

  describe('Transaction Verification', () => {
    it('should verify a hop txPrebuild from the bitgo server that matches the client txParams', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [{ amount: 1000000000000000, address: hopDestinationAddress }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
        hop: true,
      };

      const txPrebuild = {
        recipients: [{ amount: '5000000000000000', address: hopContractAddress }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
        hopTransaction: {
          tx: hopTx,
          id: hopTxid,
          signature: hopTxBitgoSignature,
          paymentId: '2773928196',
          gasPrice: 20000000000,
          gasLimit: 500000,
          amount: '1000000000000000',
          recipient: hopDestinationAddress,
          nonce: 0,
          userReqSig: userReqSig,
          gasPriceMax: 500000000000,
        },
      };

      const verification = {};

      const isTransactionVerified = await tavaxCoin.verifyTransaction({ txParams, txPrebuild, wallet, verification });
      isTransactionVerified.should.equal(true);
    });

    describe('Hop export tx verify', () => {
      const wallet = new Wallet(bitgo, tavaxCoin, {});
      const hopDestinationAddress =
        'P-fuji13vkwxwqsq07ls6gq9q9yajrt8p946hye5zq3w3~P-fuji178atz5p3xhaagglygt27nde6h4tz9lsznwq2dh~P-fuji1kl7p7efzpwdqkt6rz4ut3wmwuyct7436q6l9h5';
      const hopAddress = '0x1fe3de7886be9e53072d6762e9fa1fc27dddfb05';
      const importTxFee = 1e6;
      const amount = 100000000000000000;
      const txParams = {
        recipients: [{ amount, address: hopDestinationAddress }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
        hop: true,
        type: 'Export',
      };

      const txPrebuild = {
        recipients: [{ amount: '102000050000000000', address: hopAddress }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
        hopTransaction: {
          tx: hopExportTx,
          id: hopExportTxId,
          signature: hopExportTxBitgoSignature,
          paymentId: '4933349984',
          gasPrice: '50',
          gasLimit: 1,
          amount: '101000000',
          recipient: hopDestinationAddress,
          nonce: 0,
          userReqSig:
            '0x06fd0b1f8859a40d9fb2d1a65d54da5d645a1d81bbb8c1c5b037051843ec0d3c22433ec7f50cc97fa041cbf8d9ff5ddf7ed41f72a08fa3f1983fd651a33a4441',
          gasPriceMax: 7187500000,
          type: 'Export',
        },
      };

      const verification = {};

      before(() => {
        txPrebuild.hopTransaction.signature = hopExportTxBitgoSignature;
      });

      it('should verify successfully', async function () {
        const verifyAvaxcTransactionOptions = { txParams, txPrebuild, wallet, verification };
        const isTransactionVerified = await tavaxCoin.verifyTransaction(verifyAvaxcTransactionOptions);
        isTransactionVerified.should.equal(true);
      });

      it('should fail verify for amount plus 1', async function () {
        const verifyAvaxcTransactionOptions = {
          txParams: { ...txParams, recipients: [{ amount: amount + 1e9, address: hopDestinationAddress }] },
          txPrebuild,
          wallet,
          verification,
        };

        await tavaxCoin
          .verifyTransaction(verifyAvaxcTransactionOptions)
          .should.be.rejectedWith(
            `Hop amount: ${amount / 1e9 + importTxFee} does not equal original amount: ${
              amount / 1e9 + importTxFee + 1
            }`
          );
      });

      it('should fail verify for changed prebuild hop address', async function () {
        const verifyAvaxcTransactionOptions = {
          txParams,
          txPrebuild: { ...txPrebuild, recipients: [{ address: address2, amount: '102000050000000000' }] },
          wallet,
          verification,
        };
        await tavaxCoin
          .verifyTransaction(verifyAvaxcTransactionOptions)
          .should.be.rejectedWith(`recipient address of txPrebuild does not match hop address`);
      });

      it('should fail verify for changed address', async function () {
        const hopDestinationAddressDiff =
          'P-fuji13vkwxwqsq07ls6gq8q9yajrt8p946hye5zq3w3~P-fuji178atz5p3xhabgglygt27nde6h4tz9lsznwq2dh~P-fuji1kl7p7efzpwdqkt6rz4ut3wmwuyct7436q6l9h6';
        const verifyAvaxcTransactionOptions = {
          txParams: { ...txParams, recipients: [{ amount: amount, address: hopDestinationAddressDiff }] },
          txPrebuild,
          wallet,
          verification,
        };
        await tavaxCoin
          .verifyTransaction(verifyAvaxcTransactionOptions)
          .should.be.rejectedWith(
            `Hop destination: ${hopDestinationAddress} does not equal original recipient: ${hopDestinationAddressDiff}`
          );
      });

      it('should verify if walletId is used instead of address', async function () {
        const verifyAvaxcTransactionOptions = {
          txParams: { ...txParams, recipients: [{ amount: amount, walletId: 'same wallet' }] },
          txPrebuild,
          wallet,
          verification,
        };
        const isTransactionVerified = await tavaxCoin.verifyTransaction(verifyAvaxcTransactionOptions);
        isTransactionVerified.should.equal(true);
      });
    });

    it('should reject when client txParams are missing', async function () {
      const coin = bitgo.coin('teth');
      const wallet = new Wallet(bitgo, coin, {});

      const txParams = null;

      const txPrebuild = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
      };

      const verification = {};

      await coin
        .verifyTransaction({ txParams: txParams as any, txPrebuild: txPrebuild as any, wallet, verification })
        .should.be.rejectedWith('missing params');
    });

    it('should reject txPrebuild that is both batch and hop', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [
          { amount: '1000000000000', address: address1 },
          { amount: '2500000000000', address: address2 },
        ],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
        hop: true,
      };

      const txPrebuild = {
        recipients: [{ amount: '3500000000000', address: address1 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: true,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
        hopTransaction: {
          tx: hopTx,
          id: hopTxid,
          signature: hopTxBitgoSignature,
          paymentId: '2773928196',
          gasPrice: 20000000000,
          gasLimit: 500000,
          amount: '1000000000000000',
          recipient: hopDestinationAddress,
          nonce: 0,
          userReqSig: userReqSig,
          gasPriceMax: 500000000000,
        },
      };

      const verification = {};

      await tavaxCoin
        .verifyTransaction({ txParams, txPrebuild, wallet, verification })
        .should.be.rejectedWith('tx cannot be both a batch and hop transaction');
    });

    it('should reject a txPrebuild with more than one recipient', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [
          { amount: '1000000000000', address: address1 },
          { amount: '2500000000000', address: address2 },
        ],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
      };

      const txPrebuild = {
        recipients: [
          { amount: '1000000000000', address: address1 },
          { amount: '2500000000000', address: address2 },
        ],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: true,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
      };

      const verification = {};

      await tavaxCoin
        .verifyTransaction({ txParams, txPrebuild, wallet, verification })
        .should.be.rejectedWith(
          `tavaxc doesn't support sending to more than 1 destination address within a single transaction. Try again, using only a single recipient.`
        );
    });

    it('should reject a hop txPrebuild that does not send to its hop address', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [{ amount: '1000000000000000', address: hopDestinationAddress }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
        hop: true,
      };

      const txPrebuild = {
        recipients: [{ amount: '5000000000000000', address: address1 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
        hopTransaction: {
          tx: hopTx,
          id: hopTxid,
          signature: hopTxBitgoSignature,
          paymentId: '0',
          gasPrice: 20000000000,
          gasLimit: 500000,
          amount: '1000000000000000',
          recipient: hopDestinationAddress,
          nonce: 0,
          userReqSig: userReqSig,
          gasPriceMax: 500000000000,
        },
      };

      const verification = {};

      await tavaxCoin
        .verifyTransaction({ txParams, txPrebuild, wallet, verification })
        .should.be.rejectedWith('recipient address of txPrebuild does not match hop address');
    });

    it('should reject a normal txPrebuild from the bitgo server with the wrong amount', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
      };

      const txPrebuild = {
        recipients: [{ amount: '2000000000000', address: address1 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
      };

      const verification = {};

      await tavaxCoin
        .verifyTransaction({ txParams, txPrebuild, wallet, verification })
        .should.be.rejectedWith(
          'normal transaction amount in txPrebuild received from BitGo servers does not match txParams supplied by client'
        );
    });

    it('should reject a normal txPrebuild from the bitgo server with the wrong recipient', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
      };

      const txPrebuild = {
        recipients: [{ amount: '1000000000000', address: address2 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
      };

      const verification = {};

      await tavaxCoin
        .verifyTransaction({ txParams, txPrebuild, wallet, verification })
        .should.be.rejectedWith(
          'destination address in normal txPrebuild does not match that in txParams supplied by client'
        );
    });

    it('should verify a token txPrebuild from the bitgo server that matches the client txParams', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
      };

      const txPrebuild = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'tavaxc',
        token: 'test',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
      };

      const verification = {};

      const isTransactionVerified = await tavaxCoin.verifyTransaction({ txParams, txPrebuild, wallet, verification });
      isTransactionVerified.should.equal(true);
    });

    it('should reject a txPrebuild from the bitgo server with the wrong coin', async function () {
      const wallet = new Wallet(bitgo, tavaxCoin, {});

      const txParams = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        wallet: wallet,
        walletPassphrase: 'fakeWalletPassphrase',
      };

      const txPrebuild = {
        recipients: [{ amount: '1000000000000', address: address1 }],
        nextContractSequenceId: 0,
        gasPrice: 20000000000,
        gasLimit: 500000,
        isBatch: false,
        coin: 'btc',
        walletId: 'fakeWalletId',
        walletContractAddress: 'fakeWalletContractAddress',
      };

      const verification = {};

      await tavaxCoin
        .verifyTransaction({ txParams, txPrebuild, wallet, verification })
        .should.be.rejectedWith('coin in txPrebuild did not match that in txParams supplied by client');
    });

    describe('Batch transaction verification', () => {
      let batcherContractAddress: string;

      beforeEach(function () {
        batcherContractAddress = (tavaxCoin.staticsCoin?.network as EthereumNetwork)?.batcherContractAddress as string;
      });
      it('should verify a native coin batch transaction with matching total amount', async function () {
        const wallet = new Wallet(bitgo, tavaxCoin, {});

        const txParams = {
          recipients: [
            { amount: '1000000000000', address: address1 },
            { amount: '2500000000000', address: address2 },
          ],
          wallet: wallet,
          walletPassphrase: 'fakeWalletPassphrase',
        };

        const txPrebuild = {
          recipients: [{ amount: '3500000000000', address: batcherContractAddress }],
          nextContractSequenceId: 0,
          gasPrice: 20000000000,
          gasLimit: 500000,
          isBatch: true,
          coin: 'tavaxc',
          walletId: 'fakeWalletId',
          walletContractAddress: 'fakeWalletContractAddress',
        };

        const verification = {};

        const isTransactionVerified = await tavaxCoin.verifyTransaction({
          txParams,
          txPrebuild,
          wallet,
          verification,
        });
        isTransactionVerified.should.equal(true);
      });

      it('should verify a token batch transaction with zero native amount', async function () {
        const wallet = new Wallet(bitgo, tavaxCoin, {});

        const txParams = {
          recipients: [
            { amount: '1000000000000', address: address1 },
            { amount: '2500000000000', address: address2 },
          ],
          wallet: wallet,
          walletPassphrase: 'fakeWalletPassphrase',
          tokenName: 'tavaxc:USDC',
        };

        const txPrebuild = {
          recipients: [{ amount: '0', address: batcherContractAddress }],
          nextContractSequenceId: 0,
          gasPrice: 20000000000,
          gasLimit: 500000,
          isBatch: true,
          coin: 'tavaxc',
          walletId: 'fakeWalletId',
          walletContractAddress: 'fakeWalletContractAddress',
        };

        const verification = {};

        const isTransactionVerified = await tavaxCoin.verifyTransaction({
          txParams,
          txPrebuild,
          wallet,
          verification,
        });
        isTransactionVerified.should.equal(true);
      });

      it('should reject a token batch transaction with non-zero native amount', async function () {
        const wallet = new Wallet(bitgo, tavaxCoin, {});

        const txParams = {
          recipients: [
            { amount: '1000000000000', address: address1 },
            { amount: '2500000000000', address: address2 },
          ],
          wallet: wallet,
          walletPassphrase: 'fakeWalletPassphrase',
          tokenName: 'tavaxc:USDC',
        };

        const txPrebuild = {
          recipients: [{ amount: '1000000000000', address: batcherContractAddress }],
          nextContractSequenceId: 0,
          gasPrice: 20000000000,
          gasLimit: 500000,
          isBatch: true,
          coin: 'tavaxc',
          walletId: 'fakeWalletId',
          walletContractAddress: 'fakeWalletContractAddress',
        };

        const verification = {};

        await tavaxCoin
          .verifyTransaction({ txParams, txPrebuild, wallet, verification })
          .should.be.rejectedWith('batch token transaction amount in txPrebuild should be zero for token transfers');
      });

      it('should reject a native coin batch transaction with mismatched total amount', async function () {
        const wallet = new Wallet(bitgo, tavaxCoin, {});

        const txParams = {
          recipients: [
            { amount: '1000000000000', address: address1 },
            { amount: '2500000000000', address: address2 },
          ],
          wallet: wallet,
          walletPassphrase: 'fakeWalletPassphrase',
        };

        const txPrebuild = {
          recipients: [{ amount: '9999999999999', address: batcherContractAddress }],
          nextContractSequenceId: 0,
          gasPrice: 20000000000,
          gasLimit: 500000,
          isBatch: true,
          coin: 'tavaxc',
          walletId: 'fakeWalletId',
          walletContractAddress: 'fakeWalletContractAddress',
        };

        const verification = {};

        await tavaxCoin
          .verifyTransaction({ txParams, txPrebuild, wallet, verification })
          .should.be.rejectedWith(
            'batch transaction amount in txPrebuild received from BitGo servers does not match txParams supplied by client'
          );
      });

      it('should reject a batch transaction sent to wrong batcher contract address', async function () {
        const wallet = new Wallet(bitgo, tavaxCoin, {});
        const wrongBatcherAddress = '0x0000000000000000000000000000000000000001';

        const txParams = {
          recipients: [
            { amount: '1000000000000', address: address1 },
            { amount: '2500000000000', address: address2 },
          ],
          wallet: wallet,
          walletPassphrase: 'fakeWalletPassphrase',
        };

        const txPrebuild = {
          recipients: [{ amount: '3500000000000', address: wrongBatcherAddress }],
          nextContractSequenceId: 0,
          gasPrice: 20000000000,
          gasLimit: 500000,
          isBatch: true,
          coin: 'tavaxc',
          walletId: 'fakeWalletId',
          walletContractAddress: 'fakeWalletContractAddress',
        };

        const verification = {};

        await tavaxCoin
          .verifyTransaction({ txParams, txPrebuild, wallet, verification })
          .should.be.rejectedWith('recipient address of txPrebuild does not match batcher address');
      });
    });
  });

  describe('Hop Transaction Parameters', () => {
    const sandBox = sinon.createSandbox();

    afterEach(function () {
      sandBox.restore();
    });

    it('should create hop transaction parameters with gasPriceMax > 0', async function () {
      const mockFeeEstimate = {
        feeEstimate: '120000',
        gasLimitEstimate: 500000,
      };
      sandBox.stub(tavaxCoin, 'feeEstimate').resolves(mockFeeEstimate);
      const recipients = [
        {
          address:
            'P-fuji14xa0q4858ct3kfvpkwnw2dys3m63kt6famckf6~P-fuji1hljye3kesjtpj87m00e8vwkayg6eys6theuxfg~P-fuji1lelqx4cleh3dzk5kplstz6mwrt3duk7d7wwmpp',
          amount: '100000000000000000',
        },
      ];

      const result = await tavaxCoin.createHopTransactionParams({
        recipients,
        type: 'Export' as keyof typeof TransactionType,
      });

      result.should.have.property('hopParams');
      result.hopParams.should.have.properties(['userReqSig', 'gasPriceMax', 'paymentId', 'gasLimit']);
      result.hopParams.userReqSig.should.equal('0x');
      result.hopParams.gasPriceMax.should.be.above(0);
      result.hopParams.paymentId.should.be.a.String();
      result.hopParams.gasLimit.should.equal(500000);
    });
  });

  describe('Explain Transaction', () => {
    it('should explain a half signed import in C transaction', async () => {
      const testData = IMPORT_C;
      const txExplain = await tavaxCoin.explainTransaction({ txHex: testData.halfsigntxHex, crossChainType: 'import' });
      txExplain.outputAmount.should.equal((Number(testData.amount) - txExplain.fee?.fee).toString());
      txExplain.type.should.equal(TransactionType.Import);
      txExplain.outputs[0].address.should.equal(testData.to);
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed import in C transaction', async () => {
      const testData = IMPORT_C;
      const txExplain = await tavaxCoin.explainTransaction({ txHex: testData.fullsigntxHex, crossChainType: 'import' });
      txExplain.outputAmount.should.equal((Number(testData.amount) - txExplain.fee?.fee).toString());
      txExplain.type.should.equal(TransactionType.Import);
      txExplain.outputs[0].address.should.equal(testData.to);
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a unsigned export in C transaction', async () => {
      const importInPFee = 1000000;
      const testData = EXPORT_C;
      const txExplain = await tavaxCoin.explainTransaction({ txHex: testData.unsignedTxHex, crossChainType: 'export' });
      txExplain.outputAmount.should.equal((Number(testData.amount) + importInPFee).toString());
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.inputs[0].address.should.equal(testData.cHexAddress);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.slice().sort().join('~'));
      txExplain.fee.fee.should.equal(testData.fee);
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed export in C transaction', async () => {
      const importInPFee = 1000000;
      const testData = EXPORT_C;
      const txExplain = await tavaxCoin.explainTransaction({ txHex: testData.fullsigntxHex, crossChainType: 'export' });
      txExplain.outputAmount.should.equal((Number(testData.amount) + importInPFee).toString());
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.inputs[0].address.should.equal(testData.cHexAddress);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.slice().sort().join('~'));
      txExplain.fee.fee.should.equal(testData.fee);
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });
  });

  // TODO(BG-56136): move to modules/bitgo/test/v2/integration/coins/avaxc.ts
  describe('Recovery', function () {
    // contract address for 'tavaxc:link'
    const tokenContractAddress = '0x0b9d5d9136855f6fec3c0993fee6e9ce8a297846';
    const sequenceIdData = '0xa0b7967b';
    const isSignerSelector = optionalDeps.ethUtil.addHexPrefix(
      optionalDeps.ethAbi.methodID('isSigner', ['address']).toString('hex')
    );
    const sandBox = sinon.createSandbox();
    beforeEach(function () {
      const callBack = sandBox.stub(AvaxC.prototype, 'recoveryBlockchainExplorerQuery' as keyof AvaxC);
      // every recovery first checks that the user and backup keys are signers on the wallet contract
      callBack
        .withArgs(
          sinon.match(
            (query) =>
              query?.method === 'eth_call' &&
              typeof query?.params?.[0]?.data === 'string' &&
              query.params[0].data.startsWith(isSignerSelector)
          )
        )
        .resolves(endpointResponses.isSignerResponse);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getTransactionCount',
          params: ['0xdfd95d01fc9c2cb744e2852256385bbe6d87b72b', 'latest'],
          id: 1,
        })
        .resolves({ jsonrpc: '2.0', id: 1, result: '0x0' });
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getTransactionCount',
          params: ['0x29d97ce344599825220a54a4bdf7b8aa7ca14fd1', 'latest'],
          id: 1,
        })
        .resolves({ jsonrpc: '2.0', id: 1, result: '0x7' });
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getBalance',
          params: ['0xdfd95d01fc9c2cb744e2852256385bbe6d87b72b', 'latest'],
          id: 1,
        })
        .resolves({ jsonrpc: '2.0', id: 1, result: '0x0' });
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getBalance',
          params: ['0x29d97ce344599825220a54a4bdf7b8aa7ca14fd1', 'latest'],
          id: 1,
        })
        .resolves({ jsonrpc: '2.0', id: 1, result: '0x315f8cb9bc2ec00' });
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getBalance',
          params: ['0xe0b1fe098050f2745b450de419b5cafc7e826699', 'latest'],
          id: 1,
        })
        .resolves({ jsonrpc: '2.0', id: 1, result: '0x9c450d592ee800' });
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_call',
          params: [{ to: '0xe0b1fe098050f2745b450de419b5cafc7e826699', data: '0xa0b7967b' }, 'latest'],
          id: 1,
        })
        .resolves({
          jsonrpc: '2.0',
          id: 1,
          result: '0x000000000000000000000000000000000000000000000000000000000000000f',
        });
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getTransactionCount',
          params: [recoveryUsers.hotWalletRecoveryUser.backupKeyAddress, 'latest'],
          id: 1,
        })
        .resolves(endpointResponses.addressNonceResponse1);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getTransactionCount',
          params: [recoveryUsers.coldWalletRecoveryUser.backupKeyAddress, 'latest'],
          id: 1,
        })
        .resolves(endpointResponses.addressNonceResponse2);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getBalance',
          params: [recoveryUsers.hotWalletRecoveryUser.backupKeyAddress, 'latest'],
          id: 1,
        })
        .resolves(endpointResponses.backupAddressBalanceResponse);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_getBalance',
          params: [recoveryUsers.coldWalletRecoveryUser.backupKeyAddress, 'latest'],
          id: 1,
        })
        .resolves(endpointResponses.backupAddressBalanceResponse);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_call',
          params: [
            {
              to: tokenContractAddress,
              data: optionalDeps.ethUtil.addHexPrefix(
                optionalDeps.ethAbi
                  .simpleEncode('balanceOf(address)', recoveryUsers.hotWalletRecoveryUser.walletContractAddress)
                  .toString('hex')
              ),
            },
            'latest',
          ],
          id: 1,
        })
        .resolves(endpointResponses.addressTokenBalanceResponse);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_call',
          params: [
            {
              to: tokenContractAddress,
              data: optionalDeps.ethUtil.addHexPrefix(
                optionalDeps.ethAbi
                  .simpleEncode('balanceOf(address)', recoveryUsers.coldWalletRecoveryUser.walletContractAddress)
                  .toString('hex')
              ),
            },
            'latest',
          ],
          id: 1,
        })
        .resolves(endpointResponses.addressTokenBalanceResponse);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_call',
          params: [{ to: recoveryUsers.hotWalletRecoveryUser.walletContractAddress, data: sequenceIdData }, 'latest'],
          id: 1,
        })
        .resolves(endpointResponses.sequenceIdResponse1);
      callBack
        .withArgs({
          jsonrpc: '2.0',
          method: 'eth_call',
          params: [{ to: recoveryUsers.coldWalletRecoveryUser.walletContractAddress, data: sequenceIdData }, 'latest'],
          id: 1,
        })
        .resolves(endpointResponses.sequenceIdResponse2);
    });

    afterEach(function () {
      sandBox.restore();
    });

    describe('Non-BitGo', async function () {
      it('should error when the backup key is unfunded (cannot pay gas)', async function () {
        await tavaxCoin
          .recover({
            userKey:
              '{"iv":"ntd9/urFjryqxd4rzREB2Q==","v":1,"iter":10000,"ks":256,"ts":64,"mode"\n' +
              ':"ccm","adata":"","cipher":"aes","salt":"LTqZ47b1BwE=","ct":"JSbJIBTkHoKR3L\n' +
              'oT2QTkDx3X1OBIPxiSL6WoMiIrKA+aKTgmutXnWC2GTEIyfbLeajw6D2UZ+U0Y8viv7mgITgSz1\n' +
              'u9Gdj97Btm8WsZ0e+KmsbdB/gYucCZoPUZCFqG4bEkdfZ8ZvDI9XvVv4xPzNb/AoSijosA="}',
            backupKey:
              '{"iv":"Axs+G9gsZ5PENUHx1YY5cg==","v":1,"iter":10000,"ks":256,"ts":64,"mode"\n' +
              ':"ccm","adata":"","cipher":"aes","salt":"awQshUvFi7Q=","ct":"sWQ0bHmruUTI8C\n' +
              'lwGneHObdNfo3WQ/mrz3p84Fo07HgizvgLd+E3wFA3Z1LRbHozRjfstV/qJMRqrFvEgKOcG+SKd\n' +
              'gx6BbmXWfKhFHEerSYluBgU5OrXMfOkbExnMywEWrCKEvoNL+wyNHoRaMNbbDogo36J8PE="}',
            walletContractAddress: '0x22c1ab44371985e49294d1a40e92c8ad00f5be8e',
            // walletPassphrase: TestBitGo.V2.TEST_RECOVERY_PASSCODE,
            walletPassphrase: 'Ghghjkg!455544llll',
            recoveryDestination: '0x94b51ebb8c3b90404ad262f42c1588bd94242ecb',
          })
          .should.be.rejectedWith(
            'Backup key address 0xdfd95d01fc9c2cb744e2852256385bbe6d87b72b has balance 0 Gwei.This address must have a balance of at least 10000000 Gwei to perform recoveries. Try sending some AVAX to this address then retry.'
          );
      });

      it('should build recovery tx', async function () {
        const recovery = await tavaxCoin.recover({
          userKey:
            '{"iv":"o27pBl7IP+ibe39xYg/cXg==","v":1,"iter":10000,"ks":256,"ts":64,"mode"\n' +
            ':"ccm","adata":"","cipher":"aes","salt":"992R6padf2I=","ct":"6wkn1PdwtWcCWR\n' +
            'VdOdaiGMCMS5RhurGI9eF4tdgzaMzOpgw56eYRmKTzldj5Vh1Cnz6RoqFlVSfnwR+tFjOyqDn3O\n' +
            '8K3NUD5YlMGoCdfvcrCbPF3tCdKl2DyoLv+ZWPo5sKVjjgUOZgI7pn7iBtXRDvqaWylawY="}',
          backupKey:
            '{"iv":"mwj9ld8svgRBsWS+5NZQqA==","v":1,"iter":10000,"ks":256,"ts":64,"mode"\n' +
            ':"ccm","adata":"","cipher":"aes","salt":"XuMxbqa/yNg=","ct":"lqLnjsVSBR/4ue\n' +
            'ztYahAvEEV+ltDXLoyIEMCmFMycba+3mPtiAM8HrF/84AzJOjwKyvK1pm+CFuuWCTXssAQxRCuc\n' +
            'HujrBvrKunY4hfIJHJsyBr+l1PNNSUB/aYL1aW/n7tdvwL8fOCNqFqEPBCbxXoOlSgCAUw="}',
          walletContractAddress: '0xe0b1fe098050f2745b450de419b5cafc7e826699',
          walletPassphrase: 'Ghghjkg!455544llll',
          recoveryDestination: '0x94b51ebb8c3b90404ad262f42c1588bd94242ecb',
          gasPrice: '30000000000',
        });

        // id and tx will always be different because of expireTime
        recovery.should.not.be.undefined();
        recovery.should.have.property('id');
        recovery.should.have.property('tx');
        const txBuilder = tavaxCoin.getTransactionBuilder() as TransactionBuilder;
        txBuilder.from(recovery.tx);
        const tx = await txBuilder.build();
        tx.toBroadcastFormat().should.not.be.empty();
      });
    });

    describe('Unsigned Sweep', function () {
      const userXprv =
        'xprv9s21ZrQH143K3fZVRfmxvr7YBodF4jSczgKU6RoDUzvKnFiFz2mcuKgw1zYgvTGtLMBPAPonv5GzHnDXQK5Vk8BRHcN76TGgLwcNcFTy4kC';
      const userXpub =
        'xpub661MyMwAqRbcG9dxXhJyHz4GjqTjUCAUMuF4tpCq3LTJf43QXa5sT81QsJ5VMdK8vnAK56gi7qy2cZ2dzYQfy7YP7x4uHQpuRViAv9CNbtS';
      const backupXprv =
        'xprv9s21ZrQH143K4N6YBjooa6Tx3U7hzM3SvHFA8XP23qYhQ6KPLo2QgXTSasVpiMY4F6gMrstXBHRDso5WE7Gn37yZnW5qTRJZU6FPeXx1B69';
      const backupXpub =
        'xpub661MyMwAqRbcGrB1HmLowEQgbVxCPomJHWAkvundcB5gGteXtLLfEKmvSB9dKvRmh3LxpL2yvgqy37Z3ydqvHoViMWa2dwX3huwmmBuip7J';
      const walletContractAddress = '0xe0b1fe098050f2745b450de419b5cafc7e826699';
      const recoveryDestination = '0x94b51ebb8c3b90404ad262f42c1588bd94242ecb';
      const gasPrice = '25000000000';

      it('should build unsigned sweep tx', async function () {
        const recovery = await tavaxCoin.recover({
          userKey: userXpub,
          backupKey: backupXpub,
          walletContractAddress,
          recoveryDestination,
          gasPrice,
        });
        const parsedTx = parseTransaction(recovery.txHex);

        const decodedSendMultisigCallData = decodeTransaction(JSON.stringify(walletSimpleABI), parsedTx.data);

        const safeTransferFromCallData = decodedSendMultisigCallData.args[2];
        const safeTransferFromDestination = decodedSendMultisigCallData.args[0];
        safeTransferFromDestination.toLowerCase().should.equal(recoveryDestination);
        safeTransferFromCallData.should.be.equal('0x');
        recovery.should.not.be.undefined();
        recovery.should.have.properties('txHex', 'userKey', 'backupKey');
        recovery.recipients.length.should.equal(1);
        recovery.recipients[0].address.should.equal(recoveryDestination);
        recovery.walletContractAddress.should.equal(walletContractAddress);
      });

      it('should add a second signature', async function () {
        const recovery = await tavaxCoin.recover({
          userKey: userXpub,
          backupKey: backupXpub,
          walletContractAddress,
          recoveryDestination,
          gasPrice,
        });

        const txPrebuild = {
          txHex: recovery.txHex,
          userKey: userXpub,
          backupKey: backupXpub,
          coin: recovery.coin,
          gasPrice: recovery.gasPrice,
          gasLimit: recovery.gasLimit,
          recipients: recovery.recipients,
          walletContractAddress: recovery.walletContractAddress,
          amount: recovery.amount,
          backupKeyNonce: recovery.backupKeyNonce,
          recipient: recovery.recipient,
          expireTime: recovery.expireTime,
          contractSequenceId: recovery.contractSequenceId,
          nextContractSequenceId: recovery.nextContractSequenceId,
        };

        const params = {
          txPrebuild,
          prv: userXprv,
        };
        // sign transaction once
        const halfSigned = await tavaxCoin.signTransaction(params);

        const wrapper = {} as AvaxSignTransactionOptions;
        wrapper.txPrebuild = halfSigned;
        wrapper.isLastSignature = true;
        wrapper.walletContractAddress = walletContractAddress;
        wrapper.prv = backupXprv;

        // sign transaction twice with the "isLastSignature" flag
        const finalSignedTx = await tavaxCoin.signTransaction(wrapper);
        finalSignedTx.should.have.property('txHex');
        const txBuilder = tavaxCoin.getTransactionBuilder() as TransactionBuilder;
        txBuilder.from(finalSignedTx.txHex);
        const rebuiltTx = await txBuilder.build();
        rebuiltTx.signature.length.should.equal(2);
        rebuiltTx.outputs.length.should.equal(1);
        rebuiltTx.outputs[0].address.should.equal(txPrebuild.recipient.address);
        rebuiltTx.outputs[0].value.should.equal(txPrebuild.recipient.amount);
      });
    });

    describe('Token Recovery', async function () {
      const destAddr = '0xc74b1c0ee90a481b528253042ce3228a8cd6873e';
      const weiToGwei = 10 ** 9;
      const gasPrice = 30 * weiToGwei;
      // contract address for 'tavaxc:link'
      const tokenContractAddress = '0x0b9d5d9136855f6fec3c0993fee6e9ce8a297846';
      const tokenName = 'tavaxc:link';

      it('should build token recovery tx', async function () {
        const params = {
          userKey: recoveryUsers.hotWalletRecoveryUser.userKey,
          backupKey: recoveryUsers.hotWalletRecoveryUser.backupKey,
          recoveryDestination: destAddr,
          walletPassphrase: recoveryUsers.hotWalletRecoveryUser.walletPassphrase,
          walletContractAddress: recoveryUsers.hotWalletRecoveryUser.walletContractAddress,
          tokenContractAddress,
          gasPrice: gasPrice.toString(),
        };
        const recoveryTxn = await tavaxCoin.recover(params);

        recoveryTxn.should.not.be.undefined();
        recoveryTxn.should.have.property('id');
        recoveryTxn.should.have.property('tx');

        const txBuilder = tavaxCoin.getTransactionBuilder() as TransactionBuilder;
        txBuilder.from(recoveryTxn.tx);
        const tx = await txBuilder.build();
        tx.toBroadcastFormat().should.not.be.empty();
        tx.inputs.should.not.be.empty();
        tx.inputs[0].address.should.equal(recoveryUsers.hotWalletRecoveryUser.walletContractAddress);
        tx.inputs[0].value.should.equal(
          new BN(endpointResponses.addressTokenBalanceResponse.result.slice(2), 16).toString(10)
        );
        tx.inputs[0].coin?.should.equal(tokenName);
        tx.outputs.should.not.be.empty();
        tx.outputs[0].address.should.equal(destAddr);
        tx.outputs[0].value.should.equal(
          new BN(endpointResponses.addressTokenBalanceResponse.result.slice(2), 16).toString(10)
        );
        tx.outputs[0].coin?.should.equal(tokenName);
      });

      it('should build unsigned sweep token recovery tx', async function () {
        const params = {
          userKey: recoveryUsers.coldWalletRecoveryUser.userKey,
          backupKey: recoveryUsers.coldWalletRecoveryUser.backupKey,
          recoveryDestination: destAddr,
          walletPassphrase: recoveryUsers.coldWalletRecoveryUser.walletPassphrase,
          walletContractAddress: recoveryUsers.coldWalletRecoveryUser.walletContractAddress,
          tokenContractAddress,
          gasPrice: gasPrice.toString(),
        };
        const recoveryTxn = await tavaxCoin.recover(params);

        recoveryTxn.should.not.be.undefined();
        recoveryTxn.should.have.property('txHex');
        recoveryTxn.should.have.property('token');
        recoveryTxn.token.should.equal('tavaxc:link');
        const txBuilder = tavaxCoin.getTransactionBuilder() as TransactionBuilder;
        txBuilder.from(recoveryTxn.txHex);
        const tx = await txBuilder.build();
        const recoveryAmount = new BN(endpointResponses.addressTokenBalanceResponse.result.slice(2), 16).toString(10);
        tx.toBroadcastFormat().should.not.be.empty();
        tx.inputs.should.not.be.empty();
        tx.inputs[0].address.should.equal(recoveryUsers.coldWalletRecoveryUser.walletContractAddress);
        tx.inputs[0].value.should.equal(recoveryAmount);
        tx.inputs[0].should.have.property('coin');
        tx.inputs[0].coin?.should.equal(tokenName);
        tx.outputs.should.not.be.empty();
        tx.outputs[0].address.should.equal(destAddr);
        tx.outputs[0].value.should.equal(
          new BN(endpointResponses.addressTokenBalanceResponse.result.slice(2), 16).toString(10)
        );
        tx.outputs[0].should.have.property('coin');
        tx.outputs[0].coin?.should.equal(tokenName);

        recoveryTxn.should.have.property('userKey');
        recoveryTxn.userKey.should.equal(recoveryUsers.coldWalletRecoveryUser.userKey);
        recoveryTxn.should.have.property('backupKey');
        recoveryTxn.backupKey.should.equal(recoveryUsers.coldWalletRecoveryUser.backupKey);

        recoveryTxn.should.have.property('coin');
        recoveryTxn.coin.should.equal('tavaxc');

        recoveryTxn.should.have.property('gasPrice');
        recoveryTxn.gasPrice.should.equal(gasPrice.toString());
        recoveryTxn.should.have.property('gasLimit');
        recoveryTxn.gasLimit.should.equal('500000');

        recoveryTxn.should.have.property('recipients');
        recoveryTxn.recipients.length.should.equal(1);
        recoveryTxn.recipients[0].address.should.equal(destAddr);
        recoveryTxn.recipients[0].amount.should.equal(recoveryAmount);

        recoveryTxn.should.have.property('walletContractAddress');
        recoveryTxn.walletContractAddress.should.equal(recoveryUsers.coldWalletRecoveryUser.walletContractAddress);

        recoveryTxn.should.have.property('amount');
        recoveryTxn.amount.should.equal(recoveryAmount);

        recoveryTxn.should.have.property('recipient');
        recoveryTxn.recipient.address.should.equal(destAddr);
        recoveryTxn.recipient.amount.should.equal(recoveryAmount);

        recoveryTxn.should.have.property('tokenContractAddress');
        recoveryTxn.tokenContractAddress.should.equal(tokenContractAddress);

        recoveryTxn.should.have.property('backupKeyNonce');
        recoveryTxn.should.have.property('expireTime');
        recoveryTxn.should.have.property('contractSequenceId');
        recoveryTxn.should.have.property('nextContractSequenceId');
      });
    });
  });

  describe('Recovery with externally held keys', function () {
    const userKey = bip32.fromSeed(Buffer.alloc(32, 1));
    const userPrv = Util.xprvToEthPrivateKey(userKey.toBase58());
    const tokenContractAddress = '0x0b9d5d9136855f6fec3c0993fee6e9ce8a297846';
    const sweep = {
      userKey: userKey.neutered().toBase58(),
      recipients: [{ address: '0xc74b1c0ee90a481b528253042ce3228a8cd6873e', amount: '2500000' }],
      expireTime: 1744049633,
      contractSequenceId: 7,
      walletContractAddress: '0xe5986ce4490deb67d2950562ceb930ddf9be7a14',
      backupKeyNonce: 3,
      gasPrice: 30000000000,
      gasLimit: 500000,
    };

    async function assertMatchesHotWalletTransfer(coin: AvaxC, coinName: string, unsignedSweep: RecoverySweepTxInfo) {
      const txBuilder = getBuilder('tavaxc');
      txBuilder.fee({ fee: '30000000000', gasLimit: '500000' });
      txBuilder.counter(sweep.backupKeyNonce);
      txBuilder.contract(sweep.walletContractAddress);
      txBuilder
        .transfer()
        .coin(coinName)
        .amount(sweep.recipients[0].amount)
        .to(sweep.recipients[0].address)
        .contractSequenceId(sweep.contractSequenceId)
        .expirationTime(sweep.expireTime)
        .key(userPrv);
      const expected = (await txBuilder.build()).toJson();

      const userSignature = Util.ethSignMsgHash(coin.getRecoveryOperationHash(unsignedSweep), userPrv);
      const { txHex } = await coin.buildRecoveryTxForBackupSigning(unsignedSweep, userSignature);
      const { data } = optionalDeps.EthTx.TransactionFactory.fromSerializedData(optionalDeps.ethUtil.toBuffer(txHex));
      assert.strictEqual(optionalDeps.ethUtil.bufferToHex(data), expected.data);
    }

    it('should build a native recovery', async function () {
      await assertMatchesHotWalletTransfer(tavaxCoin, 'tavaxc', sweep);
    });

    it('should build a token recovery', async function () {
      await assertMatchesHotWalletTransfer(tavaxCoin, 'tavaxc:link', { ...sweep, tokenContractAddress });
    });

    it('should build a token recovery from a token instance', async function () {
      const tokenConstructor = AvaxCToken.createTokenConstructors().find(({ name }) => name === 'tavaxc:link');
      assert.ok(tokenConstructor);
      const token = tokenConstructor.coinConstructor(bitgo);
      assert.ok(token instanceof AvaxCToken);
      await assertMatchesHotWalletTransfer(token, 'tavaxc:link', sweep);
    });
  });

  describe('Address Verification', function () {
    describe('isWalletAddress', function () {
      // Vector shared with the AbstractEthLikeNewCoins MPC tests:
      // commonKeychain @ index 0 -> 0x01153f3adfe454a72589ca9ef74f013c19e54961
      // (secp256k1 + keccak derivation is chain-agnostic, so it holds for avaxc)
      const commonKeychain =
        '03f9c2fb2e5a8b78a44f5d1e4f906f8e3d7a0e6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9e8d7c6b5a4' +
        '93827160594857463728190a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
      const keychains = [
        { pub: 'user_pub', commonKeychain },
        { pub: 'backup_pub', commonKeychain },
        { pub: 'bitgo_pub', commonKeychain },
      ];

      it('should verify an MPC (TSS v3) wallet receive address', async function () {
        const params = {
          address: '0x01153f3adfe454a72589ca9ef74f013c19e54961',
          coinSpecific: { forwarderVersion: 3 },
          keychains,
          index: 0,
          walletVersion: 3,
        } as unknown as TssVerifyEthAddressOptions;

        (await avaxCoin.isWalletAddress(params)).should.equal(true);
      });

      it('should reject a well-formed address derived at the wrong index (CECHO-2723)', async function () {
        // Same keychain derived at index 1 (m/1 -> 0x9b017d...e374), presented as index 0:
        // a legitimate-looking address that does not match the requested derivation.
        const params = {
          address: '0x9b017d8c641f02c68bcf22bba4d9125d2cdee374',
          coinSpecific: { forwarderVersion: 3 },
          keychains,
          index: 0,
          walletVersion: 3,
        } as unknown as TssVerifyEthAddressOptions;

        (await avaxCoin.isWalletAddress(params)).should.equal(false);
      });

      it('should throw for an invalid address format instead of returning true', async function () {
        const params = {
          address: '0xinvalid',
          coinSpecific: { forwarderVersion: 3 },
          keychains,
          index: 0,
          walletVersion: 3,
        } as unknown as TssVerifyEthAddressOptions;

        await assert.rejects(async () => avaxCoin.isWalletAddress(params), InvalidAddressError);
      });

      it('should reject MPC verification when commonKeychain is missing', async function () {
        const invalidKeychains = [
          { pub: 'user_pub' },
          { pub: 'backup_pub', commonKeychain },
          { pub: 'bitgo_pub', commonKeychain },
        ];
        const params = {
          address: '0x01153f3adfe454a72589ca9ef74f013c19e54961',
          coinSpecific: { forwarderVersion: 3 },
          keychains: invalidKeychains,
          index: 0,
          walletVersion: 3,
        } as unknown as TssVerifyEthAddressOptions;

        await assert.rejects(async () => avaxCoin.isWalletAddress(params), /missing required param commonKeychain/);
      });

      it('should return true for forwarder version 0 addresses (unverifiable by design)', async function () {
        // Production AVAXC wallets are walletVersion 0 / forwarderVersion 0 (on-chain multisig);
        // the base class documents v0 as unverifiable because the deployment nonce is not stored.
        const params = {
          address: '0xd5f90cc9ba0109521c7c75b8713a5f308930f43e',
          baseAddress: '0x4a61abc3a4315cc517efde422c3b2aa8412f27ef',
          coinSpecific: { forwarderVersion: 0 },
          index: 78328,
          walletVersion: 0,
        } as unknown as VerifyEthAddressOptions;

        (await avaxCoin.isWalletAddress(params)).should.equal(true);
      });

      it('should fail closed for forwarder versions with no deployed factory on avaxc', async function () {
        // The AvalancheC network in @bitgo/statics has no forwarder factory addresses configured,
        // so a v1 forwarder deposit address cannot be recomputed and must not verify.
        const params = {
          address: '0x0000000000000000000000000000000000000001',
          baseAddress: '0x4a61abc3a4315cc517efde422c3b2aa8412f27ef',
          coinSpecific: { forwarderVersion: 1, salt: '78328' },
          index: 78328,
          walletVersion: 0,
        } as unknown as VerifyEthAddressOptions;
        await assert.rejects(
          async () => avaxCoin.isWalletAddress(params),
          /Forwarder factory addresses not configured for this network/
        );
      });
    });
  });
});

describe('avaxc recoveryBlockchainExplorerQuery', function () {
  let tavaxCoin: TavaxC;

  before(function () {
    const bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.initializeTestVars();
    bitgo.safeRegister('tavaxc', TavaxC.createInstance);
    tavaxCoin = bitgo.coin('tavaxc') as TavaxC;
  });

  it('should throw RecoveryProviderError when the node is unreachable', async function () {
    const originalPost = request.post;
    request.post = (() => ({ send: () => Promise.reject(new Error('connection refused')) })) as any;
    try {
      await tavaxCoin
        .recoveryBlockchainExplorerQuery({ jsonrpc: '2.0', method: 'eth_getBalance', params: [] })
        .should.be.rejectedWith(RecoveryProviderError);
    } finally {
      request.post = originalPost;
    }
  });
});
