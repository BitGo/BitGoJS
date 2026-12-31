import type { AttestationPayload } from './BuildParams';
import { EncryptionVersion, IRequestTracer } from '../../api';
import { CreateLightningInvoiceParams, LightningInvoiceResponse } from '../../lightning';
import {
  IBaseCoin,
  ITransactionRecipient,
  Message,
  SignedMessage,
  SignedTransaction,
  TransactionParams,
  TransactionPrebuild,
  VerificationOptions,
  TypedData,
  NFTTransferOptions,
  UnifiedRecipientPreference,
} from '../baseCoin';
import { BitGoBase } from '../bitgoBase';
import { KeyEncryptionUpgradeResult, Keychain, KeychainWithEncryptedPrv } from '../keychain';
import { IPendingApproval, PendingApprovalData } from '../pendingApproval';
import { IDefiVault } from '../defi';
import { IGoStakingWallet, IStakingWallet } from '../staking';
import { ITradingAccount } from '../trading';
import {
  CantonCommandParams,
  CantonGovernanceLockCreateParams,
  CantonGovernanceLockProvisionalUnlockParams,
  CantonGovernanceLockUnlockParams,
  CustomCommitmentGeneratingFunction,
  CustomEddsaMPCv2SigningRound1GeneratingFunction,
  CustomEddsaMPCv2SigningRound2GeneratingFunction,
  CustomEddsaMPCv2SigningRound3GeneratingFunction,
  CustomGShareGeneratingFunction,
  CustomKShareGeneratingFunction,
  CustomMPCv2SigningRound1GeneratingFunction,
  CustomMPCv2SigningRound2GeneratingFunction,
  CustomMPCv2SigningRound3GeneratingFunction,
  CustomMuDeltaShareGeneratingFunction,
  CustomPaillierModulusGetterFunction,
  CustomRShareGeneratingFunction,
  CustomSShareGeneratingFunction,
  TokenEnablement,
  TokenTransferRecipientParams,
  TxRequest,
} from '../utils';
import { SerializedNtilde } from '../../account-lib/mpc/tss/ecdsa/types';
import { IAddressBook } from '../address-book';
import { WalletUser, AddressQueryResult } from '@bitgo/public-types';
import { SubmitTransactionResponse } from '../inscriptionBuilder';

export interface MaximumSpendableOptions {
  minValue?: number | string;
  maxValue?: number | string;
  minHeight?: number;
  minConfirms?: number;
  enforceMinConfirmsForChange?: boolean;
  feeRate?: number;
  maxFeeRate?: number;
  recipientAddress?: string;
  limit?: number;
  target?: number | string;
  plainTarget?: number;
}

export interface MaximumSpendable {
  maximumSpendable: number;
  coin: string;
}

export interface Memo {
  value: string;
  type: string;
}

export interface BuildConsolidationTransactionOptions extends PrebuildTransactionOptions, WalletSignTransactionOptions {
  consolidateAddresses?: string[];
  consolidationMode?: 'single-asset' | 'legacy-multi-asset';
}

export interface ResourceDelegationEntry {
  receiverAddress: string;
  amount: string;
  /** Resource type to delegate (e.g. 'ENERGY', 'BANDWIDTH'). */
  resource: string;
}

export interface BuildResourceDelegationTransactionOptions
  extends PrebuildTransactionOptions,
    WalletSignTransactionOptions {
  delegations: ResourceDelegationEntry[];
}

export interface BuildResourceUndelegationTransactionOptions
  extends PrebuildTransactionOptions,
    WalletSignTransactionOptions {
  // receiverAddress denotes the account to undelegate FROM
  undelegations: ResourceDelegationEntry[];
}

export interface ResourceManagementSendResult {
  txid?: string;
  status?: string;
  tx?: string;
  txRequestId?: string;
  pendingApprovalId?: string;
}

export interface BuildResourceManagementTransactionResult {
  prebuilds: PrebuildTransactionResult[];
  buildFailures: { message: string; receiverAddress?: string }[];
}

export interface BuildTokenEnablementOptions extends PrebuildTransactionOptions {
  enableTokens: TokenEnablement[];
}

type BaseBalance = {
  balanceString: string;
  confirmedBalanceString: string;
  spendableBalanceString: string;
};

export type NftBalance = BaseBalance & {
  type: string;
  metadata: {
    name: string;
    tokenContractAddress: string;
  };
  collections: {
    // map tokenId to balance of token
    [tokenId: string]: number;
  };
};

export type ApiVersion = 'lite' | 'full';

/** Parameters for sBTC bridging (BTC to sBTC). */
export interface SbtcBridgingParams {
  /** Amount in satoshis to bridge */
  amount: number | string;
  /** Stacks recipient address */
  stacksRecipient: string;
  /** Maximum fee in satoshis */
  maxFee: number | string;
  /** Lock time for the bridging transaction */
  lockTime: number;
}

/** Parameters for cross-chain bridging transactions. */
export interface BridgingParams {
  sbtc?: SbtcBridgingParams;
}

export interface PrebuildTransactionOptions {
  reqId?: IRequestTracer;
  recipients?: {
    address: string;
    amount: string | number;
    tokenName?: string;
    tokenData?: TokenTransferRecipientParams;
  }[];
  numBlocks?: number;
  maxFeeRate?: number;
  minConfirms?: number;
  enforceMinConfirmsForChange?: boolean;
  targetWalletUnspents?: number;
  minValue?: number | string;
  maxValue?: number | string;
  sequenceId?: string;
  lastLedgerSequence?: number;
  ledgerSequenceDelta?: number;
  gasPrice?: number;
  noSplitChange?: boolean;
  unspents?: any[];
  /**
   * The receive address from which funds will be withdrawn.
   * This feature is supported only for specific coins, like ADA.
   */
  senderAddress?: string;
  /**
   * Solana wire-version marker for structured intents (SIMD-0296/0385): 1 builds the
   * v1 envelope server-side, 0/absent keeps the v0 path. Forwarded to the intent as
   * `version`; only the SOL coin consumes it.
   */
  version?: 0 | 1;

  /**
   * User IDs of the Video ID approvers selected for this withdrawal. Each must be in the enterprise's
   * approved Video ID user list. When omitted, the "Video ID required" email goes to the enterprise's
   * primary contact. Currently forwarded for TSS `transfer` and `transfertoken` transactions only.
   */
  videoApprovers?: string[];

  /**
   * The wallet ID of the sender wallet when sender wallet is different from current wallet id.
   * @type {string}
   * @default {undefined}
   * @description For BTC unstaking, the sender wallet(a descriptor wallet) is different from original wallet
   * */
  senderWalletId?: string;

  messages?: { address: string; message: string }[];
  changeAddress?: string;
  allowExternalChangeAddress?: boolean;
  type?: string;
  closeRemainderTo?: string;
  nonParticipation?: boolean;
  validFromBlock?: number;
  validToBlock?: number;
  instant?: boolean;
  memo?: Memo;
  addressType?: string;
  changeAddressType?: string;
  hop?: boolean;
  walletPassphrase?: string;
  reservation?: {
    expireTime?: string;
    pendingApprovalId?: string;
  };
  offlineVerification?: boolean;
  walletContractAddress?: string;
  idfSignedTimestamp?: string;
  idfUserId?: string;
  idfVersion?: number;
  comment?: string;
  /** WebAuthn proof for a withdrawal; pass-through only. */
  attestation?: AttestationPayload;
  [index: string]: unknown;
  tokenName?: string;
  nftCollectionId?: string;
  nftId?: string;
  enableTokens?: TokenEnablement[];
  /**
   * Solana CT: also run ConfigureAccount after ATA creation (TDD decision #25).
   * Opt-out flag for non-CMB mints; default true server-side. CMB mints always configure.
   */
  configureAccount?: boolean;
  nonce?: string;
  preview?: boolean;
  eip1559?: EIP1559;
  gasLimit?: number;
  lowFeeTxid?: string;
  receiveAddress?: string;
  isTss?: boolean;
  custodianTransactionId?: string;
  apiVersion?: ApiVersion;
  stakingParams?: unknown;
  /**
   * PoX-5 unstaking parameters, e.g. `{ pox5: { branch: 'early-exit', principalPreimage } }`.
   */
  unstakingParams?: unknown;
  /**
   * If set to false, sweep all funds including the required minimums for address(es). E.g. Polkadot (DOT) requires 1 DOT minimum.
   */
  keepAlive?: boolean;
  /**
   * This comment applies to UTXO coins. It's asking which transaction format to use:
   * the legacy format defined by bitcoinjs-lib, or the 'psbt' format, which follows the BIP-174.
   */
  txFormat?: 'legacy' | 'psbt' | 'psbt-lite';
  /**
   * how to resolve a Unified Address recipient for zec.
   */
  unifiedRecipientPreference?: UnifiedRecipientPreference;
  /**
   * Custom Solana instructions to include in the transaction.
   * Each instruction contains a program ID, accounts array, and data buffer.
   */
  solInstructions?: {
    programId: string;
    keys: {
      pubkey: string;
      isSigner: boolean;
      isWritable: boolean;
    }[];
    data: string;
  }[];
  /**
   * Solana versioned transaction data for building transactions with Address Lookup Tables.
   * Contains compiled instructions, address lookup tables, static account keys, and message header.
   */
  solVersionedTransactionData?: {
    versionedInstructions: {
      programIdIndex: number;
      accountKeyIndexes: number[];
      data: string;
    }[];
    addressLookupTables: {
      accountKey: string;
      writableIndexes: number[];
      readonlyIndexes: number[];
    }[];
    staticAccountKeys: string[];
    messageHeader: {
      numRequiredSignatures: number;
      numReadonlySignedAccounts: number;
      numReadonlyUnsignedAccounts: number;
    };
    recentBlockhash?: string;
    /** Transaction version. Absent or 0 = v0 (existing), 1 = v1 */
    version?: 0 | 1;
    /** V1 transaction config. Required when version === 1 */
    transactionConfig?: {
      computeUnitLimit: number | null;
      heapSize: number | null;
      loadedAccountsDataSizeLimit: number | null;
      priorityFee: number | null;
    };
  };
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
  qr?: boolean;
  transferOfferId?: string;
  /**
   * Amount for intents that use a top-level amount instead of recipients (e.g. bridgeFunds).
   * Named intentAmount to avoid collision with SendOptions.amount which is string | number.
   */
  intentAmount?: { value: string; symbol: string };
  /**
   * TIP-20 token address to use for paying transaction fees (Tempo only).
   * When specified, fees will be deducted in this token instead of the native currency.
   */
  feeToken?: string;
  /**
   * Parameters for bridging transactions (e.g., BTC to sBTC).
   * Used with type: 'bridging' for cross-chain bridging operations.
   */
  bridgingParams?: BridgingParams;
  /**
   * ERC-7984 wrap / wrapApprove parameters (`type: 'wrapApprove' | 'wrap'`).
   * Passed through to WP as tokenName + amount on the intent.
   */
  wrapParams?: {
    tokenName: string;
    amount: string;
  };
  /**
   * ERC-7984 unwrap (unshield) parameters (`type: 'unwrap'`).
   * Passed through to WP as tokenName + amount on the intent.
   */
  unwrapParams?: {
    tokenName: string;
    amount: string;
  };
  /**
   * Solana confidential transfer (`type: 'confidentialTransfer'`): `transfer` to another owner, `shield` (public to
   * private) or `unshield` (private to public). A transfer takes the usual single entry of `recipients` (destination
   * owner address, exact amount in base units as a positive integer string, token name). A shield or an unshield
   * moves the sender's own balance and takes no recipients: pass `tokenName` and `amount` instead.
   */
  operation?: 'transfer' | 'shield' | 'unshield';
  /**
   * Solana confidential shield / unshield: exact amount in base units. It must be a positive integer string (a number
   * is rejected); the type is wider only because `SendOptions.amount` is `string | number`.
   */
  amount?: string | number;
  /**
   * Parameters for executing DAML commands on Canton.
   */
  cantonCommandParams?: CantonCommandParams;
  /**
   * CIP-0127 create-lock / top-up / merge parameters (cantonGovernanceLockCreate intent). The backend builds the
   * protocol memo and selects input holdings, so none of those are accepted here. `amount` accepts the shared
   * `{ value, symbol }` shape or a plain string; either way the value is a Canton base-unit integer string
   * (`1 CC = 10^10`), and the SDK unwraps it without rescaling before building the intent.
   */
  cantonGovernanceLockParams?: CantonGovernanceLockCreateInput;
  /**
   * CIP-0127 regular unlock parameters (cantonGovernanceLockUnlock intent). `unlockAmount` accepts the shared
   * `{ value, symbol }` shape or a plain string; either way the value is a Canton base-unit integer string
   * (`1 CC = 10^10`), and the SDK unwraps it without rescaling before building the intent.
   */
  cantonGovernanceLockUnlockParams?: CantonGovernanceLockUnlockInput;
  /** CIP-0127 provisional FA unlock parameters (cantonGovernanceLockProvisionalUnlock intent). Same `unlockAmount` shapes. */
  cantonGovernanceLockProvisionalUnlockParams?: CantonGovernanceLockProvisionalUnlockInput;
  /** External settlement executor party ID (cantonBroadridgeStandingDelegation intent). */
  executorPartyId?: string;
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
}

/**
 * Client input for a CIP-0127 create-lock, top-up, or explicit zero-value merge. Identical to
 * `CantonGovernanceLockCreateParams` except `amount` also accepts the shared `{ value, symbol }` component
 * shape (value is a Canton base-unit integer string, `1 CC = 10^10`); the SDK unwraps it to the plain string the intent carries.
 */
export interface CantonGovernanceLockCreateInput extends Omit<CantonGovernanceLockCreateParams, 'amount'> {
  amount: string | { value: string; symbol: string };
}

/** Client input for a CIP-0127 regular unlock; `unlockAmount` also accepts the shared `{ value, symbol }` component shape. */
export interface CantonGovernanceLockUnlockInput extends Omit<CantonGovernanceLockUnlockParams, 'unlockAmount'> {
  unlockAmount: string | { value: string; symbol: string };
}

/** Client input for a CIP-0127 provisional FA unlock; `unlockAmount` also accepts the shared `{ value, symbol }` component shape. */
export interface CantonGovernanceLockProvisionalUnlockInput
  extends Omit<CantonGovernanceLockProvisionalUnlockParams, 'unlockAmount'> {
  unlockAmount: string | { value: string; symbol: string };
}

export interface PrebuildAndSignTransactionOptions extends PrebuildTransactionOptions, WalletSignTransactionOptions {
  prebuildTx?: string | PrebuildTransactionResult;
  verification?: VerificationOptions;
}

/** Fee fields returned on {@link PrebuildTransactionResult} (withdraw / send previews). */
export type PrebuildTransactionFeeInfo = {
  fee?: number;
  feeString?: string;
};

export type PrebuildTransactionResult = TransactionPrebuild & {
  walletId: string;
  // Consolidate ID is used for consolidate account transactions and indicates if this is
  // a consolidation and what consolidate group it should be referenced by.
  consolidateId?: string;
  stakingRequestId?: string;
  consolidationDetails?: {
    senderAddressIndex: number;
  };
  feeInfo?: PrebuildTransactionFeeInfo;
  pendingApprovalId?: string;
  reqId?: IRequestTracer;
  payload?: string;
  stakingParams?: unknown;
  recipients?: ITransactionRecipient[];
};

export interface CustomSigningFunction {
  (params: {
    coin: IBaseCoin;
    txPrebuild: TransactionPrebuild;
    pubs?: string[];
    derivationSeed?: string;
    signingStep?: 'signerNonce' | 'signerSignature' | 'cosignerNonce';
  }): Promise<SignedTransaction>;
}

export interface UpgradeUserKeyEncryptionOptions {
  /** The wallet passphrase that decrypts the user key. */
  walletPassphrase: string;
  reqId?: IRequestTracer;
}

export interface WalletSignBaseOptions {
  reqId?: IRequestTracer;
  prv?: string;
  pubs?: string[];
  txRequestId?: string;
  cosignerPub?: string;
  isLastSignature?: boolean;
  customSigningFunction?: CustomSigningFunction;
  bulk?: boolean;
  /**
   * Upgrade the stored encryption of your user key to the latest format after signing with your
   * wallet passphrase. Defaults to the `upgradeEncryptionOnSign` setting.
   */
  upgradeEncryption?: boolean;
}

export interface WalletSignTransactionOptions extends WalletSignBaseOptions {
  /** Optional WebAuthn proof for the first TSS withdrawal-signing round; pass-through only. */
  attestation?: AttestationPayload;
  txPrebuild?: TransactionPrebuild;
  customCommitmentGeneratingFunction?: CustomCommitmentGeneratingFunction;
  customRShareGeneratingFunction?: CustomRShareGeneratingFunction;
  customGShareGeneratingFunction?: CustomGShareGeneratingFunction;
  customPaillierModulusGeneratingFunction?: CustomPaillierModulusGetterFunction;
  customKShareGeneratingFunction?: CustomKShareGeneratingFunction;
  customMuDeltaShareGeneratingFunction?: CustomMuDeltaShareGeneratingFunction;
  customSShareGeneratingFunction?: CustomSShareGeneratingFunction;
  customMPCv2SigningRound1GenerationFunction?: CustomMPCv2SigningRound1GeneratingFunction;
  customMPCv2SigningRound2GenerationFunction?: CustomMPCv2SigningRound2GeneratingFunction;
  customMPCv2SigningRound3GenerationFunction?: CustomMPCv2SigningRound3GeneratingFunction;
  customEddsaMPCv2SigningRound1GenerationFunction?: CustomEddsaMPCv2SigningRound1GeneratingFunction;
  customEddsaMPCv2SigningRound2GenerationFunction?: CustomEddsaMPCv2SigningRound2GeneratingFunction;
  customEddsaMPCv2SigningRound3GenerationFunction?: CustomEddsaMPCv2SigningRound3GeneratingFunction;
  apiVersion?: ApiVersion;
  multisigTypeVersion?: 'MPCv2';
  walletPassphrase?: string;
  /**
   * Optional transaction verification parameters. When provided, the transaction will be verified
   * using verifyTransaction before signing.
   */
  verifyTxParams?: {
    txParams: TransactionParams;
    verification?: VerificationOptions;
  };
  [index: string]: unknown;
}

interface WalletSignMessageBase extends WalletSignBaseOptions {
  /**
   * Identifies a new WalletConnect message signing request for classification, not authorization.
   * When resuming an existing request by txRequestId, its original metadata is retained.
   */
  isWalletConnectTx?: true;
  walletPassphrase?: string;
  custodianMessageId?: string;
  customPaillierModulusGeneratingFunction?: CustomPaillierModulusGetterFunction;
  customKShareGeneratingFunction?: CustomKShareGeneratingFunction;
  customMuDeltaShareGeneratingFunction?: CustomMuDeltaShareGeneratingFunction;
  customSShareGeneratingFunction?: CustomSShareGeneratingFunction;
}

export interface WalletSignMessageOptions extends WalletSignMessageBase {
  message?: Message;
}

export interface WalletSignTypedDataOptions extends WalletSignMessageBase {
  typedData: TypedData;
}

export interface SignAndSendTxRequestOptions {
  txRequestId: string;
  walletPassphrase: string;
  isTxRequestFull: boolean;
  /**
   * Optional WebAuthn proof from the current signer for the request's withdrawal intent;
   * pass-through only. Sent on the first signing round only, never on the lite submit.
   */
  attestation?: AttestationPayload;
}

export interface SignAndSendMessageTxRequestOptions {
  txRequestId: string;
  walletPassphrase: string;
  reqId?: IRequestTracer;
}

export interface GetUserPrvOptions {
  keychain?: Keychain;
  key?: Keychain;
  prv?: string;
  coldDerivationSeed?: string;
  walletPassphrase?: string;
}

export interface VerifyKeyOptions {
  /**
   * User TSS signing material: the same string that would be passed as `prv` when signing a
   * transaction. TSS EdDSA (MPCv1) wallets only.
   */
  prv: string;
  reqId?: IRequestTracer;
}

export interface VerifyKeyResult {
  /**
   * Whether the signing material recombines to the wallet's commonKeychain. A consistency
   * check, not proof of possession — never use it as an authorization signal.
   */
  match: boolean;
}

export interface WalletCoinSpecific {
  tokenFlushThresholds?: any;
  addressVersion?: number;
  baseAddress?: string;
  rootAddress?: string;
  customChangeWalletId: string;
  walletVersion?: number;
  hashAlgorithm?: string;
  pendingEcdsaTssInitialization?: boolean;
  features?: string[];
  freezeDepositsFromShielded?: boolean;
  userKeySigningRequired?: boolean;
  /**
   * Lightning coin specific data starts
   */
  keys?: string[];
  encryptedSignerAdminMacaroon?: string | null;
  encryptedSignerMacaroon?: string | null;
  watchOnlyExternalIp?: string | null;
  signerHost?: string | null;
  encryptedSignerTlsKey?: string | null;
  signerTlsCert?: string | null;
  watchOnlyAccounts?: Record<string, unknown> | null;
  signedUserAuthKey?: string;
  /**
   * Lightning coin specific data ends
   */
}

export interface PaginationOptions {
  page?: number;
  prevId?: string;
  limit?: number;
}

export interface GetTransactionOptions extends PaginationOptions {
  txHash?: string;
  includeRbf?: boolean;
}

export interface GetPotentialStuckTxsOptions {
  /** Only return transactions unconfirmed longer than this many minutes. */
  minUnconfirmedMinutes?: number;
  /** Only return transactions unconfirmed longer than this many blocks. */
  minUnconfirmedBlocks?: number;
  expandSendTransferMetadata?: boolean;
  txid?: string;
}

export interface GetPotentialStuckTxsResult {
  txId?: string;
  cause?: string;
  message?: string;
  nonce?: number;
  txHex?: string;
  txType?: string;
  sendTransfer?: Record<string, unknown>;
  gasAccelerationFee?: {
    gasPrice?: string;
    maxFeePerGas?: string;
    maxPriorityFeePerGas?: string;
  };
  userActionDisabled?: boolean;
  rbf?: boolean;
  coin?: string;
  wallet?: string;
  isFeeAddress?: boolean;
}

export interface TransfersOptions extends PaginationOptions {
  txHash?: string;
  allTokens?: boolean;
  searchLabel?: string;
  address?: string[] | string;
  dateGte?: string;
  dateLt?: string;
  valueGte?: number;
  valueLt?: number;
  includeHex?: boolean;
  state?: string[] | string;
  type?: string;
  decorateUtxoSpecificFields?: boolean;
}

export interface GetTransferOptions {
  id?: string;
}

export interface TransferBySequenceIdOptions {
  sequenceId?: string;
}

export interface UnspentsOptions extends PaginationOptions {
  minValue?: number | string;
  maxValue?: number | string;
  minHeight?: number;
  minConfirms?: number;
  target?: number | string;
  segwit?: boolean;
  chains?: number[];
  unspentIds?: string[];
}

export interface ManageUnspentReservationOptions {
  create?: {
    unspentIds: string[];
    expireTime: string;
  };
  modify?: {
    unspentIds: string[];
    changes: {
      expireTime: string;
    };
  };
  delete?: {
    id: string;
  };
}

export interface ConsolidateUnspentsOptions extends WalletSignTransactionOptions {
  walletPassphrase?: string;
  xprv?: string;
  minValue?: number | string;
  maxValue?: number | string;
  minHeight?: number;
  numUnspentsToMake?: number;
  feeTxConfirmTarget?: number;
  limit?: number;
  minConfirms?: number;
  enforceMinConfirmsForChange?: boolean;
  feeRate?: number;
  maxFeeRate?: number;
  maxFeePercentage?: number;
  comment?: string;
  otp?: string;
  targetAddress?: string;
  bulk?: boolean;
  [index: string]: unknown;
}

export interface FanoutUnspentsOptions extends WalletSignTransactionOptions {
  walletPassphrase?: string;
  xprv?: string;
  minValue?: number | string;
  maxValue?: number | string;
  minHeight?: number;
  maxNumInputsToUse?: number;
  unspents?: string[];
  numUnspentsToMake?: number;
  minConfirms?: number;
  enforceMinConfirmsForChange?: boolean;
  feeRate?: number;
  maxFeeRate?: number;
  maxFeePercentage?: number;
  feeTxConfirmTarget?: number;
  comment?: string;
  otp?: string;
  targetAddress?: string;
  [index: string]: unknown;
}

export interface SweepOptions {
  address?: string;
  walletPassphrase?: string;
  xprv?: string;
  otp?: string;
  feeRate?: number;
  maxFeeRate?: number;
  feeTxConfirmTarget?: number;
  allowPartialSweep?: boolean;
  [index: string]: unknown;
}

export interface FreezeOptions {
  duration?: number;
}

export interface TransferCommentOptions {
  id?: string;
  comment?: string;
}

export interface AddressesOptions extends PaginationOptions {
  mine?: boolean;
  sort?: number;
  labelContains?: string;
  segwit?: boolean;
  chains?: number[];
  includeBalances?: boolean;
  includeTokens?: boolean;
  includeTotalAddressCount?: boolean;
  returnBalancesForToken?: string;
  pendingDeployment?: boolean;
}

export interface AddressesByBalanceOptions extends PaginationOptions {
  token?: string;
  nftCollectionId?: string;
  nftId?: string;
  sort?: number;
}

export interface GetAddressOptions {
  address?: string;
  id?: string;
  reqId?: IRequestTracer;
}

export interface DeployForwardersOptions {
  address?: string;
  id?: string;
}

export interface FundForwardersOptions {
  forwarderAddress: string;
  amount?: string;
}

export interface FundForwarderParams {
  forwarders: FundForwardersOptions[];
}

export interface FlushForwarderTokenOptions {
  address?: string;
  id?: string;
  tokenName: string;
  gasPrice?: number;
  eip1559?: {
    maxPriorityFeePerGas: number;
    maxFeePerGas: number;
  };
}

export interface ForwarderBalance {
  address: string;
  balance: string;
}

export interface ForwarderBalanceOptions {
  minimumBalance?: number;
  maximumBalance?: number;
}

export interface GetAccountResourcesOptions {
  addresses: string[];
  destinationAddress?: string;
}

export interface AccountResourceInfo {
  address: string;
  freeBandwidthAvailable: number;
  freeBandwidthUsed: number;
  stakedBandwidthAvailable: number;
  stakedBandwidthUsed: number;
  energyAvailable: number;
  energyUsed: number;
  resourceDeficitForAssetTransfer?: {
    bandwidthDeficit: number;
    bandwidthSunRequired: string;
    energyDeficit?: number;
    energySunRequired?: string;
  };
  maxResourcesDelegatable?: {
    bandwidthSun: string;
    energySun: string;
  };
}

export interface FailedAddressInfo {
  address: string;
  error: string;
}

export interface GetAccountResourcesResponse {
  resources: AccountResourceInfo[];
  failedAddresses: FailedAddressInfo[];
}

export interface GetResourceDelegationsOptions {
  type?: 'outgoing' | 'incoming';
  resource?: string;
  limit?: number;
  nextBatchPrevId?: string;
}

export interface DelegationRecord {
  id: string;
  coin: string;
  ownerAddress: string;
  receiverAddress: string;
  resource: 'ENERGY' | 'BANDWIDTH';
  balance: string;
  updatedAt: string;
}

export interface GetResourceDelegationsResponse {
  address: string;
  coin: string;
  delegations: {
    outgoing: DelegationRecord[];
    incoming: DelegationRecord[];
    nextBatchPrevId?: string;
  };
}

export type TokenStatusMode = 'live' | 'operational';

export interface GetTokenStatusOptions {
  /** Configured ERC-3643 token identifier, e.g. `hteth:erc3643`. */
  token: string;
  /** Owned address record id; omit for the canonical base address. */
  addressId?: string;
  /** Include the latest flush projection in live mode; ignored by operational mode (always returns it). */
  includeFlush?: boolean;
  /** Read mode, default `live`. Operational returns only the persisted projection with no chain RPC. */
  mode?: TokenStatusMode;
}

export interface ListTokenReceiveAddressesOptions {
  /** Configured ERC-3643 token identifier, e.g. `hteth:erc3643`. */
  token: string;
  /** Page size 1..50 (server limit). */
  limit?: number;
  /** Opaque pagination cursor from a previous `nextBatchPrevId`. */
  prevId?: string;
}

export type TokenStatusFact<T> =
  | { status: 'available'; value: T }
  | { status: 'unavailable'; reason: string; retryable: boolean; detail?: string };

export type TokenStatusVerification =
  | { status: 'verified' }
  | { status: 'not_verified' }
  | { status: 'no_identity_registered_for_token' }
  | { status: 'unavailable'; reason: string; retryable: boolean; detail?: string };

export type TokenStatusObservation =
  | {
      snapshot: 'available';
      checkedAt: string;
      chain: string;
      network: string;
      token: string;
      block: { number: number; hash?: string };
    }
  | {
      snapshot: 'unavailable';
      checkedAt: string;
      chain: string;
      network: string;
      token: string;
      reason: string;
      retryable: boolean;
    };

export interface TokenStatusRestrictions {
  paused: TokenStatusFact<boolean>;
  frozen: TokenStatusFact<boolean>;
  balance: TokenStatusFact<string>;
  frozenTokens: TokenStatusFact<string>;
  freeBalance: TokenStatusFact<string>;
  identityAddress?: string | null;
}

export interface TokenStatusSelectedAddress {
  id?: string | null;
  address: string;
  kind: 'base' | 'address';
  forwarderVersion?: string;
  pendingDeployment?: boolean;
}

export type TokenStatusFlushState =
  | 'blocked_before_submission'
  | 'skipped_no_balance'
  | 'abandoned'
  | 'preparing'
  | 'queued'
  | 'pending'
  | 'confirmed'
  | 'reverted'
  | 'unknown';

export type TokenStatusFlushSubmissionPhase =
  | 'not_started'
  | 'nonce_assigned'
  | 'ready_to_enqueue'
  | 'enqueued'
  | 'broadcast_observed';

export type TokenStatusFlushRetryDisposition =
  | 'automatic_read_retry'
  | 'manual_after_remediation'
  | 'reconcile_before_retry'
  | 'none';

export type TokenStatusFlushQueueOutcome = 'abandoned' | 'admin_removed';

export interface TokenStatusFlushProjection {
  operationId: string;
  attemptId: string;
  attemptNumber: number;
  chain: string;
  /** Public wallet id (same form as the sibling walletId). */
  wallet: string;
  token: string;
  sourceForwarder: string;
  parentAddress: string;
  lastUpdatedAt: string;
  retryDisposition: TokenStatusFlushRetryDisposition;
  reconciliationRequired: boolean;
  state: TokenStatusFlushState;
  submissionPhase: TokenStatusFlushSubmissionPhase;
  reason?: string;
  sendQueueId?: string;
  txid?: string;
  queueOutcome?: TokenStatusFlushQueueOutcome;
  signedTxid?: string;
  observedBlock?: { number: number; hash?: string };
  feeString?: string;
  triggerKey?: string;
  sourceDepositTxid?: string;
}

interface TokenStatusCommonResponse {
  walletId: string;
  chain: string;
  network: string;
  token: string;
  contractAddress: string;
  baseAddress: string;
  selectedAddress: TokenStatusSelectedAddress;
}

export interface TokenStatusLiveResponse extends TokenStatusCommonResponse {
  mode: 'live';
  verification: TokenStatusVerification;
  restrictions: TokenStatusRestrictions;
  observation: TokenStatusObservation;
  flush?: TokenStatusFlushProjection | null;
}

export interface TokenStatusOperationalResponse extends TokenStatusCommonResponse {
  mode: 'operational';
  verification: null;
  restrictions: null;
  observation: null;
  flush: TokenStatusFlushProjection | null;
}

export type GetTokenStatusResponse = TokenStatusLiveResponse | TokenStatusOperationalResponse;

export interface TokenReceiveBaseCandidate {
  selection: { kind: 'base' };
  addressId: null;
  address: string;
  addressKind: 'base';
}

type TokenReceiveOwnedCandidateIdentity = {
  selection: { kind: 'address'; addressId: string };
  addressId: string;
  address: string;
  addressKind: 'forwarder';
  walletVersion?: string;
  forwarderVersion?: string;
  pendingDeployment?: boolean;
};

export type TokenReceiveOwnedCandidate = TokenReceiveOwnedCandidateIdentity &
  ({ supported: true } | { supported: false; reason: string });

export interface ListTokenReceiveAddressesResponse {
  walletId: string;
  chain: string;
  network: string;
  token: string;
  contractAddress: string;
  baseAddress: string;
  base: TokenReceiveBaseCandidate;
  candidates: TokenReceiveOwnedCandidate[];
  nextBatchPrevId?: string;
}

export type CreateAddressFormat = 'base58' | 'cashaddr';

export interface CreateAddressOptions {
  chain?: number;
  gasPrice?: number | string;
  count?: number;
  label?: string;
  lowPriority?: boolean;
  forwarderVersion?: number;
  format?: CreateAddressFormat;
  baseAddress?: string;
  allowSkipVerifyAddress?: boolean;
  derivedAddress?: string;
  index?: number;
  onToken?: string;
  evmKeyRingReferenceAddress?: string;
}

export interface UpdateAddressOptions {
  label?: string;
  address?: string;
}

export interface UpdateBuildDefaultOptions {
  minFeeRate?: number;
  changeAddressType?: string;
  txFormat?: 'legacy' | 'psbt' | 'psbt-lite';
}

export interface UpdateWalletOptions {
  coinSpecific?: WalletCoinSpecific;
  buildDefaults?: UpdateBuildDefaultOptions;
  label?: string;
}

export interface SimulateWebhookOptions {
  webhookId?: string;
  transferId?: string;
  pendingApprovalId?: string;
}

export interface ModifyWebhookOptions {
  url?: string;
  type?: string;
}

export interface GetPrvOptions {
  prv?: string;
  walletPassphrase?: string;
}

export interface SharedKeyChain {
  pub?: string;
  encryptedPrv?: string;
  fromPubKey?: string;
  toPubKey?: string;
  path?: string;
}

export interface CreateShareOptions {
  user?: string;
  permissions?: string;
  keychain?: {
    // In the context of wallet sharing, pub can represent one of:
    // pub (independant multi sig), commonPub (bls), or commonPub portion of commonKeychain (TSS)
    pub?: string;
    encryptedPrv?: string;
    fromPubKey?: string;
    toPubKey?: string;
    path?: string;
  };
  reshare?: boolean;
  message?: string;
  disableEmail?: boolean;
  /**
   * If true, allows sharing without a keychain.
   * A falsy value is expected to throw an API error if an empty or undefined `keychain` is provided.
   */
  skipKeychain?: boolean;
}

export interface ShareWalletOptions {
  email?: string;
  permissions?: string;
  walletPassphrase?: string;
  message?: string;
  reshare?: boolean;
  /**
   * If true, skips sharing the wallet keychain with the recipient.
   */
  skipKeychain?: boolean;
  disableEmail?: boolean;
  /** @deprecated Ignored because the shared key is high entropy. */
  encryptionVersion?: EncryptionVersion;
  /**
   * Pre-decrypted wallet keychain. When supplied, shareWallet skips its internal
   * getDecryptedKeychainForSharing call — useful when the caller is sharing the same wallet
   * with many recipients under one walletPassphrase and wants to avoid N-1 redundant Argon2id
   * decryptions of the user's wallet keychain.
   */
  decryptedKeychain?: DecryptedKeychainData;
}

export interface BulkCreateShareOption {
  user: string;
  permissions: string[];
  keychain: BulkWalletShareKeychain;
}

export interface BulkWalletShareOptions {
  walletPassphrase: string;
  keyShareOptions: Array<{
    userId: string;
    pubKey: string;
    path: string;
    permissions: string[];
  }>;
  /** @deprecated Ignored because the shared key is high entropy. */
  encryptionVersion?: EncryptionVersion;
}

export type WalletShareState = 'active' | 'accepted' | 'canceled' | 'rejected' | 'pendingapproval';

export interface DecryptedKeychainData {
  prv: string;
  pub: string;
}

export interface BulkWalletShareKeychain {
  pub: string;
  encryptedPrv: string;
  fromPubKey: string;
  toPubKey: string;
  path: string;
}

export interface WalletShare {
  id: string;
  coin: string;
  wallet: string;
  walletLabel?: string;
  fromUser: string;
  toUser: string;
  permissions: string[];
  state?: WalletShareState;
  enterprise?: string;
  message?: string;
  pendingApprovalId?: string;
  /**
   * If true, the wallet share requires the user to provide a new keychain.
   * When accepted, the wallet will be re-shared with all other spenders.
   */
  keychainOverrideRequired?: boolean;
  /**
   * If true, the wallet share requires the user to to generate a new key-pair.
   * In addition to the encrypted private key, the user must provide the public key.
   * */
  userMultiKeyRotationRequired?: boolean;
  isUMSInitiated?: boolean;
  keychain?: BulkWalletShareKeychain;
}

export interface CreateBulkWalletShareListResponse {
  shares: WalletShare[];
}
export interface RemoveUserOptions {
  userId?: string;
}

export interface AccelerateTransactionOptions {
  cpfpTxIds?: string[];
  rbfTxIds?: string[];
  cpfpFeeRate?: number;
  noCpfpFeeRate?: boolean;
  maxFee?: number;
  noMaxFee?: boolean;
  feeMultiplier?: number;
  recipients?: {
    address: string;
    amount: string;
  }[];
  [index: string]: unknown;
}

export interface SubmitTransactionOptions {
  otp?: string;
  txHex?: string;
  halfSigned?: {
    txHex?: string; // Transaction in any format required by each coin, i.e. in Tron it is a stringifyed JSON
    payload?: string;
    txBase64?: string;
    signedChildPsbt?: string; // PSBT that has the output of txHex as input with a signature
  };
  comment?: string;
  txRequestId?: string;
  /** WebAuthn attestation for the withdrawal intent — pass-through only. */
  attestation?: AttestationPayload;
}

export interface SendOptions {
  address?: string;
  amount?: number | string;
  data?: string;
  feeLimit?: string;
  message?: string;
  walletPassphrase?: string;
  prv?: string;
  /** Optional WebAuthn proof for a withdrawal; pass-through only. */
  attestation?: AttestationPayload;
  minConfirms?: number;
  enforceMinConfirmsForChange?: boolean;
  custodianTransactionId?: string;
  [index: string]: unknown;
  tokenName?: string;
}

export interface SendManyOptions extends PrebuildAndSignTransactionOptions {
  reqId?: IRequestTracer;
  recipients?: {
    address: string;
    amount: string | number;
    feeLimit?: string;
    data?: string | TokenTransferRecipientParams;
    tokenName?: string;
    tokenData?: TokenTransferRecipientParams;
  }[];
  numBlocks?: number;
  feeRate?: number;
  feeMultiplier?: number;
  maxFeeRate?: number;
  minConfirms?: number;
  enforceMinConfirmsForChange?: boolean;
  targetWalletUnspents?: number;
  message?: string;
  minValue?: number | string;
  maxValue?: number | string;
  sequenceId?: string;
  lastLedgerSequence?: number;
  ledgerSequenceDelta?: number;
  gasPrice?: number;
  noSplitChange?: boolean;
  unspents?: string[];
  comment?: string;
  otp?: string;
  changeAddress?: string;
  allowExternalChangeAddress?: boolean;
  instant?: boolean;
  memo?: Memo;
  transferId?: number;
  [index: string]: unknown;
  eip1559?: EIP1559;
  gasLimit?: number;
  custodianTransactionId?: string;
  defiParams?: {
    vaultId?: string;
    amount?: string | number;
    actionType?: string;
    operationId?: string;
  };
  /**
   * ERC-7984 wrap / wrapApprove parameters. WP builds approve/wrap calldata from these.
   */
  wrapParams?: {
    tokenName: string;
    amount: string;
  };
  /**
   * ERC-7984 unwrap (unshield) parameters. WP builds unwrap calldata from these.
   */
  unwrapParams?: {
    tokenName: string;
    amount: string;
  };
}

export interface FetchCrossChainUTXOsOptions {
  sourceChain?: 'P' | 'C';
}

export type Unspent = {
  outputID: number;
  amount: string; // BigNumber encoded in cb58
  txid: string; // Transaction ID encoded in cb58
  threshold: number; // Threshold for number of addresses
  addresses: string[]; // Addresses used for unlocking utxo
  outputidx: string; // Output index encoded in cb58
  locktime: string; // Time when unlocked. BigNumber encoded in cb58
};

export interface CrossChainUTXO {
  unspent: Unspent;
  fromWallet: string;
  toWallet: string;
  toAddress: string;
}

export type WalletType = 'backing' | 'cold' | 'custodial' | 'custodialPaired' | 'hot' | 'trading' | 'advanced';
export type SubWalletType = 'distributedCustody' | 'lightningCustody' | 'lightningSelfCustody' | 'onPrem';

export interface WalletData {
  id: string;
  approvalsRequired: number;
  balance: number;
  confirmedBalance: number;
  spendableBalance: number;
  balanceString: string;
  confirmedBalanceString: string;
  spendableBalanceString: string;
  coin: string;
  label: string;
  keys: string[];
  receiveAddress?: {
    address: string;
  };
  walletFlags?: {
    name: string;
    value: string;
  }[];
  migratedFrom?: string;
  coinSpecific: WalletCoinSpecific;
  pendingApprovals: PendingApprovalData[];
  enterprise: string;
  customChangeKeySignatures?: {
    user?: string;
    backup?: string;
    bitgo?: string;
  };
  multisigType: 'onchain' | 'tss';
  multisigTypeVersion?: 'MPCv2';
  type?: WalletType;
  subType?: SubWalletType;
  tokens?: Record<string, any>[];
  nfts?: { [contractAddressOrToken: string]: NftBalance };
  unsupportedNfts?: { [contractAddress: string]: NftBalance };
  users?: (WalletUser & { needsRecovery?: boolean })[];
  evmKeyRingReferenceWalletId?: string;
  isParent?: boolean;
  enabledChildChains?: string[];
  /** @experimental Public id of the parent safe this wallet was minted in */
  safe?: string;
  /**
   * @deprecated Read from `coinSpecific.userKeySigningRequired` instead. Retained
   * temporarily as a fallback while the field migrates from the top level to the OFC
   * coinSpecific subdocument; will be removed in a follow-up major release.
   */
  userKeySigningRequired?: boolean;
}

export interface RecoverTokenOptions {
  tokenContractAddress?: string;
  recipient?: string;
  broadcast?: boolean;
  walletPassphrase?: string;
  prv?: string;
}

interface EIP1559 {
  maxPriorityFeePerGas: string;
  maxFeePerGas: string;
}

export interface ChangeFeeOptions {
  txid?: string;
  fee?: string;
  eip1559?: EIP1559;
}

/**
 * Response from the token approval build endpoint
 */
export interface BuildTokenApprovalResponse {
  txHex: string;
  txInfo: {
    amount: string;
    contractAddress: string;
    spender: string;
  };
  recipients: {
    address: string;
    amount: string;
    data: string;
  }[];
  eip1559?: {
    maxFeePerGas: string;
    maxPriorityFeePerGas: string;
  };
  nextContractSequenceId: number;
  coin: string;
  walletId: string;
}

export interface CreatePolicyRuleOptions {
  id?: string;
  type?: string;
  message?: string;
  condition?: unknown;
  action?: unknown;
}

export interface RemovePolicyRuleOptions {
  id?: string;
  message?: string;
}

/**
 * Callback invoked by {@link IWallet.upgradeEncryption} to generate the regenerated keycard PDF.
 * The wallet method itself is agnostic to how the PDF is produced — callers wire in the PDF
 * generator (typically the one exported from `@bitgo/key-card`) so `sdk-core` does not need
 * a browser/canvas dependency at build time.
 */
export type UpgradeEncryptionPdfGenerator = (params: {
  coinName: string;
  userKeychain: Keychain;
  backupKeychain: Keychain;
  bitgoKeychain: Keychain;
  passphrase: string;
  passcodeEncryptionCode: string;
  walletLabel: string;
}) => Promise<unknown>;

export interface UpgradeEncryptionOptions {
  /**
   * Current wallet passphrase. Omit when {@link boxD} is provided and the passphrase has never
   * been changed — the passphrase is derived by decrypting Box D with the PEC.
   */
  passphrase?: string;
  otp?: string;
  /**
   * Box D ciphertext from the original keycard.
   * Required when {@link passphrase} is omitted (to derive it).
   * Also required when the passphrase was changed after wallet creation (to recover the original
   * passphrase for decrypting the backup key).
   */
  boxD?: string;
  /** Box A ciphertext — required for MPCv2 wallets (user reducedEncryptedPrv). */
  boxA?: string;
  /** Box B ciphertext — required for MPCv2 wallets and older wallets without server-stored backup key. */
  boxB?: string;
  passcodeEncryptionCode?: string;
  dryRun?: boolean;
  /** Optional callback for regenerating the keycard PDF. When omitted, no PDF is produced. */
  generatePdf?: UpgradeEncryptionPdfGenerator;
}

export interface UpgradeEncryptionResult {
  doc: unknown;
  walletLabel: string;
}

export interface DownloadKeycardOptions {
  jsPDF?: any;
  QRCode?: any;
  userKeychain?: Keychain;
  backupKeychain?: Keychain;
  bitgoKeychain?: Keychain;
  passphrase?: string;
  passcodeEncryptionCode?: string;
  activationCode?: string;
  walletKeyID?: string;
  backupKeyID?: string;
  encryptionVersion?: EncryptionVersion;
}

export interface ChallengeVerifiers {
  verifiers: {
    adminSignature: string;
  };
}
export interface WalletEcdsaChallenges {
  enterpriseChallenge: SerializedNtilde & ChallengeVerifiers;
  bitgoChallenge: SerializedNtilde & ChallengeVerifiers;
  createdBy: string;
}

export type SendNFTOptions = Omit<
  SendManyOptions,
  'recipients' | 'enableTokens' | 'tokenName' | 'txFormat' | 'receiveAddress'
>;

export type SendNFTResult = {
  pendingApproval: PendingApprovalData;
};

export type WalletInitResult = {
  success: PrebuildTransactionResult[];
  failure: Error[];
};

export interface IWallet {
  bitgo: BitGoBase;
  baseCoin: IBaseCoin;
  url(extra?: string): string;
  id(): string;
  approvalsRequired(): number;
  balance(): number;
  prebuildWhitelistedParams(): string[];
  prebuildConsolidateAccountParams(): string[];
  confirmedBalance(): number;
  spendableBalance(): number;
  balanceString(): string;
  confirmedBalanceString(): string;
  spendableBalanceString(): string;
  nftBalances(): NftBalance[] | undefined;
  unsupportedNftBalances(): NftBalance[] | undefined;
  coin(): string;
  type(): WalletType;
  subType(): SubWalletType | undefined;
  multisigType(): 'onchain' | 'tss';
  multisigTypeVersion(): 'MPCv2' | undefined;
  /** @experimental Public id of the parent safe this wallet was minted in */
  safeId(): string | undefined;
  label(): string;
  keyIds(): string[];
  receiveAddress(): string | undefined;
  migratedFrom(): string | undefined;
  tokenFlushThresholds(): any;
  coinSpecific(): WalletCoinSpecific | undefined;
  pendingApprovals(): IPendingApproval[];
  refresh(params?: Record<string, never>): Promise<IWallet>;
  transactions(params?: PaginationOptions): Promise<any>;
  getPotentialStuckTxs(params?: GetPotentialStuckTxsOptions): Promise<GetPotentialStuckTxsResult[]>;
  getTransaction(params?: GetTransactionOptions): Promise<any>;
  transfers(params?: TransfersOptions): Promise<any>;
  getTransfer(params?: GetTransferOptions): Promise<any>;
  transferBySequenceId(params?: TransferBySequenceIdOptions): Promise<any>;
  maximumSpendable(params?: MaximumSpendableOptions): Promise<MaximumSpendable>;
  unspents(params?: UnspentsOptions): Promise<any>;
  consolidateUnspents(params?: ConsolidateUnspentsOptions): Promise<unknown>;
  fanoutUnspents(params?: FanoutUnspentsOptions): Promise<unknown>;
  updateTokenFlushThresholds(thresholds?: any): Promise<any>;
  updateForwarders(forwarderFlags?: any): Promise<any>;
  deployForwarders(params: DeployForwardersOptions): Promise<any>;
  flushForwarderToken(params: FlushForwarderTokenOptions): Promise<any>;
  getForwarderBalance(params?: ForwarderBalanceOptions): Promise<ForwarderBalance[]>;
  sweep(params?: SweepOptions): Promise<any>;
  freeze(params?: FreezeOptions): Promise<any>;
  transferComment(params?: TransferCommentOptions): Promise<any>;
  addresses(params?: AddressesOptions): Promise<AddressQueryResult>;
  getAddress(params?: GetAddressOptions): Promise<any>;
  createAddress(params?: CreateAddressOptions): Promise<any>;
  updateAddress(params?: UpdateAddressOptions): Promise<any>;
  getAccountResources(params: GetAccountResourcesOptions): Promise<GetAccountResourcesResponse>;
  getResourceDelegations(params?: GetResourceDelegationsOptions): Promise<GetResourceDelegationsResponse>;
  getTokenStatus(params: GetTokenStatusOptions): Promise<GetTokenStatusResponse>;
  listTokenReceiveAddresses(params: ListTokenReceiveAddressesOptions): Promise<ListTokenReceiveAddressesResponse>;
  listWebhooks(params?: PaginationOptions): Promise<any>;
  simulateWebhook(params?: SimulateWebhookOptions): Promise<any>;
  addWebhook(params?: ModifyWebhookOptions): Promise<any>;
  removeWebhook(params?: ModifyWebhookOptions): Promise<any>;
  getEncryptedUserKeychain(): Promise<KeychainWithEncryptedPrv>;
  getPrv(params?: GetPrvOptions): Promise<any>;
  createShare(params?: CreateShareOptions): Promise<any>;
  shareWallet(params?: ShareWalletOptions): Promise<any>;
  createBulkKeyShares(params?: BulkCreateShareOption[]): Promise<CreateBulkWalletShareListResponse>;
  createBulkWalletShare(params?: BulkWalletShareOptions): Promise<CreateBulkWalletShareListResponse>;
  removeUser(params?: RemoveUserOptions): Promise<any>;
  prebuildTransaction(params?: PrebuildTransactionOptions): Promise<PrebuildTransactionResult>;
  signTransaction(params?: WalletSignTransactionOptions): Promise<SignedTransaction>;
  getUserPrv(params?: GetUserPrvOptions): Promise<string>;
  verifyKey(params: VerifyKeyOptions): Promise<VerifyKeyResult>;
  prebuildAndSignTransaction(params?: PrebuildAndSignTransactionOptions): Promise<SignedTransaction>;
  signAndSendTxRequest(params?: SignAndSendTxRequestOptions): Promise<SignedTransaction>;
  accelerateTransaction(params?: AccelerateTransactionOptions): Promise<any>;
  submitTransaction(params?: SubmitTransactionOptions): Promise<any>;
  send(params?: SendOptions): Promise<any>;
  sendMany(params?: SendManyOptions): Promise<any>;
  sendNft(sendOptions: SendNFTOptions, sendNftOptions: Omit<NFTTransferOptions, 'fromAddress'>): Promise<SendNFTResult>;
  recoverToken(params?: RecoverTokenOptions): Promise<any>;
  getFirstPendingTransaction(params?: Record<string, never>): Promise<any>;
  changeFee(params?: ChangeFeeOptions): Promise<any>;
  getPaymentInfo(params?: { url?: string }): Promise<any>;
  sendPaymentResponse(params?: any): Promise<any>;
  createPolicyRule(params?: CreatePolicyRuleOptions): Promise<any>;
  setPolicyRule(params?: any): any;
  removePolicyRule(params?: RemovePolicyRuleOptions): Promise<any>;
  remove(params?: Record<string, never>): Promise<any>;
  toJSON(): WalletData;
  createLightningInvoice(params: CreateLightningInvoiceParams): Promise<LightningInvoiceResponse>;
  readonly defi: IDefiVault;
  toTradingAccount(): ITradingAccount;
  toStakingWallet(): IStakingWallet;
  toGoStakingWallet(): IGoStakingWallet;
  toAddressBook(): IAddressBook;
  downloadKeycard(params?: DownloadKeycardOptions): Promise<void>;
  upgradeEncryption(params: UpgradeEncryptionOptions): Promise<UpgradeEncryptionResult | undefined>;
  upgradeUserKeyEncryption(params: UpgradeUserKeyEncryptionOptions): Promise<KeyEncryptionUpgradeResult>;
  buildAccountConsolidations(params?: BuildConsolidationTransactionOptions): Promise<PrebuildTransactionResult[]>;
  sendAccountConsolidation(params?: PrebuildAndSignTransactionOptions): Promise<any>;
  sendAccountConsolidations(params?: BuildConsolidationTransactionOptions): Promise<any>;
  buildResourceDelegations(
    params: BuildResourceDelegationTransactionOptions
  ): Promise<BuildResourceManagementTransactionResult>;
  sendResourceDelegation(params: PrebuildAndSignTransactionOptions): Promise<ResourceManagementSendResult>;
  sendResourceDelegations(params: BuildResourceDelegationTransactionOptions): Promise<{
    success: ResourceManagementSendResult[];
    failure: { message: string; receiverAddress?: string }[];
  }>;
  buildResourceUndelegations(
    params: BuildResourceUndelegationTransactionOptions
  ): Promise<BuildResourceManagementTransactionResult>;
  sendResourceUndelegation(params: PrebuildAndSignTransactionOptions): Promise<ResourceManagementSendResult>;
  sendResourceUndelegations(params: BuildResourceUndelegationTransactionOptions): Promise<{
    success: ResourceManagementSendResult[];
    failure: { message: string; receiverAddress?: string }[];
  }>;
  buildTokenEnablements(params?: BuildTokenEnablementOptions): Promise<PrebuildTransactionResult[]>;
  sendTokenEnablement(params?: PrebuildAndSignTransactionOptions): Promise<any>;
  sendTokenEnablements(params?: BuildTokenEnablementOptions): Promise<any>;
  buildWalletInitialization(params?: PrebuildTransactionOptions): Promise<PrebuildTransactionResult>;
  sendWalletInitialization(params?: PrebuildTransactionOptions): Promise<WalletInitResult>;
  signMessage(params: WalletSignMessageOptions): Promise<SignedMessage>;
  buildSignMessageRequest(params: WalletSignMessageOptions): Promise<TxRequest>;
  signTypedData(params: WalletSignTypedDataOptions): Promise<SignedMessage>;
  signAndSendMessageTxRequest(params: SignAndSendMessageTxRequestOptions): Promise<SignedMessage>;
  fetchCrossChainUTXOs(params: FetchCrossChainUTXOsOptions): Promise<CrossChainUTXO[]>;
  getChallengesForEcdsaSigning(): Promise<WalletEcdsaChallenges>;
  getNftBalances(): Promise<NftBalance[]>;
  approveErc20Token(walletPassphrase: string, tokenName: string): Promise<SubmitTransactionResponse>;
  buildErc20TokenApproval(
    tokenName: string,
    walletPassphrase?: string
  ): Promise<BuildTokenApprovalResponse | SubmitTransactionResponse>;
}
