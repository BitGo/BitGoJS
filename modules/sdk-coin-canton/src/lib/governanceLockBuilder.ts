import { InvalidTransactionError, PublicKey, TransactionType } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { CIP_0127_LOCK_MANAGER_PARTY } from './governanceLock';
import { CantonPrepareCommandResponse, CantonTransferRequest } from './iface';
import { TransactionBuilder } from './transactionBuilder';
import { Transaction } from './transaction/transaction';
import utils from './utils';

export interface CantonGovernanceLockRequest extends CantonTransferRequest {
  receiverPartyId: typeof CIP_0127_LOCK_MANAGER_PARTY;
  amount: string;
  sendViaOneStep: false;
  memoId: string;
  isGovernanceLock: true;
  sequenceId?: string;
}

/**
 * Base for the CIP-0127 lock-manager builders. Each one turns a typed public-types intent into the TSv1
 * transfer request sent to the lock manager: it fixes the receiver, derives the canonical memo itself and
 * never accepts a caller-supplied one. Input holdings are not selected here; the backend fills them, as
 * for a normal transfer.
 */
export abstract class GovernanceLockBuilder<TIntent extends { sequenceId?: string }> extends TransactionBuilder {
  private _commandId?: string;
  private _senderId?: string;
  private _expiryEpoch?: number;
  private _intent?: TIntent;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  /** Decodes and validates the untrusted intent input. */
  protected abstract decodeIntent(input: unknown): TIntent;

  /** The TSv1 transfer amount, in Canton base units (`1 CC = 10^10`). */
  protected abstract transferAmount(intent: TIntent): string;

  /** The canonical CIP-0127 memo for the intent. */
  protected abstract memo(intent: TIntent): string;

  initBuilder(tx: Transaction): void {
    super.initBuilder(tx);
    this.setTransactionType();
  }

  get transactionType(): TransactionType {
    return TransactionType.Send;
  }

  setTransactionType(): void {
    this.transaction.transactionType = TransactionType.Send;
  }

  setTransaction(transaction: CantonPrepareCommandResponse): void {
    this.transaction.prepareCommand = transaction;
  }

  addSignature(publicKey: PublicKey, signature: Buffer): void {
    if (!this.transaction) throw new InvalidTransactionError('transaction is empty!');
    this._signatures.push({ publicKey, signature });
    const pubKeyBase64 = utils.getBase64FromHex(publicKey.pub);
    this.transaction.signerFingerprint = utils.getAddressFromPublicKey(pubKeyBase64);
    this.transaction.signatures = signature.toString('base64');
  }

  commandId(id: string): this {
    if (!id || !id.trim()) throw new Error('commandId must be a non-empty string');
    this._commandId = id.trim();
    this.transaction.id = this._commandId;
    return this;
  }

  senderId(id: string): this {
    if (!id || !utils.isValidAddress(id.trim())) throw new Error('senderId must be a valid Canton party id');
    this._senderId = id.trim();
    return this;
  }

  expiryEpoch(epoch: number): this {
    if (!Number.isSafeInteger(epoch) || epoch <= 0) throw new Error('expiryEpoch must be a positive integer');
    this._expiryEpoch = epoch;
    return this;
  }

  /** Sets the intent. The input is decoded with the public-types codec, which rejects a caller-supplied memo. */
  intent(input: unknown): this {
    this._intent = this.decodeIntent(input);
    return this;
  }

  toRequestObject(): CantonGovernanceLockRequest {
    const intent = this._intent;
    if (!intent) throw new Error('intent is missing');
    if (!this._commandId) throw new Error('commandId is missing');
    if (!this._senderId) throw new Error('senderId is missing');
    if (this._expiryEpoch === undefined) throw new Error('expiryEpoch is missing');
    return {
      commandId: this._commandId,
      senderPartyId: this._senderId,
      receiverPartyId: CIP_0127_LOCK_MANAGER_PARTY,
      amount: this.transferAmount(intent),
      expiryEpoch: this._expiryEpoch,
      sendViaOneStep: false,
      memoId: this.memo(intent),
      isGovernanceLock: true,
      ...(intent.sequenceId !== undefined && { sequenceId: intent.sequenceId }),
    };
  }
}
