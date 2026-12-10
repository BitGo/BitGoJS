import {
  TransactionExplanation as BaseTransactionExplanation,
  Entry,
  SignTransactionOptions,
  TransactionParams,
  TransactionPrebuild as BaseTransactionPrebuild,
  TransactionType,
  VerifyTransactionOptions,
  TransactionRecipient,
} from '@bitgo/sdk-core';
import { FlrpFeeState } from '@bitgo/public-types';
import { pvmSerial, UnsignedTx, TransferableOutput, evmSerial } from '@flarenetwork/flarejs';

/**
 * Enum for Flare transaction types
 */
export enum FlareTransactionType {
  EvmExportTx = 'evm.ExportTx',
  EvmImportTx = 'evm.ImportTx',
  PvmExportTx = 'pvm.ExportTx',
  PvmImportTx = 'pvm.ImportTx',
}

export interface TransactionExplanation extends BaseTransactionExplanation {
  type: TransactionType;
  rewardAddresses: string[];
  inputs: Entry[];
}

/**
 * The transaction data returned from the toJson() function of a transaction
 */
export interface TxData {
  id: string;
  inputs: Entry[];
  type: TransactionType;
  fromAddresses: string[];
  threshold: number;
  locktime: string;
  signatures: string[];
  outputs: Entry[];
  changeOutputs: Entry[];
  sourceChain?: string;
  destinationChain?: string;
}

/**
 * Decoded UTXO object. This is for a single utxo
 *
 * @param {number} outputID
 * @param {string} amount Amount as a Big Number string
 * @param {string} txid Transaction ID encoded as cb58
 * @param {string} outputidx Output index as a string
 */
export type DecodedUtxoObj = {
  outputID: number;
  locktime?: string;
  amount: string;
  txid: string;
  outputidx: string;
  threshold: number;
  addresses: string[];
  addressesIndex?: number[];
};

/**
 * TypeId value for SECP256K1 Transfer Output
 *
 * Similar to Avalanche P-Chain's SECP256K1 Transfer Output
 */
export const SECP256K1_Transfer_Output = 7;

export const ADDRESS_SEPARATOR = '~';

// Simplified type definitions for Flare
export type Tx =
  | pvmSerial.BaseTx
  | UnsignedTx
  | evmSerial.ExportTx
  | evmSerial.ImportTx
  | pvmSerial.ExportTx
  | pvmSerial.ImportTx
  | pvmSerial.AddPermissionlessDelegatorTx;

export type SerializedTx =
  | evmSerial.ExportTx
  | evmSerial.ImportTx
  | pvmSerial.ExportTx
  | pvmSerial.ImportTx
  | pvmSerial.AddPermissionlessDelegatorTx;
export type BaseTx = pvmSerial.BaseTx;
export type Output = TransferableOutput;
export interface FlrpVerifyTransactionOptions extends VerifyTransactionOptions {
  txParams: FlrpTransactionParams;
}

/**
 * Staking options for AddPermissionlessDelegator transactions
 */
export interface FlrpStakingOptions {
  nodeID: string;
  amount: string | number;
  durationSeconds: string | number;
  /**
   * Reward owner; optional. Wallet Platform accepts stake builds without one (the SDK
   * builder then defaults the rewards owner), and the persisted staking intent carries
   * one only when the staking request declared it. verifyTransaction binds the on-chain
   * rewards owner exactly when this is present.
   */
  rewardAddress?: string;
}

export interface FlrpTransactionParams extends TransactionParams {
  type: string;
  locktime?: number;
  unspents?: string[];
  sourceChain?: string;
  stakingOptions?: FlrpStakingOptions;
}

export interface FlrpEntry extends Entry {
  id: string;
}

export interface FlrpSignTransactionOptions extends SignTransactionOptions {
  txPrebuild: TransactionPrebuild;
  prv: string | string[];
  pubKeys?: string[];
}

export interface TransactionPrebuild extends BaseTransactionPrebuild {
  txHex: string;
  txInfo: TxInfo;
  source: string;
}

export interface TxInfo {
  recipients: TransactionRecipient[];
  from: string;
  txid: string;
}

export interface FlrpExplainTransactionOptions {
  txHex?: string;
  halfSigned?: {
    txHex: string;
  };
  publicKeys?: string[];
}

export interface FeeConfig {
  weights: Dimensions;
  maxCapacity: bigint;
  maxPerSecond: bigint;
  targetPerSecond: bigint;
  /** Minimum gas price */
  minPrice: bigint;
  excessConversionConstant: bigint;
}

export enum FeeDimensions {
  Bandwidth = 0,
  DBRead = 1,
  DBWrite = 2,
  Compute = 3,
}

export interface FlrpTransactionFee {
  fee: string;
  type?: string;
  feeState?: FlrpFeeState;
  /**
   * C-chain base fee (in nFLR/wei per gas) used to derive the atomic-tx fee.
   * When set, the import builder computes the required fee from actual gas usage
   * (including the AtomicTxBaseCost) instead of treating `fee` as a fixed amount.
   */
  baseFee?: string;
}

type DimensionValue = number;

export type Dimensions = Record<FeeDimensions, DimensionValue>;

/**
 * Options for EVM export transactions
 */
export interface ExportEVMOptions {
  threshold: number;
  locktime: bigint;
}

/**
 * Parameters for creating a paired FLR C-chain wallet from an FLR P-chain wallet.
 */
export interface CreatePairedWalletParams {
  /** The ID of the source FLRP (FLR P-chain) MPC wallet. */
  walletId: string;
  /** Optional label for the new FLR C-chain wallet. */
  label?: string;
}

/**
 * Response from the create-paired-wallet endpoint.
 */
export interface CreatePairedWalletResponse {
  id: string;
  coin: string;
  label: string;
  keys: string[];
  keySignatures: Record<string, string>;
  m: number;
  n: number;
  type: string;
  multisigType: string;
  coinSpecific: {
    pairedWalletId?: string;
    baseAddress?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}
