import { BaseTokenConfig, BaseCoin as StaticsBaseCoin } from '@bitgo/statics';
import BigNumber from 'bignumber.js';
import { IRequestTracer } from '../../api';
import { IEnterprises } from '../enterprise';
import { ApiKeyShare, IKeychains, Keychain } from '../keychain';
import { IMarkets } from '../market';
import { IPendingApprovals } from '../pendingApproval';
import { InitiateRecoveryOptions } from '../recovery';
import { EcdsaMPCv2Utils, EcdsaUtils } from '../utils/tss/ecdsa';
import EddsaUtils, { EddsaMPCv2Utils, PrebuildTransactionWithIntentOptions, TxRequest } from '../utils/tss/eddsa';
import { RedpallasMPCv2Utils } from '../utils/tss/redpallas';
import { CreateAddressFormat, CustomSigningFunction, IWallet, IWallets, Memo, Wallet, WalletData } from '../wallet';

import { TokenEnablement, unifiedAddressPreference } from '@bitgo/public-types';
import { Hash } from 'crypto';
import { TransactionType } from '../../account-lib';
import { IInscriptionBuilder } from '../inscriptionBuilder';
import {
  CantonCommandParams,
  MessageStandardType,
  MPCTx,
  PopulatedIntent,
  TokenTransferRecipientParams,
  TokenType,
  Triple,
} from '../utils';
import type { SignableTransaction } from '../utils/tss/baseTypes';
import { IWebhooks } from '../webhook/iWebhooks';

export const multisigTypes = {
  onchain: 'onchain',
  tss: 'tss',
} as const;

export type MultisigType = keyof typeof multisigTypes;

export interface Output extends ITransactionRecipient {
  address: string;
  // of form coin:token
  coinName?: string;
  isPayGo?: boolean;
  value?: number;
  wallet?: string; // Types.ObjectId;
  walletV1?: string; // Types.ObjectId;
  baseAddress?: string;
  enterprise?: string; // Types.ObjectId;
  valueString: string;
  data?: string;
  // "change" is a utxo-specific concept and this property should
  // be removed once it it's usage is refactored out of base coin logic
  change?: boolean;
}

export type Input = {
  derivationIndex?: number;
  value: number;
  address?: string;
  valueString: string;
  // the properties below are utxo-related but are currently used in abstractBaseCoin
  // these should be removed once their usage is removed from the base coin class
  chain?: number;
  index?: number;
};

export type UnsignedTransaction = {
  // unsigned transaction in broadcast format
  serializedTxHex: string;
  // portion of a transaction used to generate a signature
  signableHex: string;
  // transaction fees
  feeInfo?: {
    fee: number | BigNumber;
    feeString: string;
  };
  // derivation path of the signer
  derivationPath: string;
  coinSpecific?: Record<string, unknown>;
  entryValues: any;
  parsedTx: UnsignedParsedTransaction;
};

export interface ExplanationResult extends ITransactionExplanation {
  sequenceId: number;
  type?: string;
  outputs: Output[];
  blockNumber: number | unknown;
}

export interface ITransactionRecipient {
  address: string;
  amount: string | number;
  tokenName?: string;
  tokenAddress?: string;
  programId?: string;
  memo?: string;
  data?: string;
  /** Structured token data Wallet Platform persists on stored intents (authoritative ERC-20/NFT quantity and contract). */
  tokenData?: TokenTransferRecipientParams;
}

/**
 * Represents a token enablement (e.g., creation of an associated token account)
 */
export interface ITokenEnablement {
  address: string; // Associated token account address
  tokenName: string; // Name of the token being enabled
  tokenAddress?: string; // Contract address of the token
}

export interface ITransactionFee<TAmount = string> {
  fee: TAmount;
  feeRate?: number;
  size?: number;
}

export type AuditKeyParams = { prv?: string; encryptedPrv?: string; walletPassphrase?: string } & (
  | { prv: string }
  | { encryptedPrv: string; walletPassphrase: string }
) &
  (
    | {
        multiSigType: 'tss';
        publicKey: string;
      }
    | {
        multiSigType?: 'onchain';
        publicKey?: string;
      }
  );

export type AuditDecryptedKeyParams = Omit<AuditKeyParams, 'encryptedPrv' | 'walletPassphrase'> & { prv: string };

export interface ITransactionExplanation<TFee = any, TAmount = any> {
  /** @deprecated */
  displayOrder?: string[];
  id: string;
  /** NOTE: External recipients */
  outputs: ITransactionRecipient[];
  /** NOTE: External amount */
  outputAmount: TAmount;
  changeOutputs: ITransactionRecipient[];
  changeAmount: TAmount;
  fee: TFee;
  proxy?: string;
  producers?: string[];
  /** NOTE: Tokens being enabled for the wallet */
  tokenEnablements?: ITokenEnablement[];
}

export interface KeyPair {
  pub?: string;
  prv: string;
}

export interface IBlsKeyPair extends KeyPair {
  secretShares?: string[];
  chaincode: string;
  seed?: string;
}

export interface VerifyAddressOptions {
  format?: CreateAddressFormat;
  address: string;
  addressType?: string;
  keychains?: {
    pub: string;
  }[];
  error?: string;
  coinSpecific?: AddressCoinSpecific;
  impliedForwarderVersion?: number;
  /**
   * Optional seed value from user keychain's derivedFromParentWithSeed field.
   * For SMC (Self-Managed Custodial) TSS wallets, this is used to compute the derivation prefix.
   */
  derivedFromParentWithSeed?: string;
  /**
   * Identifies the MPC signing protocol version of the wallet (e.g. 'MPCv2').
   * Used to distinguish between MPCv1 and MPCv2 wallets.
   */
  multisigTypeVersion?: 'MPCv2';
}

/**
 * Options for verifying if an address belongs to a TSS/MPC wallet.
 * Used for EdDSA-based MPC coins (SOL, DOT, SUI, TON, IOTA, NEAR, etc.)
 * to cryptographically verify address derivation without trusting the platform.
 */
export interface TssVerifyAddressOptions {
  /** The address to verify */
  address: string;
  /**
   * Keychains containing the commonKeychain for HD derivation.
   * For MPC wallets, the commonKeychain (combined public key from MPC key generation)
   * should be identical across all keychains (user, backup, bitgo).
   */
  keychains: Pick<Keychain, 'commonKeychain'>[];
  /**
   * Derivation index for the address.
   * Used to derive child addresses from the root keychain via HD derivation path: m/{index}
   * For SMC (Self-Managed Custodial) wallets, the path includes a prefix: m/{derivationPrefix}/{index}
   */
  index: number | string;
  /**
   * Optional seed value from user keychain's derivedFromParentWithSeed field.
   * For SMC (Self-Managed Custodial) wallets, this is used to compute the derivation prefix.
   * The derivation path becomes {computedPrefix}/{index} instead of m/{index}.
   */
  derivedFromParentWithSeed?: string;
  /**
   * Identifies the MPC signing protocol version of the wallet (e.g. 'MPCv2').
   * Used to distinguish between MPCv1 and MPCv2 wallets.
   */
  multisigTypeVersion?: 'MPCv2';
}

export function isTssVerifyAddressOptions<T extends VerifyAddressOptions | TssVerifyAddressOptions>(
  params: T
): params is T & TssVerifyAddressOptions {
  return !!(
    'keychains' in params &&
    'index' in params &&
    'address' in params &&
    params.keychains?.some((kc) => 'commonKeychain' in kc && !!kc.commonKeychain)
  );
}

/**
 * Options for locally deriving a wallet receive address from a derivation path.
 *
 * Unlike {@link VerifyAddressOptions}, which checks a candidate address, these options are
 * used to *produce* the address offline from public key material only:
 * - the user/backup/bitgo xpub triple (`pub`) for BIP32 multisig coins, or
 * - the `commonKeychain` for TSS/MPC coins.
 *
 * No private keys and no network access are required.
 */
export interface DeriveAddressOptions
  extends Pick<VerifyAddressOptions, 'format' | 'derivedFromParentWithSeed' | 'multisigTypeVersion'> {
  // `format`, `derivedFromParentWithSeed` and `multisigTypeVersion` are reused from
  // VerifyAddressOptions so derive and verify stay in sync on shared fields.
  /**
   * Derivation index for the address.
   * For BIP32 multisig coins this is combined with `chain`; for TSS/MPC coins the
   * derivation path is `m/{index}` (or `{prefix}/{index}` for SMC wallets).
   */
  index: number;
  /** Derivation chain code (UTXO script-type / external-vs-internal selector). */
  chain?: number;
  /**
   * Public key material for derivation. Each keychain must carry at least one of:
   * - BIP32 multisig (UTXO, legacy EVM): the user/backup/bitgo xpub triple via `pub`.
   * - TSS/MPC (SOL, EVM MPC, etc.): the `commonKeychain` (identical across keychains).
   *
   * Modelled as a union so a keychain with neither field is a type error. A keychain may
   * still carry both fields (TSS keychains commonly expose `pub` alongside `commonKeychain`).
   */
  keychains?: ({ pub: string } | { commonKeychain: string })[];
  /** Wallet version, used to disambiguate derivation strategy for some coin families. */
  walletVersion?: number;
  /**
   * Token name (e.g. `sol:usdc`, `tsol:usdt`) to derive a token deposit address instead of the
   * native receive address. For Solana this resolves to the SPL mint and returns the wallet's
   * Associated Token Account (ATA) for that mint. Ignored by coins/tokens that reuse the native
   * address (e.g. ERC-20 on EVM).
   */
  tokenName?: string;
  /**
   * Wallet base address (the wallet contract address for EVM wallets). Required to derive
   * per-index forwarder (CREATE2) receive addresses for legacy multisig EVM wallets.
   */
  baseAddress?: string;
  /**
   * Coin-specific derivation inputs. For EVM legacy forwarder wallets this carries
   * `forwarderVersion` (1/2/4) and, for v4, `feeAddress`.
   */
  coinSpecific?: AddressCoinSpecific;
}

/**
 * Result of locally deriving a wallet receive address.
 *
 * Extends {@link AddressVerificationData} (`chain`, `index`, `coinSpecific`) and adds the
 * resolved `address` and the HD `derivationPath` actually used.
 */
export interface DeriveAddressResult extends AddressVerificationData {
  /** The derived address. */
  address: string;
  /** The derivation index used. */
  index: number;
  /** The HD derivation path actually used to derive the address. */
  derivationPath?: string;
}

export interface TransactionParams {
  recipients?: ITransactionRecipient[];
  walletPassphrase?: string;
  type?: string;
  memo?: Memo;
  enableTokens?: TokenEnablement[];
  stakingRequestId?: string;
  /** ERC-7984 shield intent (`type: 'wrapApprove' | 'wrap'`): wrapper coin name and exact amount. */
  wrapParams?: { tokenName: string; amount: string };
  /**
   * DeFi vault intent parameters (`type: 'defiApprove' | 'defiDeposit' | 'defiWithdraw'`):
   * vault the operation targets and the exact amount (share amount for defiWithdraw).
   * Reconstructed from the flattened intent on no-txParams signing paths
   * (see resolveEffectiveTxParams) so the coin verifier's DeFi calldata checks still run.
   * Shape matches the existing EthTransactionParams.defiParams redeclaration
   * (DefiIntentParams) — keep the fields required or the optional-to-required
   * variance breaks EthLike verifyTransaction assignability (sdk-coin-flr).
   */
  defiParams?: {
    vaultId: string;
    amount: string;
    operationId?: string;
  };
  /** External settlement executor party ID for Canton standing delegation intents. */
  executorPartyId?: string;
  /** Persisted CIP-0127 lock intent (`cantonGovernanceLock*`) the Canton verifier checks the prepared transaction against. */
  cantonGovernanceLockIntent?: unknown;
  /**
   * Canton DAML command params (`cantonCommand` and every IMS-prepared Canton command intent), surfaced by
   * resolveEffectiveTxParams so Canton.verifyTransaction verifies the prepared command and fails closed.
   */
  cantonCommandParams?: CantonCommandParams;
  /** Canton no-recipient intents: the stored txRequest a transfer/cosign/allocation/onboarding intent resolves. */
  txRequestId?: string;
  /** Canton token or allocation offer the intent withdraws (transferOfferWithdrawn / allocationOfferWithdrawn). */
  transferOfferId?: string;
  /** Canton end-investor party id (cantonEndInvestorOnboardingOffer / cantonEndInvestorOffboarding intents). */
  endInvestorPartyId?: string;
  /** Canton end-investor onboarding reject reason (cantonEndInvestorOnboardingReject intent). */
  reason?: string;
  /**
   * DTCC party IDs a cantonParticipantOnboardingRequest intent carries into the IMS build (operator, provider,
   * compliance, registrar, clientOnboarder). Surfaced from the persisted intent by resolveEffectiveTxParams so
   * Canton.verifyTransaction can bind the request the wallet signs to the parties it was built from.
   */
  operator?: string;
  provider?: string;
  compliance?: string;
  registrar?: string;
  clientOnboarder?: string;
  /**
   * Canton allocation intent (`allocationRequest` / `allocationAllocate`) the decoded allocation is bound to.
   * Surfaced from the persisted intent by resolveEffectiveTxParams so signing checks the request's trade terms
   * (request updateId/contractId/tradeId/leg, the leg's parties and amount) against the decoded allocation.
   */
  cantonAllocationIntent?: unknown;
  /** Canton split (fanout): number of equal-value holdings the selected unspents are split into. */
  numberOfSplits?: number;
  /** Top-level token name for token-scoped intents (e.g. `tokenApproval`, `consolidate`). */
  tokenName?: string;
  /** Top-level amount for recipient-less intents that persist `intent.amount` (e.g. `bridgeFunds`). */
  intentAmount?: { value: string; symbol: string };
  /** Nonce the caller — or the persisted intent — requires the signed transaction to carry. */
  nonce?: string | number;
  /**
   * Receive address the caller — or the persisted intent — declared for a recipient-less intent that
   * still sends to a wallet address (e.g. the `fillNonce` self-send). The signed `to` must match it.
   */
  receiveAddress?: string;
  /**
   * Staking parameters the caller — or the persisted staking intent — declared for the transaction.
   * Surfaced from `intent.stakingOptions` on no-txParams signing paths by resolveEffectiveTxParams
   * (CECHO-2904) so staking-capable coin verifiers can bind the declared stake: Flrp.verifyTransaction
   * binds nodeID, amount and durationSeconds, and the rewards owner when rewardAddress is declared,
   * for AddPermissionlessDelegator. `rewardAddress` is optional — Wallet Platform accepts staking
   * builds without one (the coin builder then defaults rewards), so verifiers must not assume it.
   */
  stakingOptions?: StakingOptions;
  /** Base64-encoded serialized transaction for Sui customTx intent verification. */
  rawTx?: string;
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

/**
 * Declared staking parameters for a staking-type transaction. Shape of the FLRP persisted
 * staking intent today (`intent.stakingOptions`); other coins must read it defensively.
 */
export interface StakingOptions {
  /** Validator node the stake is delegated to (FLRP: `NodeID-...`). */
  nodeID: string;
  /** Stake amount in base units. */
  amount: string | number;
  /** Delegation duration in seconds (FLRP; absent on other coins' staking shapes). */
  durationSeconds?: string | number;
  rewardAddress?: string;
}

/**
 * Specification for validating a no-recipient transaction intent against its decoded transaction.
 *
 * Coins return a map of `intentType -> NoRecipientIntentSpec` from `getNoRecipientIntentValidators()`.
 * `verifyNoRecipientIntent` checks that `txParams.type` is registered, that the decoded transaction
 * type is in `expectedDecodedTypes`, and then runs `verifyIntentFields` (if provided).
 */
export interface NoRecipientIntentSpec<TExplained = unknown> {
  expectedDecodedTypes: string[];
  verifyIntentFields?: (explainedTx: TExplained, txParams: TransactionParams) => void;
}

export interface AddressVerificationData {
  coinSpecific?: AddressCoinSpecific;
  chain?: number;
  index?: number;
}

export interface VerificationOptions {
  disableNetworking?: boolean;
  keychains?: {
    user?: Keychain;
    backup?: Keychain;
    bitgo?: Keychain;
  };
  addresses?: { [address: string]: AddressVerificationData };
  allowPaygoOutput?: boolean;
  considerMigratedFromAddressInternal?: boolean;
  verifyTokenEnablement?: boolean;
  // Verify transaction is consolidating to wallet's base address
  consolidationToBaseAddress?: boolean;
}

export interface VerifyTransactionOptions {
  txPrebuild: TransactionPrebuild;
  txParams: TransactionParams;
  wallet: IWallet;
  verification?: VerificationOptions;
  reqId?: IRequestTracer;
  walletType?: 'onchain' | 'tss';
}

export interface SupplementGenerateWalletOptions {
  label: string;
  m?: number;
  n?: number;
  enterprise?: string;
  disableTransactionNotifications?: boolean;
  gasPrice?: number | string;
  eip1559?: {
    maxFeePerGas: number | string;
    maxPriorityFeePerGas?: number | string;
  };
  walletVersion?: number;
  keys?: string[];
  keySignatures?: {
    backup: string;
    bitgo: string;
  };
  rootPrivateKey?: string;
  disableKRSEmail?: boolean;
  multisigType?: 'tss' | 'onchain' | 'blsdkg';
  type: 'hot' | 'cold' | 'custodial' | 'advanced' | 'trading';
  subType?: 'lightningCustody' | 'lightningSelfCustody' | 'onPrem';
  coinSpecific?: { [coinName: string]: unknown };
  evmKeyRingReferenceWalletId?: string;
  lightningProvider?: 'voltage' | 'amboss';
}

export interface FeeEstimateOptions {
  numBlocks?: number;
  hop?: boolean;
  recipient?: string;
  data?: string;
  amount?: string;
  type?: keyof typeof TransactionType;
}

/** How a Zcash Unified Address recipient should be resolved. */
export type UnifiedRecipientPreference = unifiedAddressPreference;

// TODO (SDKT-9): reverse engineer and add options
export interface ExtraPrebuildParamsOptions {
  /**
   * how to resolve a Unified Address recipient (`'shielded'` or `'transparent'`).
   */
  unifiedRecipientPreference?: UnifiedRecipientPreference;
  [index: string]: unknown;
}

// TODO (SDKT-9): reverse engineer and add options
export interface PresignTransactionOptions {
  txPrebuild?: TransactionPrebuild;
  walletData: WalletData;
  tssUtils: EcdsaUtils | EcdsaMPCv2Utils | EddsaUtils | EddsaMPCv2Utils | RedpallasMPCv2Utils | undefined;
  [index: string]: unknown;
}

// TODO (SDKT-9): reverse engineer and add options
export interface PrecreateBitGoOptions {
  [index: string]: unknown;
}

// TODO (SDKT-9): reverse engineer and add options
export interface VerifyRecoveryTransactionOptions {
  [index: string]: unknown;
}

// TODO (SDKT-9): reverse engineer and add options
export interface ParseTransactionOptions {
  [index: string]: unknown;
}

/**
 * This is only used for determining the PayGo fee of a transaction which is only relevant for UTXO coins.
 * Some coins return various other fields here, but they are only used internally by the respective coins.
 */
export interface ParsedTransaction {
  // the callsite assumes that this is the PayGo amount
  implicitExternalSpendAmount?: number | bigint;
  // coins may add internal fields
  [index: string]: unknown;
}

// TODO (SDKT-9): reverse engineer and add options
export type UnsignedParsedTransaction = {
  inputs: Input[];
  minerFee: number | string;
  outputs: Output[];
  spendAmount: number | string;
  hasUnvalidatedData?: boolean;
  payGoFee?: number;
  type?: string;
  sequenceId: number;
  id: string;
};

// TODO (SDKT-9): reverse engineer and add options
export interface SignTransactionOptions {
  [index: string]: unknown;
}

export interface KeychainsTriplet {
  userKeychain: Keychain;
  backupKeychain: Keychain;
  bitgoKeychain: Keychain;
}

export interface LightningKeychainsTriplet {
  userKeychain: Keychain;
  userAuthKeychain: Keychain;
  nodeAuthKeychain: Keychain;
}

interface BuildParams {
  preview?: boolean;
  recipients?: ITransactionRecipient[];
}

interface BaseSignable {
  wallet?: IWallet;
  buildParams?: BuildParams & Partial<any>;
  consolidateId?: string;
  txRequestId?: string;
}

export interface TransactionPrebuild extends BaseSignable {
  txBase64?: string;
  txHex?: string;
  txInfo?: unknown;
}

export interface XpubWithDerivationPath {
  xpub: string;
  derivedFromParentWithSeed?: string;
}

export interface ColdTransactionPrebuild {
  pubs?: string[];
  xpubsWithDerivationPath?: Partial<Record<ApiKeyShare['from'], XpubWithDerivationPath>>;
}

export interface Message extends BaseSignable {
  messageRaw: string;
  messageEncoded?: string;
  messageStandardType?: MessageStandardType;
  signerAddress?: string;
  /** Base64-encoded prepared transaction bytes required by Canton message signing. */
  preparedTransaction?: string;
}

export interface MessageTypeProperty {
  name: string;
  type: string;
}
export interface MessageTypes {
  EIP712Domain: MessageTypeProperty[];
  [additionalProperties: string]: MessageTypeProperty[];
}

export enum SignTypedDataVersion {
  V1 = 'V1',
  V3 = 'V3',
  V4 = 'V4',
}

/**
 * This is the message format used for `signTypeData`, for all versions
 * except `V1`.
 *
 * @template T - The custom types used by this message.
 * @property types - The custom types used by this message.
 * @property primaryType - The type of the message.
 * @property domain - Signing domain metadata. The signing domain is the intended context for the
 * signature (e.g. the dapp, protocol, etc. that it's intended for). This data is used to
 * construct the domain seperator of the message.
 * @property domain.name - The name of the signing domain.
 * @property domain.version - The current major version of the signing domain.
 * @property domain.chainId - The chain ID of the signing domain.
 * @property domain.verifyingContract - The address of the contract that can verify the signature.
 * @property domain.salt - A disambiguating salt for the protocol.
 * @property message - The message to be signed.
 */
export interface TypedMessage<T extends MessageTypes> {
  types: T;
  primaryType: keyof T;
  domain: {
    name?: string;
    version?: string;
    chainId?: number;
    verifyingContract?: string;
    salt?: ArrayBuffer;
  };
  message: Record<string, unknown>;
}

export interface TypedData extends BaseSignable {
  typedDataRaw: string;
  version: SignTypedDataVersion;
  typedDataEncoded?: Buffer;
}

export interface AddressCoinSpecific {
  outputScript?: string;
  redeemScript?: string;
  witnessScript?: string;
  baseAddress?: string;
  pendingChainInitialization?: boolean;
  forwarderVersion?: number;
  /** Fee address for v4 EVM forwarders (used when deriving/verifying v4 forwarder addresses). */
  feeAddress?: string;
  /**
   * Zcash shielded (Orchard/Ironwood) receiver data reported by wallet-platform. Present
   * only for shielded addresses; see `assertShieldedWalletAddress`.
   */
  shielded?: {
    /** Receiver type, e.g. 'ironwood'. */
    type?: string;
    /** 11-byte hex diversifier. */
    diversifier?: string;
    /** 32-byte hex `pk_d`. */
    pkD?: string;
    /** Wallet address index the diversifier was derived from. */
    diversifierIndex?: number;
  };
}

export interface FullySignedTransaction {
  txHex: string; // Transaction in any format required by each coin, i.e. in Tron it is a stringifyed JSON
}

export interface HalfSignedUtxoTransaction {
  txHex: string;
  /**
   * PSBT-lite hex preserved from a pending approval's coinSpecific.
   * Only present in the PA approval flow — not in regular sign/send flows.
   */
  txHexPsbt?: string;
}

export interface HalfSignedAccountTransaction {
  halfSigned?: {
    txHex?: string; // Transaction in any format required by each coin, i.e. in Tron it is a stringifyed JSON
    payload?: string;
    txBase64?: string;
  };
}

export interface HalfSignedTransaction extends HalfSignedAccountTransaction {
  halfSigned: {
    recipients: Recipient[];
    expireTime?: number;
    contractSequenceId?: number;
    sequenceId?: number;
    txHex?: never;
    isBatch?: boolean;
  };
}

export interface SignedTransactionRequest {
  txRequestId: string;
}

export interface DeriveKeyWithSeedOptions {
  key: string;
  seed: string;
}

export interface ValidMofNOptions {
  m?: number;
  n?: number;
}

export type SignedTransaction =
  | HalfSignedAccountTransaction
  | HalfSignedUtxoTransaction
  | FullySignedTransaction
  | SignedTransactionRequest
  | TxRequest;

/**
 * Base fields shared by every message-sign result.
 */
export interface SignedMessageBase {
  coin?: string;
  messageRaw: string;
  messageEncoded?: string;
  messageStandardType?: MessageStandardType;
  txRequestId: string;
}

/**
 * The message-sign request was parked behind a pending approval by the
 * message-signing policy; no signature was produced. The discriminator is the
 * server-reported txRequest state ('pendingApproval') — never inferred from
 * id presence. Surface the approval, then re-sign via
 * signAndSendMessageTxRequest once it is resolved.
 */
export interface SignedMessagePendingApproval extends SignedMessageBase {
  state: 'pendingApproval';
  pendingApprovalId: string;
}

/**
 * The message is signed and the request is terminal (wallet-platform
 * transitions a message request pendingDelivery → delivered once all
 * messages are signed; the txRequest-level 'signed' state is never used for
 * message requests).
 */
export interface SignedMessageDelivered extends SignedMessageBase {
  state: 'delivered';
  // @deprecated - use `signature` instead
  txHash: string;
  signature: string;
}

/**
 * Discriminated on the wallet-platform txRequest state. BREAKING: consumers
 * that previously read `txHash`/`signature` without narrowing must first
 * check `state === 'delivered'`.
 */
export type SignedMessage = SignedMessagePendingApproval | SignedMessageDelivered;

export interface RecoverWalletTokenOptions {
  tokenContractAddress: string;
  wallet: IWallet;
  recipient: string;
  broadcast?: boolean;
  walletPassphrase?: string;
  prv?: string;
}

export interface Recipient {
  address: string;
  amount: string;
  data?: string;
}

export interface RecoverTokenTransaction {
  halfSigned: {
    recipient: Recipient;
    expireTime: number;
    contractSequenceId: number;
    operationHash: string;
    signature: string;
    gasLimit: number;
    gasPrice: number;
    tokenContractAddress: string;
    walletId: string;
  };
}

export interface TokenEnablementConfig {
  requiresTokenEnablement: boolean;
  supportsMultipleTokenEnablements: boolean;
  validateWallet?: (walletType: string) => void;
  getEnableTokenType?: (tokenName: string) => string;
}

export interface MessagePrep {
  encodeMessage(message: string): string;
}

/**
 * 'redpallas' is the MPC algorithm used for the Zcash Orchard shielded pool (RedPallas /
 * "Ironwood"). Today it only supports DKG (key generation) via MPCv2 in this SDK - there is no
 * online self-custody DSG (transaction signing) entrypoint yet, though the underlying
 * signature-share primitives (`bitgo/tss/redpallas`) and the `sendSignatureShareV2` MPCv2
 * request type exist as groundwork for a future custodial/cold (SMC/OVC) DSG signing flow.
 * It is additive: existing coins never return it from `getMPCAlgorithm()` unless explicitly
 * implemented to do so, so this does not change behavior for any existing ECDSA/EdDSA coin or
 * for ZEC's existing transparent (secp256k1) multisig/TSS flows.
 */
export type MPCAlgorithm = 'ecdsa' | 'eddsa' | 'redpallas';

export type NFTTransferOptions = {
  tokenContractAddress: string;
  recipientAddress: string;
} & (
  | {
      type: 'ERC721' | TokenType.DIGITAL_ASSET;
      tokenId: string;
    }
  | {
      type: 'ERC1155';
      entries: { tokenId: string; amount: number }[];
    }
);

export type BuildNftTransferDataOptions = NFTTransferOptions & {
  fromAddress: string;
};

export interface BaseBroadcastTransactionOptions {
  serializedSignedTransaction: string;
  transactions?: MPCTx[];
}

export interface BaseBroadcastTransactionResult {
  txId?: string;
  txIds?: string[];
}

export interface IBaseCoin {
  type: string;
  tokenConfig?: BaseTokenConfig;
  getConfig(): Readonly<StaticsBaseCoin>;
  url(suffix: string): string;
  wallets(): IWallets;
  enterprises(): IEnterprises;
  keychains(): IKeychains;
  webhooks(): IWebhooks;
  pendingApprovals(): IPendingApprovals;
  markets(): IMarkets;
  getChain(): string;
  getFamily(): string;
  getFullName(): string;
  valuelessTransferAllowed(): boolean;
  checkRecipient(
    recipient: { address: string; amount: string | number },
    options?: { allowZeroAmount?: boolean }
  ): void;
  sweepWithSendMany(): boolean;
  transactionDataAllowed(): boolean;
  allowsAccountConsolidations(): boolean;
  supportsResourceDelegation(): boolean;
  getTokenEnablementConfig(): TokenEnablementConfig;
  supportsTss(): boolean;
  supportsMultisig(): boolean;
  getDefaultMultisigType(): MultisigType | undefined;
  supportsDeriveKeyWithSeed(): boolean;
  isEVM(): boolean;
  supportsBlsDkg(): boolean;
  prepareColdTransaction<T extends TransactionPrebuild>(
    txPrebuild: T,
    keychains: Triple<Keychain>
  ): T & ColdTransactionPrebuild;
  getBaseFactor(): number | string;
  baseUnitsToBigUnits(baseUnits: string | number): string;
  bigUnitsToBaseUnits(bigUnits: string | number): string;
  preprocessBuildParams(params: Record<string, any>): Record<string, any>;
  signMessage(key: { prv: string }, message: string): Promise<Buffer>;
  createKeySignatures(
    prv: string,
    backupKeychain: { pub: string },
    bitgoKeychain: { pub: string }
  ): Promise<{
    backup: string;
    bitgo: string;
  }>;
  explainTransaction(
    options: Record<string, any>,
    wallet?: IWallet
  ): Promise<ITransactionExplanation<any, string | number> | undefined>;
  verifyTransaction(params: VerifyTransactionOptions): Promise<boolean>;
  /**
   * Declarative table of no-recipient intent validators keyed by declared intentType.
   * Base default is empty (fail-closed when verified via `verifyNoRecipientIntent`).
   */
  getNoRecipientIntentValidators?(): Record<string, NoRecipientIntentSpec>;
  verifyAddress(params: VerifyAddressOptions): Promise<boolean>;
  isWalletAddress(params: VerifyAddressOptions | TssVerifyAddressOptions, wallet?: IWallet): Promise<boolean>;
  deriveAddress(params: DeriveAddressOptions): Promise<DeriveAddressResult>;
  canonicalAddress(address: string, format: unknown): string;
  supportsBlockTarget(): boolean;
  supportsLightning(): boolean;
  supportsMessageSigning(): boolean;
  supportsSigningTypedData(): boolean;
  /**
   * Coin-specific validation of a message payload before it is forwarded for signing.
   * Implementations must throw when the message is not signable for this coin.
   */
  validateSignableMessage?(message: Pick<Message, 'messageRaw' | 'messageStandardType' | 'signerAddress'>): void;
  supplementGenerateWallet(walletParams: SupplementGenerateWalletOptions, keychains: KeychainsTriplet): Promise<any>;
  getExtraPrebuildParams(buildParams: ExtraPrebuildParamsOptions): Promise<Record<string, unknown>>;
  postProcessPrebuild(prebuildResponse: TransactionPrebuild): Promise<TransactionPrebuild>;
  presignTransaction(params: PresignTransactionOptions): Promise<PresignTransactionOptions>;
  signWithCustomSigningFunction?(
    customSigningFunction: CustomSigningFunction,
    signTransactionParams: { txPrebuild: TransactionPrebuild; pubs: string[] }
  ): Promise<SignedTransaction>;
  newWalletObject(walletParams: any): IWallet;
  feeEstimate(params: FeeEstimateOptions): Promise<any>;
  deriveKeyWithSeed(params: DeriveKeyWithSeedOptions): { key: string; derivationPath: string };
  keyIdsForSigning(): number[];
  preCreateBitGo(params: PrecreateBitGoOptions): void;
  initiateRecovery(params: InitiateRecoveryOptions): never;
  parseTransaction(params: ParseTransactionOptions): Promise<ParsedTransaction>;
  generateKeyPair(seed?: Buffer): KeyPair;
  generateRootKeyPair(seed?: Buffer): KeyPair;
  isValidPub(pub: string): boolean;
  isValidMofNSetup(params: ValidMofNOptions): boolean;
  isValidAddress(address: string): boolean;
  signTransaction(params: SignTransactionOptions): Promise<SignedTransaction>;
  getSignablePayload(serializedTx: string): Promise<Buffer>;
  getMPCAlgorithm(): MPCAlgorithm;
  // TODO - this only belongs in eth coins
  recoverToken(params: RecoverWalletTokenOptions): Promise<RecoverTokenTransaction>;
  getInscriptionBuilder(wallet: Wallet): IInscriptionBuilder;

  /**
   * Build the call data for transferring a NFT(s).
   * @param params Options specifying the token contract, token recipient & the token(s) to be transferred
   * @return the hex string for the contract call.
   */
  buildNftTransferData(params: BuildNftTransferDataOptions): string | TokenTransferRecipientParams;
  getHashFunction(): Hash;
  /**
   * Returns true when signableHex is already the final signing hash for MPC signing
   * (e.g. SHA-256 for Avalanche atomic cross-chain txs). Only implemented by coins
   * that produce pre-hashed signable material.
   */
  isSignablePreHashed?(unsignedTx: SignableTransaction): boolean;
  broadcastTransaction(params: BaseBroadcastTransactionOptions): Promise<BaseBroadcastTransactionResult>;
  setCoinSpecificFieldsInIntent(intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions): void;

  /**
   * Audit a key to determine if it is valid for the coin.
   * @param {Object} params - The parameters for the audit
   * @param {string} params.publicKey  - The public portion of the key
   * @param {string} params.encryptedPrv - The encrypted private key
   * @param {string} params.walletPassphrase - The passphrase to decrypt the private key
   * @param {string} params.multiSigType - The type of multisig (e.g. 'onchain' or 'tss')
   */
  assertIsValidKey(params: AuditKeyParams): Promise<void>;
  requiresWalletInitializationTransaction(): boolean;
}
