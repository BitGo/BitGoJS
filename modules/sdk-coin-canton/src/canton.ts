import {
  AuditDecryptedKeyParams,
  BaseCoin,
  BaseTransaction,
  BitGoBase,
  CantonCommand,
  CantonCommandParams,
  CantonCreateCommand,
  CantonExerciseCommand,
  EDDSAMethods,
  extractCommonKeychain,
  InvalidAddressError,
  InvalidTransactionError,
  KeyPair,
  NoRecipientIntentSpec,
  MPCAlgorithm,
  MultisigType,
  multisigTypes,
  ParsedTransaction,
  ParseTransactionOptions,
  PopulatedIntent,
  PrebuildTransactionWithIntentOptions,
  SignedTransaction,
  SignTransactionOptions,
  TokenEnablementConfig,
  TransactionExplanation as BaseTransactionExplanation,
  TransactionParams,
  TransactionType,
  TssVerifyAddressOptions,
  verifyNoRecipientIntent,
  VerifyTransactionOptions,
} from '@bitgo/sdk-core';
import { auditEddsaPrivateKey } from '@bitgo/sdk-lib-mpc';
import BigNumber from 'bignumber.js';
import { BaseCoin as StaticsBaseCoin, coins } from '@bitgo/statics';
import { TransactionBuilderFactory } from './lib';
import { KeyPair as CantonKeyPair } from './lib/keyPair';
import { BroadridgeCommandParams, CantonCommandKind, TxData } from './lib/iface';
import { broadridgeDescriptorFromCommand, parseBroadridgeSettlementAuthorization } from './lib/broadridge';
import { Transaction } from './lib/transaction/transaction';
import {
  CANTON_GOVERNANCE_LOCK_INTENT_TYPES,
  CIP_0127_LOCK_MANAGER_PARTY,
  CantonGovernanceLockTxParams,
  expectedGovernanceLockTransfer,
  governanceLockIntentFromTxParams,
} from './lib/governanceLock';
import utils from './lib/utils';

export interface TransactionExplanation extends BaseTransactionExplanation {
  type: TransactionType;
}

export interface ExplainTransactionOptions {
  txHex: string;
}

export interface CantonTransactionParams extends TransactionParams, CantonGovernanceLockTxParams {
  cantonCommandParams?: CantonCommandParams;
  broadridgeCommandParams?: BroadridgeCommandParams;
  executorPartyId?: string;
}

/**
 * Decoded types with no recipient to compare. Each must carry a registered validator (getNoRecipientIntentValidators)
 * even when txParams.type is absent, so a prebuild cannot sign unreviewed by omitting the type.
 */
const NO_RECIPIENT_DECODED_TX_TYPES = new Set<TransactionType>([
  TransactionType.WalletInitialization,
  TransactionType.TransferAccept,
  TransactionType.TransferReject,
  TransactionType.TransferAcknowledge,
  TransactionType.TransferOfferWithdrawn,
  TransactionType.CosignDelegationAccept,
  TransactionType.CosignDelegationProposal,
  TransactionType.AllocationAllocate,
  TransactionType.AllocationRequest,
  TransactionType.AllocationReject,
  TransactionType.EndInvestorOnboardingOffer,
  TransactionType.AllocationAllocateWithdrawn,
]);

/** Intent identifiers the no-recipient validators re-check on the signing path (propagated by resolveEffectiveTxParams). */
type CantonIntentField =
  | 'txRequestId'
  | 'transferOfferId'
  | 'endInvestorPartyId'
  | 'reason'
  | 'operator'
  | 'provider'
  | 'compliance'
  | 'registrar'
  | 'clientOnboarder';

/** Allocation intent fields wallet platform persists on an allocationRequest / allocationAllocate intent. */
type CantonAllocationIntentField =
  | 'updateId'
  | 'contractId'
  | 'tradeId'
  | 'transferLegId'
  | 'senderPartyId'
  | 'receiverPartyId'
  | 'amount'
  | 'interfaceVersion';

/** The DTCC party IDs a cantonParticipantOnboardingRequest intent carries into the IMS build. */
const PARTICIPANT_ONBOARDING_REQUEST_FIELDS = [
  'operator',
  'provider',
  'compliance',
  'registrar',
  'clientOnboarder',
] as const satisfies readonly CantonIntentField[];

export class Canton extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;

  protected constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Canton(bitgo, staticsCoin);
  }

  private getBuilder(): TransactionBuilderFactory {
    return new TransactionBuilderFactory(coins.get(this.getChain()));
  }

  /** @inheritDoc */
  public getBaseFactor(): number {
    return 1e10;
  }

  /** @inheritDoc */
  public getChain(): string {
    return 'canton';
  }

  /** @inheritDoc */
  public getFamily(): string {
    return 'canton';
  }

  /** @inheritDoc */
  public getFullName(): string {
    return 'Canton';
  }

  /** @inheritDoc */
  supportsTss(): boolean {
    return true;
  }

  /** @inheritDoc */
  supportsMessageSigning(): boolean {
    return true;
  }

  /** inherited doc */
  getDefaultMultisigType(): MultisigType {
    return multisigTypes.tss;
  }

  /** inherited doc */
  requiresWalletInitializationTransaction(): boolean {
    return true;
  }

  getMPCAlgorithm(): MPCAlgorithm {
    return 'eddsa';
  }

  /** @inheritDoc */
  async verifyTransaction(params: VerifyTransactionOptions): Promise<boolean> {
    const coinConfig = coins.get(this.getChain());
    const { txPrebuild: txPrebuild, txParams } = params;
    const rawTx = txPrebuild.txHex;
    if (!rawTx) {
      throw new Error('missing required tx prebuild property txHex');
    }
    const txBuilder = new TransactionBuilderFactory(coinConfig).from(rawTx);
    const transaction = txBuilder.transaction;
    const explainedTx = transaction.explainTransaction();
    const broadridgeParams = (txParams as CantonTransactionParams).broadridgeCommandParams;
    if (broadridgeParams) {
      return this.verifyBroadridgeCommandTransaction(transaction, broadridgeParams);
    }
    if (txParams.type === 'cantonBroadridgeStandingDelegation') {
      const executorPartyId = (txParams as CantonTransactionParams).executorPartyId;
      if (!executorPartyId) {
        throw new Error('cantonBroadridgeStandingDelegation verifyTransaction: missing executorPartyId');
      }
      return this.verifyBroadridgeStandingDelegationTransaction(transaction, executorPartyId);
    }
    if (txParams.cantonGovernanceLockIntent || CANTON_GOVERNANCE_LOCK_INTENT_TYPES.includes(txParams.type ?? '')) {
      // The persisted intent is only on txParams for signing paths; right after a prebuild only the caller's own
      // lock params are available, so the prebuilt transaction is checked against those.
      const intent =
        txParams.cantonGovernanceLockIntent ?? governanceLockIntentFromTxParams(txParams as CantonTransactionParams);
      return this.verifyGovernanceLockTransaction(transaction, intent, params.wallet);
    }
    // A declared no-recipient intent must be registered and a decoded no-recipient type must be checked, even when
    // txParams.type is absent — otherwise a prebuild could omit the type and sign unreviewed.
    const noRecipientValidators = this.getNoRecipientIntentValidators();
    const hasRegisteredNoRecipientValidator =
      typeof txParams.type === 'string' && Object.prototype.hasOwnProperty.call(noRecipientValidators, txParams.type);
    if (hasRegisteredNoRecipientValidator || NO_RECIPIENT_DECODED_TX_TYPES.has(transaction.type)) {
      verifyNoRecipientIntent(
        noRecipientValidators,
        txParams,
        { explainedTx, transaction },
        TransactionType[transaction.type]
      );
    }
    // A registered no-recipient intent is fully verified by its table entry: the decoded type is bound to the declared
    // intent type and the intent identifiers are re-checked. IMS-prepared intents (the onboarding accept/reject/cancel,
    // offboarding and the participant onboarding request) decode as CantonCommand but never carry cantonCommandParams —
    // wallet platform builds the command server-side — so they stop here instead of falling through to the CantonCommand
    // case, which requires those params. The explicit `cantonCommand` intent is the flow that genuinely carries them, so
    // it keeps the deep command verification below.
    if (hasRegisteredNoRecipientValidator && txParams.type !== 'cantonCommand') {
      return true;
    }
    switch (transaction.type) {
      case TransactionType.WalletInitialization:
      case TransactionType.TransferAccept:
      case TransactionType.TransferReject:
      case TransactionType.TransferAcknowledge:
      case TransactionType.TransferOfferWithdrawn:
      case TransactionType.CosignDelegationAccept:
      case TransactionType.CosignDelegationProposal:
      case TransactionType.AllocationAllocate:
      case TransactionType.AllocationRequest:
      case TransactionType.AllocationReject:
      case TransactionType.EndInvestorOnboardingOffer:
      case TransactionType.AllocationAllocateWithdrawn:
        // There is no recipient info to verify for these transaction types, so always return true.
        return true;
      case TransactionType.CantonCommand:
        return this.verifyCantonCommandTransaction(
          transaction,
          (txParams as CantonTransactionParams).cantonCommandParams
        );
      case TransactionType.OneStepPreApproval:
        // Canton is always a TSS wallet. The SDK's buildTokenEnablements passes enableTokens
        // through unchanged for TSS wallets (no conversion to recipients), so txParams.enableTokens
        // is the only source of user intent here.
        //
        // Receiver validation: the receiver of a OneStepPreApproval is always the wallet's root address.
        // We use enableToken.address if explicitly provided, otherwise fall back to
        // wallet.coinSpecific().rootAddress (the Canton party ID stored at wallet creation time).
        // Token name validation: checked when the token is resolvable from statics.
        if (
          txParams.type === 'enabletoken' &&
          txParams.enableTokens !== undefined &&
          txParams.enableTokens.length > 0
        ) {
          const txData = transaction.toJson() as TxData;
          const enableToken = txParams.enableTokens[0];
          const walletRootAddress = params.wallet?.coinSpecific?.()?.rootAddress;
          const expectedReceiver = enableToken.address ?? walletRootAddress;
          if (expectedReceiver) {
            // Strip ?memoId suffix if present in the stored address
            const [expectedReceiverBase] = expectedReceiver.split('?memoId=');
            if (txData.receiver !== expectedReceiverBase) {
              throw new Error(
                `OneStepPreApproval receiver mismatch: expected '${expectedReceiverBase}', got '${txData.receiver}'`
              );
            }
          }
          if (txData.token !== undefined && txData.token !== enableToken.name) {
            throw new Error(
              `OneStepPreApproval token name mismatch: expected '${enableToken.name}', got '${txData.token}'`
            );
          }
        }
        return true;
      case TransactionType.TransferPreapprovalCancel:
        // Mirrors OneStepPreApproval's receiver/token validation above, opposite direction.
        // The cancel is self-service (the wallet's own party exercises the choice on its own
        // TransferPreapproval), so sender === receiver on the parsed transaction; both must match
        // the wallet's rootAddress (or the explicit enableToken.address, if provided).
        if (
          txParams.type === 'disabletoken' &&
          txParams.enableTokens !== undefined &&
          txParams.enableTokens.length > 0
        ) {
          const txData = transaction.toJson() as TxData;
          const disableToken = txParams.enableTokens[0];
          const walletRootAddress = params.wallet?.coinSpecific?.()?.rootAddress;
          const expectedParty = disableToken.address ?? walletRootAddress;
          if (expectedParty) {
            const [expectedPartyBase] = expectedParty.split('?memoId=');
            if (txData.receiver !== expectedPartyBase) {
              throw new Error(
                `TransferPreapprovalCancel receiver mismatch: expected '${expectedPartyBase}', got '${txData.receiver}'`
              );
            }
          }
          if (txData.token !== undefined && txData.token !== disableToken.name) {
            throw new Error(
              `TransferPreapprovalCancel token name mismatch: expected '${disableToken.name}', got '${txData.token}'`
            );
          }
        }
        return true;
      case TransactionType.Send:
        if (txParams.numberOfSplits !== undefined && txParams.numberOfSplits > 1) {
          return this.verifySplitTransaction(transaction, txParams, params.wallet);
        }
        if (txParams.recipients !== undefined) {
          const filteredRecipients = txParams.recipients?.map((recipient) => {
            const { address, amount, tokenName } = recipient;
            if (!address) {
              throw new Error('Recipient address is required to verify a Canton transfer');
            }
            const [addressPart, memoId] = address.split('?memoId=');
            return {
              address: addressPart,
              amount,
              ...(memoId && { memo: memoId }),
              ...(tokenName && { tokenName }),
            };
          });
          const filteredOutputs = explainedTx.outputs?.map((output) => {
            const { address, amount, tokenName, memo } = output;
            return {
              address,
              amount,
              ...(memo && { memo }),
              ...(tokenName && { tokenName }),
            };
          });
          if (JSON.stringify(filteredRecipients) !== JSON.stringify(filteredOutputs)) {
            throw new Error('Tx outputs do not match with expected txParams recipients');
          }
        }
        return true;
      default: {
        throw new Error(`unknown transaction type, ${transaction.type}`);
      }
    }
  }
  /**
   * No-recipient intent validators keyed by declared intent type: each binds the intent to the decoded types it may
   * produce and re-checks the intent identifiers the build path requires. Unlisted types are rejected.
   */
  getNoRecipientIntentValidators(): Record<string, NoRecipientIntentSpec> {
    return {
      createAccount: {
        expectedDecodedTypes: [TransactionType[TransactionType.WalletInitialization]],
      },
      transferAccept: {
        expectedDecodedTypes: [TransactionType[TransactionType.TransferAccept]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'transferAccept');
          this.assertOptionalIntentFieldIfPresent(txParams, 'transferOfferId', 'transferAccept');
        },
      },
      transferReject: {
        expectedDecodedTypes: [TransactionType[TransactionType.TransferReject]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'transferReject');
          this.assertOptionalIntentFieldIfPresent(txParams, 'transferOfferId', 'transferReject');
        },
      },
      transferOfferWithdrawn: {
        expectedDecodedTypes: [TransactionType[TransactionType.TransferOfferWithdrawn]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'transferOfferId', 'transferOfferWithdrawn');
        },
      },
      allocationOfferWithdrawn: {
        expectedDecodedTypes: [TransactionType[TransactionType.AllocationAllocateWithdrawn]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'transferOfferId', 'allocationOfferWithdrawn');
        },
      },
      transferAcknowledge: {
        expectedDecodedTypes: [TransactionType[TransactionType.TransferAcknowledge]],
      },
      cosignDelegationProposal: {
        expectedDecodedTypes: [TransactionType[TransactionType.CosignDelegationProposal]],
      },
      cosignDelegationAccept: {
        expectedDecodedTypes: [TransactionType[TransactionType.CosignDelegationAccept]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'cosignDelegationAccept');
        },
      },
      allocationRequest: {
        // Internal/dummy txRequest surfacing DvP trade details; it carries no txRequestId to re-check. Wallet platform
        // records the requested trade on the transaction, so the intent is bound field by field to it instead.
        expectedDecodedTypes: [TransactionType[TransactionType.AllocationRequest]],
        verifyIntentFields: (context, txParams) => {
          this.verifyAllocationRequestIntent(context, txParams);
        },
      },
      allocationAllocate: {
        expectedDecodedTypes: [TransactionType[TransactionType.AllocationAllocate]],
        verifyIntentFields: (context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'allocationAllocate');
          this.verifyAllocationAllocateIntent(context, txParams);
        },
      },
      allocationReject: {
        expectedDecodedTypes: [TransactionType[TransactionType.AllocationReject]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'allocationReject');
        },
      },
      cantonEndInvestorOnboardingOffer: {
        // Indexer flow: EndInvestorOnboardingOfferBuilder records the on-chain offer locally.
        // Participant API flow: wallet platform wraps the IMS-prepared ParticipantService request in the
        // CantonCommandBuilder, so the prebuild decodes as CantonCommand and the intent carries only
        // endInvestorPartyId (no cantonCommandParams).
        expectedDecodedTypes: [
          TransactionType[TransactionType.EndInvestorOnboardingOffer],
          TransactionType[TransactionType.CantonCommand],
        ],
        verifyIntentFields: (context, txParams) => {
          const endInvestorPartyId = this.assertIntentField(
            txParams,
            'endInvestorPartyId',
            'cantonEndInvestorOnboardingOffer'
          );
          const { transaction } = this.extractNoRecipientVerifyContext(context);
          if (transaction.type !== TransactionType.EndInvestorOnboardingOffer) {
            // The participant API command is IMS-prepared: its Daml argument layout is the ledger template's, not a
            // shape this SDK knows, so the intent field is checked for presence rather than matched against it.
            return;
          }
          const recordedEndInvestorPartyId = transaction.toJson().endInvestorOnboardingOfferData?.endInvestorPartyId;
          if (recordedEndInvestorPartyId !== endInvestorPartyId) {
            throw new InvalidTransactionError(
              `Canton cantonEndInvestorOnboardingOffer intent endInvestorPartyId '${endInvestorPartyId}' does not match the recorded offer party '${
                recordedEndInvestorPartyId ?? ''
              }'`
            );
          }
        },
      },
      cantonParticipantOnboardingRequest: {
        // Wallet platform forwards these five DTCC party IDs verbatim to IMS (participantPartyId is derived from the
        // wallet root, never from the intent) and the prepared command decodes as CantonCommand. No cantonCommandParams
        // are persisted, so this entry is the binding: every party ID the build consumed must be present.
        expectedDecodedTypes: [TransactionType[TransactionType.CantonCommand]],
        verifyIntentFields: (_context, txParams) => {
          for (const field of PARTICIPANT_ONBOARDING_REQUEST_FIELDS) {
            this.assertIntentField(txParams, field, 'cantonParticipantOnboardingRequest');
          }
        },
      },
      cantonEndInvestorOnboardingAccept: {
        expectedDecodedTypes: [TransactionType[TransactionType.CantonCommand]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'cantonEndInvestorOnboardingAccept');
        },
      },
      cantonEndInvestorOnboardingReject: {
        expectedDecodedTypes: [TransactionType[TransactionType.CantonCommand]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'cantonEndInvestorOnboardingReject');
          this.assertIntentField(txParams, 'reason', 'cantonEndInvestorOnboardingReject');
        },
      },
      cantonEndInvestorOnboardingCancel: {
        expectedDecodedTypes: [TransactionType[TransactionType.CantonCommand]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'txRequestId', 'cantonEndInvestorOnboardingCancel');
        },
      },
      cantonEndInvestorOffboarding: {
        expectedDecodedTypes: [TransactionType[TransactionType.CantonCommand]],
        verifyIntentFields: (_context, txParams) => {
          this.assertIntentField(txParams, 'endInvestorPartyId', 'cantonEndInvestorOffboarding');
        },
      },
      cantonCommand: {
        // The command itself is checked by verifyCantonCommandTransaction, which fails closed without params.
        expectedDecodedTypes: [TransactionType[TransactionType.CantonCommand]],
      },
    };
  }

  /** Context handed to the validators: the decoded transaction the intent fields are bound against. */
  private extractNoRecipientVerifyContext(context: unknown): { transaction: Transaction } {
    const transaction = (context as { transaction?: unknown } | undefined)?.transaction;
    if (!(transaction instanceof Transaction)) {
      throw new InvalidTransactionError('Canton no-recipient intent verification is missing the decoded transaction');
    }
    return { transaction };
  }

  /** Fails closed unless the propagated no-recipient intent field is a non-empty string; returns it. */
  private assertIntentField(txParams: TransactionParams, field: CantonIntentField, intentType: string): string {
    const value = txParams[field];
    if (typeof value !== 'string' || value === '') {
      throw new InvalidTransactionError(`Canton ${intentType} intent is missing ${field}`);
    }
    return value;
  }

  /**
   * Binds a recorded allocation request to the intent it was built from: the request identity (update, settlement
   * contract, trade and leg) and the leg's counterparty and amount. The decoded side decides which bindings apply —
   * a standing (legless) request records no counterparty, leg or leg amount — while any value the decoded request
   * carries has to be named by the intent, otherwise the sign cannot be bound to the trade and is rejected.
   */
  private verifyAllocationRequestIntent(context: unknown, txParams: TransactionParams): void {
    const intent = this.allocationIntentFields(txParams, 'allocationRequest');
    const { transaction } = this.extractNoRecipientVerifyContext(context);
    const recorded = transaction.toJson().allocationRequestData;
    if (!recorded) {
      throw new InvalidTransactionError(
        'Canton allocationRequest intent is missing the recorded allocation request it was built from'
      );
    }
    for (const field of [
      'updateId',
      'contractId',
      'tradeId',
      'transferLegId',
      'senderPartyId',
      'receiverPartyId',
      'amount',
    ] as const) {
      const recordedValue = recorded[field];
      this.assertAllocationFieldBound(
        intent,
        field,
        typeof recordedValue === 'string' ? recordedValue : undefined,
        'allocationRequest'
      );
    }
  }

  /**
   * Binds the decoded allocation (the transfer leg the signer is asked to allocate) to the intent: the leg's sender
   * and receiver must be the parties wallet platform named, and the allocated quantity must be the one the user
   * requested.
   */
  private verifyAllocationAllocateIntent(context: unknown, txParams: TransactionParams): void {
    const intent = this.allocationIntentFields(txParams, 'allocationAllocate');
    const { transaction } = this.extractNoRecipientVerifyContext(context);
    const decoded = transaction.toJson();
    this.assertAllocationFieldBound(intent, 'senderPartyId', decoded.sender, 'allocationAllocate');
    this.assertAllocationFieldBound(intent, 'receiverPartyId', decoded.receiver, 'allocationAllocate');
    this.assertAllocationAmountBound(intent, decoded.amount, 'allocationAllocate');
  }

  /**
   * The allocation trade fields wallet platform persists on an allocationRequest / allocationAllocate intent. The
   * signing path resolves them from the stored intent (resolveEffectiveTxParams); a sign that carries none cannot be
   * bound to the trade and fails closed.
   */
  private allocationIntentFields(txParams: TransactionParams, intentType: string): Record<string, unknown> {
    const intent = txParams.cantonAllocationIntent;
    if (typeof intent !== 'object' || intent === null) {
      throw new InvalidTransactionError(`Canton ${intentType} intent is missing the allocation trade fields`);
    }
    return intent as Record<string, unknown>;
  }

  /** The intent's value for an allocation field, when it carries a non-empty string. */
  private allocationIntentField(
    intent: Record<string, unknown>,
    field: CantonAllocationIntentField
  ): string | undefined {
    const value = intent[field];
    return typeof value === 'string' && value !== '' ? value : undefined;
  }

  /** Fails closed unless the intent names the value the decoded allocation recorded for the same field. */
  private assertAllocationFieldBound(
    intent: Record<string, unknown>,
    field: CantonAllocationIntentField,
    recorded: string | undefined,
    intentType: string
  ): void {
    if (recorded === undefined || recorded === '') {
      // The decoded allocation does not carry this field (standing request, receive-only allocation).
      return;
    }
    const intentValue = this.allocationIntentField(intent, field);
    if (intentValue === undefined) {
      throw new InvalidTransactionError(`Canton ${intentType} intent is missing ${field}`);
    }
    if (intentValue !== recorded) {
      throw new InvalidTransactionError(
        `Canton ${intentType} intent ${field} '${intentValue}' does not match the decoded allocation ${field} '${recorded}'`
      );
    }
  }

  /**
   * Binds the allocated quantity. A V1 allocation executes exactly the leg amount the intent carries, while a V2
   * allocation can fund several transfer legs in one command: the decoded transaction reports the first leg (the same
   * single leg explainTransaction shows) and the intent authorises their sum. A V2 receive-only allocation allocates
   * nothing from this wallet, so it carries a zero amount while the decoded leg reports what arrives.
   */
  private assertAllocationAmountBound(
    intent: Record<string, unknown>,
    recorded: string | undefined,
    intentType: string
  ): void {
    if (recorded === undefined || recorded === '') {
      return;
    }
    const intentAmount = this.allocationIntentField(intent, 'amount');
    if (intentAmount === undefined) {
      throw new InvalidTransactionError(`Canton ${intentType} intent is missing amount`);
    }
    if (intentAmount === recorded) {
      return;
    }
    const isV2Allocation = this.allocationIntentField(intent, 'interfaceVersion') === 'v2' || intent.v2 !== undefined;
    if (isV2Allocation) {
      // A receive-only allocation allocates nothing from this wallet, so its leg amount is not this wallet's quantity.
      if (intentAmount === '0') {
        return;
      }
      if (!new BigNumber(recorded).isGreaterThan(intentAmount)) {
        return;
      }
    }
    throw new InvalidTransactionError(
      `Canton ${intentType} intent amount '${intentAmount}' does not match the decoded allocation amount '${recorded}'`
    );
  }

  /** Fails closed when an optional intent field is present but not a non-empty string. */
  private assertOptionalIntentFieldIfPresent(
    txParams: TransactionParams,
    field: CantonIntentField,
    intentType: string
  ): void {
    if (txParams[field] !== undefined) {
      this.assertIntentField(txParams, field, intentType);
    }
  }

  /**
   * Verifies a CIP-0127 lock-manager prepared transaction against the typed intent. The expected amount and
   * memo are re-derived from the intent and compared exactly; the memo is never split on `?memoId=`.
   */
  private verifyGovernanceLockTransaction(
    transaction: BaseTransaction,
    intentInput: unknown,
    wallet: VerifyTransactionOptions['wallet']
  ): boolean {
    const fail = (reason: string): never => {
      throw new Error(`CIP-0127 governance lock verifyTransaction: ${reason}`);
    };
    if (!intentInput) return fail('missing cantonGovernanceLockIntent');
    const expected = expectedGovernanceLockTransfer(intentInput);
    if (transaction.type !== TransactionType.Send) return fail(`unexpected transaction type ${transaction.type}`);
    const rawPrepared = (transaction as Transaction).prepareCommand?.preparedTransaction;
    if (!rawPrepared) return fail('missing preparedTransaction protobuf');
    const actual = utils.parseRawCantonTransactionData(rawPrepared, TransactionType.Send);

    const walletRootAddress = wallet?.coinSpecific?.()?.rootAddress;
    if (!walletRootAddress) return fail('wallet root address is unavailable');
    const expectedSender = walletRootAddress.split('?memoId=')[0];
    if (actual.sender !== expectedSender) {
      fail(`sender mismatch: expected '${expectedSender}', got '${actual.sender}'`);
    }
    if (actual.receiver !== CIP_0127_LOCK_MANAGER_PARTY) {
      fail(`receiver mismatch: expected '${CIP_0127_LOCK_MANAGER_PARTY}', got '${actual.receiver}'`);
    }
    if (actual.token !== undefined) fail(`asset mismatch: expected native Amulet, got '${actual.token}'`);
    // Intent amounts and the parsed prepared-transaction amount are both Canton base units (1 CC = 10^10).
    if (!new BigNumber(actual.amount).isEqualTo(expected.amount)) {
      fail(`amount mismatch: expected '${expected.amount}' base units, got '${actual.amount}' base units`);
    }
    if (actual.memoId !== expected.memo) {
      fail(`memo mismatch: expected '${expected.memo}', got '${actual.memoId ?? ''}'`);
    }
    return true;
  }

  /**
   * A split (fanout) moves value from the wallet to itself: one batch of `numberOfSplits` self-transfers.
   * The intent carries the full amount of the selected unspents, so the transaction is verified as a whole
   * rather than against its first transfer.
   */
  private verifySplitTransaction(
    transaction: BaseTransaction,
    txParams: TransactionParams,
    wallet: VerifyTransactionOptions['wallet']
  ): boolean {
    const numberOfSplits = txParams.numberOfSplits as number;
    const rawPrepared = (transaction as Transaction).prepareCommand?.preparedTransaction;
    if (!rawPrepared) {
      throw new Error('Split verifyTransaction: missing preparedTransaction protobuf');
    }
    if (txParams.recipients?.length !== 1) {
      throw new Error('Split verifyTransaction: expected exactly one recipient');
    }
    const { address, amount, tokenName } = txParams.recipients[0];
    if (!address) {
      throw new Error('Recipient address is required to verify a Canton split');
    }
    const [expectedParty] = address.split('?memoId=');
    const walletRootAddress = wallet?.coinSpecific?.()?.rootAddress;
    if (walletRootAddress && walletRootAddress.split('?memoId=')[0] !== expectedParty) {
      throw new Error(`Split recipient '${expectedParty}' is not the wallet's own address`);
    }
    // A token coin instance resolves its token from the coin itself; native Canton Coin has none.
    const expectedToken = tokenName ?? (coins.get(this.getChain()).isToken ? this.getChain() : undefined);

    const transfers = utils.parseBatchTransfers(rawPrepared);
    if (transfers.length !== numberOfSplits) {
      throw new Error(`Split transaction has ${transfers.length} transfers, expected ${numberOfSplits}`);
    }
    let total = new BigNumber(0);
    for (const transfer of transfers) {
      if (transfer.sender !== expectedParty || transfer.receiver !== expectedParty) {
        throw new Error('Split transaction transfers funds to a party other than the wallet itself');
      }
      if (transfer.token !== expectedToken) {
        throw new Error(`Split transaction token '${transfer.token}' does not match expected '${expectedToken}'`);
      }
      total = total.plus(transfer.amount);
    }
    // Equal-value outputs may leave less than one atomic unit per split of rounding dust in the change holding.
    const unsplit = new BigNumber(amount).minus(total);
    if (unsplit.isNegative() || unsplit.gte(numberOfSplits)) {
      throw new Error(`Split transaction total ${total.toFixed()} does not match expected amount ${amount}`);
    }
    return true;
  }

  private verifyBroadridgeStandingDelegationTransaction(
    transaction: BaseTransaction,
    executorPartyId: string
  ): boolean {
    const rawPrepared = (transaction as Transaction).prepareCommand?.preparedTransaction;
    if (!rawPrepared) {
      throw new Error('Broadridge standing delegation verifyTransaction: missing preparedTransaction protobuf');
    }
    const actual = utils.extractCantonCommandInfo(rawPrepared);
    if (actual.kind !== 'CreateCommand' || actual.choice !== undefined) {
      throw new Error(
        'Broadridge standing delegation verifyTransaction: expected a StandingDelegationImpl_v1 CreateCommand'
      );
    }
    const descriptor = broadridgeDescriptorFromCommand(actual);
    if (
      !descriptor ||
      descriptor.standard !== 'CIP-56' ||
      descriptor.entityName !== 'StandingDelegationImpl_v1' ||
      descriptor.role !== 'client'
    ) {
      throw new Error('Broadridge standing delegation verifyTransaction: unsupported prepared command');
    }
    const parsed = parseBroadridgeSettlementAuthorization(actual);
    if (parsed?.executor !== executorPartyId) {
      throw new Error(
        `Broadridge standing delegation executor mismatch: expected '${executorPartyId}', got '${
          parsed?.executor ?? ''
        }'`
      );
    }
    return true;
  }

  private verifyBroadridgeCommandTransaction(transaction: BaseTransaction, params: BroadridgeCommandParams): boolean {
    const rawPrepared = (transaction as Transaction).prepareCommand?.preparedTransaction;
    if (!rawPrepared) {
      throw new Error('Broadridge verifyTransaction: missing preparedTransaction protobuf');
    }
    const actual = utils.extractCantonCommandInfo(rawPrepared);
    const actualDescriptor = broadridgeDescriptorFromCommand(actual);
    if (!actualDescriptor) {
      throw new Error('Broadridge verifyTransaction: prepared command is not a supported Broadridge template');
    }
    const expected = params.descriptor;
    const expectedTemplate = utils.parseCantonTemplateId(expected.templateId);
    if (!expectedTemplate || expected.protocol !== 'broadridge') {
      throw new Error('Broadridge verifyTransaction: invalid protocol descriptor');
    }
    if (
      expected.standard !== actualDescriptor.standard ||
      expectedTemplate.pkg !== actualDescriptor.packageId ||
      expectedTemplate.moduleName !== actualDescriptor.moduleName ||
      expectedTemplate.entityName !== actualDescriptor.entityName ||
      expected.choice !== actualDescriptor.choice ||
      expected.role !== actualDescriptor.role
    ) {
      throw new Error('Broadridge verifyTransaction: template, package, protocol, choice, or role mismatch');
    }
    if (!utils.sameElements(expected.actors, actualDescriptor.actors)) {
      throw new Error('Broadridge verifyTransaction: actor set mismatch');
    }
    const expectedContractId = expected.contractId ?? expected.requestCid ?? expected.agreementCid;
    if (expectedContractId !== undefined && expectedContractId !== actual.contractId) {
      throw new Error('Broadridge verifyTransaction: contract/request/agreement CID mismatch');
    }
    if (params.argument !== undefined) {
      utils.assertDeepCantonMatch(params.argument, actual.argument, new Set());
    }
    return true;
  }

  private verifyCantonCommandTransaction(
    transaction: BaseTransaction,
    userParams: CantonCommandParams | undefined
  ): boolean {
    if (!userParams) {
      // Fail closed: without the command params there is nothing to verify the prepared command against, so
      // signing would hand the wallet's signature to an unreviewed DAML command.
      throw new InvalidTransactionError('CantonCommand verifyTransaction: missing cantonCommandParams');
    }

    const cantonTx = transaction as Transaction;
    const rawPrepared = cantonTx.prepareCommand?.preparedTransaction;
    if (!rawPrepared) {
      throw new Error('CantonCommand verifyTransaction: missing preparedTransaction protobuf on tx prebuild');
    }

    const decodedCommand = utils.extractCantonCommandInfo(rawPrepared);
    const userCommand = userParams.command as Partial<CantonCommand>;

    // Input shape is enforced by mpcUtils at build time; here we resolve which branch is present.
    const hasCreate = 'CreateCommand' in userCommand && utils.isPlainObject(userCommand.CreateCommand);
    const hasExercise = 'ExerciseCommand' in userCommand && utils.isPlainObject(userCommand.ExerciseCommand);
    if (!hasCreate && !hasExercise) {
      throw new Error(
        `CantonCommand verifyTransaction: command must contain a CreateCommand or ExerciseCommand wrapper`
      );
    }
    if (hasCreate && hasExercise) {
      throw new Error(
        `CantonCommand verifyTransaction: command must contain exactly one of CreateCommand or ExerciseCommand, not both`
      );
    }
    const userKind: CantonCommandKind = hasCreate ? 'CreateCommand' : 'ExerciseCommand';
    if (decodedCommand.kind !== userKind) {
      throw new Error(
        `CantonCommand verifyTransaction: command kind mismatch — expected ${userKind}, got ${decodedCommand.kind}`
      );
    }

    const userInner =
      userKind === 'CreateCommand'
        ? (userCommand as CantonCreateCommand).CreateCommand
        : (userCommand as CantonExerciseCommand).ExerciseCommand;

    if (!userInner?.templateId) {
      throw new Error(`CantonCommand verifyTransaction: ${userKind}.templateId must be a non-empty string`);
    }

    // templateId (moduleName + entityName; package id is mutable, so ignored)
    const parsed = utils.parseCantonTemplateId(userInner.templateId);
    if (!parsed) {
      throw new Error(
        `CantonCommand verifyTransaction: invalid user templateId '${userInner.templateId}' — expected format 'Pkg:Module:Entity'`
      );
    }
    if (
      decodedCommand.templateId.moduleName !== parsed.moduleName ||
      decodedCommand.templateId.entityName !== parsed.entityName
    ) {
      throw new Error(
        `CantonCommand verifyTransaction: templateId mismatch — expected '${parsed.moduleName}:${parsed.entityName}', got '${decodedCommand.templateId.moduleName}:${decodedCommand.templateId.entityName}'`
      );
    }

    // Build the inject-as skip set once for use across the contractId and argument checks
    const skipPaths = utils.normalizeInjectAs(userParams.resolveContracts);

    // metadata.submitterInfo.actAs must contain exactly the same parties as the user's actAs
    if (!Array.isArray(userParams.actAs) || userParams.actAs.length === 0) {
      throw new Error(`CantonCommand verifyTransaction: actAs must be a non-empty array of party IDs`);
    }
    if (!userParams.actAs.every((p) => typeof p === 'string' && p.trim() !== '')) {
      throw new Error(`CantonCommand verifyTransaction: all actAs entries must be non-empty strings`);
    }
    const submitterActAs = cantonTx.cantonCommandActAsParties ?? [];
    if (!utils.sameElements(submitterActAs, userParams.actAs)) {
      throw new Error(
        `CantonCommand verifyTransaction: submitterInfo.actAs [${submitterActAs.join(
          ', '
        )}] does not match user actAs [${userParams.actAs.join(', ')}]`
      );
    }

    if (userKind === 'ExerciseCommand') {
      const exerciseInner = userInner as CantonExerciseCommand['ExerciseCommand'];

      // choice id
      if (decodedCommand.choice !== exerciseInner.choice) {
        throw new Error(
          `CantonCommand verifyTransaction: choice mismatch — expected '${exerciseInner.choice}', got '${
            decodedCommand.choice ?? ''
          }'`
        );
      }

      // every on-chain actingParty must be in the user's actAs (prevents privilege escalation)
      const onChainActors = decodedCommand.actingParties ?? [];
      for (const actor of onChainActors) {
        if (!userParams.actAs.includes(actor)) {
          throw new Error(
            `CantonCommand verifyTransaction: unauthorized acting party '${actor}' on root exercise (not in user actAs)`
          );
        }
      }

      // contractId — skip when absent/empty or when IMS will inject it via resolveContracts
      if (
        exerciseInner.contractId !== undefined &&
        exerciseInner.contractId !== '' &&
        !skipPaths.has('ExerciseCommand.contractId')
      ) {
        if (decodedCommand.contractId !== exerciseInner.contractId) {
          throw new Error(
            `CantonCommand verifyTransaction: contractId mismatch — expected '${exerciseInner.contractId}', got '${
              decodedCommand.contractId ?? ''
            }'`
          );
        }
      }

      // deep argument compare
      const argumentSkipPaths = this.relativeSkipPaths(skipPaths, 'ExerciseCommand.choiceArgument.');
      utils.assertDeepCantonMatch(exerciseInner.choiceArgument, decodedCommand.argument, argumentSkipPaths);
    } else {
      const createInner = userInner as CantonCreateCommand['CreateCommand'];

      // deep argument compare
      const argumentSkipPaths = this.relativeSkipPaths(skipPaths, 'CreateCommand.createArguments.');
      utils.assertDeepCantonMatch(createInner.createArguments, decodedCommand.argument, argumentSkipPaths);
    }

    return true;
  }

  private relativeSkipPaths(skipPaths: Set<string>, prefix: string): Set<string> {
    const out = new Set<string>();
    for (const p of skipPaths) {
      if (p.startsWith(prefix)) {
        const stripped = p.slice(prefix.length);
        if (stripped) out.add(stripped);
      }
    }
    return out;
  }

  /** @inheritDoc */
  async isWalletAddress(params: TssVerifyAddressOptions): Promise<boolean> {
    // TODO: refactor this and use the `verifyEddsaMemoBasedWalletAddress` once published from sdk-core
    // https://bitgoinc.atlassian.net/browse/COIN-6347
    const { keychains, address: newAddress, index } = params;
    const [addressPart, memoId] = newAddress.split('?memoId=');
    if (!this.isValidAddress(addressPart)) {
      throw new InvalidAddressError(`invalid address: ${newAddress}`);
    }
    if (memoId && memoId !== `${index}`) {
      throw new InvalidAddressError(`invalid memoId index: ${memoId}`);
    }
    const commonKeychain = extractCommonKeychain(keychains);
    const MPC = await EDDSAMethods.getInitializedMpcInstance();
    const derivationPath = 'm/0';
    const derivedPublicKey = MPC.deriveUnhardened(commonKeychain, derivationPath).slice(0, 64);
    const publicKeyBase64 = Buffer.from(derivedPublicKey, 'hex').toString('base64');
    const rootAddressFingerprint = utils.getAddressFromPublicKey(publicKeyBase64);
    const rootAddress = `${rootAddressFingerprint.slice(0, 5)}::${rootAddressFingerprint}`;
    return addressPart === rootAddress;
  }

  /** @inheritDoc */
  async parseTransaction(params: ParseTransactionOptions): Promise<ParsedTransaction> {
    const txHex = params.txHex as string | undefined;
    if (!txHex) {
      // Message-only signing requests (e.g. CANTON_SIGN_TRANSACTION, CANTON_SIGN_TOPOLOGY)
      // have no transaction hex to parse — return an empty result.
      return {};
    }
    const transactionExplanation = await this.explainTransaction({ txHex });
    if (!transactionExplanation) {
      throw new Error('Invalid transaction');
    }
    return transactionExplanation as unknown as ParsedTransaction;
  }

  /** @inheritDoc */
  generateKeyPair(seed?: Buffer): KeyPair {
    const keyPair = seed ? new CantonKeyPair({ seed }) : new CantonKeyPair();
    const keys = keyPair.getKeys();
    if (!keys.prv) {
      throw new Error('Missing prv in key generation.');
    }
    return {
      pub: keys.pub,
      prv: keys.prv,
    };
  }

  /** @inheritDoc */
  explainTransaction(params: ExplainTransactionOptions): Promise<TransactionExplanation> {
    const factory = this.getBuilder();
    let rebuiltTransaction: BaseTransaction;
    const txRaw = params.txHex;
    try {
      const txBuilder = factory.from(txRaw);
      rebuiltTransaction = txBuilder.transaction;
    } catch (e) {
      throw new Error('Invalid transaction');
    }
    return rebuiltTransaction.explainTransaction();
  }

  /** @inheritDoc */
  isValidPub(pub: string): boolean {
    return utils.isValidPublicKey(pub);
  }

  /** @inheritDoc */
  isValidAddress(address: string): boolean {
    // canton addresses are of the form, partyHint::fingerprint
    // where partyHint is of length 5 and fingerprint is 68 characters long
    return utils.isValidAddress(address);
  }

  /** @inheritDoc */
  getTokenEnablementConfig(): TokenEnablementConfig {
    return {
      requiresTokenEnablement: true,
      supportsMultipleTokenEnablements: false,
    };
  }

  getAddressFromPublicKey(publicKeyHex: string): string {
    const publicKeyBase64 = Buffer.from(publicKeyHex, 'hex').toString('base64');
    return utils.getAddressFromPublicKey(publicKeyBase64);
  }

  /** @inheritDoc */
  signTransaction(params: SignTransactionOptions): Promise<SignedTransaction> {
    throw new Error('Method not implemented.');
  }

  /** @inheritDoc */
  auditDecryptedKey({ multiSigType, prv, publicKey }: AuditDecryptedKeyParams): void {
    if (multiSigType !== multisigTypes.tss) {
      throw new Error('Unsupported multiSigType');
    }
    auditEddsaPrivateKey(prv, publicKey ?? '');
  }

  /** @inheritDoc */
  setCoinSpecificFieldsInIntent(
    intent: PopulatedIntent,
    params: PrebuildTransactionWithIntentOptions & { executorPartyId?: string }
  ): void {
    if (params.txRequestId) {
      intent.txRequestId = params.txRequestId;
    }
    if (params.transferOfferId) {
      intent.transferOfferId = params.transferOfferId;
    }
    if (params.unspents) {
      intent.unspents = params.unspents;
    }
    if (params.cantonCommandParams) {
      intent.cantonCommandParams = params.cantonCommandParams;
    }
    if (params.cantonGovernanceLockParams) {
      intent.lockKind = params.cantonGovernanceLockParams.lockKind;
      intent.lockSubject = params.cantonGovernanceLockParams.lockSubject;
      if (params.intentType === 'cantonGovernanceLockCreate') {
        // Client amounts are Canton base-unit integer strings; the SDK never rescales them.
        intent.amount = params.cantonGovernanceLockParams.amount;
        if (params.cantonGovernanceLockParams.merge !== undefined) {
          intent.merge = params.cantonGovernanceLockParams.merge;
        }
      }
    }
    if (params.cantonGovernanceLockUnlockParams) {
      intent.lockKind = params.cantonGovernanceLockUnlockParams.lockKind;
      intent.lockSubject = params.cantonGovernanceLockUnlockParams.lockSubject;
      // Client amounts are Canton base-unit integer strings; the SDK never rescales them.
      intent.unlockAmount = params.cantonGovernanceLockUnlockParams.unlockAmount;
      intent.vestingStartTime = params.cantonGovernanceLockUnlockParams.vestingStartTime;
    }
    if (params.cantonGovernanceLockProvisionalUnlockParams) {
      intent.lockKind = params.cantonGovernanceLockProvisionalUnlockParams.lockKind;
      intent.lockSubject = params.cantonGovernanceLockProvisionalUnlockParams.lockSubject;
      intent.unlockAmount = params.cantonGovernanceLockProvisionalUnlockParams.unlockAmount;
    }
    if (params.executorPartyId) {
      (intent as PopulatedIntent & { executorPartyId?: string }).executorPartyId = params.executorPartyId;
    }
    if (params.endInvestorPartyId) {
      intent.endInvestorPartyId = params.endInvestorPartyId;
    }
    if (params.reason) {
      intent.reason = params.reason;
    }
    if (params.operator) {
      intent.operator = params.operator;
    }
    if (params.provider) {
      intent.provider = params.provider;
    }
    if (params.compliance) {
      intent.compliance = params.compliance;
    }
    if (params.registrar) {
      intent.registrar = params.registrar;
    }
    if (params.clientOnboarder) {
      intent.clientOnboarder = params.clientOnboarder;
    }
    if (params.expirationIso) {
      intent.expirationIso = params.expirationIso;
    }
  }
}
