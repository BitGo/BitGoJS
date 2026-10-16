import { BuildTransactionError } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { TransactionBuilder } from './transactionBuilder';
import { Transaction } from './transaction';
import { StarknetCall, StarknetTransactionType } from './iface';
import { STRK_TOKEN_CONTRACT, MASK_128 } from './constants';
import utils from './utils';

/** One recipient of a bulk transfer. Bulk transfers move the native STRK token only. */
export interface StarknetTransferRecipient {
  address: string;
  amount: string;
}

function isNativeToken(address: string): boolean {
  return utils.normalizeAddress(address) === utils.normalizeAddress(STRK_TOKEN_CONTRACT);
}

/** Parse a base-unit amount, turning every malformed value into a BuildTransactionError. */
function parseAmount(value: string): bigint {
  let parsed: bigint;
  try {
    if (!value) {
      throw new Error('empty amount');
    }
    parsed = BigInt(value);
  } catch {
    throw new BuildTransactionError(`Invalid amount: ${value}`);
  }
  if (parsed < 0n) {
    throw new BuildTransactionError(`Invalid amount: ${value}`);
  }
  return parsed;
}

/**
 * Builds a transfer INVOKE. It has two mutually exclusive modes, and the last call wins:
 * - single transfer: receiverId(), amount() and tokenContractAddress()
 * - bulk transfer: recipients(), one native STRK transfer call per recipient in a single INVOKE
 */
export class TransferBuilder extends TransactionBuilder {
  protected _receiverAddress?: string;
  protected _amount?: string;
  protected _tokenContractAddress: string = STRK_TOKEN_CONTRACT;
  protected _recipients: StarknetTransferRecipient[] = [];

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  protected get transactionType(): StarknetTransactionType {
    return StarknetTransactionType.INVOKE;
  }

  /** Switches to single-transfer mode. */
  public receiverId(address: string): this {
    if (!address || !utils.isValidAddress(address)) {
      throw new BuildTransactionError('Invalid or missing receiver address, got: ' + address);
    }
    this._recipients = [];
    this._receiverAddress = address;
    return this;
  }

  /** Switches to single-transfer mode. */
  public amount(value: string): this {
    parseAmount(value);
    this._recipients = [];
    this._amount = value;
    return this;
  }

  /** Switches to bulk-transfer mode: one native STRK transfer per recipient. */
  public recipients(recipients: StarknetTransferRecipient[]): this {
    this.validateRecipients(recipients);
    if (!isNativeToken(this._tokenContractAddress)) {
      throw new BuildTransactionError('Bulk transfers only support the native STRK token');
    }
    this._recipients = recipients.map(({ address, amount }) => ({ address, amount }));
    this._receiverAddress = undefined;
    this._amount = undefined;
    return this;
  }

  public tokenContractAddress(address: string): this {
    if (!address || !utils.isValidAddress(address)) {
      throw new BuildTransactionError('Invalid token contract address, got: ' + address);
    }
    if (this._recipients.length > 0 && !isNativeToken(address)) {
      throw new BuildTransactionError('Bulk transfers only support the native STRK token');
    }
    this._tokenContractAddress = address;
    return this;
  }

  /**
   * Restores the builder state from a parsed transaction: a single call restores the single-transfer fields, and
   * several calls restore the bulk recipients.
   *
   * @obligation a transaction with several calls MUST consist only of native STRK transfers. Anything else, such as
   * a transfer next to an arbitrary call, throws here, because build() regenerates every call from the parsed
   * transfers and would silently drop the others
   * @edge a single call that is not a transfer leaves the builder empty, as before
   * @inheritdoc
   */
  initBuilder(tx: Transaction): void {
    super.initBuilder(tx);
    if (this._calls.length === 0) {
      return;
    }

    const transfers = this._calls.map((call) => utils.parseTransferCall(call));
    if (this._calls.length === 1) {
      const [transfer] = transfers;
      if (transfer) {
        this._recipients = [];
        this._receiverAddress = transfer.recipient;
        this._amount = transfer.amount;
        this._tokenContractAddress = transfer.tokenContract;
      }
      return;
    }

    const nativeTransfers = transfers.filter(
      (transfer): transfer is NonNullable<typeof transfer> =>
        transfer !== undefined && isNativeToken(transfer.tokenContract)
    );
    if (nativeTransfers.length !== transfers.length) {
      throw new BuildTransactionError('Bulk transactions only support batches of native STRK transfer calls');
    }
    this._recipients = nativeTransfers.map((transfer) => ({ address: transfer.recipient, amount: transfer.amount }));
    this._receiverAddress = undefined;
    this._amount = undefined;
    this._tokenContractAddress = STRK_TOKEN_CONTRACT;
  }

  /** @inheritdoc */
  protected async buildImplementation(): Promise<Transaction> {
    this.validateSender();

    // Build from a local list so that build() never changes the builder state: later edits must still apply.
    const transfers: Array<StarknetTransferRecipient & { tokenContract: string }> =
      this._recipients.length > 0 ? this.bulkTransfers() : [this.singleTransfer()];

    this._calls = transfers.map(
      (transfer): StarknetCall => ({
        contractAddress: transfer.tokenContract,
        entrypoint: 'transfer',
        calldata: this.compileTransferCalldata(transfer.address, transfer.amount),
      })
    );

    return super.buildImplementation();
  }

  private compileTransferCalldata(recipient: string, amount: string): string[] {
    const amountBig = BigInt(amount);
    return [recipient, '0x' + (amountBig & MASK_128).toString(16), '0x' + (amountBig >> 128n).toString(16)];
  }

  private validateRecipients(recipients: StarknetTransferRecipient[]): void {
    if (!recipients || recipients.length === 0) {
      throw new BuildTransactionError('At least one recipient is required');
    }
    for (const recipient of recipients) {
      if (!recipient.address || !utils.isValidAddress(recipient.address)) {
        throw new BuildTransactionError(`Invalid receiver address: ${recipient.address}`);
      }
      parseAmount(recipient.amount);
    }
  }

  private bulkTransfers(): Array<StarknetTransferRecipient & { tokenContract: string }> {
    this.validateRecipients(this._recipients);
    if (!isNativeToken(this._tokenContractAddress)) {
      throw new BuildTransactionError('Bulk transfers only support the native STRK token');
    }
    return this._recipients.map((recipient) => ({ ...recipient, tokenContract: STRK_TOKEN_CONTRACT }));
  }

  private singleTransfer(): StarknetTransferRecipient & { tokenContract: string } {
    if (!this._receiverAddress) {
      throw new BuildTransactionError('Receiver is required');
    }
    if (!this._amount) {
      throw new BuildTransactionError('Amount is required');
    }
    if (!utils.isValidAddress(this._receiverAddress)) {
      throw new BuildTransactionError(`Invalid receiver address: ${this._receiverAddress}`);
    }
    parseAmount(this._amount);
    return { address: this._receiverAddress, amount: this._amount, tokenContract: this._tokenContractAddress };
  }

  private validateSender(): void {
    if (!this._sender) {
      throw new BuildTransactionError('Sender is required');
    }
    if (!utils.isValidAddress(this._sender)) {
      throw new BuildTransactionError(`Invalid sender address: ${this._sender}`);
    }
  }
}
