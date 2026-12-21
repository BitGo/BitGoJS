import { TransactionBuilder } from './transactionBuilder';
import {
  CustomProgrammableTransaction,
  HashiProgrammableTransaction,
  SuiTransaction,
  SuiTransactionType,
} from './iface';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { CustomTransaction } from './customTransaction';
import { BuildTransactionError, InvalidTransactionError, TransactionType } from '@bitgo/sdk-core';
import { Transaction } from './transaction';
import { HashiTransaction } from './hashiTransaction';
import assert from 'assert';
import utils from './utils';
import { CallArg, normalizeSuiAddress } from './mystenlab/types';

export function referencesGasCoin(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(referencesGasCoin);
  }
  if (value && typeof value === 'object') {
    return (
      (value as { kind?: unknown }).kind === 'GasCoin' ||
      Object.values(value as Record<string, unknown>).some(referencesGasCoin)
    );
  }
  return false;
}

// Any withdrawal that is not from the Sender is treated as drawing on the gas owner, the safe default
export function withdrawsFromNonSender(inputs: CallArg[]): boolean {
  return inputs.some((input) => 'BalanceWithdrawal' in input && !('Sender' in input.BalanceWithdrawal.withdrawFrom));
}

export class CustomTransactionBuilder extends TransactionBuilder<CustomProgrammableTransaction> {
  protected _rawTransaction: string;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
    this._transaction = new CustomTransaction(_coinConfig);
  }

  protected get transactionType() {
    return TransactionType.CustomTx;
  }

  /**
   * set the raw transaction base64 string
   * @param rawTransaction
   */
  rawTransaction(rawTransaction: string): this {
    this.validateRawTransaction(rawTransaction);
    this._rawTransaction = rawTransaction;
    return this;
  }

  /**
   * @inheritdoc
   */
  protected fromImplementation(rawTransaction: string): Transaction<CustomProgrammableTransaction> {
    const tx = new CustomTransaction(this._coinConfig);
    this.validateRawTransaction(rawTransaction);
    tx.fromRawTransaction(rawTransaction);
    this.initBuilder(tx);
    this.validateTransaction(tx);
    return this.transaction;
  }

  /**
   * @inheritdoc
   */
  protected async buildImplementation(): Promise<Transaction<CustomProgrammableTransaction>> {
    this.transaction.setSuiTransaction(this.buildSuiTransaction());
    this.transaction.transactionType(this.transactionType);
    // refresh the tx id, which depends on the gas data applied in buildSuiTransaction
    this.transaction.serialize();

    if (this._signer) {
      this.transaction.sign(this._signer);
    }

    if (this.transaction.signature.length === 0) {
      this._signatures.forEach((signature) => {
        this.transaction.addSignature(signature.publicKey, signature.signature);
      });
    }

    this.transaction.loadInputsAndOutputs();
    return this.transaction;
  }

  /**
   * Currently custom tx only allows a combination of 3 types of SUI transactions:
   * 1. SplitCoins
   * 2. TransferObjects
   * 3. MoveCall
   * @inheritdoc
   */
  validateTransaction(transaction: CustomTransaction): void {
    if (!transaction.suiTransaction) {
      return;
    }
    this.validateTransactionFields();
    this.assertSupportedCommands(this.transaction.suiTransaction);
  }

  /**
   * Every command must be a supported one. A call to the pinned Hashi package is accepted only when the whole
   * transaction is a canonical Hashi mint or redeem, so it cannot carry other commands past this check.
   */
  private assertSupportedCommands(suiTransaction: SuiTransaction<CustomProgrammableTransaction>): void {
    try {
      if (
        suiTransaction.type === SuiTransactionType.HashiMint ||
        suiTransaction.type === SuiTransactionType.HashiRedeem
      ) {
        new HashiTransaction(this._coinConfig).setSuiTransaction(
          suiTransaction as unknown as SuiTransaction<HashiProgrammableTransaction>
        );
        return;
      }
      suiTransaction.tx.transactions.forEach((tx) => {
        utils.getSuiTransactionType(tx);
      });
    } catch (e) {
      if (e instanceof InvalidTransactionError) {
        throw new BuildTransactionError(e.message);
      }
      throw e;
    }
  }

  /**
   * Initialize the transaction builder fields using the decoded transaction data
   * @param tx
   */
  initBuilder(tx: CustomTransaction): void {
    this._transaction = tx;

    if (tx.signature && tx.signature.length > 0) {
      this._signatures = [tx.suiSignature];
    }

    this.type(SuiTransactionType.CustomTx);
    const txData = tx.toJson();
    this.sender(txData.sender);
    this.rawTransaction(tx.rawTransaction);
    this.gasData(txData.gasData);
  }

  /**
   * Validates all fields are defined
   */
  private validateTransactionFields(): void {
    assert(this._type, new BuildTransactionError('type is required before building'));
    assert(this._sender, new BuildTransactionError('sender is required before building'));
    assert(this._gasData, new BuildTransactionError('gasData is required before building'));
    assert(this._rawTransaction, new BuildTransactionError('rawTransaction is required before building'));
    this.validateGasData(this._gasData);
  }

  /**
   * Build the SuiTransaction object. The commands, inputs and sender come from the raw transaction, and a
   * sender set on the builder must match it. The gas data (owner, payment, price, budget) comes from the builder.
   * The expiration of the raw transaction is kept unless one is set on the builder.
   */
  protected buildSuiTransaction(): SuiTransaction<CustomProgrammableTransaction> {
    this.validateTransactionFields();
    const suiTransaction = Transaction.deserializeSuiTransaction(
      this._rawTransaction
    ) as SuiTransaction<CustomProgrammableTransaction>;
    this.assertSupportedCommands(suiTransaction);
    // The inputs of the raw transaction belong to its sender, so another sender would sign something else
    assert(
      normalizeSuiAddress(this._sender) === normalizeSuiAddress(suiTransaction.sender),
      new BuildTransactionError('sender does not match the sender of the raw transaction')
    );
    // When the gas owner is not the sender, the transaction must not spend the gas owner's funds
    if (normalizeSuiAddress(this._gasData.owner) !== normalizeSuiAddress(suiTransaction.sender)) {
      if (referencesGasCoin(suiTransaction.tx.transactions)) {
        throw new BuildTransactionError('a transaction with a gas owner other than the sender cannot use the GasCoin');
      }
      if (withdrawsFromNonSender(suiTransaction.tx.inputs as CallArg[])) {
        throw new BuildTransactionError(
          'a transaction with a gas owner other than the sender cannot withdraw from the address balance of the gas owner'
        );
      }
    }
    suiTransaction.gasData = { ...this._gasData };
    if (this._expiration) {
      suiTransaction.expiration = this._expiration;
    }
    return suiTransaction;
  }
}
