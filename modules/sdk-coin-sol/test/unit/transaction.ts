import assert from 'assert';
import should from 'should';
import { TransactionType } from '@bitgo/sdk-core';
import { coins } from '@bitgo/statics';
import { KeyPair, Transaction } from '../../src/lib';
import { MEMO_PROGRAM_PK } from '../../src/lib/constants';
import { getTransactionType } from '../../src/lib/utils';
import * as testData from '../resources/sol';
import {
  PublicKey,
  StakeProgram,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  Transaction as SolTransaction,
  TransactionInstruction,
} from '@solana/web3.js';
import { getBuilderFactory } from './getBuilderFactory';

describe('Sol Transaction', () => {
  const coin = coins.get('tsol');

  describe('toJson should', () => {
    it('throw empty transaction', () => {
      const tx = new Transaction(coin);
      assert.throws(() => tx.toJson(), /Empty transaction/);
      assert.throws(() => tx.toBroadcastFormat(), /Empty transaction/);
    });
    it('throw for toJson of empty tx', () => {
      const tx = new Transaction(coin);
      should(() => tx.toJson()).throwError('Empty transaction');
      tx.solTransaction = new SolTransaction();
      tx.solTransaction.recentBlockhash = testData.blockHashes.validBlockHashes[0];
      should(() => tx.toJson()).throwError('Invalid transaction, transaction type not supported: undefined');
    });

    it('succeed for a unsigned transfer tx', () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE);
      tx.signature.should.be.empty();
      const txJson = tx.toJson();
      txJson.should.have.properties(['id', 'feePayer', 'nonce', 'numSignatures', 'instructionsData']);
      txJson.id?.should.equal(undefined);
      txJson.feePayer?.should.equal('5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe');
      txJson.nonce.should.equal('GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi');
      txJson.numSignatures.should.equal(0);
      txJson.instructionsData.length.should.equal(3);
      txJson.lamportsPerSignature?.should.be.undefined();
      txJson.instructionsData.should.deepEqual([
        {
          type: 'NonceAdvance',
          params: {
            walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
          },
        },
        {
          type: 'Memo',
          params: {
            memo: 'test memo',
          },
        },
      ]);
    });

    it('succeed for a multi transfer tx', () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.MULTI_TRANSFER_SIGNED);
      const txJson = tx.toJson();
      txJson.should.have.properties(['id', 'feePayer', 'nonce', 'numSignatures', 'instructionsData']);
      txJson.id?.should.equal(
        'TPVcc18CYxPnM3eRgQhdb6V6ZLa34Dv3dU7MtvKPuy5ZPKLM1uZPFFEmF2m184PTWKRZ1Uq6NKFZWwr2krKk63f'
      );
      tx.signature.should.deepEqual([
        'TPVcc18CYxPnM3eRgQhdb6V6ZLa34Dv3dU7MtvKPuy5ZPKLM1uZPFFEmF2m184PTWKRZ1Uq6NKFZWwr2krKk63f',
      ]);
      txJson.feePayer?.should.equal('5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe');
      txJson.nonce.should.equal('GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi');
      txJson.numSignatures.should.equal(1);
      txJson.lamportsPerSignature?.should.be.undefined();
      txJson.instructionsData.length.should.equal(8);
      txJson.instructionsData.should.deepEqual([
        {
          type: 'NonceAdvance',
          params: {
            walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: '6B55XMiaS6tUZw5Tt3G1RaXAqdrvN38yXVDJmWvKLkiM',
            amount: '300000',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: 'C1UjpxcXNBpp1UyvYsuNBNZ5Da1G1i49g3yTvC23Ny7e',
            amount: '300000',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: 'CpUYXh9xXoWfkBVaBQRZ8nAgDbT16GZeQdqveeBS1hmk',
            amount: '300000',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: '64s6NjmEokdhicHEd432X5Ut2EDfDmVqdvGh4rASn1gd',
            amount: '300000',
          },
        },
        {
          type: 'Transfer',
          params: {
            fromAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            toAddress: '6nXxL2jMSdkgfHm13Twvn1gzRAPdrWnWLfu89PJL3Aqe',
            amount: '300000',
          },
        },
        {
          type: 'Memo',
          params: {
            memo: 'test memo',
          },
        },
      ]);
    });
  });

  describe('sign should', () => {
    it('fail if the tx doesnt have nonce', async () => {
      const tx = new Transaction(coin);
      tx.solTransaction = new SolTransaction();
      tx.solTransaction.feePayer = new PublicKey(testData.authAccount.pub);
      const kp = new KeyPair({ prv: testData.prvKeys.prvKey1.base58 });
      await tx.sign(kp).should.be.rejectedWith('Nonce is required before signing');
    });

    it('fail if the tx doesnt have feePayer', async () => {
      const tx = new Transaction(coin);
      const kp = new KeyPair({ prv: testData.prvKeys.prvKey1.base58 });
      tx.solTransaction = new SolTransaction();
      tx.solTransaction.recentBlockhash = testData.blockHashes.validBlockHashes[0];
      await tx.sign(kp).should.be.rejectedWith('feePayer is required before signing');
    });

    it('fail if the KeyPair is not the right one', async () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      const keypair = new KeyPair({ prv: testData.prvKeys.prvKey1.base58 });
      await tx.sign(keypair).should.be.rejectedWith('unknown signer: CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S');
    });

    it('fail if the KeyPair doesnt have a prv key', async () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      const keypair = new KeyPair({ pub: testData.pubKeys.validPubKeys[0] });
      await tx.sign(keypair).should.be.rejectedWith('Missing private key');
    });

    it('succeed to sign with 1 KeyPair', async () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      const keypair = new KeyPair({ prv: testData.accountWithSeed.privateKey.base58 });
      await tx.sign(keypair).should.be.fulfilled();
      should.equal(tx.toBroadcastFormat(), testData.RAW_TX_SIGNED);
    });

    it('succeed when try to sign with the same keyPair multiple times ', async () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      const keypair = new KeyPair({ prv: testData.accountWithSeed.privateKey.base58 });
      await tx.sign([keypair, keypair, keypair, keypair]).should.be.fulfilled();
      should.equal(tx.toBroadcastFormat(), testData.RAW_TX_SIGNED);
    });

    it('succeed when try to sign with a keyPair that already signed', async () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_SIGNED);
      const keypair = new KeyPair({ prv: testData.accountWithSeed.privateKey.base58 });
      await tx.sign(keypair).should.be.fulfilled();
      should.equal(tx.toBroadcastFormat(), testData.RAW_TX_SIGNED);
    });
  });

  describe('addFeePayerSignature should', () => {
    it('fill the signature slot of the fee payer (account 0) of a legacy transaction', () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);

      // accountWithSeed is the fee payer of RAW_TX_UNSIGNED; take its real signature from the signed fixture
      const signed = SolTransaction.from(Buffer.from(testData.RAW_TX_SIGNED, 'base64'));
      const feePayerSignature = signed.signatures[0].signature as Buffer;
      should.exist(feePayerSignature);

      tx.addFeePayerSignature({ pub: testData.accountWithSeed.publicKey }, feePayerSignature);
      should.equal(tx.toBroadcastFormat(), testData.RAW_TX_SIGNED);
    });

    it('fail for a key that is not account 0', () => {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      should(() => tx.addFeePayerSignature({ pub: testData.authAccount.pub }, Buffer.alloc(64))).throwError(
        /account 0 of the message/
      );
    });

    it('fail on an unbuilt transaction', () => {
      const tx = new Transaction(coin);
      should(() => tx.addFeePayerSignature({ pub: testData.authAccount.pub }, Buffer.alloc(64))).throwError(
        'Fee payer signature requires a built transaction'
      );
    });
  });

  describe('transaction parsing', function () {
    it('fromRawTransaction and toBroadcastFormat', async function () {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      should.equal(tx.toBroadcastFormat(), testData.RAW_TX_UNSIGNED);
    });

    it('fromRawTransaction, sign and toBroadcastFormat ', async function () {
      const tx = new Transaction(coin);
      tx.fromRawTransaction(testData.RAW_TX_UNSIGNED);
      const keypair = new KeyPair({ prv: testData.accountWithSeed.privateKey.base58 });
      await tx.sign(keypair);
      should.equal(tx.toBroadcastFormat(), testData.RAW_TX_SIGNED);
    });
  });

  describe('explain transaction', function () {
    const factory = getBuilderFactory('tsol');
    const blockHash = testData.blockHashes.validBlockHashes[0];
    const sender = testData.authAccount.pub;
    const address = testData.addresses.validAddresses[0];
    const amount = '10000';
    const wallet = new KeyPair(testData.authAccount).getKeys();
    const stakeAccount = new KeyPair(testData.stakeAccount).getKeys();
    const validator = testData.validator;

    it('should explain single transfer transaction', async function () {
      const tx = await factory
        .getTransferBuilder()
        .nonce(blockHash)
        .sender(sender)
        .send({ address, amount })
        .fee({ amount: 5000 })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain single transfer with durable nonce transaction', async function () {
      const tx = await factory
        .getTransferBuilder()
        .nonce(blockHash, { walletNonceAddress: testData.nonceAccount.pub, authWalletAddress: sender })
        .sender(sender)
        .send({ address, amount })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '0',
          feeRate: undefined,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: {
          authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain multi transfer with durable nonce and memo transaction', async function () {
      const tx = await factory
        .getTransferBuilder()
        .nonce(blockHash, { walletNonceAddress: testData.nonceAccount.pub, authWalletAddress: sender })
        .sender(sender)
        .memo('memo text')
        .send({ address, amount })
        .send({ address: testData.addresses.validAddresses[1], amount })
        .send({ address: testData.addresses.validAddresses[2], amount })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '30000',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
          },
          {
            address: 'Azz9EmNuhtjoYrhWvidWx1Hfd14SNBsYyzXhA9Tnoca8',
            amount: '10000',
          },
          {
            address: '2n2xqWM9Z18LqxfJzkNrMMFWiDUFYA2k6WSgSnf6EnJs',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
          {
            address: sender,
            value: '10000',
          },
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '0',
          feeRate: undefined,
        },
        memo: 'memo text',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: {
          authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain signed transfer transaction', async function () {
      const tx = await factory
        .getTransferBuilder()
        .fee({ amount: 5000 })
        .nonce(blockHash)
        .sender(sender)
        .send({ address, amount })
        .build();
      await (tx as Transaction).sign(new KeyPair({ prv: testData.authAccount.prv }));

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: tx.id,
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain wallet init transaction', async function () {
      const tx = await factory
        .getWalletInitializationBuilder()
        .fee({ amount: 5000 })
        .sender(sender)
        .nonce(blockHash)
        .address(testData.addresses.validAddresses[1])
        .amount(amount)
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'WalletInitialization',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: 'Azz9EmNuhtjoYrhWvidWx1Hfd14SNBsYyzXhA9Tnoca8',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '10000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain wallet init with durable nonce and memo transaction', async function () {
      const tx = await factory
        .getWalletInitializationBuilder()
        .sender(sender)
        .nonce(blockHash, { walletNonceAddress: testData.nonceAccount.pub, authWalletAddress: sender })
        .memo('memo text')
        .address(testData.addresses.validAddresses[1])
        .amount(amount)
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'WalletInitialization',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: 'Azz9EmNuhtjoYrhWvidWx1Hfd14SNBsYyzXhA9Tnoca8',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '0',
          feeRate: undefined,
        },
        memo: 'memo text',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: {
          authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain signed wallet init transaction', async function () {
      const tx = await factory
        .getWalletInitializationBuilder()
        .fee({ amount: 5000 })
        .sender(sender)
        .nonce(blockHash)
        .address(testData.addresses.validAddresses[1])
        .amount(amount)
        .build();
      await (tx as Transaction).sign(new KeyPair({ prv: testData.authAccount.prv }));

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: tx.id,
        type: 'WalletInitialization',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: 'Azz9EmNuhtjoYrhWvidWx1Hfd14SNBsYyzXhA9Tnoca8',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '10000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain create ATA transaction with tokenEnablements field', async function () {
      const tx = await factory
        .getAtaInitializationBuilder()
        .fee({ amount: 5000 })
        .sender(sender)
        .nonce(blockHash)
        .mint('tsol:usdc')
        .rentExemptAmount(amount)
        .build();

      const explainedTransaction = tx.explainTransaction();

      // Verify the tokenEnablements field exists and contains the correct data
      explainedTransaction.should.have.property('tokenEnablements');
      explainedTransaction.tokenEnablements.should.be.an.Array();
      explainedTransaction.tokenEnablements.length.should.equal(1);
      explainedTransaction.tokenEnablements[0].should.have.properties(['address', 'tokenName', 'tokenAddress']);
      explainedTransaction.tokenEnablements[0].tokenName.should.equal('tsol:usdc');

      // Verify displayOrder includes tokenEnablements
      explainedTransaction.displayOrder.should.containEql('tokenEnablements');

      // Verify other important fields
      explainedTransaction.id.should.equal('UNAVAILABLE');
      explainedTransaction.type.should.equal('AssociatedTokenAccountInitialization');
      explainedTransaction.outputs.should.be.an.Array().and.be.empty();
      explainedTransaction.fee.fee.should.equal('15000');
      explainedTransaction.fee.feeRate.should.equal(5000);
      explainedTransaction.blockhash.should.equal('5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen');
      should.not.exist(explainedTransaction.durableNonce);
    });

    it('should explain multiple token enablements in a transaction', async function () {
      // Create a transaction with multiple token enablements
      const txBuilder = factory.getAtaInitializationBuilder();
      txBuilder.nonce(blockHash);
      txBuilder.sender(sender);
      txBuilder.enableToken({
        ownerAddress: sender,
        tokenName: 'tsol:usdc',
        ataAddress: 'DfGJHsrY7RchVwPfigT4T3Wkc4zGq1kkbWzNaVQrDE4w',
      });
      txBuilder.enableToken({
        ownerAddress: sender,
        tokenName: 'tsol:ray',
        ataAddress: 'GHhhPAuh5PdyeCM4zHPT7jz3jAGrXTPQu6mUMTtZ8TTf',
      });
      txBuilder.rentExemptAmount(amount);
      txBuilder.fee({ amount: 5000 });

      const tx = await txBuilder.build();
      const explainedTransaction = tx.explainTransaction();

      // Verify the tokenEnablements field contains multiple entries
      explainedTransaction.should.have.property('tokenEnablements');
      explainedTransaction.tokenEnablements.should.be.an.Array();
      explainedTransaction.tokenEnablements.length.should.equal(2);

      // Check the first token enablement
      explainedTransaction.tokenEnablements[0].should.have.properties(['address', 'tokenName', 'tokenAddress']);
      explainedTransaction.tokenEnablements[0].tokenName.should.equal('tsol:usdc');

      // Check the second token enablement
      explainedTransaction.tokenEnablements[1].should.have.properties(['address', 'tokenName', 'tokenAddress']);
      explainedTransaction.tokenEnablements[1].tokenName.should.equal('tsol:ray');

      // Verify outputs is empty (since token enablements are no longer added to outputs)
      explainedTransaction.outputs.should.be.an.Array();
      explainedTransaction.outputs.should.be.empty();

      // Display order should include tokenEnablements
      explainedTransaction.displayOrder.should.containEql('tokenEnablements');
    });

    it('should activate builder ', async function () {
      const tx = await factory
        .getStakingActivateBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .amount(amount)
        .validator(validator.pub)
        .fee({ amount: 5000 })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'StakingActivate',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: '7dRuGFbU2y2kijP6o1LYNzVyz4yf13MooqoionCzv5Za',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '10000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should deactivate builder ', async function () {
      const recentBlockHash = 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi';
      const tx = await factory
        .getStakingDeactivateBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .stakingAddress(stakeAccount.pub)
        .nonce(recentBlockHash)
        .fee({ amount: 5000 })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'StakingDeactivate',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [],
        inputs: [],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain withdraw transaction ', async function () {
      const recentBlockHash = 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi';
      const tx = await factory
        .getStakingWithdrawBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .amount(amount)
        .nonce(recentBlockHash)
        .fee({ amount: 5000 })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'StakingWithdraw',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: stakeAccount.pub,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain withdraw transaction with memo and durable nonce ', async function () {
      const tx = await factory
        .getStakingWithdrawBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .amount(amount)
        .nonce(blockHash, { walletNonceAddress: testData.nonceAccount.pub, authWalletAddress: sender })
        .memo('memo text')
        .fee({ amount: 5000 })
        .build();
      tx.signablePayload;

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'StakingWithdraw',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '10000',
        outputs: [
          {
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            amount: '10000',
          },
        ],
        inputs: [
          {
            address: stakeAccount.pub,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'memo text',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: {
          walletNonceAddress: testData.nonceAccount.pub,
          authWalletAddress: sender,
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain the withdraw destination instead of the withdraw authority', function () {
      const destination = testData.authAccount2.pub;
      const withdrawInstructions = StakeProgram.withdraw({
        stakePubkey: new PublicKey(stakeAccount.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
        toPubkey: new PublicKey(destination),
        lamports: Number(amount),
      }).instructions;

      const rawTx = new SolTransaction().add(...withdrawInstructions);
      rawTx.feePayer = new PublicKey(wallet.pub);
      rawTx.recentBlockhash = blockHash;

      const tx = new Transaction(coins.get('sol'));
      tx.fromRawTransaction(
        rawTx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
      );

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.type.should.equal('StakingWithdraw');
      explainedTransaction.inputs?.should.deepEqual([{ address: stakeAccount.pub, value: amount }]);
      explainedTransaction.outputs.should.deepEqual([{ address: destination, amount }]);
      explainedTransaction.outputAmount.should.equal(amount);
    });

    // A staking withdraw is only explained if every instruction in it is accounted for. These
    // shapes are typed StakingWithdraw by getTransactionType (a present Deactivate, or a
    // PrepareForRevoke memo, bypasses the Send shortcut), so they must not be explained with the
    // extra instructions missing from the outputs.
    const expectWithdrawRiderRejected = (instructions: TransactionInstruction[], coin: string) => {
      const rawTx = new SolTransaction().add(...instructions);
      rawTx.feePayer = new PublicKey(wallet.pub);
      rawTx.recentBlockhash = blockHash;
      // getTransactionType still classifies the transaction as a staking withdraw, so it must be
      // rejected rather than explained with the rider instruction missing from the outputs.
      getTransactionType(rawTx).should.equal(TransactionType.StakingWithdraw);
      should(() =>
        new Transaction(coins.get(coin)).fromRawTransaction(
          rawTx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
        )
      ).throwError(/Invalid withdraw stake transaction, instruction type not supported/);
    };
    const withdrawInstructions = () =>
      StakeProgram.withdraw({
        stakePubkey: new PublicKey(stakeAccount.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
        toPubkey: new PublicKey(wallet.pub),
        lamports: Number(amount),
      }).instructions;
    const deactivateInstructions = () =>
      StakeProgram.deactivate({
        stakePubkey: new PublicKey(stakeAccount.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
      }).instructions;
    const transferToDestination = () =>
      SystemProgram.transfer({
        fromPubkey: new PublicKey(wallet.pub),
        toPubkey: new PublicKey(testData.authAccount2.pub),
        lamports: Number(amount),
      });
    const memoInstruction = (memo: string) =>
      new TransactionInstruction({ keys: [], programId: new PublicKey(MEMO_PROGRAM_PK), data: Buffer.from(memo) });

    it('should reject a withdraw tx hiding a system transfer behind a deactivate instruction', () => {
      expectWithdrawRiderRejected(
        [...withdrawInstructions(), ...deactivateInstructions(), transferToDestination()],
        'sol'
      );
    });

    it('should not treat a withdraw with a transfer rider behind a bare PrepareForRevoke memo as a clean staking withdraw (typed Send, explain fails closed)', () => {
      const rawTx = new SolTransaction().add(
        ...withdrawInstructions(),
        transferToDestination(),
        memoInstruction('PrepareForRevoke')
      );
      rawTx.feePayer = new PublicKey(wallet.pub);
      rawTx.recentBlockhash = blockHash;
      // A bare memo no longer bypasses the Send classification; only a well-formed Marinade unstake does.
      getTransactionType(rawTx).should.equal(TransactionType.Send);
      should(() =>
        new Transaction(coins.get('sol')).fromRawTransaction(
          rawTx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
        )
      ).throwError('Invalid transaction, instruction type not supported: Withdraw');
    });

    it('should reject a withdraw tx carrying a non-transfer rider instruction', () => {
      expectWithdrawRiderRejected([...withdrawInstructions(), ...deactivateInstructions()], 'sol');
    });

    it('should reject the same withdraw-with-transfer shape on the tsol path', () => {
      // tsol explains through WASM, but the withdraw instruction params are parsed by the same
      // code first, so the rider is rejected there instead of being dropped from the outputs.
      expectWithdrawRiderRejected(
        [...withdrawInstructions(), ...deactivateInstructions(), transferToDestination()],
        'tsol'
      );
    });

    it('should explain the withdraw destination on the tsol (WASM) path', function () {
      const destination = testData.authAccount2.pub;
      const withdrawInstructions = StakeProgram.withdraw({
        stakePubkey: new PublicKey(stakeAccount.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
        toPubkey: new PublicKey(destination),
        lamports: Number(amount),
      }).instructions;

      const rawTx = new SolTransaction().add(...withdrawInstructions);
      rawTx.feePayer = new PublicKey(wallet.pub);
      rawTx.recentBlockhash = blockHash;

      const tx = new Transaction(coins.get('tsol'));
      tx.fromRawTransaction(
        rawTx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
      );

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.type.should.equal('StakingWithdraw');
      explainedTransaction.inputs?.should.deepEqual([{ address: stakeAccount.pub, value: amount }]);
      explainedTransaction.outputs.should.deepEqual([{ address: destination, amount }]);
      explainedTransaction.outputAmount.should.equal(amount);
    });

    it('should keep explaining a self-withdraw to the authority on the tsol (WASM) path', function () {
      const withdrawInstructions = StakeProgram.withdraw({
        stakePubkey: new PublicKey(stakeAccount.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
        toPubkey: new PublicKey(wallet.pub),
        lamports: Number(amount),
      }).instructions;

      const rawTx = new SolTransaction().add(...withdrawInstructions);
      rawTx.feePayer = new PublicKey(wallet.pub);
      rawTx.recentBlockhash = blockHash;

      const tx = new Transaction(coins.get('tsol'));
      tx.fromRawTransaction(
        rawTx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
      );

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.outputs.should.deepEqual([{ address: wallet.pub, amount }]);
    });

    it('should explain a withdraw whose destination also signs as the fee payer on the tsol (WASM) path', function () {
      const destination = testData.authAccount2.pub;
      const withdrawInstructions = StakeProgram.withdraw({
        stakePubkey: new PublicKey(stakeAccount.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
        toPubkey: new PublicKey(destination),
        lamports: Number(amount),
      }).instructions;

      // The destination is the fee payer, so it signs the transaction and is flagged as a signer on the
      // withdraw instruction too, ahead of the withdraw authority in the account order.
      const rawTx = new SolTransaction().add(...withdrawInstructions);
      rawTx.feePayer = new PublicKey(destination);
      rawTx.recentBlockhash = blockHash;

      const tx = new Transaction(coins.get('tsol'));
      tx.fromRawTransaction(
        rawTx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
      );

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.type.should.equal('StakingWithdraw');
      explainedTransaction.outputs.should.deepEqual([{ address: destination, amount }]);
    });

    it('should explain single token transfer transaction', async function () {
      const tx = await factory
        .getTokenTransferBuilder()
        .nonce(blockHash)
        .sender(sender)
        .send({ address, amount, tokenName: 'tsol:usdc' })
        .fee({ amount: 5000 })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
            tokenName: 'tsol:usdc',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain single token transfer transaction with optional params', async function () {
      const tx = await factory
        .getTokenTransferBuilder()
        .nonce(blockHash)
        .sender(sender)
        .send({
          address,
          amount,
          tokenName: 'tsol:ams',
          tokenAddress: 'F4uLeXioFz3hw13MposuwaQbMcZbCjqvEGPPeRRB1Byf',
          programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
          decimalPlaces: 9,
        })
        .fee({ amount: 5000 })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
            // WASM path resolves token name via @bitgo/statics; this mint is not registered,
            // so the raw mint address is returned instead of the human-readable name.
            tokenName: 'F4uLeXioFz3hw13MposuwaQbMcZbCjqvEGPPeRRB1Byf',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: undefined,
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain multi token transfer with durable nonce and memo transaction', async function () {
      const tx = await factory
        .getTokenTransferBuilder()
        .nonce(blockHash, { walletNonceAddress: testData.nonceAccount.pub, authWalletAddress: sender })
        .sender(sender)
        .memo('memo text')
        .send({ address, amount, tokenName: 'tsol:usdc' })
        .send({ address: testData.addresses.validAddresses[1], amount, tokenName: 'tsol:usdc' })
        .send({ address: testData.addresses.validAddresses[2], amount, tokenName: 'tsol:usdc' })
        .build();

      const explainedTransaction = tx.explainTransaction();
      explainedTransaction.should.deepEqual({
        displayOrder: [
          'id',
          'type',
          'blockhash',
          'durableNonce',
          'outputAmount',
          'changeAmount',
          'outputs',
          'changeOutputs',
          'tokenEnablements',
          'fee',
          'memo',
        ],
        id: 'UNAVAILABLE',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [
          {
            address: 'DesU7XscZjng8yj5VX6AZsk3hWSW4sQ3rTG2LuyQ2P4H',
            amount: '10000',
            tokenName: 'tsol:usdc',
          },
          {
            address: 'Azz9EmNuhtjoYrhWvidWx1Hfd14SNBsYyzXhA9Tnoca8',
            amount: '10000',
            tokenName: 'tsol:usdc',
          },
          {
            address: '2n2xqWM9Z18LqxfJzkNrMMFWiDUFYA2k6WSgSnf6EnJs',
            amount: '10000',
            tokenName: 'tsol:usdc',
          },
        ],
        inputs: [
          {
            address: sender,
            value: '10000',
          },
          {
            address: sender,
            value: '10000',
          },
          {
            address: sender,
            value: '10000',
          },
        ],
        feePayer: sender,
        fee: {
          fee: '0',
          feeRate: undefined,
        },
        memo: 'memo text',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: {
          authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });
  });

  describe('StakingAuthorize explainTransaction (raw AuthorizeChecked message path)', () => {
    const solCoin = coins.get('sol');
    const wallet = new KeyPair(testData.authAccount).getKeys();
    const stakeAccount = new KeyPair(testData.stakeAccount).getKeys();
    const newWithdrawKey = new KeyPair(testData.authAccount2).getKeys();
    const custodian = new KeyPair(testData.splitStakeAccount).getKeys();
    const nonceAccount = new KeyPair(testData.nonceAccount).getKeys();
    const blockHash = testData.blockHashes.validBlockHashes[0];

    const authorizeChecked = (newAuthority: string, type: 'Staker' | 'Withdrawer') =>
      new TransactionInstruction({
        programId: StakeProgram.programId,
        keys: [
          { pubkey: new PublicKey(stakeAccount.pub), isSigner: false, isWritable: true },
          { pubkey: SYSVAR_CLOCK_PUBKEY, isSigner: false, isWritable: false },
          { pubkey: new PublicKey(wallet.pub), isSigner: true, isWritable: false },
          { pubkey: new PublicKey(newAuthority), isSigner: true, isWritable: false },
          { pubkey: new PublicKey(custodian.pub), isSigner: true, isWritable: false },
        ],
        data: Buffer.from(type === 'Withdrawer' ? '0a00000001000000' : '0a00000000000000', 'hex'),
      });

    const buildRawMsg = (instructions: TransactionInstruction[]) => {
      const solTx = new SolTransaction();
      solTx.recentBlockhash = blockHash;
      solTx.feePayer = new PublicKey(wallet.pub);
      solTx.add(
        SystemProgram.nonceAdvance({
          noncePubkey: new PublicKey(nonceAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
        })
      );
      instructions.forEach((instruction) => solTx.add(instruction));
      const tx = new Transaction(solCoin);
      tx.fromRawTransaction(
        solTx.serialize({ verifySignatures: false, requireAllSignatures: false }).toString('base64')
      );
      return tx;
    };

    it('should report the Withdrawer change when the Staker change comes first', () => {
      const explained = buildRawMsg([
        authorizeChecked(custodian.pub, 'Staker'),
        authorizeChecked(newWithdrawKey.pub, 'Withdrawer'),
      ]).explainTransaction();

      should.exist(explained.stakingAuthorize);
      explained.stakingAuthorize!.stakingAddress.should.equal(stakeAccount.pub);
      explained.stakingAuthorize!.oldWithdrawAddress.should.equal(wallet.pub);
      explained.stakingAuthorize!.newWithdrawAddress.should.equal(newWithdrawKey.pub);
    });

    it('should report the Withdrawer change when the Staker change comes second', () => {
      const explained = buildRawMsg([
        authorizeChecked(newWithdrawKey.pub, 'Withdrawer'),
        authorizeChecked(custodian.pub, 'Staker'),
      ]).explainTransaction();

      explained.stakingAuthorize!.newWithdrawAddress.should.equal(newWithdrawKey.pub);
    });

    it('should leave withdraw fields empty for a staker-only raw message', () => {
      const explained = buildRawMsg([authorizeChecked(newWithdrawKey.pub, 'Staker')]).explainTransaction();

      explained.stakingAuthorize!.newWithdrawAddress.should.equal('');
      explained.stakingAuthorize!.oldWithdrawAddress.should.equal('');
      explained.stakingAuthorize!.newStakingAuthorityAddress!.should.equal(newWithdrawKey.pub);
    });

    it('should decode the authority type into toJson for a two-instruction raw message', () => {
      const txJson = buildRawMsg([
        authorizeChecked(custodian.pub, 'Staker'),
        authorizeChecked(newWithdrawKey.pub, 'Withdrawer'),
      ]).toJson();

      txJson.instructionsData.length.should.equal(3);
      (txJson.instructionsData[1].params as { authorizeType: string }).authorizeType.should.equal('Staker');
      (txJson.instructionsData[2].params as { authorizeType: string }).authorizeType.should.equal('Withdrawer');
    });
  });

  describe('StakingAuthorize explainTransaction (non-WASM path)', () => {
    const solCoin = coins.get('sol');
    const factory = getBuilderFactory('sol');
    const wallet = new KeyPair(testData.authAccount).getKeys();
    const stakeAccount = new KeyPair(testData.stakeAccount).getKeys();
    const newWithdrawKey = new KeyPair(testData.authAccount2).getKeys();
    const blockHash = testData.blockHashes.validBlockHashes[0];

    it('should populate stakingAuthorize with Withdrawer fields from a standard two-instruction authorize tx', async () => {
      const tx = await factory
        .getStakingAuthorizeBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .newAuthorizedAddress(newWithdrawKey.pub)
        .oldAuthorizedAddress(wallet.pub)
        .fee({ amount: 5000 })
        .build();

      const rawTxBase64 = tx.toBroadcastFormat();
      const solTx = new Transaction(solCoin);
      solTx.fromRawTransaction(rawTxBase64);
      const explained = solTx.explainTransaction();

      should.exist(explained.stakingAuthorize);
      explained.stakingAuthorize!.stakingAddress.should.equal(stakeAccount.pub);
      explained.stakingAuthorize!.oldWithdrawAddress.should.equal(wallet.pub);
      explained.stakingAuthorize!.newWithdrawAddress.should.equal(newWithdrawKey.pub);
    });

    it('should leave withdraw fields empty for a staker-only authorize tx', async () => {
      const tx = await factory
        .getStakingAuthorizeBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .newAuthorizedAddress(newWithdrawKey.pub)
        .oldAuthorizedAddress(wallet.pub)
        .fee({ amount: 5000 })
        .build();

      const full = SolTransaction.from(Buffer.from(tx.toBroadcastFormat(), 'base64'));
      const stakerOnly = new SolTransaction();
      stakerOnly.recentBlockhash = full.recentBlockhash;
      stakerOnly.feePayer = full.feePayer;
      stakerOnly.add(full.instructions[0]);

      const solTx = new Transaction(solCoin);
      solTx.fromRawTransaction(
        stakerOnly.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64')
      );
      const explained = solTx.explainTransaction();

      should.exist(explained.stakingAuthorize);
      explained.stakingAuthorize!.oldWithdrawAddress.should.equal('');
      explained.stakingAuthorize!.newWithdrawAddress.should.equal('');
      explained.stakingAuthorize!.oldStakingAuthorityAddress!.should.equal(wallet.pub);
      explained.stakingAuthorize!.newStakingAuthorityAddress!.should.equal(newWithdrawKey.pub);
    });
  });
});
