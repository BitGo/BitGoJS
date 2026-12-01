import {
  TransactionExplanation as BaseTransactionExplanation,
  TransactionType as BitGoTransactionType,
} from '@bitgo/sdk-core';
import BigNumber from 'bignumber.js';
import {
  CallArg,
  GasData,
  ProgrammableTransaction,
  SuiAddress,
  SuiObjectRef,
  TransactionExpiration,
} from './mystenlab/types';
import { TransactionBlockInput, TransactionType } from './mystenlab/builder';

export enum SuiTransactionType {
  Transfer = 'Transfer',
  AddStake = 'AddStake',
  WithdrawStake = 'WithdrawStake',
  CustomTx = 'CustomTx',
  TokenTransfer = 'TokenTransfer',
  WalrusStakeWithPool = 'WalrusStakeWithPool',
  WalrusRequestWithdrawStake = 'WalrusRequestWithdrawStake',
  WalrusWithdrawStake = 'WalrusWithdrawStake',
  HashiMint = 'HashiMint',
  HashiRedeem = 'HashiRedeem',
}

export interface TransactionExplanation extends BaseTransactionExplanation {
  type: BitGoTransactionType;
}

export type SuiProgrammableTransaction =
  | TransferProgrammableTransaction
  | StakingProgrammableTransaction
  | UnstakingProgrammableTransaction
  | CustomProgrammableTransaction
  | TokenTransferProgrammableTransaction
  | WalrusStakingProgrammableTransaction
  | WalrusWithdrawStakeProgrammableTransaction
  | HashiProgrammableTransaction;

export interface TxData {
  id?: string;
  sender: SuiAddress;
  expiration: TransactionExpiration;
  gasData: GasData;
  kind: {
    ProgrammableTransaction: SuiProgrammableTransaction;
  };
  inputObjects?: SuiObjectRef[];
  fundsInAddressBalance?: string;
}

export type TransferProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type StakingProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type UnstakingProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type CustomProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type TokenTransferProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type WalrusStakingProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type WalrusWithdrawStakeProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export type HashiProgrammableTransaction =
  | ProgrammableTransaction
  | {
      inputs: CallArg[] | TransactionBlockInput[];
      transactions: TransactionType[];
    };

export interface SuiTransaction<T = SuiProgrammableTransaction> {
  id?: string;
  type: SuiTransactionType;
  sender: string;
  tx: T;
  gasData: GasData;
  expiration?: TransactionExpiration;
  inputObjects?: SuiObjectRef[];
  fundsInAddressBalance?: string;
}

export interface RequestAddStake {
  amount: number;
  validatorAddress: SuiAddress;
}

export interface RequestWithdrawStakedSui {
  amount?: number;
  stakedSui: SuiObjectRef;
}

export interface RequestWalrusStakeWithPool {
  amount: number;
  validatorAddress: SuiAddress;
}

export interface RequestWalrusWithdrawStake {
  amount?: number;
  stakedWal: SuiObjectRef;
}

/**
 * Method names for the transaction method. Names change based on the type of transaction e.g 'request_add_delegation_mul_coin' for the staking transaction
 */
export enum MethodNames {
  /**
   * Add stake to a validator's staking pool.
   *
   * @see https://github.com/MystenLabs/sui/blob/main/crates/sui-framework/docs/sui_system.md#function-request_add_stake
   */
  RequestAddStake = '::sui_system::request_add_stake',
  /**
   * Withdraw some portion of a stake from a validator's staking pool.
   *
   * @see https://github.com/MystenLabs/sui/blob/main/crates/sui-framework/docs/sui_system.md#function-request_withdraw_stake
   */
  RequestWithdrawStake = '::sui_system::request_withdraw_stake',
  /**
   * Split StakedSui self to two parts, one with principal split_amount, and the remaining principal is left in self.
   *
   * @see https://github.com/MystenLabs/sui/blob/main/crates/sui-framework/docs/staking_pool.md#0x3_staking_pool_split
   */
  StakingPoolSplit = '::staking_pool::split',
  /**
   * Transfer ownership of obj to recipient.
   *
   * @see https://github.com/MystenLabs/sui/blob/main/crates/sui-framework/docs/transfer.md#function-public_transfer
   */
  PublicTransfer = '::transfer::public_transfer',
  /**
   * Walrus stake with pool.
   *
   * @see https://github.com/MystenLabs/walrus-docs/blob/8ba15d67d7ed0e728077e1600866fddd46fd113b/contracts/walrus/sources/staking.move#L289
   */
  WalrusStakeWithPool = '::staking::stake_with_pool',
  /**
   * @see https://github.com/MystenLabs/walrus-docs/blob/9307e66df0ea3f6555cdef78d46aefa62737e216/contracts/walrus/sources/staking.move#L221
   */
  WalrusRequestWithdrawStake = '::staking::request_withdraw_stake',
  /**
   * @see https://github.com/MystenLabs/walrus-docs/blob/9307e66df0ea3f6555cdef78d46aefa62737e216/contracts/walrus/sources/staking.move#L231
   */
  WalrusWithdrawStake = '::staking::withdraw_stake',
  /**
   * @see https://github.com/MystenLabs/walrus-docs/blob/9307e66df0ea3f6555cdef78d46aefa62737e216/contracts/walrus/sources/staking/staked_wal.move#L143
   */
  WalrusSplitStakedWal = '::staked_wal::split',
  /**
   * Redeem funds from the address balance system into a Coin<T> object.
   * Used with the BalanceWithdrawal CallArg to spend from address balance.
   *
   * @see https://docs.sui.io/concepts/sui-move-concepts/address-balance
   */
  RedeemFunds = '::coin::redeem_funds',
  /**
   * Hashi: builds the identifier of a Bitcoin outpoint from its txid and vout.
   */
  HashiUtxoId = '::utxo::utxo_id',
  /**
   * Hashi: builds a Bitcoin UTXO value from an outpoint, an amount in satoshis and an optional recipient.
   */
  HashiUtxo = '::utxo::utxo',
  /**
   * Hashi: registers a Bitcoin deposit so that hBTC is minted to the recipient once it is confirmed.
   */
  HashiDeposit = '::deposit::deposit',
  /**
   * Hashi: escrows hBTC against a Bitcoin address to withdraw BTC.
   */
  HashiRequestWithdrawal = '::withdraw::request_withdrawal',
  /**
   * Redeem funds from the address balance system into a Balance<T> value.
   */
  BalanceRedeemFunds = '::balance::redeem_funds',
  /**
   * Convert a Coin<T> into a Balance<T> value.
   */
  CoinIntoBalance = '::coin::into_balance',
  /**
   * Send a Coin<T> value to an address balance.
   */
  CoinSendFunds = '::coin::send_funds',
}

export interface SuiObjectInfo extends SuiObjectRef {
  /** balance */
  balance: BigNumber;
}

export interface SuiBalanceInfo {
  /** Total balance combining coin object balance and address balance */
  totalBalance: string;
  /** Balance held in coin objects (UTXO-style Coin<T> objects) */
  coinObjectBalance: string;
  /** Balance held in the address balance system (not in coin objects) */
  fundsInAddressBalance: string;
}
