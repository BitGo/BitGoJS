import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { BitGoAPI } from '@bitgo/sdk-api';
import { Starknet } from '../../src/index';
import { IWallet } from '@bitgo/sdk-core';
import { coins } from '@bitgo/statics';
import { TransactionBuilderFactory } from '../../src/lib/transactionBuilderFactory';
import { Transaction } from '../../src/lib/transaction';

import * as testData from '../resources/starknet';
import should from 'should';
import { getAddressFromPublicKey } from '../../src/lib/utils';

describe('Starknet', function () {
  let bitgo: TestBitGoAPI;
  let basecoin;

  before(async function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'test' });
    bitgo.safeRegister('starknet', Starknet.createInstance);
    bitgo.safeRegister('tstarknet', Starknet.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('starknet');
  });

  it('should return the right info', function () {
    const starknet = bitgo.coin('starknet');
    const tstarknet = bitgo.coin('tstarknet');

    starknet.getChain().should.equal('starknet');
    starknet.getFamily().should.equal('starknet');
    starknet.getFullName().should.equal('Starknet');
    starknet.getBaseFactor().should.equal(1e18);
    starknet.supportsTss().should.equal(true);

    tstarknet.getChain().should.equal('tstarknet');
    tstarknet.getFamily().should.equal('starknet');
    tstarknet.getFullName().should.equal('Testnet Starknet');
    tstarknet.getBaseFactor().should.equal(1e18);
    tstarknet.supportsTss().should.equal(true);
  });

  describe('Address validation', () => {
    it('should validate a correct Starknet address', function () {
      basecoin.isValidAddress(testData.Accounts.account1.address).should.equal(true);
    });

    it('should validate a second correct address', function () {
      basecoin.isValidAddress(testData.Accounts.account2.address).should.equal(true);
    });

    it('should reject an obviously invalid address', function () {
      basecoin.isValidAddress('not_an_address').should.equal(false);
    });

    it('should reject an empty address', function () {
      basecoin.isValidAddress('').should.equal(false);
    });
  });

  describe('Address derivation', () => {
    it('should derive correct address from public key for account1', function () {
      const derived = getAddressFromPublicKey(testData.Accounts.account1.publicKey);
      derived.should.equal(testData.Accounts.account1.address);
    });

    it('should derive correct address from public key for account2', function () {
      const derived = getAddressFromPublicKey(testData.Accounts.account2.publicKey);
      derived.should.equal(testData.Accounts.account2.address);
    });

    it('should derive correct address from public key for account3', function () {
      const derived = getAddressFromPublicKey(testData.Accounts.account3.publicKey);
      derived.should.equal(testData.Accounts.account3.address);
    });
  });

  describe('Public key validation', () => {
    it('should validate a correct uncompressed public key', function () {
      basecoin.isValidPub(testData.Accounts.account1.publicKey).should.equal(true);
    });

    it('should reject an invalid public key', function () {
      basecoin.isValidPub('invalid-public-key').should.equal(false);
    });
  });

  describe('MPC support', () => {
    it('should support TSS', function () {
      basecoin.supportsTss().should.equal(true);
    });

    it('should return ECDSA as MPC algorithm', function () {
      basecoin.getMPCAlgorithm().should.equal('ecdsa');
    });

    it('should identify as pre-hashed signable', function () {
      basecoin.isSignablePreHashed({} as any).should.equal(true);
    });
  });

  describe('Key pair generation', () => {
    it('should generate a key pair', function () {
      const keyPair = basecoin.generateKeyPair();
      should.exist(keyPair.pub);
      should.exist(keyPair.prv);
    });

    it('should generate different key pairs each time', function () {
      const kp1 = basecoin.generateKeyPair();
      const kp2 = basecoin.generateKeyPair();
      kp1.pub.should.not.equal(kp2.pub);
    });
  });

  describe('verifyTransaction', () => {
    it('should return true when txHex is a 0x-prefixed signableHex (deploy_account, no recipients)', async function () {
      // During TSS ECDSA signing, sdk-core passes signableHex (0x-prefixed transaction hash)
      // as txHex. It cannot be decoded as internal JSON hex, so verification must short-circuit.
      const result = await basecoin.verifyTransaction({
        txParams: { recipients: [] },
        txPrebuild: { txHex: '0xdeadbeefcafe1234567890abcdef' },
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    it('should return true when txHex is a 0x-prefixed signableHex (transfer with recipients)', async function () {
      // Same signing path for transfers — signableHex is 0x-prefixed, full verification
      // is already done in prebuildAndSignTransaction with serializedTxHex.
      const result = await basecoin.verifyTransaction({
        txParams: { recipients: [{ address: '0xabc', amount: '1000' }] },
        txPrebuild: { txHex: '0xdeadbeefcafe1234567890abcdef' },
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    it('should return true when txHex is a 64-character unprefixed signableHex', async function () {
      const result = await basecoin.verifyTransaction({
        txParams: { recipients: [] },
        txPrebuild: { txHex: 'deadbeefcafe1234567890abcdefdeadbeefcafe1234567890abcdef12345678' },
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    it('should return true when txHex is absent', async function () {
      const result = await basecoin.verifyTransaction({
        txParams: { recipients: [] },
        txPrebuild: {},
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    describe('bulk transactions', () => {
      const wallet = {} as unknown as IWallet;
      const recipient1 = { address: testData.Accounts.account2.address, amount: '1000000000000000000' };
      const recipient2 = { address: testData.Accounts.account3.address, amount: '2000000000000000000' };

      const newBuilder = () =>
        new TransactionBuilderFactory(coins.get('starknet'))
          .getTransferBuilder()
          .sender(testData.Accounts.account1.address)
          .nonce('0x0')
          .chainId('0x534e5f4d41494e');

      const bulkTx = async () => (await newBuilder().recipients([recipient1, recipient2]).build()) as Transaction;

      it('should verify multiple recipients in a Starknet transaction', async function () {
        const tx = await bulkTx();

        const result = await basecoin.verifyTransaction({
          txParams: { recipients: [recipient1, recipient2] },
          txPrebuild: { txHex: tx.toInternalHex() },
          wallet,
        });
        result.should.equal(true);
      });

      it('should reject when the recipient count differs from the transaction outputs', async function () {
        const tx = await bulkTx();

        await basecoin
          .verifyTransaction({
            txParams: { recipients: [recipient1, recipient2, recipient2] },
            txPrebuild: { txHex: tx.toInternalHex() },
            wallet,
          })
          .should.be.rejectedWith(/Tx outputs does not match with expected txParams recipients/);
        await basecoin
          .verifyTransaction({
            txParams: { recipients: [recipient1] },
            txPrebuild: { txHex: tx.toInternalHex() },
            wallet,
          })
          .should.be.rejectedWith(/Tx outputs does not match with expected txParams recipients/);
      });

      it('should reject a wrong amount or address at any index', async function () {
        const tx = await bulkTx();
        const verify = (recipients: Array<{ address: string; amount: string }>) =>
          basecoin.verifyTransaction({ txParams: { recipients }, txPrebuild: { txHex: tx.toInternalHex() }, wallet });

        await verify([recipient1, { ...recipient2, amount: '2000000000000000001' }]).should.be.rejectedWith(
          /Tx output at index 1 does not match/
        );
        await verify([
          recipient1,
          { ...recipient2, address: testData.Accounts.account1.address },
        ]).should.be.rejectedWith(/Tx output at index 1 does not match/);
        await verify([{ ...recipient1, amount: '1' }, recipient2]).should.be.rejectedWith(
          /Tx output at index 0 does not match/
        );
      });

      it('should reject a batch that hides a non-transfer call', async function () {
        const tx = await bulkTx();
        const calls = tx.starknetTransactionData.calls;

        // The listed transfer matches the single expected recipient, but a second call would still execute.
        const hidden = testData.rawTxWithCalls(tx.toInternalHex(), [calls[0], testData.nonTransferCall]);
        await basecoin
          .verifyTransaction({ txParams: { recipients: [recipient1] }, txPrebuild: { txHex: hidden }, wallet })
          .should.be.rejectedWith(/native STRK transfer calls/);

        // Same, with the extra call only present in compiledCalldata, which is what gets signed and broadcast.
        const smuggled = testData.rawTxWithCalls(tx.toInternalHex(), [calls[0]], [calls[0], testData.nonTransferCall]);
        await basecoin
          .verifyTransaction({ txParams: { recipients: [recipient1] }, txPrebuild: { txHex: smuggled }, wallet })
          .should.be.rejectedWith(/compiledCalldata does not match/);
      });

      it('should reject a transfer on a token other than the native STRK', async function () {
        const tx = (await newBuilder()
          .receiverId(recipient1.address)
          .amount(recipient1.amount)
          .tokenContractAddress(testData.Accounts.account3.address)
          .build()) as Transaction;

        await basecoin
          .verifyTransaction({
            txParams: { recipients: [recipient1] },
            txPrebuild: { txHex: tx.toInternalHex() },
            wallet,
          })
          .should.be.rejectedWith(/does not transfer the native Starknet token/);
      });
    });
  });
});
