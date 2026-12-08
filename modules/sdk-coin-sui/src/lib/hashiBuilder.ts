import assert from 'assert';
import BigNumber from 'bignumber.js';
import { BaseKey, BuildTransactionError, TransactionType } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { HashiProgrammableTransaction, SuiTransaction, SuiTransactionType } from './iface';
import { Transaction } from './transaction';
import { TransactionBuilder } from './transactionBuilder';
import { HashiTransaction } from './hashiTransaction';
import { buildHashiMint, buildHashiRedeem, HashiMintInput, HashiRedeemInput } from './hashiCommands';
import { assertHashiObjectIdentity, hbtcRedeemAddressToWitnessProgram, HashiIdentityFields } from './hashi/bitcoin';
import { getHashiConfig } from './hashi/config';
import { normalizeSuiAddress, SuiObjectRef } from './mystenlab/types';

export interface HashiMintParams {
  /** Bitcoin txid in explorer byte order */
  btcTxid: string;
  vout: number;
  amountSats: string;
  /** Sui address that receives the minted hBTC */
  recipient: string;
}

export interface HashiRedeemParams {
  amountSats: string;
  /** Bitcoin destination, P2WPKH or P2TR on the configured network */
  btcAddress: string;
}

const U32_MAX = 0xffffffff;
const U64_MAX = (BigInt(1) << BigInt(64)) - BigInt(1);
const BTC_TXID_PATTERN = /^[0-9a-fA-F]{64}$/;
const DECIMAL_PATTERN = /^\d+$/;
const FULL_SUI_ADDRESS_PATTERN = /^0x[0-9a-fA-F]{64}$/;
// 0x0 to 0xff are reserved framework and system addresses (the first 31 bytes are zero)
const SYSTEM_ADDRESS_PREFIX = '0x' + '00'.repeat(31);

/**
 * Builds the two hBTC transactions of the Hashi protocol. A built transaction is exactly one mint or one
 * redeem against the Hashi object pinned in the SDK config, and a transaction decoded from bytes is only
 * accepted when rebuilding it from its parsed parameters reproduces the same bytes.
 */
export class HashiBuilder extends TransactionBuilder<HashiProgrammableTransaction> {
  protected _mint?: HashiMintInput;
  protected _redeem?: HashiRedeemInput;
  protected _callPackageId?: string;
  /** Balance held in the address balance system for hBTC, available to fund a redeem. */
  protected _fundsInAddressBalance: BigNumber = new BigNumber(0);

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
    this._transaction = new HashiTransaction(_coinConfig);
  }

  protected get transactionType(): TransactionType {
    return TransactionType.ContractCall;
  }

  /** @inheritdoc */
  validateTransaction(transaction: HashiTransaction): void {
    if (!transaction.suiTransaction) {
      return;
    }
    this.validateTransactionFields();
  }

  /** @inheritdoc */
  sign(key: BaseKey): void {
    this.transaction.setSuiTransaction(this.buildSuiTransaction());
    super.sign(key);
  }

  /** @inheritdoc */
  protected fromImplementation(rawTransaction: string): Transaction<HashiProgrammableTransaction> {
    const tx = new HashiTransaction(this._coinConfig);
    this.validateRawTransaction(rawTransaction);
    tx.fromRawTransaction(rawTransaction);
    this.initBuilder(tx);
    return this.transaction;
  }

  /** @inheritdoc */
  protected async buildImplementation(): Promise<Transaction<HashiProgrammableTransaction>> {
    this.transaction.setSuiTransaction(this.buildSuiTransaction());
    this.transaction.transactionType(this.transactionType);

    if (this._signer) {
      this.transaction.sign(this._signer);
    }

    this._signatures.forEach((signature) => {
      this.transaction.addSignature(signature.publicKey, signature.signature);
    });

    this.transaction.loadInputsAndOutputs();
    return this.transaction;
  }

  /** @inheritdoc */
  initBuilder(tx: HashiTransaction): void {
    this._transaction = tx;

    if (tx.signature && tx.signature.length > 0) {
      this._signatures = [tx.suiSignature];
    }
    const txData = tx.toJson();
    this.sender(txData.sender);
    this.gasData(txData.gasData);
    if (txData.expiration && !('None' in txData.expiration)) {
      this._expiration = txData.expiration;
    }

    const operation = tx.operation;
    this._callPackageId = operation.callPackageId;

    if (operation.kind === 'mint') {
      this.setMint(this.toMintInput(operation));
    } else {
      this.setRedeem({
        amountSats: this.parseAmountSats(operation.amountSats),
        btcDestinationWitnessProgram: operation.btcDestinationWitnessProgram,
      });
      this._fundsInAddressBalance = new BigNumber(operation.hbtcWithdrawnFromAddressBalance);
      if (operation.hbtcCoinObjects.length > 0) {
        this.inputObjects(operation.hbtcCoinObjects);
      }
    }
  }

  /**
   * Sets the Hashi object's Move fields. The object must belong to the deployment pinned in the SDK config,
   * otherwise it is rejected before anything is built. Transactions always call the original package, which
   * the pinned object accepts.
   */
  hashiObject(fields: HashiIdentityFields): this {
    assertHashiObjectIdentity(fields, this._coinConfig);
    this._callPackageId = normalizeSuiAddress(getHashiConfig(this._coinConfig.network.type).originalPackageId);
    return this;
  }

  /** Mints hBTC for a confirmed Bitcoin deposit to the recipient's deposit address. */
  mint(params: HashiMintParams): this {
    this.setMint(this.toMintInput(params));
    return this;
  }

  /** Burns hBTC to withdraw BTC to a Bitcoin address. */
  redeem(params: HashiRedeemParams): this {
    assert(params, new BuildTransactionError('redeem params are required'));
    assert(params.btcAddress, new BuildTransactionError('btcAddress is required'));
    const amountSats = this.parseAmountSats(params.amountSats);
    const { program } = hbtcRedeemAddressToWitnessProgram(params.btcAddress, this._coinConfig);
    this.setRedeem({ amountSats, btcDestinationWitnessProgram: program });
    return this;
  }

  private toMintInput(params: HashiMintParams): HashiMintInput {
    assert(params, new BuildTransactionError('mint params are required'));
    assert(
      typeof params.btcTxid === 'string' && BTC_TXID_PATTERN.test(params.btcTxid),
      new BuildTransactionError('Invalid btcTxid, expected 64 hex characters')
    );
    assert(
      Number.isInteger(params.vout) && params.vout >= 0 && params.vout <= U32_MAX,
      new BuildTransactionError('Invalid vout, expected an unsigned 32-bit integer')
    );
    assert(
      typeof params.recipient === 'string' &&
        FULL_SUI_ADDRESS_PATTERN.test(params.recipient) &&
        !params.recipient.toLowerCase().startsWith(SYSTEM_ADDRESS_PREFIX),
      new BuildTransactionError('Invalid recipient, expected a non-system Sui address of 32 bytes')
    );
    return {
      btcTxid: params.btcTxid.toLowerCase(),
      vout: params.vout,
      amountSats: this.parseAmountSats(params.amountSats),
      recipient: normalizeSuiAddress(params.recipient),
    };
  }

  /** A builder holds one operation, so selecting one clears the other. */
  private setMint(input: HashiMintInput): void {
    this._mint = input;
    this._redeem = undefined;
    this._inputObjects = [];
    this._fundsInAddressBalance = new BigNumber(0);
    this.type(SuiTransactionType.HashiMint);
  }

  private setRedeem(input: HashiRedeemInput): void {
    this._redeem = input;
    this._mint = undefined;
    this.type(SuiTransactionType.HashiRedeem);
  }

  inputObjects(inputObjects: SuiObjectRef[]): this {
    assert(
      Array.isArray(inputObjects) && inputObjects.length > 0,
      new BuildTransactionError('inputObjects must not be empty')
    );
    this.validateInputObjectRefs(inputObjects);
    this._inputObjects = inputObjects;
    return this;
  }

  /**
   * Sets the amount of hBTC held in the sender's address balance, in satoshis. Without coin objects the
   * redeem withdraws exactly the redeemed amount from it; with coin objects it is withdrawn in full and
   * merged into them.
   */
  fundsInAddressBalance(amount: string): this {
    assert(
      typeof amount === 'string' && DECIMAL_PATTERN.test(amount),
      new BuildTransactionError('Invalid fundsInAddressBalance, expected a non-negative integer string')
    );
    assert(
      BigInt(amount) <= U64_MAX,
      new BuildTransactionError('Invalid fundsInAddressBalance, exceeds the u64 range')
    );
    this._fundsInAddressBalance = new BigNumber(amount);
    return this;
  }

  private parseAmountSats(amountSats: string): bigint {
    assert(
      typeof amountSats === 'string' && DECIMAL_PATTERN.test(amountSats),
      new BuildTransactionError('Invalid amountSats, expected a positive integer string')
    );
    const amount = BigInt(amountSats);
    assert(amount > BigInt(0), new BuildTransactionError('Invalid amountSats, must be greater than zero'));
    assert(amount <= U64_MAX, new BuildTransactionError('Invalid amountSats, exceeds the u64 range'));
    return amount;
  }

  private validateInputObjectRefs(inputObjects: SuiObjectRef[]): void {
    if (inputObjects) {
      inputObjects.forEach((inputObject) => this.validateSuiObjectRef(inputObject, 'input object'));
      const ids = inputObjects.map((inputObject) => normalizeSuiAddress(inputObject.objectId));
      assert(new Set(ids).size === ids.length, new BuildTransactionError('input objects must be unique'));
    }
  }

  private hasInputObjects(): boolean {
    return !!this._inputObjects && this._inputObjects.length > 0;
  }

  private validateTransactionFields(): void {
    assert(this._type, new BuildTransactionError('mint or redeem params are required before building'));
    assert(this._sender, new BuildTransactionError('sender is required before building'));
    assert(this._gasData, new BuildTransactionError('gasData is required before building'));
    this.validateGasData(this._gasData);
    assert(
      this._callPackageId,
      new BuildTransactionError('hashiObject is required before building, the package to call cannot be resolved')
    );

    if (this._mint) {
      assert(
        !this.hasInputObjects() && this._fundsInAddressBalance.eq(0),
        new BuildTransactionError('a mint takes no input objects or fundsInAddressBalance')
      );
      return;
    }

    assert(this._redeem, new BuildTransactionError('mint or redeem params are required before building'));
    assert(
      this.hasInputObjects() || this._fundsInAddressBalance.gt(0),
      new BuildTransactionError('input objects or fundsInAddressBalance required before building')
    );
    if (this.hasInputObjects()) {
      this.validateInputObjectRefs(this._inputObjects);
    } else {
      assert(
        this._fundsInAddressBalance.gte(this._redeem.amountSats.toString()),
        new BuildTransactionError(
          `insufficient funds: fundsInAddressBalance ${this._fundsInAddressBalance.toFixed()} is less than the amount to redeem ${
            this._redeem.amountSats
          }`
        )
      );
    }
  }

  /** Build SuiTransaction, see `buildHashiMint` and `buildHashiRedeem` for the command sequences. */
  protected buildSuiTransaction(): SuiTransaction<HashiProgrammableTransaction> {
    this.validateTransactionFields();

    const config = getHashiConfig(this._coinConfig.network.type);
    const packageId = this._callPackageId as string;

    let tx: HashiProgrammableTransaction;
    let withdrawn = BigInt(0);
    if (this._mint) {
      tx = buildHashiMint(packageId, config, this._mint);
    } else {
      ({ tx, withdrawn } = buildHashiRedeem(
        packageId,
        config,
        this._sender,
        this._redeem as HashiRedeemInput,
        this._inputObjects ?? [],
        BigInt(this._fundsInAddressBalance.toFixed())
      ));
    }

    return {
      type: this._type,
      sender: this._sender,
      tx,
      gasData: {
        ...this._gasData,
      },
      expiration: this._expiration,
      fundsInAddressBalance: withdrawn > BigInt(0) ? withdrawn.toString() : undefined,
    };
  }
}
