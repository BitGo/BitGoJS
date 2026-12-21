import { BaseTransactionBuilderFactory, NotImplementedError } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { Transaction } from './transaction';
import { TransferBuilder } from './transferBuilder';

export class TransactionBuilderFactory extends BaseTransactionBuilderFactory {
  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  /** @inheritdoc Native transfers are the only VerifiedX transaction type supported. */
  from(rawTransaction: string): TransferBuilder {
    const transaction = new Transaction(this._coinConfig);
    transaction.fromRawTransaction(rawTransaction);
    return this.getTransferBuilder(transaction);
  }

  /** @inheritdoc */
  getTransferBuilder(tx?: Transaction): TransferBuilder {
    const builder = new TransferBuilder(this._coinConfig);
    if (tx) {
      builder.initBuilder(tx);
    }
    return builder;
  }

  /** @inheritdoc */
  getWalletInitializationBuilder(): void {
    throw new NotImplementedError('VerifiedX accounts need no initialization transaction');
  }
}
