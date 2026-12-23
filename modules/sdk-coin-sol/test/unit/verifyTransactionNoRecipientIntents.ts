import 'should';
import { coins } from '@bitgo/statics';
import {
  BitGoBase,
  InvalidTransactionError,
  IWallet,
  resolveEffectiveTxParams,
  TransactionParams,
  TxRequest,
} from '@bitgo/sdk-core';
import {
  PublicKey,
  StakeAuthorizationLayout,
  StakeProgram,
  SystemProgram,
  SYSVAR_CLOCK_PUBKEY,
  Transaction as SolTransaction,
  TransactionInstruction,
} from '@solana/web3.js';

import { KeyPair, Sol } from '../../src';
import { decodeRawAuthorizeType } from '../../src/lib/instructionParamsFactory';
import * as testData from '../resources/sol';
import { getBuilderFactory } from './getBuilderFactory';

/**
 * Three-fixture contract & adversarial tests for SOL no-recipient intent validation
 * (`authorize`, `delegate`, `deactivate`) via `Sol.getNoRecipientIntentValidators()`.
 */
describe('SOL verifyTransaction: no-recipient staking intent validation (authorize / delegate / deactivate)', function () {
  const tsol = new Sol({ url: () => '' } as unknown as BitGoBase, coins.get('tsol'));
  const sol = new Sol({ url: () => '' } as unknown as BitGoBase, coins.get('sol'));
  const factory = getBuilderFactory('tsol');

  const wallet = new KeyPair(testData.authAccount).getKeys();
  const stakeAccount = new KeyPair(testData.stakeAccount).getKeys();
  const splitStakeAccount = new KeyPair(testData.splitStakeAccount).getKeys();
  const newWithdrawKey = new KeyPair(testData.authAccount2).getKeys();
  const attackerKey = new KeyPair(testData.nonceAccount).getKeys();
  const validator = new KeyPair(testData.validator).getKeys();
  const blockHash = testData.blockHashes.validBlockHashes[0];

  const walletOf = (rootAddress: string): IWallet =>
    ({
      coinSpecific: () => ({ rootAddress }),
      toJSON: () => ({}),
    } as unknown as IWallet);

  const signingTxParams = (intent: Record<string, unknown>, chain = 'tsol'): TransactionParams =>
    resolveEffectiveTxParams({ intent } as unknown as TxRequest, undefined, chain);

  const buildTransferTxBase64 = async (toAddress: string): Promise<string> => {
    const tx = await factory
      .getTransferBuilder()
      .sender(wallet.pub)
      .nonce(blockHash)
      .send({ address: toAddress, amount: '100000' })
      .build();
    return tx.toBroadcastFormat();
  };

  const buildAuthorizeTxBase64 = async (
    newAuthorizedAddress: string,
    opts?: { stakeAddr?: string; oldAuth?: string; feePayer?: string }
  ): Promise<string> => {
    const builder = factory
      .getStakingAuthorizeBuilder()
      .stakingAddress(opts?.stakeAddr ?? stakeAccount.pub)
      .sender(opts?.oldAuth ?? wallet.pub)
      .nonce(blockHash)
      .newAuthorizedAddress(newAuthorizedAddress)
      .oldAuthorizedAddress(opts?.oldAuth ?? wallet.pub)
      .fee({ amount: 5000 });
    if (opts?.feePayer) {
      builder.feePayer(opts.feePayer);
    }
    return (await builder.build()).toBroadcastFormat();
  };

  const buildDelegateTxBase64 = async (opts?: {
    stakingAddresses?: string[];
    validatorAddr?: string;
    senderAddr?: string;
  }): Promise<string> => {
    const builder = factory
      .getStakingDelegateBuilder()
      .sender(opts?.senderAddr ?? wallet.pub)
      .validator(opts?.validatorAddr ?? validator.pub)
      .nonce(blockHash);
    if (opts?.stakingAddresses && opts.stakingAddresses.length > 1) {
      builder.stakingAddresses(opts.stakingAddresses);
    } else {
      builder.stakingAddress(opts?.stakingAddresses?.[0] ?? stakeAccount.pub);
    }
    return (await builder.build()).toBroadcastFormat();
  };

  const buildDeactivateTxBase64 = async (opts?: {
    stakingAddresses?: string[];
    senderAddr?: string;
  }): Promise<string> => {
    const builder = factory
      .getStakingDeactivateBuilder()
      .sender(opts?.senderAddr ?? wallet.pub)
      .nonce(blockHash);
    if (opts?.stakingAddresses && opts.stakingAddresses.length > 1) {
      builder.stakingAddresses(opts.stakingAddresses);
    } else {
      builder.stakingAddress(opts?.stakingAddresses?.[0] ?? stakeAccount.pub);
    }
    return (await builder.build()).toBroadcastFormat();
  };

  // Appends a stake instruction to an otherwise valid tx. Transaction type detection only inspects the leading
  // instruction, so the tx keeps its staking type. The appended instructions below produce no outputs, so the
  // recipient/output checks cannot catch them; only the parser rejecting unexpected instructions does.
  const appendStakeInstructionTxBase64 = (txBase64: string, appended: SolTransaction): string => {
    const tx = SolTransaction.from(Buffer.from(txBase64, 'base64'));
    const { keys, programId, data } = appended.instructions[0];
    tx.instructions.push(new TransactionInstruction({ keys, programId, data }));
    return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
  };

  const withdrawerToAttacker = (): SolTransaction =>
    StakeProgram.authorize({
      stakePubkey: new PublicKey(stakeAccount.pub),
      authorizedPubkey: new PublicKey(wallet.pub),
      newAuthorizedPubkey: new PublicKey(attackerKey.pub),
      stakeAuthorizationType: StakeAuthorizationLayout.Withdrawer,
    });

  const delegateToAttackerValidator = (): SolTransaction =>
    StakeProgram.delegate({
      stakePubkey: new PublicKey(stakeAccount.pub),
      authorizedPubkey: new PublicKey(wallet.pub),
      votePubkey: new PublicKey(attackerKey.pub),
    });

  // Raw AuthorizeChecked (opcode 10) as produced by `solana stake-authorize-check`: web3.js cannot build it, so the
  // instruction data is the u32 opcode followed by the u32 StakeAuthorize discriminant (0 = Staker, 1 = Withdrawer).
  const rawAuthorizeChecked = (newAuthority: string, authorizeType: 0 | 1): TransactionInstruction => {
    const data = Buffer.alloc(8);
    data.writeUInt32LE(10, 0);
    data.writeUInt32LE(authorizeType, 4);
    return new TransactionInstruction({
      programId: StakeProgram.programId,
      keys: [
        { pubkey: new PublicKey(stakeAccount.pub), isSigner: false, isWritable: true },
        { pubkey: SYSVAR_CLOCK_PUBKEY, isSigner: false, isWritable: false },
        { pubkey: new PublicKey(wallet.pub), isSigner: true, isWritable: false },
        { pubkey: new PublicKey(newAuthority), isSigner: true, isWritable: false },
      ],
      data,
    });
  };

  const buildRawAuthorizeTxBase64 = (authorizeInstructions: TransactionInstruction[]): string => {
    const tx = new SolTransaction({ feePayer: new PublicKey(wallet.pub), recentBlockhash: blockHash });
    tx.add(
      SystemProgram.nonceAdvance({
        noncePubkey: new PublicKey(attackerKey.pub),
        authorizedPubkey: new PublicKey(wallet.pub),
      }),
      ...authorizeInstructions
    );
    return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString('base64');
  };

  describe('authorize', function () {
    const validAuthorizeIntent = {
      intentType: 'authorize',
      stakeAccount: stakeAccount.pub,
      newWithdrawPublicKey: newWithdrawKey.pub,
      recipients: [],
    };

    it('fixture 1: passes for valid authorize txHex with matching intent', async function () {
      const txBase64 = await buildAuthorizeTxBase64(newWithdrawKey.pub);
      const result = await tsol.verifyTransaction({
        txPrebuild: { txBase64 },
        txParams: signingTxParams(validAuthorizeIntent),
        wallet: walletOf(wallet.pub),
      } as never);
      result.should.equal(true);
    });

    it('fixture 2: rejects valid authorize txHex with mismatched declared intentType', async function () {
      const txBase64 = await buildAuthorizeTxBase64(newWithdrawKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'delegate',
            stakingAddress: stakeAccount.pub,
            validatorAddress: validator.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(InvalidTransactionError);
    });

    it('fixture 3: rejects arbitrary transfer txHex labeled as authorize', async function () {
      const txBase64 = await buildTransferTxBase64(attackerKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(InvalidTransactionError);
    });

    it('fails closed when newWithdrawPublicKey is missing from intent', async function () {
      const txBase64 = await buildAuthorizeTxBase64(newWithdrawKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({ intentType: 'authorize', stakeAccount: stakeAccount.pub, recipients: [] }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingAuthorize intent is missing newWithdrawPublicKey/);
    });

    it('fails closed when stakeAccount is missing from intent', async function () {
      const txBase64 = await buildAuthorizeTxBase64(newWithdrawKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'authorize',
            newWithdrawPublicKey: newWithdrawKey.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingAuthorize intent is missing stakeAccount/);
    });

    it('rejects swapped newWithdrawPublicKey, wrong stakeAccount, and wrong oldAuthorizeAddress', async function () {
      const swappedTx = await buildAuthorizeTxBase64(attackerKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64: swappedTx },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingAuthorize newAuthorizeAddress does not match intended newWithdrawPublicKey/);

      const wrongStakeTx = await buildAuthorizeTxBase64(newWithdrawKey.pub, { stakeAddr: splitStakeAccount.pub });
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64: wrongStakeTx },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingAuthorize stakingAddress does not match intended stakeAccount/);

      const wrongOldAuthTx = await buildAuthorizeTxBase64(newWithdrawKey.pub, { oldAuth: newWithdrawKey.pub });
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64: wrongOldAuthTx },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingAuthorize oldAuthorizeAddress does not match wallet root address/);
    });

    it('rejects decoy Staker instruction hiding Withdrawer change, staker-only tx, and smuggled second stake account on both sol and tsol', async function () {
      const makeRawTxBase64 = (instructions: Parameters<SolTransaction['add']>) => {
        const tx = new SolTransaction();
        tx.recentBlockhash = blockHash;
        tx.feePayer = new PublicKey(wallet.pub);
        tx.add(...instructions);
        return tx.serialize({ verifySignatures: false, requireAllSignatures: false }).toString('base64');
      };

      const decoyStakerTx = makeRawTxBase64([
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(attackerKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Withdrawer,
          custodianPubkey: new PublicKey(attackerKey.pub),
        }),
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(newWithdrawKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Staker,
          custodianPubkey: new PublicKey(newWithdrawKey.pub),
        }),
      ]);

      const stakerOnlyTx = makeRawTxBase64([
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(newWithdrawKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Staker,
          custodianPubkey: new PublicKey(newWithdrawKey.pub),
        }),
      ]);

      const smuggledStakeAccountTx = makeRawTxBase64([
        StakeProgram.authorize({
          stakePubkey: new PublicKey(splitStakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(attackerKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Withdrawer,
          custodianPubkey: new PublicKey(attackerKey.pub),
        }),
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(newWithdrawKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Withdrawer,
          custodianPubkey: new PublicKey(newWithdrawKey.pub),
        }),
      ]);

      for (const coin of [tsol, sol]) {
        const txParams = signingTxParams(validAuthorizeIntent, coin.getChain());
        await coin
          .verifyTransaction({
            txPrebuild: { txBase64: decoyStakerTx },
            txParams,
            wallet: walletOf(wallet.pub),
          } as never)
          .should.be.rejectedWith(/StakingAuthorize newAuthorizeAddress does not match intended newWithdrawPublicKey/);
        await coin
          .verifyTransaction({
            txPrebuild: { txBase64: stakerOnlyTx },
            txParams,
            wallet: walletOf(wallet.pub),
          } as never)
          .should.be.rejectedWith(/<no withdraw authority change>/);
        await coin
          .verifyTransaction({
            txPrebuild: { txBase64: smuggledStakeAccountTx },
            txParams,
            wallet: walletOf(wallet.pub),
          } as never)
          .should.be.rejectedWith(/StakingAuthorize stakingAddress does not match intended stakeAccount/);
      }
    });

    it('rejects an authorize tx with an appended delegate to an attacker validator', async function () {
      const txBase64 = appendStakeInstructionTxBase64(
        await buildAuthorizeTxBase64(newWithdrawKey.pub),
        delegateToAttackerValidator()
      );
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/instruction type not supported: Delegate/);
    });

    it('accepts an authorize tx that carries a compute-unit limit', async function () {
      // The base TransactionBuilder prepends SetComputeUnitLimit to any tx when a limit is set.
      const txBase64 = (
        await factory
          .getStakingAuthorizeBuilder()
          .stakingAddress(stakeAccount.pub)
          .sender(wallet.pub)
          .nonce(blockHash)
          .newAuthorizedAddress(newWithdrawKey.pub)
          .oldAuthorizedAddress(wallet.pub)
          .setComputeUnitLimit(200000)
          .build()
      ).toBroadcastFormat();
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);
    });

    it('raw authorize with two Withdrawer changes passes only when both target newWithdrawPublicKey', async function () {
      const bothToIntent = buildRawAuthorizeTxBase64([
        rawAuthorizeChecked(newWithdrawKey.pub, 1),
        rawAuthorizeChecked(newWithdrawKey.pub, 1),
      ]);
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64: bothToIntent },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);

      const secondToAttacker = buildRawAuthorizeTxBase64([
        rawAuthorizeChecked(newWithdrawKey.pub, 1),
        rawAuthorizeChecked(attackerKey.pub, 1),
      ]);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64: secondToAttacker },
          txParams: signingTxParams(validAuthorizeIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingAuthorize newAuthorizeAddress does not match intended newWithdrawPublicKey/);
    });

    it('pins the withdraw-handover rule: a Staker change to another target is rejected even beside a correct Withdrawer change', async function () {
      // `authorize` is strictly a withdraw-authority handover, so every Authorize instruction — Staker
      // included — must move authority to newWithdrawPublicKey. A future staker-rotation intent needs its
      // own validator; this test pins that a Staker change to a different target cannot ride along.
      const makeRawTxBase64 = (instructions: Parameters<SolTransaction['add']>) => {
        const tx = new SolTransaction();
        tx.recentBlockhash = blockHash;
        tx.feePayer = new PublicKey(wallet.pub);
        tx.add(...instructions);
        return tx.serialize({ verifySignatures: false, requireAllSignatures: false }).toString('base64');
      };
      const stakerToAttackerTx = makeRawTxBase64([
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(newWithdrawKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Withdrawer,
        }),
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(attackerKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Staker,
        }),
      ]);
      for (const coin of [tsol, sol]) {
        await coin
          .verifyTransaction({
            txPrebuild: { txBase64: stakerToAttackerTx },
            txParams: signingTxParams(validAuthorizeIntent, coin.getChain()),
            wallet: walletOf(wallet.pub),
          } as never)
          .should.be.rejectedWith(/StakingAuthorize newAuthorizeAddress.*\(Staker authority\)/);
      }
    });

    it('accepts a Withdrawer change that carries a lockup custodian account, which the intent does not compare', async function () {
      // The lockup custodian is a signer-only account and receives no authority, so its presence (here an
      // unrelated key) must not change the outcome: the change is validated on newAuthorizeAddress alone.
      const makeRawTxBase64 = (instructions: Parameters<SolTransaction['add']>) => {
        const tx = new SolTransaction();
        tx.recentBlockhash = blockHash;
        tx.feePayer = new PublicKey(wallet.pub);
        tx.add(...instructions);
        return tx.serialize({ verifySignatures: false, requireAllSignatures: false }).toString('base64');
      };
      const withdrawerWithCustodianTx = makeRawTxBase64([
        StakeProgram.authorize({
          stakePubkey: new PublicKey(stakeAccount.pub),
          authorizedPubkey: new PublicKey(wallet.pub),
          newAuthorizedPubkey: new PublicKey(newWithdrawKey.pub),
          stakeAuthorizationType: StakeAuthorizationLayout.Withdrawer,
          custodianPubkey: new PublicKey(attackerKey.pub),
        }),
      ]);
      for (const coin of [tsol, sol]) {
        (
          await coin.verifyTransaction({
            txPrebuild: { txBase64: withdrawerWithCustodianTx },
            txParams: signingTxParams(validAuthorizeIntent, coin.getChain()),
            wallet: walletOf(wallet.pub),
          } as never)
        ).should.equal(true);
      }
    });

    it('decodeRawAuthorizeType rejects anything but an 8-byte AuthorizeChecked', function () {
      const withData = (data: Buffer) =>
        new TransactionInstruction({ programId: StakeProgram.programId, keys: [], data });
      const checked = Buffer.from('0a00000001000000', 'hex');
      decodeRawAuthorizeType(withData(checked)).should.equal('Withdrawer');
      (() => decodeRawAuthorizeType(withData(Buffer.from('0b00000001000000', 'hex')))).should.throw(
        /expected AuthorizeChecked/
      );
      (() => decodeRawAuthorizeType(withData(Buffer.concat([checked, Buffer.from([0])])))).should.throw(
        /Invalid authorize instruction data/
      );
    });
  });

  describe('delegate', function () {
    const validDelegateIntent = {
      intentType: 'delegate',
      stakingAddress: stakeAccount.pub,
      validatorAddress: validator.pub,
      recipients: [],
    };

    it('fixture 1: passes for valid single and multi-stake delegate txHex with matching intent', async function () {
      const singleTx = await buildDelegateTxBase64();
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64: singleTx },
          txParams: signingTxParams(validDelegateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);

      const multiTx = await buildDelegateTxBase64({ stakingAddresses: [stakeAccount.pub, splitStakeAccount.pub] });
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64: multiTx },
          txParams: signingTxParams({
            intentType: 'delegate',
            stakingAddresses: [stakeAccount.pub, splitStakeAccount.pub],
            validatorAddress: validator.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);
    });

    it('fixture 2: rejects valid delegate txHex with mismatched declared intentType', async function () {
      const txBase64 = await buildDelegateTxBase64();
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'deactivate',
            stakingAddress: stakeAccount.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(InvalidTransactionError);
    });

    it('fixture 3: rejects arbitrary transfer txHex labeled as delegate', async function () {
      const txBase64 = await buildTransferTxBase64(attackerKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validDelegateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(InvalidTransactionError);
    });

    it('fails closed on missing intent fields or mismatched validator / stake account', async function () {
      const txBase64 = await buildDelegateTxBase64();
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({ intentType: 'delegate', stakingAddress: stakeAccount.pub, recipients: [] }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingDelegate intent is missing validatorAddress/);

      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({ intentType: 'delegate', validatorAddress: validator.pub, recipients: [] }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingDelegate intent is missing stakingAddress or stakingAddresses/);

      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'delegate',
            stakingAddress: stakeAccount.pub,
            validatorAddress: attackerKey.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingDelegate validator does not match intended validatorAddress/);

      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'delegate',
            stakingAddress: splitStakeAccount.pub,
            validatorAddress: validator.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/is not in intended stake accounts/);
    });

    it('rejects a delegate tx with an appended withdraw-authority change to an attacker', async function () {
      const txBase64 = appendStakeInstructionTxBase64(await buildDelegateTxBase64(), withdrawerToAttacker());
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validDelegateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/instruction type not supported: Authorize/);
    });

    it('still accepts a delegate tx that carries a memo', async function () {
      const txBase64 = (
        await factory
          .getStakingDelegateBuilder()
          .sender(wallet.pub)
          .validator(validator.pub)
          .stakingAddress(stakeAccount.pub)
          .nonce(blockHash)
          .memo('delegate memo')
          .build()
      ).toBroadcastFormat();
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validDelegateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);
    });
  });

  describe('deactivate', function () {
    const validDeactivateIntent = {
      intentType: 'deactivate',
      stakingAddress: stakeAccount.pub,
      recipients: [],
    };

    it('fixture 1: passes for valid single and multi-stake deactivate txHex with matching intent', async function () {
      const singleTx = await buildDeactivateTxBase64();
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64: singleTx },
          txParams: signingTxParams(validDeactivateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);

      const multiTx = await buildDeactivateTxBase64({ stakingAddresses: [stakeAccount.pub, splitStakeAccount.pub] });
      (
        await tsol.verifyTransaction({
          txPrebuild: { txBase64: multiTx },
          txParams: signingTxParams({
            intentType: 'deactivate',
            stakingAddresses: [stakeAccount.pub, splitStakeAccount.pub],
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
      ).should.equal(true);
    });

    it('fixture 2: rejects valid deactivate txHex with mismatched declared intentType', async function () {
      const txBase64 = await buildDeactivateTxBase64();
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'delegate',
            stakingAddress: stakeAccount.pub,
            validatorAddress: validator.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(InvalidTransactionError);
    });

    it('fixture 3: rejects arbitrary transfer txHex labeled as deactivate', async function () {
      const txBase64 = await buildTransferTxBase64(attackerKey.pub);
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams(validDeactivateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(InvalidTransactionError);
    });

    it('fails closed on missing stake account, wrong stake account, or appended transfer', async function () {
      const txBase64 = await buildDeactivateTxBase64();
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({ intentType: 'deactivate', recipients: [] }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/StakingDeactivate intent is missing stakingAddress or stakingAddresses/);

      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64 },
          txParams: signingTxParams({
            intentType: 'deactivate',
            stakingAddress: splitStakeAccount.pub,
            recipients: [],
          }),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejectedWith(/is not in intended stake accounts/);

      const txWithTransfer = SolTransaction.from(Buffer.from(txBase64, 'base64'));
      txWithTransfer.add(
        SystemProgram.transfer({
          fromPubkey: new PublicKey(wallet.pub),
          toPubkey: new PublicKey(attackerKey.pub),
          lamports: 1_000_000_000,
        })
      );
      const tamperedBase64 = txWithTransfer
        .serialize({ requireAllSignatures: false, verifySignatures: false })
        .toString('base64');
      await tsol
        .verifyTransaction({
          txPrebuild: { txBase64: tamperedBase64 },
          txParams: signingTxParams(validDeactivateIntent),
          wallet: walletOf(wallet.pub),
        } as never)
        .should.be.rejected();
    });
  });
});
