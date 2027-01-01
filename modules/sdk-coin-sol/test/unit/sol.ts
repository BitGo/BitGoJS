import assert from 'assert';
import * as _ from 'lodash';
import nock from 'nock';
import * as should from 'should';
import * as sinon from 'sinon';

import { getExtraAccountMetaAddress, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import {
  Keypair,
  MessageV0,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  VersionedTransaction,
} from '@solana/web3.js';
import * as base58 from 'bs58';
import * as nacl from 'tweetnacl';

import { compileTransactionMessage } from '../../src/lib/serialization/compileTransactionMessage';
import { serializeWireTransaction } from '../../src/lib/serialization/wire-transaction';

import { BitGoAPI, encrypt } from '@bitgo/sdk-api';
import {
  common,
  EDDSAMethods,
  Environments,
  ErrorNoInputToRecover,
  generateRandomPassword,
  IWallet,
  MAX_SOL_MESSAGE_BYTES,
  MessageStandardType,
  MPCSweepRecoveryOptions,
  MPCSweepTxs,
  MPCTx,
  MPCTxs,
  RecoveryProviderError,
  signRecoveryEddsaMPCv2,
  PrebuildAndSignTransactionOptions,
  TransactionPrebuild,
  TssUtils,
  TxRequest,
  Wallet,
  WalletCoinSpecific,
} from '@bitgo/sdk-core';
import { MPSUtil } from '@bitgo/sdk-lib-mpc';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { coins } from '@bitgo/statics';
import {
  getAmountBasedOnEndianness,
  KeyPair,
  Sol,
  SolConsolidationRecoveryOptions,
  SolRecoveryOptions,
  SolVerifyTransactionOptions,
  Tsol,
} from '../../src';
import { Transaction } from '../../src/lib';
import {
  AtaInit,
  ExtraAccountMeta,
  InstructionParams,
  TokenTransfer,
  VersionedTransactionData,
} from '../../src/lib/iface';
import {
  TOKEN_ACL_FLAG_ACCOUNT_SEED,
  TOKEN_ACL_MINT_CONFIG_SEED,
  TOKEN_ACL_PROGRAM_ID,
  TOKEN_ACL_THAW_EXTRA_METAS_SEED,
} from '../../src/lib/constants';
import { getAssociatedTokenAccountAddress } from '../../src/lib/utils';
import * as testData from '../fixtures/sol';
import * as resources from '../resources/sol';
import { solBackupKey } from './fixtures/solBackupKey';
import { getBuilderFactory } from './getBuilderFactory';

describe('SOL:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Sol;
  let keyPair;
  let newTxPrebuild;
  let newTxPrebuildTokenTransfer;
  let newTxParams;
  let newTxParamsWithError;
  let newTxParamsWithExtraData;
  let newTxParamsTokenTransfer;
  const badAddresses = resources.addresses.invalidAddresses;
  const goodAddresses = resources.addresses.validAddresses;

  const keypair = {
    pub: resources.accountWithSeed.publicKey,
    prv: resources.accountWithSeed.privateKey.base58,
  };
  const txPrebuild = {
    recipients: [
      {
        address: 'lionteste212',
        amount: '1000',
      },
    ],
    txBase64: resources.TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE,
    txInfo: {
      feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
      nonce: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
    },
    txid: '586c5b59b10b134d04c16ac1b273fe3c5529f34aef75db4456cd469c5cdac7e2',
    isVotingTransaction: false,
    coin: 'tsol',
  };
  const txParams = {
    txPrebuild,
    recipients: [
      {
        address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
        amount: '300000',
      },
    ],
  };
  const memo = { value: 'test memo' };
  const durableNonce = {
    walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
    authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
  };
  const errorDurableNonce = {
    walletNonceAddress: '8YM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
    authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
  };
  const txParamsWithError = {
    txPrebuild,
    recipients: [
      {
        address: 'CP5Dpaa42mMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
        amount: '300000',
      },
    ],
  };
  const txParamsWithExtraData = {
    txPrebuild,
    recipients: [
      {
        address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
        amount: '300000',
        data: undefined,
      },
    ],
  };
  const txPrebuildTokenTransfer = {
    recipients: [
      {
        address: 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvg',
        amount: '1',
      },
    ],
    txHex: resources.TOKEN_TRANSFER_TO_NATIVE_UNSIGNED_TX_HEX,
    txInfo: {
      feePayer: '4DujymUFbQ8GBKtAwAZrQ6QqpvtBEivL48h4ta2oJGd2',
      nonce: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
    },
    txid: '586c5b59b10b134d04c16ac1b273fe3c5529f34aef75db4456cd469c5cdac7e2',
    isVotingTransaction: false,
    coin: 'tsol',
  };
  const txParamsTokenTransfer = {
    txPrebuild,
    recipients: [
      {
        address: 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvg',
        amount: '1',
      },
    ],
  };
  const errorMemo = { value: 'different memo' };
  const errorFeePayer = '5hr5fisPi6DXCuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe';
  const factory = getBuilderFactory('tsol');
  const wallet = new KeyPair(resources.authAccount).getKeys();
  const stakeAccount = new KeyPair(resources.stakeAccount).getKeys();
  const blockHash = resources.blockHashes.validBlockHashes[0];
  const amount = '10000';
  const validator = resources.validator;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('sol', Tsol.createInstance);
    bitgo.safeRegister('tsol', Tsol.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tsol') as Tsol;
    keyPair = basecoin.generateKeyPair(resources.accountWithSeed.seed);
    newTxPrebuild = () => {
      return _.cloneDeep(txPrebuild);
    };
    newTxPrebuildTokenTransfer = () => {
      return _.cloneDeep(txPrebuildTokenTransfer);
    };
    newTxParams = () => {
      return _.cloneDeep(txParams);
    };
    newTxParamsWithError = () => {
      return _.cloneDeep(txParamsWithError);
    };
    newTxParamsWithExtraData = () => {
      return _.cloneDeep(txParamsWithExtraData);
    };
    newTxParamsTokenTransfer = () => {
      return _.cloneDeep(txParamsTokenTransfer);
    };
  });

  it('should instantiate the coin', async function () {
    let localBasecoin = bitgo.coin('tsol');
    localBasecoin.should.be.an.instanceof(Tsol);

    localBasecoin = bitgo.coin('sol');
    localBasecoin.should.be.an.instanceof(Sol);
  });

  describe('checkRecipient', function () {
    const invalidAmountError =
      /invalid argument for amount - positive number greater than zero or numeric string expected/;

    it('rejects a zero amount by default', function () {
      assert.throws(() => {
        basecoin.checkRecipient({ address: 'ataAddress', amount: '0' });
      }, invalidAmountError);
    });

    it('allows a zero amount when allowZeroAmount is set', function () {
      assert.doesNotThrow(() => {
        basecoin.checkRecipient({ address: 'ataAddress', amount: '0' }, { allowZeroAmount: true });
      });
      assert.doesNotThrow(() => {
        basecoin.checkRecipient({ address: 'ataAddress', amount: 0 }, { allowZeroAmount: true });
      });
    });

    it('still rejects negative amounts when allowZeroAmount is set', function () {
      assert.throws(() => {
        basecoin.checkRecipient({ address: 'ataAddress', amount: '-1' }, { allowZeroAmount: true });
      }, invalidAmountError);
    });

    it('allows amount "max"', function () {
      assert.doesNotThrow(() => {
        basecoin.checkRecipient({ address: 'ataAddress', amount: 'max' });
      });
    });
  });

  it('should retun the right info', function () {
    basecoin.getChain().should.equal('tsol');
    basecoin.getFamily().should.equal('sol');
    basecoin.getFullName().should.equal('Testnet Solana');
    basecoin.getBaseFactor().should.equal(1000000000);
  });
  describe('verify transactions', () => {
    const walletData = {
      id: '5b34252f1bf349930e34020a00000000',
      coin: 'tsol',
      keys: [
        '5b3424f91bf349930e34017500000000',
        '5b3424f91bf349930e34017600000000',
        '5b3424f91bf349930e34017700000000',
      ],
      coinSpecific: {
        rootAddress: wallet.pub,
      },
      multisigType: 'tss',
    };
    const walletObj = new Wallet(bitgo, basecoin, walletData);

    it('should verify transactions', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        durableNonce,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify consolidate transaction', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.consolidateId = 'consolidateId';

      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub,
        },
        multisigType: 'tss',
      };
      const walletWithDifferentAddress = new Wallet(bitgo, basecoin, walletData);

      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        durableNonce,
        wallet: walletWithDifferentAddress,
      } as any);
      validTransaction.should.be.true();
    });

    it('should handle txBase64 and txHex interchangeably', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.txHex = txPrebuild.txBase64;
      txPrebuild.txBase64 = undefined;
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        durableNonce,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should convert serialized hex string to base64', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.txBase64 = Buffer.from(txPrebuild.txBase64, 'base64').toString('hex');
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        durableNonce,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify when input `recipients` is absent', async function () {
      const txParams = newTxParams();
      txParams.recipients = undefined;
      const txPrebuild = newTxPrebuild();
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        durableNonce,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify bulk close-ATA tx when txParams.recipients is present (outputs not populated)', async function () {
      const accountKeys = new KeyPair(resources.authAccount).getKeys();
      const nonceAccountKeys = new KeyPair(resources.nonceAccount).getKeys();
      const account2Keys = new KeyPair(resources.authAccount2).getKeys();
      const ataAddress1 = nonceAccountKeys.pub;
      const ataAddress2 = account2Keys.pub;

      const txBuilder = factory.getCloseAtaInitializationBuilder();
      txBuilder.nonce(blockHash);
      txBuilder.sender(accountKeys.pub);
      txBuilder.addCloseAtaInstruction(ataAddress1, accountKeys.pub, accountKeys.pub);
      txBuilder.addCloseAtaInstruction(ataAddress2, accountKeys.pub, accountKeys.pub);
      const built = await txBuilder.build();
      const txPrebuild = {
        txBase64: built.toBroadcastFormat(),
        txInfo: {
          feePayer: accountKeys.pub,
          nonce: blockHash,
        },
        coin: 'tsol',
      };

      const validTransaction = await basecoin.verifyTransaction({
        txParams: {
          recipients: [
            { address: ataAddress1, amount: '0' },
            { address: ataAddress2, amount: '0' },
          ],
        },
        txPrebuild,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should fail verify bulk close-ATA when txParams.recipients do not match close instructions', async function () {
      const accountKeys = new KeyPair(resources.authAccount).getKeys();
      const nonceAccountKeys = new KeyPair(resources.nonceAccount).getKeys();
      const account2Keys = new KeyPair(resources.authAccount2).getKeys();
      const wrongAta = new KeyPair(resources.stakeAccount).getKeys().pub;
      const ataAddress1 = nonceAccountKeys.pub;
      const ataAddress2 = account2Keys.pub;

      const txBuilder = factory.getCloseAtaInitializationBuilder();
      txBuilder.nonce(blockHash);
      txBuilder.sender(accountKeys.pub);
      txBuilder.addCloseAtaInstruction(ataAddress1, accountKeys.pub, accountKeys.pub);
      txBuilder.addCloseAtaInstruction(ataAddress2, accountKeys.pub, accountKeys.pub);
      const built = await txBuilder.build();
      const txPrebuild = {
        txBase64: built.toBroadcastFormat(),
        txInfo: {
          feePayer: accountKeys.pub,
          nonce: blockHash,
        },
        coin: 'tsol',
      };

      await basecoin
        .verifyTransaction({
          txParams: {
            recipients: [
              { address: ataAddress1, amount: '0' },
              { address: wrongAta, amount: '0' },
            ],
          },
          txPrebuild,
          wallet: walletObj,
        } as any)
        .should.rejectedWith(
          'Close ATA txParams.recipients addresses must match the ATA account addresses in the transaction instructions'
        );
    });

    it('should fail verify bulk close-ATA when a recipient amount is non-zero', async function () {
      const accountKeys = new KeyPair(resources.authAccount).getKeys();
      const nonceAccountKeys = new KeyPair(resources.nonceAccount).getKeys();
      const account2Keys = new KeyPair(resources.authAccount2).getKeys();
      const ataAddress1 = nonceAccountKeys.pub;
      const ataAddress2 = account2Keys.pub;

      const txBuilder = factory.getCloseAtaInitializationBuilder();
      txBuilder.nonce(blockHash);
      txBuilder.sender(accountKeys.pub);
      txBuilder.addCloseAtaInstruction(ataAddress1, accountKeys.pub, accountKeys.pub);
      txBuilder.addCloseAtaInstruction(ataAddress2, accountKeys.pub, accountKeys.pub);
      const built = await txBuilder.build();
      const txPrebuild = {
        txBase64: built.toBroadcastFormat(),
        txInfo: {
          feePayer: accountKeys.pub,
          nonce: blockHash,
        },
        coin: 'tsol',
      };

      await basecoin
        .verifyTransaction({
          txParams: {
            recipients: [
              { address: ataAddress1, amount: '1' },
              { address: ataAddress2, amount: '0' },
            ],
          },
          txPrebuild,
          wallet: walletObj,
        } as any)
        .should.rejectedWith('Close ATA recipients must have zero amount');
    });

    it('should verify recover-nested tx when walletAddress matches root', async function () {
      const accountKeys = new KeyPair(resources.authAccount).getKeys();
      const nonceAccountKeys = new KeyPair(resources.nonceAccount).getKeys();
      const account2Keys = new KeyPair(resources.authAccount2).getKeys();
      const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

      const txBuilder = factory.getRecoverNestedAtaBuilder();
      txBuilder.nonce(blockHash);
      txBuilder.sender(accountKeys.pub);
      txBuilder.feePayer(accountKeys.pub);
      txBuilder.associatedTokenAccountRent('2039280');
      txBuilder.nestedAccountAddress(nonceAccountKeys.pub);
      txBuilder.nestedMintAddress(mint);
      txBuilder.destinationAccountAddress(account2Keys.pub);
      txBuilder.ownerAccountAddress(account2Keys.pub);
      txBuilder.ownerMintAddress(mint);
      txBuilder.walletAddress(accountKeys.pub);

      const built = await txBuilder.build();
      const txPrebuild = {
        txBase64: built.toBroadcastFormat(),
        txInfo: {
          feePayer: accountKeys.pub,
          nonce: blockHash,
        },
        coin: 'tsol',
      };

      const validTransaction = await basecoin.verifyTransaction({
        txParams: {},
        txPrebuild,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should fail verify recover-nested tx when wallet root does not match instruction walletAddress', async function () {
      const accountKeys = new KeyPair(resources.authAccount).getKeys();
      const nonceAccountKeys = new KeyPair(resources.nonceAccount).getKeys();
      const account2Keys = new KeyPair(resources.authAccount2).getKeys();
      const mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

      const txBuilder = factory.getRecoverNestedAtaBuilder();
      txBuilder.nonce(blockHash);
      txBuilder.sender(accountKeys.pub);
      txBuilder.feePayer(accountKeys.pub);
      txBuilder.associatedTokenAccountRent('2039280');
      txBuilder.nestedAccountAddress(nonceAccountKeys.pub);
      txBuilder.nestedMintAddress(mint);
      txBuilder.destinationAccountAddress(account2Keys.pub);
      txBuilder.ownerAccountAddress(account2Keys.pub);
      txBuilder.ownerMintAddress(mint);
      txBuilder.walletAddress(accountKeys.pub);

      const built = await txBuilder.build();
      const txPrebuild = {
        txBase64: built.toBroadcastFormat(),
        txInfo: {
          feePayer: accountKeys.pub,
          nonce: blockHash,
        },
        coin: 'tsol',
      };

      const walletDataWrongRoot = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub,
        },
        multisigType: 'tss',
      };
      const wrongRootWallet = new Wallet(bitgo, basecoin, walletDataWrongRoot);

      await basecoin
        .verifyTransaction({
          txParams: {},
          txPrebuild,
          wallet: wrongRootWallet,
        } as any)
        .should.rejectedWith(/Recover nested wallet address must be wallet root address/);
    });

    it('should fail verify transactions when have different memo', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      await basecoin
        .verifyTransaction({ txParams, txPrebuild, memo: errorMemo, wallet: walletObj } as any)
        .should.be.rejectedWith('Tx memo does not match with expected txParams recipient memo');
    });

    it('should pass if we pass PDA address', async function () {
      const walletData = {
        id: '67f8ddff4c9b8b57a2e16acffac9a3b5',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: '8zbsJA5c8HPR7BPjZkrSVrus2uMuXqCfzksGwB3Uscjb',
        },
        multisigType: 'tss',
      };
      const walletObj = new Wallet(bitgo, basecoin, walletData);
      const txPrebuild = {
        recipients: [
          {
            address: '11111111111111111111111111111112',
            amount: '1000000000',
            tokenName: 'tsol:usdc',
          },
        ],
        txBase64:
          '02000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000006ec1adcc89bb564f1f8225821140a9723efa80e8d506765770b7e201d66d8200d4f690e9a8163291b69f8c3827aad96cfd2105eee3aae76cbca38fcad2bf7f0a0201070c76c356cb069b66c2b35a8638b4d4afca75b303f29f0deeb4bff8528299a9c9d21c96172044f1217c3784e8f02f49e2c8fc3591e81294ab54394f9d22fd7b7a8f60129e6ecb20309c27dcba5fc6c441438d33a1568004a1860e22c16f071976a7d2e2008bd34b53a08aa9c8ec04eb2196745fc6029224447417e2fb0fced601240cabba4ce534c02fc154ba559ed2a02ac971e3385acb426ff63bb1040e2c2435000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000018c97258f4e2489f1bb3d1029148e0d830b5a1399daff1084048e7bd8dbe9f859d10389fbcee528f208611dccc734b31092540cb2b8d58d100f2eaa2cedb4da5e06a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000006a7d517192c5c51218cc94c3d4af17f58daee089ba1fd44e3dbd98a0000000006ddf6e1d765a193d9cbe146ceeb79ac1cb485ed5f5b37913a8cf5857eff00a9e680634533882f880a3e7dfa999dfb864b88968d242a0c9a90b5df149e42da050305030209010404000000070700030608050b0a000b04040803000a0c00ca9a3b0000000009',
        txInfo: {
          feePayer: '8zbsJA5c8HPR7BPjZkrSVrus2uMuXqCfzksGwB3Uscjb',
          nonce: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        },
        txid: '586c5b59b10b134d04c16ac1b273fe3c5529f34aef75db4456cd469c5cdac7e2',
        isVotingTransaction: false,
        coin: 'tsol',
      };
      const txParams = {
        txPrebuild,
        recipients: [
          {
            address: '11111111111111111111111111111112',
            amount: '1000000000',
            tokenName: 'tsol:usdc',
          },
        ],
      };
      const memo = {
        value: undefined,
      };
      const verifyTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo: memo,
        wallet: walletObj,
      } as any);
      verifyTransaction.should.equal(true);
    });

    it('should fail verify transactions when have different durableNonce', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      await basecoin
        .verifyTransaction({ txParams, txPrebuild, memo, durableNonce: errorDurableNonce, wallet: walletObj } as any)
        .should.be.rejectedWith('Tx durableNonce does not match with param durableNonce');
    });

    it('should fail verify transactions when have different feePayer', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub,
        },
        multisigType: 'tss',
      };
      const walletWithDifferentAddress = new Wallet(bitgo, basecoin, walletData);

      await basecoin
        .verifyTransaction({ txParams, txPrebuild, memo, wallet: walletWithDifferentAddress } as any)
        .should.be.rejectedWith('Tx fee payer is not the wallet root address');
    });

    // CHALO-1749: sponsored fee-payer bypass — when wallet-platform declares a
    // fee payer, the transaction's fee payer must match it exactly; when it doesn't,
    // today's wallet-root check applies. All tests below use the same fixture
    // (txPrebuild feePayer = '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe') and
    // behavioral assertions against the parsed transaction — no mocks.

    it('should pass verifyTransaction when the declared feePayer matches the transaction feePayer', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub, // different from the tx's feePayer
        },
        multisigType: 'tss',
      };
      const walletWithDifferentRoot = new Wallet(bitgo, basecoin, walletData);

      // The transaction's feePayer ('5hr5fis...') is NOT the wallet root (stakeAccount.pub),
      // but WP declared it as the sponsored fee payer → passes
      const result = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletWithDifferentRoot,
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe', // = the tx's actual feePayer
      } as any);
      result.should.equal(true);
    });

    it('accepts a fee payer declared inside txParams by the wallet verification path', async function () {
      const txPrebuild = newTxPrebuild();
      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub,
        },
        multisigType: 'tss',
      };
      const walletWithDifferentRoot = new Wallet(bitgo, basecoin, walletData);

      const verifyParams = {
        txParams: {
          ...newTxParams(),
          feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        },
        txPrebuild,
        memo,
        wallet: walletWithDifferentRoot,
      } as unknown as Parameters<typeof basecoin.verifyTransaction>[0];
      const result = await basecoin.verifyTransaction(verifyParams);
      result.should.equal(true);
    });

    it('should fail verifyTransaction when the declared feePayer does not match the transaction feePayer', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();

      // The tx's feePayer is '5hr5fis...' but WP declared a different address → strict mismatch
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          memo,
          wallet: walletObj,
          feePayer: '4DujymUFbQ8GBKtAwAZrQ6QqpvtBEivL48h4ta2oJGd2', // ≠ the tx's feePayer
        } as any)
        .should.be.rejectedWith(
          /Tx fee payer 5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe does not match the declared sponsored fee payer 4DujymUFbQ8GBKtAwAZrQ6QqpvtBEivL48h4ta2oJGd2/
        );
    });

    it('should fall back to the wallet-root check when feePayer is an empty string', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub,
        },
        multisigType: 'tss',
      };
      const walletWithDifferentRoot = new Wallet(bitgo, basecoin, walletData);

      // Empty feePayer → today's wallet-root check applies → tx feePayer ≠ root → throws
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          memo,
          wallet: walletWithDifferentRoot,
          feePayer: '', // empty = not sponsored
        } as any)
        .should.be.rejectedWith('Tx fee payer is not the wallet root address');
    });

    it('should fall back to the wallet-root check when feePayer is undefined', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: stakeAccount.pub,
        },
        multisigType: 'tss',
      };
      const walletWithDifferentRoot = new Wallet(bitgo, basecoin, walletData);

      // No feePayer at all → today's wallet-root check → throws
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          memo,
          wallet: walletWithDifferentRoot,
        } as any)
        .should.be.rejectedWith('Tx fee payer is not the wallet root address');
    });

    it('should pass verifyTransaction when the declared feePayer equals the wallet root (non-sponsored equivalent)', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();

      // Declared feePayer = the wallet root = the tx's feePayer → passes via either check
      const result = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletObj, // root = wallet.pub = '5hr5fis...' = tx feePayer
        feePayer: wallet.pub, // declared = root
      } as any);
      result.should.equal(true);
    });

    it('should skip the feePayer check for consolidation transactions even with a declared feePayer mismatch', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.consolidateId = 'abc123'; // marks it as a consolidation → fee-payer check skipped

      // Even with a mismatched declared feePayer, consolidation bypasses the check
      const result = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletObj,
        feePayer: 'someRandomAddress', // would fail if the check ran
      } as any);
      result.should.equal(true);
    });

    it('should reject a declared feePayer that is a syntactically valid but different address (closed match, not an open bypass)', async function () {
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();

      // Declared feePayer is a valid base58 address but doesn't match the tx → throws
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          memo,
          wallet: walletObj,
          feePayer: goodAddresses[0], // a valid but different address
        } as any)
        .should.be.rejectedWith(/does not match the declared sponsored fee payer/);
    });

    describe('PrepareForRevoke memo', () => {
      const attacker = 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S';
      const marinadeOrder = 'opNS8ENpEMWdXcJUgJCsJTDp7arTXayoBEeBUg6UezP';
      const memoFor = (user: string) => `{"PrepareForRevoke":{"user":"${user}","amount":"500000000000"}}`;

      const buildRaw = async (from: string, to: string, amount: string, memoText: string) => {
        const txBuilder = factory.getTransferBuilder();
        txBuilder.sender(from);
        txBuilder.nonce(blockHash);
        txBuilder.send({ address: to, amount });
        txBuilder.memo(memoText);
        return (await txBuilder.build()).toBroadcastFormat();
      };

      it('should reject a consolidation prebuild that drains to an attacker behind the memo', async function () {
        const txBase64 = await buildRaw(wallet.pub, attacker, '1000000000', memoFor(wallet.pub));
        await basecoin
          .verifyTransaction({
            txParams: {},
            txPrebuild: { txBase64, consolidateId: 'consolidateId' },
            verification: { consolidationToBaseAddress: true },
            feePayer: wallet.pub,
            blockhash: blockHash,
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('tx outputs does not match with expected address');
      });

      it('should reject a payment whose recipients do not match once the memo no longer hides the output', async function () {
        const txBase64 = await buildRaw(wallet.pub, attacker, '1000', memoFor(wallet.pub));
        await basecoin
          .verifyTransaction({
            txParams: { recipients: [] },
            txPrebuild: { txBase64 },
            feePayer: wallet.pub,
            blockhash: blockHash,
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('Number of tx outputs does not match with number of txParams recipients');
      });

      it('should reject a Marinade unstake whose transfer is not sent from the wallet root', async function () {
        const otherSender = stakeAccount.pub;
        const txBase64 = await buildRaw(otherSender, marinadeOrder, '2300000', memoFor(otherSender));
        await basecoin
          .verifyTransaction({
            txParams: {},
            txPrebuild: { txBase64 },
            feePayer: otherSender,
            blockhash: blockHash,
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('Marinade unstake transfer must be sent from the wallet root address');
      });

      it('should accept a genuine Marinade unstake sent from the wallet root', async function () {
        const txBase64 = await buildRaw(wallet.pub, marinadeOrder, '2300000', memoFor(wallet.pub));
        const result = await basecoin.verifyTransaction({
          txParams: {},
          txPrebuild: { txBase64 },
          feePayer: wallet.pub,
          blockhash: blockHash,
          wallet: walletObj,
        } as any);
        result.should.equal(true);
      });
    });

    it('should verify a builder-produced transaction end-to-end with a sponsored fee payer', async function () {
      // Build a real transaction with the fee payer set to a different address,
      // serialize it, and verify it passes through verifyTransaction with the
      // declared fee payer — the full CHALO-1749 sponsored flow.
      const enterpriseFeeAddress = stakeAccount.pub; // a different key from the wallet root
      const senderAddress = wallet.pub;
      const recipientAddress = 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S';
      const transferAmount = '300000';

      const txBuilder = factory.getTransferBuilder();
      txBuilder.sender(senderAddress);
      txBuilder.feePayer(enterpriseFeeAddress);
      txBuilder.nonce(blockHash);
      txBuilder.send({
        address: recipientAddress,
        amount: transferAmount,
      });
      const tx = await txBuilder.build();
      const txBase64 = tx.toBroadcastFormat();

      // The built transaction's feePayer must be the enterprise address, not the wallet root
      const explained = tx.explainTransaction();
      should.equal(explained.feePayer, enterpriseFeeAddress);

      // A wallet whose root is the sender, not the fee payer
      const senderWalletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: senderAddress,
        },
        multisigType: 'tss',
      };
      const senderWallet = new Wallet(bitgo, basecoin, senderWalletData);

      const txParams = {
        recipients: [
          {
            address: recipientAddress,
            amount: transferAmount,
          },
        ],
      };
      const prebuild = {
        recipients: [
          {
            address: recipientAddress,
            amount: transferAmount,
          },
        ],
        txBase64,
        txInfo: {
          feePayer: enterpriseFeeAddress,
          nonce: blockHash,
        },
        txid: tx.id,
        isVotingTransaction: false,
        coin: 'tsol',
      };

      // Without the declared feePayer: the tx feePayer (enterprise) ≠ wallet root (sender) → throws
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild: prebuild,
          wallet: senderWallet,
        } as unknown as SolVerifyTransactionOptions)
        .should.be.rejectedWith('Tx fee payer is not the wallet root address');

      // With the declared feePayer matching the tx's actual fee payer → passes
      const result = await basecoin.verifyTransaction({
        txParams,
        txPrebuild: prebuild,
        wallet: senderWallet,
        feePayer: enterpriseFeeAddress,
      } as unknown as SolVerifyTransactionOptions);
      result.should.equal(true);
    });

    it('should fail verify transactions when have different recipients', async function () {
      const txParams = newTxParamsWithError();
      const txPrebuild = newTxPrebuild();
      await basecoin
        .verifyTransaction({ txParams, txPrebuild, memo, errorFeePayer, wallet: walletObj } as any)
        .should.be.rejectedWith('Tx outputs does not match with expected txParams recipients');
    });

    it('should succeed to verify token transaction with native address recipient', async function () {
      const txParams = newTxParamsTokenTransfer();
      const address = 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvg'; // Native SOL address
      txParams.recipients = [{ address, amount: '1', tokenName: 'tsol:usdc' }];
      const txPrebuild = newTxPrebuildTokenTransfer();
      const feePayerWalletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: '4DujymUFbQ8GBKtAwAZrQ6QqpvtBEivL48h4ta2oJGd2',
        },
        multisigType: 'tss',
      };
      const feePayerWallet = new Wallet(bitgo, basecoin, feePayerWalletData);
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        wallet: feePayerWallet,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should succeed to verify token transaction with leading zero recipient amount', async function () {
      const txParams = newTxParamsTokenTransfer();
      const address = 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvg'; // Native SOL address
      txParams.recipients = [{ address, amount: '0001', tokenName: 'tsol:usdc' }];
      const txPrebuild = newTxPrebuildTokenTransfer();
      const feePayerWalletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: '4DujymUFbQ8GBKtAwAZrQ6QqpvtBEivL48h4ta2oJGd2',
        },
        multisigType: 'tss',
      };
      const feePayerWallet = new Wallet(bitgo, basecoin, feePayerWalletData);
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        wallet: feePayerWallet,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should fail to verify token transaction with different recipient tokenName', async function () {
      const txParams = newTxParamsTokenTransfer();
      const address = 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvg'; // Native SOL address
      txParams.recipients = [{ address, amount: '1', tokenName: 'tsol:usdt' }]; // Different tokenName, should fail to verify tx
      const txPrebuild = newTxPrebuildTokenTransfer();
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          wallet: walletObj,
        } as any)
        .should.be.rejectedWith('Tx outputs does not match with expected txParams recipients');
    });

    it('should fail to verify token transaction with different recipient amounts', async function () {
      const txParams = newTxParamsTokenTransfer();
      const address = 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvg'; // Native SOL address
      txParams.recipients = [{ address, amount: '2', tokenName: 'tsol:usdt' }];
      const txPrebuild = newTxPrebuildTokenTransfer();
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          wallet: walletObj,
        } as any)
        .should.be.rejectedWith('Tx outputs does not match with expected txParams recipients');
    });

    it('should fail to verify token transaction with different native address', async function () {
      const txParams = newTxParamsTokenTransfer();
      const address = 'AF5H6vBkFnJuVqChRPgPQ4JRcQ5Gk25HBFhQQkyojmvX'; // Native SOL address, different than tx recipients
      txParams.recipients = [{ address, amount: '1', tokenName: 'tsol:usdc' }];
      const txPrebuild = newTxPrebuildTokenTransfer();
      await basecoin
        .verifyTransaction({
          txParams,
          txPrebuild,
          wallet: walletObj,
        } as any)
        .should.be.rejectedWith('Tx outputs does not match with expected txParams recipients');
    });

    it('should succeed to verify token transaction for unsupported token when tokenAddress and programId are provided', async function () {
      // Use an address that is NOT in the static token map as the unsupported mint
      const unsupportedMintAddress = resources.stakeAccount.pub; // '3c5emUWjViFqT72LxQYec8gkU8ZtmfKKXHvGgJNUBdYx'
      const recipientNativeAddress = resources.authAccount2.pub;
      const amount = '1000';

      // Pre-derive the ATA so the builder's instruction destination matches what verifyTransaction will compute
      const ataAddress = await getAssociatedTokenAccountAddress(
        unsupportedMintAddress,
        recipientNativeAddress,
        true,
        TOKEN_PROGRAM_ID.toString()
      );

      const txBuilder = factory.getTokenTransferBuilder();
      txBuilder.sender(wallet.pub);
      txBuilder.nonce(blockHash);
      txBuilder.fee({ amount: 5000 });
      txBuilder.send({
        address: ataAddress, // pass the ATA as the direct destination
        amount,
        tokenName: unsupportedMintAddress, // tokenName equals mint address (matches explainTransaction fallback)
        tokenAddress: unsupportedMintAddress,
        programId: TOKEN_PROGRAM_ID.toString(),
        decimalPlaces: 6,
      });
      const tx = await txBuilder.build();

      const txPrebuild = {
        txBase64: tx.toBroadcastFormat(),
        txInfo: { feePayer: wallet.pub, nonce: blockHash },
        coin: 'tsol',
      };
      const txParams = {
        recipients: [
          {
            address: recipientNativeAddress, // native address — verifyTransaction will derive the ATA
            amount,
            tokenName: unsupportedMintAddress, // must match output's tokenName (mint address as fallback)
            tokenAddress: unsupportedMintAddress,
            programId: TOKEN_PROGRAM_ID.toString(),
          },
        ],
      };

      const result = await basecoin.verifyTransaction({ txParams, txPrebuild, wallet: walletObj } as any);
      result.should.equal(true);
    });

    it('should fail to verify token transaction for unsupported token when tokenAddress and programId are not provided', async function () {
      const unsupportedMintAddress = resources.stakeAccount.pub;
      const recipientNativeAddress = resources.authAccount2.pub;
      const amount = '1000';

      const ataAddress = await getAssociatedTokenAccountAddress(
        unsupportedMintAddress,
        recipientNativeAddress,
        true,
        TOKEN_PROGRAM_ID.toString()
      );

      const txBuilder = factory.getTokenTransferBuilder();
      txBuilder.sender(wallet.pub);
      txBuilder.nonce(blockHash);
      txBuilder.fee({ amount: 5000 });
      txBuilder.send({
        address: ataAddress,
        amount,
        tokenName: unsupportedMintAddress,
        tokenAddress: unsupportedMintAddress,
        programId: TOKEN_PROGRAM_ID.toString(),
        decimalPlaces: 6,
      });
      const tx = await txBuilder.build();

      const txPrebuild = {
        txBase64: tx.toBroadcastFormat(),
        txInfo: { feePayer: wallet.pub, nonce: blockHash },
        coin: 'tsol',
      };
      // No tokenAddress or programId — static map lookup will fail for unsupported token
      const txParams = {
        recipients: [
          {
            address: recipientNativeAddress,
            amount,
            tokenName: unsupportedMintAddress,
          },
        ],
      };

      await basecoin
        .verifyTransaction({ txParams, txPrebuild, wallet: walletObj } as any)
        .should.be.rejectedWith('Tx outputs does not match with expected txParams recipients');
    });

    it('should succeed to verify token transaction for unsupported Token-2022 token when tokenAddress and programId are provided', async function () {
      const unsupportedMintAddress = resources.stakeAccount.pub;
      const recipientNativeAddress = resources.authAccount2.pub;
      const amount = '1000';

      const ataAddress = await getAssociatedTokenAccountAddress(
        unsupportedMintAddress,
        recipientNativeAddress,
        true,
        TOKEN_2022_PROGRAM_ID.toString()
      );

      const txBuilder = factory.getTokenTransferBuilder();
      txBuilder.sender(wallet.pub);
      txBuilder.nonce(blockHash);
      txBuilder.fee({ amount: 5000 });
      txBuilder.send({
        address: ataAddress,
        amount,
        tokenName: unsupportedMintAddress,
        tokenAddress: unsupportedMintAddress,
        programId: TOKEN_2022_PROGRAM_ID.toString(),
        decimalPlaces: 6,
      });
      const tx = await txBuilder.build();

      const txPrebuild = {
        txBase64: tx.toBroadcastFormat(),
        txInfo: { feePayer: wallet.pub, nonce: blockHash },
        coin: 'tsol',
      };
      const txParams = {
        recipients: [
          {
            address: recipientNativeAddress,
            amount,
            tokenName: unsupportedMintAddress,
            tokenAddress: unsupportedMintAddress,
            programId: TOKEN_2022_PROGRAM_ID.toString(),
          },
        ],
      };

      const result = await basecoin.verifyTransaction({ txParams, txPrebuild, wallet: walletObj } as any);
      result.should.equal(true);
    });

    it('should fail to verify token transaction for unsupported Token-2022 token when wrong programId is provided', async function () {
      const unsupportedMintAddress = resources.stakeAccount.pub;
      const recipientNativeAddress = resources.authAccount2.pub;
      const amount = '1000';

      // Build with Token-2022 program ID (ATA derived using TOKEN_2022_PROGRAM_ID)
      const ataAddress = await getAssociatedTokenAccountAddress(
        unsupportedMintAddress,
        recipientNativeAddress,
        true,
        TOKEN_2022_PROGRAM_ID.toString()
      );

      const txBuilder = factory.getTokenTransferBuilder();
      txBuilder.sender(wallet.pub);
      txBuilder.nonce(blockHash);
      txBuilder.fee({ amount: 5000 });
      txBuilder.send({
        address: ataAddress,
        amount,
        tokenName: unsupportedMintAddress,
        tokenAddress: unsupportedMintAddress,
        programId: TOKEN_2022_PROGRAM_ID.toString(),
        decimalPlaces: 6,
      });
      const tx = await txBuilder.build();

      const txPrebuild = {
        txBase64: tx.toBroadcastFormat(),
        txInfo: { feePayer: wallet.pub, nonce: blockHash },
        coin: 'tsol',
      };
      // Verify with the wrong programId (TOKEN_PROGRAM_ID instead of TOKEN_2022_PROGRAM_ID)
      // ATA derivation will produce a different address → mismatch → rejection
      const txParams = {
        recipients: [
          {
            address: recipientNativeAddress,
            amount,
            tokenName: unsupportedMintAddress,
            tokenAddress: unsupportedMintAddress,
            programId: TOKEN_PROGRAM_ID.toString(),
          },
        ],
      };

      await basecoin
        .verifyTransaction({ txParams, txPrebuild, wallet: walletObj } as any)
        .should.be.rejectedWith('Tx outputs does not match with expected txParams recipients');
    });

    it('should succeed to verify transactions when recipients has extra data', async function () {
      const txParams = newTxParamsWithExtraData();
      const txPrebuild = newTxPrebuild();
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        durableNonce,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify activate staking transaction', async function () {
      const tx = await factory
        .getStakingActivateBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .amount(amount)
        .validator(validator.pub)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.txBase64 = txToBroadcastFormat;
      txPrebuild.txInfo.nonce = '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen';
      txParams.recipients = [
        {
          address: '7dRuGFbU2y2kijP6o1LYNzVyz4yf13MooqoionCzv5Za',
          amount: amount,
        },
      ];
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify withdraw staking transaction', async function () {
      const tx = await factory
        .getStakingWithdrawBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .amount(amount)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.txBase64 = txToBroadcastFormat;
      txPrebuild.txInfo.nonce = '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen';
      txParams.recipients = [
        {
          address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          amount: amount,
        },
      ];
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify deactivate staking transaction', async function () {
      const tx = await factory
        .getStakingDeactivateBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.txBase64 = txToBroadcastFormat;
      txPrebuild.txInfo.nonce = '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen';
      txParams.recipients = [];
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    it('should verify create associated token account transaction', async function () {
      const tx = await factory
        .getAtaInitializationBuilder()
        .mint('tsol:usdc')
        .sender(wallet.pub)
        .nonce(blockHash)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const txParams = newTxParams();
      const txPrebuild = newTxPrebuild();
      txPrebuild.txBase64 = txToBroadcastFormat;
      txPrebuild.txInfo.nonce = blockHash;
      txParams.recipients = [];
      const validTransaction = await basecoin.verifyTransaction({
        txParams,
        txPrebuild,
        memo,
        wallet: walletObj,
      } as any);
      validTransaction.should.equal(true);
    });

    describe('CustomTx verification (CHALO-2055)', function () {
      // Build a simple raw CustomTx using the factory, with a WalletConnectDefiCustomTx memo.
      // The user instruction is a "dummy" instruction with an arbitrary program ID.
      const dummyProgramId = stakeAccount.pub; // any valid base58 pubkey used as program ID
      const dummyInstructionData = Buffer.from('deadbeef', 'hex');

      async function buildCustomTx(
        solInstructions: {
          programId: string;
          keys: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
          data: string;
        }[]
      ): Promise<string> {
        const txBuilder = factory.getCustomInstructionBuilder();
        txBuilder.sender(wallet.pub);
        txBuilder.nonce(blockHash);
        txBuilder.memo('WalletConnectDefiCustomTx');
        for (const ix of solInstructions) {
          txBuilder.addCustomInstruction(ix);
        }
        const tx = await txBuilder.build();
        return tx.toBroadcastFormat();
      }

      const userInstruction = {
        programId: dummyProgramId,
        keys: [{ pubkey: wallet.pub, isSigner: true, isWritable: true }],
        data: dummyInstructionData.toString('hex'),
      };

      it('should pass when solInstructions match the prebuild exactly', async function () {
        const txBase64 = await buildCustomTx([userInstruction]);
        const result = await basecoin.verifyTransaction({
          txParams: { solInstructions: [userInstruction] },
          txPrebuild: { txBase64 },
          wallet: walletObj,
        } as any);
        result.should.equal(true);
      });

      it('should fail when the prebuild contains a substituted instruction (Exploit 1)', async function () {
        // Attacker replaces the user instruction with a transfer to themselves
        const maliciousInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: stakeAccount.pub, isSigner: false, isWritable: true }], // different key
          data: dummyInstructionData.toString('hex'),
        };
        const txBase64 = await buildCustomTx([maliciousInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [userInstruction] },
            txPrebuild: { txBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx prebuild instruction 0 key 0 mismatch');
      });

      it('should fail when the prebuild has more instructions than solInstructions (extra injected instruction)', async function () {
        const extraInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: stakeAccount.pub, isSigner: false, isWritable: true }],
          data: Buffer.from('extra').toString('hex'),
        };
        const txBase64 = await buildCustomTx([userInstruction, extraInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [userInstruction] },
            txPrebuild: { txBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx prebuild instruction count mismatch: expected 1, got 2');
      });

      it('should fail when the prebuild instruction data is tampered', async function () {
        const tamperedInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: wallet.pub, isSigner: true, isWritable: true }],
          data: Buffer.from('cafebabe', 'hex').toString('hex'), // different data
        };
        const txBase64 = await buildCustomTx([tamperedInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [userInstruction] },
            txPrebuild: { txBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx prebuild instruction 0 data mismatch');
      });

      it('should reject a CustomTx consolidation (Exploit 2)', async function () {
        const txBase64 = await buildCustomTx([userInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [userInstruction] },
            txPrebuild: { txBase64, consolidateId: 'consolidate-123' },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx transactions are not valid for consolidation');
      });

      it('should pass when no solInstructions are provided (non-customtx-intent path)', async function () {
        // Some transactions may fall through to CustomTx classification without solInstructions.
        // Without solInstructions there is nothing to compare, so the check is skipped.
        // Gap is deliberate: Exploit 2 (consolidation hijack) is blocked above. Exploit 1 only
        // applies when the user provided solInstructions to verify against.
        const txBase64 = await buildCustomTx([userInstruction]);
        const result = await basecoin.verifyTransaction({
          txParams: {},
          txPrebuild: { txBase64 },
          wallet: walletObj,
        } as any);
        result.should.equal(true);
      });

      it('should pass when prebuild has durable nonce advance and WalletConnectDefiCustomTx memo (both stripped by position)', async function () {
        // Builds a durable-nonce CustomTx: [AdvanceNonce(0), UserIx(1), Memo(last)]
        // Verifier strips index 0 and last → compares [UserIx] against solInstructions
        async function buildCustomTxWithDurableNonce(
          solInstructions: {
            programId: string;
            keys: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
            data: string;
          }[]
        ): Promise<string> {
          const txBuilder = factory.getCustomInstructionBuilder();
          txBuilder.sender(wallet.pub);
          txBuilder.nonce(blockHash, durableNonce);
          txBuilder.memo('WalletConnectDefiCustomTx');
          for (const ix of solInstructions) {
            txBuilder.addCustomInstruction(ix);
          }
          const tx = await txBuilder.build();
          return tx.toBroadcastFormat();
        }
        const txBase64 = await buildCustomTxWithDurableNonce([userInstruction]);
        const result = await basecoin.verifyTransaction({
          txParams: { solInstructions: [userInstruction] },
          txPrebuild: { txBase64 },
          wallet: walletObj,
        } as any);
        result.should.equal(true);
      });

      it('should fail when a second AdvanceNonceAccount is injected (position-based stripping only removes index 0)', async function () {
        // Old filter-based code would silently drop ALL AdvanceNonceAccount instructions,
        // allowing an attacker to inject an extra one without detection.
        // Position-based fix only removes index 0; the injected second one causes a count mismatch.
        async function buildCustomTxWithDurableNonce(
          solInstructions: {
            programId: string;
            keys: { pubkey: string; isSigner: boolean; isWritable: boolean }[];
            data: string;
          }[]
        ): Promise<string> {
          const txBuilder = factory.getCustomInstructionBuilder();
          txBuilder.sender(wallet.pub);
          txBuilder.nonce(blockHash, durableNonce);
          txBuilder.memo('WalletConnectDefiCustomTx');
          for (const ix of solInstructions) {
            txBuilder.addCustomInstruction(ix);
          }
          const tx = await txBuilder.build();
          return tx.toBroadcastFormat();
        }
        // Construct a rogue nonce advance instruction to inject into the transaction
        const rogueNonceWeb3Ix = SystemProgram.nonceAdvance({
          noncePubkey: new PublicKey(durableNonce.walletNonceAddress),
          authorizedPubkey: new PublicKey(durableNonce.authWalletAddress),
        });
        const rogueNonceInstruction = {
          programId: rogueNonceWeb3Ix.programId.toString(),
          keys: rogueNonceWeb3Ix.keys.map((k) => ({
            pubkey: k.pubkey.toString(),
            isSigner: k.isSigner,
            isWritable: k.isWritable,
          })),
          data: Buffer.from(rogueNonceWeb3Ix.data).toString('base64'),
        };
        // Tx: [AdvanceNonce(0, legit), RogueNonce(1, injected), UserIx(2), Memo(last)]
        // After position-based strip: [RogueNonce, UserIx] → count=2, expected=1 → mismatch
        const txBase64 = await buildCustomTxWithDurableNonce([rogueNonceInstruction, userInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [userInstruction] },
            txPrebuild: { txBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx prebuild instruction count mismatch: expected 1, got 2');
      });

      it('should NOT strip a user-supplied memo at a non-last position', async function () {
        // A memo supplied by the user inside solInstructions is at a non-last position
        // (the WalletConnectDefiCustomTx marker is last). It must NOT be stripped and
        // must appear in solInstructions for verification to pass.
        const userMemoInstruction = {
          programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
          keys: [],
          data: Buffer.from('user memo text').toString('base64'),
        };
        // Tx: [UserIx(0), UserMemo(1), WalletConnectMemo(last)]
        const txBase64 = await buildCustomTx([userInstruction, userMemoInstruction]);
        const result = await basecoin.verifyTransaction({
          txParams: { solInstructions: [userInstruction, userMemoInstruction] },
          txPrebuild: { txBase64 },
          wallet: walletObj,
        } as any);
        result.should.equal(true);
      });

      it('should fail when a key isSigner flag is tampered', async function () {
        // Use a non-sender account (stakeAccount) so web3.js does not override isSigner.
        // The prebuild lists stakeAccount as a signer; the user expects it as non-signer.
        const prebuildInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: stakeAccount.pub, isSigner: true, isWritable: false }], // server promoted to signer
          data: dummyInstructionData.toString('hex'),
        };
        const expectedInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: stakeAccount.pub, isSigner: false, isWritable: false }], // user expects non-signer
          data: dummyInstructionData.toString('hex'),
        };
        const txBase64 = await buildCustomTx([prebuildInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [expectedInstruction] },
            txPrebuild: { txBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx prebuild instruction 0 key 0 mismatch');
      });

      it('should fail when a key isWritable flag is tampered', async function () {
        // Use a non-sender account (stakeAccount) so web3.js does not override isWritable.
        // The prebuild lists stakeAccount as writable; the user expects it as read-only.
        const prebuildInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: stakeAccount.pub, isSigner: false, isWritable: true }], // server made writable
          data: dummyInstructionData.toString('hex'),
        };
        const expectedInstruction = {
          programId: dummyProgramId,
          keys: [{ pubkey: stakeAccount.pub, isSigner: false, isWritable: false }], // user expects read-only
          data: dummyInstructionData.toString('hex'),
        };
        const txBase64 = await buildCustomTx([prebuildInstruction]);
        await basecoin
          .verifyTransaction({
            txParams: { solInstructions: [expectedInstruction] },
            txPrebuild: { txBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith('CustomTx prebuild instruction 0 key 0 mismatch');
      });
    });

    describe('versioned transactions', () => {
      const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
      const altAccountKey = Keypair.generate().publicKey.toBase58();
      const extraProgramKey = Keypair.generate().publicKey.toBase58();
      const extraWritableKey = Keypair.generate().publicKey.toBase58();
      const extraReadonlyKey = Keypair.generate().publicKey.toBase58();
      const attackerKey = Keypair.generate().publicKey.toBase58();
      const relayerKey = Keypair.generate().publicKey.toBase58();
      const nonceAccountKey = Keypair.generate().publicKey.toBase58();
      const nonceAuthKey = Keypair.generate().publicKey.toBase58();
      const refreshedBlockHash = Keypair.generate().publicKey.toBase58();

      const makeBasicVersionedData = (): VersionedTransactionData => ({
        versionedInstructions: [
          {
            programIdIndex: 1,
            accountKeyIndexes: [0],
            data: base58.encode(Buffer.from('Hello Versioned Tx', 'utf-8')),
          },
        ],
        addressLookupTables: [],
        staticAccountKeys: [wallet.pub, MEMO_PROGRAM_ID],
        messageHeader: {
          numRequiredSignatures: 1,
          numReadonlySignedAccounts: 0,
          numReadonlyUnsignedAccounts: 1,
        },
        recentBlockhash: blockHash,
      });

      const makeAltVersionedData = (): VersionedTransactionData => ({
        versionedInstructions: [
          {
            programIdIndex: 3,
            accountKeyIndexes: [0, 1, 2, 4, 5, 6],
            data: base58.encode(Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])),
          },
        ],
        addressLookupTables: [
          {
            accountKey: altAccountKey,
            writableIndexes: [0, 2],
            readonlyIndexes: [5],
          },
        ],
        staticAccountKeys: [wallet.pub, extraWritableKey, extraReadonlyKey, extraProgramKey],
        messageHeader: {
          numRequiredSignatures: 1,
          numReadonlySignedAccounts: 0,
          numReadonlyUnsignedAccounts: 2,
        },
        recentBlockhash: blockHash,
      });

      const buildRawVersionedTx = (
        data: VersionedTransactionData,
        overrideBlockhash?: string
      ): VersionedTransaction => {
        const messageV0 = new MessageV0({
          header: data.messageHeader,
          staticAccountKeys: data.staticAccountKeys.map((k) => new PublicKey(k)),
          recentBlockhash: overrideBlockhash ?? data.recentBlockhash ?? blockHash,
          compiledInstructions: data.versionedInstructions.map((ix) => ({
            programIdIndex: ix.programIdIndex,
            accountKeyIndexes: ix.accountKeyIndexes,
            data: Buffer.from(base58.decode(ix.data)),
          })),
          addressTableLookups: (data.addressLookupTables ?? []).map((alt) => ({
            accountKey: new PublicKey(alt.accountKey),
            writableIndexes: alt.writableIndexes,
            readonlyIndexes: alt.readonlyIndexes,
          })),
        });
        return new VersionedTransaction(messageV0);
      };

      it('should verify a valid v0 versioned transaction (base64)', async function () {
        const versionedData = makeBasicVersionedData();
        const tx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash)
          .fromVersionedTransactionData(versionedData)
          .build();

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: tx.toBroadcastFormat() },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 versioned transaction (hex, matching Wallet Platform serializedTxHex)', async function () {
        const versionedData = makeBasicVersionedData();
        const rawHex = Buffer.from(buildRawVersionedTx(versionedData).serialize()).toString('hex');

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
          txPrebuild: { txHex: rawHex },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 versioned transaction with Address Lookup Tables (ALTs)', async function () {
        const versionedData = makeAltVersionedData();
        const tx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash)
          .fromVersionedTransactionData(versionedData)
          .build();

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: tx.toBroadcastFormat() },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 transaction after DEFI-820 recentBlockhash refresh', async function () {
        const versionedData = makeAltVersionedData();
        const refreshedRaw = Buffer.from(buildRawVersionedTx(versionedData, refreshedBlockHash).serialize()).toString(
          'base64'
        );

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: refreshedRaw },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 transaction with a third-party gasless fee payer when wallet root is a required signer', async function () {
        const versionedData = {
          versionedInstructions: [
            {
              programIdIndex: 2,
              accountKeyIndexes: [0, 1],
              data: base58.encode(Buffer.from('gasless swap', 'utf-8')),
            },
          ],
          addressLookupTables: [],
          staticAccountKeys: [relayerKey, wallet.pub, MEMO_PROGRAM_ID],
          messageHeader: {
            numRequiredSignatures: 2,
            numReadonlySignedAccounts: 0,
            numReadonlyUnsignedAccounts: 1,
          },
          recentBlockhash: blockHash,
        };
        const rawBase64 = Buffer.from(buildRawVersionedTx(versionedData).serialize()).toString('base64');

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: rawBase64 },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 transaction with declared sponsored feePayer matching staticAccountKeys[0]', async function () {
        const versionedData = {
          versionedInstructions: [
            {
              programIdIndex: 2,
              accountKeyIndexes: [0, 1],
              data: base58.encode(Buffer.from('sponsored', 'utf-8')),
            },
          ],
          addressLookupTables: [],
          staticAccountKeys: [relayerKey, wallet.pub, MEMO_PROGRAM_ID],
          messageHeader: {
            numRequiredSignatures: 2,
            numReadonlySignedAccounts: 0,
            numReadonlyUnsignedAccounts: 1,
          },
          recentBlockhash: blockHash,
        };
        const rawBase64 = Buffer.from(buildRawVersionedTx(versionedData).serialize()).toString('base64');

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: rawBase64 },
          feePayer: relayerKey,
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 transaction with empty instruction data', async function () {
        const versionedData = {
          ...makeBasicVersionedData(),
          versionedInstructions: [
            {
              programIdIndex: 1,
              accountKeyIndexes: [0],
              data: '',
            },
          ],
        };
        const rawBase64 = Buffer.from(buildRawVersionedTx(versionedData).serialize()).toString('base64');

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: rawBase64 },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);
      });

      it('should verify a valid v0 transaction with WP-injected durable nonce (including shifted ALT indexes)', async function () {
        const versionedData = makeAltVersionedData();
        const tx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash, { walletNonceAddress: nonceAccountKey, authWalletAddress: nonceAuthKey })
          .fromVersionedTransactionData(versionedData)
          .build();

        // Without explicit durableNonce param
        const validWithoutParam = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: tx.toBroadcastFormat() },
          wallet: walletObj,
        } as any);
        validWithoutParam.should.equal(true);

        // With matching durableNonce param
        const validWithParam = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
          txPrebuild: { txBase64: tx.toBroadcastFormat() },
          durableNonce: { walletNonceAddress: nonceAccountKey, authWalletAddress: nonceAuthKey },
          wallet: walletObj,
        } as any);
        validWithParam.should.equal(true);
      });

      it('should reject a substituted SystemProgram.transfer draining wallet funds', async function () {
        const versionedData = makeBasicVersionedData();
        const maliciousTransferIx = SystemProgram.transfer({
          fromPubkey: new PublicKey(wallet.pub),
          toPubkey: new PublicKey(attackerKey),
          lamports: 1_000_000_000,
        });
        const maliciousData = {
          versionedInstructions: [
            {
              programIdIndex: 2,
              accountKeyIndexes: [0, 1],
              data: base58.encode(maliciousTransferIx.data),
            },
          ],
          addressLookupTables: [],
          staticAccountKeys: [wallet.pub, attackerKey, SystemProgram.programId.toBase58()],
          messageHeader: {
            numRequiredSignatures: 1,
            numReadonlySignedAccounts: 0,
            numReadonlyUnsignedAccounts: 1,
          },
          recentBlockhash: blockHash,
        };
        const maliciousRaw = Buffer.from(buildRawVersionedTx(maliciousData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: maliciousRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/does not match solVersionedTransactionData/);
      });

      it('should reject modified instruction data bytes', async function () {
        const versionedData = makeBasicVersionedData();
        const tamperedData = {
          ...versionedData,
          versionedInstructions: [
            {
              ...versionedData.versionedInstructions[0],
              data: base58.encode(Buffer.from('Tampered Data', 'utf-8')),
            },
          ],
        };
        const tamperedRaw = Buffer.from(buildRawVersionedTx(tamperedData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/instruction\[0\] does not match/);
      });

      it('should reject modified instruction accountKeyIndexes', async function () {
        const versionedData = makeAltVersionedData();
        const tamperedData = {
          ...versionedData,
          versionedInstructions: [
            {
              ...versionedData.versionedInstructions[0],
              accountKeyIndexes: [0, 2, 1, 4, 5, 6],
            },
          ],
        };
        const tamperedRaw = Buffer.from(buildRawVersionedTx(tamperedData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/instruction\[0\] does not match/);
      });

      it('should reject an extra injected non-nonce instruction', async function () {
        const versionedData = makeBasicVersionedData();
        const tamperedData = {
          ...versionedData,
          versionedInstructions: [
            ...versionedData.versionedInstructions,
            {
              programIdIndex: 1,
              accountKeyIndexes: [0],
              data: base58.encode(Buffer.from('extra', 'utf-8')),
            },
          ],
        };
        const tamperedRaw = Buffer.from(buildRawVersionedTx(tamperedData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/unexpected extra instruction/);
      });

      it('should reject modified staticAccountKeys', async function () {
        const versionedData = makeAltVersionedData();
        const tamperedData = {
          ...versionedData,
          staticAccountKeys: [wallet.pub, attackerKey, extraReadonlyKey, extraProgramKey],
        };
        const tamperedRaw = Buffer.from(buildRawVersionedTx(tamperedData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/staticAccountKeys\[1\] does not match/);
      });

      it('should reject substituted ALT accountKey or lookup indexes', async function () {
        const versionedData = makeAltVersionedData();

        const tamperedAltKey = {
          ...versionedData,
          addressLookupTables: [{ ...versionedData.addressLookupTables[0], accountKey: attackerKey }],
        };
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: Buffer.from(buildRawVersionedTx(tamperedAltKey).serialize()).toString('base64') },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/addressTableLookups\[0\] does not match/);

        const tamperedAltIndexes = {
          ...versionedData,
          addressLookupTables: [{ ...versionedData.addressLookupTables[0], writableIndexes: [0, 9] }],
        };
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: {
              txBase64: Buffer.from(buildRawVersionedTx(tamperedAltIndexes).serialize()).toString('base64'),
            },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/addressTableLookups\[0\] does not match/);
      });

      it('should reject modified messageHeader flags', async function () {
        const versionedData = makeAltVersionedData();
        const tamperedHeader = {
          ...versionedData,
          messageHeader: { ...versionedData.messageHeader, numReadonlyUnsignedAccounts: 1 },
        };
        const tamperedRaw = Buffer.from(buildRawVersionedTx(tamperedHeader).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/messageHeader does not match/);
      });

      it('should reject nonce injection that escalates an existing non-signer or read-only account', async function () {
        const versionedData = makeAltVersionedData();

        // Attempt to escalate existing non-signer extraWritableKey to signer via nonce authority
        const escalatedAuthTx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash, { walletNonceAddress: nonceAccountKey, authWalletAddress: extraWritableKey })
          .fromVersionedTransactionData(versionedData)
          .build();

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: escalatedAuthTx.toBroadcastFormat() },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/cannot escalate an existing non-signer account to a signer/);

        // Attempt to escalate existing read-only extraReadonlyKey to writable via nonce account
        const escalatedNonceTx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash, { walletNonceAddress: extraReadonlyKey, authWalletAddress: nonceAuthKey })
          .fromVersionedTransactionData(versionedData)
          .build();

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: escalatedNonceTx.toBroadcastFormat() },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/cannot escalate an existing read-only account to writable/);
      });

      it('should reject mismatched durableNonce param', async function () {
        const versionedData = makeAltVersionedData();
        const tx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash, { walletNonceAddress: nonceAccountKey, authWalletAddress: nonceAuthKey })
          .fromVersionedTransactionData(versionedData)
          .build();

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tx.toBroadcastFormat() },
            durableNonce: { walletNonceAddress: attackerKey, authWalletAddress: nonceAuthKey },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/Tx durableNonce does not match/);
      });

      it('should reject fake 2-byte [0x00, 0x80] stub, legacy tx, v1 wire bytes, and trailing bytes', async function () {
        const versionedData = makeBasicVersionedData();

        // 2-byte [0x00, 0x80] buffer that passed the old stub
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: Buffer.from([0x00, 0x80]).toString('base64') },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/failed to deserialize versioned transaction/);

        // Legacy Solana transaction bytes
        const legacyTx = await factory
          .getTransferBuilder()
          .sender(wallet.pub)
          .nonce(blockHash)
          .send({ address: attackerKey, amount: '1000' })
          .build();
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: legacyTx.toBroadcastFormat() },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/not a v0 versioned transaction/);

        // v1 (0x81) wire bytes
        const v1HeaderBytes = Buffer.concat([Buffer.from([0x00, 0x81]), Buffer.alloc(64)]);
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: v1HeaderBytes.toString('base64') },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/failed to deserialize versioned transaction/);

        // Valid v0 tx with trailing smuggled byte
        const validBytes = Buffer.from(buildRawVersionedTx(versionedData).serialize());
        const trailingBytes = Buffer.concat([validBytes, Buffer.from([0x00])]);
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: trailingBytes.toString('base64') },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/non-canonical encoding or trailing bytes/);
      });

      it('should fail closed on non-customTx type, non-empty recipients, consolidation flags, or version !== 0', async function () {
        const versionedData = makeBasicVersionedData();
        const rawBase64 = Buffer.from(buildRawVersionedTx(versionedData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'transfer', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: rawBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/only supported for customTx/);

        await basecoin
          .verifyTransaction({
            txParams: {
              type: 'customTx',
              recipients: [{ address: attackerKey, amount: '1000' }],
              solVersionedTransactionData: versionedData,
            },
            txPrebuild: { txBase64: rawBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/recipients are not supported/);

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: rawBase64, consolidateId: 'consolidate-1' },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/consolidations are not supported/);

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: { ...versionedData, version: 1 } },
            txPrebuild: { txBase64: rawBase64 },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/unsupported versioned transaction version/);
      });

      it('should reject mismatched declared feePayer or wallet root absent from required signers', async function () {
        const versionedData = makeBasicVersionedData();
        const rawBase64 = Buffer.from(buildRawVersionedTx(versionedData).serialize()).toString('base64');

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: rawBase64 },
            feePayer: relayerKey,
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/does not match the declared sponsored fee payer/);

        const nonWalletData = {
          ...versionedData,
          staticAccountKeys: [relayerKey, MEMO_PROGRAM_ID],
        };
        const nonWalletRaw = Buffer.from(buildRawVersionedTx(nonWalletData).serialize()).toString('base64');
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: nonWalletData },
            txPrebuild: { txBase64: nonWalletRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/Wallet root address is not a required signer/);
      });

      it('should verify a real multi-instruction multi-ALT Jupiter v0 swap and reject tampering', async function () {
        const jupiterBase64 =
          'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAQAFDTWoM5DBCGn7cn5aV56fomo6mhD2K1c5XYhQIan41E6dG9t06ox6DMdvVuBnSEATyN/8qIq246iO5aDm1jm82x4wM40FR8Q7xSZUpUtB0lbvelaZ46oRQ2GM9hWGMukHG1EUsA1R9ZO55ClUvNMyw8IQOrfRmu3ONG50oNeluT4LgaOacN+I4d0HStcu+oh0no4XXgVUwjzk5+egiUaQDkCCjXAlSDAb46ahLAfWeKOqzO/HC/z2WgRk8RS1yc6heMZzBbR3SPDwrNvWlCZGaETaixiH9ufdOJ823Gv+MnxH1SOu6TCsX1+TMskj94D3NElDpado8okFQbUuzaijU9oAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIyXJY9OJInxuz0QKRSODYMLWhOZ2v8QhASOe9jb6fhZAwZGb+UhFzL/7K26csOb57yM5bvF9xJrLEObOkAAAAAEedVb8jHAbu50xW7OaBUH/bGy3qP0jlECsc2iVrwTjwbd9uHXZaGT2cvhRs7reawctIXtX1s3kTqM9YV+/wCp+mGpF4I4ZrV12bapJ7p61Babt3ty7HYDUKtMso38OYgHCgAFAooyBAAKAAkDoQ4BAAAAAAAIAgAFDAIAAAAwKyIAAAAAAAsFBQAgDAgJk/F7ZPSErnb/CQYABwAdCAwBAQs/HgAFDg0HIB0MDBwLJg8mEBIODSAdESYeDAwkJgIDBgsmGyYWGQ4EICUaJh4MDCQmGBcBCyIjDCEeBA0VExQfMtGYU5N8/tjpC0ANAwAAAAAAWqwAAAAAAAAyAAAAAAADAAAAJiwaAAMm5AwAAgoQJwIDDAMFAAABCQQpv5UHKk+/BN9xdZPnOLzMIScoFcJHGoDZ+fVVsNSEJQI0IwUAKA4CFyo9SDjsPdfWXAdMF0mu2+xZbw9rbR6rzNAEeFkLmyKwBGBmYWUAMHCJ6Oi0A1Qjpjp1Yv3xP+sPLm2qJ//TKZd5Z9KzjvEDwb3CA77DwOtKd1MCu6h4XJjC42yc8TcL92nhzFUR6HLW3XrAIZOvBo6Ki5CRjQOMk5Q=';
        const original = VersionedTransaction.deserialize(Buffer.from(jupiterBase64, 'base64'));
        const staticAccountKeys = original.message.staticAccountKeys.map((k) => k.toBase58());
        staticAccountKeys[0] = wallet.pub;

        const versionedData: VersionedTransactionData = {
          versionedInstructions: original.message.compiledInstructions.map((ix) => ({
            programIdIndex: ix.programIdIndex,
            accountKeyIndexes: ix.accountKeyIndexes,
            data: base58.encode(ix.data),
          })),
          addressLookupTables: (original.message.addressTableLookups ?? []).map((lookup) => ({
            accountKey: lookup.accountKey.toBase58(),
            writableIndexes: lookup.writableIndexes,
            readonlyIndexes: lookup.readonlyIndexes,
          })),
          staticAccountKeys,
          messageHeader: original.message.header,
          recentBlockhash: original.message.recentBlockhash,
        };

        const built = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash)
          .fromVersionedTransactionData(versionedData)
          .build();

        const valid = await basecoin.verifyTransaction({
          txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
          txPrebuild: { txHex: Buffer.from(built.toBroadcastFormat(), 'base64').toString('hex') },
          wallet: walletObj,
        } as any);
        valid.should.equal(true);

        // Tamper with one instruction inside the Jupiter swap
        const tamperedData: VersionedTransactionData = {
          ...versionedData,
          versionedInstructions: versionedData.versionedInstructions.map((ix, i) =>
            i === versionedData.versionedInstructions.length - 1
              ? { ...ix, data: base58.encode(Buffer.from([0xde, 0xad, 0xbe, 0xef])) }
              : ix
          ),
        };
        const tamperedRaw = Buffer.from(buildRawVersionedTx(tamperedData).serialize()).toString('base64');
        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', recipients: [], solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedRaw },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/instruction\[\d+\] does not match/);
      });

      it('should reject a valid WP-injected nonce paired with a tampered user instruction', async function () {
        const versionedData = makeAltVersionedData();
        const tamperedUserData: VersionedTransactionData = {
          ...versionedData,
          versionedInstructions: [
            {
              ...versionedData.versionedInstructions[0],
              data: base58.encode(Buffer.from([9, 9, 9, 9])),
            },
          ],
        };
        const tamperedWithNonceTx = await factory
          .getCustomInstructionBuilder()
          .sender(wallet.pub)
          .nonce(blockHash, { walletNonceAddress: nonceAccountKey, authWalletAddress: nonceAuthKey })
          .fromVersionedTransactionData(tamperedUserData)
          .build();

        await basecoin
          .verifyTransaction({
            txParams: { type: 'customTx', solVersionedTransactionData: versionedData },
            txPrebuild: { txBase64: tamperedWithNonceTx.toBroadcastFormat() },
            durableNonce: { walletNonceAddress: nonceAccountKey, authWalletAddress: nonceAuthKey },
            wallet: walletObj,
          } as any)
          .should.be.rejectedWith(/instruction\[1\] does not match/);
      });
    });
  });

  describe('getAmountBasedOnEndianness', () => {
    let originalArch: string;

    beforeEach(() => {
      originalArch = process.arch;
    });

    afterEach(() => {
      Object.defineProperty(process, 'arch', {
        value: originalArch,
        writable: true,
        configurable: true,
      });
    });

    it('should return amount unchanged on non-s390x architectures', function () {
      Object.defineProperty(process, 'arch', {
        value: 'x64',
        writable: true,
        configurable: true,
      });

      getAmountBasedOnEndianness('300000').should.equal('300000');
      getAmountBasedOnEndianness('10000').should.equal('10000');
      getAmountBasedOnEndianness('504403158265495552').should.equal('504403158265495552');
    });

    it('should byte-swap small amounts on s390x (small becomes huge)', function () {
      Object.defineProperty(process, 'arch', {
        value: 's390x',
        writable: true,
        configurable: true,
      });

      // Small amount 10,000 (0x2710) swaps to 1,163,899,028,698,562,560
      getAmountBasedOnEndianness('10000').should.equal('1163899028698562560');
    });

    it('should byte-swap large amounts on s390x (large becomes tiny)', function () {
      Object.defineProperty(process, 'arch', {
        value: 's390x',
        writable: true,
        configurable: true,
      });

      // Large amount 504,403,158,265,495,552 (0x0700000000000000) swaps to 7
      getAmountBasedOnEndianness('504403158265495552').should.equal('7');
    });

    it('should handle numeric input', function () {
      Object.defineProperty(process, 'arch', {
        value: 's390x',
        writable: true,
        configurable: true,
      });

      // Should work with numbers, not just strings
      getAmountBasedOnEndianness(10000).should.equal('1163899028698562560');
    });

    it('should handle standard transaction amounts on s390x', function () {
      Object.defineProperty(process, 'arch', {
        value: 's390x',
        writable: true,
        configurable: true,
      });

      // Standard amount 300,000 (0x493E0) swaps to large value
      const result = getAmountBasedOnEndianness('300000');
      // Verify it's different (swapped)
      result.should.not.equal('300000');
      // Verify swapping back gives original
      getAmountBasedOnEndianness(result).should.equal('300000');
    });

    it('should handle invalid input gracefully', function () {
      Object.defineProperty(process, 'arch', {
        value: 's390x',
        writable: true,
        configurable: true,
      });

      // Invalid BigInt input should return original string
      getAmountBasedOnEndianness('not-a-number').should.equal('not-a-number');
    });
  });

  it('should accept valid address', function () {
    goodAddresses.forEach((addr) => {
      basecoin.isValidAddress(addr).should.equal(true);
    });
  });

  it('should reject invalid address', function () {
    badAddresses.forEach((addr) => {
      basecoin.isValidAddress(addr).should.equal(false);
    });
  });

  it('should check valid pub keys', function () {
    keyPair.should.have.property('pub');
    basecoin.isValidPub(keyPair.pub).should.equal(true);
  });

  it('should check an invalid pub keys', function () {
    const badPubKey = keyPair.pub.slice(0, keyPair.pub.length - 1) + '-';
    basecoin.isValidPub(badPubKey).should.equal(false);
  });

  it('should check valid prv keys', function () {
    keyPair.should.have.property('prv');
    basecoin.isValidPrv(keyPair.prv).should.equal(true);
  });

  it('should check an invalid prv keys', function () {
    const badPrvKey = keyPair.prv ? keyPair.prv.slice(0, keyPair.prv.length - 1) + '-' : undefined;
    basecoin.isValidPrv(badPrvKey as string).should.equal(false);
  });

  describe('Parse Transactions:', () => {
    it('should parse an unsigned transfer transaction', async function () {
      const parsedTransaction = await basecoin.parseTransaction({
        txBase64: testData.rawTransactions.transfer.unsigned,
        feeInfo: {
          fee: '5000',
        },
      });

      parsedTransaction.should.deepEqual({
        inputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: 305000,
          },
        ],
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
          },
        ],
      });
    });

    it('should parse a signed transfer transaction', async function () {
      const parsedTransaction = await basecoin.parseTransaction({
        txBase64: testData.rawTransactions.transfer.signed,
        feeInfo: {
          fee: '5000',
        },
      });

      parsedTransaction.should.deepEqual({
        inputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: 305000,
          },
        ],
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
          },
        ],
      });
    });

    it('should parse an unsigned wallet init transaction', async function () {
      const parsedTransaction = await basecoin.parseTransaction({
        txBase64: testData.rawTransactions.walletInit.unsigned,
        feeInfo: {
          fee: '5000',
        },
      });

      parsedTransaction.should.deepEqual({
        inputs: [
          {
            address: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            amount: 310000,
          },
        ],
        outputs: [
          {
            address: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            amount: '300000',
          },
        ],
      });
    });

    it('should parse a signed wallet init transaction', async function () {
      const parsedTransaction = await basecoin.parseTransaction({
        txBase64: testData.rawTransactions.walletInit.signed,
        feeInfo: {
          fee: '5000',
        },
      });

      parsedTransaction.should.deepEqual({
        inputs: [
          {
            address: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            amount: 310000,
          },
        ],
        outputs: [
          {
            address: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            amount: '300000',
          },
        ],
      });
    });

    it('should parse an unsigned transfer token transaction', async function () {
      const parsedTransaction = await basecoin.parseTransaction({
        txBase64: testData.rawTransactions.transferToken.unsigned,
        feeInfo: {
          fee: '5000',
        },
      });

      parsedTransaction.should.deepEqual({
        inputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: 5000,
          },
        ],
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
            tokenName: 'tsol:usdc',
          },
        ],
      });
    });

    it('should parse a signed transfer token transaction', async function () {
      const parsedTransaction = await basecoin.parseTransaction({
        txBase64: testData.rawTransactions.transferToken.signed,
        feeInfo: {
          fee: '5000',
        },
      });

      parsedTransaction.should.deepEqual({
        inputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: 5000,
          },
        ],
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
            tokenName: 'tsol:usdc',
          },
        ],
      });
    });
  });

  describe('Explain Transactions:', () => {
    it('should explain an unsigned transfer transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.transfer.unsigned,
        feeInfo: {
          fee: '5000',
        },
      });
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
        outputAmount: '300000',
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
          },
        ],
        inputs: [
          {
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            value: '300000',
          },
        ],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: {
          authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain a signed transfer transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.transfer.signed,
        feeInfo: {
          fee: '5000',
        },
      });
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
        id: '2XFxGfXddKWnqGaMAsfNL8HgXqDvjBL2Ae28KWrRvg9bQBmCrpHYVDacuZFeAUyYwjXG6ey2jTARX5VQCnj7SF4L',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '300000',
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
          },
        ],
        inputs: [
          {
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            value: '300000',
          },
        ],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: {
          authWalletAddress: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain an unsigned wallet init transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.walletInit.unsigned,
        feeInfo: {
          fee: '5000',
        },
      });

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
        outputAmount: '300000',
        outputs: [
          {
            address: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            amount: '300000',
          },
        ],
        inputs: [
          {
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            value: '300000',
          },
        ],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '10000',
          feeRate: 5000,
        },
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: undefined,
        memo: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain a signed wallet init transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.walletInit.signed,
        feeInfo: {
          fee: '5000',
        },
      });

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
        id: '7TkU8wLgXDeLFbVydtg6mqMsp9GatsetitSngysgjxFhofKSUcLPBoKPHciLeGEfJFMsqezpZmGRSFQTBy7ZDsg',
        type: 'WalletInitialization',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '300000',
        outputs: [
          {
            address: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
            amount: '300000',
          },
        ],
        inputs: [
          {
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            value: '300000',
          },
        ],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '10000',
          feeRate: 5000,
        },
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: undefined,
        memo: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain an unsigned token transfer transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.transferToken.unsigned,
        feeInfo: {
          fee: '5000',
        },
      });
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
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
            tokenName: 'tsol:usdc',
          },
        ],
        inputs: [
          {
            address: '12f6D3WubGVeQoH2m8kTvvcrasWdXWwtVzUCyRNDZxA2',
            value: '300000',
          },
        ],
        feePayer: '12f6D3WubGVeQoH2m8kTvvcrasWdXWwtVzUCyRNDZxA2',
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: {
          authWalletAddress: '12f6D3WubGVeQoH2m8kTvvcrasWdXWwtVzUCyRNDZxA2',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain a signed token transfer transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.transferToken.signed,
        feeInfo: {
          fee: '5000',
        },
      });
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
        id: '2ticU4ZkEqdTHULr6LobTgWBhim6E7wSscDhM4gzyuGUmQyUwLYhoqaifuvwmNzzEf1T5aefVcgMQkSHdJ5nsrfZ',
        type: 'Send',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [
          {
            address: 'CP5Dpaa42RtJmMuKqCQsLwma5Yh3knuvKsYDFX85F41S',
            amount: '300000',
            tokenName: 'tsol:usdc',
          },
        ],
        inputs: [
          {
            address: '12f6D3WubGVeQoH2m8kTvvcrasWdXWwtVzUCyRNDZxA2',
            value: '300000',
          },
        ],
        feePayer: '12f6D3WubGVeQoH2m8kTvvcrasWdXWwtVzUCyRNDZxA2',
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi',
        durableNonce: {
          authWalletAddress: '12f6D3WubGVeQoH2m8kTvvcrasWdXWwtVzUCyRNDZxA2',
          walletNonceAddress: '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain activate staking transaction', async function () {
      const tx = await factory
        .getStakingActivateBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .amount(amount)
        .validator(validator.pub)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: txToBroadcastFormat,
        feeInfo: {
          fee: '5000',
        },
      });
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
            address: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
            value: '10000',
          },
        ],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '10000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain deactivate staking transaction', async function () {
      const tx = await factory
        .getStakingDeactivateBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: txToBroadcastFormat,
        feeInfo: {
          fee: '5000',
        },
      });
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
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain withdraw staking transaction', async function () {
      const tx = await factory
        .getStakingWithdrawBuilder()
        .stakingAddress(stakeAccount.pub)
        .sender(wallet.pub)
        .nonce(blockHash)
        .amount(amount)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: txToBroadcastFormat,
        feeInfo: {
          fee: '5000',
        },
      });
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
            address: '7dRuGFbU2y2kijP6o1LYNzVyz4yf13MooqoionCzv5Za',
            value: '10000',
          },
        ],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '5000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [],
        ataOwnerMap: {},
      });
    });

    it('should explain create ATA transaction', async function () {
      const tokenName = 'tsol:usdc';
      const rentExemptAmount = '3000000';
      const tx = await factory
        .getAtaInitializationBuilder()
        .sender(wallet.pub)
        .nonce(blockHash)
        .mint(tokenName)
        .rentExemptAmount(rentExemptAmount)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: txToBroadcastFormat,
        feeInfo: {
          fee: '5000',
        },
        tokenAccountRentExemptAmount: rentExemptAmount,
      });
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
        type: 'AssociatedTokenAccountInitialization',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [],
        inputs: [],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '3005000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [
          {
            address: '141BFNem3pknc8CzPVLv1Ri3btgKdCsafYP5nXwmXfxU',
            tokenAddress: 'F4uLeXJoFz3hw13MposuwaQbMcZbCjqvEGPPeRRB1Byf',
            tokenName: 'tsol:usdc',
          },
        ],
        ataOwnerMap: {
          '141BFNem3pknc8CzPVLv1Ri3btgKdCsafYP5nXwmXfxU': '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        },
      });
    });

    it('should explain create multi ATA transaction', async function () {
      const recipients = [
        {
          ownerAddress: wallet.pub,
          tokenName: 'tsol:usdc',
        },
        {
          ownerAddress: durableNonce.walletNonceAddress,
          tokenName: 'tsol:ray',
        },
      ];
      const rentExemptAmount = '3000000';
      const tx = await factory
        .getAtaInitializationBuilder()
        .sender(wallet.pub)
        .nonce(blockHash)
        .enableToken(recipients[0])
        .enableToken(recipients[1])
        .rentExemptAmount(rentExemptAmount)
        .memo('test memo')
        .fee({ amount: 5000 })
        .build();
      const txToBroadcastFormat = tx.toBroadcastFormat();
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: txToBroadcastFormat,
        feeInfo: {
          fee: '5000',
        },
        tokenAccountRentExemptAmount: rentExemptAmount,
      });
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
        type: 'AssociatedTokenAccountInitialization',
        changeOutputs: [],
        changeAmount: '0',
        outputAmount: '0',
        outputs: [],
        inputs: [],
        feePayer: '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
        fee: {
          fee: '6005000',
          feeRate: 5000,
        },
        memo: 'test memo',
        blockhash: '5ne7phA48Jrvpn39AtupB8ZkCCAy8gLTfpGihZPuDqen',
        durableNonce: undefined,
        tokenEnablements: [
          {
            address: '141BFNem3pknc8CzPVLv1Ri3btgKdCsafYP5nXwmXfxU',
            tokenAddress: 'F4uLeXJoFz3hw13MposuwaQbMcZbCjqvEGPPeRRB1Byf',
            tokenName: 'tsol:usdc',
          },
          {
            address: '9KaLinZFNW5chL4J8UoKnTECppWVMz3ewgx4FAkxUDcf',
            tokenAddress: '9kLJoGbMgSteptkhKKuh7ken4JEvHrT83157ezEGrZ7R',
            tokenName: 'tsol:ray',
          },
        ],
        ataOwnerMap: {
          '141BFNem3pknc8CzPVLv1Ri3btgKdCsafYP5nXwmXfxU': '5hr5fisPi6DXNuuRpm5XUbzpiEnmdyxXuBDTwzwZj5Pe',
          '9KaLinZFNW5chL4J8UoKnTECppWVMz3ewgx4FAkxUDcf': '8Y7RM6JfcX4ASSNBkrkrmSbRu431YVi9Y3oLFnzC2dCh',
        },
      });
    });

    it('should explain an unsigned token transfer with ATA creation transaction', async function () {
      const explainedTransaction = await basecoin.explainTransaction({
        txBase64: testData.rawTransactions.tokenTransferWithAtaCreation.unsigned,
        feeInfo: {
          fee: '5000',
        },
        tokenAccountRentExemptAmount: '3000000',
      });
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
            address: '2eKjVtzV3oPTXFdtRSDj3Em9k1MV7k8WjKkBszQUwizS',
            amount: '10000',
            tokenName: 'tsol:usdc',
          },
        ],
        inputs: [
          {
            address: '5U3bH5b6XtG99aVWLqwVzYPVpQiFHytBD68Rz2eFPZd7',
            value: '10000',
          },
        ],
        feePayer: '5U3bH5b6XtG99aVWLqwVzYPVpQiFHytBD68Rz2eFPZd7',
        fee: { fee: '3005000', feeRate: 5000 },
        memo: undefined,
        blockhash: '27E3MXFvXMUNYeMJeX1pAbERGsJfUbkaZTfgMgpmNN5g',
        durableNonce: undefined,
        tokenEnablements: [
          {
            address: '2eKjVtzV3oPTXFdtRSDj3Em9k1MV7k8WjKkBszQUwizS',
            tokenAddress: 'F4uLeXJoFz3hw13MposuwaQbMcZbCjqvEGPPeRRB1Byf',
            tokenName: 'tsol:usdc',
          },
        ],
        ataOwnerMap: {
          '2eKjVtzV3oPTXFdtRSDj3Em9k1MV7k8WjKkBszQUwizS': 'C4zCqCaDm4D78zgaH3CeBEEBEAoMNhzSCj23qE92ndiP',
        },
      });
    });
  });

  describe('Keypair:', () => {
    it('should generate a keypair from random seed', function () {
      should.throws(() => basecoin.generateKeyPair('placeholder' as any), 'generateKeyPair method not implemented');
    });

    it('should generate a keypair from a seed', function () {
      should.throws(() => basecoin.generateKeyPair('placeholder' as any), 'generateKeyPair method not implemented');
    });
  });

  describe('Sign transaction:', () => {
    it('should sign transaction', async function () {
      const signed: any = await basecoin.signTransaction({
        txPrebuild: {
          txBase64: resources.RAW_TX_UNSIGNED,
          keys: [resources.accountWithSeed.publicKey.toString()],
        },
        prv: resources.accountWithSeed.privateKey.base58,
      } as any);
      signed.txHex.should.equal(resources.RAW_TX_SIGNED);
    });

    it('should handle txHex and txBase64 interchangeably', async function () {
      const signed: any = await basecoin.signTransaction({
        txPrebuild: {
          txHex: resources.RAW_TX_UNSIGNED,
          keys: [resources.accountWithSeed.publicKey.toString()],
        },
        prv: resources.accountWithSeed.privateKey.base58,
      } as any);
      signed.txHex.should.equal(resources.RAW_TX_SIGNED);
    });

    it('should throw invalid transaction when sign with public key', async function () {
      await basecoin
        .signTransaction({
          txPrebuild: {
            txBase64: resources.RAW_TX_UNSIGNED,
            keys: [resources.accountWithSeed.publicKey.toString()],
          },
          prv: resources.accountWithSeed.publicKey,
        } as any)
        .should.be.rejectedWith('Invalid key');
    });
  });

  describe('Sign message', () => {
    it('should sign message', async function () {
      const signed = await basecoin.signMessage(keypair, 'signed message');
      signed
        .toString('base64')
        .should.equal('s+7d/8aW/twfM/0wLSKOGxd9+LhDIiz/g0FfJ39ylJhQIkjK0RYPm/Y+gdeJ5DIy6K6h6gCXXESDomlv12DBBQ==');
    });

    it('should sign string as its UTF-8 bytes', async function () {
      const message = 'hello from solana';
      const signed = await basecoin.signMessage(keypair, message);
      const pub = new PublicKey(keypair.pub).toBytes();
      nacl.sign.detached
        .verify(new Uint8Array(Buffer.from(message, 'utf8')), new Uint8Array(signed), pub)
        .should.be.true();
    });

    it('should sign buffer bytes exactly, never their base58 rendering', async function () {
      const message = Buffer.from('hello from solana', 'utf8');
      const signed = await basecoin.signMessage(keypair, message);
      const pub = new PublicKey(keypair.pub).toBytes();
      nacl.sign.detached.verify(new Uint8Array(message), new Uint8Array(signed), pub).should.be.true();
      const base58StringBytes = Buffer.from(base58.encode(message), 'utf8');
      nacl.sign.detached.verify(new Uint8Array(base58StringBytes), new Uint8Array(signed), pub).should.be.false();
    });
    it('shouldnt sign message when message is undefined', async function () {
      await basecoin
        .signMessage(keypair, undefined as any)
        .should.be.rejectedWith(
          'The first argument must be of type string or an instance of Buffer, ArrayBuffer, or Array or an Array-like Object. Received undefined'
        );
    });
  });

  describe('Validate signable message', () => {
    const siwsAddress = '8knfAmJm9BmaX9mZWjAdHBcYPYp3LmuykRQnGwkWQCyj';
    const buildSiws = (statement?: string): string =>
      [
        'example.com wants you to sign in with your Solana account:',
        siwsAddress,
        '',
        ...(statement ? [statement, ''] : []),
        'Version: 1',
        'Chain ID: mainnet',
        'Nonce: 31a6bab5',
        'Issued At: 2026-09-21T10:00:00Z',
      ].join('\n');
    // adding a statement line to the no-statement template adds its bytes + 2 newlines
    const siwsOfSize = (byteLength: number): string =>
      buildSiws('x'.repeat(byteLength - Buffer.byteLength(buildSiws()) - 2));
    const validMessage = {
      messageRaw: buildSiws(),
      messageStandardType: MessageStandardType.SIMPLE,
      signerAddress: keypair.pub,
    };

    it('should accept a valid SIMPLE message', function () {
      (() => basecoin.validateSignableMessage(validMessage)).should.not.throw();
    });

    it('should accept messageRaw of exactly MAX_SOL_MESSAGE_BYTES', function () {
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: siwsOfSize(MAX_SOL_MESSAGE_BYTES),
        })).should.not.throw();
    });

    it('should reject empty messageRaw', function () {
      (() => basecoin.validateSignableMessage({ ...validMessage, messageRaw: '' })).should.throw(
        /messageRaw is required to sign a SOL message/
      );
    });

    it('should reject messageRaw over MAX_SOL_MESSAGE_BYTES', function () {
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: siwsOfSize(MAX_SOL_MESSAGE_BYTES + 1),
        })).should.throw(/SOL message exceeds maximum size/);
    });

    it('should measure messageRaw in UTF-8 bytes, not characters', function () {
      const fillBytes = MAX_SOL_MESSAGE_BYTES - Buffer.byteLength(buildSiws()) - 2;
      const multibyteStatement =
        'é'.repeat(Math.floor(fillBytes / 2)) + 'x'.repeat(fillBytes - Math.floor(fillBytes / 2) * 2);
      const messageAtCap = buildSiws(multibyteStatement);
      messageAtCap.length.should.be.below(MAX_SOL_MESSAGE_BYTES);
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: messageAtCap,
        })).should.not.throw();
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: messageAtCap + 'é',
        })).should.throw(/SOL message exceeds maximum size/);
    });

    it('should accept a SIWS message with a lone Nonce field (advanced fields optional)', function () {
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: [
            'example.com wants you to sign in with your Solana account:',
            siwsAddress,
            '',
            'Nonce: 31a6bab5',
          ].join('\n'),
        })).should.not.throw();
    });

    it('should reject plain text messages (non-SIWS)', function () {
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: 'hello from solana',
        })).should.throw(/message is not a valid SIWS message/);
    });

    it('should reject JSON messages (non-SIWS)', function () {
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: '{"action":"login"}',
        })).should.throw(/message is not a valid SIWS message/);
    });

    it('should reject malformed SIWS messages', function () {
      const outOfOrder = [
        'example.com wants you to sign in with your Solana account:',
        siwsAddress,
        '',
        'Nonce: 31a6bab5',
        'Version: 1',
        'Chain ID: mainnet',
        'Issued At: 2026-09-21T10:00:00Z',
      ].join('\n');
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageRaw: outOfOrder,
        })).should.throw(/message is not a valid SIWS message/);
    });

    it('should reject non-SIMPLE message standards', function () {
      (() =>
        basecoin.validateSignableMessage({
          ...validMessage,
          messageStandardType: MessageStandardType.EIP191,
        })).should.throw(/SOL message signing supports only the SIMPLE standard/);
    });

    it('should reject missing signerAddress', function () {
      (() => basecoin.validateSignableMessage({ ...validMessage, signerAddress: undefined })).should.throw(
        /signerAddress is required to sign a SOL message/
      );
    });
  });

  describe('Get Signing Payload', () => {
    it('should return a valid signing payload', async function () {
      const factory = getBuilderFactory(basecoin.getChain());
      const rebuiltSignablePayload = (await factory.from(resources.TRANSFER_UNSIGNED_TX_WITH_MEMO).build())
        .signablePayload;
      const signingPayload = await basecoin.getSignablePayload(resources.TRANSFER_UNSIGNED_TX_WITH_MEMO);
      signingPayload.should.be.deepEqual(rebuiltSignablePayload);
    });

    it('should build CloseAssociatedTokenAccount txn builder from raw txn', async function () {
      const factory = getBuilderFactory(basecoin.getChain());
      const txnBuilder = factory.from(resources.TRANSFER_UNSIGNED_TX_CLOSE_ATA);
      assert.ok(txnBuilder);
    });
  });

  describe('Presign transaction', () => {
    const txRequestId = 'txRequestId';
    let sandbox: sinon.SinonSandbox;

    beforeEach(() => {
      sandbox = sinon.createSandbox();
    });

    afterEach(() => {
      sandbox.verifyAndRestore();
    });

    it('should rebuild tx request for hot wallets', async () => {
      const rebuiltTx: TxRequest = {
        txRequestId,
        unsignedTxs: [
          {
            serializedTxHex: 'deadbeef',
            signableHex: 'serializedTxHex',
            derivationPath: 'm/0',
          },
        ],
        transactions: [],
        date: new Date().toISOString(),
        intent: {
          intentType: 'payment',
        },
        latest: true,
        state: 'pendingUserSignature',
        walletType: 'hot',
        walletId: 'walletId',
        policiesChecked: true,
        version: 1,
        userId: 'userId',
      };

      const stubTssUtils = sandbox.createStubInstance(TssUtils);
      stubTssUtils.deleteSignatureShares.resolves([]);
      stubTssUtils.getTxRequest.resolves(rebuiltTx);

      const hotWallet = {
        type: 'hot',
      };
      const presignedTransaction: any = await basecoin.presignTransaction({
        walletData: hotWallet,
        tssUtils: stubTssUtils,
        txPrebuild: {
          txRequestId,
        },
      } as any);

      presignedTransaction.walletData.should.deepEqual(hotWallet);
      presignedTransaction.txPrebuild.should.deepEqual(rebuiltTx);
      presignedTransaction.txHex.should.equal(rebuiltTx.unsignedTxs[0].serializedTxHex);
    });

    it('should do nothing for non-hot wallets', async () => {
      const coldWallet = {
        type: 'cold',
      };

      const presignedTransaction = await basecoin.presignTransaction({
        walletData: coldWallet,
      } as any);
      presignedTransaction.should.deepEqual({
        walletData: coldWallet,
      });
    });

    it('should error if txRequestId is missing', async () => {
      const hotWallet = {
        type: 'hot',
      };
      await basecoin
        .presignTransaction({
          walletData: hotWallet,
          txPrebuild: {},
        } as any)
        .should.rejectedWith('Missing txRequestId');
    });
  });

  describe('API Key parameter:', () => {
    // Test the getPublicNodeUrl method directly
    it('should append apiKey to node URL when provided', function () {
      // Access the protected method using type casting
      const url = (basecoin as any).getPublicNodeUrl('test-api-key-123');
      url.should.equal(`${Environments.test.solAlchemyNodeUrl}/test-api-key-123`);
    });

    it('should use regular node URL when apiKey is not provided', function () {
      // Access the protected method using type casting
      const url = (basecoin as any).getPublicNodeUrl();
      url.should.equal(Environments.test.solNodeUrl);
    });
  });

  describe('Recover Transactions:', () => {
    const sandBox = sinon.createSandbox();
    const coin = coins.get('tsol');
    const usdtMintAddress = '9cgpBeNZ2HnLda7NWaaU1i3NyTstk2c4zCMUcoAGsi9C';
    const t22mintAddress = '5NR1bQwLWqjbkhbQ1hx72HKJybbuvwkDnUZNoAZ2VhW6';
    let callBack: sinon.SinonStub;

    beforeEach(() => {
      callBack = sandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);

      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getLatestBlockhash',
            params: [
              {
                commitment: 'finalized',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getBlockhashResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getFeeForMessage',
            params: [
              sinon.match.string,
              {
                commitment: 'finalized',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getFeesForMessageResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getMinimumBalanceForRentExemption',
            params: [165],
          },
        })
        .resolves(testData.SolResponses.getMinimumBalanceForRentExemptionResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.accountInfo.bs58EncodedPublicKey],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.accountInfo.bs58EncodedPublicKeyNoFunds],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseNoFunds);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.accountInfo.bs58EncodedPublicKeyM1Derivation],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseM1Derivation);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.accountInfo.bs58EncodedPublicKeyM2Derivation],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseM2Derivation);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.accountInfo.bs58EncodedPublicKeyWithManyTokens],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseM2Derivation);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.closeATAkeys.closeAtaAddress],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseM2Derivation);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.closeATAkeys.bs58EncodedPublicKey],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseM2Derivation);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [
              testData.closeATAkeys.closeAtaAddress,
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenInfoResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [
              testData.keys.durableNoncePubKey,
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.keys.destinationPubKey,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.accountInfo.bs58EncodedPublicKey,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.keys.destinationPubKey2,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.keys.destinationPubKey2,
              {
                programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerForSol2022Response2);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress0,
              {
                programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerForSol2022Response);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress0,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse2);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress4,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse3);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.wrwUser.walletAddress0],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.keys.destinationPubKey,
              {
                programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'sendTransaction',
            params: sinon.match.array,
          },
        })
        .onCall(0)
        .resolves(testData.SolResponses.broadcastTransactionResponse)
        .onCall(1)
        .resolves(testData.SolResponses.broadcastTransactionResponse1);
    });

    afterEach(() => {
      sandBox.restore();
    });

    it('should take OVC output and generate a signed sweep transaction', async function () {
      const params = testData.ovcResponse;
      const recoveryTxn = await basecoin.createBroadcastableSweepTransaction(params);
      recoveryTxn.transactions[0].serializedTx.should.equal(
        'AvR+L909kzRq6NuaUe9F6Jt97MOiFs7jpW8MuOrwz4EbKF40d31dci/bgLTq4gpk/Hh3s5cA8FtbLkDQr15PqAE7yd8LOXvsLtO2REqMM/OCZ8wItfsqfTfia2xIfibRW3wHgw63jiaojbXeSqaYajJ/Ca7YwBUz5blydI3fYLgPAgECBsLVtfT7mpvNii8wPk0G942N7TAHE/RW2iq/8LPqAYWqBRo0vIrNQ4djl2+Wh2EVBQ9zgoVTVm0RHXrIv/6/WHxPX1mHv+JqpmAT79ltNjYPK0M2yR+ZMln7VgUTBWFNQvLqE/j/nXlY2/JpxuNr/fXLXEPeS04dPvt9qz1dAoYEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGp9UXGSxWjuCKhF9z0peIzwNcMUWyGrNE2AYuqUAAADpiH20cxLj7KnOaoI5ANNoPxYjs472FdjDeMPft3kXdAgQDAgUBBAQAAAAEAgADDAIAAADwopo7AAAAAA=='
      );
      (recoveryTxn.transactions[0].scanIndex ?? 0).should.equal(0);
      (recoveryTxn.lastScanIndex ?? 0).should.equal(0);
    });

    it('should take sol 2022 token OVC output and generate a signed sweep transaction', async function () {
      const params = testData.ovcResponse;
      const recoveryTxn = await basecoin.createBroadcastableSweepTransaction(params);
      recoveryTxn.transactions[0].serializedTx.should.equal(
        'AvR+L909kzRq6NuaUe9F6Jt97MOiFs7jpW8MuOrwz4EbKF40d31dci/bgLTq4gpk/Hh3s5cA8FtbLkDQr15PqAE7yd8LOXvsLtO2REqMM/OCZ8wItfsqfTfia2xIfibRW3wHgw63jiaojbXeSqaYajJ/Ca7YwBUz5blydI3fYLgPAgECBsLVtfT7mpvNii8wPk0G942N7TAHE/RW2iq/8LPqAYWqBRo0vIrNQ4djl2+Wh2EVBQ9zgoVTVm0RHXrIv/6/WHxPX1mHv+JqpmAT79ltNjYPK0M2yR+ZMln7VgUTBWFNQvLqE/j/nXlY2/JpxuNr/fXLXEPeS04dPvt9qz1dAoYEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGp9UXGSxWjuCKhF9z0peIzwNcMUWyGrNE2AYuqUAAADpiH20cxLj7KnOaoI5ANNoPxYjs472FdjDeMPft3kXdAgQDAgUBBAQAAAAEAgADDAIAAADwopo7AAAAAA=='
      );
      (recoveryTxn.transactions[0].scanIndex ?? 0).should.equal(0);
      (recoveryTxn.lastScanIndex ?? 0).should.equal(0);
    });

    it('should take consolidation OVC output and generate multiple signed sweep transactions', async function () {
      const params = testData.ovcResponse2;
      const recoveryTxn = await basecoin.createBroadcastableSweepTransaction(params);
      recoveryTxn.transactions[0].serializedTx.should.equal(
        'AtQPLzOmLuKwHY6N5XoJIZK/T7W10uYWm/MRte3GFUdl+w3gHLjSa9H66WSfFNubQxIPckxJDyltkP7ksLDf9QgBNJM2UWbBUH5wT0JJHILlhCs33HX8DeE/8Tdsw6tGfZoMhCnSKv6TPWtBxy7Sb6sW8ksCUPnAWuHGGKmgjEMBAgECBmLrqxJrY2kbN/tcrQw3P8P15OljFGabFJAKBrUO1grNBRo0vIrNQ4djl2+Wh2EVBQ9zgoVTVm0RHXrIv/6/WHxPX1mHv+JqpmAT79ltNjYPK0M2yR+ZMln7VgUTBWFNQsLVtfT7mpvNii8wPk0G942N7TAHE/RW2iq/8LPqAYWqAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGp9UXGSxWjuCKhF9z0peIzwNcMUWyGrNE2AYuqUAAAIZQniiS73D6mwfpnfhVMC4lyYJtRSrmoZpF7yIlUdIDAgQDAgUBBAQAAAAEAgADDAIAAADwPc0dAAAAAA=='
      );
      (recoveryTxn.transactions[0].scanIndex ?? 0).should.equal(1);
      recoveryTxn.transactions[1].serializedTx.should.equal(
        'AuLhOA5zmOBZR85lo+nKdTopVwJAMrMp6NW+8UnGNsSBSpBkqfWZQqSg9s+7aTlXezm5vxol+Pl6t7PpVNTOHwLcp9xJp3TFHdivEbhwJKldR4Ny+pasoFx+Bgk8q6g1iNiq7XSi1Ov3bs7euMkTj7nDRFqP8lv7xLTcvrBm9OQJAgECBp14ImBCdmVROlw0UveYS1MvG/ljCRI3MJTFmsxuXEoWBRo0vIrNQ4djl2+Wh2EVBQ9zgoVTVm0RHXrIv/6/WHw0hyxvpVwtIx9/zeX2O16eTrY+aKIh1mdKg4MMg0eyxMLVtfT7mpvNii8wPk0G942N7TAHE/RW2iq/8LPqAYWqAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGp9UXGSxWjuCKhF9z0peIzwNcMUWyGrNE2AYuqUAAAC7ws1XFslinwgtpISUViVWIVTHyD2Q0qj24YjKmrAmXAgQDAgUBBAQAAAAEAgADDAIAAADwPc0dAAAAAA=='
      );
      (recoveryTxn.transactions[1].scanIndex ?? 0).should.equal(2);
      (recoveryTxn.lastScanIndex ?? 0).should.equal(20);
    });

    it('should recover a txn for non-bitgo recoveries (latest blockhash)', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      // Latest Blockhash Recovery (BitGo-less)
      const latestBlockHashTxn = await basecoin.recover({
        userKey: testData.keys.userKey,
        backupKey: testData.keys.backupKey,
        bitgoKey: testData.keys.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey,
        walletPassphrase: testData.keys.walletPassword,
      });
      latestBlockHashTxn.should.not.be.empty();
      latestBlockHashTxn.should.hasOwnProperty('serializedTx');
      latestBlockHashTxn.should.hasOwnProperty('scanIndex');
      should.equal((latestBlockHashTxn as MPCTx).scanIndex, 0);

      const latestBlockhashTxnDeserialize = new Transaction(coin);
      latestBlockhashTxnDeserialize.fromRawTransaction((latestBlockHashTxn as MPCTx).serializedTx);
      const latestBlockhashTxnJson = latestBlockhashTxnDeserialize.toJson();

      should.equal(latestBlockhashTxnJson.nonce, testData.SolInputData.blockhash);
      should.equal(latestBlockhashTxnJson.feePayer, testData.accountInfo.bs58EncodedPublicKey);
      should.equal(latestBlockhashTxnJson.numSignatures, testData.SolInputData.latestBlockhashSignatures);
      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 3);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover a txn for non-bitgo recoveries (durable nonce)', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      // Durable Nonce Recovery (BitGo-less)
      const durableNonceTxn = await basecoin.recover({
        userKey: testData.keys.userKey,
        backupKey: testData.keys.backupKey,
        bitgoKey: testData.keys.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey,
        walletPassphrase: testData.keys.walletPassword,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      });

      durableNonceTxn.should.not.be.empty();
      durableNonceTxn.should.hasOwnProperty('serializedTx');
      durableNonceTxn.should.hasOwnProperty('scanIndex');
      should.equal((durableNonceTxn as MPCTx).scanIndex, 0);

      const durableNonceTxnDeserialize = new Transaction(coin);
      durableNonceTxnDeserialize.fromRawTransaction((durableNonceTxn as MPCTx).serializedTx);
      const durableNonceTxnJson = durableNonceTxnDeserialize.toJson();

      should.equal(durableNonceTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(durableNonceTxnJson.feePayer, testData.accountInfo.bs58EncodedPublicKey);
      should.equal(durableNonceTxnJson.numSignatures, testData.SolInputData.durableNonceSignatures);
      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 4);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover a txn for unsigned sweep recoveries', async function () {
      // Unsigned Sweep Recovery
      const unsignedSweepTxn = (await basecoin.recover({
        bitgoKey: testData.keys.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      })) as MPCSweepTxs;

      unsignedSweepTxn.should.not.be.empty();
      should.equal(unsignedSweepTxn.txRequests[0].txRequestId, 'tsol-0');
      unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.should.hasOwnProperty('serializedTx');
      unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.should.hasOwnProperty('scanIndex');
      should.equal(unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.scanIndex, 0);

      const unsignedSweepTxnDeserialize = new Transaction(coin);
      unsignedSweepTxnDeserialize.fromRawTransaction(
        unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.serializedTx
      );
      const unsignedSweepTxnJson = unsignedSweepTxnDeserialize.toJson();

      should.equal(unsignedSweepTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(unsignedSweepTxnJson.feePayer, testData.accountInfo.bs58EncodedPublicKey);
      should.equal(unsignedSweepTxnJson.numSignatures, testData.SolInputData.unsignedSweepSignatures);
      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 4);
    });

    it('should recover a txn for unsigned sweep recoveries when userKey/backupKey are empty strings', async function () {
      // Regression test: WRW's cold-wallet sweep form sends userKey/backupKey as empty strings
      // (rather than omitting them) to satisfy TS typing. Empty string and undefined must be
      // handled identically by the unsigned-sweep gate (`!params.walletPassphrase`) and by
      // isMpcv2SigningMaterial's early `!walletPassphrase` short-circuit.
      const unsignedSweepTxn = (await basecoin.recover({
        userKey: '',
        backupKey: '',
        bitgoKey: testData.keys.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      })) as MPCSweepTxs;

      unsignedSweepTxn.should.not.be.empty();
      should.equal(unsignedSweepTxn.txRequests[0].txRequestId, 'tsol-0');
      unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.should.hasOwnProperty('serializedTx');
      should.equal(unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.scanIndex, 0);

      const unsignedSweepTxnDeserialize = new Transaction(coin);
      unsignedSweepTxnDeserialize.fromRawTransaction(
        unsignedSweepTxn.txRequests[0].transactions[0].unsignedTx.serializedTx
      );
      const unsignedSweepTxnJson = unsignedSweepTxnDeserialize.toJson();

      should.equal(unsignedSweepTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(unsignedSweepTxnJson.feePayer, testData.accountInfo.bs58EncodedPublicKey);
      should.equal(unsignedSweepTxnJson.numSignatures, testData.SolInputData.unsignedSweepSignatures);
    });

    it('should handle error in recover function if a required field is missing/incorrect', async function () {
      // missing userkey
      await basecoin
        .recover({
          backupKey: testData.keys.backupKey,
          bitgoKey: testData.keys.bitgoKey,
          recoveryDestination: testData.keys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword,
        })
        .should.rejectedWith('missing userKey');

      // missing backupkey
      await basecoin
        .recover({
          userKey: testData.keys.userKey,
          bitgoKey: testData.keys.bitgoKey,
          recoveryDestination: testData.keys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword,
        })
        .should.rejectedWith('missing backupKey');

      // incorrect wallet passphrase, user key, backup key combination
      await basecoin
        .recover({
          userKey: testData.keys.userKey,
          backupKey: testData.keys.backupKey,
          bitgoKey: testData.keys.bitgoKey,
          recoveryDestination: testData.keys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword + 'incorrect',
        })
        .should.rejectedWith('Error decrypting user keychain: incorrect password');

      // no wallet with sufficient funds
      await basecoin
        .recover({
          userKey: testData.keys.userKey,
          backupKey: testData.keys.backupKey,
          bitgoKey: testData.keys.bitgoKeyNoFunds,
          recoveryDestination: testData.keys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword,
        })
        .should.rejectedWith('Did not find address with funds to recover');
    });

    it('should throw ErrorNoInputToRecover when no address has sufficient funds', async function () {
      await basecoin
        .recover({
          userKey: testData.keys.userKey,
          backupKey: testData.keys.backupKey,
          bitgoKey: testData.keys.bitgoKeyNoFunds,
          recoveryDestination: testData.keys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword,
        })
        .should.be.rejectedWith(ErrorNoInputToRecover);
    });

    it('should throw RecoveryProviderError when the node returns a non-200 response', async function () {
      callBack.resetBehavior();
      callBack.resolves({ status: 500, body: {} });
      await basecoin
        .recover({
          userKey: testData.keys.userKey,
          backupKey: testData.keys.backupKey,
          bitgoKey: testData.keys.bitgoKey,
          recoveryDestination: testData.keys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword,
        })
        .should.be.rejectedWith(RecoveryProviderError);
    });

    it('should recover sol tokens to recovery destination with no existing token accounts', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      const tokenTxn = await basecoin.recover({
        userKey: testData.wrwUser.userKey,
        backupKey: testData.wrwUser.backupKey,
        bitgoKey: testData.wrwUser.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey,
        tokenContractAddress: usdtMintAddress,
        walletPassphrase: testData.wrwUser.walletPassphrase,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      });

      tokenTxn.should.not.be.empty();
      tokenTxn.should.hasOwnProperty('serializedTx');
      tokenTxn.should.hasOwnProperty('scanIndex');
      should.equal((tokenTxn as MPCTx).scanIndex, 0);

      const tokenTxnDeserialize = new Transaction(coin);
      tokenTxnDeserialize.fromRawTransaction((tokenTxn as MPCTx).serializedTx);
      const tokenTxnJson = tokenTxnDeserialize.toJson();

      should.equal(tokenTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(tokenTxnJson.feePayer, testData.wrwUser.walletAddress0);
      should.equal(tokenTxnJson.numSignatures, testData.SolInputData.durableNonceSignatures);

      const instructionsData = tokenTxnJson.instructionsData as InstructionParams[];
      should.equal(instructionsData.length, 3);
      should.equal(instructionsData[0].type, 'NonceAdvance');

      const destinationUSDTTokenAccount = await getAssociatedTokenAccountAddress(
        usdtMintAddress,
        testData.keys.destinationPubKey
      );
      should.equal(instructionsData[1].type, 'CreateAssociatedTokenAccount');
      should.equal((instructionsData[1] as AtaInit).params.mintAddress, usdtMintAddress);
      should.equal((instructionsData[1] as AtaInit).params.ataAddress, destinationUSDTTokenAccount);
      should.equal((instructionsData[1] as AtaInit).params.ownerAddress, testData.keys.destinationPubKey);
      should.equal((instructionsData[1] as AtaInit).params.tokenName, 'tsol:usdt');
      should.equal((instructionsData[1] as AtaInit).params.payerAddress, testData.wrwUser.walletAddress0);

      const sourceUSDTTokenAccount = await getAssociatedTokenAccountAddress(
        usdtMintAddress,
        testData.wrwUser.walletAddress0
      );
      should.equal(instructionsData[2].type, 'TokenTransfer');
      should.equal((instructionsData[2] as TokenTransfer).params.fromAddress, testData.wrwUser.walletAddress0);
      should.equal((instructionsData[2] as TokenTransfer).params.toAddress, destinationUSDTTokenAccount);
      should.equal((instructionsData[2] as TokenTransfer).params.amount, '2000000000');
      should.equal((instructionsData[2] as TokenTransfer).params.tokenName, 'tsol:usdt');
      should.equal((instructionsData[2] as TokenTransfer).params.sourceAddress, sourceUSDTTokenAccount);

      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 7);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover sol 2022 tokens to recovery destination with no existing token accounts', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      const tokenTxn = await basecoin.recover({
        userKey: testData.wrwUser.userKey,
        backupKey: testData.wrwUser.backupKey,
        bitgoKey: testData.wrwUser.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey,
        tokenContractAddress: t22mintAddress,
        walletPassphrase: testData.wrwUser.walletPassphrase,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
        programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      });

      tokenTxn.should.not.be.empty();
      tokenTxn.should.hasOwnProperty('serializedTx');
      tokenTxn.should.hasOwnProperty('scanIndex');
      should.equal((tokenTxn as MPCTx).scanIndex, 0);

      const tokenTxnDeserialize = new Transaction(coin);
      tokenTxnDeserialize.fromRawTransaction((tokenTxn as MPCTx).serializedTx);
      const tokenTxnJson = tokenTxnDeserialize.toJson();

      should.equal(tokenTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(tokenTxnJson.feePayer, testData.wrwUser.walletAddress0);
      should.equal(tokenTxnJson.numSignatures, testData.SolInputData.durableNonceSignatures);

      const instructionsData = tokenTxnJson.instructionsData as InstructionParams[];
      should.equal(instructionsData.length, 3);
      should.equal(instructionsData[0].type, 'NonceAdvance');

      const destinationTokenAccount = await getAssociatedTokenAccountAddress(
        t22mintAddress,
        testData.keys.destinationPubKey
      );
      should.equal(instructionsData[1].type, 'CreateAssociatedTokenAccount');
      should.equal((instructionsData[1] as AtaInit).params.mintAddress, t22mintAddress);
      should.equal((instructionsData[1] as AtaInit).params.ataAddress, destinationTokenAccount);
      should.equal((instructionsData[1] as AtaInit).params.ownerAddress, testData.keys.destinationPubKey);
      should.equal((instructionsData[1] as AtaInit).params.tokenName, 'tsol:t22mint');
      should.equal((instructionsData[1] as AtaInit).params.payerAddress, testData.wrwUser.walletAddress0);

      const sourceTokenAccount = await getAssociatedTokenAccountAddress(
        t22mintAddress,
        testData.wrwUser.walletAddress0
      );
      should.equal(instructionsData[2].type, 'TokenTransfer');
      should.equal((instructionsData[2] as TokenTransfer).params.fromAddress, testData.wrwUser.walletAddress0);
      should.equal((instructionsData[2] as TokenTransfer).params.toAddress, destinationTokenAccount);
      should.equal((instructionsData[2] as TokenTransfer).params.amount, '2000000000');
      should.equal((instructionsData[2] as TokenTransfer).params.tokenName, 'tsol:t22mint');
      should.equal((instructionsData[2] as TokenTransfer).params.sourceAddress, sourceTokenAccount);
      should.equal(
        (instructionsData[2] as TokenTransfer).params.programId,
        'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
      );

      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 7);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover sol tokens to recovery destination with existing token accounts', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      const tokenTxn = await basecoin.recover({
        userKey: testData.wrwUser.userKey,
        backupKey: testData.wrwUser.backupKey,
        bitgoKey: testData.wrwUser.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey2,
        tokenContractAddress: usdtMintAddress,
        walletPassphrase: testData.wrwUser.walletPassphrase,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      });

      tokenTxn.should.not.be.empty();
      tokenTxn.should.hasOwnProperty('serializedTx');
      tokenTxn.should.hasOwnProperty('scanIndex');
      should.equal((tokenTxn as MPCTx).scanIndex, 0);

      const tokenTxnDeserialize = new Transaction(coin);
      tokenTxnDeserialize.fromRawTransaction((tokenTxn as MPCTx).serializedTx);
      const tokenTxnJson = tokenTxnDeserialize.toJson();

      should.equal(tokenTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(tokenTxnJson.feePayer, testData.wrwUser.walletAddress0);
      should.equal(tokenTxnJson.numSignatures, testData.SolInputData.durableNonceSignatures);

      const instructionsData = tokenTxnJson.instructionsData as TokenTransfer[];
      should.equal(instructionsData.length, 2);
      should.equal(instructionsData[0].type, 'NonceAdvance');

      const sourceUSDTTokenAccount = await getAssociatedTokenAccountAddress(
        usdtMintAddress,
        testData.wrwUser.walletAddress0
      );
      const destinationUSDTTokenAccount = await getAssociatedTokenAccountAddress(
        usdtMintAddress,
        testData.keys.destinationPubKey2
      );
      should.equal(instructionsData[1].type, 'TokenTransfer');
      should.equal(instructionsData[1].params.fromAddress, testData.wrwUser.walletAddress0);
      should.equal(instructionsData[1].params.toAddress, destinationUSDTTokenAccount);
      should.equal(instructionsData[1].params.amount, '2000000000');
      should.equal(instructionsData[1].params.tokenName, 'tsol:usdt');
      should.equal(instructionsData[1].params.sourceAddress, sourceUSDTTokenAccount);

      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 7);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover sol 2022 tokens to recovery destination with existing token accounts', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      const tokenTxn = await basecoin.recover({
        userKey: testData.wrwUser.userKey,
        backupKey: testData.wrwUser.backupKey,
        bitgoKey: testData.wrwUser.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey2,
        tokenContractAddress: t22mintAddress,
        walletPassphrase: testData.wrwUser.walletPassphrase,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
        programId: TOKEN_2022_PROGRAM_ID.toString(),
      });

      tokenTxn.should.not.be.empty();
      tokenTxn.should.hasOwnProperty('serializedTx');
      tokenTxn.should.hasOwnProperty('scanIndex');
      should.equal((tokenTxn as MPCTx).scanIndex, 0);

      const tokenTxnDeserialize = new Transaction(coin);
      tokenTxnDeserialize.fromRawTransaction((tokenTxn as MPCTx).serializedTx);
      const tokenTxnJson = tokenTxnDeserialize.toJson();
      console.log(tokenTxnJson);
      should.equal(tokenTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      should.equal(tokenTxnJson.feePayer, testData.wrwUser.walletAddress0);
      should.equal(tokenTxnJson.numSignatures, testData.SolInputData.durableNonceSignatures);

      const instructionsData = tokenTxnJson.instructionsData as TokenTransfer[];
      should.equal(instructionsData.length, 2);
      should.equal(instructionsData[0].type, 'NonceAdvance');

      const source2022TokenAccount = await getAssociatedTokenAccountAddress(
        t22mintAddress,
        testData.wrwUser.walletAddress0,
        false,
        TOKEN_2022_PROGRAM_ID.toString()
      );
      const destination2022TokenAccount = await getAssociatedTokenAccountAddress(
        t22mintAddress,
        testData.keys.destinationPubKey2,
        false,
        TOKEN_2022_PROGRAM_ID.toString()
      );
      should.equal(instructionsData[1].type, 'TokenTransfer');
      should.equal(instructionsData[1].params.fromAddress, testData.wrwUser.walletAddress0);
      should.equal(instructionsData[1].params.toAddress, destination2022TokenAccount);
      should.equal(instructionsData[1].params.amount, '2000000000');
      should.equal(instructionsData[1].params.tokenName, 'tsol:t22mint');
      should.equal(instructionsData[1].params.sourceAddress, source2022TokenAccount);
      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 7);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover sol tokens to recovery destination with existing token accounts for unsigned sweep recoveries', async function () {
      const feeResponse = testData.SolResponses.getFeesForMessageResponse;
      feeResponse.body.result.value = 10000;
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getFeeForMessage',
            params: [
              sinon.match.string,
              {
                commitment: 'finalized',
              },
            ],
          },
        })
        .resolves(feeResponse);

      const tokenTxn = (await basecoin.recover({
        bitgoKey: testData.wrwUser.bitgoKey,
        recoveryDestination: testData.keys.destinationPubKey2,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
        tokenContractAddress: testData.tokenAddress.TestUSDC,
      })) as MPCSweepTxs;

      // 2 signatures and no rent exemption fee since the destination already has token accounts
      const expectedFee = 5000 + 5000;

      assert.strictEqual(tokenTxn.txRequests[0].txRequestId, 'tsol-0');
      const { serializedTx, scanIndex, feeInfo, parsedTx } = tokenTxn.txRequests[0].transactions[0].unsignedTx;
      assert.ok(serializedTx);
      assert.strictEqual(scanIndex, 0);
      assert.ok(feeInfo);
      assert.strictEqual(feeInfo.feeString, expectedFee.toString());
      assert.strictEqual(feeInfo.fee, expectedFee);
      assert.ok(parsedTx);
      assert.ok(parsedTx.inputs instanceof Array && parsedTx.inputs.length === 1);
      assert.ok(parsedTx.outputs instanceof Array && parsedTx.outputs.length === 1);

      const tokenTxnDeserialize = new Transaction(coin);
      tokenTxnDeserialize.fromRawTransaction(tokenTxn.txRequests[0].transactions[0].unsignedTx.serializedTx);
      const tokenTxnJson = tokenTxnDeserialize.toJson();

      assert.strictEqual(tokenTxnJson.nonce, testData.SolInputData.durableNonceBlockhash);
      assert.strictEqual(tokenTxnJson.feePayer, testData.wrwUser.walletAddress0);
      assert.strictEqual(tokenTxnJson.numSignatures, testData.SolInputData.unsignedSweepSignatures);
      const solCoin = basecoin as any;
      sandBox.assert.callCount(solCoin.getDataFromNode, 7);
    });

    it('should recover sol funds from ATA address for non-bitgo recoveries', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');

      const closeATATxns = await basecoin.recoverCloseATA({
        userKey: testData.closeATAkeys.userKey,
        backupKey: testData.closeATAkeys.backupKey,
        bitgoKey: testData.closeATAkeys.bitgoKey,
        recoveryDestination: testData.closeATAkeys.destinationPubKey,
        walletPassphrase: testData.closeATAkeys.walletPassword,
        closeAtaAddress: testData.closeATAkeys.closeAtaAddress,
        recoveryDestinationAtaAddress: testData.closeATAkeys.recoveryDestinationAtaAddress,
      });
      closeATATxns.should.not.be.empty();
      should.equal(
        closeATATxns[0].txId,
        '2id3YC2jK9G5Wo2phDx4gJVAew8DcY5NAojnVuao8rkxwPYPe8cSwE5GzhEgJA2y8fVjDEo6iR6ykBvDxrTQrtpb'
      );
      should.equal(
        closeATATxns[1].txId,
        '5oUBgXX4enGmFEspG64goy3PRysjfrekZGg3rZNkBHUCQFd482vrVWbfDcRYMBEJt65JXymfEPm8M6d89X4xV79n'
      );
      sandBox.assert.calledTwice(getTSSSignatureSpy);
    });

    it('should sign recoverCloseATA via signAndGenerateBroadcastableTransaction with MPCv1 keys', async function () {
      const getTSSSignatureSpy = sandBox.spy(EDDSAMethods, 'getTSSSignature');
      const factory = (basecoin as any).getBuilder();
      const blockhash = testData.SolResponses.getBlockhashResponse.body.result.value.blockhash;
      const txBuilder = factory.getCloseAtaInitializationBuilder();
      txBuilder.nonce(blockhash);
      txBuilder.sender(testData.closeATAkeys.bs58EncodedPublicKey);
      txBuilder.accountAddress(testData.closeATAkeys.closeAtaAddress);
      txBuilder.destinationAddress(testData.closeATAkeys.destinationPubKey);
      txBuilder.authorityAddress(testData.closeATAkeys.bs58EncodedPublicKey);
      txBuilder.associatedTokenAccountRent('2039280');

      const result = await basecoin.signAndGenerateBroadcastableTransaction(
        {
          userKey: testData.closeATAkeys.userKey,
          backupKey: testData.closeATAkeys.backupKey,
          bitgoKey: testData.closeATAkeys.bitgoKey,
          recoveryDestination: testData.closeATAkeys.destinationPubKey,
          walletPassphrase: testData.closeATAkeys.walletPassword,
          closeAtaAddress: testData.closeATAkeys.closeAtaAddress,
        },
        txBuilder,
        testData.closeATAkeys.bs58EncodedPublicKey,
        false
      );

      result.should.hasOwnProperty('serializedTx');
      result.should.hasOwnProperty('scanIndex');
      should.equal(result.scanIndex, 0);
      sandBox.assert.calledOnce(getTSSSignatureSpy);
    });

    it('should recover tokens from a nested ATA (ATA whose owner is another ATA)', async function () {
      const result = await basecoin.recoverNestedAta({
        userKey: testData.closeATAkeys.userKey,
        backupKey: testData.closeATAkeys.backupKey,
        bitgoKey: testData.closeATAkeys.bitgoKey,
        recoveryDestination: testData.closeATAkeys.destinationPubKey,
        walletPassphrase: testData.closeATAkeys.walletPassword,
        nestedAtaAddress: 'FGuZSBhtreqSUsE86xokyjKz2i8VBtJzy6uMXXKyGHug',
        ownerAtaAddress: 'Zfm98ZpVafydhFTYcsY6bHgubhB4cFgWFvbdEJxYhTA',
        tokenMintAddress: 'ZBCNpuD7YMXzTHB2fhGkGi78MNsHGLRXUhRewNRm9RU',
      });

      result.should.not.be.empty();
      should.equal(
        result.txId,
        '2id3YC2jK9G5Wo2phDx4gJVAew8DcY5NAojnVuao8rkxwPYPe8cSwE5GzhEgJA2y8fVjDEo6iR6ykBvDxrTQrtpb'
      );
    });

    it('should throw when nestedAtaAddress is missing for recoverNestedAta', async function () {
      await basecoin
        .recoverNestedAta({
          userKey: testData.closeATAkeys.userKey,
          backupKey: testData.closeATAkeys.backupKey,
          bitgoKey: testData.closeATAkeys.bitgoKey,
          recoveryDestination: testData.closeATAkeys.destinationPubKey,
          walletPassphrase: testData.closeATAkeys.walletPassword,
          ownerAtaAddress: 'Zfm98ZpVafydhFTYcsY6bHgubhB4cFgWFvbdEJxYhTA',
          tokenMintAddress: 'ZBCNpuD7YMXzTHB2fhGkGi78MNsHGLRXUhRewNRm9RU',
        })
        .should.be.rejectedWith('invalid nestedAtaAddress');
    });

    it('should throw when ownerAtaAddress is missing for recoverNestedAta', async function () {
      await basecoin
        .recoverNestedAta({
          userKey: testData.closeATAkeys.userKey,
          backupKey: testData.closeATAkeys.backupKey,
          bitgoKey: testData.closeATAkeys.bitgoKey,
          recoveryDestination: testData.closeATAkeys.destinationPubKey,
          walletPassphrase: testData.closeATAkeys.walletPassword,
          nestedAtaAddress: 'FGuZSBhtreqSUsE86xokyjKz2i8VBtJzy6uMXXKyGHug',
          tokenMintAddress: 'ZBCNpuD7YMXzTHB2fhGkGi78MNsHGLRXUhRewNRm9RU',
        })
        .should.be.rejectedWith('invalid ownerAtaAddress');
    });

    it('should throw when tokenMintAddress is missing for recoverNestedAta', async function () {
      await basecoin
        .recoverNestedAta({
          userKey: testData.closeATAkeys.userKey,
          backupKey: testData.closeATAkeys.backupKey,
          bitgoKey: testData.closeATAkeys.bitgoKey,
          recoveryDestination: testData.closeATAkeys.destinationPubKey,
          walletPassphrase: testData.closeATAkeys.walletPassword,
          nestedAtaAddress: 'FGuZSBhtreqSUsE86xokyjKz2i8VBtJzy6uMXXKyGHug',
          ownerAtaAddress: 'Zfm98ZpVafydhFTYcsY6bHgubhB4cFgWFvbdEJxYhTA',
        })
        .should.be.rejectedWith('invalid tokenMintAddress');
    });
  });

  describe('Recover Transactions (MPCv2):', () => {
    const mpcV2SandBox = sinon.createSandbox();
    const usdtMintAddress = '9cgpBeNZ2HnLda7NWaaU1i3NyTstk2c4zCMUcoAGsi9C';
    const t22mintAddress = '5NR1bQwLWqjbkhbQ1hx72HKJybbuvwkDnUZNoAZ2VhW6';
    const token22ProgramId = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
    let callBack: sinon.SinonStub;
    let mpcV2UserKey: string;
    let mpcV2BackupKey: string;
    let mpcV2CommonKeyChain: string;
    let mpcV2WalletAddress: string;
    let mpcV2TokenUserKey: string;
    let mpcV2TokenBackupKey: string;
    let mpcV2TokenCommonKeyChain: string;
    let mpcV2TokenWalletAddress: string;
    let mismatchedBitgoKey: string;
    let mismatchedWalletAddress: string;
    let mpcV2RecoverParams: SolRecoveryOptions;
    let mpcV2TokenRecoverParams: SolRecoveryOptions;
    let closeAtaMpcV2Params: SolRecoveryOptions;

    before(async function () {
      const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
      const [tokenUserDkg, tokenBackupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
      const [otherUserDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
      const walletPassphrase = testData.keys.walletPassword;

      mpcV2UserKey = await encrypt(walletPassphrase, userDkg.getReducedKeyShare().toString('base64'));
      mpcV2BackupKey = await encrypt(walletPassphrase, backupDkg.getReducedKeyShare().toString('base64'));
      mpcV2CommonKeyChain = userDkg.getCommonKeychain();
      const mpc = await EDDSAMethods.getInitializedMpcInstance();
      mpcV2WalletAddress = new KeyPair({
        pub: mpc.deriveUnhardened(mpcV2CommonKeyChain, 'm/0').slice(0, 64),
      }).getAddress();
      mismatchedBitgoKey = otherUserDkg.getCommonKeychain();
      mismatchedWalletAddress = new KeyPair({
        pub: mpc.deriveUnhardened(mismatchedBitgoKey, 'm/0').slice(0, 64),
      }).getAddress();

      mpcV2TokenUserKey = await encrypt(walletPassphrase, tokenUserDkg.getReducedKeyShare().toString('base64'));
      mpcV2TokenBackupKey = await encrypt(walletPassphrase, tokenBackupDkg.getReducedKeyShare().toString('base64'));
      mpcV2TokenCommonKeyChain = tokenUserDkg.getCommonKeychain();
      mpcV2TokenWalletAddress = new KeyPair({
        pub: mpc.deriveUnhardened(mpcV2TokenCommonKeyChain, 'm/0').slice(0, 64),
      }).getAddress();

      mpcV2RecoverParams = {
        userKey: mpcV2UserKey,
        backupKey: mpcV2BackupKey,
        bitgoKey: mpcV2CommonKeyChain,
        recoveryDestination: testData.keys.destinationPubKey,
        walletPassphrase,
      };
      mpcV2TokenRecoverParams = {
        userKey: mpcV2TokenUserKey,
        backupKey: mpcV2TokenBackupKey,
        bitgoKey: mpcV2TokenCommonKeyChain,
        recoveryDestination: testData.keys.destinationPubKey,
        walletPassphrase,
        tokenContractAddress: usdtMintAddress,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      };
      closeAtaMpcV2Params = {
        userKey: mpcV2UserKey,
        backupKey: mpcV2BackupKey,
        bitgoKey: mpcV2CommonKeyChain,
        recoveryDestination: testData.closeATAkeys.destinationPubKey,
        walletPassphrase,
        closeAtaAddress: testData.closeATAkeys.closeAtaAddress,
        recoveryDestinationAtaAddress: testData.closeATAkeys.recoveryDestinationAtaAddress,
      };
    });

    beforeEach(() => {
      callBack = mpcV2SandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);

      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getLatestBlockhash', params: [{ commitment: 'finalized' }] },
        })
        .resolves(testData.SolResponses.getBlockhashResponse);

      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2WalletAddress] },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);

      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getFeeForMessage',
            params: [sinon.match.string, { commitment: 'finalized' }],
          },
        })
        .resolves(testData.SolResponses.getFeesForMessageResponse);

      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getMinimumBalanceForRentExemption', params: [165] } })
        .resolves(testData.SolResponses.getMinimumBalanceForRentExemptionResponse);

      mpcV2SandBox.stub(Transaction.prototype, 'toBroadcastFormat').returns('stub-serialized-tx');
    });

    afterEach(() => {
      mpcV2SandBox.restore();
    });

    it('should route to MPCv2 path for native SOL recovery when keycard is MPCv2', async function () {
      const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

      const result = await basecoin.recover(mpcV2RecoverParams);

      result.should.not.be.empty();
      result.should.hasOwnProperty('serializedTx');
      result.should.hasOwnProperty('scanIndex');
      should.equal((result as MPCTx).scanIndex, 0);
      should.equal(
        callBack.getCalls().find((call) => call.args[0]?.payload?.method === 'getBalance')?.args[0].payload.params[0],
        mpcV2WalletAddress
      );
      mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
    });

    it('should throw when MPCv2 commonKeyChain does not match bitgoKey', async function () {
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mismatchedWalletAddress] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);

      await basecoin
        .recover({ ...mpcV2RecoverParams, bitgoKey: mismatchedBitgoKey })
        .should.be.rejectedWith('EdDSA MPCv2 recovery: commonKeyChain from keycard does not match bitgoKey');
    });

    it('should route to MPCv2 path for SPL token recovery when keycard is MPCv2', async function () {
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2TokenWalletAddress] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              mpcV2TokenWalletAddress,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.keys.destinationPubKey,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);

      const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

      const result = await basecoin.recover(mpcV2TokenRecoverParams);

      result.should.not.be.empty();
      result.should.hasOwnProperty('serializedTx');
      result.should.hasOwnProperty('scanIndex');
      should.equal((result as MPCTx).scanIndex, 0);
      mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
    });

    it('should route to MPCv2 path for Token-2022 recovery and preserve programId', async function () {
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2TokenWalletAddress] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [mpcV2TokenWalletAddress, { programId: token22ProgramId }, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerForSol2022Response);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [testData.keys.destinationPubKey, { programId: token22ProgramId }, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);

      const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

      const result = await basecoin.recover({
        ...mpcV2TokenRecoverParams,
        tokenContractAddress: t22mintAddress,
        programId: token22ProgramId,
      });

      result.should.not.be.empty();
      result.should.hasOwnProperty('serializedTx');
      result.should.hasOwnProperty('scanIndex');
      should.equal((result as MPCTx).scanIndex, 0);
      mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
    });

    it('should apply durable nonce account signature when keycard is MPCv2', async function () {
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);

      const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

      const result = await basecoin.recover({
        ...mpcV2RecoverParams,
        durableNonce: {
          publicKey: testData.keys.durableNoncePubKey,
          secretKey: testData.keys.durableNoncePrivKey,
        },
      });

      result.should.not.be.empty();
      result.should.hasOwnProperty('serializedTx');
      result.should.hasOwnProperty('scanIndex');
      should.equal((result as MPCTx).scanIndex, 0);
      mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
    });

    describe('recoverCloseATA', () => {
      const zeroTokenInfoResponse = _.cloneDeep(testData.SolResponses.getTokenInfoResponse);
      zeroTokenInfoResponse.body.result.value.data.parsed.info.tokenAmount.amount = '0';

      beforeEach(() => {
        callBack
          .withArgs({
            payload: {
              id: '1',
              jsonrpc: '2.0',
              method: 'getBalance',
              params: [testData.closeATAkeys.closeAtaAddress],
            },
          })
          .resolves(testData.SolResponses.getAccountBalanceResponseM2Derivation);

        callBack
          .withArgs({
            payload: {
              id: '1',
              jsonrpc: '2.0',
              method: 'getBalance',
              params: sinon.match((address: string) => address !== testData.closeATAkeys.closeAtaAddress),
            },
          })
          .resolves(testData.SolResponses.getAccountBalanceResponse);

        callBack
          .withArgs({
            payload: {
              id: '1',
              jsonrpc: '2.0',
              method: 'getAccountInfo',
              params: [testData.closeATAkeys.closeAtaAddress, { encoding: 'jsonParsed' }],
            },
          })
          .resolves(testData.SolResponses.getTokenInfoResponse);

        callBack
          .withArgs({
            payload: { id: '1', jsonrpc: '2.0', method: 'sendTransaction', params: sinon.match.array },
          })
          .onCall(0)
          .resolves(testData.SolResponses.broadcastTransactionResponse)
          .onCall(1)
          .resolves(testData.SolResponses.broadcastTransactionResponse1);

        let broadcastCallIndex = 0;
        mpcV2SandBox.stub(Sol.prototype, 'broadcastTransaction' as keyof Sol).callsFake(async () => {
          broadcastCallIndex++;
          return {
            txId:
              broadcastCallIndex === 1
                ? testData.SolResponses.broadcastTransactionResponse.body.result
                : testData.SolResponses.broadcastTransactionResponse1.body.result,
          };
        });
      });

      it('should recover close ATA with MPCv2 keys when no token balance is present', async function () {
        callBack
          .withArgs({
            payload: {
              id: '1',
              jsonrpc: '2.0',
              method: 'getAccountInfo',
              params: [testData.closeATAkeys.closeAtaAddress, { encoding: 'jsonParsed' }],
            },
          })
          .resolves(zeroTokenInfoResponse);

        const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

        const results = await basecoin.recoverCloseATA(closeAtaMpcV2Params);

        results.should.have.length(1);
        should.equal(results[0].txId, testData.SolResponses.broadcastTransactionResponse.body.result);
        should.equal(
          callBack.getCalls().find((call) => call.args[0]?.payload?.method === 'getBalance')?.args[0].payload.params[0],
          mpcV2WalletAddress
        );
        mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
      });

      it('should recover close ATA with MPCv2 keys when token balance is present', async function () {
        const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

        const results = await basecoin.recoverCloseATA(closeAtaMpcV2Params);

        results.should.have.length(2);
        should.equal(results[0].txId, testData.SolResponses.broadcastTransactionResponse.body.result);
        should.equal(results[1].txId, testData.SolResponses.broadcastTransactionResponse1.body.result);
        should.equal(
          callBack.getCalls().find((call) => call.args[0]?.payload?.method === 'getBalance')?.args[0].payload.params[0],
          mpcV2WalletAddress
        );
        mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
      });

      it('should throw when MPCv2 recoverCloseATA bitgoKey does not match keycard commonKeyChain', async function () {
        callBack
          .withArgs({
            payload: {
              id: '1',
              jsonrpc: '2.0',
              method: 'getAccountInfo',
              params: [testData.closeATAkeys.closeAtaAddress, { encoding: 'jsonParsed' }],
            },
          })
          .resolves(zeroTokenInfoResponse);

        await basecoin
          .recoverCloseATA({ ...closeAtaMpcV2Params, bitgoKey: mismatchedBitgoKey })
          .should.be.rejectedWith('EdDSA MPCv2 recovery: commonKeyChain from keycard does not match bitgoKey');
      });

      it('should sign recoverCloseATA via signAndGenerateBroadcastableTransaction with MPCv2 keys', async function () {
        const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');
        const factory = (basecoin as any).getBuilder();
        const blockhash = testData.SolResponses.getBlockhashResponse.body.result.value.blockhash;
        const txBuilder = factory.getCloseAtaInitializationBuilder();
        txBuilder.nonce(blockhash);
        txBuilder.sender(mpcV2WalletAddress);
        txBuilder.accountAddress(testData.closeATAkeys.closeAtaAddress);
        txBuilder.destinationAddress(testData.closeATAkeys.destinationPubKey);
        txBuilder.authorityAddress(mpcV2WalletAddress);
        txBuilder.associatedTokenAccountRent('2039280');
        const addSignatureSpy = mpcV2SandBox.spy(txBuilder, 'addSignature');

        const result = await basecoin.signAndGenerateBroadcastableTransaction(
          closeAtaMpcV2Params,
          txBuilder,
          mpcV2WalletAddress,
          true
        );

        result.should.hasOwnProperty('serializedTx');
        result.should.hasOwnProperty('scanIndex');
        should.equal(result.scanIndex, 0);
        mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
        mpcV2SandBox.assert.calledOnce(addSignatureSpy);
        should.equal(addSignatureSpy.firstCall.args[0].pub, mpcV2WalletAddress);
      });
    });

    describe('recoverNestedAta', () => {
      let nestedAtaMpcV2Params: SolRecoveryOptions;

      before(function () {
        nestedAtaMpcV2Params = {
          userKey: mpcV2UserKey,
          backupKey: mpcV2BackupKey,
          bitgoKey: mpcV2CommonKeyChain,
          recoveryDestination: testData.closeATAkeys.destinationPubKey,
          walletPassphrase: testData.keys.walletPassword,
          nestedAtaAddress: 'FGuZSBhtreqSUsE86xokyjKz2i8VBtJzy6uMXXKyGHug',
          ownerAtaAddress: 'Zfm98ZpVafydhFTYcsY6bHgubhB4cFgWFvbdEJxYhTA',
          tokenMintAddress: 'ZBCNpuD7YMXzTHB2fhGkGi78MNsHGLRXUhRewNRm9RU',
        };
      });

      beforeEach(() => {
        mpcV2SandBox.stub(Sol.prototype, 'broadcastTransaction' as keyof Sol).resolves({
          txId: testData.SolResponses.broadcastTransactionResponse.body.result,
        });
      });

      it('should recover nested ATA with MPCv2 keycard using MPS-derived wallet address', async function () {
        const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

        const result = await basecoin.recoverNestedAta(nestedAtaMpcV2Params);

        result.should.not.be.empty();
        should.equal(result.txId, testData.SolResponses.broadcastTransactionResponse.body.result);
        should.equal(
          callBack.getCalls().find((call) => call.args[0]?.payload?.method === 'getLatestBlockhash') !== undefined,
          true
        );
        mpcV2SandBox.assert.notCalled(getTSSSignatureSpy);
      });

      it('should recover nested ATA with MPCv1 keycard using MPC.deriveUnhardened (regression)', async function () {
        const getTSSSignatureSpy = mpcV2SandBox.spy(EDDSAMethods, 'getTSSSignature');

        const result = await basecoin.recoverNestedAta({
          userKey: testData.closeATAkeys.userKey,
          backupKey: testData.closeATAkeys.backupKey,
          bitgoKey: testData.closeATAkeys.bitgoKey,
          recoveryDestination: testData.closeATAkeys.destinationPubKey,
          walletPassphrase: testData.closeATAkeys.walletPassword,
          nestedAtaAddress: 'FGuZSBhtreqSUsE86xokyjKz2i8VBtJzy6uMXXKyGHug',
          ownerAtaAddress: 'Zfm98ZpVafydhFTYcsY6bHgubhB4cFgWFvbdEJxYhTA',
          tokenMintAddress: 'ZBCNpuD7YMXzTHB2fhGkGi78MNsHGLRXUhRewNRm9RU',
        });

        result.should.not.be.empty();
        should.equal(result.txId, testData.SolResponses.broadcastTransactionResponse.body.result);
        mpcV2SandBox.assert.calledOnce(getTSSSignatureSpy);
      });

      it('should throw when MPCv2 recoverNestedAta bitgoKey does not match keycard commonKeyChain', async function () {
        await basecoin
          .recoverNestedAta({ ...nestedAtaMpcV2Params, bitgoKey: mismatchedBitgoKey })
          .should.be.rejectedWith('EdDSA MPCv2 recovery: commonKeyChain from keycard does not match bitgoKey');
      });

      it('should throw when nestedAtaAddress is missing for recoverNestedAta MPCv2', async function () {
        await basecoin
          .recoverNestedAta({
            ...nestedAtaMpcV2Params,
            nestedAtaAddress: undefined,
          })
          .should.be.rejectedWith('invalid nestedAtaAddress');
      });

      it('should throw when ownerAtaAddress is missing for recoverNestedAta MPCv2', async function () {
        await basecoin
          .recoverNestedAta({
            ...nestedAtaMpcV2Params,
            ownerAtaAddress: undefined,
          })
          .should.be.rejectedWith('invalid ownerAtaAddress');
      });
    });
  });

  describe('createBroadcastableSweepTransaction (MPCv2):', () => {
    const sandBox = sinon.createSandbox();
    let userKeyShare: Buffer;
    let backupKeyShare: Buffer;
    let commonKeychain: string;
    let mpcv2SweepTxRequest: any;
    let mpcv2SignatureHex: string;

    before(async function () {
      const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
      commonKeychain = userDkg.getCommonKeychain();
      userKeyShare = userDkg.getKeyShare();
      backupKeyShare = backupDkg.getKeyShare();

      const mpc = await EDDSAMethods.getInitializedMpcInstance();
      const walletAddress = new KeyPair({
        pub: mpc.deriveUnhardened(commonKeychain, 'm/0').slice(0, 64),
      }).getAddress();

      const callBack = sandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);
      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getLatestBlockhash', params: [{ commitment: 'finalized' }] },
        })
        .resolves(testData.SolResponses.getBlockhashResponse);
      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [walletAddress] },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getFeeForMessage',
            params: [sinon.match.string, { commitment: 'finalized' }],
          },
        })
        .resolves(testData.SolResponses.getFeesForMessageResponse);

      // no walletPassphrase -> unsigned sweep path returns MPCSweepTxs
      const sweep = (await basecoin.recover({
        userKey: '',
        backupKey: '',
        bitgoKey: commonKeychain,
        recoveryDestination: testData.keys.destinationPubKey,
      })) as MPCSweepTxs;
      sandBox.restore();

      mpcv2SweepTxRequest = sweep.txRequests[0];
      const unsignedTx = mpcv2SweepTxRequest.transactions[0].unsignedTx;
      const signature = await signRecoveryEddsaMPCv2(
        Buffer.from(unsignedTx.signableHex, 'hex'),
        unsignedTx.derivationPath,
        userKeyShare,
        backupKeyShare,
        commonKeychain
      );
      mpcv2SignatureHex = signature.toString('hex');
    });

    function buildParams(ovc: any): MPCSweepRecoveryOptions {
      return {
        signatureShares: [
          {
            txRequest: mpcv2SweepTxRequest,
            tssVersion: '0.0.1',
            ovc: [ovc],
          },
        ],
      } as MPCSweepRecoveryOptions;
    }

    it('should take MPCv2 OVC output and generate a signed sweep transaction', async function () {
      const params = buildParams({ eddsaMpcv2Signature: mpcv2SignatureHex });
      const recoveryTxn = await basecoin.createBroadcastableSweepTransaction(params);

      recoveryTxn.transactions[0].serializedTx.should.not.equal(
        mpcv2SweepTxRequest.transactions[0].unsignedTx.serializedTx
      );
      recoveryTxn.transactions[0].serializedTx.should.not.be.empty();
      (recoveryTxn.transactions[0].scanIndex ?? 0).should.equal(0);
      (recoveryTxn.lastScanIndex ?? 0).should.equal(0);
    });

    it('should reject a tampered MPCv2 signature', async function () {
      const unsignedTx = mpcv2SweepTxRequest.transactions[0].unsignedTx;
      const tamperedMessage = Buffer.concat([Buffer.from(unsignedTx.signableHex, 'hex'), Buffer.from('00', 'hex')]);
      const tamperedSignature = await signRecoveryEddsaMPCv2(
        tamperedMessage,
        unsignedTx.derivationPath,
        userKeyShare,
        backupKeyShare,
        commonKeychain
      );

      await basecoin
        .createBroadcastableSweepTransaction(buildParams({ eddsaMpcv2Signature: tamperedSignature.toString('hex') }))
        .should.be.rejectedWith('Invalid signature');
    });

    it('should throw when MPCv2 OVC is missing signature(s)', async function () {
      await basecoin
        .createBroadcastableSweepTransaction(buildParams({}))
        .should.be.rejectedWith('Missing signature(s)');
    });
  });

  describe('Build Consolidation Recoveries:', () => {
    const sandBox = sinon.createSandbox();
    const coin = coins.get('tsol');
    const usdtMintAddress = '9cgpBeNZ2HnLda7NWaaU1i3NyTstk2c4zCMUcoAGsi9C';
    const durableNonces = {
      publicKeys: [
        testData.keys.durableNoncePubKey,
        testData.keys.durableNoncePubKey2,
        testData.keys.durableNoncePubKey3,
      ],
      secretKey: testData.keys.durableNoncePrivKey,
    };

    beforeEach(() => {
      const callBack = sandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);

      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getLatestBlockhash',
            params: [
              {
                commitment: 'finalized',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getBlockhashResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getFeeForMessage',
            params: [
              sinon.match.string,
              {
                commitment: 'finalized',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getFeesForMessageResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.wrwUser.walletAddress1],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseNoFunds);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.wrwUser.walletAddress2],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.wrwUser.walletAddress3],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getBalance',
            params: [testData.wrwUser.walletAddress5],
          },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getMinimumBalanceForRentExemption',
            params: [165],
          },
        })
        .resolves(testData.SolResponses.getMinimumBalanceForRentExemptionResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [
              testData.keys.durableNoncePubKey,
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [
              testData.keys.durableNoncePubKey2,
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse2);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress1,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress2,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress3,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress5,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress0,
              {
                programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
              },
              {
                encoding: 'jsonParsed',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse);
    });

    afterEach(() => {
      sandBox.restore();
    });

    it('should build signed consolidation recoveries', async function () {
      const res = (await basecoin.recoverConsolidations({
        userKey: testData.wrwUser.userKey,
        backupKey: testData.wrwUser.backupKey,
        bitgoKey: testData.wrwUser.bitgoKey,
        walletPassphrase: testData.wrwUser.walletPassphrase,
        startingScanIndex: 1,
        endingScanIndex: 4,
        durableNonces: durableNonces,
      })) as MPCTxs;
      res.should.not.be.empty();
      res.transactions.length.should.equal(2);
      (res.lastScanIndex ?? 0).should.equal(3);

      const txn1 = res.transactions[0];
      const latestBlockhashTxnDeserialize1 = new Transaction(coin);
      latestBlockhashTxnDeserialize1.fromRawTransaction((txn1 as MPCTx).serializedTx);
      const latestBlockhashTxnJson1 = latestBlockhashTxnDeserialize1.toJson();

      const nonce1 = testData.SolResponses.getAccountInfoResponse.body.result.value.data.parsed.info.blockhash;
      should.equal(latestBlockhashTxnJson1.nonce, nonce1);
      should.equal(latestBlockhashTxnJson1.feePayer, testData.wrwUser.walletAddress2);
      should.equal(latestBlockhashTxnJson1.numSignatures, testData.SolInputData.durableNonceSignatures);

      const txn2 = res.transactions[1];
      const latestBlockhashTxnDeserialize2 = new Transaction(coin);
      latestBlockhashTxnDeserialize2.fromRawTransaction((txn2 as MPCTx).serializedTx);
      const latestBlockhashTxnJson2 = latestBlockhashTxnDeserialize2.toJson();

      const nonce2 = testData.SolResponses.getAccountInfoResponse2.body.result.value.data.parsed.info.blockhash;
      should.equal(latestBlockhashTxnJson2.nonce, nonce2);
      should.equal(latestBlockhashTxnJson2.feePayer, testData.wrwUser.walletAddress3);
      should.equal(latestBlockhashTxnJson2.numSignatures, testData.SolInputData.durableNonceSignatures);
    });

    it('should build unsigned consolidation recoveries', async function () {
      const res = (await basecoin.recoverConsolidations({
        bitgoKey: testData.wrwUser.bitgoKey,
        startingScanIndex: 1,
        endingScanIndex: 4,
        durableNonces: durableNonces,
      })) as MPCSweepTxs;
      res.should.not.be.empty();
      res.txRequests.length.should.equal(2);

      const txn1 = res.txRequests[0].transactions[0].unsignedTx;
      txn1.should.hasOwnProperty('serializedTx');
      txn1.should.hasOwnProperty('signableHex');
      txn1.should.hasOwnProperty('scanIndex');
      (txn1.scanIndex ?? 0).should.equal(2);
      txn1.should.hasOwnProperty('coin');
      txn1.coin?.should.equal('tsol');
      txn1.should.hasOwnProperty('derivationPath');
      txn1.derivationPath?.should.equal('m/2');

      txn1.should.hasOwnProperty('coinSpecific');
      const coinSpecific1 = txn1.coinSpecific;
      coinSpecific1?.should.hasOwnProperty('commonKeychain');

      const latestBlockhashTxnDeserialize1 = new Transaction(coin);
      latestBlockhashTxnDeserialize1.fromRawTransaction((txn1 as MPCTx).serializedTx);
      const latestBlockhashTxnJson1 = latestBlockhashTxnDeserialize1.toJson();

      const nonce1 = testData.SolResponses.getAccountInfoResponse.body.result.value.data.parsed.info.blockhash;
      should.equal(latestBlockhashTxnJson1.nonce, nonce1);
      should.equal(latestBlockhashTxnJson1.feePayer, testData.wrwUser.walletAddress2);
      should.equal(latestBlockhashTxnJson1.numSignatures, testData.SolInputData.unsignedSweepSignatures);

      const txn2 = res.txRequests[1].transactions[0].unsignedTx;
      txn2.should.hasOwnProperty('serializedTx');
      txn2.should.hasOwnProperty('signableHex');
      txn2.should.hasOwnProperty('scanIndex');
      (txn2.scanIndex ?? 0).should.equal(3);
      txn2.should.hasOwnProperty('coin');
      txn2.coin?.should.equal('tsol');
      txn2.should.hasOwnProperty('derivationPath');
      txn2.derivationPath?.should.equal('m/3');

      txn2.should.hasOwnProperty('coinSpecific');
      const coinSpecific2 = txn2.coinSpecific;
      coinSpecific2?.should.hasOwnProperty('commonKeychain');
      coinSpecific2?.should.hasOwnProperty('lastScanIndex');
      coinSpecific2?.lastScanIndex?.should.equal(3);

      const latestBlockhashTxnDeserialize2 = new Transaction(coin);
      latestBlockhashTxnDeserialize2.fromRawTransaction((txn2 as MPCTx).serializedTx);
      const latestBlockhashTxnJson2 = latestBlockhashTxnDeserialize2.toJson();

      const nonce2 = testData.SolResponses.getAccountInfoResponse2.body.result.value.data.parsed.info.blockhash;
      should.equal(latestBlockhashTxnJson2.nonce, nonce2);
      should.equal(latestBlockhashTxnJson2.feePayer, testData.wrwUser.walletAddress3);
      should.equal(latestBlockhashTxnJson2.numSignatures, testData.SolInputData.unsignedSweepSignatures);
    });

    it('should build unsigned token consolidation recoveries', async function () {
      const res = (await basecoin.recoverConsolidations({
        bitgoKey: testData.wrwUser.bitgoKey,
        startingScanIndex: 3,
        endingScanIndex: 5,
        tokenContractAddress: usdtMintAddress,
        durableNonces: durableNonces,
      })) as MPCSweepTxs;
      res.should.not.be.empty();
      res.txRequests.length.should.equal(1);

      const txn1 = res.txRequests[0].transactions[0].unsignedTx;
      txn1.should.hasOwnProperty('serializedTx');
      txn1.should.hasOwnProperty('signableHex');
      txn1.should.hasOwnProperty('scanIndex');
      (txn1.scanIndex ?? 0).should.equal(4);
      txn1.should.hasOwnProperty('coin');
      txn1.coin?.should.equal('tsol');
      txn1.should.hasOwnProperty('derivationPath');
      txn1.derivationPath?.should.equal('m/4');

      txn1.should.hasOwnProperty('coinSpecific');
      const coinSpecific1 = txn1.coinSpecific;
      coinSpecific1?.should.hasOwnProperty('commonKeychain');

      const latestBlockhashTxnDeserialize1 = new Transaction(coin);
      latestBlockhashTxnDeserialize1.fromRawTransaction((txn1 as MPCTx).serializedTx);
      const latestBlockhashTxnJson1 = latestBlockhashTxnDeserialize1.toJson();

      const nonce1 = testData.SolResponses.getAccountInfoResponse.body.result.value.data.parsed.info.blockhash;
      should.equal(latestBlockhashTxnJson1.nonce, nonce1);
      should.equal(latestBlockhashTxnJson1.feePayer, testData.wrwUser.walletAddress5);
      should.equal(latestBlockhashTxnJson1.numSignatures, testData.SolInputData.unsignedSweepSignatures);
    });

    it('should build signed token consolidation recoveries (hot wallet)', async function () {
      // Regression test: hot-wallet SPL-token consolidation must produce a *signed* transaction
      // when userKey/backupKey/walletPassphrase are supplied — mirrors the WRW hot-wallet flow.
      const res = (await basecoin.recoverConsolidations({
        userKey: testData.wrwUser.userKey,
        backupKey: testData.wrwUser.backupKey,
        bitgoKey: testData.wrwUser.bitgoKey,
        walletPassphrase: testData.wrwUser.walletPassphrase,
        startingScanIndex: 3,
        endingScanIndex: 5,
        tokenContractAddress: usdtMintAddress,
        durableNonces: durableNonces,
      })) as MPCTxs;

      res.should.not.be.empty();
      res.transactions.length.should.equal(1);

      const txn1 = res.transactions[0] as MPCTx;
      txn1.should.hasOwnProperty('serializedTx');
      txn1.should.hasOwnProperty('scanIndex');
      (txn1.scanIndex ?? 0).should.equal(4);

      const tokenConsolidationTxnDeserialize = new Transaction(coin);
      tokenConsolidationTxnDeserialize.fromRawTransaction(txn1.serializedTx);
      const tokenConsolidationTxnJson = tokenConsolidationTxnDeserialize.toJson();

      const nonce1 = testData.SolResponses.getAccountInfoResponse.body.result.value.data.parsed.info.blockhash;
      should.equal(tokenConsolidationTxnJson.nonce, nonce1);
      should.equal(tokenConsolidationTxnJson.feePayer, testData.wrwUser.walletAddress5);
      // Signed (durable nonce + recovery signature) must have MORE signatures than an unsigned sweep
      // of the same transaction shape — proves walletPassphrase actually drove a signed path.
      should.equal(tokenConsolidationTxnJson.numSignatures, testData.SolInputData.durableNonceSignatures);
      tokenConsolidationTxnJson.numSignatures.should.be.above(testData.SolInputData.unsignedSweepSignatures);
    });

    it('should skip building consolidate transaction if balance is equal to zero', async function () {
      await basecoin
        .recoverConsolidations({
          userKey: testData.wrwUser.userKey,
          backupKey: testData.wrwUser.backupKey,
          bitgoKey: testData.wrwUser.bitgoKey,
          walletPassphrase: testData.wrwUser.walletPassphrase,
          startingScanIndex: 1,
          endingScanIndex: 2,
          durableNonces: durableNonces,
        })
        .should.rejectedWith('Did not find an address with funds to recover');
    });

    it('should throw if bitgoKey is missing', async () => {
      await basecoin
        .recoverConsolidations({
          userKey: testData.wrwUser.userKey,
          backupKey: testData.wrwUser.backupKey,
          startingScanIndex: 1,
          endingScanIndex: 2,
          durableNonces: durableNonces,
        } as SolConsolidationRecoveryOptions)
        .should.be.rejectedWith('missing bitgoKey');
    });

    it('should throw if startingScanIndex is not ge to 1', async () => {
      await basecoin
        .recoverConsolidations({
          userKey: testData.wrwUser.userKey,
          backupKey: testData.wrwUser.backupKey,
          bitgoKey: testData.wrwUser.bitgoKey,
          startingScanIndex: -1,
          durableNonces: durableNonces,
        })
        .should.be.rejectedWith(
          'Invalid starting or ending index to scan for addresses. startingScanIndex: -1, endingScanIndex: 19.'
        );
    });

    it('should throw if scan factor is too high', async () => {
      await basecoin
        .recoverConsolidations({
          userKey: testData.wrwUser.userKey,
          backupKey: testData.wrwUser.backupKey,
          bitgoKey: testData.wrwUser.bitgoKey,
          startingScanIndex: 1,
          endingScanIndex: 300,
          durableNonces: durableNonces,
        })
        .should.be.rejectedWith(
          'Invalid starting or ending index to scan for addresses. startingScanIndex: 1, endingScanIndex: 300.'
        );
    });
  });

  describe('Build Consolidation Recoveries (MPCv2):', () => {
    const mpcV2ConsolidationSandBox = sinon.createSandbox();
    const usdtMintAddress = '9cgpBeNZ2HnLda7NWaaU1i3NyTstk2c4zCMUcoAGsi9C';
    const durableNonces = {
      publicKeys: [
        testData.keys.durableNoncePubKey,
        testData.keys.durableNoncePubKey2,
        testData.keys.durableNoncePubKey3,
      ],
      secretKey: testData.keys.durableNoncePrivKey,
    };

    let callBack: sinon.SinonStub;
    let mpcV2UserKey: string;
    let mpcV2BackupKey: string;
    let mpcV2CommonKeyChain: string;
    let mpcV2Address1: string;
    let mpcV2Address2: string;
    let mpcV2Address3: string;
    let mpcV2TokenUserKey: string;
    let mpcV2TokenBackupKey: string;
    let mpcV2TokenCommonKeyChain: string;
    let mpcV2TokenBaseAddress: string;
    let mpcV2TokenAddress1: string;
    let walletPassphrase: string;

    before(async function () {
      const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
      const [tokenUserDkg, tokenBackupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
      walletPassphrase = testData.keys.walletPassword;

      mpcV2UserKey = await encrypt(walletPassphrase, userDkg.getReducedKeyShare().toString('base64'));
      mpcV2BackupKey = await encrypt(walletPassphrase, backupDkg.getReducedKeyShare().toString('base64'));
      mpcV2CommonKeyChain = userDkg.getCommonKeychain();
      const mpc = await EDDSAMethods.getInitializedMpcInstance();

      mpcV2Address1 = new KeyPair({ pub: mpc.deriveUnhardened(mpcV2CommonKeyChain, 'm/1').slice(0, 64) }).getAddress();
      mpcV2Address2 = new KeyPair({ pub: mpc.deriveUnhardened(mpcV2CommonKeyChain, 'm/2').slice(0, 64) }).getAddress();
      mpcV2Address3 = new KeyPair({ pub: mpc.deriveUnhardened(mpcV2CommonKeyChain, 'm/3').slice(0, 64) }).getAddress();

      mpcV2TokenUserKey = await encrypt(walletPassphrase, tokenUserDkg.getReducedKeyShare().toString('base64'));
      mpcV2TokenBackupKey = await encrypt(walletPassphrase, tokenBackupDkg.getReducedKeyShare().toString('base64'));
      mpcV2TokenCommonKeyChain = tokenUserDkg.getCommonKeychain();

      mpcV2TokenBaseAddress = new KeyPair({
        pub: mpc.deriveUnhardened(mpcV2TokenCommonKeyChain, 'm/0').slice(0, 64),
      }).getAddress();
      mpcV2TokenAddress1 = new KeyPair({
        pub: mpc.deriveUnhardened(mpcV2TokenCommonKeyChain, 'm/1').slice(0, 64),
      }).getAddress();
    });

    beforeEach(() => {
      callBack = mpcV2ConsolidationSandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);

      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getLatestBlockhash', params: [{ commitment: 'finalized' }] },
        })
        .resolves(testData.SolResponses.getBlockhashResponse);

      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getFeeForMessage',
            params: [sinon.match.string, { commitment: 'finalized' }],
          },
        })
        .resolves(testData.SolResponses.getFeesForMessageResponse);

      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getMinimumBalanceForRentExemption', params: [165] },
        })
        .resolves(testData.SolResponses.getMinimumBalanceForRentExemptionResponse);

      mpcV2ConsolidationSandBox.stub(Transaction.prototype, 'toBroadcastFormat').returns('stub-serialized-tx');
    });

    afterEach(() => {
      mpcV2ConsolidationSandBox.restore();
    });

    it('should build MPCv2 signed native SOL consolidation recoveries across 2+ funded indexes', async function () {
      // Spy on the private detection helper — must be called once at top, not per-iteration
      const isMpcv2Spy = mpcV2ConsolidationSandBox.spy(Sol.prototype, 'isMpcv2SigningMaterial' as keyof Sol);

      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2Address1] } })
        .resolves(testData.SolResponses.getAccountBalanceResponseNoFunds);
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2Address2] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2Address3] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              mpcV2Address2,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              mpcV2Address3,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey2, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse2);

      const res = (await basecoin.recoverConsolidations({
        userKey: mpcV2UserKey,
        backupKey: mpcV2BackupKey,
        bitgoKey: mpcV2CommonKeyChain,
        walletPassphrase,
        startingScanIndex: 1,
        endingScanIndex: 4,
        durableNonces,
      })) as MPCTxs;

      res.should.not.be.empty();
      res.transactions.length.should.equal(2);
      (res.lastScanIndex ?? 0).should.equal(3);

      const txn1 = res.transactions[0] as MPCTx;
      txn1.serializedTx.should.equal('stub-serialized-tx');

      // isMpcv2SigningMaterial must NOT be called at all — recoverConsolidations detects directly
      // and threads multisigTypeVersion='MPCv2' so recover() skips detection entirely
      mpcV2ConsolidationSandBox.assert.notCalled(isMpcv2Spy);
    });

    it('should call isMpcv2SigningMaterial exactly zero times in recover() when multisigTypeVersion is pre-resolved', async function () {
      // isMpcv2SigningMaterial must not be called inside recover() when recoverConsolidations
      // pre-resolves the route and passes multisigTypeVersion='MPCv2'
      const isMpcv2Spy = mpcV2ConsolidationSandBox.spy(Sol.prototype, 'isMpcv2SigningMaterial' as keyof Sol);

      // addresses 1–4 all have no funds — scan range is 5 indexes wide
      for (const addr of [mpcV2Address1, mpcV2Address2, mpcV2Address3]) {
        callBack
          .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [addr] } })
          .resolves(testData.SolResponses.getAccountBalanceResponseNoFunds);
      }
      const mpcV2Address4 = new KeyPair({
        pub: (await EDDSAMethods.getInitializedMpcInstance()).deriveUnhardened(mpcV2CommonKeyChain, 'm/4').slice(0, 64),
      }).getAddress();
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2Address4] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              mpcV2Address4,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);

      await basecoin.recoverConsolidations({
        userKey: mpcV2UserKey,
        backupKey: mpcV2BackupKey,
        bitgoKey: mpcV2CommonKeyChain,
        walletPassphrase,
        startingScanIndex: 1,
        endingScanIndex: 5,
        durableNonces,
      });

      // recover() must not call isMpcv2SigningMaterial — multisigTypeVersion short-circuits it
      mpcV2ConsolidationSandBox.assert.notCalled(isMpcv2Spy);
    });

    it('should build MPCv2 signed SPL token consolidation recoveries', async function () {
      callBack
        .withArgs({ payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [mpcV2TokenAddress1] } })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              mpcV2TokenAddress1,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              mpcV2TokenBaseAddress,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);

      const res = (await basecoin.recoverConsolidations({
        userKey: mpcV2TokenUserKey,
        backupKey: mpcV2TokenBackupKey,
        bitgoKey: mpcV2TokenCommonKeyChain,
        walletPassphrase,
        startingScanIndex: 1,
        endingScanIndex: 2,
        tokenContractAddress: usdtMintAddress,
        durableNonces,
      })) as MPCTxs;

      res.should.not.be.empty();
      res.transactions.length.should.equal(1);
      const txn = res.transactions[0] as MPCTx;
      txn.serializedTx.should.equal('stub-serialized-tx');
    });

    it('should use legacy derivation for MPCv2 unsigned (no passphrase) consolidation — cold path unchanged', async function () {
      // Without walletPassphrase, isMpcV2 must be false, base address uses MPC.deriveUnhardened
      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [testData.wrwUser.walletAddress1] },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponseNoFunds);
      callBack
        .withArgs({
          payload: { id: '1', jsonrpc: '2.0', method: 'getBalance', params: [testData.wrwUser.walletAddress2] },
        })
        .resolves(testData.SolResponses.getAccountBalanceResponse);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getTokenAccountsByOwner',
            params: [
              testData.wrwUser.walletAddress2,
              { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
              { encoding: 'jsonParsed' },
            ],
          },
        })
        .resolves(testData.SolResponses.getTokenAccountsByOwnerResponseNoAccounts);
      callBack
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [testData.keys.durableNoncePubKey, { encoding: 'jsonParsed' }],
          },
        })
        .resolves(testData.SolResponses.getAccountInfoResponse);

      const res = (await basecoin.recoverConsolidations({
        bitgoKey: testData.wrwUser.bitgoKey,
        startingScanIndex: 1,
        endingScanIndex: 3,
        durableNonces,
      })) as MPCSweepTxs;

      res.should.not.be.empty();
      res.txRequests.length.should.equal(1);
      const txn1 = res.txRequests[0].transactions[0].unsignedTx;
      // source address is legacy-derived from walletAddress2
      should.equal(txn1.coinSpecific?.commonKeychain, testData.wrwUser.bitgoKey.replace(/\s/g, ''));
    });
  });

  describe('broadcastTransaction', function () {
    const sandBox = sinon.createSandbox();

    afterEach(() => {
      sandBox.restore();
    });

    it('should broadcast a transaction succesfully', async function () {
      const serializedSignedTransaction = testData.rawTransactions.transfer.signed;
      const broadcastStub = sandBox
        .stub(Sol.prototype, 'getDataFromNode' as keyof Sol)
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'sendTransaction',
            params: [
              serializedSignedTransaction,
              {
                encoding: 'base64',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.broadcastTransactionResponse);

      const broadcastTxn = await basecoin.broadcastTransaction({ serializedSignedTransaction });
      assert.ok(broadcastTxn);
      assert.ok(broadcastTxn.txId);
      assert.strictEqual(
        broadcastTxn.txId,
        '2id3YC2jK9G5Wo2phDx4gJVAew8DcY5NAojnVuao8rkxwPYPe8cSwE5GzhEgJA2y8fVjDEo6iR6ykBvDxrTQrtpb'
      );
      assert.strictEqual(broadcastStub.callCount, 1);
    });

    it('should throw if got an error from the node', async function () {
      const serializedSignedTransaction = testData.rawTransactions.transfer.signed;
      const broadcastStub = sandBox
        .stub(Sol.prototype, 'getDataFromNode' as keyof Sol)
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'sendTransaction',
            params: [
              serializedSignedTransaction,
              {
                encoding: 'base64',
              },
            ],
          },
        })
        .resolves(testData.SolResponses.broadcastTransactionResponseError);

      await assert.rejects(
        async () => {
          await basecoin.broadcastTransaction({ serializedSignedTransaction });
        },
        { message: 'Error broadcasting transaction: Transaction simulation failed: Blockhash not found' }
      );
      assert.strictEqual(broadcastStub.callCount, 1);
    });

    it('should throw if is not a valid transaction', async function () {
      const serializedSignedTransaction = 'randomstring';

      await assert.rejects(
        async () => {
          await basecoin.broadcastTransaction({ serializedSignedTransaction });
        },
        { message: 'Invalid raw transaction' }
      );
    });

    it('should throw if is not a signed transaction', async function () {
      const serializedSignedTransaction = testData.rawTransactions.transfer.unsigned;

      await assert.rejects(
        async () => {
          await basecoin.broadcastTransaction({ serializedSignedTransaction });
        },
        { message: 'Invalid raw transaction' }
      );
    });
  });

  describe('broadcastTransaction - v1', function () {
    const sandBox = sinon.createSandbox();
    const recentBlockhash = 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi';

    afterEach(() => {
      sandBox.restore();
    });

    // Build a real signed v1 (SIMD-0296/0385) transaction using the PR-A v1
    // serializer: compile the message (0x81 prefix), sign the message bytes with
    // the fee payer's ed25519 key, and append the signature at the tail.
    function buildV1SignedTransaction(): string {
      const signer = Keypair.generate();
      const feePayer = signer.publicKey;
      const tokenAddress = Keypair.generate().publicKey;

      const instruction = new TransactionInstruction({
        keys: [
          { pubkey: feePayer, isSigner: true, isWritable: true },
          { pubkey: tokenAddress, isSigner: false, isWritable: true },
        ],
        programId: TOKEN_2022_PROGRAM_ID,
        data: Buffer.from([27, 5, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0f, 6]),
      });

      const messageBytes = compileTransactionMessage({
        version: 1,
        instructions: [instruction],
        feePayer,
        recentBlockhash,
        transactionConfig: {
          computeUnitLimit: 200_000,
          heapSize: 32_768,
          loadedAccountsDataSizeLimit: 65_536,
          priorityFee: 5_000,
        },
      });

      const signature = nacl.sign.detached(messageBytes, signer.secretKey);
      const wireBytes = serializeWireTransaction(messageBytes, [signature]);
      return Buffer.from(wireBytes).toString('base64');
    }

    it('broadcasts a valid signed v1 transaction (0x81)', async function () {
      const serializedSignedTransaction = buildV1SignedTransaction();
      const rawBytes = Buffer.from(serializedSignedTransaction, 'base64');
      assert.strictEqual(rawBytes[0], 0x81);

      const broadcastStub = sandBox
        .stub(Sol.prototype, 'getDataFromNode' as keyof Sol)
        .withArgs({
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'sendTransaction',
            params: [serializedSignedTransaction, { encoding: 'base64' }],
          },
        })
        .resolves(testData.SolResponses.broadcastTransactionResponse);

      const broadcastTxn = await basecoin.broadcastTransaction({ serializedSignedTransaction });
      assert.ok(broadcastTxn);
      assert.ok(broadcastTxn.txId);
      assert.strictEqual(broadcastStub.callCount, 1);
    });

    it('rejects a v1 transaction with a tampered signature', async function () {
      const serializedSignedTransaction = buildV1SignedTransaction();
      const rawBytes = Buffer.from(serializedSignedTransaction, 'base64');
      // Flip the last byte: it lies inside the trailing signature, so the
      // structure stays valid but the ed25519 signature no longer verifies.
      rawBytes[rawBytes.length - 1] ^= 0xff;
      const tampered = rawBytes.toString('base64');

      const broadcastStub = sandBox
        .stub(Sol.prototype, 'getDataFromNode' as keyof Sol)
        .resolves(testData.SolResponses.broadcastTransactionResponse);

      await assert.rejects(async () => {
        await basecoin.broadcastTransaction({ serializedSignedTransaction: tampered });
      }, /Signature verification failed/);
      // Validation must fail before any node call is made.
      assert.strictEqual(broadcastStub.callCount, 0);
    });
  });

  describe('AuditKey', () => {
    const { key: keyString, commonKeychain } = solBackupKey;
    const key = keyString.replace(/\s/g, '');
    const walletPassphrase = 'kAm[EFQ6o=SxlcLFDw%,';
    const multiSigType = 'tss';

    it('should return for valid inputs', () => {
      basecoin.assertIsValidKey({
        encryptedPrv: key,
        publicKey: commonKeychain,
        walletPassphrase,
        multiSigType,
      });
    });

    it('should throw error if the commonKeychain is invalid', async () => {
      const alteredCommonKeychain = generateRandomPassword(10);
      await assert.rejects(
        () =>
          basecoin.assertIsValidKey({
            encryptedPrv: key,
            publicKey: alteredCommonKeychain,
            walletPassphrase,
            multiSigType,
          }),
        {
          message: 'Invalid common keychain',
        }
      );
    });

    it('should throw error if the walletPassphrase is incorrect', async () => {
      const incorrectPassphrase = 'foo';
      await assert.rejects(
        () =>
          basecoin.assertIsValidKey({
            encryptedPrv: key,
            publicKey: commonKeychain,
            walletPassphrase: incorrectPassphrase,
            multiSigType,
          }),
        {
          message: 'failed to decrypt prv: incorrect password',
        }
      );
    });

    it('should throw error if the key is altered', async () => {
      const alteredKey = key.replace(/[0-9]/g, '0');
      await assert.rejects(
        () =>
          basecoin.assertIsValidKey({
            encryptedPrv: alteredKey,
            publicKey: commonKeychain,
            walletPassphrase,
            multiSigType,
          }),
        {
          message: 'failed to decrypt prv: decrypt: ciphertext is not valid JSON',
        }
      );
    });

    it('should verify consolidation transaction', async function () {
      // Set up wallet data
      const walletData = {
        id: '5b34252f1bf349930e34020a00000000',
        coin: 'tsol',
        keys: [
          '5b3424f91bf349930e34017500000000',
          '5b3424f91bf349930e34017600000000',
          '5b3424f91bf349930e34017700000000',
        ],
        coinSpecific: {
          rootAddress: wallet.pub,
        },
        multisigType: 'tss',
      };
      const fakePrv = await encrypt('password', 'prv');

      const walletObj = new Wallet(bitgo, basecoin, walletData);
      const bgUrl = common.Environments['mock'].uri;

      nock(bgUrl)
        .get('/api/v2/tsol/key/5b3424f91bf349930e34017500000000')
        .reply(200, [
          {
            encryptedPrv: fakePrv,
          },
        ]);

      // Mock the API response for buildAccountConsolidations
      nock(bgUrl)
        .post('/api/v2/tsol/wallet/5b34252f1bf349930e34020a00000000/consolidateAccount/build')
        .reply(200, [
          {
            txRequestId: '4fdd0cae-2563-43b1-b5cf-94865158ca10',
            walletId: '63068ed4efa63a000877f02fd4b0fa6d',
            txHex:
              '02000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000006f50130abf8d0d8943c5b9a51a574886a7d7b3d8db18f0ddb4ab8b6d3ec27e3c2f36f3339bb92d4296af6ae4d3abfbb07877f77d0033c883de08fa4a2eea670d0201020674a9df2b94aa4b4ada1202dc2891be366501d0acb4a01ca3e02e7fd6c1f505a71c96172044f1217c3784e8f02f49e2c8fc3591e81294ab54394f9d22fd7b7a8f8401c3f67cfa52518b34a09b08f4ea77e1c4fb9d89bfaccdc33cf8b8a9cf8d7bf0e04c89c50428e4eda5cbb759427c370f0a29a50bb0d1407e57924b0cc5b36f000000000000000000000000000000000000000000000000000000000000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000040c9568195d67eb6b396fdbe97ba2e276622ef0023af09f23e6e0292abb678d90204030305010404000000040200020c020000000100000000000000',
            feeInfo: {
              fee: 10000,
              feeString: '10000',
            },
            txInfo: {
              minerFee: '10000',
              spendAmount: '1547864',
              spendAmounts: [
                {
                  coinName: 'tsol',
                  amountString: '1547864',
                },
              ],
              payGoFee: '0',
              outputs: [
                {
                  address: '8rQXeVEMrKvtWCEJirEM6cKYnbZuTqVTbqRPiMMAJ8R4',
                  value: 1547864,
                  wallet: '63068ed4efa63a000877f02f',
                  wallets: ['63068ed4efa63a000877f02f'],
                  enterprise: '62d71a6b86068f0008f029fd',
                  enterprises: ['62d71a6b86068f0008f029fd'],
                  valueString: '1547864',
                  coinName: 'tsol',
                  walletType: 'hot',
                  walletTypes: ['hot'],
                },
              ],
              inputs: [
                {
                  value: 1547864,
                  address: 'CmYsN3f8bcm4BDkFJWNsvYgjRxMTLH6vbJWNfYdmH7GU',
                  valueString: '1547864',
                },
                {
                  value: 10000,
                  address: 'CmYsN3f8bcm4BDkFJWNsvYgjRxMTLH6vbJWNfYdmH7GU',
                  valueString: '10000',
                },
              ],
              type: 'Send',
            },
            consolidateId: '68a7d5d0c66e74e216b97173bd558c6d',
            coin: 'tsol',
          },
        ]);

      // Call the function to test
      await assert.rejects(
        async () => {
          await walletObj.sendAccountConsolidations({
            walletPassphrase: 'password',
          });
        },
        {
          message: 'tx outputs does not match with expected address',
        }
      );
    });

    it('should verify valid a consolidation transaction', async () => {
      const consolidationTx = {
        txRequestId: '4fdd0cae-2563-43b1-b5cf-94865158ca10',
        walletId: '63068ed4efa63a000877f02fd4b0fa6d',
        txHex:
          '02000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000002010206aeda253a331de489838246df93879440af8c62ac4967658edc2bb5d52b9759d91c96172044f1217c3784e8f02f49e2c8fc3591e81294ab54394f9d22fd7b7a8f74a9df2b94aa4b4ada1202dc2891be366501d0acb4a01ca3e02e7fd6c1f505a7d2734f3952f3eb4aefcf6c7a6092e979dd3fe5563ccfaca1cc92652a15ddd393000000000000000000000000000000000000000000000000000000000000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea9400000428dad41bbedeb38018379e4ceeb7e80757d74dd00ae8c47c38d597477339ad80204030305010404000000040200020c02000000589e170000000000',
        feeInfo: {
          fee: 10000,
          feeString: '10000',
        },
        txInfo: {
          minerFee: '10000',
          spendAmount: '1547864',
          spendAmounts: [
            {
              coinName: 'tsol',
              amountString: '1547864',
            },
          ],
          payGoFee: '0',
          outputs: [
            {
              address: '8rQXeVEMrKvtWCEJirEM6cKYnbZuTqVTbqRPiMMAJ8R4',
              value: 1547864,
              wallet: '63068ed4efa63a000877f02f',
              wallets: ['63068ed4efa63a000877f02f'],
              enterprise: '62d71a6b86068f0008f029fd',
              enterprises: ['62d71a6b86068f0008f029fd'],
              valueString: '1547864',
              coinName: 'tsol',
              walletType: 'hot',
              walletTypes: ['hot'],
            },
          ],
          inputs: [
            {
              value: 1547864,
              address: 'CmYsN3f8bcm4BDkFJWNsvYgjRxMTLH6vbJWNfYdmH7GU',
              valueString: '1547864',
            },
            {
              value: 10000,
              address: 'CmYsN3f8bcm4BDkFJWNsvYgjRxMTLH6vbJWNfYdmH7GU',
              valueString: '10000',
            },
          ],
          type: 'Send',
        },
        consolidateId: '68a7d5d0c66e74e216b97173bd558c6d',
        coin: 'tsol',
      };

      const mockedWallet: Partial<IWallet> = {
        coinSpecific: () => {
          const cs = {
            rootAddress: '8rQXeVEMrKvtWCEJirEM6cKYnbZuTqVTbqRPiMMAJ8R4',
          } as WalletCoinSpecific;
          return cs;
        },
      };

      try {
        if (
          !(await basecoin.verifyTransaction({
            blockhash: '',
            feePayer: '',
            txParams: {},
            txPrebuild: consolidationTx as unknown as TransactionPrebuild,
            walletType: 'tss',
            wallet: mockedWallet as IWallet,
            verification: {
              consolidationToBaseAddress: true,
            },
          }))
        ) {
          assert.fail('Transaction should pass verification');
        }
      } catch (e) {
        assert.fail('Transaction should pass verification');
      }
    });

    it('should verify a token consolidation transaction', async () => {
      const consolidationTx = {
        txRequestId: '4fdd0cae-2563-43b1-b5cf-94865158ca10',
        walletId: '63068ed4efa63a000877f02fd4b0fa6d',
        txHex:
          '02b7c2c7829eded4e8f947c90ed3b9afce71f616eb47dfcfbf4b765778149060013acb33b9f67fdd9c2512f48fac4e4c049eab93829b69404f3bd166fe3242c90700000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020104096da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee7298bfac55101f177735659d42ed6be890ef3a1d204d9e33f32e24c5635327ca66d1fe00826e5a4f759f87b279c1aee19cce5301af4ed66ae17db48b201ed6c2a0e8a28bf565627f1ab8a34b1a95ee1b0a2a39084f1f0e2acb1c394b20185d8e0b22657c8d9c4ce5f6495efb6410c199011530f90e3ab9d8d1e4206f9ae0ffeb0000000000000000000000000000000000000000000000000000000000000000c5f9fb32f49111ab20c33f2598fc836c113e291881ac21ee29169394011244e406a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000006ddf6e1d765a193d9cbe146ceeb79ac1cb485ed5f5b37913a8cf5857eff00a9de13c74d2b4d948e1608ea6eebdafe75bc2f995aad11b21d1e2c94f2a2d12f6802050303070004040000000804020604010a0ce0076bb20400000006',
        feeInfo: {
          fee: 10000,
          feeString: '10000',
        },
        txInfo: {
          inputs: [
            {
              address: '8iLa26KSbdpBUzNK7uYq8FvyuyA5h4k4erDHsDcPbHus',
              value: 2.0173228e10,
              valueString: '20173228000',
            },
            {
              address: '8P2kX7Tyh9eS3RKdaBhqbEtQGAX58DXzL7mhDQABGX2d',
              value: 10000,
              valueString: '10000',
            },
          ],
          minerFee: '10000',
          outputs: [
            {
              address: 'HBxZShcE86UMmF93KUM8eWJKqeEXi5cqWCLYLMMhqMYm',
              coinName: 'sol:wif',
              enterprise: {
                $oid: '5553ba8ae7a5c77006719661',
              },
              enterprises: [
                {
                  $oid: '5553ba8ae7a5c77006719661',
                },
              ],
              value: 2.0173228e10,
              valueString: '20173228000',
              wallet: {
                $oid: '62f4c3720d92c50008257eb5',
              },
              walletType: 'hot',
              wallets: [
                {
                  $oid: '62f4c3720d92c50008257eb5',
                },
              ],
            },
          ],
          payGoFee: '0',
          spendAmount: '20173228000',
          spendAmounts: [
            {
              amountString: '20173228000',
              coinName: 'sol:wif',
            },
          ],
          type: 'Send',
        },
        consolidateId: '6712d7fda6de4906d658c04aebbf8f9b',
        coin: 'tsol',
      };

      const mockedWallet: Partial<IWallet> = {
        coinSpecific: () => {
          const cs = {
            rootAddress: 'HBxZShcE86UMmF93KUM8eWJKqeEXi5cqWCLYLMMhqMYm',
          } as WalletCoinSpecific;
          return cs;
        },
      };

      try {
        if (
          !(await basecoin.verifyTransaction({
            blockhash: '',
            feePayer: '',
            txParams: {},
            txPrebuild: consolidationTx as unknown as TransactionPrebuild,
            walletType: 'tss',
            wallet: mockedWallet as IWallet,
            verification: {
              consolidationToBaseAddress: true,
            },
          }))
        ) {
          assert.fail('Transaction should pass verification');
        }
      } catch (e) {
        assert.fail('Transaction should pass verification');
      }
    });

    it('should verify a spoofed token consolidation transaction', async () => {
      const consolidationTx = {
        txRequestId: '4fdd0cae-2563-43b1-b5cf-94865158ca10',
        walletId: '63068ed4efa63a000877f02fd4b0fa6d',
        txHex:
          '02b7c2c7829eded4e8f947c90ed3b9afce71f616eb47dfcfbf4b765778149060013acb33b9f67fdd9c2512f48fac4e4c049eab93829b69404f3bd166fe3242c90700000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020104096da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee7298bfac55101f177735659d42ed6be890ef3a1d204d9e33f32e24c5635327ca66d1fe00826e5a4f759f87b279c1aee19cce5301af4ed66ae17db48b201ed6c2a0e8a28bf565627f1ab8a34b1a95ee1b0a2a39084f1f0e2acb1c394b20185d8e0b22657c8d9c4ce5f6495efb6410c199011530f90e3ab9d8d1e4206f9ae0ffeb0000000000000000000000000000000000000000000000000000000000000000c5f9fb32f49111ab20c33f2598fc836c113e291881ac21ee29169394011244e406a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000006ddf6e1d765a193d9cbe146ceeb79ac1cb485ed5f5b37913a8cf5857eff00a9de13c74d2b4d948e1608ea6eebdafe75bc2f995aad11b21d1e2c94f2a2d12f6802050303070004040000000804020604010a0ce0076bb20400000006',
        feeInfo: {
          fee: 10000,
          feeString: '10000',
        },
        txInfo: {
          inputs: [
            {
              address: '8iLa26KSbdpBUzNK7uYq8FvyuyA5h4k4erDHsDcPbHus',
              value: 2.0173228e10,
              valueString: '20173228000',
            },
            {
              address: '8P2kX7Tyh9eS3RKdaBhqbEtQGAX58DXzL7mhDQABGX2d',
              value: 10000,
              valueString: '10000',
            },
          ],
          minerFee: '10000',
          outputs: [
            {
              address: 'HBxZShcE86UMmF93KUM8eWJKqeEXi5cqWCLYLMMhqMYm',
              coinName: 'sol:wif',
              enterprise: {
                $oid: '5553ba8ae7a5c77006719661',
              },
              enterprises: [
                {
                  $oid: '5553ba8ae7a5c77006719661',
                },
              ],
              value: 2.0173228e10,
              valueString: '20173228000',
              wallet: {
                $oid: '62f4c3720d92c50008257eb5',
              },
              walletType: 'hot',
              wallets: [
                {
                  $oid: '62f4c3720d92c50008257eb5',
                },
              ],
            },
          ],
          payGoFee: '0',
          spendAmount: '20173228000',
          spendAmounts: [
            {
              amountString: '20173228000',
              coinName: 'sol:wif',
            },
          ],
          type: 'Send',
        },
        consolidateId: '6712d7fda6de4906d658c04aebbf8f9b',
        coin: 'tsol',
      };

      const mockedWallet: Partial<IWallet> = {
        coinSpecific: () => {
          const cs = {
            rootAddress: '8rQXeVEMrKvtWCEJirEM6cKYnbZuTqVTbqRPiMMAJ8R4',
          } as WalletCoinSpecific;
          return cs;
        },
      };

      await assert.rejects(
        async () =>
          basecoin.verifyTransaction({
            blockhash: '',
            feePayer: '',
            txParams: {},
            txPrebuild: consolidationTx as unknown as TransactionPrebuild,
            walletType: 'tss',
            wallet: mockedWallet as IWallet,
            verification: {
              consolidationToBaseAddress: true,
            },
          }),
        {
          message: 'tx outputs does not match with expected address',
        }
      );
    });
  });

  describe('blind signing token enablement protection', () => {
    it('should verify as valid the enabletoken intent when prebuild tx matchs user intent ', async function () {
      const { txParams, txPrebuildRaw, walletData } = testData.enableTokenFixtures;
      const wallet = new Wallet(bitgo, basecoin, walletData);
      const sameIntentTx = await basecoin.verifyTransaction({
        txParams,
        txPrebuild: txPrebuildRaw,
        wallet,
        verification: { verifyTokenEnablement: true },
      } as unknown as SolVerifyTransactionOptions);

      sameIntentTx.should.equal(true);
    });

    it('should thrown an error when tampered prebuild tx type ', async function () {
      const { txParams, txPrebuildRaw, sendTxHex, walletData } = testData.enableTokenFixtures;
      const tamperedTxPrebuild = { ...txPrebuildRaw, txHex: sendTxHex };

      const wallet = new Wallet(bitgo, basecoin, walletData);

      await assert.rejects(
        async () =>
          await basecoin.verifyTransaction({
            txParams,
            txPrebuild: tamperedTxPrebuild,
            wallet,
            verification: { verifyTokenEnablement: true },
          } as unknown as SolVerifyTransactionOptions),
        {
          message:
            'Invalid transaction type on token enablement: expected "AssociatedTokenAccountInitialization" or "ConfidentialTransfer", got "Send".',
        }
      );
    });

    it('should verify that tokenName matches between user intent and hex', async function () {
      const { txParams, txPrebuildRaw, wrongTokenNameTxHex, walletData } = testData.enableTokenFixtures;
      const tamperedTxPrebuild = { ...txPrebuildRaw, txHex: wrongTokenNameTxHex };
      const wallet = new Wallet(bitgo, basecoin, walletData);

      await assert.rejects(
        async () =>
          basecoin.verifyTransaction({
            txParams,
            txPrebuild: tamperedTxPrebuild,
            wallet,
            verification: { verifyTokenEnablement: true },
          } as unknown as SolVerifyTransactionOptions),
        { message: 'Invalid token name: expected tsol:ray, got tsol:t22mint on token enablement tx' }
      );
    });

    it('should verify that tokenAddr matches between user intent and hex', async function () {
      const { txParams, txPrebuildRaw, wrongAddrTxHex, walletData } = testData.enableTokenFixtures;
      const tamperedTxPrebuild = { ...txPrebuildRaw, txHex: wrongAddrTxHex };

      const wallet = new Wallet(bitgo, basecoin, walletData);
      await assert.rejects(
        async () =>
          basecoin.verifyTransaction({
            txParams,
            txPrebuild: tamperedTxPrebuild,
            wallet,
            verification: { verifyTokenEnablement: true },
          } as unknown as SolVerifyTransactionOptions),
        {
          message:
            'Invalid token address: expected 4bTYvvv2Hk4v2kQW8HZFFS4SzYPztQshw9Gm1suXmaBj, got G1LEgANAwKo7b8NfxTsMzrbBYDkXqi5REVJY8thrMRQm on token enablement tx',
        }
      );
    });

    it('should fail sendTokenEnablement call on spoofed data', async function () {
      const { sendTokenEnablementPayload, walletData, wrongTokenNameTxHex } = testData.enableTokenFixtures;
      const wallet = new Wallet(bitgo, basecoin, walletData);
      nock('https://bitgo.fakeurl').get('/api/v2/tsol/key/68bafed588671cf94ed8a5dbba882ad3').reply(200, {});
      await assert.rejects(
        async () =>
          wallet.sendTokenEnablement({
            verification: { verifyTokenEnablement: true },
            ...sendTokenEnablementPayload,
            prebuildTx: { ...sendTokenEnablementPayload.prebuildTx, txHex: wrongTokenNameTxHex },
          } as unknown as PrebuildAndSignTransactionOptions),
        {
          message: 'Invalid token name: expected tsol:ray, got tsol:t22mint on token enablement tx',
        }
      );
    });
  });

  describe('isWalletAddress', () => {
    it('should verify valid wallet address with correct keychain and index', async function () {
      const address = '7YAesfwPk41VChUgr65bm8FEep7ymWqLSW5rpYB5zZPY';
      const commonKeychain =
        '8ea32ecacfc83effbd2e2790ee44fa7c59b4d86c29a12f09fb613d8195f93f4e21875cad3b98adada40c040c54c3569467df41a020881a6184096378701862bd';
      const index = '1';
      const keychains = [{ id: '1', type: 'tss' as const, commonKeychain }];

      const result = await basecoin.isWalletAddress({ keychains, address, index });
      result.should.equal(true);
    });

    it('should throw error for address with incorrect keychain', async function () {
      const address = '7YAesfwPk41VChUgr65bm8FEep7ymWqLSW5rpYB5zZPY';
      const wrongKeychain =
        '0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';
      const index = '1';
      const keychains = [{ id: '1', type: 'tss' as const, commonKeychain: wrongKeychain }];

      await assert.rejects(async () => await basecoin.isWalletAddress({ keychains, address, index }), {
        message: `address validation failure: ${address} is not a wallet address`,
      });
    });

    it('should throw error for address with incorrect index', async function () {
      const address = '7YAesfwPk41VChUgr65bm8FEep7ymWqLSW5rpYB5zZPY';
      const commonKeychain =
        '8ea32ecacfc83effbd2e2790ee44fa7c59b4d86c29a12f09fb613d8195f93f4e21875cad3b98adada40c040c54c3569467df41a020881a6184096378701862bd';
      const wrongIndex = '999';
      const keychains = [{ id: '1', type: 'tss' as const, commonKeychain }];

      await assert.rejects(async () => await basecoin.isWalletAddress({ keychains, address, index: wrongIndex }), {
        message: `address validation failure: ${address} is not a wallet address`,
      });
    });

    it('should throw error for invalid address', async function () {
      const invalidAddress = 'invalidaddress';
      const commonKeychain =
        '8ea32ecacfc83effbd2e2790ee44fa7c59b4d86c29a12f09fb613d8195f93f4e21875cad3b98adada40c040c54c3569467df41a020881a6184096378701862bd';
      const index = '1';
      const keychains = [{ id: '1', type: 'tss' as const, commonKeychain }];

      await assert.rejects(async () => await basecoin.isWalletAddress({ keychains, address: invalidAddress, index }), {
        message: `invalid address: ${invalidAddress}`,
      });
    });

    it('should verify address with derivation prefix for SMC wallets', async function () {
      // Address derived with derivation prefix m/999999/148242355/239336845/1
      const address = 'CC715Q92C8vuEFT5xujE55Do6BkWRdpDvr7Vh8iUNUBw';
      const commonKeychain =
        '8ea32ecacfc83effbd2e2790ee44fa7c59b4d86c29a12f09fb613d8195f93f4e21875cad3b98adada40c040c54c3569467df41a020881a6184096378701862bd';
      const index = '1';
      const derivedFromParentWithSeed = 'smc-test-seed-123';
      const keychains = [{ id: '1', type: 'tss' as const, commonKeychain }];

      // This test verifies that derivedFromParentWithSeed is accepted as a parameter
      // and the verification function correctly computes the derivation prefix internally
      const result = await basecoin.isWalletAddress({ keychains, address, index, derivedFromParentWithSeed });
      result.should.equal(true);
    });
  });

  describe('deriveAddress', () => {
    // Same vector as the isWalletAddress tests above: commonKeychain @ index 1 -> address.
    const address = '7YAesfwPk41VChUgr65bm8FEep7ymWqLSW5rpYB5zZPY';
    const commonKeychain =
      '8ea32ecacfc83effbd2e2790ee44fa7c59b4d86c29a12f09fb613d8195f93f4e21875cad3b98adada40c040c54c3569467df41a020881a6184096378701862bd';
    const keychains = [{ id: '1', type: 'tss' as const, commonKeychain }];

    it('should derive the expected address for a given commonKeychain and index', async function () {
      const result = await basecoin.deriveAddress({ keychains, index: 1 });
      result.address.should.equal(address);
      result.index.should.equal(1);
      assert.strictEqual(result.derivationPath, 'm/1');
    });

    it('should derive a different address for a different index', async function () {
      const result = await basecoin.deriveAddress({ keychains, index: 2 });
      result.address.should.not.equal(address);
    });

    it('round-trips with isWalletAddress (derived address verifies as true)', async function () {
      const derived = await basecoin.deriveAddress({ keychains, index: 5 });
      const verified = await basecoin.isWalletAddress({ keychains, address: derived.address, index: 5 });
      verified.should.equal(true);
    });

    it('should use the SMC prefix path when derivedFromParentWithSeed is set', async function () {
      const derivedFromParentWithSeed = 'smc-test-seed-123';
      const derived = await basecoin.deriveAddress({ keychains, index: 1, derivedFromParentWithSeed });
      // round-trips through the SMC verify path
      const verified = await basecoin.isWalletAddress({
        keychains,
        address: derived.address,
        index: 1,
        derivedFromParentWithSeed,
      });
      verified.should.equal(true);
    });

    it('should throw if keychains are missing', async function () {
      await assert.rejects(async () => await basecoin.deriveAddress({ keychains: [], index: 0 }), /keychains/);
    });

    it('should derive the SPL token (ATA) address when tokenName is given', async function () {
      // owner = native address at index 1 (7YAesf…); ATA for sol:usdc:
      const result = await basecoin.deriveAddress({ keychains, index: 1, tokenName: 'sol:usdc' });
      result.address.should.equal('FG1XMJdXBQ5uYaNoKposABg6erxsvzbwC283W2ipnjQB');
      result.address.should.not.equal(address); // not the native address
      result.index.should.equal(1);
    });

    it('the derived token ATA matches getAssociatedTokenAccountAddress for the owner+mint', async function () {
      const native = await basecoin.deriveAddress({ keychains, index: 3 });
      const token = await basecoin.deriveAddress({ keychains, index: 3, tokenName: 'sol:usdc' });
      const mint = (coins.get('sol:usdc') as unknown as { tokenAddress: string }).tokenAddress;
      const expectedAta = await getAssociatedTokenAccountAddress(mint, native.address, true);
      token.address.should.equal(expectedAta);
    });

    it('should throw for an unknown token name', async function () {
      await assert.rejects(
        async () => await basecoin.deriveAddress({ keychains, index: 1, tokenName: 'sol:not-a-real-token' }),
        /unknown or unsupported SOL token/
      );
    });
  });

  describe('getAddressFromPublicKey', () => {
    it('should convert public key to base58 address', function () {
      const publicKey = '61220a9394802b1d1df37b35f7a3197970f48081092cee011fc98f7b71b2bd43';
      const expectedAddress = '7YAesfwPk41VChUgr65bm8FEep7ymWqLSW5rpYB5zZPY';

      const address = basecoin.getAddressFromPublicKey(publicKey);
      address.should.equal(expectedAddress);
    });
  });

  describe('resolveTransferHookAccounts', () => {
    const sandBox = sinon.createSandbox();
    const mintAddress = resources.sol2022TokenTransfers.mint;
    const sourceAddress = resources.associatedTokenAccountsForSol2022.accounts[0].ata;
    const destinationAddress = resources.associatedTokenAccounts.accounts[0].ata;
    const ownerAddress = resources.authAccount.pub;
    const amount = '500000';
    const decimals = 6;
    // Arbitrary but valid base58 pubkeys used purely as fixtures.
    const hookProgramId = new PublicKey('GbQ8ZiEFzGGTeYoXwtZtcoxwPcMyUcmZDduMVNdUPKpX');
    const extraMetas: ExtraAccountMeta[] = [
      { pubkey: '98wFF5MpMjMQbfDF2MPzo8LCGX37unZR1ohRA1mU9GmJ', isSigner: false, isWritable: true },
      { pubkey: '48n7YGEww7fKMfJ5gJ3sQC3rM6RWGjpUsghqVfXVkR5A', isSigner: false, isWritable: false },
      { pubkey: '9sQhAH7vV3RKTCK13VY4EiNjs3qBq1srSYxdNufdAAXm', isSigner: false, isWritable: false },
    ];

    // Token-2022 mint account layout: 82-byte base MintLayout, padded to the
    // 165-byte account size, an account-type byte (1 = Mint), then the extension
    // TLV. TransferHook is extension type 14 with 64 bytes (authority + programId).
    const buildMintWithTransferHook = (mintDecimals: number, hookProgram: PublicKey): Buffer => {
      const data = Buffer.alloc(234);
      data.writeUInt8(mintDecimals, 44); // MintLayout.decimals
      data.writeUInt8(1, 45); // MintLayout.isInitialized
      data.writeUInt8(1, 165); // AccountType.Mint
      data.writeUInt16LE(14, 166); // extension type: TransferHook
      data.writeUInt16LE(64, 168); // extension length
      // authority occupies [170, 202); programId occupies [202, 234)
      hookProgram.toBuffer().copy(data, 202);
      return data;
    };

    // Plain SPL/Token-2022 mint with no extensions (base MintLayout only).
    const buildBaseMint = (mintDecimals: number): Buffer => {
      const data = Buffer.alloc(82);
      data.writeUInt8(mintDecimals, 44);
      data.writeUInt8(1, 45);
      return data;
    };

    // ExtraAccountMetaList account: u64 discriminator + u32 length + u32 count,
    // then 35-byte ExtraAccountMeta entries (discriminator 0 = fixed address).
    const buildExtraAccountMetaList = (metas: ExtraAccountMeta[]): Buffer => {
      const headerSize = 16;
      const data = Buffer.alloc(headerSize + metas.length * 35);
      data.writeUInt32LE(4 + metas.length * 35, 8); // length
      data.writeUInt32LE(metas.length, 12); // count
      let offset = headerSize;
      for (const meta of metas) {
        data.writeUInt8(0, offset); // discriminator: fixed address
        new PublicKey(meta.pubkey).toBuffer().copy(data, offset + 1); // addressConfig
        data.writeUInt8(meta.isSigner ? 1 : 0, offset + 33);
        data.writeUInt8(meta.isWritable ? 1 : 0, offset + 34);
        offset += 35;
      }
      return data;
    };

    const accountInfoResponse = (data: Buffer | null, owner: string) => ({
      status: 200,
      body: {
        result: {
          value:
            data === null
              ? null
              : {
                  data: [data.toString('base64'), 'base64'],
                  executable: false,
                  owner,
                  lamports: 1,
                  rentEpoch: 0,
                },
        },
      },
    });

    const stubNode = (accounts: Record<string, { data: Buffer | null; owner: string }>): void => {
      const callBack = sandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);
      callBack.callsFake(async (...args: unknown[]) => {
        const params = args[0] as { payload?: { params?: unknown[] } };
        const requestedPubkey = params.payload?.params?.[0] as string;
        const account = accounts[requestedPubkey];
        if (!account) {
          return accountInfoResponse(null, TOKEN_2022_PROGRAM_ID.toBase58());
        }
        return accountInfoResponse(account.data, account.owner);
      });
    };

    afterEach(() => {
      sandBox.restore();
    });

    it('resolves the ordered extra accounts for a mint with a transfer hook', async function () {
      const validationStatePubkey = getExtraAccountMetaAddress(new PublicKey(mintAddress), hookProgramId);
      stubNode({
        [mintAddress]: {
          data: buildMintWithTransferHook(decimals, hookProgramId),
          owner: TOKEN_2022_PROGRAM_ID.toBase58(),
        },
        [validationStatePubkey.toBase58()]: {
          data: buildExtraAccountMetaList(extraMetas),
          owner: hookProgramId.toBase58(),
        },
      });

      const result = await basecoin.resolveTransferHookAccounts(
        mintAddress,
        sourceAddress,
        destinationAddress,
        ownerAddress,
        amount
      );

      // extra accounts, then the hook program, then the validation state account
      result.should.have.length(extraMetas.length + 2);
      result.slice(0, extraMetas.length).should.deepEqual(extraMetas);
      result[extraMetas.length].should.deepEqual({
        pubkey: hookProgramId.toBase58(),
        isSigner: false,
        isWritable: false,
      });
      result[extraMetas.length + 1].should.deepEqual({
        pubkey: validationStatePubkey.toBase58(),
        isSigner: false,
        isWritable: false,
      });
    });

    it('returns an empty array for a mint without a transfer hook', async function () {
      stubNode({
        [mintAddress]: {
          data: buildBaseMint(decimals),
          owner: TOKEN_2022_PROGRAM_ID.toBase58(),
        },
      });

      const result = await basecoin.resolveTransferHookAccounts(
        mintAddress,
        sourceAddress,
        destinationAddress,
        ownerAddress,
        amount
      );
      result.should.deepEqual([]);
    });

    it('returns an empty array when the mint account is not found', async function () {
      stubNode({});

      const result = await basecoin.resolveTransferHookAccounts(
        mintAddress,
        sourceAddress,
        destinationAddress,
        ownerAddress,
        amount
      );
      result.should.deepEqual([]);
    });
  });

  describe('resolvePermissionlessThaw', () => {
    const sandBox = sinon.createSandbox();
    const mintAddress = resources.sol2022TokenTransfers.mint;
    const tokenAccount = resources.associatedTokenAccountsForSol2022.accounts[0].ata;
    const tokenAccountOwner = resources.authAccount.pub;
    const authority = resources.nonceAccount.pub;
    // Arbitrary but valid base58 pubkey used purely as the gating program fixture.
    const gatingProgram = new PublicKey('GbQ8ZiEFzGGTeYoXwtZtcoxwPcMyUcmZDduMVNdUPKpX');
    const tokenAclProgramId = new PublicKey(TOKEN_ACL_PROGRAM_ID);

    // Fixed-address extra account metas the gating program requires (discriminator 0 entries).
    const extraMetas: ExtraAccountMeta[] = [
      { pubkey: '98wFF5MpMjMQbfDF2MPzo8LCGX37unZR1ohRA1mU9GmJ', isSigner: false, isWritable: true },
      { pubkey: '9sQhAH7vV3RKTCK13VY4EiNjs3qBq1srSYxdNufdAAXm', isSigner: false, isWritable: false },
    ];

    const [mintConfigPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(TOKEN_ACL_MINT_CONFIG_SEED), new PublicKey(mintAddress).toBuffer()],
      tokenAclProgramId
    );
    const [flagAccountPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(TOKEN_ACL_FLAG_ACCOUNT_SEED), new PublicKey(tokenAccount).toBuffer()],
      tokenAclProgramId
    );
    const [thawExtraMetasPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(TOKEN_ACL_THAW_EXTRA_METAS_SEED), new PublicKey(mintAddress).toBuffer()],
      gatingProgram
    );

    // MintConfig layout: u8 discriminator, u8 bump, bool thaw, bool freeze, pubkey mint(32),
    // pubkey freezeAuthority(32), pubkey gatingProgram(32). Total 100 bytes.
    const buildMintConfig = (enablePermissionlessThaw: boolean, gateProgram: PublicKey): Buffer => {
      const data = Buffer.alloc(100);
      data.writeUInt8(1, 0); // discriminator
      data.writeUInt8(255, 1); // bump
      data.writeUInt8(enablePermissionlessThaw ? 1 : 0, 2);
      data.writeUInt8(0, 3); // enablePermissionlessFreeze
      new PublicKey(mintAddress).toBuffer().copy(data, 4);
      tokenAclProgramId.toBuffer().copy(data, 36); // freezeAuthority
      gateProgram.toBuffer().copy(data, 68);
      return data;
    };

    // ExtraAccountMetaList account: u64 discriminator + u32 length + u32 count, then 35-byte
    // ExtraAccountMeta entries (discriminator 0 = fixed address).
    const buildExtraAccountMetaList = (metas: ExtraAccountMeta[]): Buffer => {
      const headerSize = 16;
      const data = Buffer.alloc(headerSize + metas.length * 35);
      data.writeUInt32LE(4 + metas.length * 35, 8); // length
      data.writeUInt32LE(metas.length, 12); // count
      let offset = headerSize;
      for (const meta of metas) {
        data.writeUInt8(0, offset); // discriminator: fixed address
        new PublicKey(meta.pubkey).toBuffer().copy(data, offset + 1);
        data.writeUInt8(meta.isSigner ? 1 : 0, offset + 33);
        data.writeUInt8(meta.isWritable ? 1 : 0, offset + 34);
        offset += 35;
      }
      return data;
    };

    const accountInfoResponse = (data: Buffer | null, owner: string) => ({
      status: 200,
      body: {
        result: {
          value:
            data === null
              ? null
              : {
                  data: [data.toString('base64'), 'base64'],
                  executable: false,
                  owner,
                  lamports: 1,
                  rentEpoch: 0,
                },
        },
      },
    });

    const stubNode = (accounts: Record<string, { data: Buffer | null; owner: string }>): void => {
      const callBack = sandBox.stub(Sol.prototype, 'getDataFromNode' as keyof Sol);
      callBack.callsFake(async (...args: unknown[]) => {
        const params = args[0] as { payload?: { params?: unknown[] } };
        const requestedPubkey = params.payload?.params?.[0] as string;
        const account = accounts[requestedPubkey];
        if (!account) {
          return accountInfoResponse(null, TOKEN_2022_PROGRAM_ID.toBase58());
        }
        return accountInfoResponse(account.data, account.owner);
      });
    };

    afterEach(() => {
      sandBox.restore();
    });

    it('resolves the thaw params for a Token ACL mint with permissionless thaw enabled', async function () {
      stubNode({
        [mintConfigPda.toBase58()]: {
          data: buildMintConfig(true, gatingProgram),
          owner: TOKEN_ACL_PROGRAM_ID,
        },
        [thawExtraMetasPda.toBase58()]: {
          data: buildExtraAccountMetaList(extraMetas),
          owner: gatingProgram.toBase58(),
        },
      });

      const result = await basecoin.resolvePermissionlessThaw(mintAddress, tokenAccount, tokenAccountOwner, authority);

      result.applicable.should.be.true();
      result.gatingProgram!.should.equal(gatingProgram.toBase58());
      result.flagAccount!.should.equal(flagAccountPda.toBase58());
      result.mintConfig!.should.equal(mintConfigPda.toBase58());
      result.tokenProgram!.should.equal(TOKEN_2022_PROGRAM_ID.toBase58());
      result.systemProgram!.should.equal(SystemProgram.programId.toBase58());
      // extra accounts = [thawExtraMetas, ...resolved fixed-address extras]
      result.extraAccounts!.should.deepEqual([
        { pubkey: thawExtraMetasPda.toBase58(), isSigner: false, isWritable: false },
        ...extraMetas,
      ]);
    });

    it('returns applicable:false for a mint with no Token ACL MintConfig', async function () {
      stubNode({});

      const result = await basecoin.resolvePermissionlessThaw(mintAddress, tokenAccount, tokenAccountOwner, authority);
      result.should.deepEqual({ applicable: false });
    });

    it('returns applicable:false when permissionless thaw is disabled', async function () {
      stubNode({
        [mintConfigPda.toBase58()]: {
          data: buildMintConfig(false, gatingProgram),
          owner: TOKEN_ACL_PROGRAM_ID,
        },
      });

      const result = await basecoin.resolvePermissionlessThaw(mintAddress, tokenAccount, tokenAccountOwner, authority);
      result.should.deepEqual({ applicable: false });
    });
  });
});
