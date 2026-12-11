import { BuildTransactionError } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import BigNumber from 'bignumber.js';
import { fromDecimalText, toDecimalText } from './amount';
import { TX_TYPE_NAME } from './constants';
import { computeFee, MAX_FEE_BASE_UNITS } from './fee';
import { Transaction } from './transaction';
import { TransactionBuilder } from './transactionBuilder';

/**
 * Builds a native VFX transfer: one sender, one recipient, one amount. sendMany is N of these with
 * consecutive nonces. The fee is computed from the transaction itself and cannot be overridden.
 */
export class TransferBuilder extends TransactionBuilder {
  protected _to?: string;
  protected _amount?: string;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  /** Recipient and amount in base units (1 VFX = 10^8). */
  public to(address: string, amount: string): this {
    this.validateAddress({ address });
    this.validateValue(new BigNumber(amount));
    this._to = address;
    this._amount = new BigNumber(amount).toFixed();
    return this;
  }

  /** @inheritdoc */
  initBuilder(tx: Transaction): void {
    super.initBuilder(tx);
    this._to = tx.fields.ToAddress;
    this._amount = fromDecimalText(tx.fields.Amount);
  }

  /** @inheritdoc */
  protected async buildImplementation(): Promise<Transaction> {
    this.validateTransaction();
    if (!this._to || this._amount === undefined) {
      throw new BuildTransactionError('Recipient and amount are required');
    }
    const sender = this._sender as string;
    const nonce = this._nonce as number;
    const timestamp = this._timestamp as number;
    const amountText = toDecimalText(this._amount);
    const fee = computeFee({ from: sender, to: this._to, amountText, nonce, timestamp });
    if (new BigNumber(fee).isGreaterThan(MAX_FEE_BASE_UNITS)) {
      throw new BuildTransactionError(`Fee ${fee} exceeds the cap of ${MAX_FEE_BASE_UNITS} base units`);
    }
    this._transaction.fields = {
      Timestamp: timestamp,
      FromAddress: sender,
      ToAddress: this._to,
      Amount: amountText,
      Fee: toDecimalText(fee),
      Nonce: nonce,
      TransactionType: TX_TYPE_NAME,
      Data: null,
    };
    return this._transaction;
  }
}
