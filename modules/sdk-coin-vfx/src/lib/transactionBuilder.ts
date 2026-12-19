import {
  BaseAddress,
  BaseKey,
  BaseTransaction,
  BaseTransactionBuilder,
  BuildTransactionError,
  MethodNotImplementedError,
} from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import BigNumber from 'bignumber.js';
import { isValidAddress } from './address';
import { Transaction } from './transaction';

export abstract class TransactionBuilder extends BaseTransactionBuilder {
  protected _transaction: Transaction;
  protected _sender?: string;
  protected _nonce?: number;
  protected _timestamp?: number;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
    this._transaction = new Transaction(_coinConfig);
  }

  public sender(address: string): this {
    this.validateAddress({ address });
    this._sender = address;
    return this;
  }

  /** The sender's next nonce. VerifiedX does not enforce it; the caller owns allocation. */
  public nonce(nonce: number): this {
    if (!Number.isSafeInteger(nonce) || nonce < 0) {
      throw new BuildTransactionError(`Invalid nonce: ${nonce}`);
    }
    this._nonce = nonce;
    return this;
  }

  /** Unix seconds. The node refuses a transaction more than an hour old, so take it just before signing. */
  public timestamp(timestamp: number): this {
    if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
      throw new BuildTransactionError(`Invalid timestamp: ${timestamp}`);
    }
    this._timestamp = timestamp;
    return this;
  }

  /** @inheritdoc */
  get transaction(): Transaction {
    return this._transaction;
  }

  /** @inheritdoc */
  set transaction(transaction: Transaction) {
    this._transaction = transaction;
  }

  initBuilder(tx: Transaction): void {
    this._transaction = tx;
    this._sender = tx.fields.FromAddress;
    this._nonce = tx.fields.Nonce;
    this._timestamp = tx.fields.Timestamp;
  }

  /** @inheritdoc */
  validateAddress(address: BaseAddress): void {
    if (!isValidAddress(address.address, this._transaction.network)) {
      throw new BuildTransactionError(`Invalid address: ${address.address}`);
    }
  }

  /** @inheritdoc */
  validateKey(_key: BaseKey): void {
    throw new MethodNotImplementedError('VerifiedX transactions are signed with TSS only');
  }

  /** @inheritdoc */
  validateTransaction(_transaction?: BaseTransaction): void {
    if (!this._sender) {
      throw new BuildTransactionError('Sender is required');
    }
    if (this._nonce === undefined) {
      throw new BuildTransactionError('Nonce is required');
    }
    if (this._timestamp === undefined) {
      throw new BuildTransactionError('Timestamp is required');
    }
  }

  /** @inheritdoc */
  validateValue(value: BigNumber): void {
    if (value.isNaN() || !value.isInteger() || value.isLessThanOrEqualTo(0)) {
      throw new BuildTransactionError(`Invalid amount: ${value.toFixed()}`);
    }
  }

  /** @inheritdoc */
  validateRawTransaction(rawTransaction: string): void {
    if (!rawTransaction || !/^([0-9a-fA-F]{2})+$/.test(rawTransaction)) {
      throw new BuildTransactionError('Raw transaction must be non-empty hex');
    }
  }

  /** @inheritdoc */
  protected fromImplementation(rawTransaction: string): Transaction {
    this._transaction.fromRawTransaction(rawTransaction);
    return this._transaction;
  }

  // TSS-only: the signature comes from threshold ECDSA and is added with Transaction.addSignature.
  protected signImplementation(_key: BaseKey): Transaction {
    throw new MethodNotImplementedError('VerifiedX transactions are signed with TSS only');
  }
}
