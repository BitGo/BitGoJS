import { CantonGovernanceLockCreateIntent } from '@bitgo/public-types';
import { InvalidTransactionError, PublicKey, TransactionType } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import {
  buildCantonGovernanceLockCreateMemo,
  CantonGovernanceLockCreateValidationOptions,
  CIP_0127_LOCK_MANAGER_PARTY,
  parseCantonGovernanceLockCreateIntent,
} from './governanceLock';
import { CantonPrepareCommandResponse, CantonTransferRequest } from './iface';
import { TransactionBuilder } from './transactionBuilder';
import { Transaction } from './transaction/transaction';
import utils from './utils';

export interface CantonGovernanceLockCreateRequest extends CantonTransferRequest {
  receiverPartyId: typeof CIP_0127_LOCK_MANAGER_PARTY;
  amount: string;
  sendViaOneStep: false;
  memoId: string;
  isGovernanceLock: true;
  sequenceId?: string;
}

/**
 * Builds the CIP-0127 create-lock (initial lock, top-up, or explicit zero-value merge) TSv1 request.
 * Input holdings are not selected here: the backend fills them, as for a normal transfer. A zero `amount`
 * (only valid with `merge: true`) tells the backend to select none.
 */
export class GovernanceLockCreateBuilder extends TransactionBuilder {
  private _commandId?: string;
  private _senderId?: string;
  private _expiryEpoch?: number;
  private _intent?: CantonGovernanceLockCreateIntent;

  constructor(
    _coinConfig: Readonly<CoinConfig>,
    private readonly _validationOptions: CantonGovernanceLockCreateValidationOptions = {}
  ) {
    super(_coinConfig);
  }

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

  /**
   * Sets the `cantonGovernanceLockCreate` intent. The input is decoded with the public-types codec, so
   * `amount = 0` without `merge: true` and a caller-supplied protocol memo are rejected.
   */
  intent(input: unknown): this {
    this._intent = parseCantonGovernanceLockCreateIntent(input, this._validationOptions);
    return this;
  }

  toRequestObject(): CantonGovernanceLockCreateRequest {
    const intent = this._intent;
    if (!intent) throw new Error('intent is missing');
    if (!this._commandId) throw new Error('commandId is missing');
    if (!this._senderId) throw new Error('senderId is missing');
    if (this._expiryEpoch === undefined) throw new Error('expiryEpoch is missing');
    return {
      commandId: this._commandId,
      senderPartyId: this._senderId,
      receiverPartyId: CIP_0127_LOCK_MANAGER_PARTY,
      amount: intent.amount,
      expiryEpoch: this._expiryEpoch,
      sendViaOneStep: false,
      memoId: buildCantonGovernanceLockCreateMemo(intent),
      isGovernanceLock: true,
      ...(intent.sequenceId !== undefined && { sequenceId: intent.sequenceId }),
    };
  }
}
