import { Key, SerializedKeyPair } from 'openpgp';
import { EncryptionVersion, IEncryptionSession, IRequestTracer } from '../../../api';
import {
  type ITransactionRecipient,
  KeychainsTriplet,
  ParsedTransaction,
  StakingOptions,
  TransactionParams,
  type UnifiedRecipientPreference,
} from '../../baseCoin';
import { ApiKeyShare, Keychain, WebauthnKeyEncryptionInfo } from '../../keychain';
import { ApiVersion, Memo, WalletType, type PrebuildTransactionFeeInfo } from '../../wallet';
import type { AttestationPayload } from '../../wallet/BuildParams';
import { EDDSA, GShare, Signature, SignShare } from '../../../account-lib/mpc/tss';
import { Signature as EcdsaSignature } from '../../../account-lib/mpc/tss/ecdsa/types';
import { KeyShare } from './ecdsa';
import { EcdsaTypes } from '@bitgo/sdk-lib-mpc';
import { TssEcdsaStep1ReturnMessage, TssEcdsaStep2ReturnMessage, TxRequestChallengeResponse } from '../../tss/types';
import { AShare, DShare, SShare } from '../../tss/ecdsa/types';
import { MessageStandardType } from '../messageTypes';

export type TxRequestVersion = 'full' | 'lite';
export interface HopParams {
  paymentId?: string;
  userReqSig?: string;
  gasPriceMax?: number;
}

export interface EIP1559FeeOptions {
  gasLimit?: number;
  maxFeePerGas: number;
  maxPriorityFeePerGas: number;
  feeToken?: string;
}

export interface FeeOption {
  unit?: 'baseUnit' | 'cpu' | 'ram';
  formula?: 'fixed' | 'feeRate' | 'perKB' | 'custom' | 'perVKB';
  feeType?: 'base' | 'max' | 'tip';
  gasLimit?: number;
  gasPrice?: number;
  feeToken?: string;
}

export interface TokenEnablement {
  name: string;
  address?: string; // Some chains like Solana require tokens to be enabled for specific address. If absent, we will enable it for the wallet's root address
}

export interface SolInstruction {
  programId: string;
  keys: Array<{
    pubkey: string;
    isSigner: boolean;
    isWritable: boolean;
  }>;
  data: string;
}

export interface SolVersionedInstruction {
  programIdIndex: number;
  accountKeyIndexes: number[];
  data: string;
}

export interface SolAddressLookupTable {
  accountKey: string;
  writableIndexes: number[];
  readonlyIndexes: number[];
}

export type SolTransactionVersion = 0 | 1;

export interface SolV1TransactionConfig {
  computeUnitLimit: number | null;
  heapSize: number | null;
  loadedAccountsDataSizeLimit: number | null;
  priorityFee: number | null; // lamports (total)
}

export interface SolVersionedTransactionData {
  versionedInstructions: SolVersionedInstruction[];
  addressLookupTables: SolAddressLookupTable[];
  staticAccountKeys: string[];
  messageHeader: {
    numRequiredSignatures: number;
    numReadonlySignedAccounts: number;
    numReadonlyUnsignedAccounts: number;
  };
  recentBlockhash?: string;
  version?: SolTransactionVersion; // absent/0 = v0 (existing), 1 = v1
  transactionConfig?: SolV1TransactionConfig; // required when version === 1
}

export interface aptosCustomTransactionParams {
  moduleName: string;
  functionName: string;
  typeArguments?: string[];
  functionArguments?: any[];
  abi?: any;
}

export interface CantonCreateCommand {
  CreateCommand: {
    templateId: string;
    createArguments: Record<string, unknown>;
  };
}

export interface CantonExerciseCommand {
  ExerciseCommand: {
    templateId: string;
    contractId?: string;
    choice: string;
    choiceArgument?: Record<string, unknown>;
  };
}

export type CantonCommand = CantonCreateCommand | CantonExerciseCommand;

export interface CantonCommandResolveContractSpec {
  templateId: string;
  actAs: string[];
  readAs?: string[];
  injectAs: string;
  resolveAll?: boolean;
}

/** Client input for a CIP-0127 create-lock, top-up, or explicit zero-value merge (cantonGovernanceLockCreate intent). */
export interface CantonGovernanceLockCreateParams {
  lockKind: 'sv-lock' | 'fa-lock' | 'provisional-fa-lock';
  /** SV rights owner name for `sv-lock`, or the full FA provider party ID. */
  lockSubject: string;
  /** Amount in Canton base units as an integer string (`1 CC = 10^10`, e.g. `'100000000000000'` for 10,000 CC). `'0'` is only valid together with `merge: true`. */
  amount: string;
  /** Explicit zero-value merge request. */
  merge?: boolean;
}

/** Client input for a CIP-0127 regular (sv-lock / fa-lock) unlock-and-start-vesting (cantonGovernanceLockUnlock intent). */
export interface CantonGovernanceLockUnlockParams {
  lockKind: 'sv-lock' | 'fa-lock';
  /** SV rights owner name for `sv-lock`, or the full FA provider party ID. */
  lockSubject: string;
  /** Amount to unlock, in Canton base units as an integer string (`1 CC = 10^10`). Memo-level data (converted to CC in the memo); the transfer amount is zero. */
  unlockAmount: string;
  /** UTC ISO timestamp when vesting starts; must be in the future and no more than 24 hours ahead. */
  vestingStartTime: string;
}

/** Client input for a CIP-0127 provisional FA unlock (cantonGovernanceLockProvisionalUnlock intent). Funds return immediately. */
export interface CantonGovernanceLockProvisionalUnlockParams {
  lockKind: 'provisional-fa-lock';
  /** Full FA provider party ID. */
  lockSubject: string;
  /** Amount to unlock, in Canton base units as an integer string (`1 CC = 10^10`). Memo-level data (converted to CC in the memo); the transfer amount is zero. */
  unlockAmount: string;
}

export interface CantonCommandParams {
  command: CantonCommand;
  actAs: string[];
  readAs?: string[];
  resolveContracts?: CantonCommandResolveContractSpec[];
}

export enum ShareType {
  R = 'R',
  Commitment = 'commitment',
  G = 'G',
  S = 'S',
  K = 'K',
  MuDelta = 'MuDelta',
  PaillierModulus = 'PaillierModulus',
  MPCv2Round1 = 'MPCv2Round1',
  MPCv2Round2 = 'MPCv2Round2',
  MPCv2Round3 = 'MPCv2Round3',
  EddsaMPCv2Round1 = 'EddsaMPCv2Round1',
  EddsaMPCv2Round2 = 'EddsaMPCv2Round2',
  EddsaMPCv2Round3 = 'EddsaMPCv2Round3',
}

export enum MPCType {
  EDDSA = 'eddsa',
  ECDSA = 'ecdsa',
}

export interface CustomPaillierModulusGetterFunction {
  (params: { txRequest: TxRequest }): Promise<{
    userPaillierModulus: string;
  }>;
}

export interface CustomKShareGeneratingFunction {
  (params: {
    tssParams: TSSParams | TSSParamsForMessage;
    challenges: {
      enterpriseChallenge: EcdsaTypes.SerializedEcdsaChallenges;
      bitgoChallenge: TxRequestChallengeResponse;
    };
    requestType: RequestType;
  }): Promise<TssEcdsaStep1ReturnMessage>;
}

export interface CustomMuDeltaShareGeneratingFunction {
  (params: {
    /** Bound signable context; enables adata validation. */
    tssParams?: TSSParams | TSSParamsForMessage;
    requestType?: RequestType;
    /** Legacy relays pass txRequest at top level; still adata-validated. */
    txRequest?: TxRequest;
    /** Injected by the express signer route; enables modulus validation. */
    prv?: string;
    aShareFromBitgo: Omit<AShare, 'ntilde' | 'h1' | 'h2'>;
    bitgoChallenge: TxRequestChallengeResponse;
    encryptedWShare: string;
  }): Promise<TssEcdsaStep2ReturnMessage>;
}

export interface CustomSShareGeneratingFunction {
  (params: {
    tssParams: TSSParams | TSSParamsForMessage;
    dShareFromBitgo: DShare;
    requestType: RequestType;
    encryptedOShare: string;
  }): Promise<SShare>;
}

export interface CustomCommitmentGeneratingFunction {
  (params: { txRequest: TxRequest; bitgoGpgPubKey?: string }): Promise<{
    userToBitgoCommitment: CommitmentShareRecord;
    encryptedSignerShare: EncryptedSignerShareRecord;
    encryptedUserToBitgoRShare: EncryptedSignerShareRecord;
  }>;
}

export interface CustomRShareGeneratingFunction {
  (params: { txRequest: TxRequest; encryptedUserToBitgoRShare: EncryptedSignerShareRecord }): Promise<{
    rShare: SignShare;
  }>;
}

export interface CustomGShareGeneratingFunction {
  (params: {
    txRequest: TxRequest;
    userToBitgoRShare: SignShare;
    bitgoToUserRShare: SignatureShareRecord;
    bitgoToUserCommitment: CommitmentShareRecord;
  }): Promise<GShare>;
}

export interface CustomMPCv2SigningRound1GeneratingFunction {
  (params: { txRequest: TxRequest }): Promise<{
    signatureShareRound1: SignatureShareRecord;
    encryptedRound1Session: string;
    userGpgPubKey: string;
    encryptedUserGpgPrvKey: string;
  }>;
}

export interface CustomMPCv2SigningRound2GeneratingFunction {
  (params: {
    txRequest: TxRequest;
    bitgoPublicGpgKey: string;
    encryptedUserGpgPrvKey: string;
    encryptedRound1Session: string;
  }): Promise<{
    signatureShareRound2: SignatureShareRecord;
    encryptedRound2Session: string;
  }>;
}

export interface CustomMPCv2SigningRound3GeneratingFunction {
  (params: {
    txRequest: TxRequest;
    bitgoPublicGpgKey: string;
    encryptedUserGpgPrvKey: string;
    encryptedRound2Session: string;
  }): Promise<{
    signatureShareRound3: SignatureShareRecord;
  }>;
}

export interface CustomEddsaMPCv2SigningRound1GeneratingFunction {
  (params: { txRequest: TxRequest }): Promise<{
    signatureShareRound1: SignatureShareRecord;
    encryptedRound1Session: string;
    userGpgPubKey: string;
    encryptedUserGpgPrvKey: string;
  }>;
}

export interface CustomEddsaMPCv2SigningRound2GeneratingFunction {
  (params: {
    txRequest: TxRequest;
    bitgoPublicGpgKey: string;
    encryptedUserGpgPrvKey: string;
    encryptedRound1Session: string;
  }): Promise<{
    signatureShareRound2: SignatureShareRecord;
    encryptedRound2Session: string;
  }>;
}

export interface CustomEddsaMPCv2SigningRound3GeneratingFunction {
  (params: {
    txRequest: TxRequest;
    bitgoPublicGpgKey: string;
    encryptedUserGpgPrvKey: string;
    encryptedRound2Session: string;
  }): Promise<{ signatureShareRound3: SignatureShareRecord }>;
}

export enum TokenType {
  ERC721 = 'ERC721',
  ERC1155 = 'ERC1155',
  ERC20 = 'ERC20',
  DIGITAL_ASSET = 'Digital Asset',
}
export interface TokenTransferRecipientParams {
  tokenType: TokenType;
  tokenQuantity: string;
  tokenContractAddress?: string;
  tokenName?: string;
  tokenId?: string;
  decimalPlaces?: number;
}
interface IntentOptionsBase {
  reqId: IRequestTracer;
  intentType: string;
  sequenceId?: string;
  isTss?: boolean;
  comment?: string;
  memo?: Memo;
  custodianTransactionId?: string;
  custodianMessageId?: string;
}

/**
 * DeFi intent fields for ERC-4626 vault operations.
 * Extended by PopulatedIntent so these land at the top level of the payload.
 */
export interface DefiIntentFields {
  vaultId?: string;
  amount?: { value: string; symbol: string } | string;
  /** Vault share token amount for defi-withdraw intent (base units) */
  shareTokenAmount?: { value: string; symbol: string } | string;
  operationId?: string;
}

/** DeFi-specific intent parameters (input container for defiParams). */
export interface DefiIntentParams {
  vaultId: string;
  amount: string;
  operationId?: string;
}

/** ERC-7984 wrap / wrapApprove parameters (input container for wrapParams). */
export interface WrapIntentParams {
  tokenName: string;
  amount: string;
}

/** ERC-7984 unwrap (unshield) parameters (input container for unwrapParams). */
export interface UnwrapIntentParams {
  tokenName: string;
  amount: string;
}

/**
 * Operations a client can request for a Solana confidential-transfer (Token-2022) intent.
 *  - transfer: the sender's confidential balance to another owner's confidential balance
 *    (the recipient is the destination owner address)
 *  - shield:   the sender's own public balance to the sender's own confidential balance
 *  - unshield: the sender's own confidential balance to the sender's own public balance
 * Shield and unshield move the sender's own balance and take no recipients.
 */
export type ConfidentialTransferOperation = 'transfer' | 'shield' | 'unshield';

export const CONFIDENTIAL_TRANSFER_OPERATIONS: readonly ConfidentialTransferOperation[] = [
  'transfer',
  'shield',
  'unshield',
];

/**
 * Operation names Wallet Platform builds for a confidential-transfer intent. Wallet Platform has no
 * standalone apply-pending-balance operation: it clubs that step into a transfer or withdraw when the
 * sender has pending credits.
 */
export type ConfidentialTransferWpOperation = 'transfer' | 'withdraw' | 'deposit';

/** Client operation to the Wallet Platform operation: shield is a deposit, unshield is a withdraw. */
export const CONFIDENTIAL_TRANSFER_WP_OPERATION: Readonly<
  Record<ConfidentialTransferOperation, ConfidentialTransferWpOperation>
> = {
  transfer: 'transfer',
  shield: 'deposit',
  unshield: 'withdraw',
};

export interface IntentOptionsForMessage extends IntentOptionsBase {
  isWalletConnectTx?: true;
  messageRaw: string;
  messageEncoded?: string;
  messageStandardType?: MessageStandardType;
  signerAddress?: string;
  /** Base64-encoded prepared transaction bytes required by Canton message signing. */
  preparedTransaction?: string;
}

export interface IntentOptionsForTypedData extends IntentOptionsBase {
  isWalletConnectTx?: true;
  typedDataRaw: string;
  typedDataEncoded?: string;
}

export interface PrebuildTransactionWithIntentOptions extends IntentOptionsBase {
  recipients?: {
    address: string;
    amount: string | number;
    data?: string;
    tokenName?: string;
    tokenData?: TokenTransferRecipientParams;
  }[];
  tokenName?: string;
  enableTokens?: TokenEnablement[];
  /** Solana CT: run ConfigureAccount after ATA creation (opt-out, default true). */
  configureAccount?: boolean;
  nonce?: string;
  selfSend?: boolean;
  feeOptions?: FeeOption | EIP1559FeeOptions;
  hopParams?: HopParams;
  lowFeeTxid?: string;
  custodianTransactionId?: string;
  receiveAddress?: string;
  unspents?: string[];
  /**
   * User IDs of the Video ID approvers selected for this withdrawal. Sent as a top-level field of the
   * /txrequests body (not part of the intent); Wallet Platform validates each ID against the
   * enterprise's approved Video ID users.
   */
  videoApprovers?: string[];
  /** Optional pass-through WebAuthn proof sent at the top level of a withdrawal txrequest. */
  attestation?: AttestationPayload;
  /**
   * MIST to redeem from the sender's address balance (SIP-58 / SUI address balances).
   * When set, the PTB includes tx.withdrawal() + redeem_funds() before the transfer.
   */
  fundsInAddressBalance?: string;
  /**
   * The receive address from which funds will be withdrawn.
   * This feature is supported only for specific coins, like ADA.
   */
  senderAddress?: string;
  /**
   * Custom Solana instructions for use with the customTx intent type.
   * Each instruction should contain programId, keys, and data fields.
   */
  solInstructions?: SolInstruction[];
  /**
   * Deconstructed Versioned Transaction data for Solana customTx intent type.
   * Contains compiled instructions, Address Lookup Tables, and static account keys.
   */
  solVersionedTransactionData?: SolVersionedTransactionData;
  /**
   * Solana wire-version marker for structured intents (SIMD-0296/0385): 1 selects the
   * v1 envelope. Forwarded to the intent as `version`.
   */
  version?: 0 | 1;
  /**
   * Custom transaction parameters for Aptos entry function calls.
   * Used with the customTx intent type for Aptos smart contract interactions.
   */
  aptosCustomTransactionParams?: {
    moduleName: string;
    functionName: string;
    typeArguments?: string[];
    functionArguments?: any[];
    abi?: any;
  };
  /**
   * Base64-encoded serialized transaction for Sui customTx intent.
   */
  rawTx?: string;
  txRequestId?: string;
  isTestTransaction?: boolean;
  isWalletConnectTx?: boolean;
  transferOfferId?: string;
  /**
   * Amount for intents that use a top-level amount instead of recipients: `{ value, symbol }` for bridgeFunds, a
   * base-unit string for a Solana confidentialTransfer shield or unshield.
   */
  amount?: { value: string; symbol: string } | string;
  /**
   * TIP-20 token address to use for paying transaction fees (Tempo only).
   */
  feeToken?: string;
  /** Canton-specific params for the cantonCommand intent. */
  cantonCommandParams?: CantonCommandParams;
  /** External settlement executor party ID (cantonBroadridgeStandingDelegation intent). */
  executorPartyId?: string;
  /** CIP-0127 create-lock / top-up / merge parameters (cantonGovernanceLockCreate intent). */
  cantonGovernanceLockParams?: CantonGovernanceLockCreateParams;
  /** CIP-0127 regular unlock parameters (cantonGovernanceLockUnlock intent). */
  cantonGovernanceLockUnlockParams?: CantonGovernanceLockUnlockParams;
  /** CIP-0127 provisional FA unlock parameters (cantonGovernanceLockProvisionalUnlock intent). */
  cantonGovernanceLockProvisionalUnlockParams?: CantonGovernanceLockProvisionalUnlockParams;
  /** DeFi vault intent fields for defi-* and wrap-native / unwrap-native intents. */
  defiParams?: DefiIntentParams;
  /** ERC-7984 wrap / wrapApprove fields flattened onto the WP intent. */
  wrapParams?: WrapIntentParams;
  /** ERC-7984 unwrap (unshield) fields flattened onto the WP intent. */
  unwrapParams?: UnwrapIntentParams;
  /**
   * Solana confidentialTransfer intent: the operation Wallet Platform builds. For a transfer the token, amount and
   * destination come from the single entry of `recipients`, as in a plain sendMany. A shield and an unshield take
   * no recipients: the token is `tokenName` and the amount is `amount` (base units, a positive integer string).
   */
  operation?: ConfidentialTransferOperation;
  /** Canton party ID of the end investor to onboard or offboard (cantonEndInvestorOnboardingOffer / cantonEndInvestorOffboarding intents). */
  endInvestorPartyId?: string;
  /** Canton party IDs of end investors to add to or remove from a participant allow-list (cantonParticipantAllowListAdd / cantonParticipantAllowListRemove intents). */
  endInvestorPartyIds?: string[];
  /** Optional participant party ID hint for Canton allow-list operations. */
  participantPartyId?: string;
  /** Optional ParticipantService contract ID hint for Canton allow-list operations. */
  participantServiceCid?: string;
  /** Optional AllowList contract ID hint for Canton allow-list operations. */
  allowListCid?: string;
  /** Optional Credential contract ID hints for Canton allow-list operations. */
  credentialCids?: string[];
  /** Reason for rejecting the onboarding offer (cantonEndInvestorOnboardingReject intent). */
  reason?: string;
  /** DTCC operator party ID (cantonParticipantOnboardingRequest intent). */
  operator?: string;
  /** DTCC provider party ID (cantonParticipantOnboardingRequest intent). */
  provider?: string;
  /** DTCC compliance party ID (cantonParticipantOnboardingRequest intent). */
  compliance?: string;
  /** DTCC registrar party ID (cantonParticipantOnboardingRequest intent). */
  registrar?: string;
  /** DTCC client onboarder party ID (cantonParticipantOnboardingRequest intent). */
  clientOnboarder?: string;
  /** Optional ISO 8601 expiration timestamp (cantonParticipantOnboardingRequest intent). */
  expirationIso?: string;
  /**
   * How a Zcash Unified Address recipient resolves ('shielded' or 'transparent').
   * ZEC-only: Wallet Platform requires it when the UA carries both shielded and
   * transparent receivers; threaded into the payment intent by
   * Zec.setCoinSpecificFieldsInIntent.
   */
  unifiedRecipientPreference?: UnifiedRecipientPreference;
}
export interface IntentRecipient {
  address: {
    address: string;
  };
  amount: {
    value: string | number;
    symbol: string;
  };
  data?: string;
  tokenData?: TokenTransferRecipientParams;
}
interface PopulatedIntentBase {
  intentType: string;
  sequenceId?: string;
  comment?: string;
  memo?: string;
  isTss?: boolean;
}

export interface PopulatedIntentForMessageSigning extends PopulatedIntentBase {
  isWalletConnectTx?: true;
  messageRaw: string;
  messageEncoded: string;
  custodianMessageId?: string;
  messageStandardType?: MessageStandardType;
  signerAddress?: string;
  /** Base64-encoded prepared transaction bytes required by Canton message signing. */
  preparedTransaction?: string;
}

export interface PopulatedIntentForTypedDataSigning extends PopulatedIntentBase {
  isWalletConnectTx?: true;
  messageRaw: string;
  messageEncoded: string;
  custodianMessageId?: string;
}

export interface PopulatedIntent extends PopulatedIntentBase, DefiIntentFields {
  stakingRequestId?: string;
  /**
   * Staking parameters persisted by Wallet Platform under the intent for staking
   * transactions (FLRP stake intents: nodeID/amount/durationSeconds, optional
   * rewardAddress). Surfaced into txParams.stakingOptions by resolveEffectiveTxParams
   * on signing paths that carry no caller txParams (CECHO-2904).
   */
  stakingOptions?: StakingOptions;
  recipients?: IntentRecipient[];
  /**
   * How a Zcash Unified Address recipient resolves ('shielded' or 'transparent').
   * ZEC payment intents only; Wallet Platform rejects dual-receiver UAs without it
   * (ZecPaymentIntent.unifiedRecipientPreference).
   */
  unifiedRecipientPreference?: UnifiedRecipientPreference;
  /** Canton split (fanout): number of equal-value holdings the unspents are split into. */
  numberOfSplits?: number;
  nonce?: string | number;
  token?: string;
  /** Solana confidentialTransfer intent: the operation WP builds (shield is sent as deposit, unshield as withdraw). */
  operation?: ConfidentialTransferWpOperation;
  /** Solana confidentialTransfer intent: destination owner address (transfer only). */
  recipientAddress?: string;
  enableTokens?: TokenEnablement[];
  /**
   * Solana confidential transfer: also run ConfigureAccount after ATA creation so the
   * address can hold a confidential balance. Defaults to true; ignored for CMB mints.
   */
  configureAccount?: boolean;
  unspents?: string[];
  fundsInAddressBalance?: string;
  /**
   * The receive address from which funds will be withdrawn.
   * This feature is supported only for specific coins, like ADA.
   */
  senderAddress?: string;
  // ETH & ETH-like params
  selfSend?: boolean;
  feeOptions?: FeeOption | EIP1559FeeOptions;
  /**
   * TIP-20 token address to use for paying transaction fees (Tempo only).
   * This is placed at the intent level, not nested in feeOptions.
   */
  feeToken?: string;
  hopParams?: HopParams;
  txid?: string;
  receiveAddress?: string;
  custodianTransactionId?: string;
  custodianMessageId?: string;
  tokenName?: string;
  /**
   * Custom Solana instructions for use with the customTx intent type.
   * Each instruction should contain programId, keys, and data fields.
   */
  solInstructions?: SolInstruction[];
  /**
   * Deconstructed Versioned Transaction data for Solana customTx intent type.
   * Contains compiled instructions, Address Lookup Tables, and static account keys.
   */
  solVersionedTransactionData?: SolVersionedTransactionData;
  /**
   * Solana wire-version marker for structured intents (SIMD-0296/0385): 1 = v1 envelope.
   */
  version?: 0 | 1;
  /**
   * Custom Aptos transaction for use with the customTx intent type.
   */
  aptosCustomTransactionParams?: aptosCustomTransactionParams;
  /**
   * Base64-encoded serialized transaction for Sui customTx intent.
   */
  rawTx?: string;
  txRequestId?: string;
  isTestTransaction?: boolean;
  isWalletConnectTx?: boolean;
  transferOfferId?: string;
  /**
   * Amount for intents that use a top-level amount instead of recipients (e.g. bridgeFunds).
   */
  amount?: { value: string; symbol: string } | string;
  /** Canton-specific params serialized into the cantonCommand intent payload. */
  cantonCommandParams?: CantonCommandParams;
  /** External settlement executor party ID (cantonBroadridgeStandingDelegation intent). */
  executorPartyId?: string;
  /** CIP-0127 lock kind (cantonGovernanceLockCreate intent). */
  lockKind?: CantonGovernanceLockCreateParams['lockKind'];
  /** CIP-0127 lock subject (cantonGovernanceLockCreate intent). */
  lockSubject?: string;
  /** Explicit zero-value merge (cantonGovernanceLockCreate intent). */
  merge?: boolean;
  /** CIP-0127 unlock amount in Canton base units, integer string (unlock intents). Memo-level data; the transfer amount is zero. */
  unlockAmount?: string;
  /** CIP-0127 vesting start timestamp (regular unlock intent). Absent for provisional unlocks. */
  vestingStartTime?: string;
  /** Canton party ID of the end investor to onboard or offboard (cantonEndInvestorOnboardingOffer / cantonEndInvestorOffboarding intents). */
  endInvestorPartyId?: string;
  /** Canton party IDs of end investors to add to or remove from a participant allow-list (cantonParticipantAllowListAdd / cantonParticipantAllowListRemove intents). */
  endInvestorPartyIds?: string[];
  /** Optional participant party ID hint for Canton allow-list operations. */
  participantPartyId?: string;
  /** Optional ParticipantService contract ID hint for Canton allow-list operations. */
  participantServiceCid?: string;
  /** Optional AllowList contract ID hint for Canton allow-list operations. */
  allowListCid?: string;
  /** Optional Credential contract ID hints for Canton allow-list operations. */
  credentialCids?: string[];
  /** Reason for rejecting the onboarding offer (cantonEndInvestorOnboardingReject intent). */
  reason?: string;
  /** DTCC operator party ID (cantonParticipantOnboardingRequest intent). */
  operator?: string;
  /** DTCC provider party ID (cantonParticipantOnboardingRequest intent). */
  provider?: string;
  /** DTCC compliance party ID (cantonParticipantOnboardingRequest intent). */
  compliance?: string;
  /** DTCC registrar party ID (cantonParticipantOnboardingRequest intent). */
  registrar?: string;
  /** DTCC client onboarder party ID (cantonParticipantOnboardingRequest intent). */
  clientOnboarder?: string;
  /** Optional ISO 8601 expiration timestamp (cantonParticipantOnboardingRequest intent). */
  expirationIso?: string;
  /** SOL authorize intent: new withdraw authority public key. */
  newWithdrawPublicKey?: string;
  /** SOL authorize intent: target stake account address. */
  stakeAccount?: string;
  /** SOL delegate/deactivate/unstake intent: single target stake account address. */
  stakingAddress?: string;
  /** SOL delegate/deactivate intent: target stake account addresses (multi-stake). */
  stakingAddresses?: string[];
  /** SOL delegate intent: target validator vote account address. */
  validatorAddress?: string;
}

export type TxRequestState =
  | 'pendingCommitment'
  | 'pendingApproval'
  | 'canceled'
  | 'rejected'
  | 'initialized'
  | 'pendingDelivery'
  | 'delivered'
  | 'pendingUserSignature'
  | 'signed';

export type TransactionState =
  | 'initialized'
  | 'pendingCommitment'
  | 'pendingSignature'
  | 'signed'
  | 'held'
  | 'delivered'
  | 'invalidSignature'
  | 'rejected';

// Type used to sign a TSS transaction
export type SignableTransaction = {
  // unsigned transaction in broadcast format
  serializedTxHex: string;
  // portion of a transaction used to generate a signature
  signableHex: string;
};

export interface ReplayProtectionOptions {
  chain: string | number;
  hardfork: string;
}

export type UnsignedTransactionTss = SignableTransaction & {
  // derivation path of the signer
  derivationPath: string;
  // transaction fees
  feeInfo?: Required<PrebuildTransactionFeeInfo>;
  coinSpecific?: Record<string, unknown>;
  parsedTx?: unknown;
  eip1559?: EIP1559FeeOptions;
  replayProtectionOptions?: ReplayProtectionOptions;
};

export type UnsignedMessageTss = {
  derivationPath: string;
  message: string;
};

export enum RequestType {
  tx,
  message,
}
export type SignedTx = {
  id: string;
  tx: string;
  publicKey?: string;
  signature?: string;
};

export type TxRequest = {
  txRequestId: string;
  walletId: string;
  walletType: WalletType;
  version: number;
  enterpriseId?: string;
  state: TxRequestState;
  date: string;
  userId: string;
  intent: unknown; // Should override with sig scheme specific intent
  pendingApprovalId?: string;
  policiesChecked: boolean;
  signatureShares?: SignatureShareRecord[];
  commitmentShares?: CommitmentShareRecord[];
  pendingTxHashes?: string[];
  txHashes?: string[];
  unsignedMessages?: UnsignedMessageTss[];
  // Only available in 'lite' version
  unsignedTxs: UnsignedTransactionTss[]; // Should override with blockchain / sig scheme specific unsigned tx
  // Only available in 'full' version
  transactions?: {
    state: TransactionState;
    unsignedTx: UnsignedTransactionTss; // Should override with blockchain / sig specific unsigned tx
    signatureShares: SignatureShareRecord[];
    signedTx?: SignedTx;
    commitmentShares?: CommitmentShareRecord[];
  }[];
  messages?: {
    state: TransactionState;
    signatureShares: SignatureShareRecord[];
    messageRaw: string;
    messageEncoded?: string;
    messageBroadcastable?: string;
    messageStandardType?: MessageStandardType;
    derivationPath: string;
    combineSigShare?: string;
    txHash?: string;
    commitmentShares?: CommitmentShareRecord[];
  }[];
  apiVersion?: TxRequestVersion;
  latest: boolean;
};

export type CreateKeychainParamsBase = {
  userGpgKey: SerializedKeyPair<string>;
  bitgoKeychain: Keychain;
  passphrase?: string;
  enterprise?: string;
  originalPasscodeEncryptionCode?: string;
  webauthnInfo?: WebauthnKeyEncryptionInfo;
  encryptionVersion?: EncryptionVersion;
  encryptionSession?: IEncryptionSession;
};

export type CreateBitGoKeychainParamsBase = Omit<CreateKeychainParamsBase, 'bitgoKeychain'>;

/**
 * Checks whether a ciphertext string is a v2 encryption envelope.
 */
export function isV2Envelope(ciphertext: string): boolean {
  try {
    return JSON.parse(ciphertext).v === 2;
  } catch {
    return false;
  }
}

export const SignatureShareType = {
  USER: 'user',
  BACKUP: 'backup',
  BITGO: 'bitgo',
} as const;

export type SignatureShareType = (typeof SignatureShareType)[keyof typeof SignatureShareType];

interface ShareBaseRecord {
  from: SignatureShareType;
  to: SignatureShareType;
  share: string;
}

export interface SignatureShareRecord extends ShareBaseRecord {
  vssProof?: string;
  privateShareProof?: string;
  publicShare?: string;
}

export const CommitmentType = {
  COMMITMENT: 'commitment',
  DECOMMITMENT: 'decommitment',
} as const;

export type CommitmentType = (typeof CommitmentType)[keyof typeof CommitmentType];

export interface CommitmentShareRecord extends ShareBaseRecord {
  type: CommitmentType;
}

export interface ExchangeCommitmentResponse {
  commitmentShare: CommitmentShareRecord;
}

export const EncryptedSignerShareType = {
  ENCRYPTED_SIGNER_SHARE: 'encryptedSignerShare',
  ENCRYPTED_R_SHARE: 'encryptedRShare',
} as const;

export type EncryptedSignerShareType = (typeof EncryptedSignerShareType)[keyof typeof EncryptedSignerShareType];

export interface EncryptedSignerShareRecord extends ShareBaseRecord {
  type: EncryptedSignerShareType;
}

export type BitgoPubKeyType = 'nitro' | 'onprem';

export type TSSParams = {
  txRequest: string | TxRequest; // can be either a string or TxRequest
  reqId: IRequestTracer;
  apiVersion?: ApiVersion;
  txParams?: TransactionParams;
  attestation?: AttestationPayload;
};

export type TSSParamsForMessage = TSSParams & {
  messageRaw: string;
  messageEncoded?: string;
  bufferToSign: Buffer;
};

/** At least one recipient (when using `recipientSource: TssTxRecipientSource.Explicit`). */
export type NonEmptyRecipientList = [ITransactionRecipient, ...ITransactionRecipient[]];

/** txParams including a non-empty recipients list for strict signing verification typing. */
export type TransactionParamsWithMandatoryRecipients = TransactionParams & {
  recipients: NonEmptyRecipientList;
};

export const TssTxRecipientSource = {
  /** Require txParams.recipients with at least one entry (enforced by TypeScript for this branch). */
  Explicit: 'explicit',
  /**
   * Default: txParams may be omitted or partial; verification uses coin-specific rules
   * (for example recipients from txRequest context).
   */
  Resolved: 'resolved',
} as const;

export type TssTxRecipientSource = (typeof TssTxRecipientSource)[keyof typeof TssTxRecipientSource];

export type TssSignTxExplicitRecipientParams = {
  txRequest: string | TxRequest;
  reqId: IRequestTracer;
  apiVersion?: ApiVersion;
  recipientSource: typeof TssTxRecipientSource.Explicit;
  txParams: TransactionParamsWithMandatoryRecipients;
  attestation?: AttestationPayload;
};

export type TssSignTxResolvedRecipientParams = {
  txRequest: string | TxRequest;
  reqId: IRequestTracer;
  apiVersion?: ApiVersion;
  recipientSource?: typeof TssTxRecipientSource.Resolved;
  txParams?: TransactionParams;
  attestation?: AttestationPayload;
};

/**
 * Parameters for TSS transaction signing ({@link ITssUtils.signTxRequest}).
 * Set {@link TssTxRecipientSource.Explicit} to require a non-empty txParams.recipients array at compile time.
 */
export type TssSignTxRequestParams = TssSignTxExplicitRecipientParams | TssSignTxResolvedRecipientParams;

export type TssSignTxRequestParamsWithPrv = TssSignTxRequestParams & {
  prv: string;
  mpcv2PartyId?: 0 | 1;
};

/**
 * @deprecated Use {@link TssSignTxRequestParamsWithPrv} instead. This alias exists for
 * backwards compatibility and will be removed in a future major release.
 */
export type TSSParamsWithPrv = TssSignTxRequestParamsWithPrv;

export type TSSParamsForMessageWithPrv = TSSParamsForMessage & {
  prv: string;
  mpcv2PartyId?: 0 | 1;
};

export interface BitgoHeldBackupKeyShare {
  commonKeychain?: string;
  id: string;
  keyShares: ApiKeyShare[];
}

export interface BackupKeyShare {
  bitGoHeldKeyShares?: BitgoHeldBackupKeyShare;
  userHeldKeyShare?: KeyShare;
}

export interface BitgoGPGPublicKey {
  name: string;
  publicKey: string;
  mpcv2PublicKey?: string;
  eddsaMpcv2PublicKey?: string;
  redpallasMpcv2PublicKey?: string;
  enterpriseId: string;
}

export interface MPCTx {
  serializedTx: string;
  scanIndex?: number;
  coin?: string;
  signableHex?: string;
  derivationPath?: string;
  parsedTx?: ParsedTransaction;
  feeInfo?: Required<PrebuildTransactionFeeInfo>;
  coinSpecific?: {
    firstValid?: number;
    maxDuration?: number;
    commonKeychain?: string;
    lastScanIndex?: number;
  };
  // the amount recovered using WRW
  recoveryAmount?: string;
  // the transaction signature used for broadcasting the transaction
  signature?: string;
}

export interface MPCRecoveryOptions {
  userKey?: string; // Box A
  backupKey?: string; // Box B
  bitgoKey: string; // Box C - this is bitgo's xpub and will be used to derive their root address
  recoveryDestination: string;
  walletPassphrase?: string;
  seed?: string;
  index?: number;
  // the starting receive address index to scan from for WRW recovery
  startingScanIndex?: number;
  // the number of addresses to scan from the starting index
  scan?: number;
  // token contract address of the token to recover
  tokenContractAddress?: string;
  apiKey?: string;
}

export interface MPCConsolidationRecoveryOptions {
  userKey?: string; // Box A
  backupKey?: string; // Box B
  bitgoKey: string; // Box C
  walletPassphrase?: string;
  startingScanIndex?: number; // default to 1 (inclusive)
  endingScanIndex?: number; // default to startingScanIndex + 20 (exclusive)
  seed?: string;
  tokenContractAddress?: string;
}

export interface MPCSweepTxs {
  txRequests: RecoveryTxRequest[];
}

export interface RecoveryTxRequest {
  txRequestId?: string;
  walletCoin: string;
  transactions: MPCUnsignedTx[] | OvcTransaction[];
}

export interface MPCUnsignedTx {
  unsignedTx: MPCTx;
  signatureShares: [];
}

export interface MPCSweepRecoveryOptions {
  signatureShares: SignatureShares[];
}

interface SignatureShares {
  txRequest: RecoveryTxRequest;
  tssVersion: string;
  ovc: Ovc[];
}

interface OvcTransaction {
  unsignedTx: MPCTx;
  signatureShares: SignatureShareRecord[];
  signatureShare: SignatureShare;
}

interface SignatureShare {
  from: string;
  to: string;
  share: string;
  publicShare: string;
}

interface Ovc {
  eddsaSignature: Signature;
  ecdsaSignature?: EcdsaSignature;
  eddsaMpcv2Signature?: string; // raw 64-byte Ed25519 signature, hex-encoded (OVC 5-pass output)
}

export interface MPCTxs {
  transactions: MPCTx[];
  lastScanIndex?: number;
}

export interface OvcInput {
  address: string;
  value: number;
  valueString: string;
}

export interface OvcOutput {
  address: string;
  valueString: string;
  coinName?: string;
}

export type BackupGpgKey = SerializedKeyPair<string> | Key;

/**
 * Common Interface for implementing signature scheme specific
 * util functions
 */
export interface ITssUtils<KeyShare = EDDSA.KeyShare> {
  createBitgoHeldBackupKeyShare(
    userGpgKey: SerializedKeyPair<string>,
    enterprise: string | undefined
  ): Promise<BitgoHeldBackupKeyShare>;
  finalizeBitgoHeldBackupKeyShare(
    keyId: string,
    commonKeychain: string,
    userKeyShare: KeyShare,
    bitgoKeychain: Keychain,
    gpgKey: SerializedKeyPair<string>,
    bitgoPublicGpgKey?: Key
  ): Promise<BitgoHeldBackupKeyShare>;
  createUserKeychain(params: CreateKeychainParamsBase): Promise<Keychain>;
  createBackupKeychain(params: CreateKeychainParamsBase): Promise<Keychain>;
  createBitgoKeychain(params: CreateBitGoKeychainParamsBase): Promise<Keychain>;
  createKeychains(params: {
    passphrase: string;
    enterprise?: string;
    originalPasscodeEncryptionCode?: string;
    isThirdPartyBackup?: boolean;
    encryptionVersion?: EncryptionVersion;
  }): Promise<KeychainsTriplet>;
  signTxRequest(params: TssSignTxRequestParamsWithPrv): Promise<TxRequest>;
  signTxRequestForMessage(params: TSSParams): Promise<TxRequest>;
  signEddsaTssUsingExternalSigner(
    txRequest: string | TxRequest,
    externalSignerCommitmentGenerator: CustomCommitmentGeneratingFunction,
    externalSignerRShareGenerator: CustomRShareGeneratingFunction,
    externalSignerGShareGenerator: CustomGShareGeneratingFunction,
    reqId?: IRequestTracer,
    attestation?: TSSParams['attestation']
  ): Promise<TxRequest>;
  signEcdsaTssUsingExternalSigner(
    params: TSSParams | TSSParamsForMessage,
    requestType: RequestType,
    externalSignerPaillierModulusGetter: CustomPaillierModulusGetterFunction,
    externalSignerKShareGenerator: CustomKShareGeneratingFunction,
    externalSignerMuDeltaShareGenerator: CustomMuDeltaShareGeneratingFunction,
    externalSignerSShareGenerator: CustomSShareGeneratingFunction
  ): Promise<TxRequest>;
  createCommitmentShareFromTxRequest(params: {
    txRequest: TxRequest;
    prv: string;
    walletPassphrase: string;
    bitgoGpgPubKey: string;
  }): Promise<{
    userToBitgoCommitment: CommitmentShareRecord;
    encryptedSignerShare: EncryptedSignerShareRecord;
    encryptedUserToBitgoRShare: EncryptedSignerShareRecord;
  }>;
  createRShareFromTxRequest(params: {
    txRequest: TxRequest;
    walletPassphrase: string;
    encryptedUserToBitgoRShare: EncryptedSignerShareRecord;
  }): Promise<{ rShare: SignShare }>;
  createGShareFromTxRequest(params: {
    txRequest: TxRequest;
    prv: string;
    bitgoToUserRShare: SignatureShareRecord;
    userToBitgoRShare: SignShare;
    bitgoToUserCommitment: CommitmentShareRecord;
  }): Promise<GShare>;
  prebuildTxWithIntent(
    params: PrebuildTransactionWithIntentOptions,
    apiVersion?: TxRequestVersion,
    preview?: boolean
  ): Promise<TxRequest>;
  deleteSignatureShares(txRequestId: string): Promise<SignatureShareRecord[]>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sendTxRequest(txRequestId: string): Promise<any>;
  recreateTxRequest(txRequestId: string, decryptedPrv: string, reqId: IRequestTracer): Promise<TxRequest>;
  getTxRequest(txRequestId: string): Promise<TxRequest>;
  supportedTxRequestVersions(): TxRequestVersion[];
  supportsVerifyKey(): boolean;
  verifyKey(params: { prv: string; commonKeychain: string }): Promise<boolean>;
}
