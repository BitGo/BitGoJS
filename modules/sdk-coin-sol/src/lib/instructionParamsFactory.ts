import {
  DecodedTransferCheckedInstruction,
  decodeTransferCheckedInstruction,
  decodeTransferCheckedWithFeeInstruction,
  DecodedBurnInstruction,
  decodeBurnInstruction,
  DecodedMintToInstruction,
  decodeMintToInstruction,
  TOKEN_2022_PROGRAM_ID,
  decodeApproveInstruction,
  TokenInstruction,
  TransferFeeInstruction,
} from '@solana/spl-token';
import {
  AllocateParams,
  AssignParams,
  CreateAccountParams,
  DeactivateStakeParams,
  DecodedTransferInstruction,
  DelegateStakeParams,
  InitializeStakeParams,
  SplitStakeParams,
  StakeAuthorizationLayout,
  StakeInstruction,
  StakeProgram,
  SystemInstruction,
  TransactionInstruction,
  ComputeBudgetInstruction,
} from '@solana/web3.js';

import { SolStakingTypeEnum } from '@bitgo/public-types';
import { NotSupported, TransactionType } from '@bitgo/sdk-core';
import { coins, SolCoin } from '@bitgo/statics';
import assert from 'assert';
import { InstructionBuilderTypes, ValidInstructionTypesEnum, walletInitInstructionIndexes } from './constants';
import {
  AtaClose,
  AtaInit,
  AtaRecoverNested,
  Burn,
  ExtraAccountMeta,
  InstructionParams,
  Memo,
  MintTo,
  Nonce,
  PermissionlessThawIdempotent,
  StakeAuthorizeType,
  StakingActivate,
  StakingAuthorize,
  StakingDeactivate,
  StakingDelegate,
  StakingWithdraw,
  TokenTransfer,
  Transfer,
  WalletInit,
  SetComputeUnitLimit,
  SetPriorityFee,
  CustomInstruction,
  Approve,
} from './iface';
import { getInstructionType } from './utils';
import { DepositSolParams, WithdrawStakeParams } from '@solana/spl-stake-pool';
import { decodeDepositSol, decodeWithdrawStake } from './jitoStakePoolOperations';

/**
 * Construct instructions params from Solana instructions
 *
 * @param {TransactionType} type - the transaction type
 * @param {TransactionInstruction[]} instructions - solana instructions
 * @returns {InstructionParams[]} An array containing instruction params
 */
export function instructionParamsFactory(
  type: TransactionType,
  instructions: TransactionInstruction[],
  coinName?: string,
  instructionMetadata?: InstructionParams[],
  _useTokenAddressTokenName?: boolean
): InstructionParams[] {
  switch (type) {
    case TransactionType.WalletInitialization:
      return parseWalletInitInstructions(instructions);
    case TransactionType.Send:
      return parseSendInstructions(instructions, instructionMetadata, _useTokenAddressTokenName);
    case TransactionType.StakingActivate:
      return parseStakingActivateInstructions(instructions);
    case TransactionType.StakingDeactivate:
      return parseStakingDeactivateInstructions(instructions, coinName);
    case TransactionType.StakingWithdraw:
      return parseStakingWithdrawInstructions(instructions);
    case TransactionType.AssociatedTokenAccountInitialization:
      return parseAtaInitInstructions(instructions, instructionMetadata, _useTokenAddressTokenName);
    case TransactionType.CloseAssociatedTokenAccount:
      return parseAtaCloseInstructions(instructions);
    case TransactionType.StakingAuthorize:
      return parseStakingAuthorizeInstructions(instructions);
    case TransactionType.StakingAuthorizeRaw:
      return parseStakingAuthorizeRawInstructions(instructions);
    case TransactionType.StakingDelegate:
      return parseStakingDelegateInstructions(instructions);
    case TransactionType.CustomTx:
      return parseCustomInstructions(instructions, instructionMetadata);
    case TransactionType.ConfidentialTransfer:
      return parseConfidentialTransferInstructions(instructions, instructionMetadata);
    default:
      throw new NotSupported('Invalid transaction, transaction type not supported: ' + type);
  }
}

/**
 * Parses Solana instructions to Wallet initialization tx instructions params
 *
 * @param {TransactionInstruction[]} instructions - containing create and initialize nonce solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for Wallet initialization tx
 */
function parseWalletInitInstructions(
  instructions: TransactionInstruction[]
): Array<WalletInit | Memo | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<WalletInit | Memo | SetComputeUnitLimit | SetPriorityFee> = [];
  // Compute-budget instructions can lead the transaction but are not part of the fixed
  // wallet-init layout, so parse them apart from the indexed create/initialize instructions
  const walletInitInstructions = instructions.filter((instruction) => !isComputeBudgetInstruction(instruction));
  for (const instruction of instructions) {
    if (isComputeBudgetInstruction(instruction)) {
      instructionData.push(parseComputeBudgetInstruction(instruction));
    }
  }
  const createInstruction = SystemInstruction.decodeCreateAccount(
    walletInitInstructions[walletInitInstructionIndexes.Create]
  );
  const nonceInitInstruction = SystemInstruction.decodeNonceInitialize(
    walletInitInstructions[walletInitInstructionIndexes.InitializeNonceAccount]
  );

  const walletInit: WalletInit = {
    type: InstructionBuilderTypes.CreateNonceAccount,
    params: {
      fromAddress: createInstruction.fromPubkey.toString(),
      nonceAddress: nonceInitInstruction.noncePubkey.toString(),
      authAddress: nonceInitInstruction.authorizedPubkey.toString(),
      amount: createInstruction.lamports.toString(),
    },
  };
  instructionData.push(walletInit);

  const memo = getMemo(walletInitInstructions, walletInitInstructionIndexes);
  if (memo) {
    instructionData.push(memo);
  }

  return instructionData;
}

/**
 * Returns whether the instruction is a compute-budget instruction (SetComputeUnitLimit or
 * SetPriorityFee), which can lead any transaction without affecting its type or layout.
 *
 * @param {TransactionInstruction} instruction - the instruction to be checked
 * @returns {boolean} true if the instruction is a compute-budget instruction
 */
function isComputeBudgetInstruction(instruction: TransactionInstruction): boolean {
  const type = getInstructionType(instruction);
  return type === ValidInstructionTypesEnum.SetComputeUnitLimit || type === ValidInstructionTypesEnum.SetPriorityFee;
}

/**
 * Parses a compute-budget instruction (SetComputeUnitLimit or SetPriorityFee) into its
 * instructions params form.
 *
 * Compute-budget instructions are boilerplate that can lead any transaction, so every
 * parser accepts them: initBuilder relies on them to restore the compute unit limit
 * and the priority fee on a rebuild from raw, and explain filters them out.
 *
 * @param {TransactionInstruction} instruction - the compute-budget instruction to be parsed
 * @returns {SetComputeUnitLimit | SetPriorityFee} the parsed instruction params
 */
function parseComputeBudgetInstruction(instruction: TransactionInstruction): SetComputeUnitLimit | SetPriorityFee {
  switch (getInstructionType(instruction)) {
    case ValidInstructionTypesEnum.SetComputeUnitLimit:
      const setComputeUnitLimitParams = ComputeBudgetInstruction.decodeSetComputeUnitLimit(instruction);
      return {
        type: InstructionBuilderTypes.SetComputeUnitLimit,
        params: {
          units: setComputeUnitLimitParams.units,
        },
      };
    case ValidInstructionTypesEnum.SetPriorityFee:
      const setComputeUnitPriceParams = ComputeBudgetInstruction.decodeSetComputeUnitPrice(instruction);
      return {
        type: InstructionBuilderTypes.SetPriorityFee,
        params: {
          fee: setComputeUnitPriceParams.microLamports,
        },
      };
    default:
      throw new NotSupported('Invalid transaction, instruction type not supported: ' + getInstructionType(instruction));
  }
}

/**
 * Parses Solana instructions to Send tx instructions params
 * Only supports Memo, Transfer and Advance Nonce Solana instructions
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for Send tx
 */
function parseSendInstructions(
  instructions: TransactionInstruction[],
  instructionMetadata?: InstructionParams[],
  _useTokenAddressTokenName?: boolean
): Array<
  | Nonce
  | Memo
  | Transfer
  | TokenTransfer
  | AtaInit
  | AtaClose
  | SetComputeUnitLimit
  | SetPriorityFee
  | MintTo
  | Burn
  | Approve
  | PermissionlessThawIdempotent
> {
  const instructionData: Array<
    | Nonce
    | Memo
    | Transfer
    | TokenTransfer
    | AtaInit
    | AtaClose
    | SetComputeUnitLimit
    | SetPriorityFee
    | MintTo
    | Burn
    | Approve
    | PermissionlessThawIdempotent
  > = [];
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.Memo:
        const memo: Memo = { type: InstructionBuilderTypes.Memo, params: { memo: instruction.data.toString() } };
        instructionData.push(memo);
        break;
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;
      case ValidInstructionTypesEnum.Transfer:
        const transferInstruction = SystemInstruction.decodeTransfer(instruction);
        const transfer: Transfer = {
          type: InstructionBuilderTypes.Transfer,
          params: {
            fromAddress: transferInstruction.fromPubkey.toString(),
            toAddress: transferInstruction.toPubkey.toString(),
            amount: transferInstruction.lamports.toString(),
          },
        };
        instructionData.push(transfer);
        break;
      case ValidInstructionTypesEnum.TokenTransfer:
        const isToken2022Transfer = instruction.programId.toString() === TOKEN_2022_PROGRAM_ID.toString();
        const isTransferWithFee =
          isToken2022Transfer &&
          instruction.data.length >= 2 &&
          instruction.data[0] === TokenInstruction.TransferFeeExtension &&
          instruction.data[1] === TransferFeeInstruction.TransferCheckedWithFee;
        let ttKeys: DecodedTransferCheckedInstruction['keys'];
        let ttAmount: bigint;
        let ttDecimals: number;
        let ttFee: string | undefined;
        if (isTransferWithFee) {
          const decoded = decodeTransferCheckedWithFeeInstruction(instruction, TOKEN_2022_PROGRAM_ID);
          // WithFee exposes `authority` where TransferChecked exposes `owner`; normalize to owner.
          ttKeys = {
            source: decoded.keys.source,
            mint: decoded.keys.mint,
            destination: decoded.keys.destination,
            owner: decoded.keys.authority,
          } as DecodedTransferCheckedInstruction['keys'];
          ttAmount = decoded.data.amount;
          ttDecimals = decoded.data.decimals;
          ttFee = decoded.data.fee.toString();
        } else {
          const decoded = decodeTransferCheckedInstruction(
            instruction,
            isToken2022Transfer ? TOKEN_2022_PROGRAM_ID : undefined
          );
          ttKeys = decoded.keys;
          ttAmount = decoded.data.amount;
          ttDecimals = decoded.data.decimals;
        }
        const tokenAddress = ttKeys.mint.pubkey.toString();
        const tokenName = findTokenName(tokenAddress, instructionMetadata, _useTokenAddressTokenName);
        let programIDForTokenTransfer: string | undefined;
        if (instruction.programId) {
          programIDForTokenTransfer = instruction.programId.toString();
        }
        const transferHookAccounts = findTransferHookAccounts(
          ttKeys.owner.pubkey.toString(),
          ttKeys.destination.pubkey.toString(),
          tokenAddress,
          instructionMetadata
        );
        const tokenTransfer: TokenTransfer = {
          type: InstructionBuilderTypes.TokenTransfer,
          params: {
            fromAddress: ttKeys.owner.pubkey.toString(),
            toAddress: ttKeys.destination.pubkey.toString(),
            amount: ttAmount.toString(),
            tokenName,
            sourceAddress: ttKeys.source.pubkey.toString(),
            tokenAddress: tokenAddress,
            programId: programIDForTokenTransfer,
            decimalPlaces: ttDecimals,
            ...(ttFee !== undefined ? { fee: ttFee } : {}),
            ...(transferHookAccounts ? { transferHookAccounts } : {}),
          },
        };
        instructionData.push(tokenTransfer);
        break;
      case ValidInstructionTypesEnum.Approve:
        const programId = instruction.programId.equals(TOKEN_2022_PROGRAM_ID) ? TOKEN_2022_PROGRAM_ID : undefined;
        const approveInstruction = decodeApproveInstruction(instruction, programId);
        const approve: Approve = {
          type: InstructionBuilderTypes.Approve,
          params: {
            accountAddress: approveInstruction.keys.account.toString(),
            delegateAddress: approveInstruction.keys.delegate.toString(),
            ownerAddress: approveInstruction.keys.owner.toString(),
            amount: approveInstruction.data.amount.toString(),
            programId: programId && programId.toString(),
          },
        };
        instructionData.push(approve);
        break;
      case ValidInstructionTypesEnum.InitializeAssociatedTokenAccount:
        const mintAddress = instruction.keys[ataInitInstructionKeysIndexes.MintAddress].pubkey.toString();
        const mintTokenName = findTokenName(mintAddress, instructionMetadata, _useTokenAddressTokenName);
        let programID: string | undefined;
        if (instruction.programId) {
          programID = instruction.programId.toString();
        }

        const ataInit: AtaInit = {
          type: InstructionBuilderTypes.CreateAssociatedTokenAccount,
          params: {
            mintAddress,
            ataAddress: instruction.keys[ataInitInstructionKeysIndexes.ATAAddress].pubkey.toString(),
            ownerAddress: instruction.keys[ataInitInstructionKeysIndexes.OwnerAddress].pubkey.toString(),
            payerAddress: instruction.keys[ataInitInstructionKeysIndexes.PayerAddress].pubkey.toString(),
            tokenName: mintTokenName,
            programId: programID,
          },
        };
        instructionData.push(ataInit);
        break;
      case ValidInstructionTypesEnum.CloseAssociatedTokenAccount:
        const accountAddress = instruction.keys[closeAtaInstructionKeysIndexes.AccountAddress].pubkey.toString();
        const destinationAddress =
          instruction.keys[closeAtaInstructionKeysIndexes.DestinationAddress].pubkey.toString();
        const authorityAddress = instruction.keys[closeAtaInstructionKeysIndexes.AuthorityAddress].pubkey.toString();

        const ataClose: AtaClose = {
          type: InstructionBuilderTypes.CloseAssociatedTokenAccount,
          params: {
            accountAddress,
            destinationAddress,
            authorityAddress,
            ...(instruction.programId.equals(TOKEN_2022_PROGRAM_ID)
              ? { programId: instruction.programId.toString() }
              : {}),
          },
        };
        instructionData.push(ataClose);
        break;
      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;
      case ValidInstructionTypesEnum.MintTo:
        let mintToInstruction: DecodedMintToInstruction;
        if (instruction.programId.toString() !== TOKEN_2022_PROGRAM_ID.toString()) {
          mintToInstruction = decodeMintToInstruction(instruction);
        } else {
          mintToInstruction = decodeMintToInstruction(instruction, TOKEN_2022_PROGRAM_ID);
        }
        const mintAddressForMint = mintToInstruction.keys.mint.pubkey.toString();
        const tokenNameForMint = findTokenName(mintAddressForMint, instructionMetadata, _useTokenAddressTokenName);
        let programIDForMint: string | undefined;
        if (instruction.programId) {
          programIDForMint = instruction.programId.toString();
        }
        const mintTo: MintTo = {
          type: InstructionBuilderTypes.MintTo,
          params: {
            mintAddress: mintAddressForMint,
            destinationAddress: mintToInstruction.keys.destination.pubkey.toString(),
            authorityAddress: mintToInstruction.keys.authority.pubkey.toString(),
            amount: mintToInstruction.data.amount.toString(),
            tokenName: tokenNameForMint,
            decimalPlaces: undefined,
            programId: programIDForMint,
          },
        };
        instructionData.push(mintTo);
        break;
      case ValidInstructionTypesEnum.Burn:
        let burnInstruction: DecodedBurnInstruction;
        if (instruction.programId.toString() !== TOKEN_2022_PROGRAM_ID.toString()) {
          burnInstruction = decodeBurnInstruction(instruction);
        } else {
          burnInstruction = decodeBurnInstruction(instruction, TOKEN_2022_PROGRAM_ID);
        }
        const mintAddressForBurn = burnInstruction.keys.mint.pubkey.toString();
        const tokenNameForBurn = findTokenName(mintAddressForBurn, instructionMetadata, _useTokenAddressTokenName);
        let programIDForBurn: string | undefined;
        if (instruction.programId) {
          programIDForBurn = instruction.programId.toString();
        }
        const burn: Burn = {
          type: InstructionBuilderTypes.Burn,
          params: {
            mintAddress: mintAddressForBurn,
            accountAddress: burnInstruction.keys.account.pubkey.toString(),
            authorityAddress: burnInstruction.keys.owner.pubkey.toString(),
            amount: burnInstruction.data.amount.toString(),
            tokenName: tokenNameForBurn,
            decimalPlaces: undefined,
            programId: programIDForBurn,
          },
        };
        instructionData.push(burn);
        break;
      case ValidInstructionTypesEnum.PermissionlessThawIdempotent:
        // Account order matches the fixed layout emitted by solInstructionFactory:
        // [authority, mint, tokenAccount, flagAccount, tokenAccountOwner, mintConfig,
        //  tokenProgram, systemProgram, gatingProgram, ...extraAccounts].
        const thawExtraAccounts: ExtraAccountMeta[] = instruction.keys.slice(9).map((key) => ({
          pubkey: key.pubkey.toString(),
          isSigner: key.isSigner,
          isWritable: key.isWritable,
        }));
        const permissionlessThaw: PermissionlessThawIdempotent = {
          type: InstructionBuilderTypes.PermissionlessThawIdempotent,
          params: {
            authority: instruction.keys[0].pubkey.toString(),
            mint: instruction.keys[1].pubkey.toString(),
            tokenAccount: instruction.keys[2].pubkey.toString(),
            flagAccount: instruction.keys[3].pubkey.toString(),
            tokenAccountOwner: instruction.keys[4].pubkey.toString(),
            mintConfig: instruction.keys[5].pubkey.toString(),
            tokenProgram: instruction.keys[6].pubkey.toString(),
            systemProgram: instruction.keys[7].pubkey.toString(),
            gatingProgram: instruction.keys[8].pubkey.toString(),
            extraAccounts: thawExtraAccounts,
          },
        };
        instructionData.push(permissionlessThaw);
        break;
      default:
        throw new NotSupported(
          'Invalid transaction, instruction type not supported: ' + getInstructionType(instruction)
        );
    }
  }
  return instructionData;
}

type StakingInstructions = {
  depositSol?: DepositSolParams;
  create?: CreateAccountParams;
  initialize?: InitializeStakeParams;
  delegate?: DelegateStakeParams;
  hasAtaInit?: boolean;
};

type JitoStakingInstructions = StakingInstructions & {
  depositSol: NonNullable<StakingInstructions['depositSol']>;
};

function isJitoStakingInstructions(si: StakingInstructions): si is JitoStakingInstructions {
  return si.depositSol !== undefined;
}

type MarinadeStakingInstructions = StakingInstructions & {
  create: NonNullable<StakingInstructions['create']>;
  initialize: NonNullable<StakingInstructions['initialize']>;
};

function isMarinadeStakingInstructions(si: StakingInstructions): si is MarinadeStakingInstructions {
  return si.create !== undefined && si.initialize !== undefined && si.delegate === undefined;
}

type NativeStakingInstructions = StakingInstructions & {
  create: NonNullable<StakingInstructions['create']>;
  initialize: NonNullable<StakingInstructions['initialize']>;
  delegate: NonNullable<StakingInstructions['delegate']>;
};

function isNativeStakingInstructions(si: StakingInstructions): si is NativeStakingInstructions {
  return si.create !== undefined && si.initialize !== undefined && si.delegate !== undefined;
}

function getStakingTypeFromStakingInstructions(si: StakingInstructions): SolStakingTypeEnum {
  const isJito = isJitoStakingInstructions(si);
  const isMarinade = isMarinadeStakingInstructions(si);
  const isNative = isNativeStakingInstructions(si);
  assert([isJito, isMarinade, isNative].filter((x) => x).length === 1, 'StakingType is ambiguous');
  if (isJito) return SolStakingTypeEnum.JITO;
  if (isMarinade) return SolStakingTypeEnum.MARINADE;
  if (isNative) return SolStakingTypeEnum.NATIVE;
  assert(false, 'No StakingType found');
}

/**
 * Parses Solana instructions to create staking tx and delegate tx instructions params
 * Only supports Nonce, StakingActivate and Memo Solana instructions
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for staking activate tx
 */
function parseStakingActivateInstructions(
  instructions: TransactionInstruction[]
): Array<Nonce | StakingActivate | Memo | AtaInit | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<Nonce | StakingActivate | Memo | AtaInit | SetComputeUnitLimit | SetPriorityFee> = [];
  const stakingInstructions = {} as StakingInstructions;
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;

      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;

      case ValidInstructionTypesEnum.Memo:
        const memo: Memo = { type: InstructionBuilderTypes.Memo, params: { memo: instruction.data.toString() } };
        instructionData.push(memo);
        break;

      case ValidInstructionTypesEnum.Create:
        stakingInstructions.create = SystemInstruction.decodeCreateAccount(instruction);
        break;

      case ValidInstructionTypesEnum.StakingInitialize:
        stakingInstructions.initialize = StakeInstruction.decodeInitialize(instruction);
        break;

      case ValidInstructionTypesEnum.StakingDelegate:
        stakingInstructions.delegate = StakeInstruction.decodeDelegate(instruction);
        break;

      case ValidInstructionTypesEnum.DepositSol:
        stakingInstructions.depositSol = decodeDepositSol(instruction);
        break;

      case ValidInstructionTypesEnum.InitializeAssociatedTokenAccount:
        stakingInstructions.hasAtaInit = true;
        instructionData.push({
          type: InstructionBuilderTypes.CreateAssociatedTokenAccount,
          params: {
            mintAddress: instruction.keys[ataInitInstructionKeysIndexes.MintAddress].pubkey.toString(),
            ataAddress: instruction.keys[ataInitInstructionKeysIndexes.ATAAddress].pubkey.toString(),
            ownerAddress: instruction.keys[ataInitInstructionKeysIndexes.OwnerAddress].pubkey.toString(),
            payerAddress: instruction.keys[ataInitInstructionKeysIndexes.PayerAddress].pubkey.toString(),
            tokenName: findTokenName(instruction.keys[ataInitInstructionKeysIndexes.MintAddress].pubkey.toString()),
          },
        });
        break;
    }
  }

  validateStakingInstructions(stakingInstructions);
  const stakingType = getStakingTypeFromStakingInstructions(stakingInstructions);

  let stakingActivate: StakingActivate | undefined;

  switch (stakingType) {
    case SolStakingTypeEnum.JITO: {
      assert(isJitoStakingInstructions(stakingInstructions));
      const { depositSol, hasAtaInit } = stakingInstructions;
      stakingActivate = {
        type: InstructionBuilderTypes.StakingActivate,
        params: {
          stakingType,
          fromAddress: depositSol.fundingAccount.toString(),
          stakingAddress: depositSol.stakePool.toString(),
          amount: depositSol.lamports.toString(),
          validator: depositSol.stakePool.toString(),
          extraParams: {
            stakePoolData: {
              managerFeeAccount: depositSol.managerFeeAccount.toString(),
              poolMint: depositSol.poolMint.toString(),
              reserveStake: depositSol.reserveStake.toString(),
            },
            createAssociatedTokenAccount: !!hasAtaInit,
          },
        },
      };
      break;
    }

    case SolStakingTypeEnum.MARINADE: {
      assert(isMarinadeStakingInstructions(stakingInstructions));
      const { create, initialize } = stakingInstructions;
      stakingActivate = {
        type: InstructionBuilderTypes.StakingActivate,
        params: {
          stakingType,
          fromAddress: create.fromPubkey.toString(),
          stakingAddress: initialize.stakePubkey.toString(),
          amount: create.lamports.toString(),
          validator: initialize.authorized.staker.toString(),
        },
      };
      break;
    }

    case SolStakingTypeEnum.NATIVE: {
      assert(isNativeStakingInstructions(stakingInstructions));
      const { create, initialize, delegate } = stakingInstructions;
      stakingActivate = {
        type: InstructionBuilderTypes.StakingActivate,
        params: {
          stakingType,
          fromAddress: create.fromPubkey.toString(),
          stakingAddress: initialize.stakePubkey.toString(),
          amount: create.lamports.toString(),
          validator: delegate.votePubkey.toString(),
        },
      };
      break;
    }

    default: {
      const unreachable: never = stakingType;
      throw new Error(`Unknown staking type ${unreachable}`);
    }
  }

  instructionData.push(stakingActivate);

  return instructionData;
}
/**
 * Parses Solana instructions to create delegate tx
 * Only supports Nonce, compute budget, Memo, StakingDelegate
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for staking delegate tx
 */
function parseStakingDelegateInstructions(
  instructions: TransactionInstruction[]
): Array<Nonce | StakingDelegate | SetComputeUnitLimit | SetPriorityFee | Memo> {
  const instructionData: Array<Nonce | StakingDelegate | SetComputeUnitLimit | SetPriorityFee | Memo> = [];
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;

      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;

      case ValidInstructionTypesEnum.Memo:
        const memo: Memo = { type: InstructionBuilderTypes.Memo, params: { memo: instruction.data.toString() } };
        instructionData.push(memo);
        break;

      case ValidInstructionTypesEnum.StakingDelegate:
        const stakingDelegateParams = StakeInstruction.decodeDelegate(instruction);
        const stakingDelegate: StakingDelegate = {
          type: InstructionBuilderTypes.StakingDelegate,
          params: {
            fromAddress: stakingDelegateParams.authorizedPubkey.toString() || '',
            stakingAddress: stakingDelegateParams.stakePubkey.toString() || '',
            validator: stakingDelegateParams.votePubkey.toString() || '',
          },
        };
        instructionData.push(stakingDelegate);
        break;

      // Transaction type detection only looks at the leading instruction, so anything else appended to a
      // delegate tx (e.g. a transfer or stake withdraw) must be rejected rather than silently dropped.
      default:
        throw new NotSupported('Invalid staking delegate transaction, instruction type not supported: ' + type);
    }
  }
  return instructionData;
}

function validateStakingInstructions(stakingInstructions: StakingInstructions) {
  if (stakingInstructions.delegate === undefined && stakingInstructions.depositSol !== undefined) {
    return;
  }

  if (!stakingInstructions.create) {
    throw new NotSupported('Invalid staking activate transaction, missing create stake account instruction');
  }

  if (!stakingInstructions.delegate && !stakingInstructions.initialize) {
    throw new NotSupported(
      'Invalid staking activate transaction, missing initialize stake account/delegate instruction'
    );
  }
}

type UnstakingInstructions = {
  allocate?: AllocateParams;
  assign?: AssignParams;
  split?: SplitStakeParams;
  deactivate?: DeactivateStakeParams;
  transfer?: DecodedTransferInstruction;
  withdrawStake?: WithdrawStakeParams;
};

type JitoUnstakingInstructions = UnstakingInstructions & {
  withdrawStake: NonNullable<UnstakingInstructions['withdrawStake']>;
};

function isJitoUnstakingInstructions(ui: UnstakingInstructions): ui is JitoUnstakingInstructions {
  return ui.withdrawStake !== undefined && ui.deactivate !== undefined;
}

type MarinadeUnstakingInstructions = UnstakingInstructions & {
  transfer: NonNullable<UnstakingInstructions['transfer']>;
};

function isMarinadeUnstakingInstructions(ui: UnstakingInstructions): ui is MarinadeUnstakingInstructions {
  return ui.transfer !== undefined && ui.deactivate === undefined;
}

type NativeUnstakingInstructions = UnstakingInstructions & {
  deactivate: NonNullable<UnstakingInstructions['deactivate']>;
  split: UnstakingInstructions['split'];
};

function isNativeUnstakingInstructions(ui: UnstakingInstructions): ui is NativeUnstakingInstructions {
  return ui.withdrawStake === undefined && ui.deactivate !== undefined;
}

function getStakingTypeFromUnstakingInstructions(ui: UnstakingInstructions): SolStakingTypeEnum {
  const isJito = isJitoUnstakingInstructions(ui);
  const isMarinade = isMarinadeUnstakingInstructions(ui);
  const isNative = isNativeUnstakingInstructions(ui);
  assert([isJito, isMarinade, isNative].filter((x) => x).length === 1, 'StakingType is ambiguous');
  if (isJito) return SolStakingTypeEnum.JITO;
  if (isMarinade) return SolStakingTypeEnum.MARINADE;
  if (isNative) return SolStakingTypeEnum.NATIVE;
  assert(false, 'No StakingType found');
}

/**
 * Parses Solana instructions to create deactivate stake tx instructions params. Supports full stake
 * account deactivation and partial stake account deactivation.
 *
 * When partially deactivating a stake account this method expects the following instructions: Allocate,
 * to allocate a new staking account, Assign, to assign the newly created staking account to the
 * Stake Program, Split, to split the current stake account, and StakingDeactivate to deactivate the
 * newly created stake account.
 *
 * Supports Nonce, StakingDeactivate, Memo, Allocate, Assign, and Split Solana instructions.
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for staking deactivate tx
 */
function parseStakingDeactivateInstructions(
  instructions: TransactionInstruction[],
  coinName?: string
): Array<Nonce | StakingDeactivate | Memo | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<Nonce | StakingDeactivate | Memo | SetComputeUnitLimit | SetPriorityFee> = [];
  const unstakingInstructions: UnstakingInstructions[] = [];
  // Jito unstake legitimately carries Approve + Create alongside WithdrawStake
  const isJitoUnstake = instructions.some(
    (instruction) => getInstructionType(instruction) === ValidInstructionTypesEnum.WithdrawStake
  );
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;

      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;

      case ValidInstructionTypesEnum.Memo:
        const memo: Memo = {
          type: InstructionBuilderTypes.Memo,
          params: { memo: instruction.data.toString() },
        };
        instructionData.push(memo);
        break;

      case ValidInstructionTypesEnum.Allocate:
        if (
          unstakingInstructions.length > 0 &&
          unstakingInstructions[unstakingInstructions.length - 1].allocate === undefined
        ) {
          unstakingInstructions[unstakingInstructions.length - 1].allocate =
            SystemInstruction.decodeAllocate(instruction);
        } else {
          unstakingInstructions.push({
            allocate: SystemInstruction.decodeAllocate(instruction),
          });
        }
        break;

      case ValidInstructionTypesEnum.Assign:
        if (
          unstakingInstructions.length > 0 &&
          unstakingInstructions[unstakingInstructions.length - 1].assign === undefined
        ) {
          unstakingInstructions[unstakingInstructions.length - 1].assign = SystemInstruction.decodeAssign(instruction);
        } else {
          unstakingInstructions.push({
            assign: SystemInstruction.decodeAssign(instruction),
          });
        }
        break;

      case ValidInstructionTypesEnum.Split:
        if (
          unstakingInstructions.length > 0 &&
          unstakingInstructions[unstakingInstructions.length - 1].split === undefined
        ) {
          unstakingInstructions[unstakingInstructions.length - 1].split = StakeInstruction.decodeSplit(instruction);
        } else {
          unstakingInstructions.push({
            split: StakeInstruction.decodeSplit(instruction),
          });
        }
        break;

      case ValidInstructionTypesEnum.StakingDeactivate:
        if (
          unstakingInstructions.length > 0 &&
          unstakingInstructions[unstakingInstructions.length - 1].deactivate === undefined
        ) {
          unstakingInstructions[unstakingInstructions.length - 1].deactivate =
            StakeInstruction.decodeDeactivate(instruction);
        } else {
          unstakingInstructions.push({
            deactivate: StakeInstruction.decodeDeactivate(instruction),
          });
        }
        break;

      case ValidInstructionTypesEnum.Transfer:
        if (
          unstakingInstructions.length > 0 &&
          unstakingInstructions[unstakingInstructions.length - 1].transfer === undefined
        ) {
          unstakingInstructions[unstakingInstructions.length - 1].transfer =
            SystemInstruction.decodeTransfer(instruction);
        } else {
          unstakingInstructions.push({
            transfer: SystemInstruction.decodeTransfer(instruction),
          });
        }
        break;

      case ValidInstructionTypesEnum.WithdrawStake:
        if (
          unstakingInstructions.length > 0 &&
          unstakingInstructions[unstakingInstructions.length - 1].withdrawStake === undefined
        ) {
          unstakingInstructions[unstakingInstructions.length - 1].withdrawStake = decodeWithdrawStake(instruction);
        } else {
          unstakingInstructions.push({
            withdrawStake: decodeWithdrawStake(instruction),
          });
        }
        break;

      case ValidInstructionTypesEnum.Approve:
      case ValidInstructionTypesEnum.Create:
        if (!isJitoUnstake) {
          throw new NotSupported('Invalid deactivate stake transaction, instruction type not supported: ' + type);
        }
        break;

      default:
        throw new NotSupported('Invalid deactivate stake transaction, instruction type not supported: ' + type);
    }
  }

  for (const unstakingInstruction of unstakingInstructions) {
    validateUnstakingInstructions(unstakingInstruction);
    const stakingType = getStakingTypeFromUnstakingInstructions(unstakingInstruction);

    let stakingDeactivate: StakingDeactivate | undefined;

    switch (stakingType) {
      case SolStakingTypeEnum.JITO: {
        assert(isJitoUnstakingInstructions(unstakingInstruction));
        const { withdrawStake } = unstakingInstruction;
        stakingDeactivate = {
          type: InstructionBuilderTypes.StakingDeactivate,
          params: {
            stakingType,
            fromAddress: withdrawStake.destinationStakeAuthority.toString(),
            stakingAddress: withdrawStake.stakePool.toString(),
            amount: withdrawStake.poolTokens.toString(),
            unstakingAddress: withdrawStake.destinationStake.toString(),
            extraParams: {
              stakePoolData: {
                managerFeeAccount: withdrawStake.managerFeeAccount.toString(),
                poolMint: withdrawStake.poolMint.toString(),
                validatorListAccount: withdrawStake.validatorList.toString(),
              },
              validatorAddress: withdrawStake.validatorStake.toString(),
              transferAuthorityAddress: withdrawStake.sourceTransferAuthority.toString(),
            },
          },
        };
        break;
      }

      case SolStakingTypeEnum.MARINADE: {
        assert(isMarinadeUnstakingInstructions(unstakingInstruction));
        const { transfer } = unstakingInstruction;

        stakingDeactivate = {
          type: InstructionBuilderTypes.StakingDeactivate,
          params: {
            stakingType,
            fromAddress: '',
            stakingAddress: '',
            recipients: [
              {
                address: transfer.toPubkey.toString() || '',
                amount: transfer.lamports.toString() || '',
              },
            ],
          },
        };
        break;
      }

      case SolStakingTypeEnum.NATIVE: {
        assert(isNativeUnstakingInstructions(unstakingInstruction));
        const { deactivate, split } = unstakingInstruction;
        stakingDeactivate = {
          type: InstructionBuilderTypes.StakingDeactivate,
          params: {
            stakingType,
            fromAddress: deactivate.authorizedPubkey.toString() || '',
            stakingAddress: split?.stakePubkey.toString() || deactivate.stakePubkey.toString(),
            amount: split?.lamports.toString(),
            unstakingAddress: split?.splitStakePubkey.toString(),
          },
        };
        break;
      }

      default: {
        const unreachable: never = stakingType;
        throw new Error(`Unknown staking type ${unreachable}`);
      }
    }

    instructionData.push(stakingDeactivate);
  }

  return instructionData;
}

function validateUnstakingInstructions(unstakingInstructions: UnstakingInstructions) {
  // Cases where exactly one field should be present
  const unstakingInstructionsKeys: (keyof UnstakingInstructions)[] = [
    'allocate',
    'assign',
    'split',
    'deactivate',
    'transfer',
  ] as const;
  if (unstakingInstructionsKeys.every((k) => !!unstakingInstructions[k] === (k === 'transfer'))) {
    return;
  }
  if (unstakingInstructionsKeys.every((k) => !!unstakingInstructions[k] === (k === 'withdrawStake'))) {
    return;
  }
  if (unstakingInstructionsKeys.every((k) => !!unstakingInstructions[k] === (k === 'deactivate'))) {
    return;
  }

  // Cases where deactivate field must be present with another field
  if (!unstakingInstructions.deactivate) {
    throw new NotSupported('Invalid deactivate stake transaction, missing deactivate stake account instruction');
  }

  // This is a stake pool instruction, not a partial unstake
  if (unstakingInstructions.withdrawStake) {
    return;
  }

  if (!unstakingInstructions.allocate) {
    throw new NotSupported(
      'Invalid partial deactivate stake transaction, missing allocate unstake account instruction'
    );
  } else if (!unstakingInstructions.assign) {
    throw new NotSupported('Invalid partial deactivate stake transaction, missing assign unstake account instruction');
  } else if (!unstakingInstructions.split) {
    throw new NotSupported('Invalid partial deactivate stake transaction, missing split stake account instruction');
  } else if (
    unstakingInstructions.allocate.accountPubkey.toString() !== unstakingInstructions.assign.accountPubkey.toString()
  ) {
    throw new NotSupported(
      'Invalid partial deactivate stake transaction, must allocate and assign the same public key'
    );
  } else if (unstakingInstructions.allocate.space !== StakeProgram.space) {
    throw new NotSupported(
      `Invalid partial deactivate stake transaction, unstaking account must allocate ${StakeProgram.space} bytes`
    );
  } else if (unstakingInstructions.assign.programId.toString() !== StakeProgram.programId.toString()) {
    throw new NotSupported(
      'Invalid partial deactivate stake transaction, the unstake account must be assigned to the Stake Program'
    );
  } else if (
    unstakingInstructions.allocate.accountPubkey.toString() !== unstakingInstructions.split.splitStakePubkey.toString()
  ) {
    throw new NotSupported('Invalid partial deactivate stake transaction, must allocate the unstaking account');
  } else if (
    unstakingInstructions.split.stakePubkey.toString() === unstakingInstructions.split.splitStakePubkey.toString()
  ) {
    throw new NotSupported(
      'Invalid partial deactivate stake transaction, the unstaking account must be different from the Stake Account'
    );
  } else if (!unstakingInstructions.transfer) {
    throw new NotSupported(
      'Invalid partial deactivate stake transaction, missing funding of unstake address instruction'
    );
  }
}

/**
 * Parses Solana instructions to create staking  withdraw tx instructions params
 * Only supports Nonce, StakingWithdraw, and Memo Solana instructions
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for staking withdraw tx
 */
function parseStakingWithdrawInstructions(
  instructions: TransactionInstruction[]
): Array<Nonce | StakingWithdraw | Memo | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<Nonce | StakingWithdraw | Memo | SetComputeUnitLimit | SetPriorityFee> = [];
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;

      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;

      case ValidInstructionTypesEnum.Memo:
        const memo: Memo = {
          type: InstructionBuilderTypes.Memo,
          params: { memo: instruction.data.toString() },
        };
        instructionData.push(memo);
        break;

      case ValidInstructionTypesEnum.StakingWithdraw:
        const withdrawInstruction = StakeInstruction.decodeWithdraw(instruction);
        const stakingWithdraw: StakingWithdraw = {
          type: InstructionBuilderTypes.StakingWithdraw,
          params: {
            fromAddress: withdrawInstruction.authorizedPubkey.toString(),
            stakingAddress: withdrawInstruction.stakePubkey.toString(),
            amount: withdrawInstruction.lamports.toString(),
            toAddress: withdrawInstruction.toPubkey.toString(),
          },
        };
        instructionData.push(stakingWithdraw);
        break;

      default:
        throw new NotSupported('Invalid withdraw stake transaction, instruction type not supported: ' + type);
    }
  }

  return instructionData;
}

/**
 * Get the memo object from instructions if it exists
 *
 * @param {TransactionInstruction[]} instructions - the array of supported Solana instructions to be parsed
 * @param {Record<string, number>} instructionIndexes - the instructions indexes of the current transaction
 * @returns {Memo | undefined} - memo object or undefined
 */
function getMemo(instructions: TransactionInstruction[], instructionIndexes: Record<string, number>): Memo | undefined {
  const instructionsLength = Object.keys(instructionIndexes).length;
  if (instructions.length === instructionsLength && instructions[instructionIndexes.Memo]) {
    return {
      type: InstructionBuilderTypes.Memo,
      params: { memo: instructions[instructionIndexes.Memo].data.toString() },
    };
  }
}

const ataInitInstructionKeysIndexes = {
  PayerAddress: 0,
  ATAAddress: 1,
  OwnerAddress: 2,
  MintAddress: 3,
};

const closeAtaInstructionKeysIndexes = {
  AccountAddress: 0,
  DestinationAddress: 1,
  AuthorityAddress: 2,
};

/**
 * Parses Solana instructions to initialize associated token account tx instructions params
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for Send tx
 */
function parseAtaInitInstructions(
  instructions: TransactionInstruction[],
  instructionMetadata?: InstructionParams[],
  _useTokenAddressTokenName?: boolean
): Array<AtaInit | PermissionlessThawIdempotent | Memo | Nonce | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<
    AtaInit | PermissionlessThawIdempotent | Memo | Nonce | SetComputeUnitLimit | SetPriorityFee
  > = [];
  let memo: Memo | undefined;

  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.Memo:
        memo = { type: InstructionBuilderTypes.Memo, params: { memo: instruction.data.toString() } };
        break;
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;
      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;
      case ValidInstructionTypesEnum.InitializeAssociatedTokenAccount:
        const mintAddress = instruction.keys[ataInitInstructionKeysIndexes.MintAddress].pubkey.toString();
        const tokenName = findTokenName(mintAddress, instructionMetadata, _useTokenAddressTokenName);
        let programID: string | undefined;
        if (instruction.programId) {
          programID = instruction.programId.toString();
        }
        const ataInit: AtaInit = {
          type: InstructionBuilderTypes.CreateAssociatedTokenAccount,
          params: {
            mintAddress,
            ataAddress: instruction.keys[ataInitInstructionKeysIndexes.ATAAddress].pubkey.toString(),
            ownerAddress: instruction.keys[ataInitInstructionKeysIndexes.OwnerAddress].pubkey.toString(),
            payerAddress: instruction.keys[ataInitInstructionKeysIndexes.PayerAddress].pubkey.toString(),
            tokenName,
            programId: programID,
          },
        };
        instructionData.push(ataInit);
        break;
      case ValidInstructionTypesEnum.PermissionlessThawIdempotent:
        const thawExtraAccounts: ExtraAccountMeta[] = instruction.keys.slice(9).map((key) => ({
          pubkey: key.pubkey.toString(),
          isSigner: key.isSigner,
          isWritable: key.isWritable,
        }));
        const permissionlessThaw: PermissionlessThawIdempotent = {
          type: InstructionBuilderTypes.PermissionlessThawIdempotent,
          params: {
            authority: instruction.keys[0].pubkey.toString(),
            mint: instruction.keys[1].pubkey.toString(),
            tokenAccount: instruction.keys[2].pubkey.toString(),
            flagAccount: instruction.keys[3].pubkey.toString(),
            tokenAccountOwner: instruction.keys[4].pubkey.toString(),
            mintConfig: instruction.keys[5].pubkey.toString(),
            tokenProgram: instruction.keys[6].pubkey.toString(),
            systemProgram: instruction.keys[7].pubkey.toString(),
            gatingProgram: instruction.keys[8].pubkey.toString(),
            extraAccounts: thawExtraAccounts,
          },
        };
        instructionData.push(permissionlessThaw);
        break;
      case ValidInstructionTypesEnum.DepositSol:
        // AtaInit is a part of spl-stake-pool's depositSol process
        break;
      default:
        throw new NotSupported(
          'Invalid transaction, instruction type not supported: ' + getInstructionType(instruction)
        );
    }
  }
  if (memo) {
    instructionData.push(memo);
  }
  return instructionData;
}

const ataCloseInstructionKeysIndexes = {
  AccountAddress: 0,
  DestinationAddress: 1,
  AuthorityAddress: 2,
};

const ataRecoverNestedInstructionKeysIndexes = {
  NestedAccountAddress: 0,
  NestedMintAddress: 1,
  DestinationAccountAddress: 2,
  OwnerAccountAddress: 3,
  OwnerMintAddress: 4,
  WalletAddress: 5,
};

/**
 * Parses Solana instructions to close associated token account tx instructions params
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for Send tx
 */
function parseAtaCloseInstructions(
  instructions: TransactionInstruction[]
): Array<AtaClose | AtaRecoverNested | Nonce | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<AtaClose | AtaRecoverNested | Nonce | SetComputeUnitLimit | SetPriorityFee> = [];
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;
      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;
      case ValidInstructionTypesEnum.CloseAssociatedTokenAccount:
        const ataClose: AtaClose = {
          type: InstructionBuilderTypes.CloseAssociatedTokenAccount,
          params: {
            accountAddress: instruction.keys[ataCloseInstructionKeysIndexes.AccountAddress].pubkey.toString(),
            destinationAddress: instruction.keys[ataCloseInstructionKeysIndexes.DestinationAddress].pubkey.toString(),
            authorityAddress: instruction.keys[ataCloseInstructionKeysIndexes.AuthorityAddress].pubkey.toString(),
            ...(instruction.programId.equals(TOKEN_2022_PROGRAM_ID)
              ? { programId: instruction.programId.toString() }
              : {}),
          },
        };
        instructionData.push(ataClose);
        break;
      case ValidInstructionTypesEnum.RecoverNestedAssociatedTokenAccount:
        const ataRecoverNested: AtaRecoverNested = {
          type: InstructionBuilderTypes.RecoverNestedAssociatedTokenAccount,
          params: {
            nestedAccountAddress:
              instruction.keys[ataRecoverNestedInstructionKeysIndexes.NestedAccountAddress].pubkey.toString(),
            nestedMintAddress:
              instruction.keys[ataRecoverNestedInstructionKeysIndexes.NestedMintAddress].pubkey.toString(),
            destinationAccountAddress:
              instruction.keys[ataRecoverNestedInstructionKeysIndexes.DestinationAccountAddress].pubkey.toString(),
            ownerAccountAddress:
              instruction.keys[ataRecoverNestedInstructionKeysIndexes.OwnerAccountAddress].pubkey.toString(),
            ownerMintAddress:
              instruction.keys[ataRecoverNestedInstructionKeysIndexes.OwnerMintAddress].pubkey.toString(),
            walletAddress: instruction.keys[ataRecoverNestedInstructionKeysIndexes.WalletAddress].pubkey.toString(),
          },
        };
        instructionData.push(ataRecoverNested);
        break;
      default:
        throw new NotSupported(
          'Invalid transaction, instruction type not supported: ' + getInstructionType(instruction)
        );
    }
  }
  return instructionData;
}

/**
 * Map Solana's numeric `stakeAuthorizationType` onto our discriminator.
 *
 * `StakeAuthorizationLayout` defines `Staker = 0` and `Withdrawer = 1`. Any other value is
 * rejected rather than defaulted, so an unrecognised authority type can never be silently
 * treated as a staker change (which would suppress the withdraw-authority validation).
 */
function toStakeAuthorizeType(index: number): StakeAuthorizeType {
  if (index === StakeAuthorizationLayout.Withdrawer.index) {
    return 'Withdrawer';
  }
  if (index === StakeAuthorizationLayout.Staker.index) {
    return 'Staker';
  }
  throw new NotSupported(`Invalid transaction, unknown stake authorization type: ${index}`);
}

/**
 * Decode the authority type of a raw `AuthorizeChecked` instruction.
 *
 * The raw path exists because web3.js cannot decode `AuthorizeChecked`, so the type is read
 * straight from the instruction data: a little-endian u32 opcode (10) followed by a
 * little-endian u32 `StakeAuthorize` discriminant.
 */
export function decodeRawAuthorizeType(instruction: TransactionInstruction): StakeAuthorizeType {
  // Exported and used by explain, so validate the full layout here instead of relying on the caller's gate.
  // AuthorizeCheckedWithSeed (opcode 11) has a different layout and must not be read as AuthorizeChecked.
  assert(instruction.data.length === 8, 'Invalid authorize instruction data');
  assert(instruction.data.readUInt32LE(0) === 10, 'Invalid authorize instruction: expected AuthorizeChecked');
  return toStakeAuthorizeType(instruction.data.readUInt32LE(4));
}

/**
 * Parses Solana instructions to authorized staking account params
 * Only supports Nonce, compute budget, Memo, Authorize instructions
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for staking authorize tx
 */
function parseStakingAuthorizeInstructions(
  instructions: TransactionInstruction[]
): Array<Nonce | StakingAuthorize | Memo | SetComputeUnitLimit | SetPriorityFee> {
  const instructionData: Array<Nonce | StakingAuthorize | Memo | SetComputeUnitLimit | SetPriorityFee> = [];
  for (const instruction of instructions) {
    const type = getInstructionType(instruction);
    switch (type) {
      case ValidInstructionTypesEnum.SetComputeUnitLimit:
      case ValidInstructionTypesEnum.SetPriorityFee:
        instructionData.push(parseComputeBudgetInstruction(instruction));
        break;

      case ValidInstructionTypesEnum.AdvanceNonceAccount:
        const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instruction);
        const nonce: Nonce = {
          type: InstructionBuilderTypes.NonceAdvance,
          params: {
            walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
            authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
          },
        };
        instructionData.push(nonce);
        break;

      case ValidInstructionTypesEnum.Memo:
        const memo: Memo = { type: InstructionBuilderTypes.Memo, params: { memo: instruction.data.toString() } };
        instructionData.push(memo);
        break;

      case ValidInstructionTypesEnum.Authorize:
        const authorize = StakeInstruction.decodeAuthorize(instruction);
        instructionData.push({
          type: InstructionBuilderTypes.StakingAuthorize,
          params: {
            stakingAddress: authorize.stakePubkey.toString(),
            oldAuthorizeAddress: authorize.authorizedPubkey.toString(),
            newAuthorizeAddress: authorize.newAuthorizedPubkey.toString(),
            // The custodian (lockup authority) account, not a withdraw authority — see iface.
            newWithdrawAddress: authorize.custodianPubkey?.toString() || '',
            authorizeType: toStakeAuthorizeType(authorize.stakeAuthorizationType.index),
          },
        });
        break;

      // Transaction type detection only looks at the leading instruction, so anything else appended to an
      // authorize tx must be rejected rather than silently dropped.
      default:
        throw new NotSupported('Invalid staking authorize transaction, instruction type not supported: ' + type);
    }
  }

  return instructionData;
}

/**
 * Parses Solana instructions to authorized staking account params
 * Only supports Nonce, Authorize instructions
 *
 * @param {TransactionInstruction[]} instructions - an array of supported Solana instructions
 * @returns {InstructionParams[]} An array containing instruction params for staking authorize tx
 */
function parseStakingAuthorizeRawInstructions(instructions: TransactionInstruction[]): Array<Nonce | StakingAuthorize> {
  const instructionData: Array<Nonce | StakingAuthorize> = [];
  // validateRawMsgInstruction accepts a nonce advance followed by one or two authorize
  // instructions (a Staker change, a Withdrawer change, or both).
  assert(instructions.length === 2 || instructions.length === 3, 'Invalid number of instructions');
  const advanceNonceInstruction = SystemInstruction.decodeNonceAdvance(instructions[0]);
  const nonce: Nonce = {
    type: InstructionBuilderTypes.NonceAdvance,
    params: {
      walletNonceAddress: advanceNonceInstruction.noncePubkey.toString(),
      authWalletAddress: advanceNonceInstruction.authorizedPubkey.toString(),
    },
  };
  instructionData.push(nonce);
  for (const authorize of instructions.slice(1)) {
    // AuthorizeChecked accounts: [0] stake, [1] clock sysvar, [2] current authority,
    // [3] new authority, [4] lockup custodian. The custodian is optional in Solana, so require
    // only the four mandatory accounts — matching the explain path, which accepts the same shape.
    assert(authorize.keys.length >= 4, 'Invalid number of keys in authorize instruction');
    instructionData.push({
      type: InstructionBuilderTypes.StakingAuthorize,
      params: {
        stakingAddress: authorize.keys[0].pubkey.toString(),
        oldAuthorizeAddress: authorize.keys[2].pubkey.toString(),
        newAuthorizeAddress: authorize.keys[3].pubkey.toString(),
        custodianAddress: authorize.keys[4]?.pubkey.toString(),
        authorizeType: decodeRawAuthorizeType(authorize),
      },
    });
  }
  return instructionData;
}

/**
 * Returns true if the instruction type is a confidential transfer instruction
 * (Token-2022 CT extension or zk-elgamal-proof program).
 */
function isConfidentialTransferInstruction(type: InstructionBuilderTypes): boolean {
  switch (type) {
    case InstructionBuilderTypes.ConfigureConfidentialTransferAccount:
    case InstructionBuilderTypes.ApplyPendingBalance:
    case InstructionBuilderTypes.ConfidentialDeposit:
    case InstructionBuilderTypes.ConfidentialWithdraw:
    case InstructionBuilderTypes.ConfidentialTransfer:
    case InstructionBuilderTypes.VerifyPubkeyValidity:
    case InstructionBuilderTypes.VerifyEqualityProof:
    case InstructionBuilderTypes.VerifyValidityProof:
    case InstructionBuilderTypes.VerifyRangeProof:
    case InstructionBuilderTypes.VerifyRangeProofU64:
    case InstructionBuilderTypes.ReallocateConfidentialTransferAccount:
      return true;
    default:
      return false;
  }
}

/**
 * Parses Solana instructions to custom instruction params
 *
 * @param {TransactionInstruction[]} instructions - containing custom solana instructions
 * @param {InstructionParams[]} instructionMetadata - the instruction metadata for the transaction
 * @returns {InstructionParams[]} An array containing instruction params for custom instructions
 */
function parseCustomInstructions(
  instructions: TransactionInstruction[],
  instructionMetadata?: InstructionParams[]
): CustomInstruction[] {
  const instructionData: CustomInstruction[] = [];

  for (let i = 0; i < instructions.length; i++) {
    const instruction = instructions[i];

    // Check if we have metadata for this instruction position
    if (
      instructionMetadata &&
      instructionMetadata[i] &&
      instructionMetadata[i].type === InstructionBuilderTypes.CustomInstruction
    ) {
      instructionData.push(instructionMetadata[i] as CustomInstruction);
    } else {
      // Convert the raw instruction to CustomInstruction format
      const customInstruction: CustomInstruction = {
        type: InstructionBuilderTypes.CustomInstruction,
        params: {
          programId: instruction.programId.toString(),
          keys: instruction.keys.map((key) => ({
            pubkey: key.pubkey.toString(),
            isSigner: key.isSigner,
            isWritable: key.isWritable,
          })),
          data: instruction.data.toString('base64'),
        },
      };
      instructionData.push(customInstruction);
    }
  }

  return instructionData;
}

/**
 * Parses Solana instructions to confidential transfer instruction params.
 *
 * Iterates raw instructions in order, checking metadata at each position:
 * - CT instruction metadata is preserved as-is (CT instructions cannot be
 *   decoded by @solana/spl-token or @solana/web3.js).
 * - CustomInstruction metadata is preserved as-is.
 * - All other instructions fall back to CustomInstruction format with raw
 *   programId/keys/data.
 *
 * This single-pass approach preserves original instruction order so that
 * round-trip reconstruction is faithful.
 *
 * @param {TransactionInstruction[]} instructions - containing CT solana instructions
 * @param {InstructionParams[]} instructionMetadata - the instruction metadata for the transaction
 * @returns {InstructionParams[]} An array containing instruction params in original order
 */
function parseConfidentialTransferInstructions(
  instructions: TransactionInstruction[],
  instructionMetadata?: InstructionParams[]
): InstructionParams[] {
  const instructionData: InstructionParams[] = [];

  for (let i = 0; i < instructions.length; i++) {
    const instruction = instructions[i];

    // Check if we have metadata for this instruction position
    if (instructionMetadata && instructionMetadata[i]) {
      const metaType = instructionMetadata[i].type;
      // Preserve confidential transfer, custom, and ATA-init metadata as-is
      // (CT enablement txs carry CreateATA + ConfigureAccount + proofs).
      if (
        isConfidentialTransferInstruction(metaType) ||
        metaType === InstructionBuilderTypes.CustomInstruction ||
        metaType === InstructionBuilderTypes.CreateAssociatedTokenAccount
      ) {
        instructionData.push(instructionMetadata[i]);
        continue;
      }
    }

    // Convert the raw instruction to CustomInstruction format
    const customInstruction: CustomInstruction = {
      type: InstructionBuilderTypes.CustomInstruction,
      params: {
        programId: instruction.programId.toString(),
        keys: instruction.keys.map((key) => ({
          pubkey: key.pubkey.toString(),
          isSigner: key.isSigner,
          isWritable: key.isWritable,
        })),
        data: instruction.data.toString('base64'),
      },
    };
    instructionData.push(customInstruction);
  }

  return instructionData;
}

export function findTokenName(
  mintAddress: string,
  instructionMetadata?: InstructionParams[],
  _useTokenAddressTokenName?: boolean
): string {
  let token: string | undefined;

  coins.forEach((value, key) => {
    if (value instanceof SolCoin && value.tokenAddress === mintAddress) {
      token = value.name;
    }
  });

  if (!token && instructionMetadata) {
    instructionMetadata.forEach((instruction) => {
      if (
        instruction.type === InstructionBuilderTypes.CreateAssociatedTokenAccount &&
        instruction.params.mintAddress === mintAddress
      ) {
        token = instruction.params.tokenName;
      } else if (
        instruction.type === InstructionBuilderTypes.TokenTransfer &&
        instruction.params.tokenAddress === mintAddress
      ) {
        token = instruction.params.tokenName;
      }
    });
  }

  if (!token && _useTokenAddressTokenName) {
    token = mintAddress;
  }

  assert(token);

  return token;
}

export function findTransferHookAccounts(
  fromAddress: string,
  toAddress: string,
  tokenAddress: string,
  instructionMetadata?: InstructionParams[]
): ExtraAccountMeta[] | undefined {
  let transferHookAccounts: ExtraAccountMeta[] | undefined;

  instructionMetadata?.forEach((instruction) => {
    if (
      instruction.type === InstructionBuilderTypes.TokenTransfer &&
      instruction.params.tokenAddress === tokenAddress &&
      instruction.params.fromAddress === fromAddress &&
      instruction.params.toAddress === toAddress
    ) {
      transferHookAccounts = instruction.params.transferHookAccounts;
    }
  });

  return transferHookAccounts;
}
