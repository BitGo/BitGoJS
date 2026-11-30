import * as AvaxpLib from '../../src/lib';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { AvaxP, TavaxP } from '../../src/';
import { randomBytes } from 'crypto';
import * as should from 'should';
import { BitGoAPI } from '@bitgo/sdk-api';
import { coins } from '@bitgo/statics';
import * as testData from '../resources/avaxp';
import { keychains } from '../resources/keychains';
import { Utils as KeyPairUtils } from '../../src/lib/utils';
import { KeyPair } from '../../src/lib';
import { Buffer as BufferAvax, BN } from 'avalanche';
import { SECPTransferOutput } from 'avalanche/dist/apis/platformvm';
import * as _ from 'lodash';

import { HalfSignedAccountTransaction, TransactionType } from '@bitgo/sdk-core';
import { IMPORT_P } from '../resources/tx/importP';
import {
  ADDVALIDATOR_SAMPLES,
  EXPORT_P_2_C,
  EXPORT_P_2_C_VERIFY,
  EXPORT_P_2_C_WITHOUT_CHANGEOUTPUT,
} from '../resources/avaxp';
import { IMPORT_C } from '../resources/tx/importC';
import { EXPORT_C } from '../resources/tx/exportC';
import assert from 'assert';

describe('Avaxp', function () {
  const coinName = 'avaxp';
  const tcoinName = 't' + coinName;
  let bitgo: TestBitGoAPI;
  let basecoin;
  let newTxPrebuild;
  let newTxParams;

  const txPrebuild = {
    txHex: testData.ADDVALIDATOR_SAMPLES.unsignedTxHex,
    txInfo: {},
  };

  const txParams = {
    recipients: [],
    type: 'AddValidator',
    stakingOptions: {
      startTime: testData.ADDVALIDATOR_SAMPLES.startTime,
      endTime: testData.ADDVALIDATOR_SAMPLES.endTime,
      nodeID: testData.ADDVALIDATOR_SAMPLES.nodeID,
      amount: testData.ADDVALIDATOR_SAMPLES.minValidatorStake,
      delegationFeeRate: testData.ADDVALIDATOR_SAMPLES.delegationFee,
    },
    locktime: 0,
  };

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, {
      env: 'mock',
    });
    bitgo.initializeTestVars();
    bitgo.safeRegister(coinName, AvaxP.createInstance);
    bitgo.safeRegister(tcoinName, TavaxP.createInstance);
    basecoin = bitgo.coin(tcoinName);
    newTxPrebuild = () => {
      return _.cloneDeep(txPrebuild);
    };
    newTxParams = () => {
      return _.cloneDeep(txParams);
    };
  });

  it('should instantiate the coin', function () {
    let localBasecoin = bitgo.coin(tcoinName);
    localBasecoin.should.be.an.instanceof(TavaxP);

    localBasecoin = bitgo.coin(coinName);
    localBasecoin.should.be.an.instanceof(AvaxP);
  });

  it('should return ' + tcoinName, function () {
    basecoin.getChain().should.equal(tcoinName);
  });

  it('should return full name', function () {
    basecoin.getFullName().should.equal('Testnet Avalanche P-Chain');
  });

  describe('Keypairs:', () => {
    it('should generate a keypair from random seed', function () {
      const keyPair = basecoin.generateKeyPair();
      keyPair.should.have.property('pub');
      keyPair.should.have.property('prv');
    });

    it('should generate a keypair from a seed', function () {
      const seedText = testData.SEED_ACCOUNT.seed;
      const seed = Buffer.from(seedText, 'hex');
      const keyPair = basecoin.generateKeyPair(seed);
      keyPair.pub.should.equal(testData.SEED_ACCOUNT.publicKey);
      keyPair.prv.should.equal(testData.SEED_ACCOUNT.privateKey);
    });

    it('should validate a public key', function () {
      const keyPair = basecoin.generateKeyPair();
      keyPair.should.have.property('pub');
      keyPair.should.have.property('prv');

      basecoin.isValidPub(keyPair.pub).should.equal(true);
    });

    it('should validate a private key', function () {
      const keyPair = basecoin.generateKeyPair();
      keyPair.should.have.property('pub');
      keyPair.should.have.property('prv');

      basecoin.isValidPrv(keyPair.prv).should.equal(true);
    });
  });

  describe('Sign Transaction', () => {
    const factory = new AvaxpLib.TransactionBuilderFactory(coins.get(tcoinName));

    it('build and sign a transaction in regular mode', async () => {
      const recoveryMode = false;
      const txBuilder = new AvaxpLib.TransactionBuilderFactory(coins.get(tcoinName))
        .getValidatorBuilder()
        .threshold(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.threshold)
        .locktime(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.locktime)
        .recoverMode(recoveryMode)
        .fromPubKey(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.bitgoAddresses)
        .startTime(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.startTime)
        .endTime(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.endTime)
        .stakeAmount(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.stakeAmount)
        .delegationFeeRate(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.delegationFeeRate)
        .nodeID(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.nodeId)
        .utxos(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.utxos);
      const tx = await txBuilder.build();

      let txHex = tx.toBroadcastFormat();
      txHex.should.equal(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.unsignedRawTxNonRecovery);

      const privateKey = recoveryMode
        ? testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.backupPrivateKey
        : testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.userPrivateKey;

      const params = {
        txPrebuild: {
          txHex: tx.toBroadcastFormat(),
        },
        prv: privateKey,
      };

      const halfSignedTransaction = await basecoin.signTransaction(params);
      txHex = (halfSignedTransaction as HalfSignedAccountTransaction)?.halfSigned?.txHex;
      txHex.should.equal(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.halfSignedRawTxNonRecovery);
    });
    it('build and sign a transaction in recovery mode', async () => {
      const recoveryMode = true;
      const txBuilder = new AvaxpLib.TransactionBuilderFactory(coins.get(tcoinName))
        .getValidatorBuilder()
        .threshold(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.threshold)
        .locktime(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.locktime)
        .recoverMode(recoveryMode)
        .fromPubKey(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.bitgoAddresses)
        .startTime(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.startTime)
        .endTime(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.endTime)
        .stakeAmount(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.stakeAmount)
        .delegationFeeRate(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.delegationFeeRate)
        .nodeID(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.nodeId)
        .utxos(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.utxos);
      const tx = await txBuilder.build();

      let txHex = tx.toBroadcastFormat();
      txHex.should.equal(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.unsignedRawtxRecovery);

      const privateKey = recoveryMode
        ? testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.backupPrivateKey
        : testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.userPrivateKey;

      const params = {
        txPrebuild: {
          txHex: tx.toBroadcastFormat(),
        },
        prv: privateKey,
      };

      const halfSignedTransaction = await basecoin.signTransaction(params);
      txHex = (halfSignedTransaction as HalfSignedAccountTransaction)?.halfSigned?.txHex;
      txHex.should.equal(testData.BUILD_AND_SIGN_ADD_VALIDATOR_SAMPLE.halfSignedRawTxRecovery);
    });

    it('should be rejected if invalid key', async () => {
      const invalidPrivateKey = 'AAAAA';
      const builder = factory.from(testData.ADDVALIDATOR_SAMPLES.unsignedTxHex);

      const tx = await builder.build();
      const params = {
        txPrebuild: {
          txHex: tx.toBroadcastFormat(),
        },
        prv: invalidPrivateKey,
      };

      await basecoin.signTransaction(params).should.be.rejected();
    });
    it('should return the same mainnet address', () => {
      const utils = new KeyPairUtils();
      const xprv = testData.SEED_ACCOUNT.xPrivateKey;
      const kp1 = new KeyPair({ prv: xprv });
      const addressBuffer1 = kp1.getAddressBuffer();
      const address1 = utils.addressToString('avax', 'P', BufferAvax.from(addressBuffer1));

      const kp2 = new KeyPair({ prv: xprv });
      const addressBuffer2 = kp2.getAddressSafeBuffer();
      const address2 = utils.addressToString('avax', 'P', BufferAvax.from(addressBuffer2));

      const kp3 = new KeyPair({ prv: xprv });
      const address3 = kp3.getAvaxPAddress('avax');

      address1.should.equal(address2);
      address1.should.equal(address3);
    });
    it('should return the same testnet address', () => {
      const utils = new KeyPairUtils();
      const xprv = testData.SEED_ACCOUNT.xPrivateKey;
      const kp1 = new KeyPair({ prv: xprv });
      const addressBuffer1 = kp1.getAddressBuffer();
      const address1 = utils.addressToString('fuji', 'P', BufferAvax.from(addressBuffer1));

      const kp2 = new KeyPair({ prv: xprv });
      const addressBuffer2 = kp2.getAddressSafeBuffer();
      const address2 = utils.addressToString('fuji', 'P', BufferAvax.from(addressBuffer2));

      const kp3 = new KeyPair({ prv: xprv });
      const address3 = kp3.getAvaxPAddress('fuji');

      address1.should.equal(address2);
      address1.should.equal(address3);
    });
    it('should not be the same address from same key', () => {
      const utils = new KeyPairUtils();
      const kp1 = new KeyPair({ prv: testData.ACCOUNT_1.privkey });
      const addressBuffer1 = kp1.getAddressBuffer();
      const address1 = utils.addressToString('avax', 'P', BufferAvax.from(addressBuffer1));

      const kp2 = new KeyPair({ prv: testData.ACCOUNT_1.privkey });
      const addressBuffer2 = kp2.getAddressSafeBuffer();
      const address2 = utils.addressToString('fuji', 'P', BufferAvax.from(addressBuffer2));

      address1.should.not.equal(address2);
    });
    it('should not be the same address from different keys', () => {
      const utils = new KeyPairUtils();
      const kp1 = new KeyPair({ prv: testData.ACCOUNT_1.privkey });
      const addressBuffer1 = kp1.getAddressBuffer();
      const address1 = utils.addressToString('avax', 'P', BufferAvax.from(addressBuffer1));

      const kp2 = new KeyPair({ prv: testData.ACCOUNT_3.privkey });
      const addressBuffer2 = kp2.getAddressSafeBuffer();
      const address2 = utils.addressToString('avax', 'P', BufferAvax.from(addressBuffer2));

      address1.should.not.equal(address2);
    });
  });

  describe('Sign Message', () => {
    it('should be performed', async () => {
      const keyPairToSign = new AvaxpLib.KeyPair();
      const prvKey = keyPairToSign.getPrivateKey();
      const keyPair = keyPairToSign.getKeys();
      const messageToSign = Buffer.from(randomBytes(32));
      const signature = await basecoin.signMessage(keyPair, messageToSign.toString('hex'));

      const verify = AvaxpLib.Utils.verifySignature(basecoin._staticsCoin.network, messageToSign, signature, prvKey!);
      verify.should.be.true();
    });

    it('should fail with missing private key', async () => {
      const keyPair = new AvaxpLib.KeyPair({
        pub: testData.SEED_ACCOUNT.publicKeyCb58,
      }).getKeys();
      const messageToSign = Buffer.from(randomBytes(32)).toString('hex');
      await basecoin.signMessage(keyPair, messageToSign).should.be.rejectedWith('Invalid key pair options');
    });
  });

  describe('Explain Transaction', () => {
    it('should explain a half signed AddValidator transaction', async () => {
      const testData = ADDVALIDATOR_SAMPLES;
      const txExplain = await basecoin.explainTransaction({ halfSigned: { txHex: testData.halfsigntxHex } });
      txExplain.outputAmount.should.equal(testData.minValidatorStake);
      txExplain.type.should.equal(TransactionType.AddValidator);
      txExplain.outputs[0].address.should.equal(testData.nodeID);
      txExplain.changeOutputs[0].address.split('~').length.should.equal(3);
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed AddValidator transaction', async () => {
      const testData = ADDVALIDATOR_SAMPLES;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal(testData.minValidatorStake);
      txExplain.type.should.equal(TransactionType.AddValidator);
      txExplain.outputs[0].address.should.equal(testData.nodeID);
      txExplain.changeOutputs[0].address.split('~').length.should.equal(3);
      should.not.exist(txExplain.memo);
    });

    // TODO(CR-1073): find unsiged, signed and half signed transactions for AddPermissionlessValidator
    it('should explain a half signed AddPermissionlessValidator transaction', async () => {
      const testData = ADDVALIDATOR_SAMPLES;
      const txExplain = await basecoin.explainTransaction({ halfSigned: { txHex: testData.halfsigntxHex } });
      txExplain.outputAmount.should.equal(testData.minValidatorStake);
      txExplain.type.should.equal(TransactionType.AddValidator);
      txExplain.outputs[0].address.should.equal(testData.nodeID);
      txExplain.changeOutputs[0].address.split('~').length.should.equal(3);
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed AddPermissionlessValidator transaction', async () => {
      const testData = ADDVALIDATOR_SAMPLES;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal(testData.minValidatorStake);
      txExplain.type.should.equal(TransactionType.AddValidator);
      txExplain.outputs[0].address.should.equal(testData.nodeID);
      txExplain.changeOutputs[0].address.split('~').length.should.equal(3);
      should.not.exist(txExplain.memo);
    });

    it('should explain a half signed export transaction', async () => {
      const testData = EXPORT_P_2_C;
      const txExplain = await basecoin.explainTransaction({ halfSigned: { txHex: testData.halfsigntxHex } });
      txExplain.outputAmount.should.equal(testData.amount);
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      txExplain.changeOutputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed export transaction', async () => {
      const testData = EXPORT_P_2_C;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal(testData.amount);
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      txExplain.changeOutputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      should.not.exist(txExplain.memo);
    });

    it('should explain a half signed export transaction without cahngeoutput ', async () => {
      const testData = EXPORT_P_2_C_WITHOUT_CHANGEOUTPUT;
      const txExplain = await basecoin.explainTransaction({
        halfSigned: { txHex: testData.halfsigntxHex },
      });
      txExplain.outputAmount.should.equal(testData.amount);
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed export transaction without cahngeoutput ', async () => {
      const testData = EXPORT_P_2_C_WITHOUT_CHANGEOUTPUT;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal(testData.amount);
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a half signed import transaction', async () => {
      const testData = IMPORT_P;
      const txExplain = await basecoin.explainTransaction({
        halfSigned: { txHex: testData.halfsigntxHex },
      });
      txExplain.outputAmount.should.equal((Number(testData.amount) - txExplain.fee?.fee).toString());
      txExplain.type.should.equal(TransactionType.Import);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed import transaction', async () => {
      const testData = IMPORT_P;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal((Number(testData.amount) - txExplain.fee?.fee).toString());
      txExplain.type.should.equal(TransactionType.Import);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.sort().join('~'));
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a half signed import in C transaction', async () => {
      const testData = IMPORT_C;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.halfsigntxHex });
      txExplain.outputAmount.should.equal((Number(testData.amount) - txExplain.fee?.fee).toString());
      txExplain.type.should.equal(TransactionType.Import);
      txExplain.outputs[0].address.should.equal(testData.to);
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed import in C transaction', async () => {
      const testData = IMPORT_C;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal((Number(testData.amount) - txExplain.fee?.fee).toString());
      txExplain.type.should.equal(TransactionType.Import);
      txExplain.outputs[0].address.should.equal(testData.to);
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a unsigned export in C transaction', async () => {
      const testData = EXPORT_C;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.unsignedTxHex });
      txExplain.outputAmount.should.equal(Number(testData.amount).toString());
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.inputs[0].address.should.equal(testData.cHexAddress);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.slice().sort().join('~'));
      txExplain.fee.feeRate.should.equal(Number(testData.fee));
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should explain a signed export in C transaction', async () => {
      const testData = EXPORT_C;
      const txExplain = await basecoin.explainTransaction({ txHex: testData.fullsigntxHex });
      txExplain.outputAmount.should.equal(Number(testData.amount).toString());
      txExplain.type.should.equal(TransactionType.Export);
      txExplain.inputs[0].address.should.equal(testData.cHexAddress);
      txExplain.outputs[0].address.should.equal(testData.pAddresses.slice().sort().join('~'));
      txExplain.fee.feeRate.should.equal(Number(testData.fee));
      txExplain.changeOutputs.should.be.empty();
      should.not.exist(txExplain.memo);
    });

    it('should fail when a tx is not passed as parameter', async () => {
      await basecoin.explainTransaction({}).should.be.rejectedWith('missing transaction hex');
    });
  });

  describe('Verify transaction', function () {
    it('should fail to verify P > C import transaction without recipients', async () => {
      const txPrebuild = {
        txHex: IMPORT_C.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
      };
      try {
        await basecoin.verifyTransaction({ txParams, txPrebuild });
      } catch (e) {
        e.message.should.equal('Expected 1 recipient in import transaction');
      }
    });

    it('should succeed to verify signed add validator transaction', async () => {
      const txPrebuild = {
        txHex: testData.ADDVALIDATOR_SAMPLES.fullsigntxHex,
        txInfo: {},
      };
      const txParams = newTxParams();
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should succeed to verify half signed add validator transaction', async () => {
      const txPrebuild = {
        txHex: testData.ADDVALIDATOR_SAMPLES.halfsigntxHex,
        txInfo: {},
      };
      const txParams = newTxParams();
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should succeed to verify unsigned add validator transaction', async () => {
      const txPrebuild = newTxPrebuild();
      const txParams = newTxParams();
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    // TODO(CR-1073): find unsiged, signed and half signed transactions for AddPermissionlessValidator
    it('should succeed to verify signed add permissionless validator transaction', async () => {
      const txPrebuild = {
        txHex: testData.ADDVALIDATOR_SAMPLES.fullsigntxHex,
        txInfo: {},
      };
      const txParams = newTxParams();
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should succeed to verify half signed add permissionless validator transaction', async () => {
      const txPrebuild = {
        txHex: testData.ADDVALIDATOR_SAMPLES.halfsigntxHex,
        txInfo: {},
      };
      const txParams = newTxParams();
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should succeed to verify unsigned add permissionless validator transaction', async () => {
      const txPrebuild = newTxPrebuild();
      const txParams = newTxParams();
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should succeed to verify add validator transactions when recipients has extra data ', async function () {
      const txPrebuild = newTxPrebuild();
      const txParams = newTxParams();
      txParams.data = 'data';

      const validTransaction = await basecoin.verifyTransaction({ txParams, txPrebuild });
      validTransaction.should.equal(true);
    });

    it('should succeed to verify import in C transaction', async () => {
      const txPrebuild = {
        txHex: IMPORT_C.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [
          {
            // The tx's actual C-chain destination (fixture `to`); the previous test
            // passed a mismatched address because the destination was never checked.
            address: IMPORT_C.to,
            amount: '1',
          },
        ],
        type: 'Import',
        locktime: 0,
      };
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should succeed to verify import to P transaction', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [{ address: IMPORT_P.pAddresses.join('~'), amount: IMPORT_P.amount }],
        type: 'Import',
        locktime: 0,
        unspents: ['e8ixKnba52yufXrTVKrTXVQTj5cd5e6o6Lc3rVkhahDGEs72L:0'],
      };
      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should fail to verify import to P transaction with wrong unspents', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
        unspents: ['test:1'],
      };
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith(
          'Transaction should not contain the UTXO: e8ixKnba52yufXrTVKrTXVQTj5cd5e6o6Lc3rVkhahDGEs72L:0'
        );
    });

    it('should reject an import in C transaction with an attacker destination (CECHO-2808)', async () => {
      const txPrebuild = {
        txHex: IMPORT_C.fullsigntxHex,
        txInfo: {},
      };
      const attackerAddress = '0x0000000000000000000000000000000000000001';
      const txParams = {
        recipients: [{ address: attackerAddress, amount: '1' }],
        type: 'Import',
        locktime: 0,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith(/Import destination .* does not match the expected recipient/);
    });

    it('should verify an import in C transaction with a lowercase recipient address (case-insensitive)', async () => {
      const txPrebuild = {
        txHex: IMPORT_C.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [{ address: IMPORT_C.to.toLowerCase(), amount: '1' }],
        type: 'Import',
        locktime: 0,
      };
      const isVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isVerified.should.equal(true);
    });

    it('should verify an import to P transaction against the wallet rootAddress when no recipients are given', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
      };
      const wallet = {
        coinSpecific: () => ({ rootAddress: IMPORT_P.pAddresses.join('~') }),
        receiveAddress: () => undefined,
      };
      const isVerified = await basecoin.verifyTransaction({ txParams, txPrebuild, wallet });
      isVerified.should.equal(true);
    });

    it('should reject an import to P transaction with an attacker owner set (CECHO-2808)', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const attackerAddress = 'P-fuji1xv5mulgpe5lt4tnx2ntnylwe79azu9vpja6lut';
      const txParams = {
        recipients: [{ address: attackerAddress, amount: IMPORT_P.amount }],
        type: 'Import',
        locktime: 0,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith(/Import destination .* does not match the expected wallet destination/);
    });

    it('should reject an import to P transaction when the wallet rootAddress does not match the output', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
      };
      const wallet = {
        coinSpecific: () => ({ rootAddress: 'P-fuji1cgpnd2v0a0qxevncn4m7st2lychuyn7czpd5k9' }),
        receiveAddress: () => undefined,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild, wallet })
        .should.be.rejectedWith(/Import destination .* does not match the expected wallet destination/);
    });

    it('should fail closed when an import to P transaction has no destination intent at all', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith(
          'Unable to verify import destination: no expected address provided in txParams.recipients or wallet rootAddress'
        );
    });

    it('should enforce the type gate for ImportToC instead of skipping it', async () => {
      // Previously 'ImportToC' was exempt from the type-match gate, so a prebuild of
      // any other type slipped past the gate when the caller asked for an import.
      const txPrebuild = {
        txHex: EXPORT_P_2_C_VERIFY.txHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [
          {
            address: '',
            amount: EXPORT_P_2_C_VERIFY.amount,
          },
        ],
        type: 'ImportToC',
        locktime: 0,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith('Tx type does not match with expected txParams type');
    });

    it('should accept the lowercase importtoc intent alias for import transactions', async () => {
      const txPrebuild = {
        txHex: IMPORT_C.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [{ address: IMPORT_C.to, amount: '1' }],
        type: 'importtoc',
        locktime: 0,
      };
      const isVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isVerified.should.equal(true);
    });

    it('should reject the lowercase export intent until the export-side binding lands', async () => {
      // The lowercase WP intent only reaches verifyTransaction via the TSS path
      // (avaxp never uses it), and the Export branch does not bind destinations yet —
      // so it must stay rejected, with a clear error instead of the generic gate one.
      const txPrebuild = {
        txHex: EXPORT_P_2_C_VERIFY.txHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [{ address: EXPORT_P_2_C_VERIFY.receiveAddress, amount: EXPORT_P_2_C_VERIFY.amount }],
        type: 'export',
        locktime: 0,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith(/Intent type 'export' is a known wallet-platform intent/);
    });

    it('should reject the stake intent with a clear unsupported-intent error', async () => {
      // avaxp permissionless staking is validator-only and no WP avaxp staking
      // intent has been evidenced — 'stake' must not be silently aliased.
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        type: 'stake',
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith(/Intent type 'stake' is a known wallet-platform intent/);
    });

    it('should bind the C-chain import to the caller intent even when a wallet is supplied', async () => {
      // Contract test: the C-chain branch binds prebuild -> txParams.recipients,
      // NOT prebuild -> wallet — a wallet whose P rootAddress differs from the C
      // recipient must not affect C-import verification. Fixing this in test form
      // documents that the recipients source (the user's request, never the
      // prebuild) is what makes the binding meaningful.
      const txPrebuild = {
        txHex: IMPORT_C.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [{ address: IMPORT_C.to, amount: '1' }],
        type: 'ImportToC',
        locktime: 0,
      };
      const wallet = {
        coinSpecific: () => ({ rootAddress: IMPORT_P.pAddresses.join('~') }),
        receiveAddress: () => IMPORT_P.pAddresses.join('~'),
      };
      const isVerified = await basecoin.verifyTransaction({ txParams, txPrebuild, wallet });
      isVerified.should.equal(true);
    });

    it('should reject a C-chain import that burns over half the consumed value as fee', () => {
      // inputs 100, output 40 — 60% burned. The C fee is dynamic with no client-side
      // fee-rate reference, but no legitimate import spends more on gas than it
      // delivers (the fixture burns 1.2%).
      const maliciousExplanation = {
        inputs: [{ address: '', value: '100000000' }],
        outputs: [{ address: IMPORT_C.to, amount: '40000000' }],
      };
      assert.throws(
        () => basecoin.validateImportFeeSanity(maliciousExplanation),
        /C-chain import burns .* of .* consumed \(over half\) as fee/
      );
    });

    it('should reject a C-chain import whose output is zero or exceeds the consumed inputs', () => {
      const fullyBurned = {
        inputs: [{ address: '', value: '100000000' }],
        outputs: [{ address: IMPORT_C.to, amount: '0' }],
      };
      assert.throws(() => basecoin.validateImportFeeSanity(fullyBurned), /C-chain import output 0 must be positive/);
      const underflowed = {
        inputs: [{ address: '', value: '100000000' }],
        outputs: [{ address: IMPORT_C.to, amount: '150000000' }],
      };
      assert.throws(
        () => basecoin.validateImportFeeSanity(underflowed),
        /C-chain import output 150000000 must be positive and not exceed consumed inputs 100000000/
      );
    });

    it('should accept a C-chain import fee within the sanity bound', () => {
      // Fixture shape: 24,999,925 consumed, 24,694,075 delivered — 1.2% burned.
      const explanation = {
        inputs: [{ address: '', value: '24999925' }],
        outputs: [{ address: IMPORT_C.to, amount: '24694075' }],
      };
      assert.doesNotThrow(() => basecoin.validateImportFeeSanity(explanation));
    });

    it('should reject an import to P transaction when recipients conflict with the wallet rootAddress', async () => {
      // Both intent sources present but disagreeing must fail closed rather than
      // silently preferring one.
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [{ address: IMPORT_P.pAddresses.join('~'), amount: IMPORT_P.amount }],
        type: 'Import',
        locktime: 0,
      };
      const wallet = {
        coinSpecific: () => ({ rootAddress: 'P-fuji1cgpnd2v0a0qxevncn4m7st2lychuyn7czpd5k9' }),
        receiveAddress: () => undefined,
      };
      await basecoin
        .verifyTransaction({ txParams, txPrebuild, wallet })
        .should.be.rejectedWith(/Import destination intent conflict/);
    });

    it('should verify an import to P transaction via wallet receiveAddress when rootAddress is absent', async () => {
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
      };
      const wallet = {
        coinSpecific: () => ({}),
        receiveAddress: () => IMPORT_P.pAddresses.join('~'),
      };
      const isVerified = await basecoin.verifyTransaction({ txParams, txPrebuild, wallet });
      isVerified.should.equal(true);
    });

    it('should fall back to receiveAddress when the wallet rootAddress is not in P-chain form', async () => {
      // An ill-formed rootAddress (e.g. a C-chain 0x value) must not block P-chain
      // imports — it is treated as absent and the receiveAddress anchor is used.
      const txPrebuild = {
        txHex: IMPORT_P.fullsigntxHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [],
        type: 'Import',
        locktime: 0,
      };
      const wallet = {
        coinSpecific: () => ({ rootAddress: '0x3e0f43f6a69b2c1cd6c9d2e1e1a9e62b28d55d54' }),
        receiveAddress: () => IMPORT_P.pAddresses.join('~'),
      };
      const isVerified = await basecoin.verifyTransaction({ txParams, txPrebuild, wallet });
      isVerified.should.equal(true);
    });

    it('should reject an import to P output with a future locktime', () => {
      // Wallet-owned destination and matching owner set — but a time-locked output
      // would freeze the funds. Raw-SECPTransferOutput fixture: the policy reads the
      // raw tx only.
      const maliciousTx = {
        avaxPTransaction: {
          getOuts: () => [
            { getOutput: () => new SECPTransferOutput(new BN(1000), [BufferAvax.alloc(20, 1)], new BN(3600), 2) },
          ],
          getImportInputs: () => [{}],
          getIns: () => [],
        },
      };
      assert.throws(() => basecoin.validateImportOutputPolicy(maliciousTx), /Import output locktime 3600 must be 0/);
    });

    it('should reject an import to P output whose threshold is structurally invalid', () => {
      const maliciousTx = {
        avaxPTransaction: {
          getOuts: () => [
            { getOutput: () => new SECPTransferOutput(new BN(1000), [BufferAvax.alloc(20, 1)], new BN(0), 2) },
          ],
          getImportInputs: () => [{}],
          getIns: () => [],
        },
      };
      assert.throws(
        () => basecoin.validateImportOutputPolicy(maliciousTx),
        /Import output threshold 2 is invalid for 1 owner/
      );
    });

    it('should reject an import to P transaction that consumes no UTXOs', () => {
      const maliciousTx = {
        avaxPTransaction: {
          getOuts: () => [
            { getOutput: () => new SECPTransferOutput(new BN(1000), [BufferAvax.alloc(20, 1)], new BN(0), 1) },
          ],
          getImportInputs: () => [],
          getIns: () => [],
        },
      };
      assert.throws(() => basecoin.validateImportOutputPolicy(maliciousTx), /consumes no UTXOs/);
    });

    it('should reject an import to P output of an unsupported type', () => {
      // instanceof guard: a parser/builder change that swaps the output shape must
      // fail with a clear error instead of a downstream TypeError.
      const maliciousTx = {
        avaxPTransaction: {
          getOuts: () => [{ getOutput: () => ({ kind: 'fake-output' }) }],
          getImportInputs: () => [{}],
          getIns: () => [],
        },
      };
      assert.throws(
        () => basecoin.validateImportOutputPolicy(maliciousTx),
        /Unsupported import output type .* refusing to verify/
      );
    });

    it('should reject an import to P transaction carrying non-import base inputs', () => {
      // Base ins are invisible to the explained-inputs fee cap and the unspents
      // check — a prebuild carrying wallet UTXOs there burns/spends them unchecked.
      // Legit BitGo P-imports always have empty base ins (the builder hardcodes []).
      const maliciousTx = {
        avaxPTransaction: {
          getOuts: () => [
            { getOutput: () => new SECPTransferOutput(new BN(1000), [BufferAvax.alloc(20, 1)], new BN(0), 1) },
          ],
          getImportInputs: () => [{}],
          getIns: () => [{}],
        },
      };
      assert.throws(
        () => basecoin.validateImportOutputPolicy(maliciousTx),
        /Import transaction consumes non-import P-chain inputs/
      );
    });

    it('should reject an import that burns more than maxImportFee as fee', () => {
      // inputs 50M, output 5M — 45M burned exceeds the 10M network cap.
      const maliciousExplanation = {
        inputs: [{ address: '', value: '50000000' }],
        outputs: [{ address: IMPORT_P.pAddresses.join('~'), amount: '5000000' }],
      };
      assert.throws(
        () => basecoin.validateImportFee(maliciousExplanation),
        /Import burns .* exceeding the network maxImportFee/
      );
    });

    it('should accept an import whose burned fee is within maxImportFee', () => {
      // Fixture shape: inputs 8,999,975, output 7,999,975 — 1M burned (the flat PVM fee).
      const explanation = {
        inputs: [{ address: '', value: '8999975' }],
        outputs: [{ address: IMPORT_P.pAddresses.join('~'), amount: '7999975' }],
      };
      assert.doesNotThrow(() => basecoin.validateImportFee(explanation));
    });

    it('should reject an import whose output exceeds the consumed inputs', () => {
      // Negative burned fee: consensus-invalid, but must fail closed rather than
      // pass the one-sided fee cap.
      const malformedExplanation = {
        inputs: [{ address: '', value: '1000000' }],
        outputs: [{ address: IMPORT_P.pAddresses.join('~'), amount: '2000000' }],
      };
      assert.throws(
        () => basecoin.validateImportFee(malformedExplanation),
        /Import output 2000000 exceeds consumed inputs 1000000/
      );
    });

    it('should succeed to verify export transaction', async () => {
      const txPrebuild = {
        txHex: EXPORT_P_2_C_VERIFY.txHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [
          {
            address: '',
            amount: EXPORT_P_2_C_VERIFY.amount,
          },
        ],
        type: 'Export',
        locktime: 0,
      };

      const isTransactionVerified = await basecoin.verifyTransaction({ txParams, txPrebuild });
      isTransactionVerified.should.equal(true);
    });

    it('should fail verify export transaction with wrong amount', async () => {
      const txPrebuild = {
        txHex: EXPORT_P_2_C_VERIFY.txHex,
        txInfo: {},
      };
      const txParams = {
        recipients: [
          {
            address: EXPORT_P_2_C_VERIFY.receiveAddress,
            amount: '9999999',
          },
        ],
        type: 'Export',
        locktime: 0,
      };

      await basecoin
        .verifyTransaction({ txParams, txPrebuild })
        .should.be.rejectedWith(
          `Tx total amount ${EXPORT_P_2_C_VERIFY.amount} does not match with expected total amount field 9999999 and max import fee 10000000`
        );
    });

    it('should fail verify transactions when have different type', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txParams.type = 'addDelegator';
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith('Tx type does not match with expected txParams type');
    });

    it('should fail verify transactions when have different nodeId', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txParams.stakingOptions.nodeID = 'NodeID-MdteS9U987PY7iwA5Pcz3sKVprJAbAvE7';
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith('Tx outputs does not match with expected txParams');
    });
    it('should fail verify when input `nodeId` is absent', async function () {
      const txPrebuild = newTxPrebuild();
      const txParams = newTxParams();
      txParams.stakingOptions.nodeID = undefined;
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith('Tx outputs does not match with expected txParams');
    });

    it('should fail verify transactions when have different amount', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txParams.stakingOptions.amount = '2000000000';
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith('Tx outputs does not match with expected txParams');
    });

    it('should fail verify transactions when amount is number', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txParams.stakingOptions.amount = 1000000000;
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith('Tx outputs does not match with expected txParams');
    });

    it('should fail verify transactions when amount is absent', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txParams.stakingOptions.amount = undefined;
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
        })
        .should.be.rejectedWith('Tx outputs does not match with expected txParams');
    });
  });

  describe('Validation', function () {
    it('should validate address', function () {
      const validAddress = 'P-fuji15jamwukfqkwhe8z26tjqxejtjd3jk9vj4kmxwa';
      basecoin.isValidAddress(validAddress).should.be.true();
    });

    it('should fail to validate invalid address', function () {
      const invalidAddresses = [undefined, '', 'asdadsaaf', '15x3z4rvk8e7vwa6g9lkyg89v5dwknp44858uex'];
      for (const address of invalidAddresses) {
        basecoin.isValidAddress(address).should.be.false();
      }
    });

    it('should validate an array address', function () {
      const validAddresses = [
        'P-fuji15x3z4rvk8e7vwa6g9lkyg89v5dwknp44858uex',
        'P-avax143q8lsy3y4ke9d6zeltre8u2ateed6uk9ka0nu',
        'NodeID-143q8lsy3y4ke9d6zeltre8u2ateed6uk9ka0nu',
      ];

      basecoin.isValidAddress(validAddresses).should.be.true();
    });

    it('should fail to validate an array address with invalid addresss', function () {
      const validAddresses = [
        'P-fuji15x3z4rvk8e7vwa6g9lkyg89v5dwknp44858uex',
        'P-avax143q8lsy3y4ke9d6zeltre8u2ateed6uk9ka0nu',
        'invalid-address',
      ];

      basecoin.isValidAddress(validAddresses).should.be.false();
    });

    it('should validate a multsig address string', function () {
      const multiSigValidAddress =
        'P-fuji1yzpfsdalhfwkq2ceewgs9wv7k0uft40ydpuj59~P-fuji103cmntssp6qnucejahddy42wcy4qty0uj42822~P-fuji1hdk7ntw0huhqmlhlheme9t7scsy9lhfhw3ywy4';
      basecoin.isValidAddress(multiSigValidAddress).should.be.true();
    });

    it('should fail to validate a multsig address string with invalid address', function () {
      const multiSigValidAddress =
        'P-fuji1yzpfsdalhfwkq2ceewgs9wv7k0uft40ydpuj59~invalid-address~P-fuji1hdk7ntw0huhqmlhlheme9t7scsy9lhfhw3ywy4';
      basecoin.isValidAddress(multiSigValidAddress).should.be.false();
    });

    it('should validate valid c-chain address', () => {
      const address = '0x1374a2046661f914d1687d85dbbceb9ac7910a29';
      basecoin.isValidAddress(address).should.be.true();
    });

    it('should throw when verifying address if address length doesnt match keychain length', async function () {
      const validAddresses = [
        {
          address: 'P-fuji15x3z4rvk8e7vwa6g9lkyg89v5dwknp44858uex',
          keychains,
        },
        {
          address: 'P-fuji1wq0d56pu54sgc5xpevm3ur6sf3l6kke70dz0l4',
          keychains,
        },
      ];

      for (const addressParams of validAddresses) {
        await assert.rejects(async () => basecoin.verifyAddress(addressParams));
      }
    });

    it('should fail to verify invalid address', async function () {
      const invalidAddresses = [
        {
          address: 'P-fuji103cmntssp6qnucejahddy42wcy4qty0uj42822',
          keychains,
        },
        {
          address: 'P-avax143q8lsy3y4ke9d6zeltre8u2ateed6uk9ka0nu',
          keychains,
        },
      ];

      for (const address of invalidAddresses) {
        await assert.rejects(async () => basecoin.verifyAddress(address));
      }
    });

    it('should successfully verify is wallet address', async function () {
      (
        await basecoin.isWalletAddress({
          address:
            'P-fuji15x3z4rvk8e7vwa6g9lkyg89v5dwknp44858uex~P-fuji1wq0d56pu54sgc5xpevm3ur6sf3l6kke70dz0l4~P-fuji1cjk4cvdfy6ffd4fh8umpnnrmjt0xdap02tcep6',
          keychains,
        })
      ).should.be.true();
    });

    it('should throw when address length and keychain length dont match', async function () {
      await assert.rejects(async () =>
        basecoin.isWalletAddress({
          address: 'P-fuji1wq0d56pu54sgc5xpevm3ur6sf3l6kke70dz0l4~P-fuji1cjk4cvdfy6ffd4fh8umpnnrmjt0xdap02tcep6',
          keychains,
        })
      );
    });

    it('should throw when keychain is not of length 3', async function () {
      await assert.rejects(async () =>
        basecoin.isWalletAddress({
          address: 'P-fuji1wq0d56pu54sgc5xpevm3ur6sf3l6kke70dz0l4',
          keychains: keychains[0],
        })
      );
    });
  });
});
