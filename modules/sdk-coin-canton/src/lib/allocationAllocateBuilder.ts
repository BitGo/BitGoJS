import { InvalidTransactionError, PublicKey, TransactionType } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import { TransactionBuilder } from './transactionBuilder';
import { Transaction } from './transaction/transaction';
import {
  CantonAmount,
  CantonAmountInput,
  CantonAllocationAllocateRequest,
  CantonPrepareCommandResponse,
} from './iface';
import utils from './utils';
import { normalizeCantonAmount } from './amount';

/**
 * Error for an amount that cannot fund an allocation. Zero only becomes valid for a receive-only
 * allocation, so the message names the escape hatch that unlocks it.
 */
const AMOUNT_ERROR_MESSAGE =
  "amount must be a positive number; zero is only allowed for a receive-only allocation, so call allocationRole('receive')";

export class AllocationAllocateBuilder extends TransactionBuilder {
  private _commandId: string;
  private _amount: CantonAmount;
  private _token: string;
  private _operatorId: string;
  private _contractId: string | null | undefined;
  private _tradeId: string;
  private _transferLegId: string;
  private _allocateBefore: string;
  private _settleBefore: string;
  private _receiverPartyId: string;
  private _senderPartyId: string;
  private _comment?: string;
  private _allocationRole: 'send' | 'receive' = 'send';
  private _allocationShape: 'legs' | 'standing' = 'legs';
  private _nextIterationFunding?: Record<string, string>;
  private _admin?: string;
  private _committed?: boolean;
  private _settleAt?: string;
  private _requestedAt?: string;
  private _inputHoldingCids?: string[];

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  initBuilder(tx: Transaction): void {
    super.initBuilder(tx);
    this.setTransactionType();
  }

  get transactionType(): TransactionType {
    return TransactionType.AllocationAllocate;
  }

  setTransactionType(): void {
    this.transaction.transactionType = TransactionType.AllocationAllocate;
  }

  setTransaction(transaction: CantonPrepareCommandResponse): void {
    this.transaction.prepareCommand = transaction;
  }

  /** @inheritDoc */
  addSignature(publicKey: PublicKey, signature: Buffer): void {
    if (!this.transaction) {
      throw new InvalidTransactionError('transaction is empty!');
    }
    this._signatures.push({ publicKey, signature });
    const pubKeyBase64 = utils.getBase64FromHex(publicKey.pub);
    this.transaction.signerFingerprint = utils.getAddressFromPublicKey(pubKeyBase64);
    this.transaction.signatures = signature.toString('base64');
  }

  /**
   * Sets the unique command id for the allocation
   * Also sets the _id of the transaction
   *
   * @param id - A uuid
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  commandId(id: string): this {
    if (!id || !id.trim()) {
      throw new Error('commandId must be a non-empty string');
    }
    this._commandId = id.trim();
    this.transaction.id = id.trim();
    return this;
  }

  /**
   * Sets the role of this allocation. A 'receive' allocation is an unfunded, receive-only V2 allocation
   * (cross-issuer trades): it locks nothing, so its amount is 0. May be called before or after amount().
   * @param role - 'send' (default) or 'receive'
   * @returns The current builder instance for chaining.
   */
  allocationRole(role: 'send' | 'receive'): this {
    if (role !== 'send' && role !== 'receive') {
      throw new Error("allocationRole must be 'send' or 'receive'");
    }
    this._allocationRole = role;
    return this;
  }

  /**
   * Marks this as a standing (Temple ParkedAllocationRequestV2) allocation.
   *
   * A standing allocation has no transfer legs and no counterparty: the user parks funds by locking
   * them per the `nextIterationFunding` map. Call before `amount()` so a zero amount is rejected the
   * same way it is for a send allocation.
   *
   * @param shape - only 'standing' is currently supported
   * @returns The current builder instance for chaining.
   */
  allocationShape(shape: 'standing'): this {
    if (shape !== 'standing') {
      throw new Error("allocationShape must be 'standing'");
    }
    this._allocationShape = shape;
    return this;
  }

  /**
   * Sets the standing allocation's funding map (instrument id -> amount).
   * @param funding - non-empty map of instrument ids to positive amounts
   * @returns The current builder instance for chaining.
   * @throws Error if the map is empty, an instrument id is blank, or an amount is not positive.
   */
  nextIterationFunding(funding: Record<string, string>): this {
    const entries = Object.entries(funding ?? {});
    if (entries.length === 0) {
      throw new Error('nextIterationFunding must be a non-empty map');
    }
    for (const [instrumentId, value] of entries) {
      if (!instrumentId.trim()) {
        throw new Error('nextIterationFunding instrument ids must be non-empty');
      }
      if (!(Number(value) > 0)) {
        throw new Error('nextIterationFunding amounts must be positive');
      }
    }
    this._nextIterationFunding = { ...funding };
    return this;
  }

  /**
   * Sets the instrument admin party for a standing allocation's funding map.
   * @param admin - admin party id
   * @returns The current builder instance for chaining.
   * @throws Error if admin is empty.
   */
  admin(admin: string): this {
    if (!admin || !admin.trim()) {
      throw new Error('admin must be a non-empty string');
    }
    this._admin = admin.trim();
    return this;
  }

  /**
   * Sets whether the standing allocation is committed on creation. Temple parks uncommitted requests.
   * @param committed - committed flag
   * @returns The current builder instance for chaining.
   */
  committed(committed: boolean): this {
    this._committed = committed;
    return this;
  }

  /**
   * Sets the standing allocation's settlement deadline (ISO 8601).
   * @param deadline - settlement deadline
   * @returns The current builder instance for chaining.
   * @throws Error if deadline is empty.
   */
  settleAt(deadline: string): this {
    if (!deadline || !deadline.trim()) {
      throw new Error('settleAt must be a non-empty string');
    }
    this._settleAt = deadline.trim();
    return this;
  }

  /**
   * Sets the standing allocation's request timestamp (ISO 8601).
   * @param requestedAt - request timestamp
   * @returns The current builder instance for chaining.
   * @throws Error if requestedAt is empty.
   */
  requestedAt(requestedAt: string): this {
    if (!requestedAt || !requestedAt.trim()) {
      throw new Error('requestedAt must be a non-empty string');
    }
    this._requestedAt = requestedAt.trim();
    return this;
  }

  /**
   * Sets the holdings the user explicitly selects to fund a standing allocation.
   * @param cids - holding contract ids, or null to let the operator select
   * @returns The current builder instance for chaining.
   * @throws Error if any contract id is empty.
   */
  inputHoldingCids(cids: string[] | null): this {
    if (cids === null) {
      this._inputHoldingCids = undefined;
      return this;
    }
    if (!Array.isArray(cids) || cids.some((cid) => !cid || !cid.trim())) {
      throw new Error('inputHoldingCids must be a list of non-empty contract ids');
    }
    this._inputHoldingCids = [...cids];
    return this;
  }

  /**
   * Sets the allocation amount.
   *
   * Zero is accepted here regardless of the role so that amount() and allocationRole() may be called in
   * either order; a zero amount is only valid for a receive-only allocation, which is enforced when the
   * request object is built. Negative, empty and non-numeric amounts are rejected immediately.
   *
   * @param amount - allocation amount. Use a string or bigint above Number.MAX_SAFE_INTEGER.
   * @returns The current builder instance for chaining.
   * @throws Error if amount is negative, empty or not a number.
   */
  amount(amount: CantonAmountInput): this {
    this._amount = normalizeCantonAmount(amount, AMOUNT_ERROR_MESSAGE, true);
    return this;
  }

  /**
   * Sets the token for the allocation
   * @param token - token identifier
   * @returns The current builder instance for chaining.
   * @throws Error if token is empty.
   */
  token(token: string): this {
    if (!token || !token.trim()) {
      throw new Error('token must be a non-empty string');
    }
    this._token = token.trim();
    return this;
  }

  /**
   * Sets the operator party id
   * @param id - operator party id
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  operatorId(id: string): this {
    if (!id || !id.trim()) {
      throw new Error('operatorId must be a non-empty string');
    }
    this._operatorId = id.trim();
    return this;
  }

  /**
   * Sets the contract id
   * @param id - canton contract id
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  contractId(id: string | null): this {
    if (id !== null && (!id || !id.trim())) {
      throw new Error('contractId must be a non-empty string');
    }
    this._contractId = id === null ? null : id.trim();
    return this;
  }

  /**
   * Sets the trade id
   * @param id - trade id
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  tradeId(id: string): this {
    if (!id || !id.trim()) {
      throw new Error('tradeId must be a non-empty string');
    }
    this._tradeId = id.trim();
    return this;
  }

  /**
   * Sets the transfer leg id (e.g. `${tradeId}-security-leg` or `${tradeId}-cash-leg`)
   * @param id - transfer leg id
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  transferLegId(id: string): this {
    if (!id || !id.trim()) {
      throw new Error('transferLegId must be a non-empty string');
    }
    this._transferLegId = id.trim();
    return this;
  }

  /**
   * Sets the allocate-before deadline (ISO 8601)
   * @param deadline - allocation deadline
   * @returns The current builder instance for chaining.
   * @throws Error if deadline is empty.
   */
  allocateBefore(deadline: string): this {
    if (!deadline || !deadline.trim()) {
      throw new Error('allocateBefore must be a non-empty string');
    }
    this._allocateBefore = deadline.trim();
    return this;
  }

  /**
   * Sets the settle-before deadline (ISO 8601)
   * @param deadline - settlement deadline
   * @returns The current builder instance for chaining.
   * @throws Error if deadline is empty.
   */
  settleBefore(deadline: string): this {
    if (!deadline || !deadline.trim()) {
      throw new Error('settleBefore must be a non-empty string');
    }
    this._settleBefore = deadline.trim();
    return this;
  }

  /**
   * Sets the sender party id
   * @param id - sender party id
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  senderPartyId(id: string): this {
    if (!id || !id.trim()) {
      throw new Error('senderPartyId must be a non-empty string');
    }
    this._senderPartyId = id.trim();
    return this;
  }

  /**
   * Sets the receiver party id
   * @param id - receiver party id
   * @returns The current builder instance for chaining.
   * @throws Error if id is empty.
   */
  receiverPartyId(id: string): this {
    if (!id || !id.trim()) {
      throw new Error('receiverPartyId must be a non-empty string');
    }
    this._receiverPartyId = id.trim();
    return this;
  }

  /**
   * Sets the optional comment
   * @param comment - free-form comment
   * @returns The current builder instance for chaining.
   */
  comment(comment: string): this {
    this._comment = comment;
    return this;
  }

  /**
   * Builds and returns the CantonAllocationAllocateRequest object from the builder's internal state.
   *
   * @returns {CantonAllocationAllocateRequest} - A fully constructed and validated request object.
   * @throws {Error} If any required field is missing or fails validation.
   */
  toRequestObject(): CantonAllocationAllocateRequest {
    this.validate();
    if (this._allocationShape === 'standing') {
      const standing: CantonAllocationAllocateRequest = {
        commandId: this._commandId,
        amount: this._amount,
        token: this._token,
        operatorId: this._operatorId,
        ...(this._contractId !== null && this._contractId !== undefined && { contractId: this._contractId }),
        tradeId: this._tradeId,
        senderPartyId: this._senderPartyId,
        allocationShape: 'standing',
        nextIterationFunding: this._nextIterationFunding as Record<string, string>,
      };
      if (this._admin !== undefined) standing.admin = this._admin;
      if (this._committed !== undefined) standing.committed = this._committed;
      if (this._settleAt !== undefined) standing.settleAt = this._settleAt;
      if (this._requestedAt !== undefined) standing.requestedAt = this._requestedAt;
      if (this._inputHoldingCids !== undefined) standing.inputHoldingCids = this._inputHoldingCids;
      if (this._comment !== undefined) standing.comment = this._comment;
      return standing;
    }
    const result: CantonAllocationAllocateRequest = {
      commandId: this._commandId,
      amount: this._amount,
      token: this._token,
      operatorId: this._operatorId,
      ...(this._contractId !== null && this._contractId !== undefined && { contractId: this._contractId }),
      tradeId: this._tradeId,
      transferLegId: this._transferLegId,
      allocateBefore: this._allocateBefore,
      settleBefore: this._settleBefore,
      receiverPartyId: this._receiverPartyId,
      senderPartyId: this._senderPartyId,
    };
    if (this._comment !== undefined) {
      result.comment = this._comment;
    }
    if (this._allocationRole === 'receive') {
      result.allocationRole = 'receive';
    }
    return result;
  }

  /**
   * Validates the internal state of the builder before building the request object.
   *
   * @private
   * @throws {Error} If any required field is missing.
   */
  private validate(): void {
    if (!this._commandId) throw new Error('commandId is missing');
    if (this._amount === undefined || this._amount === null) throw new Error('amount is missing');
    if (this._allocationRole === 'send' && !Number(this._amount)) throw new Error(AMOUNT_ERROR_MESSAGE);
    if (!this._token) throw new Error('token is missing');
    if (!this._operatorId) throw new Error('operatorId is missing');
    if (this._contractId === undefined) throw new Error('contractId is missing');
    if (!this._tradeId) throw new Error('tradeId is missing');
    if (!this._senderPartyId) throw new Error('senderPartyId is missing');
    if (this._allocationShape === 'standing') {
      // A standing allocation has no transfer legs and no counterparty: the funding map replaces them.
      if (!this._nextIterationFunding) throw new Error('nextIterationFunding is missing');
      return;
    }
    if (!this._transferLegId) throw new Error('transferLegId is missing');
    if (!this._allocateBefore) throw new Error('allocateBefore is missing');
    if (!this._settleBefore) throw new Error('settleBefore is missing');
    if (!this._receiverPartyId) throw new Error('receiverPartyId is missing');
  }
}
