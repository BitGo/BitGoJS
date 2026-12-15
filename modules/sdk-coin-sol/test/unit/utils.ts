import should from 'should';
import { Utils } from '../../src/lib';
import * as testData from '../resources/sol';
import {
  ComputeBudgetProgram,
  Lockup,
  PublicKey,
  StakeProgram,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  MEMO_PROGRAM_PK,
  stakingActivateInstructionsIndexes,
  stakingDeactivateInstructionsIndexes,
  stakingWithdrawInstructionsIndexes,
  ZK_ELGAMAL_PROOF_PROGRAM_ID,
  CT_EXT_DISCRIMINATOR,
} from '../../src/lib/constants';
import { isConfidentialTransferSpendInstructionSet, matchConfidentialTransferInstructions } from '../../src/lib/utils';
import BigNumber from 'bignumber.js';
import {
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createApproveInstruction,
  createTransferCheckedWithFeeInstruction,
} from '@solana/spl-token';
import { StakePoolInstruction } from '@solana/spl-stake-pool';
import { TransactionType } from '@bitgo/sdk-core';

describe('SOL util library', function () {
  describe('isValidAddress', function () {
    it('should fail to validate invalid addresses', function () {
      for (const address of testData.addresses.invalidAddresses) {
        should.doesNotThrow(() => Utils.isValidAddress(address));
        should.equal(Utils.isValidAddress(address), false);
      }
      // @ts-expect-error Testing for missing param, should not throw an error
      should.doesNotThrow(() => Utils.isValidAddress(undefined));
      // @ts-expect-error Testing for missing param, should return false
      should.equal(Utils.isValidAddress(undefined), false);
    });

    it('should succeed to validate valid addresses', function () {
      for (const address of testData.addresses.validAddresses) {
        should.equal(Utils.isValidAddress(address), true);
      }
    });
  });

  describe('isValidBlockId', function () {
    it('should fail to validate invalid Block hashes', function () {
      for (const blockHash of testData.blockHashes.invalidBlockHashes) {
        should.doesNotThrow(() => Utils.isValidBlockId(blockHash));
        should.equal(Utils.isValidBlockId(blockHash), false);
      }
    });

    it('should succeed to validate valid Block hashes', function () {
      for (const blockHash of testData.blockHashes.validBlockHashes) {
        should.equal(Utils.isValidBlockId(blockHash), true);
      }
    });
  });

  describe('isValidPublicKey', function () {
    it('should fail to validate invalid public keys', function () {
      for (const pubKey of testData.pubKeys.invalidPubKeys) {
        should.doesNotThrow(() => Utils.isValidPublicKey(pubKey));
        should.equal(Utils.isValidPublicKey(pubKey), false);
      }
      // @ts-expect-error Testing for missing param, should not throw an error
      should.doesNotThrow(() => Utils.isValidPublicKey(undefined));
      // @ts-expect-error Testing for missing param, should return false
      should.equal(Utils.isValidPublicKey(undefined), false);
    });

    it('should succeed to validate public keys', function () {
      for (const pubKey of testData.pubKeys.validPubKeys) {
        should.equal(Utils.isValidPublicKey(pubKey), true);
      }
    });
  });

  describe('isValidPrivateKey', function () {
    it('should fail to validate invalid private keys', function () {
      for (const prvKey of testData.prvKeys.invalidPrvKeys) {
        should.doesNotThrow(() => Utils.isValidPrivateKey(prvKey));
        should.equal(Utils.isValidPrivateKey(prvKey), false);
      }
    });

    it('should succeed to validate private keys', function () {
      const validPrvKey = [testData.prvKeys.prvKey1.base58, testData.prvKeys.prvKey1.uint8Array];
      for (const prvKey of validPrvKey) {
        should.equal(Utils.isValidPrivateKey(prvKey), true);
      }
    });
  });

  describe('isValidRawTransaction', function () {
    it('should fail to validate an invalid raw transaction', function () {
      should.doesNotThrow(() => Utils.isValidRawTransaction(testData.INVALID_RAW_TX));
      should.equal(Utils.isValidRawTransaction(testData.INVALID_RAW_TX), false);
    });

    it('should succeed to validate a valid raw transaction', function () {
      const validRawTxs = [testData.RAW_TX_UNSIGNED, testData.RAW_TX_SIGNED];
      for (const rawTx of validRawTxs) {
        should.equal(Utils.isValidRawTransaction(rawTx), true);
      }
    });
  });

  describe('isValidSignature and isValidTransactionId', function () {
    it('should fail to validate invalid signatures', function () {
      for (const signature of testData.signatures.invalidSignatures) {
        should.doesNotThrow(() => Utils.isValidSignature(signature));
        should.equal(Utils.isValidSignature(signature), false);
        should.doesNotThrow(() => Utils.isValidTransactionId(signature));
        should.equal(Utils.isValidTransactionId(signature), false);
      }
    });

    it('should succeed to validate valid signatures', function () {
      for (const signature of testData.signatures.validSignatures) {
        should.equal(Utils.isValidSignature(signature), true);
        should.equal(Utils.isValidTransactionId(signature), true);
      }
    });
  });

  describe('base58 and Uint8Array encoding', function () {
    it('should succeed to base58ToUint8Array', function () {
      should.deepEqual(Utils.base58ToUint8Array(testData.prvKeys.prvKey1.base58), testData.prvKeys.prvKey1.uint8Array);
    });

    it('should succeed to Uint8ArrayTobase58', function () {
      should.deepEqual(Utils.Uint8ArrayTobase58(testData.prvKeys.prvKey1.uint8Array), testData.prvKeys.prvKey1.base58);
    });
  });

  describe('isValidAmount', function () {
    it('should succeed for valid amounts', function () {
      const validAmounts = ['0', '12312312'];
      for (const amount of validAmounts) {
        should.equal(Utils.isValidAmount(amount), true);
      }
    });

    it('should fail for invalid amounts', function () {
      const invalidAmounts = ['-1', 'randomstring', '33.04235'];
      for (const amount of invalidAmounts) {
        should.equal(Utils.isValidAmount(amount), false);
      }
    });
  });

  describe('verifySignature', function () {
    it('should succeed for valid signature in a unsigned tx', function () {
      const signature = '335sxAuVj5ucXqVWW82QwpFLArPbdD3gXfXr4KrxkLkUpmLB3Nwz2G82z2TqiDD7mNAAbHkcAqD5ycDZp1vVKtjf';
      Utils.verifySignature(
        testData.TOKEN_TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE_OLD,
        signature,
        testData.associatedTokenAccounts.accounts[0].pub
      ).should.equal(true);
    });

    it('should succeed for valid signature in a signed tx', function () {
      const signature = '335sxAuVj5ucXqVWW82QwpFLArPbdD3gXfXr4KrxkLkUpmLB3Nwz2G82z2TqiDD7mNAAbHkcAqD5ycDZp1vVKtjf';
      Utils.verifySignature(
        testData.TOKEN_TRANSFER_SIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE_OLD,
        signature,
        testData.associatedTokenAccounts.accounts[0].pub
      ).should.equal(true);
    });

    it('should fail for invalid signature', function () {
      const signature = '2QdKALq4adaTahJH13AGzM5bAFuNshw43iQBdVS9D2Loq736zUgPXfHj32cNJKX6FyjUzYJhGfEyAAB5FgYUW6zR';
      Utils.verifySignature(
        testData.TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE,
        signature,
        testData.authAccount.pub
      ).should.equal(false);
    });

    it('should fail for invalid pub key', function () {
      const signature = '3pD6ayWtvFkn8Fe5efYbSaCYMpnDwzDTmmeoMhcSMAcMrGvmwPFhLxok5vxhHnooA3YSXfnyZgi4e3K3sCHmgU3k';
      Utils.verifySignature(
        testData.TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE,
        signature,
        testData.nonceAccount.pub
      ).should.equal(false);
    });

    it('should throw for invalid tx', function () {
      const signature = '3pD6ayWtvFkn8Fe5efYbSaCYMpnDwzDTmmeoMhcSMAcMrGvmwPFhLxok5vxhHnooA3YSXfnyZgi4e3K3sCHmgU3k';
      should(() => Utils.verifySignature(testData.INVALID_RAW_TX, signature, testData.nonceAccount.pub)).throwError(
        'Invalid serializedTx'
      );
    });
    it('should throw for invalid pubkey', function () {
      const signature = '3pD6ayWtvFkn8Fe5efYbSaCYMpnDwzDTmmeoMhcSMAcMrGvmwPFhLxok5vxhHnooA3YSXfnyZgi4e3K3sCHmgU3k';
      should(() =>
        Utils.verifySignature(
          testData.TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE,
          signature,
          testData.pubKeys.invalidPubKeys[0]
        )
      ).throwError('Invalid publicKey');
    });
    it('should throw for invalid signature', function () {
      const signature = 'randomstring';
      should(() =>
        Utils.verifySignature(
          testData.TRANSFER_UNSIGNED_TX_WITH_MEMO_AND_DURABLE_NONCE,
          signature,
          testData.nonceAccount.pub
        )
      ).throwError('Invalid signature');
    });
  });

  describe('isValidMemo', function () {
    it('should return true for valid memo', function () {
      Utils.isValidMemo('testmemo').should.equal(true);
    });
    it('should return false for a long memo', function () {
      Utils.isValidMemo(
        '3pD6ayWtvFkn8Fe5efYbSaCYMpnDwzDTmmeoMhcSMAcMrGvmwPFhLxok5vxhHnooA3YSXfnyZgi4e3K3sCHmgU3kPFhLxok5vxhHnooA3YSXfnyZgi4e3K3sCHmgU3k'
      ).should.equal(true);
    });
  });

  describe('getInstructionType', function () {
    it('should succeed for memo program', function () {
      const memoInstruction = new TransactionInstruction({
        keys: [],
        programId: new PublicKey(MEMO_PROGRAM_PK),
        data: Buffer.from('random memo'),
      });
      Utils.getInstructionType(memoInstruction).should.equal('Memo');
    });
    it('should succeed for system program', function () {
      const fromAddress = testData.authAccount.pub;
      const toAddress = testData.nonceAccount.pub;
      const amount = '100000';
      const transferInstruction = SystemProgram.transfer({
        fromPubkey: new PublicKey(fromAddress),
        toPubkey: new PublicKey(toAddress),
        lamports: new BigNumber(amount).toNumber(),
      });
      Utils.getInstructionType(transferInstruction).should.equal('Transfer');
    });
    it('should fallback to customInstruction for unsupported instructionType', function () {
      const voteAddress = 'Vote111111111111111111111111111111111111111';
      const invalidInstruction = new TransactionInstruction({
        keys: [],
        programId: new PublicKey(voteAddress),
        data: Buffer.from('random memo'),
      });
      Utils.getInstructionType(invalidInstruction).should.equal('CustomInstruction');
    });
    it('should fallback to customInstruction for token instructions that cannot be decoded', function () {
      // decodeInstruction only covers the base token instruction set;
      // extension-family instructions (e.g. PermissionedBurnExtension = 46,
      // PausableExtension = 44) throw TokenInvalidInstructionTypeError at
      // every @solana/spl-token version. They must classify as
      // CustomInstruction instead of crashing customTx validation.
      const permissionedBurnChecked = new TransactionInstruction({
        keys: [
          { pubkey: new PublicKey(testData.authAccount.pub), isSigner: false, isWritable: true },
          { pubkey: new PublicKey(testData.nonceAccount.pub), isSigner: false, isWritable: true },
          { pubkey: new PublicKey(testData.authAccount.pub), isSigner: true, isWritable: false },
          { pubkey: new PublicKey(testData.authAccount.pub), isSigner: true, isWritable: false },
        ],
        programId: TOKEN_2022_PROGRAM_ID,
        // [46 = PermissionedBurnExtension, 2 = BurnChecked, u64 amount, u8 decimals]
        data: Buffer.from([46, 2, 0, 202, 154, 59, 0, 0, 0, 0, 9]),
      });
      Utils.getInstructionType(permissionedBurnChecked).should.equal('CustomInstruction');
    });
    it('should succeed for ComputeBudget SetComputeUnitLimit instruction', function () {
      const setComputeUnitLimitInstruction = ComputeBudgetProgram.setComputeUnitLimit({
        units: 300000,
      });
      Utils.getInstructionType(setComputeUnitLimitInstruction).should.equal('SetComputeUnitLimit');
    });
    it('should succeed for ComputeBudget SetComputeUnitPrice instruction', function () {
      const setComputeUnitPriceInstruction = ComputeBudgetProgram.setComputeUnitPrice({
        microLamports: 100000,
      });
      Utils.getInstructionType(setComputeUnitPriceInstruction).should.equal('SetPriorityFee');
    });
    it('should succeed for stake pool program WithdrawSol instruction', function () {
      // JPool unstake (DEFI-887): SPL Stake Pool program, discriminator 16 = WithdrawSol
      const withdrawSolInstruction = StakePoolInstruction.withdrawSol({
        stakePool: new PublicKey(testData.nonceAccount.pub),
        sourcePoolAccount: new PublicKey(testData.nonceAccount.pub),
        withdrawAuthority: new PublicKey(testData.nonceAccount.pub),
        reserveStake: new PublicKey(testData.nonceAccount.pub),
        destinationSystemAccount: new PublicKey(testData.authAccount.pub),
        sourceTransferAuthority: new PublicKey(testData.authAccount.pub),
        managerFeeAccount: new PublicKey(testData.nonceAccount.pub),
        poolMint: new PublicKey(testData.nonceAccount.pub),
        poolTokens: 1000000,
      });
      Utils.getInstructionType(withdrawSolInstruction).should.equal('WithdrawSol');
    });
  });

  describe('validateIntructionTypes', function () {
    it('should succeed for valid instruction type', function () {
      const fromAddress = testData.authAccount.pub;
      const toAddress = testData.nonceAccount.pub;
      const amount = '100000';
      const transferInstruction = SystemProgram.transfer({
        fromPubkey: new PublicKey(fromAddress),
        toPubkey: new PublicKey(toAddress),
        lamports: new BigNumber(amount).toNumber(),
      });
      should.doesNotThrow(() => Utils.validateIntructionTypes([transferInstruction]));
    });
    it('should fail for invalid instruction type', function () {
      const accountPubkey = testData.authAccount.pub;

      const assignInstruction = SystemProgram.nonceWithdraw({
        noncePubkey: new PublicKey(accountPubkey),
        authorizedPubkey: new PublicKey(accountPubkey),
        toPubkey: new PublicKey(accountPubkey),
        lamports: 200,
      });
      should(() => Utils.validateIntructionTypes([assignInstruction])).throwError(
        'Invalid transaction, instruction type not supported: ' + Utils.getInstructionType(assignInstruction)
      );
    });
    it('should succeed for JPool unstake instruction set including WithdrawSol (DEFI-887)', function () {
      const ownerPubkey = new PublicKey(testData.authAccount.pub);
      const poolTokenAccount = new PublicKey(testData.nonceAccount.pub);
      const withdrawAuthority = new PublicKey(testData.nonceAccount.pub);
      const withdrawSolInstruction = StakePoolInstruction.withdrawSol({
        stakePool: new PublicKey(testData.nonceAccount.pub),
        sourcePoolAccount: poolTokenAccount,
        withdrawAuthority,
        reserveStake: new PublicKey(testData.nonceAccount.pub),
        destinationSystemAccount: ownerPubkey,
        sourceTransferAuthority: ownerPubkey,
        managerFeeAccount: new PublicKey(testData.nonceAccount.pub),
        poolMint: new PublicKey(testData.nonceAccount.pub),
        poolTokens: 1000000,
      });
      const jPoolUnstakeInstructions = [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 300000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 100000 }),
        createApproveInstruction(poolTokenAccount, withdrawAuthority, ownerPubkey, 1000000),
        withdrawSolInstruction,
        new TransactionInstruction({
          keys: [],
          programId: new PublicKey(MEMO_PROGRAM_PK),
          data: Buffer.from('WalletConnectDefiCustomTx'),
        }),
      ];
      // Previously threw: NotSupported: Invalid transaction, instruction type not supported: WithdrawSol
      should.doesNotThrow(() => Utils.validateIntructionTypes(jPoolUnstakeInstructions));
    });
  });

  describe('getTransactionType', function () {
    it('should classify JPool unstake (WithdrawSol + WalletConnectDefiCustomTx memo) as CustomTx', function () {
      const ownerPubkey = new PublicKey(testData.authAccount.pub);
      const poolTokenAccount = new PublicKey(testData.nonceAccount.pub);
      const withdrawAuthority = new PublicKey(testData.nonceAccount.pub);
      const withdrawSolInstruction = StakePoolInstruction.withdrawSol({
        stakePool: new PublicKey(testData.nonceAccount.pub),
        sourcePoolAccount: poolTokenAccount,
        withdrawAuthority,
        reserveStake: new PublicKey(testData.nonceAccount.pub),
        destinationSystemAccount: ownerPubkey,
        sourceTransferAuthority: ownerPubkey,
        managerFeeAccount: new PublicKey(testData.nonceAccount.pub),
        poolMint: new PublicKey(testData.nonceAccount.pub),
        poolTokens: 1000000,
      });
      const transaction = new Transaction();
      transaction.add(
        ComputeBudgetProgram.setComputeUnitLimit({ units: 300000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 100000 }),
        createApproveInstruction(poolTokenAccount, withdrawAuthority, ownerPubkey, 1000000),
        withdrawSolInstruction,
        new TransactionInstruction({
          keys: [],
          programId: new PublicKey(MEMO_PROGRAM_PK),
          data: Buffer.from('WalletConnectDefiCustomTx'),
        })
      );
      Utils.getTransactionType(transaction).should.equal(TransactionType.CustomTx);
    });
  });

  describe('validateRawTransaction', function () {
    it('should succeed for valid raw transaction', function () {
      should.doesNotThrow(() => Utils.validateRawTransaction(testData.RAW_TX_UNSIGNED));
    });
    it('should fail for invalid raw transaction', function () {
      should(() => Utils.validateRawTransaction('AAAAAAAAAAAAAAAAA')).throwError('Invalid raw transaction');
    });
    it('should fail for missing param', function () {
      // @ts-expect-error Testing for missing param, should throw error
      should(() => Utils.validateRawTransaction()).throwError('Invalid raw transaction: Undefined');
    });
  });

  describe('getSolTokenFromTokenName', function () {
    it('should succeed for sol token', function () {
      should.notEqual(Utils.getSolTokenFromTokenName('tsol:usdc'), undefined);
    });
    it('should fail for non tokens', function () {
      should.equal(Utils.getSolTokenFromTokenName('tsol'), undefined);
    });
    it('should fail if tokenName is not in coins', function () {
      should.equal(Utils.getSolTokenFromTokenName('something random'), undefined);
    });
  });

  describe('getAssociatedTokenAccountAddress', function () {
    const usdcMintAddress = testData.tokenTransfers.mintUSDC;
    const tokenAddress = '141BFNem3pknc8CzPVLv1Ri3btgKdCsafYP5nXwmXfxU';
    it('should succeed for native address as owner address', async function () {
      const ownerAddress = testData.authAccount.pub;
      const result = await Utils.getAssociatedTokenAccountAddress(usdcMintAddress, ownerAddress);
      result.should.be.equal(tokenAddress);
    });
    it('should fail for token address as owner address', async function () {
      const invalidOwnerAddress = tokenAddress;
      await Utils.getAssociatedTokenAccountAddress(usdcMintAddress, invalidOwnerAddress).should.be.rejectedWith(
        'Invalid ownerAddress - address off ed25519 curve, got: ' + invalidOwnerAddress
      );
    });
  });

  describe('getAssociatedTokenAccountAddress for sol 2022 token', function () {
    const ai16ZMintAddress = testData.tokenTransfers.mintAI16Z;
    const tokenAddress = 'JC2HAixRNrhBgNjCsV2PBfZEdyitEnWqJPNGokFD8xSA';
    it('should succeed for native address as owner address', async function () {
      const ownerAddress = testData.sol2022AuthAccount.pub;
      const result = await Utils.getAssociatedTokenAccountAddress(
        ai16ZMintAddress,
        ownerAddress,
        false,
        TOKEN_2022_PROGRAM_ID.toString()
      );
      result.should.be.equal(tokenAddress);
    });
    it('should fail for token address as owner address', async function () {
      const invalidOwnerAddress = tokenAddress;
      await Utils.getAssociatedTokenAccountAddress(
        ai16ZMintAddress,
        invalidOwnerAddress,
        false,
        TOKEN_2022_PROGRAM_ID.toString()
      ).should.be.rejectedWith('Invalid ownerAddress - address off ed25519 curve, got: ' + invalidOwnerAddress);
    });
  });

  describe('getAssociatedTokenAccountAddress for sol 2022 token off curve address', function () {
    const mintAddress = testData.sol2022PumpTransfers.mint;
    const tokenAddress = '6fxrV8zFVo7Q7U9RzgfNiZGHFygdCzXaFZHyiFhNZjNF';
    it('should succeed for native address as owner address', async function () {
      const ownerAddress = testData.sol2022PumpTransfers.owner;
      const result = await Utils.getAssociatedTokenAccountAddress(
        mintAddress,
        ownerAddress,
        true,
        TOKEN_2022_PROGRAM_ID.toString()
      );
      result.should.be.equal(tokenAddress);
    });
  });

  describe('matchTransactionTypeByInstructionsOrder', function () {
    describe('Activate stake instructions', function () {
      it('should match staking activate instructions', function () {
        const fromAccount = new PublicKey(testData.authAccount.pub);
        const stakingAccount = new PublicKey(testData.stakeAccount.pub);
        const validator = new PublicKey(testData.validator.pub);
        const amount = '100000';

        // Instructions
        const stakingActivateInstructions = StakeProgram.createAccount({
          fromPubkey: fromAccount,
          stakePubkey: stakingAccount,
          authorized: {
            staker: fromAccount,
            withdrawer: fromAccount,
          },
          lockup: new Lockup(0, 0, fromAccount),
          lamports: new BigNumber(amount).toNumber(),
        }).instructions;

        const stakingDelegateInstructions = StakeProgram.delegate({
          authorizedPubkey: fromAccount,
          stakePubkey: stakingAccount,
          votePubkey: validator,
        }).instructions;

        const instructions = [...stakingActivateInstructions, ...stakingDelegateInstructions];
        const isAMatch = Utils.matchTransactionTypeByInstructionsOrder(
          instructions,
          stakingActivateInstructionsIndexes
        );
        isAMatch.should.be.true();
      });

      it('should match staking activate instructions with memo and durable nonce', function () {
        const fromAccount = new PublicKey(testData.authAccount.pub);
        const nonceAccount = testData.nonceAccount.pub;
        const stakingAccount = new PublicKey(testData.stakeAccount.pub);
        const validator = new PublicKey(testData.validator.pub);
        const amount = '100000';
        const memo = 'test memo';

        // Instructions
        const nonceAdvanceInstruction = SystemProgram.nonceAdvance({
          noncePubkey: new PublicKey(nonceAccount),
          authorizedPubkey: fromAccount,
        });

        const stakingActivateInstructions = StakeProgram.createAccount({
          fromPubkey: fromAccount,
          stakePubkey: stakingAccount,
          authorized: {
            staker: fromAccount,
            withdrawer: fromAccount,
          },
          lockup: new Lockup(0, 0, fromAccount),
          lamports: new BigNumber(amount).toNumber(),
        }).instructions;

        const stakingDelegateInstructions = StakeProgram.delegate({
          authorizedPubkey: fromAccount,
          stakePubkey: stakingAccount,
          votePubkey: validator,
        }).instructions;

        const memoInstruction = new TransactionInstruction({
          keys: [],
          programId: new PublicKey(MEMO_PROGRAM_PK),
          data: Buffer.from(memo),
        });

        const instructions = [
          nonceAdvanceInstruction,
          ...stakingActivateInstructions,
          ...stakingDelegateInstructions,
          memoInstruction,
        ];
        const isAMatch = Utils.matchTransactionTypeByInstructionsOrder(
          instructions,
          stakingActivateInstructionsIndexes
        );
        isAMatch.should.be.true();
      });
    });

    describe('Deactivate stake instructions', function () {
      it('should match staking deactivate instructions', function () {
        const fromAccount = new PublicKey(testData.authAccount.pub);
        const stakingAccount = new PublicKey(testData.stakeAccount.pub);

        // Instructions
        const stakingDeactivateInstructions = StakeProgram.deactivate({
          authorizedPubkey: fromAccount,
          stakePubkey: stakingAccount,
        }).instructions;

        const instructions = [...stakingDeactivateInstructions];
        const isAMatch = Utils.matchTransactionTypeByInstructionsOrder(
          instructions,
          stakingDeactivateInstructionsIndexes
        );
        isAMatch.should.be.true();
      });

      it('should match staking deactivate instructions with memo and durable nonce', function () {
        const fromAccount = new PublicKey(testData.authAccount.pub);
        const nonceAccount = testData.nonceAccount.pub;
        const stakingAccount = new PublicKey(testData.stakeAccount.pub);
        const memo = 'test memo';

        // Instructions
        const nonceAdvanceInstruction = SystemProgram.nonceAdvance({
          noncePubkey: new PublicKey(nonceAccount),
          authorizedPubkey: fromAccount,
        });

        const stakingDeactivateInstructions = StakeProgram.deactivate({
          authorizedPubkey: fromAccount,
          stakePubkey: stakingAccount,
        }).instructions;

        const memoInstruction = new TransactionInstruction({
          keys: [],
          programId: new PublicKey(MEMO_PROGRAM_PK),
          data: Buffer.from(memo),
        });

        const instructions = [nonceAdvanceInstruction, ...stakingDeactivateInstructions, memoInstruction];
        const isAMatch = Utils.matchTransactionTypeByInstructionsOrder(
          instructions,
          stakingDeactivateInstructionsIndexes
        );
        isAMatch.should.be.true();
      });
    });

    describe('Staking withdraw instructions', function () {
      it('should match staking withdraw instructions', function () {
        const fromAccount = new PublicKey(testData.authAccount.pub);
        const stakingAccount = new PublicKey(testData.stakeAccount.pub);
        const amount = '100000';

        // Instructions
        const stakingWithdrawInstructions = StakeProgram.withdraw({
          authorizedPubkey: fromAccount,
          stakePubkey: stakingAccount,
          toPubkey: fromAccount,
          lamports: new BigNumber(amount).toNumber(),
        }).instructions;

        const instructions = [...stakingWithdrawInstructions];
        const isAMatch = Utils.matchTransactionTypeByInstructionsOrder(
          instructions,
          stakingWithdrawInstructionsIndexes
        );
        isAMatch.should.be.true();
      });

      it('should match staking withdraw instructions with memo and durable nonce', function () {
        const fromAccount = new PublicKey(testData.authAccount.pub);
        const nonceAccount = testData.nonceAccount.pub;
        const stakingAccount = new PublicKey(testData.stakeAccount.pub);
        const amount = '100000';
        const memo = 'test memo';

        // Instructions
        const nonceAdvanceInstruction = SystemProgram.nonceAdvance({
          noncePubkey: new PublicKey(nonceAccount),
          authorizedPubkey: fromAccount,
        });

        // Instructions
        const stakingWithdrawInstructions = StakeProgram.withdraw({
          authorizedPubkey: fromAccount,
          stakePubkey: stakingAccount,
          toPubkey: fromAccount,
          lamports: new BigNumber(amount).toNumber(),
        }).instructions;

        const memoInstruction = new TransactionInstruction({
          keys: [],
          programId: new PublicKey(MEMO_PROGRAM_PK),
          data: Buffer.from(memo),
        });

        const instructions = [nonceAdvanceInstruction, ...stakingWithdrawInstructions, memoInstruction];
        const isAMatch = Utils.matchTransactionTypeByInstructionsOrder(
          instructions,
          stakingWithdrawInstructionsIndexes
        );
        isAMatch.should.be.true();
      });
    });
  });

  describe('isIdempotentAtaInstruction', function () {
    const mockKeys = [
      { pubkey: new PublicKey('9i8CSiz2un7rfuNvTMt1tTXbHSaMkPZyJ4MexY1yeZBD'), isSigner: true, isWritable: true },
      { pubkey: new PublicKey('3F7X7ifwMR29Z3t1YamFg6yzCcsSkjAZpZF8yU1kWURh'), isSigner: false, isWritable: true },
    ];

    it('should return true for idempotent ATA instruction with discriminator byte 1', function () {
      const instruction = new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: mockKeys,
        data: Buffer.from([1]),
      });
      Utils.isIdempotentAtaInstruction(instruction).should.equal(true);
    });

    it('should return true for idempotent ATA instruction from base64 "AQ=="', function () {
      const instruction = new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: mockKeys,
        data: Buffer.from('AQ==', 'base64'),
      });
      Utils.isIdempotentAtaInstruction(instruction).should.equal(true);
    });

    it('should return false for legacy ATA instruction with empty data', function () {
      const instruction = new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: mockKeys,
        data: Buffer.from([]),
      });
      Utils.isIdempotentAtaInstruction(instruction).should.equal(false);
    });

    it('should return false for instruction with wrong discriminator', function () {
      const instruction = new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: mockKeys,
        data: Buffer.from([2]),
      });
      Utils.isIdempotentAtaInstruction(instruction).should.equal(false);
    });

    it('should return false for instruction with multiple bytes', function () {
      const instruction = new TransactionInstruction({
        programId: ASSOCIATED_TOKEN_PROGRAM_ID,
        keys: mockKeys,
        data: Buffer.from([1, 2]),
      });
      Utils.isIdempotentAtaInstruction(instruction).should.equal(false);
    });
  });
});

describe('computeTransferFee', function () {
  it('applies basis points below the cap', function () {
    Utils.computeTransferFee('10000', 100, '1000').should.equal('100'); // 1% of 10000
  });
  it('caps at maximumFee (PRD 3.6 table)', function () {
    Utils.computeTransferFee('500000', 100, '1000').should.equal('1000'); // 1% = 5000 → capped
    Utils.computeTransferFee('1000000', 100, '1000').should.equal('1000'); // 1% = 10000 → capped
  });
  it('returns 0 for zero basis points', function () {
    Utils.computeTransferFee('1000', 0, '1000').should.equal('0');
  });
});

describe('getInstructionType - transferCheckedWithFee', function () {
  it('classifies a Token-2022 transferCheckedWithFee as TokenTransfer', function () {
    const t = testData.sol2022TokenTransfers;
    const ix = createTransferCheckedWithFeeInstruction(
      new PublicKey(t.source),
      new PublicKey(t.mint),
      new PublicKey(t.owner), // destination
      new PublicKey(t.owner), // authority
      BigInt(t.amount),
      t.decimals,
      1000n,
      [],
      TOKEN_2022_PROGRAM_ID
    );
    Utils.getInstructionType(ix).should.equal('TokenTransfer');
  });

  describe('matchConfidentialTransferInstructions', function () {
    const instruction = (programId: PublicKey, data: Buffer): TransactionInstruction =>
      new TransactionInstruction({ programId, keys: [], data });

    it('returns false for an empty instruction list', function () {
      matchConfidentialTransferInstructions([]).should.be.false();
    });

    it('returns false for Token-2022 instructions with truncated data', function () {
      // Guards the length check: reading data[1] without it would throw.
      matchConfidentialTransferInstructions([instruction(TOKEN_2022_PROGRAM_ID, Buffer.alloc(0))]).should.be.false();
      matchConfidentialTransferInstructions([
        instruction(TOKEN_2022_PROGRAM_ID, Buffer.from([CT_EXT_DISCRIMINATOR])),
      ]).should.be.false();
    });

    it('detects a Token-2022 confidential-transfer extension instruction', function () {
      // ConfigureAccount: extension discriminator 27, sub-instruction 2
      matchConfidentialTransferInstructions([
        instruction(TOKEN_2022_PROGRAM_ID, Buffer.from([CT_EXT_DISCRIMINATOR, 2])),
      ]).should.be.true();
    });

    it('returns false for an unknown Token-2022 sub-discriminator', function () {
      matchConfidentialTransferInstructions([
        instruction(TOKEN_2022_PROGRAM_ID, Buffer.from([CT_EXT_DISCRIMINATOR, 0xff])),
      ]).should.be.false();
    });

    it('detects zk-elgamal-proof instructions', function () {
      matchConfidentialTransferInstructions([
        instruction(new PublicKey(ZK_ELGAMAL_PROOF_PROGRAM_ID), Buffer.from([0, 1, 2])),
      ]).should.be.true();
    });

    it('returns false for unrelated programs carrying CT-looking bytes', function () {
      matchConfidentialTransferInstructions([
        instruction(SystemProgram.programId, Buffer.from([CT_EXT_DISCRIMINATOR, 2])),
      ]).should.be.false();
    });
  });

  describe('isConfidentialTransferSpendInstructionSet', function () {
    const instruction = (programId: PublicKey, data: Buffer): TransactionInstruction =>
      new TransactionInstruction({ programId, keys: [], data });
    const ctInstruction = (): TransactionInstruction =>
      instruction(TOKEN_2022_PROGRAM_ID, Buffer.from([CT_EXT_DISCRIMINATOR, 7]));
    const proofInstruction = (): TransactionInstruction =>
      instruction(new PublicKey(ZK_ELGAMAL_PROOF_PROGRAM_ID), Buffer.from([0, 1, 2]));
    const nonceAdvance = (): TransactionInstruction =>
      SystemProgram.nonceAdvance({ noncePubkey: PublicKey.unique(), authorizedPubkey: PublicKey.unique() });
    const systemTransfer = (): TransactionInstruction =>
      SystemProgram.transfer({ fromPubkey: PublicKey.unique(), toPubkey: PublicKey.unique(), lamports: 1 });

    it('accepts CT, proof, compute-budget, memo and nonce-advance instructions', function () {
      isConfidentialTransferSpendInstructionSet([
        nonceAdvance(),
        ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
        instruction(new PublicKey(MEMO_PROGRAM_PK), Buffer.from('memo')),
        proofInstruction(),
        ctInstruction(),
      ]).should.be.true();
    });

    it('rejects an empty instruction list', function () {
      isConfidentialTransferSpendInstructionSet([]).should.be.false();
    });

    it('rejects a system transfer added next to the CT instructions', function () {
      isConfidentialTransferSpendInstructionSet([
        proofInstruction(),
        ctInstruction(),
        systemTransfer(),
      ]).should.be.false();
    });

    it('rejects a token transfer added next to the CT instructions', function () {
      isConfidentialTransferSpendInstructionSet([
        ctInstruction(),
        instruction(TOKEN_2022_PROGRAM_ID, Buffer.from([3, 1, 0, 0, 0, 0, 0, 0, 0])),
      ]).should.be.false();
    });

    it('rejects a Token-2022 instruction with an unknown CT sub-discriminator', function () {
      isConfidentialTransferSpendInstructionSet([
        ctInstruction(),
        instruction(TOKEN_2022_PROGRAM_ID, Buffer.from([CT_EXT_DISCRIMINATOR, 0xff])),
      ]).should.be.false();
    });

    it('rejects a system instruction that cannot be decoded', function () {
      isConfidentialTransferSpendInstructionSet([
        ctInstruction(),
        instruction(SystemProgram.programId, Buffer.alloc(0)),
      ]).should.be.false();
    });
  });
});
