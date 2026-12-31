/**
 * @prettier
 */
import {
  classifyRecoveryKeys,
  AddressCoinSpecific,
  BitGoBase,
  BuildNftTransferDataOptions,
  common,
  DefiIntentParams,
  Ecdsa,
  ECDSAMethodTypes,
  ECDSAUtils,
  ErrorNoInputToRecover,
  EthereumLibraryUnavailableError,
  FeeEstimateOptions,
  FullySignedTransaction,
  getIsUnsignedSweep,
  HalfSignedTransaction,
  InvalidAddressError,
  InvalidAddressVerificationObjectPropertyError,
  InvalidTransactionError,
  ITransactionRecipient,
  IWallet,
  KeyPair,
  MPCSweepRecoveryOptions,
  MPCSweepTxs,
  MPCTx,
  MPCTxs,
  ParsedTransaction,
  ParseTransactionOptions,
  PrebuildTransactionResult,
  PresignTransactionOptions as BasePresignTransactionOptions,
  Recipient,
  RecoveryKeyMismatchError,
  RecoveryProviderError,
  SignTransactionOptions as BaseSignTransactionOptions,
  TxIntentMismatchError,
  TxIntentMismatchRecipientError,
  TransactionParams,
  TransactionPrebuild as BaseTransactionPrebuild,
  TransactionRecipient,
  TypedData,
  UnexpectedAddressError,
  UnsignedTransactionTss,
  Util,
  VerifyAddressOptions as BaseVerifyAddressOptions,
  VerifyTransactionOptions,
  Wallet,
  verifyMPCWalletAddress,
  deriveMPCWalletAddress,
  TssVerifyAddressOptions,
  isTssVerifyAddressOptions,
  DeriveAddressOptions,
  DeriveAddressResult,
  NO_RECIPIENT_TX_TYPES,
  CoinWithSignableConsistency,
} from '@bitgo/sdk-core';
import { getDerivationPath } from '@bitgo/sdk-lib-mpc';
import { bip32 } from '@bitgo/secp256k1';
import {
  BaseCoin as StaticsBaseCoin,
  ChainIdNotFoundError,
  CoinFeature,
  coins,
  ContractAddressDefinedToken,
  Erc7984Coin,
  EthLikeERC721Token,
  EthereumNetwork as EthLikeNetwork,
  ethGasConfigs,
  UnderlyingAsset,
} from '@bitgo/statics';
import type * as EthLikeCommon from '@ethereumjs/common';
import type * as EthLikeTxLib from '@ethereumjs/tx';
import { FeeMarketEIP1559Transaction, Transaction as LegacyTransaction, TransactionFactory } from '@ethereumjs/tx';
import { RLP } from '@ethereumjs/rlp';
import { SignTypedDataVersion, TypedDataUtils, TypedMessage } from '@metamask/eth-sig-util';
import { BigNumber } from 'bignumber.js';
import BN from 'bn.js';
import { randomBytes } from 'crypto';
import debugLib from 'debug';
import {
  addHexPrefix,
  bufArrToArr,
  stripHexPrefix,
  bufferToHex,
  ECDSASignature,
  fromRpcSig,
  setLengthLeft,
  toBuffer,
  toRpcSig,
} from 'ethereumjs-util';
import Keccak from 'keccak';
import _ from 'lodash';
import secp256k1 from 'secp256k1';

import { AbstractEthLikeCoin } from './abstractEthLikeCoin';
import { EthLikeToken } from './ethLikeToken';
import {
  calculateForwarderV1Address,
  coinFamiliesWithL1Fees,
  confidentialTransferWithProofMethodId,
  confidentialTransferWithProofTypes,
  approveMethodId,
  decodeApproveCalldata,
  decodeFinalizeUnwrapCalldata,
  decodeNativeTransferData,
  decodeTransferData,
  decodeUnwrapCalldata,
  decodeWrapCalldata,
  ERC1155TransferBuilder,
  EthTransactionData,
  ERC721TransferBuilder,
  getCommon,
  getCreateForwarderParamsAndTypes,
  getProxyInitcode,
  getRawDecoded,
  getToken,
  KeyPair as KeyPairLib,
  sendMultisigMethodId,
  TransactionBuilder,
  TransferBuilder,
  UINT64_MAX,
} from './lib';
import { SendCrossChainRecoveryOptions } from './types';

/**
 * The prebuilt hop transaction returned from the HSM
 */
interface HopPrebuild {
  tx: string;
  id: string;
  signature: string;
  paymentId: string;
  gasPrice: number;
  gasLimit: number;
  amount: number;
  recipient: string;
  nonce: number;
  userReqSig: string;
  gasPriceMax: number;
}

/**
 * The extra parameters to send to platform build route for hop transactions
 */
interface HopParams {
  hopParams: {
    gasPriceMax: number;
    userReqSig: string;
    paymentId: string;
    gasLimit: number;
  };
}

export interface EIP1559 {
  maxPriorityFeePerGas: number;
  maxFeePerGas: number;
}

export interface ReplayProtectionOptions {
  chain: string | number;
  hardfork: string;
}

export interface TransactionPrebuild extends BaseTransactionPrebuild {
  hopTransaction?: HopPrebuild;
  buildParams: {
    recipients: Recipient[];
  };
  recipients: TransactionRecipient[];
  nextContractSequenceId: number;
  gasPrice: number;
  gasLimit: number;
  isBatch: boolean;
  coin: string;
  token?: string;
  txInfo?: {
    recipients?: TransactionRecipient[];
    nextContractSequenceId?: number;
    eip1559?: EIP1559;
    isBatch?: boolean;
  };
  /**
   * Server-evaluated Flipt rollout state for the multisig enable-token verification:
   * absent or false keeps the legacy flow; an explicit true enables the strict flow.
   */
  multisigEnableTokenStrictVerification?: boolean;
}

export interface SignFinalOptions {
  txPrebuild: {
    eip1559?: EIP1559;
    replayProtectionOptions?: ReplayProtectionOptions;
    gasPrice?: string;
    gasLimit?: string;
    recipients?: Recipient[];
    halfSigned?: {
      expireTime: number;
      contractSequenceId: number;
      backupKeyNonce?: number;
      signature: string;
      txHex?: string;
    };
    nextContractSequenceId?: number;
    hopTransaction?: string;
    backupKeyNonce?: number;
    isBatch?: boolean;
    txHex?: string;
    expireTime?: number;
    txInfo?: {
      recipients?: TransactionRecipient[];
      nextContractSequenceId?: number;
      eip1559?: EIP1559;
      isBatch?: boolean;
    };
  };
  signingKeyNonce?: number;
  walletContractAddress?: string;
  prv: string;
  recipients?: Recipient[];
  common?: EthLikeCommon.default;
}

export interface SignTransactionOptions extends BaseSignTransactionOptions, SignFinalOptions {
  isLastSignature?: boolean;
  expireTime?: number;
  sequenceId?: number;
  gasLimit?: number;
  gasPrice?: number;
  custodianTransactionId?: string;
  common?: EthLikeCommon.default;
  walletVersion?: number;
}

export type SignedTransaction = HalfSignedTransaction | FullySignedTransaction;

export interface FeesUsed {
  gasPrice: number;
  gasLimit: number;
}

interface PrecreateBitGoOptions {
  enterprise?: string;
  newFeeAddress?: string;
}

export interface OfflineVaultTxInfo {
  nextContractSequenceId?: string;
  contractSequenceId?: string;
  expireTime?: number;
  tx?: string;
  txHex?: string;
  userKey?: string;
  backupKey?: string;
  coin: string;
  gasPrice: number;
  gasLimit: number;
  recipients: Recipient[];
  walletContractAddress: string;
  amount: string;
  backupKeyNonce: number;
  // For Eth Specific Coins
  eip1559?: EIP1559;
  replayProtectionOptions?: ReplayProtectionOptions;
  // For Hot Wallet EvmBasedCrossChainRecovery Specific
  halfSigned?: HalfSignedTransaction;
  feesUsed?: FeesUsed;
  isEvmBasedCrossChainRecovery?: boolean;
  walletVersion?: number;
}

export type RecoverySweepTxInfo = Pick<
  OfflineVaultTxInfo,
  | 'userKey'
  | 'recipients'
  | 'expireTime'
  | 'walletContractAddress'
  | 'backupKeyNonce'
  | 'gasPrice'
  | 'gasLimit'
  | 'eip1559'
> & { contractSequenceId?: string | number; tokenContractAddress?: string };

export interface RecoveryTxForBackupSigning {
  txHash: string;
  txHex: string;
}

interface UnformattedTxInfo {
  recipient: Recipient;
}

export type UnsignedSweepTxMPCv2 = {
  txRequests: {
    transactions: [
      {
        unsignedTx: UnsignedTransactionTss;
        nonce: number;
        signatureShares: [];
      }
    ];
    walletCoin: string;
  }[];
};

export type UnsignedBuilConsolidation = {
  transactions: MPCSweepTxs[] | UnsignedSweepTxMPCv2[] | RecoveryInfo[] | OfflineVaultTxInfo[];
  lastScanIndex: number;
};

export type RecoverOptionsWithBytes = {
  isTss: true;
  /**
   * @deprecated this is no longer used
   */
  openSSLBytes?: Uint8Array;
};

export type NonTSSRecoverOptions = {
  isTss?: false | undefined;
};

export type TSSRecoverOptions = RecoverOptionsWithBytes | NonTSSRecoverOptions;

export type RecoverOptions = {
  /** [encrypted] xprv, xpub or TSS key share. Omitted by unsigned TSS sweeps which pass `bitgoKey` instead. */
  userKey?: string;
  /** [encrypted] xprv, xpub or TSS key share. Omitted by unsigned TSS sweeps which pass `bitgoKey` instead. */
  backupKey?: string;
  /** TSS common keychain, the only key an unsigned Safe sweep supplies */
  bitgoKey?: string;
  walletPassphrase?: string;
  walletContractAddress: string; // use this as walletBaseAddress for TSS
  recoveryDestination: string;
  krsProvider?: string;
  gasPrice?: number;
  gasLimit?: number;
  eip1559?: EIP1559;
  replayProtectionOptions?: ReplayProtectionOptions;
  bitgoFeeAddress?: string;
  bitgoDestinationAddress?: string;
  tokenContractAddress?: string;
  intendedChain?: string;
  common?: EthLikeCommon.default;
  derivationSeed?: string;
  apiKey?: string; // optional API key to use instead of the one from the environment
  isUnsignedSweep?: boolean; // specify if this is an unsigned recovery
  /** ERC-7984: skip auto-query and use this encrypted balance handle directly (bytes32, 0x-prefixed) */
  encryptedHandle?: string;
} & TSSRecoverOptions;

export type GetBatchExecutionInfoRT = {
  values: [string[], string[]];
  totalAmount: string;
};

export interface BuildTransactionParams {
  to: string;
  nonce?: number;
  value: number;
  data?: Buffer;
  gasPrice?: number;
  gasLimit?: number;
  eip1559?: EIP1559;
  replayProtectionOptions?: ReplayProtectionOptions;
}

export interface RecoveryInfo {
  id: string;
  tx: string;
  backupKey?: string;
  coin?: string;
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

export interface RecoverTokenOptions {
  tokenContractAddress: string;
  wallet: Wallet;
  recipient: string;
  broadcast?: boolean;
  walletPassphrase?: string;
  prv?: string;
}

export interface GetSendMethodArgsOptions {
  recipient: Recipient;
  expireTime: number;
  contractSequenceId: number;
  signature: string;
}

export interface SendMethodArgs {
  name: string;
  type: string;
  value: any;
}

interface HopTransactionBuildOptions {
  wallet: Wallet;
  recipients: Recipient[];
  walletPassphrase: string;
}

export interface BuildOptions {
  hop?: boolean;
  wallet?: Wallet;
  recipients?: Recipient[];
  walletPassphrase?: string;
  [index: string]: unknown;
}

interface FeeEstimate {
  gasLimitEstimate: number;
  feeEstimate: number;
}

interface EthTransactionParams extends TransactionParams {
  gasPrice?: number;
  gasLimit?: number;
  hopParams?: HopParams;
  hop?: boolean;
  prebuildTx?: PrebuildTransactionResult;
  tokenName?: string;
  feeToken?: string;
  /** Stored-intent top-level amount shape for `bridgeFunds` intents. */
  amount?: { value: string; symbol: string } | string;
  defiParams?: DefiIntentParams;
  /** ERC-7984 shield intent (`type: 'wrapApprove' | 'wrap'`): wrapper coin name and exact amount. */
  wrapParams?: { tokenName: string; amount: string };
  /** ERC-7984 unshield intent (`type: 'unwrap'`): wrapper coin name and plaintext amount. */
  unwrapParams?: { tokenName: string; amount: string };
  /** Set on server-leg pending-approval rebuilds, which carry no caller wrapParams/unwrapParams. */
  pendingApprovalId?: string;
}

const MAX_UINT256 = 2n ** 256n - 1n;
const HYPEEVM_CORE_WRITER_CONTRACT = '0x3333333333333333333333333333333333333333';
const HYPEEVM_BRIDGE_ACTION_HEADER = Buffer.from([0x01, 0x00, 0x00, 0x06]);
const HYPEEVM_BRIDGE_DECIMAL_DIVISOR = 10n ** 10n;

export interface VerifyEthTransactionOptions extends VerifyTransactionOptions {
  txPrebuild: TransactionPrebuild;
  txParams: EthTransactionParams;
}

interface PresignTransactionOptions extends TransactionPrebuild, BasePresignTransactionOptions {
  wallet: Wallet;
}

interface EthAddressCoinSpecifics extends AddressCoinSpecific {
  forwarderVersion: number;
  salt?: string;
  feeAddress?: string;
}

export const DEFAULT_SCAN_FACTOR = 20;
export interface EthConsolidationRecoveryOptions {
  coinName?: string;
  walletContractAddress?: string;
  apiKey?: string;
  isTss?: boolean;
  userKey?: string;
  backupKey?: string;
  walletPassphrase?: string;
  recoveryDestination?: string;
  krsProvider?: string;
  gasPrice?: number;
  gasLimit?: number;
  eip1559?: EIP1559;
  replayProtectionOptions?: ReplayProtectionOptions;
  bitgoFeeAddress?: string;
  bitgoDestinationAddress?: string;
  tokenContractAddress?: string;
  intendedChain?: string;
  common?: EthLikeCommon.default;
  derivationSeed?: string;
  bitgoKey?: string;
  startingScanIndex?: number;
  endingScanIndex?: number;
  ignoreAddressTypes?: unknown;
}

export interface VerifyEthAddressOptions extends BaseVerifyAddressOptions {
  baseAddress: string;
  coinSpecific: EthAddressCoinSpecifics;
  forwarderVersion?: number;
  walletVersion?: number;
}

export type TssVerifyEthAddressOptions = TssVerifyAddressOptions & VerifyEthAddressOptions;

/**
 * Keychain with ethAddress for BIP32 wallet verification (V1, V2, V4)
 * Used for wallets that derive addresses using Ethereum addresses from keychains
 */
export interface KeychainWithEthAddress {
  ethAddress: string;
  pub: string;
}

/**
 * BIP32 wallet base address verification options
 * Supports V1, V2, and V4 wallets that use ethAddress-based derivation
 */
export interface VerifyContractBaseAddressOptions extends VerifyEthAddressOptions {
  walletVersion: number;
  keychains: KeychainWithEthAddress[];
}

/**
 * Type guard to check if params are for BIP32 base address verification (V1, V2, V4)
 * These wallet versions use ethAddress for address derivation
 */
export function isVerifyContractBaseAddressOptions(
  params: VerifyEthAddressOptions | TssVerifyEthAddressOptions
): params is VerifyContractBaseAddressOptions {
  return (
    (params.walletVersion === 1 || params.walletVersion === 2 || params.walletVersion === 4) &&
    'keychains' in params &&
    Array.isArray(params.keychains) &&
    params.keychains.length === 3 &&
    params.keychains.every((kc: any) => 'ethAddress' in kc && typeof kc.ethAddress === 'string')
  );
}

const debug = debugLib('bitgo:v2:ethlike');

let erc7984WrappersByUnderlying: ReadonlyMap<string, ReadonlySet<string>> | undefined;

/**
 * Lowercased wrapper (spender) addresses of every registered ERC-7984 shield pair, keyed by the lowercased
 * address of the pair's underlying ERC-20. Statics is static for the lifetime of the process, so this is
 * computed once.
 */
function getErc7984WrappersByUnderlying(): ReadonlyMap<string, ReadonlySet<string>> {
  if (!erc7984WrappersByUnderlying) {
    const byUnderlying = new Map<string, Set<string>>();
    coins.forEach((coin) => {
      if (coin instanceof Erc7984Coin && coin.underlyingErc20Address && coin.contractAddress) {
        const underlying = coin.underlyingErc20Address.toLowerCase();
        const wrappers = byUnderlying.get(underlying) ?? new Set<string>();
        wrappers.add(coin.contractAddress.toLowerCase());
        byUnderlying.set(underlying, wrappers);
      }
    });
    erc7984WrappersByUnderlying = byUnderlying;
  }
  return erc7984WrappersByUnderlying;
}

interface Erc7984NetworkWrappers {
  byTokenName: ReadonlyMap<string, string>;
  addresses: ReadonlySet<string>;
}

const erc7984WrappersByNetwork = new WeakMap<EthLikeNetwork, Erc7984NetworkWrappers>();

/**
 * Lowercased wrapper contract addresses of every registered ERC-7984 pair on one network, by pair name and as
 * a set. Keyed on the network, not on `underlyingErc20Address` (only some pairs carry it), so a mainnet
 * wallet never accepts a testnet wrapper and every intent type resolves wrappers by the same rule.
 */
function getErc7984WrappersForNetwork(network: EthLikeNetwork): Erc7984NetworkWrappers {
  let wrappers = erc7984WrappersByNetwork.get(network);
  if (!wrappers) {
    const byTokenName = new Map<string, string>();
    coins.forEach((coin) => {
      if (coin instanceof Erc7984Coin && coin.contractAddress && coin.network === network) {
        byTokenName.set(coin.name, coin.contractAddress.toLowerCase());
      }
    });
    wrappers = { byTokenName, addresses: new Set(byTokenName.values()) };
    erc7984WrappersByNetwork.set(network, wrappers);
  }
  return wrappers;
}

export const optionalDeps = {
  get ethAbi() {
    try {
      return require('ethereumjs-abi');
    } catch (e) {
      debug('unable to load ethereumjs-abi:');
      debug(e.stack);
      throw new EthereumLibraryUnavailableError(`ethereumjs-abi`);
    }
  },

  get ethUtil() {
    try {
      return require('ethereumjs-util');
    } catch (e) {
      debug('unable to load ethereumjs-util:');
      debug(e.stack);
      throw new EthereumLibraryUnavailableError(`ethereumjs-util`);
    }
  },

  get EthTx(): typeof EthLikeTxLib {
    try {
      return require('@ethereumjs/tx');
    } catch (e) {
      debug('unable to load @ethereumjs/tx');
      debug(e.stack);
      throw new EthereumLibraryUnavailableError(`@ethereumjs/tx`);
    }
  },

  get EthCommon(): typeof EthLikeCommon {
    try {
      return require('@ethereumjs/common');
    } catch (e) {
      debug('unable to load @ethereumjs/common:');
      debug(e.stack);
      throw new EthereumLibraryUnavailableError(`@ethereumjs/common`);
    }
  },
};

/** Intent types other than payments that verifyTssTransaction already verifies. */
const TSS_DEDICATED_INTENT_TYPES = new Set([
  'defiApprove',
  'defiDeposit',
  'defiWithdraw',
  'wrapApprove',
  'consolidate',
  'consolidateToken',
  'tokenApproval',
  'fillNonce',
  'transferToken',
  'transfertoken',
  'bridgeFunds',
]);

/**
 * Consolidation intents, in both the camelCase spelling callers build with and the kebab-case
 * spelling WP may persist. Kept local to this module: sdk-core's NO_RECIPIENT_TX_TYPES is shared
 * with non-EVM coins and must not grow EVM-only entries.
 */
const TSS_CONSOLIDATION_INTENT_TYPES = new Set(['consolidate', 'consolidateToken', 'consolidate-token']);

/** Contract-call / custom-tx intent spellings verified against a single declared recipient. */
const TSS_CONTRACT_CALL_INTENT_TYPES = new Set(['contractCall', 'contract-call', 'customTx', 'custom-tx']);

/**
 * Live EVM TSS intent types that reach `AbstractEthLikeNewCoins.verifyTssTransaction` with no
 * verifier implemented in this base class yet — either blocked on upstream caller/WP input or
 * owned by another product team. Every entry maps to live EVM production traffic (180-day
 * Snowflake audit) or active EVM WP routes and carries an owner/tracking reference.
 *
 * Value is `true` for cross-chain EVM intents, or the restricted set of allowed `getFamily()`
 * values when the intent only exists on specific EVM chain families (e.g. `export` on FLR,
 * `spotTransfer` on HyperEVM, Zama ERC-7984 legs on ETH).
 *
 * Any intent type NOT verified by `verifyTssTransaction` and NOT matched here fails closed
 * (throws `TxIntentMismatchRecipientError`). Do not add non-EVM or unused labels here.
 */
const TSS_EXEMPT_UNVERIFIED_INTENT_TYPES: Record<string, true | readonly string[]> = {
  // Fee-bump replacement: needs original tx (nonce/to/value/data) in txParams (CECHO-2871).
  acceleration: true,
  // FLR cross-chain atomic export/import: coin-specific Avalanche codec verifier (CECHO-2687).
  export: ['flr'],
  Export: ['flr'],
  import: ['flr'],
  Import: ['flr'],
  importtoc: ['flr'],
  ImportToC: ['flr'],
  // The kebab-case DeFi spellings (`defi-approve` / `defi-deposit` / `defi-withdraw`) are
  // deliberately absent. A stored request that carries them with no recipients is already rejected
  // by sdk-core's `resolveEffectiveTxParams` (they are not in NO_RECIPIENT_TX_TYPES), and listing
  // them here would let a request that *does* carry recipients skip the camelCase
  // defiApprove/defiDeposit/defiWithdraw verifiers above. They therefore fail closed.
  // DeFi native wrap/unwrap (WETH9 deposit()/withdraw(uint256)): blocked by selector collision (DEFI-749).
  wrapNative: ['eth'],
  'wrap-native': ['eth'],
  unwrapNative: ['eth'],
  'unwrap-native': ['eth'],
  // Zama ERC-7984 shield/unshield/enable legs on base chain coin (`Eth` / `Hteth`):
  // `Erc7984Token` verifies token-coin paths, while base-coin TSS legs await CoinsHalo port (CHALO-1880 / CECHO-2720).
  enableToken: ['eth'],
  enabletoken: ['eth'],
  wrap: ['eth'],
  unwrap: ['eth'],
  finalizeUnwrap: ['eth'],
  // HyperEVM HyperCore <-> HyperEVM spot transfer (Staking / HyperEVM precompile).
  spotTransfer: ['hypeevm'],
  // EVM staking & precompile intents (Staking team). No verifier exists for these in this base
  // class yet, so each entry is scoped to the `getFamily()` values that actually serve it. Audit
  // basis: wallet-platform `AbstractEthLikeCommon.buildTransactionWithIntent`
  // (`app/controllers/api/v2/coins/abstractEthLikeCommon.ts`) plus each coin's hook override
  // (getStakingData / getDelegationData / getClaimData / getStakeWithCallData), cross-checked with
  // the 180-day Snowflake intent audit. Any family outside the set fails closed.
  //
  // `stake`: ETH 2.0 deposit contract (eth), XDC, HyperEVM `getStakingData`. Other families inherit
  // the case but have no `eth2DepositContract` in their network config, so they cannot build it.
  stake: ['eth', 'hypeevm', 'xdc'],
  // `stakeWithCallData` / `unstakeWithCallData`: generic `getStakeWithCallData`; live traffic is eth
  // only (Snowflake: 8,861 / 49 eth rows). Other families inherit the handler but serve none.
  stakeWithCallData: ['eth'],
  unstakeWithCallData: ['eth'],
  // `switchValidatorWithCallData`: CoreDAO has a dedicated implementation (`coredao.ts`, Flipt
  // `coredao-switch-validator`), and staking-service emits it for ETH validator consolidation
  // behind a feature flag (Wallet Platform carries a positive `hteth` TSS fixture).
  switchValidatorWithCallData: ['coredao', 'eth'],
  // `delegate` / `undelegate`: BSC, Bera, CoreDAO, FLR (WFLR/TWC2FLR token only), HyperEVM, IP, OG,
  // SeiEVM, Somnia, XDC. Every other family's `getDelegationData` throws "Delegation not supported".
  delegate: ['bsc', 'bera', 'coredao', 'flr', 'hypeevm', 'ip', 'og', 'seievm', 'somi', 'stt', 'xdc'],
  undelegate: ['bsc', 'bera', 'coredao', 'flr', 'hypeevm', 'ip', 'og', 'seievm', 'somi', 'stt', 'xdc'],
  // `switchValidator`: BSC, Bera, FLR, IP, OG, SeiEVM, Somnia. CoreDAO/XDC/HyperEVM reject it.
  switchValidator: ['bsc', 'bera', 'flr', 'ip', 'og', 'seievm', 'somi', 'stt'],
  // `claim`: BSC, Bera, FLR, HyperEVM, IP, OG, SeiEVM, Somnia, XDC. CoreDAO rejects `claim` (its hook
  // asserts `stakeClaimRewards`).
  claim: ['bsc', 'bera', 'flr', 'hypeevm', 'ip', 'og', 'seievm', 'somi', 'stt', 'xdc'],
  // `stakeClaimRewards`: CoreDAO asserts this exact type; the generic claim hooks on Bera/FLR/IP/OG/
  // SeiEVM/Somnia accept it too, and the ZAMA calldata path (`recipients[0].data` ->
  // `getStakeWithCallData`) is eth. BSC/HyperEVM/XDC reject it.
  stakeClaimRewards: ['eth', 'coredao', 'bera', 'flr', 'ip', 'og', 'seievm', 'somi', 'stt'],
};

function isExemptUnverifiedTssIntent(txType: string, family: string): boolean {
  const rule = Object.prototype.hasOwnProperty.call(TSS_EXEMPT_UNVERIFIED_INTENT_TYPES, txType)
    ? TSS_EXEMPT_UNVERIFIED_INTENT_TYPES[txType]
    : undefined;
  if (rule === true) {
    return true;
  }
  return Array.isArray(rule) && rule.includes(family);
}

type TssDecodedArg = ReturnType<typeof getRawDecoded>[number];

const TSS_ERC20_TRANSFER_TYPES = ['address', 'uint256'];
const TSS_ERC20_APPROVE_TYPES = ['address', 'uint256'];
const TSS_DEFI_DEPOSIT_TYPES = ['uint256', 'address'];
const TSS_DEFI_REDEEM_TYPES = ['uint256', 'address', 'address'];
const TSS_NATIVE_BATCH_TYPES = ['address[]', 'uint256[]'];
const TSS_TOKEN_BATCH_TYPES = ['address', 'address[]', 'uint256[]'];
const TSS_BRIDGE_SEND_RAW_ACTION_TYPES = ['bytes'];
const TSS_HYPEEVM_BRIDGE_ARGS_TYPES = ['address', 'uint64', 'uint64'];
const TSS_ERC721_SAFE_TRANSFER_3_TYPES = ['address', 'address', 'uint256'];
const TSS_ERC721_SAFE_TRANSFER_4_TYPES = ['address', 'address', 'uint256', 'bytes'];
const TSS_ERC1155_SAFE_TRANSFER_TYPES = ['address', 'address', 'uint256', 'uint256', 'bytes'];
const TSS_NON_NEGATIVE_INT_RE = /^(0|[1-9][0-9]*)$/;

function tssMethodId(name: string, types: string[]): string {
  return addHexPrefix(optionalDeps.ethAbi.methodID(name, types).toString('hex')).toLowerCase();
}

function isRegisteredFungibleEvmToken(coin: Readonly<StaticsBaseCoin> | undefined): boolean {
  return (
    coin instanceof ContractAddressDefinedToken &&
    !(coin instanceof EthLikeERC721Token) &&
    !(coin instanceof Erc7984Coin) &&
    coin.asset !== UnderlyingAsset.ERC721 &&
    coin.asset !== UnderlyingAsset.ERC1155
  );
}

/**
 * True only for a *positively* classified NFT coin (ERC-721 / ERC-1155). An unregistered contract, or
 * one that merely is not a registered ERC-20, must never inherit the NFT warn-only path.
 */
function isRegisteredNftEvmToken(coin: Readonly<StaticsBaseCoin> | undefined): boolean {
  return (
    !!coin &&
    (coin instanceof EthLikeERC721Token ||
      coin.asset === UnderlyingAsset.ERC721 ||
      coin.asset === UnderlyingAsset.ERC1155)
  );
}

function isEmptyTssCalldata(data?: string): boolean {
  return !data || data === '0x';
}

function tssValuesEqual(a: unknown, b: unknown): boolean {
  try {
    return BigInt(String(a)) === BigInt(String(b));
  } catch {
    return false;
  }
}

/** ABI-decode the arguments after the 4-byte selector, without splitting on the selector bytes. */
function decodeTssCalldataArgs(data: string, types: string[]): TssDecodedArg[] {
  return getRawDecoded(types, Buffer.from(stripHexPrefix(data).slice(8), 'hex'));
}

/** Prefix decoded addresses so the values can be passed back to rawEncode. */
function toTssEncodable(value: TssDecodedArg): unknown {
  if (Array.isArray(value)) {
    return value.map(toTssEncodable);
  }
  return typeof value === 'string' ? addHexPrefix(value) : value;
}

/** Argument width in bytes for the fixed-size ABI types used by the verifiers below. */
const TSS_STATIC_TYPE_BYTES: Record<string, number> = { address: 32, uint256: 32 };

/** Argument bytes for a fully fixed-size type list, or `undefined` when any type is dynamic. */
function tssStaticArgsByteLength(types: string[]): number | undefined {
  let total = 0;
  for (const type of types) {
    const size = TSS_STATIC_TYPE_BYTES[type];
    if (size === undefined) {
      return undefined;
    }
    total += size;
  }
  return total;
}

/** True when every `address` argument word carries the 12 zero bytes the ABI requires on its left. */
function hasCanonicalAddressPadding(args: string, types: string[]): boolean {
  const zeroPaddedAddressPrefix = '0'.repeat(24);
  let offset = 0;
  for (const type of types) {
    if (type === 'address' && args.slice(offset, offset + 24) !== zeroPaddedAddressPrefix) {
      return false;
    }
    offset += 64;
  }
  return true;
}

/**
 * True when the arguments after the selector are exactly the canonical ABI encoding of `types`:
 * no trailing bytes, no dirty address padding, no non-standard dynamic offsets.
 */
function isCanonicalTssCalldata(data: string, types: string[]): boolean {
  try {
    const args = stripHexPrefix(data).slice(8).toLowerCase();
    // Fixed-size arguments (e.g. transfer(address,uint256) is exactly 64 bytes) are checked
    // structurally before decoding, so a wrong word count or dirty address padding fails here as a
    // recipient mismatch instead of surfacing as a decoder error or a silently truncated decode.
    const staticBytes = tssStaticArgsByteLength(types);
    if (staticBytes !== undefined && (args.length !== staticBytes * 2 || !hasCanonicalAddressPadding(args, types))) {
      return false;
    }
    const decoded = decodeTssCalldataArgs(data, types);
    return optionalDeps.ethAbi.rawEncode(types, decoded.map(toTssEncodable)).toString('hex') === args;
  } catch {
    return false;
  }
}

/** ERC-8021 marker: the last 16 bytes of calldata that carries an attribution suffix. */
const ERC_8021_MARKER = '80218021802180218021802180218021';
/** ERC-8021 schema id for a CBOR-encoded attribution payload. */
const ERC_8021_CBOR_SCHEMA_ID = '02';
/** Bytes after the CBOR payload: 2-byte big-endian CBOR length, 1-byte schema id, 16-byte marker. */
const ERC_8021_SCHEMA_2_TRAILER_BYTES = 2 + 1 + 16;
/** Upper bound on the CBOR payload, so a suffix cannot smuggle an arbitrary amount of trailing data. */
const ERC_8021_MAX_CBOR_BYTES = 255;

/**
 * Removes one trailing ERC-8021 schema-2 attribution suffix from calldata, if present:
 * `cbor || cborLength (2 bytes BE) || 0x02 || marker`, where `cbor` is a CBOR map.
 *
 * Solidity ignores calldata past the ABI arguments, so the suffix cannot change what the call
 * does; it only tags the transaction for off-chain attribution. defi-service tags a wallet's first
 * Aave vault deposit this way. Returns `data` unchanged when the tail is not a well-formed suffix,
 * so the canonical check that follows still rejects any other trailing bytes.
 */
function stripErc8021AttributionSuffix(data: string): string {
  const hex = stripHexPrefix(data).toLowerCase();
  const selectorChars = 8;
  const trailerChars = ERC_8021_SCHEMA_2_TRAILER_BYTES * 2;
  if (hex.length % 2 !== 0 || hex.length < selectorChars + trailerChars || !hex.endsWith(ERC_8021_MARKER)) {
    return data;
  }
  const schemaStart = hex.length - ERC_8021_MARKER.length - 2;
  if (hex.slice(schemaStart, schemaStart + 2) !== ERC_8021_CBOR_SCHEMA_ID) {
    return data;
  }
  const cborLength = parseInt(hex.slice(schemaStart - 4, schemaStart), 16);
  if (!(cborLength > 0 && cborLength <= ERC_8021_MAX_CBOR_BYTES)) {
    return data;
  }
  const suffixChars = cborLength * 2 + trailerChars;
  if (hex.length - selectorChars < suffixChars) {
    return data;
  }
  const payloadStart = hex.length - suffixChars;
  // CBOR major type 5 (map): the first byte is 0xa0..0xbf.
  const firstPayloadByte = parseInt(hex.slice(payloadStart, payloadStart + 2), 16);
  if (firstPayloadByte >> 5 !== 5) {
    return data;
  }
  return addHexPrefix(hex.slice(0, payloadStart));
}

export abstract class AbstractEthLikeNewCoins extends AbstractEthLikeCoin implements CoinWithSignableConsistency {
  static hopTransactionSalt = 'bitgoHopAddressRequestSalt';
  protected readonly sendMethodName: 'sendMultiSig' | 'sendMultiSigToken';

  readonly staticsCoin?: Readonly<StaticsBaseCoin>;

  protected constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo, staticsCoin);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this.staticsCoin = staticsCoin;
    this.sendMethodName = 'sendMultiSig';
  }

  /**
   * Method to return the coin's network object
   * @returns {EthLikeNetwork | undefined}
   */
  getNetwork(): EthLikeNetwork | undefined {
    return this.staticsCoin?.network as EthLikeNetwork;
  }

  /**
   * Evaluates whether an address string is valid for this coin
   * @param {string} address
   * @returns {boolean} True if address is the valid ethlike adderss
   */
  isValidAddress(address: string): boolean {
    return optionalDeps.ethUtil.isValidAddress(optionalDeps.ethUtil.addHexPrefix(address));
  }

  /**
   * Flag for sending data along with transactions
   * @returns {boolean} True if okay to send tx data (ETH), false otherwise
   */
  transactionDataAllowed() {
    return true;
  }

  /** @inheritDoc */
  supportsMessageSigning(): boolean {
    return true;
  }

  /** @inheritDoc */
  supportsSigningTypedData(): boolean {
    return true;
  }

  /**
   * Default expire time for a contract call (1 week)
   * @returns {number} Time in seconds
   */
  getDefaultExpireTime(): number {
    return Math.floor(new Date().getTime() / 1000) + 60 * 60 * 24 * 7;
  }

  /**
   * Method to get the custom chain common object based on params from recovery
   * @param {number} chainId - the chain id of the custom chain
   * @returns {EthLikeCommon.default}
   */
  static getCustomChainCommon(chainId: number): EthLikeCommon.default {
    const coinName = coins.coinNameFromChainId(chainId);
    if (!coinName) {
      throw new ChainIdNotFoundError(chainId);
    }
    const coin = coins.get(coinName);
    const ethLikeCommon = getCommon(coin.network as EthLikeNetwork);
    return ethLikeCommon;
  }

  /**
   * Gets correct Eth Common object based on params from either recovery or tx building
   * @param {EIP1559} eip1559 - configs that specify whether we should construct an eip1559 tx
   * @param {ReplayProtectionOptions} replayProtectionOptions - check if chain id supports replay protection
   * @returns {EthLikeCommon.default}
   */
  private static getEthLikeCommon(
    eip1559?: EIP1559,
    replayProtectionOptions?: ReplayProtectionOptions
  ): EthLikeCommon.default {
    // if eip1559 params are specified, default to london hardfork, otherwise,
    // default to petersburg to avoid replay protection issues
    const defaultHardfork = !!eip1559 ? 'london' : optionalDeps.EthCommon.Hardfork.Petersburg;
    const ethLikeCommon = AbstractEthLikeNewCoins.getCustomChainCommon(replayProtectionOptions?.chain as number);
    ethLikeCommon.setHardfork(replayProtectionOptions?.hardfork ?? defaultHardfork);
    return ethLikeCommon;
  }

  /**
   * Method to build the tx object
   * @param {BuildTransactionParams} params - params to build transaction
   * @returns {EthLikeTxLib.FeeMarketEIP1559Transaction | EthLikeTxLib.Transaction}
   */
  static buildTransaction(
    params: BuildTransactionParams
  ): EthLikeTxLib.FeeMarketEIP1559Transaction | EthLikeTxLib.Transaction {
    // if eip1559 params are specified, default to london hardfork, otherwise,
    // default to tangerine whistle to avoid replay protection issues
    const ethLikeCommon = AbstractEthLikeNewCoins.getEthLikeCommon(params.eip1559, params.replayProtectionOptions);
    const baseParams = {
      to: params.to,
      nonce: params.nonce,
      value: params.value,
      data: params.data,
      gasLimit: new optionalDeps.ethUtil.BN(params.gasLimit),
    };

    const unsignedEthTx = !!params.eip1559
      ? optionalDeps.EthTx.FeeMarketEIP1559Transaction.fromTxData(
          {
            ...baseParams,
            maxFeePerGas: new optionalDeps.ethUtil.BN(params.eip1559.maxFeePerGas),
            maxPriorityFeePerGas: new optionalDeps.ethUtil.BN(params.eip1559.maxPriorityFeePerGas),
          },
          { common: ethLikeCommon }
        )
      : optionalDeps.EthTx.Transaction.fromTxData(
          {
            ...baseParams,
            gasPrice: new optionalDeps.ethUtil.BN(params.gasPrice),
          },
          { common: ethLikeCommon }
        );

    return unsignedEthTx;
  }

  /**
   * Query explorer for the balance of an address
   * @param {String} address - the ETHLike address
   * @param {String} apiKey - optional API key to use instead of the one from the environment
   * @returns {BigNumber} address balance
   */
  async queryAddressBalance(address: string, apiKey?: string): Promise<any> {
    const result = await this.recoveryBlockchainExplorerQuery(
      {
        chainid: this.getChainId().toString(),
        module: 'account',
        action: 'balance',
        address: address,
      },
      apiKey
    );
    // throw if the result does not exist or the result is not a valid number
    if (!result || !result.result || isNaN(result.result)) {
      throw new RecoveryProviderError(
        `Could not obtain address balance for ${address} from the explorer, got: ${result.result}`
      );
    }
    return new optionalDeps.ethUtil.BN(result.result, 10);
  }

  /**
   * @param {Recipient[]} recipients - the recipients of the transaction
   * @param {number} expireTime - the expire time of the transaction
   * @param {number} contractSequenceId - the contract sequence id of the transaction
   * @returns {string}
   */
  getOperationSha3ForExecuteAndConfirm(
    recipients: Recipient[],
    expireTime: number,
    contractSequenceId: number
  ): string {
    if (!recipients || !Array.isArray(recipients)) {
      throw new Error('expecting array of recipients');
    }

    // Right now we only support 1 recipient
    if (recipients.length !== 1) {
      throw new Error('must send to exactly 1 recipient');
    }

    if (!_.isNumber(expireTime)) {
      throw new Error('expireTime must be number of seconds since epoch');
    }

    if (!_.isNumber(contractSequenceId)) {
      throw new Error('contractSequenceId must be number');
    }

    // Check inputs
    recipients.forEach(function (recipient) {
      if (
        !_.isString(recipient.address) ||
        !optionalDeps.ethUtil.isValidAddress(optionalDeps.ethUtil.addHexPrefix(recipient.address))
      ) {
        throw new Error('Invalid address: ' + recipient.address);
      }

      let amount: BigNumber;
      try {
        amount = new BigNumber(recipient.amount);
      } catch (e) {
        throw new Error('Invalid amount for: ' + recipient.address + ' - should be numeric');
      }

      recipient.amount = amount.toFixed(0);

      if (recipient.data && !_.isString(recipient.data)) {
        throw new Error('Data for recipient ' + recipient.address + ' - should be of type hex string');
      }
    });

    const recipient = recipients[0];
    return optionalDeps.ethUtil.bufferToHex(
      optionalDeps.ethAbi.soliditySHA3(...this.getOperation(recipient, expireTime, contractSequenceId))
    );
  }

  /**
   * Get transfer operation for coin
   * @param {Recipient} recipient - recipient info
   * @param {number} expireTime - expiry time
   * @param {number} contractSequenceId - sequence id
   * @returns {Array} operation array
   */
  getOperation(recipient: Recipient, expireTime: number, contractSequenceId: number): (string | Buffer)[][] {
    const network = this.getNetwork() as EthLikeNetwork;
    return [
      ['string', 'address', 'uint', 'bytes', 'uint', 'uint'],
      [
        network.nativeCoinOperationHashPrefix,
        new optionalDeps.ethUtil.BN(optionalDeps.ethUtil.stripHexPrefix(recipient.address), 16),
        recipient.amount,
        Buffer.from(optionalDeps.ethUtil.stripHexPrefix(optionalDeps.ethUtil.padToEven(recipient.data || '')), 'hex'),
        expireTime,
        contractSequenceId,
      ],
    ];
  }

  /**
   * Queries the contract (via explorer API) for the next sequence ID
   * @param {String} address - address of the contract
   * @param {String} apiKey - optional API key to use instead of the one from the environment
   * @returns {Promise<Number>} sequence ID
   */
  async querySequenceId(address: string, apiKey?: string): Promise<number> {
    // Get sequence ID using contract call
    const sequenceIdMethodSignature = optionalDeps.ethAbi.methodID('getNextSequenceId', []);
    const sequenceIdArgs = optionalDeps.ethAbi.rawEncode([], []);
    const sequenceIdData = Buffer.concat([sequenceIdMethodSignature, sequenceIdArgs]).toString('hex');
    const result = await this.recoveryBlockchainExplorerQuery(
      {
        chainid: this.getChainId().toString(),
        module: 'proxy',
        action: 'eth_call',
        to: address,
        data: sequenceIdData,
        tag: 'latest',
      },
      apiKey
    );
    if (!result || !result.result) {
      throw new RecoveryProviderError('Could not obtain sequence ID from explorer, got: ' + result.result);
    }
    const sequenceIdHex = result.result;
    return new optionalDeps.ethUtil.BN(sequenceIdHex.slice(2), 16).toNumber();
  }

  /**
   * Queries the wallet contract (via explorer API) whether an address is a signer on it.
   * Probes the explicit `isSigner(address)` function because it exists on every deployed
   * WalletSimple generation: the newer generation declares it beside its
   * `mapping(address => bool) public signers`, while eth-multisig-v2 (ETH wallets) only
   * has `address[] public signers` whose getter takes an index. The contracts'
   * non-reverting fallback would return empty data for a missing selector, so probing a
   * generation-specific getter must never happen.
   * @param walletContractAddress - address of the wallet contract
   * @param signerAddress - address to test for membership
   * @param apiKey - optional API key to use instead of the one from the environment
   * @returns true if the address is a signer on the wallet contract
   */
  async queryIsWalletSigner(walletContractAddress: string, signerAddress: string, apiKey?: string): Promise<boolean> {
    const signerData = this.getMethodCallData('isSigner', ['address'], [signerAddress]).toString('hex');
    const result = await this.recoveryBlockchainExplorerQuery(
      {
        chainid: this.getChainId().toString(),
        module: 'proxy',
        action: 'eth_call',
        to: walletContractAddress,
        data: signerData,
        tag: 'latest',
      },
      apiKey
    );
    if (!result || !result.result || optionalDeps.ethUtil.stripHexPrefix(result.result).length === 0) {
      throw new Error(
        `Could not read the signer set of wallet contract ${walletContractAddress} from the explorer, got: ${result?.result}`
      );
    }
    return optionalDeps.ethAbi.rawDecode(['bool'], optionalDeps.ethUtil.toBuffer(result.result))[0] === true;
  }

  /**
   * Asserts the user and backup recovery keys are signers on the wallet contract.
   * Runs before any balance/fee check so wrong pairings fail closed with RecoveryKeyMismatchError.
   */
  protected async assertRecoveryKeysAreWalletSigners(
    userKey: string,
    backupKeyAddress: string,
    walletContractAddress: string,
    apiKey?: string
  ): Promise<void> {
    const userKeyAddress = `0x${optionalDeps.ethUtil
      .publicToAddress(bip32.fromBase58(userKey).publicKey, true)
      .toString('hex')}`;
    const isUserSigner = await this.queryIsWalletSigner(walletContractAddress, userKeyAddress, apiKey);
    // we need to wait between making two explorer api calls to avoid getting banned
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const isBackupSigner = await this.queryIsWalletSigner(walletContractAddress, backupKeyAddress, apiKey);
    const missingSigners = [
      ...(isUserSigner ? [] : [`user key ${userKeyAddress}`]),
      ...(isBackupSigner ? [] : [`backup key ${backupKeyAddress}`]),
    ];
    if (missingSigners.length > 0) {
      throw new RecoveryKeyMismatchError(
        `${missingSigners.join(' and ')} ${
          missingSigners.length === 1 ? 'is not a signer' : 'are not signers'
        } of wallet contract ${walletContractAddress}`
      );
    }
  }

  /**
   * Recover an unsupported token from a BitGo multisig wallet
   * This builds a half-signed transaction, for which there will be an admin route to co-sign and broadcast. Optionally
   * the user can set params.broadcast = true and the half-signed tx will be sent to BitGo for cosigning and broadcasting
   * @param {RecoverTokenOptions} params
   * @param {Wallet} params.wallet - the wallet to recover the token from
   * @param {string} params.tokenContractAddress - the contract address of the unsupported token
   * @param {string} params.recipient - the destination address recovered tokens should be sent to
   * @param {string} params.walletPassphrase - the wallet passphrase
   * @param {string} params.prv - the xprv
   * @param {boolean} params.broadcast - if true, we will automatically submit the half-signed tx to BitGo for cosigning and broadcasting
   * @returns {Promise<RecoverTokenTransaction>}
   */
  async recoverToken(params: RecoverTokenOptions): Promise<RecoverTokenTransaction> {
    const network = this.getNetwork() as EthLikeNetwork;
    if (!_.isObject(params)) {
      throw new Error(`recoverToken must be passed a params object. Got ${params} (type ${typeof params})`);
    }

    if (_.isUndefined(params.tokenContractAddress) || !_.isString(params.tokenContractAddress)) {
      throw new Error(
        `tokenContractAddress must be a string, got ${
          params.tokenContractAddress
        } (type ${typeof params.tokenContractAddress})`
      );
    }

    if (!this.isValidAddress(params.tokenContractAddress)) {
      throw new Error('tokenContractAddress not a valid address');
    }

    if (_.isUndefined(params.wallet) || !(params.wallet instanceof Wallet)) {
      throw new Error(`wallet must be a wallet instance, got ${params.wallet} (type ${typeof params.wallet})`);
    }

    if (_.isUndefined(params.recipient) || !_.isString(params.recipient)) {
      throw new Error(`recipient must be a string, got ${params.recipient} (type ${typeof params.recipient})`);
    }

    if (!this.isValidAddress(params.recipient)) {
      throw new Error('recipient not a valid address');
    }

    if (!optionalDeps.ethUtil.bufferToHex || !optionalDeps.ethAbi.soliditySHA3) {
      throw new Error('ethereum not fully supported in this environment');
    }

    // Get token balance from external API
    const coinSpecific = params.wallet.coinSpecific();
    if (!coinSpecific || !_.isString(coinSpecific.baseAddress)) {
      throw new Error('missing required coin specific property baseAddress');
    }
    const recoveryAmount = await this.queryAddressTokenBalance(params.tokenContractAddress, coinSpecific.baseAddress);

    if (params.broadcast) {
      // We're going to create a normal ETH transaction that sends an amount of 0 ETH to the
      // tokenContractAddress and encode the unsupported-token-send data in the data field
      // #tricksy
      const sendMethodArgs = [
        {
          name: '_to',
          type: 'address',
          value: params.recipient,
        },
        {
          name: '_value',
          type: 'uint256',
          value: recoveryAmount.toString(10),
        },
      ];
      const methodSignature = optionalDeps.ethAbi.methodID('transfer', _.map(sendMethodArgs, 'type'));
      const encodedArgs = optionalDeps.ethAbi.rawEncode(_.map(sendMethodArgs, 'type'), _.map(sendMethodArgs, 'value'));
      const sendData = Buffer.concat([methodSignature, encodedArgs]);

      const broadcastParams: any = {
        address: params.tokenContractAddress,
        amount: '0',
        data: sendData.toString('hex'),
      };

      if (params.walletPassphrase) {
        broadcastParams.walletPassphrase = params.walletPassphrase;
      } else if (params.prv) {
        broadcastParams.prv = params.prv;
      }

      return await params.wallet.send(broadcastParams);
    }

    const recipient = {
      address: params.recipient,
      amount: recoveryAmount.toString(10),
    };

    // This signature will be valid for one week
    const expireTime = Math.floor(new Date().getTime() / 1000) + 60 * 60 * 24 * 7;

    // Get sequence ID. We do this by building a 'fake' eth transaction, so the platform will increment and return us the new sequence id
    // This _does_ require the user to have a non-zero wallet balance
    const { nextContractSequenceId, gasPrice, gasLimit } = (await params.wallet.prebuildTransaction({
      recipients: [
        {
          address: params.recipient,
          amount: '1',
        },
      ],
    })) as any;

    // these recoveries need to be processed by support, but if the customer sends any transactions before recovery is
    // complete the sequence ID will be invalid. artificially inflate the sequence ID to allow more time for processing
    const safeSequenceId = nextContractSequenceId + 1000;

    // Build sendData for ethereum tx
    const operationTypes = ['string', 'address', 'uint', 'address', 'uint', 'uint'];
    const operationArgs = [
      // Token operation has prefix has been added here so that ether operation hashes, signatures cannot be re-used for tokenSending
      network.tokenOperationHashPrefix,
      new optionalDeps.ethUtil.BN(optionalDeps.ethUtil.stripHexPrefix(recipient.address), 16),
      recipient.amount,
      new optionalDeps.ethUtil.BN(optionalDeps.ethUtil.stripHexPrefix(params.tokenContractAddress), 16),
      expireTime,
      safeSequenceId,
    ];

    const operationHash = optionalDeps.ethUtil.bufferToHex(
      optionalDeps.ethAbi.soliditySHA3(operationTypes, operationArgs)
    );

    const userPrv = await params.wallet.getPrv({
      prv: params.prv,
      walletPassphrase: params.walletPassphrase,
    });

    const signature = Util.ethSignMsgHash(operationHash, Util.xprvToEthPrivateKey(userPrv));

    return {
      halfSigned: {
        recipient: recipient,
        expireTime: expireTime,
        contractSequenceId: safeSequenceId,
        operationHash: operationHash,
        signature: signature,
        gasLimit: gasLimit,
        gasPrice: gasPrice,
        tokenContractAddress: params.tokenContractAddress,
        walletId: params.wallet.id(),
      },
    };
  }

  /**
   * Ensure either enterprise or newFeeAddress is passed, to know whether to create new key or use enterprise key
   * @param {PrecreateBitGoOptions} params
   * @param {string} params.enterprise {String} the enterprise id to associate with this key
   * @param {string} params.newFeeAddress {Boolean} create a new fee address (enterprise not needed in this case)
   * @returns {void}
   */
  preCreateBitGo(params: PrecreateBitGoOptions): void {
    // We always need params object, since either enterprise or newFeeAddress is required
    if (!_.isObject(params)) {
      throw new Error(`preCreateBitGo must be passed a params object. Got ${params} (type ${typeof params})`);
    }

    if (_.isUndefined(params.enterprise) && _.isUndefined(params.newFeeAddress)) {
      throw new Error(
        'expecting enterprise when adding BitGo key. If you want to create a new ETH bitgo key, set the newFeeAddress parameter to true.'
      );
    }

    // Check whether key should be an enterprise key or a BitGo key for a new fee address
    if (!_.isUndefined(params.enterprise) && !_.isUndefined(params.newFeeAddress)) {
      throw new Error(`Incompatible arguments - cannot pass both enterprise and newFeeAddress parameter.`);
    }

    if (!_.isUndefined(params.enterprise) && !_.isString(params.enterprise)) {
      throw new Error(`enterprise should be a string - got ${params.enterprise} (type ${typeof params.enterprise})`);
    }

    if (!_.isUndefined(params.newFeeAddress) && !_.isBoolean(params.newFeeAddress)) {
      throw new Error(
        `newFeeAddress should be a boolean - got ${params.newFeeAddress} (type ${typeof params.newFeeAddress})`
      );
    }
  }

  /**
   * Queries public block explorer to get the next ETHLike coin's nonce that should be used for the given ETH address
   * @param {string} address
   * @param {string} apiKey - optional API key to use instead of the one from the environment
   * @returns {Promise<number>}
   */
  async getAddressNonce(address: string, apiKey?: string): Promise<number> {
    // Get nonce for backup key (should be 0)
    let nonce = 0;

    const result = await this.recoveryBlockchainExplorerQuery(
      {
        chainid: this.getChainId().toString(),
        module: 'account',
        action: 'txlist',
        address,
      },
      apiKey
    );

    if (result && typeof result?.nonce === 'number') {
      return Number(result.nonce);
    }

    if (!result || !Array.isArray(result.result)) {
      throw new RecoveryProviderError('Unable to find next nonce from Etherscan, got: ' + JSON.stringify(result));
    }
    const backupKeyTxList = result.result;
    if (backupKeyTxList.length > 0) {
      // Calculate last nonce used
      const outgoingTxs = backupKeyTxList.filter((tx) => tx.from === address);
      nonce = outgoingTxs.length;
    }
    return nonce;
  }

  /**
   * Helper function for recover()
   * This transforms the unsigned transaction information into a format the BitGo offline vault expects
   * @param {UnformattedTxInfo} txInfo - tx info
   * @param {EthLikeTxLib.Transaction | EthLikeTxLib.FeeMarketEIP1559Transaction} ethTx - the ethereumjs tx object
   * @param {string} userKey - the user's key
   * @param {string} backupKey - the backup key
   * @param {Buffer} gasPrice - gas price for the tx
   * @param {number} gasLimit - gas limit for the tx
   * @param {EIP1559} eip1559 - eip1559 params
   * @param {ReplayProtectionOptions} replayProtectionOptions - replay protection options
   * @param {apiKey} apiKey - optional apiKey to use when retrieving block chain data
   * @returns {Promise<OfflineVaultTxInfo>}
   */
  async formatForOfflineVault(
    txInfo: UnformattedTxInfo,
    ethTx: EthLikeTxLib.Transaction | EthLikeTxLib.FeeMarketEIP1559Transaction,
    userKey: string,
    backupKey: string,
    gasPrice: Buffer,
    gasLimit: number,
    eip1559?: EIP1559,
    replayProtectionOptions?: ReplayProtectionOptions,
    apiKey?: string
  ): Promise<OfflineVaultTxInfo> {
    if (!ethTx.to) {
      throw new Error('Eth tx must have a `to` address');
    }
    const backupHDNode = bip32.fromBase58(backupKey);
    const backupSigningKey = backupHDNode.publicKey;
    const response: OfflineVaultTxInfo = {
      tx: ethTx.serialize().toString('hex'),
      userKey,
      backupKey,
      coin: this.getChain(),
      gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
      gasLimit,
      recipients: [txInfo.recipient],
      walletContractAddress: ethTx.to.toString(),
      amount: txInfo.recipient.amount as string,
      backupKeyNonce: await this.getAddressNonce(
        `0x${optionalDeps.ethUtil.publicToAddress(backupSigningKey, true).toString('hex')}`,
        apiKey
      ),
      eip1559,
      replayProtectionOptions,
    };
    _.extend(response, txInfo);
    response.nextContractSequenceId = response.contractSequenceId;
    return response;
  }

  /**
   * Helper function for recover()
   * This transforms the unsigned transaction information into a format the BitGo offline vault expects
   * @param {UnformattedTxInfo} txInfo - tx info
   * @param {EthLikeTxLib.Transaction | EthLikeTxLib.FeeMarketEIP1559Transaction} ethTx - the ethereumjs tx object
   * @param {string} userKey - the user's key
   * @param {string} backupKey - the backup key
   * @param {Buffer} gasPrice - gas price for the tx
   * @param {number} gasLimit - gas limit for the tx
   * @param {number} backupKeyNonce - the nonce of the backup key address
   * @param {EIP1559} eip1559 - eip1559 params
   * @param {ReplayProtectionOptions} replayProtectionOptions - replay protection options
   * @returns {Promise<OfflineVaultTxInfo>}
   */
  formatForOfflineVaultTSS(
    txInfo: UnformattedTxInfo,
    ethTx: EthLikeTxLib.Transaction | EthLikeTxLib.FeeMarketEIP1559Transaction,
    userKey: string,
    backupKey: string,
    gasPrice: Buffer,
    gasLimit: number,
    backupKeyNonce: number,
    eip1559?: EIP1559,
    replayProtectionOptions?: ReplayProtectionOptions
  ): OfflineVaultTxInfo {
    if (!ethTx.to) {
      throw new Error('Eth tx must have a `to` address');
    }
    const response: OfflineVaultTxInfo = {
      tx: ethTx.serialize().toString('hex'),
      txHex: ethTx.getMessageToSign(false).toString(),
      userKey,
      backupKey,
      coin: this.getChain(),
      gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
      gasLimit,
      recipients: [txInfo.recipient],
      walletContractAddress: ethTx.to.toString(),
      amount: txInfo.recipient.amount as string,
      backupKeyNonce: backupKeyNonce,
      eip1559,
      replayProtectionOptions,
    };
    _.extend(response, txInfo);
    return response;
  }

  /**
   * Check whether the gas price passed in by user are within our max and min bounds
   * If they are not set, set them to the defaults
   * @param {number} userGasPrice - user defined gas price
   * @returns {number} the gas price to use for this transaction
   */
  setGasPrice(userGasPrice?: number): number {
    if (!userGasPrice) {
      return ethGasConfigs.defaultGasPrice;
    }

    const gasPriceMax = ethGasConfigs.maximumGasPrice;
    const gasPriceMin = ethGasConfigs.minimumGasPrice;
    if (userGasPrice < gasPriceMin || userGasPrice > gasPriceMax) {
      throw new Error(`Gas price must be between ${gasPriceMin} and ${gasPriceMax}`);
    }
    return userGasPrice;
  }
  /**
   * Check whether gas limit passed in by user are within our max and min bounds
   * If they are not set, set them to the defaults
   * @param {number} userGasLimit user defined gas limit
   * @returns {number} the gas limit to use for this transaction
   */
  setGasLimit(userGasLimit?: number): number {
    if (!userGasLimit) {
      return ethGasConfigs.defaultGasLimit;
    }
    const gasLimitMax = ethGasConfigs.maximumGasLimit;
    const gasLimitMin = ethGasConfigs.minimumGasLimit;
    if (userGasLimit < gasLimitMin || userGasLimit > gasLimitMax) {
      throw new Error(`Gas limit must be between ${gasLimitMin} and ${gasLimitMax}`);
    }
    return userGasLimit;
  }

  /**
   * Helper function for signTransaction for the rare case that SDK is doing the second signature
   * Note: we are expecting this to be called from the offline vault
   * @param {SignFinalOptions.txPrebuild} params.txPrebuild
   * @param {string} params.prv
   * @returns {{txHex: string}}
   */
  async signFinalEthLike(params: SignFinalOptions): Promise<FullySignedTransaction> {
    const signingKey = new KeyPairLib({ prv: params.prv }).getKeys().prv;
    if (_.isUndefined(signingKey)) {
      throw new Error('missing private key');
    }
    const txBuilder = this.getTransactionBuilder(params.common);
    try {
      txBuilder.from(params.txPrebuild.halfSigned?.txHex);
    } catch (e) {
      throw new Error('invalid half-signed transaction');
    }
    txBuilder.sign({ key: signingKey });
    const tx = await txBuilder.build();
    return {
      txHex: tx.toBroadcastFormat(),
    };
  }

  /**
   * Assemble half-sign prebuilt transaction
   * @param {SignTransactionOptions} params
   */
  async signTransaction(params: SignTransactionOptions): Promise<SignedTransaction> {
    // Normally the SDK provides the first signature for an EthLike tx, but occasionally it provides the second and final one.
    if (params.isLastSignature) {
      // In this case when we're doing the second (final) signature, the logic is different.
      return await this.signFinalEthLike(params);
    }
    const txBuilder = this.getTransactionBuilder(params.common);
    txBuilder.from(params.txPrebuild.txHex);
    txBuilder
      .transfer()
      .coin(this.staticsCoin?.name as string)
      .key(new KeyPairLib({ prv: params.prv }).getKeys().prv!);
    if (params.walletVersion) {
      txBuilder.walletVersion(params.walletVersion);
    }
    const transaction = await txBuilder.build();

    // In case of tx with contract data from a custodial wallet, we are running into an issue
    // as halfSigned is not having the data field. So, we are adding the data field to the halfSigned tx
    let recipients = params.txPrebuild.recipients || params.recipients;
    if (recipients === undefined) {
      recipients = transaction.outputs.map((output) => ({ address: output.address, amount: output.value }));
    }

    const txParams = {
      eip1559: params.txPrebuild.eip1559,
      txHex: transaction.toBroadcastFormat(),
      recipients: recipients,
      expiration: params.txPrebuild.expireTime,
      hopTransaction: params.txPrebuild.hopTransaction,
      custodianTransactionId: params.custodianTransactionId,
      expireTime: params.expireTime,
      contractSequenceId: params.txPrebuild.nextContractSequenceId as number,
      sequenceId: params.sequenceId,
      ...(params.txPrebuild.isBatch ? { isBatch: params.txPrebuild.isBatch } : {}),
    };

    return { halfSigned: txParams };
  }

  /**
   * Method to validate recovery params
   * @param {RecoverOptions} params
   * @returns {void}
   */
  validateRecoveryParams(params: RecoverOptions): void {
    // Unsigned TSS sweeps (Safe recovery) supply the common keychain as `bitgoKey` alone
    const isBitgoKeyOnlyTss = params.isTss === true && !params.userKey && !params.backupKey && !!params.bitgoKey;

    if (!isBitgoKeyOnlyTss) {
      if (params.userKey === undefined) {
        throw new Error('missing userKey');
      }

      if (params.backupKey === undefined) {
        throw new Error('missing backupKey');
      }

      if (
        !params.isUnsignedSweep &&
        params.walletPassphrase === undefined &&
        !params.userKey.startsWith('xpub') &&
        !params.isTss
      ) {
        throw new Error('missing wallet passphrase');
      }
    }

    if (params.walletContractAddress === undefined || !this.isValidAddress(params.walletContractAddress)) {
      throw new Error('invalid walletContractAddress');
    }

    if (params.recoveryDestination === undefined || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }

    if (!this.staticsCoin?.features.includes(CoinFeature.EIP1559)) {
      if (params.eip1559) {
        throw new Error('Invalid fee params. EIP1559 not supported');
      }
      if (params.replayProtectionOptions?.hardfork === 'london') {
        throw new Error('Invalid replayProtection options. Cannot use the hardfork "london" for this chain');
      }
    }
  }

  /**
   * Helper which Adds signatures to tx object and re-serializes tx
   * @param {EthLikeCommon.default} ethCommon
   * @param {EthLikeTxLib.FeeMarketEIP1559Transaction | EthLikeTxLib.Transaction} tx
   * @param {ECDSAMethodTypes.Signature} signature
   * @returns {EthLikeTxLib.FeeMarketEIP1559Transaction | EthLikeTxLib.Transaction}
   */
  private getSignedTxFromSignature(
    ethCommon: EthLikeCommon.default,
    tx: EthLikeTxLib.FeeMarketEIP1559Transaction | EthLikeTxLib.Transaction,
    signature: Pick<ECDSAMethodTypes.Signature, 'r' | 's' | 'recid'>
  ) {
    // get signed Tx from signature
    const txData = tx.toJSON();
    const yParity = signature.recid;
    const baseParams = {
      to: txData.to,
      nonce: new BN(stripHexPrefix(txData.nonce!), 'hex'),
      value: new BN(stripHexPrefix(txData.value!), 'hex'),
      gasLimit: new BN(stripHexPrefix(txData.gasLimit!), 'hex'),
      data: txData.data,
      r: addHexPrefix(signature.r),
      s: addHexPrefix(signature.s),
    };

    let finalTx;
    if (txData.maxFeePerGas && txData.maxPriorityFeePerGas) {
      finalTx = FeeMarketEIP1559Transaction.fromTxData(
        {
          ...baseParams,
          maxPriorityFeePerGas: new BN(stripHexPrefix(txData.maxPriorityFeePerGas!), 'hex'),
          maxFeePerGas: new BN(stripHexPrefix(txData.maxFeePerGas!), 'hex'),
          v: new BN(yParity.toString()),
        },
        { common: ethCommon }
      );
    } else if (txData.gasPrice) {
      const v = BigInt(35) + BigInt(yParity) + BigInt(ethCommon.chainIdBN().toNumber()) * BigInt(2);
      finalTx = LegacyTransaction.fromTxData(
        {
          ...baseParams,
          v: new BN(v.toString()),
          gasPrice: new BN(stripHexPrefix(txData.gasPrice!.toString()), 'hex'),
        },
        { common: ethCommon }
      );
    }

    return finalTx;
  }

  private getRecoveryReplayProtectionOptions(): ReplayProtectionOptions {
    return { chain: this.getChainId(), hardfork: 'london' };
  }

  private parseRecoverySignature(signature: string): ECDSASignature {
    const prefixedSignature = addHexPrefix(signature);
    if (!/^0x[0-9a-f]{130}$/i.test(prefixedSignature)) {
      throw new Error('Invalid recovery signature: expected 65 bytes of hex (r, s, v)');
    }
    const { r, s, v } = fromRpcSig(prefixedSignature);
    // external signers can return a high s value, which wallet contracts and the network reject
    const compact = Buffer.concat([r, s]);
    const normalized = Buffer.from(secp256k1.signatureNormalize(Uint8Array.from(compact)));
    return { r, s: normalized.subarray(32), v: normalized.equals(compact) ? v : v === 27 ? 28 : 27 };
  }

  private buildRecoveryTransfer(unsignedSweep: RecoverySweepTxInfo, signature = '0x') {
    const { recipients, expireTime, contractSequenceId, tokenContractAddress } = unsignedSweep;
    if (recipients.length !== 1 || expireTime === undefined || contractSequenceId === undefined) {
      throw new Error('Unsigned sweep must include exactly 1 recipient, expireTime and contractSequenceId');
    }
    const [{ address, amount, data = '0x' }] = recipients;

    const common = AbstractEthLikeNewCoins.getEthLikeCommon(undefined, this.getRecoveryReplayProtectionOptions());
    const txBuilder = this.getTransactionBuilder(common);
    const transfer = txBuilder.transfer() as TransferBuilder;
    transfer
      .coin(this.getChain())
      .to(address)
      .amount(new BigNumber(amount).toFixed(0))
      .data(data)
      .expirationTime(expireTime)
      .contractSequenceId(Number(contractSequenceId))
      .setSignature(signature);
    if (tokenContractAddress) {
      transfer.tokenContractAddress(tokenContractAddress);
    }
    // signAndBuild sets the encoding that getOperationHash uses, so it must run first
    const sendData = transfer.signAndBuild(
      this.getChainId().toString(),
      txBuilder.coinUsesNonPackedEncodingForTxData()
    );
    return { sendData, operationHash: transfer.getOperationHash() };
  }

  /**
   * Gets the hash the user key signs for an unsigned recovery sweep.
   * Use this instead of getOperationSha3ForExecuteAndConfirm(), which doesn't match every coin's wallet contract.
   * @param {RecoverySweepTxInfo} unsignedSweep - unsigned sweep returned by recover()
   * @returns {string} the operation hash
   */
  getRecoveryOperationHash(unsignedSweep: RecoverySweepTxInfo): string {
    return this.buildRecoveryTransfer(unsignedSweep).operationHash;
  }

  /**
   * Embeds the user key's signature in an unsigned recovery sweep and builds the transaction the backup key signs
   * @param {RecoverySweepTxInfo} unsignedSweep - unsigned sweep returned by recover()
   * @param {string} userSignature - 65 byte hex signature (r, s, v) of getRecoveryOperationHash()
   * @returns {Promise<RecoveryTxForBackupSigning>} the unsigned transaction, and its hash for the backup key to sign
   */
  async buildRecoveryTxForBackupSigning(
    unsignedSweep: RecoverySweepTxInfo,
    userSignature: string
  ): Promise<RecoveryTxForBackupSigning> {
    const { userKey, walletContractAddress, backupKeyNonce, gasPrice, gasLimit, eip1559 } = unsignedSweep;
    if (!userKey) {
      throw new Error('Unsigned sweep must include userKey');
    }

    const { r, s, v } = this.parseRecoverySignature(userSignature);
    const signature = toRpcSig(v, r, s);
    const { sendData, operationHash } = this.buildRecoveryTransfer(unsignedSweep, signature);
    // a wrong user signature reverts on chain, after the backup key has already paid for gas
    if (Util.ecRecoverEthAddress(operationHash, signature) !== Util.xpubToEthAddress(userKey)) {
      throw new Error('User signature does not match the user key of the unsigned sweep');
    }

    const tx = AbstractEthLikeNewCoins.buildTransaction({
      to: walletContractAddress,
      nonce: backupKeyNonce,
      value: 0,
      data: toBuffer(sendData),
      gasPrice,
      gasLimit,
      eip1559,
      replayProtectionOptions: this.getRecoveryReplayProtectionOptions(),
    });

    return { txHash: bufferToHex(tx.getMessageToSign(true)), txHex: bufferToHex(tx.serialize()) };
  }

  /**
   * Adds the backup key's signature to a recovery transaction
   * @param {string} txHex - unsigned transaction from buildRecoveryTxForBackupSigning()
   * @param {string} backupSignature - 65 byte hex signature (r, s, v) of the transaction hash
   * @returns {Promise<string>} the signed transaction, ready to broadcast
   */
  async finalizeRecoveryTx(txHex: string, backupSignature: string): Promise<string> {
    const common = AbstractEthLikeNewCoins.getEthLikeCommon(undefined, this.getRecoveryReplayProtectionOptions());
    const unsignedTx = TransactionFactory.fromSerializedData(toBuffer(addHexPrefix(txHex)), { common });
    if (!(unsignedTx instanceof FeeMarketEIP1559Transaction || unsignedTx instanceof LegacyTransaction)) {
      throw new Error('Unsupported recovery transaction type');
    }
    const { r, s, v } = this.parseRecoverySignature(backupSignature);
    const signedTx = this.getSignedTxFromSignature(common, unsignedTx, {
      r: r.toString('hex'),
      s: s.toString('hex'),
      recid: v - 27,
    });
    if (!signedTx?.verifySignature()) {
      throw new Error('Invalid backup signature');
    }
    return bufferToHex(signedTx.serialize());
  }

  /**
   * Builds a funds recovery transaction without BitGo
   * @param params
   * @param {string} params.userKey - [encrypted] xprv
   * @param {string} params.backupKey - [encrypted] xprv or xpub if the xprv is held by a KRS provider
   * @param {string} params.walletPassphrase - used to decrypt userKey and backupKey
   * @param {string} params.walletContractAddress - the ETH address of the wallet contract
   * @param {string} params.krsProvider - necessary if backup key is held by KRS
   * @param {string} params.recoveryDestination - target address to send recovered funds to
   * @param {string} params.bitgoFeeAddress - wrong chain wallet fee address for evm based cross chain recovery txn
   * @param {string} params.bitgoDestinationAddress - target bitgo address where fee will be sent for evm based cross chain recovery txn
   */
  async recover(params: RecoverOptions): Promise<RecoveryInfo | OfflineVaultTxInfo | UnsignedSweepTxMPCv2> {
    if (params.isTss === true) {
      return this.recoverTSS(params);
    }
    return this.recoverEthLike(params);
  }

  generateForwarderAddress(
    baseAddress: string,
    feeAddress: string,
    forwarderFactoryAddress: string,
    forwarderImplementationAddress: string,
    index: number
  ): string {
    const salt = addHexPrefix(index.toString(16));
    const saltBuffer = setLengthLeft(toBuffer(salt), 32);

    const { createForwarderParams, createForwarderTypes } = getCreateForwarderParamsAndTypes(
      baseAddress,
      saltBuffer,
      feeAddress
    );

    const calculationSalt = bufferToHex(optionalDeps.ethAbi.soliditySHA3(createForwarderTypes, createForwarderParams));

    const initCode = getProxyInitcode(forwarderImplementationAddress);
    return calculateForwarderV1Address(forwarderFactoryAddress, calculationSalt, initCode);
  }

  deriveAddressFromPublicKey(commonKeychain: string, index: number): string {
    const derivationPath = `m/${index}`;
    const pubkeySize = 33;

    const ecdsaMpc = new Ecdsa();
    const derivedPublicKey = Buffer.from(ecdsaMpc.deriveUnhardened(commonKeychain, derivationPath), 'hex')
      .subarray(0, pubkeySize)
      .toString('hex');

    const publicKey = Buffer.from(derivedPublicKey, 'hex').slice(0, 66).toString('hex');

    const keyPair = new KeyPairLib({ pub: publicKey });
    const address = keyPair.getAddress();
    return address;
  }

  getConsolidationAddress(params: EthConsolidationRecoveryOptions, index: number): string[] {
    const possibleConsolidationAddresses: string[] = [];
    if (params.walletContractAddress && params.bitgoFeeAddress) {
      const ethNetwork = this.getNetwork();
      const forwarderFactoryAddress = ethNetwork?.walletV4ForwarderFactoryAddress as string;
      const forwarderImplementationAddress = ethNetwork?.walletV4ForwarderImplementationAddress as string;
      try {
        const forwarderAddress = this.generateForwarderAddress(
          params.walletContractAddress,
          params.bitgoFeeAddress,
          forwarderFactoryAddress,
          forwarderImplementationAddress,
          index
        );
        possibleConsolidationAddresses.push(forwarderAddress);
      } catch (e) {
        console.log(`Failed to generate forwarder address: ${e.message}`);
      }
    }

    // NOTE: deliberately keyed on params.userKey only, not getTssCommonKeychain. Resolving the
    // TSS fallback chain here would scan an extra derived address whenever a caller supplies
    // backupKey without userKey, changing which addresses a consolidation sweeps.
    if (params.userKey) {
      try {
        const derivedAddress = this.deriveAddressFromPublicKey(params.userKey, index);
        possibleConsolidationAddresses.push(derivedAddress);
      } catch (e) {
        console.log(`Failed to generate derived address: ${e}`);
      }
    }

    if (possibleConsolidationAddresses.length === 0) {
      throw new Error(
        'Unable to generate consolidation address. Check that wallet contract address, fee address, or user key is valid.'
      );
    }
    return possibleConsolidationAddresses;
  }

  async recoverConsolidations(params: EthConsolidationRecoveryOptions): Promise<UnsignedBuilConsolidation> {
    const isUnsignedSweep = !params.userKey && !params.backupKey && !params.walletPassphrase;
    const startIdx = params.startingScanIndex || 1;
    const endIdx = params.endingScanIndex || startIdx + DEFAULT_SCAN_FACTOR;

    if (!params.walletContractAddress || params.walletContractAddress === '') {
      throw new Error(`Invalid wallet contract address ${params.walletContractAddress}`);
    }

    if (!params.bitgoFeeAddress || params.bitgoFeeAddress === '') {
      throw new Error(`Invalid fee address ${params.bitgoFeeAddress}`);
    }

    if (startIdx < 1 || endIdx <= startIdx || endIdx - startIdx > 10 * DEFAULT_SCAN_FACTOR) {
      throw new Error(
        `Invalid starting or ending index to scan for addresses. startingScanIndex: ${startIdx}, endingScanIndex: ${endIdx}.`
      );
    }

    const consolidatedTransactions: any[] = [];
    let lastScanIndex = startIdx;

    // An unsigned TSS sweep builds from the m/0 address derived from the common keychain and
    // never reads walletContractAddress, so the forwarder address was never the address being
    // swept here. Pass the address actually swept, which is what the key mismatch check compares.
    // Loop-invariant, and only for the unsigned shape: in the signed shape userKey/backupKey hold
    // encrypted key shares, and deriving from that ciphertext would throw before the loop starts.
    const isTssUnsignedSweep = params.isTss === true && classifyRecoveryKeys(params).isUnsignedSweep;
    const tssCommonKeychain = isTssUnsignedSweep ? this.getTssCommonKeychain(params) : '';
    const tssBaseAddress = tssCommonKeychain ? this.deriveAddressFromPublicKey(tssCommonKeychain, 0) : undefined;

    for (let i = startIdx; i < endIdx; i++) {
      const consolidationAddress = this.getConsolidationAddress(params, i);
      for (const address of consolidationAddress) {
        const recoverParams = {
          apiKey: params.apiKey,
          backupKey: params.backupKey || '',
          gasLimit: params.gasLimit,
          recoveryDestination: params.recoveryDestination || '',
          userKey: params.userKey || '',
          walletContractAddress: tssBaseAddress ?? address,
          derivationSeed: '',
          isTss: params.isTss,
          eip1559: {
            maxFeePerGas: params.eip1559?.maxFeePerGas || 20,
            maxPriorityFeePerGas: params.eip1559?.maxPriorityFeePerGas || 200000,
          },
          replayProtectionOptions: {
            chain: params.replayProtectionOptions?.chain || 0,
            hardfork: params.replayProtectionOptions?.hardfork || 'london',
          },
          bitgoKey: params.bitgoKey || '',
          ignoreAddressTypes: [],
        };
        let recoveryTransaction;
        try {
          recoveryTransaction = await this.recover(recoverParams);
        } catch (e) {
          if (e instanceof ErrorNoInputToRecover) {
            lastScanIndex = i;
            continue;
          }
          throw e;
        }
        if (isUnsignedSweep) {
          consolidatedTransactions.push((recoveryTransaction as MPCSweepTxs).txRequests[0]);
        } else {
          consolidatedTransactions.push(recoveryTransaction);
        }
      }
      // To avoid rate limit for etherscan
      await new Promise((resolve) => setTimeout(resolve, 1000));
      // lastScanIndex = i;
    }

    if (consolidatedTransactions.length === 0) {
      throw new Error(
        `Did not find an address with sufficient funds to recover. Please start the next scan at address index ${
          lastScanIndex + 1
        }.`
      );
    }
    return { transactions: consolidatedTransactions, lastScanIndex };
  }

  /**
   * Builds a funds recovery transaction without BitGo for non-TSS transaction
   * @param params
   * @param {string} params.userKey [encrypted] xprv or xpub
   * @param {string} params.backupKey [encrypted] xprv or xpub if the xprv is held by a KRS provider
   * @param {string} params.walletPassphrase used to decrypt userKey and backupKey
   * @param {string} params.walletContractAddress the EthLike address of the wallet contract
   * @param {string} params.krsProvider necessary if backup key is held by KRS
   * @param {string} params.recoveryDestination target address to send recovered funds to
   * @param {string} params.bitgoFeeAddress wrong chain wallet fee address for evm based cross chain recovery txn
   * @param {string} params.bitgoDestinationAddress target bitgo address where fee will be sent for evm based cross chain recovery txn
   * @returns {Promise<RecoveryInfo | OfflineVaultTxInfo>}
   */
  protected async recoverEthLike(params: RecoverOptions): Promise<RecoveryInfo | OfflineVaultTxInfo> {
    // bitgoFeeAddress is only defined when it is a evm cross chain recovery
    // as we use fee from this wrong chain address for the recovery txn on the correct chain.
    if (params.bitgoFeeAddress) {
      return this.recoverEthLikeforEvmBasedRecovery(params);
    }

    this.validateRecoveryParams(params);
    const recoveryKeys = classifyRecoveryKeys(params);
    const { backupKey, isUnsignedSweep } = recoveryKeys;
    let userKey = recoveryKeys.userKey;
    const gasLimit = new optionalDeps.ethUtil.BN(this.setGasLimit(params.gasLimit));
    const gasPrice = params.eip1559
      ? new optionalDeps.ethUtil.BN(params.eip1559.maxFeePerGas)
      : new optionalDeps.ethUtil.BN(this.setGasPrice(params.gasPrice));

    if (!userKey.startsWith('xpub') && !userKey.startsWith('xprv')) {
      try {
        userKey = await this.bitgo.decrypt({
          input: userKey,
          password: params.walletPassphrase,
        });
      } catch (e) {
        throw new Error(`Error decrypting user keychain: ${e.message}`);
      }
    }
    let backupKeyAddress;
    let backupSigningKey;
    if (isUnsignedSweep) {
      const backupHDNode = bip32.fromBase58(backupKey);
      backupSigningKey = backupHDNode.publicKey;
      backupKeyAddress = `0x${optionalDeps.ethUtil.publicToAddress(backupSigningKey, true).toString('hex')}`;
    } else {
      // Decrypt backup private key and get address
      let backupPrv;

      try {
        backupPrv = await this.bitgo.decrypt({
          input: backupKey,
          password: params.walletPassphrase,
        });
      } catch (e) {
        throw new Error(`Error decrypting backup keychain: ${e.message}`);
      }

      const keyPair = new KeyPairLib({ prv: backupPrv });
      backupSigningKey = keyPair.getKeys().prv;
      if (!backupSigningKey) {
        throw new Error('no private key');
      }
      backupKeyAddress = keyPair.getAddress();
    }

    await this.assertRecoveryKeysAreWalletSigners(
      userKey,
      backupKeyAddress,
      params.walletContractAddress,
      params.apiKey
    );

    const backupKeyNonce = await this.getAddressNonce(backupKeyAddress, params.apiKey);
    // get balance of backupKey to ensure funds are available to pay fees
    const backupKeyBalance = await this.queryAddressBalance(backupKeyAddress, params.apiKey);
    let totalGasNeeded = gasPrice.mul(gasLimit);

    // On L2 chains with L1 data fees, add buffer for L1 fees
    if (this.staticsCoin?.family !== undefined && coinFamiliesWithL1Fees.includes(this.staticsCoin.family)) {
      totalGasNeeded = totalGasNeeded.add(new optionalDeps.ethUtil.BN(ethGasConfigs.l1GasFeeBuffer));
    }

    const weiToGwei = 10 ** 9;
    if (backupKeyBalance.lt(totalGasNeeded)) {
      throw new Error(
        `Backup key address ${backupKeyAddress} has balance ${(backupKeyBalance / weiToGwei).toString()} Gwei.` +
          `This address must have a balance of at least ${(totalGasNeeded / weiToGwei).toString()}` +
          ` Gwei to perform recoveries. Try sending some funds to this address then retry.`
      );
    }

    // get balance of wallet
    const txAmount = await this.queryAddressBalance(params.walletContractAddress, params.apiKey);
    if (new BigNumber(txAmount).isLessThanOrEqualTo(0)) {
      throw new ErrorNoInputToRecover('Wallet does not have enough funds to recover');
    }

    // build recipients object
    const recipients = [
      {
        address: params.recoveryDestination,
        amount: txAmount.toString(10),
      },
    ];

    // Get sequence ID using contract call
    // we need to wait between making two explorer api calls to avoid getting banned
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const sequenceId = await this.querySequenceId(params.walletContractAddress, params.apiKey);

    let operationHash, signature;
    // Get operation hash and sign it
    if (!isUnsignedSweep) {
      operationHash = this.getOperationSha3ForExecuteAndConfirm(recipients, this.getDefaultExpireTime(), sequenceId);
      signature = Util.ethSignMsgHash(operationHash, Util.xprvToEthPrivateKey(userKey));

      try {
        Util.ecRecoverEthAddress(operationHash, signature);
      } catch (e) {
        throw new Error('Invalid signature');
      }
    }

    const txInfo = {
      recipient: recipients[0],
      expireTime: this.getDefaultExpireTime(),
      contractSequenceId: sequenceId,
      operationHash: operationHash,
      signature: signature,
      gasLimit: gasLimit.toString(10),
    };

    const txBuilder = this.getTransactionBuilder(params.common) as TransactionBuilder;
    txBuilder.counter(backupKeyNonce);
    txBuilder.contract(params.walletContractAddress);
    let txFee;
    if (params.eip1559) {
      txFee = {
        eip1559: {
          maxPriorityFeePerGas: params.eip1559.maxPriorityFeePerGas,
          maxFeePerGas: params.eip1559.maxFeePerGas,
        },
      };
    } else {
      txFee = { fee: gasPrice.toString() };
    }
    txBuilder.fee({
      ...txFee,
      gasLimit: gasLimit.toString(),
    });
    const transferBuilder = txBuilder.transfer() as TransferBuilder;
    transferBuilder
      .coin(this.staticsCoin?.name as string)
      .amount(recipients[0].amount)
      .contractSequenceId(sequenceId)
      .expirationTime(this.getDefaultExpireTime())
      .to(params.recoveryDestination);

    const tx = await txBuilder.build();
    if (isUnsignedSweep) {
      const response: OfflineVaultTxInfo = {
        txHex: tx.toBroadcastFormat(),
        userKey,
        backupKey,
        coin: this.getChain(),
        gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
        gasLimit,
        recipients: [txInfo.recipient],
        walletContractAddress: tx.toJson().to,
        amount: txInfo.recipient.amount,
        backupKeyNonce,
        eip1559: params.eip1559,
      };
      _.extend(response, txInfo);
      response.nextContractSequenceId = response.contractSequenceId;
      return response;
    }

    txBuilder
      .transfer()
      .coin(this.staticsCoin?.name as string)
      .key(new KeyPairLib({ prv: userKey }).getKeys().prv as string);
    txBuilder.sign({ key: backupSigningKey });

    const signedTx = await txBuilder.build();

    return {
      id: signedTx.toJson().id,
      tx: signedTx.toBroadcastFormat(),
    };
  }

  /**
   * Extract recipients from transaction hex
   * @param txHex - The transaction hex string
   * @returns Array of recipients with address and amount
   */
  private async extractRecipientsFromTxHex(txHex: string): Promise<Array<{ address: string; amount: string }>> {
    const txBuffer = optionalDeps.ethUtil.toBuffer(txHex);
    const decodedTx = optionalDeps.EthTx.TransactionFactory.fromSerializedData(txBuffer);
    const recipients: Array<{ address: string; amount: string }> = [];

    if (decodedTx.data && decodedTx.data.length > 0) {
      const dataHex = optionalDeps.ethUtil.bufferToHex(decodedTx.data);
      const transferData = decodeTransferData(dataHex);
      if (transferData.to) {
        recipients.push({
          address: transferData.to,
          amount: transferData.amount,
        });
      }
    }

    return recipients;
  }

  async sendCrossChainRecoveryTransaction(
    params: SendCrossChainRecoveryOptions
  ): Promise<{ coin: string; txHex?: string; txid: string }> {
    const buildResponse = await this.buildCrossChainRecoveryTransaction(params.recoveryId);
    if (params.walletType === 'cold') {
      return buildResponse;
    }
    if (!params.encryptedPrv) {
      throw new Error('missing encryptedPrv');
    }

    let userKeyPrv;
    try {
      userKeyPrv = await this.bitgo.decrypt({
        input: params.encryptedPrv,
        password: params.walletPassphrase,
      });
    } catch (e) {
      throw new Error(`Error decrypting user keychain: ${e.message}`);
    }
    const keyPair = new KeyPairLib({ prv: userKeyPrv });
    const userSigningKey = keyPair.getKeys().prv;
    if (!userSigningKey) {
      throw new Error('no private key');
    }

    const txBuilder = this.getTransactionBuilder(params.common) as TransactionBuilder;
    const txHex = buildResponse.txHex;
    txBuilder.from(txHex);
    if (buildResponse.walletVersion) {
      // If walletVersion is provided, set it in the txBuilder
      txBuilder.walletVersion(buildResponse.walletVersion);
    }
    txBuilder
      .transfer()
      .coin(this.staticsCoin?.name as string)
      .key(userSigningKey);
    const tx = await txBuilder.build();
    const res = await this.bitgo
      .post(this.bitgo.microservicesUrl(`/api/recovery/v1/crosschain/${params.recoveryId}/sign`))
      .send({ txHex: tx.toBroadcastFormat() });
    return {
      coin: this.staticsCoin?.name as string,
      txid: res.body.txid,
    };
  }

  async buildCrossChainRecoveryTransaction(recoveryId: string): Promise<{
    coin: string;
    txHex: string;
    txid: string;
    walletVersion?: number;
    recipients: Array<{ address: string; amount: string }>;
  }> {
    const res = await this.bitgo.get(this.bitgo.microservicesUrl(`/api/recovery/v1/crosschain/${recoveryId}/buildtx`));
    // Extract recipients from the transaction hex
    const recipients = await this.extractRecipientsFromTxHex(res.body.txHex);
    return {
      coin: res.body.coin,
      txHex: res.body.txHex,
      txid: res.body.txid,
      walletVersion: res.body.walletVersion,
      recipients,
    };
  }

  /**
   * Builds a unsigned (for cold, custody wallet) or
   * half-signed (for hot wallet) evm cross chain recovery transaction with
   * same expected arguments as recover method.
   * This helps recover funds from evm based wrong chain.
   * @param {RecoverOptions} params
   * @returns {Promise<RecoveryInfo | OfflineVaultTxInfo>}
   */
  protected async recoverEthLikeforEvmBasedRecovery(
    params: RecoverOptions
  ): Promise<RecoveryInfo | OfflineVaultTxInfo> {
    this.validateEvmBasedRecoveryParams(params);

    // Clean up whitespace from entered values
    const userKey = (params.userKey ?? '').replace(/\s/g, '');
    const bitgoFeeAddress = params.bitgoFeeAddress?.replace(/\s/g, '').toLowerCase() as string;
    const bitgoDestinationAddress = params.bitgoDestinationAddress?.replace(/\s/g, '').toLowerCase() as string;
    const recoveryDestination = params.recoveryDestination?.replace(/\s/g, '').toLowerCase() as string;
    const walletContractAddress = params.walletContractAddress?.replace(/\s/g, '').toLowerCase() as string;
    const tokenContractAddress = params.tokenContractAddress?.replace(/\s/g, '').toLowerCase() as string;

    let userSigningKey;
    let userKeyPrv;
    if (params.walletPassphrase) {
      if (!userKey.startsWith('xpub') && !userKey.startsWith('xprv')) {
        try {
          userKeyPrv = await this.bitgo.decrypt({
            input: userKey,
            password: params.walletPassphrase,
          });
        } catch (e) {
          throw new Error(`Error decrypting user keychain: ${e.message}`);
        }
      }

      const keyPair = new KeyPairLib({ prv: userKeyPrv });
      userSigningKey = keyPair.getKeys().prv;
      if (!userSigningKey) {
        throw new Error('no private key');
      }
    }

    // Use default gasLimit for cold and custody wallets
    let gasLimit =
      params.gasLimit || userKey.startsWith('xpub') || !userKey
        ? new optionalDeps.ethUtil.BN(this.setGasLimit(params.gasLimit))
        : new optionalDeps.ethUtil.BN(0);

    const gasPrice = params.eip1559
      ? new optionalDeps.ethUtil.BN(params.eip1559.maxFeePerGas)
      : params.gasPrice
      ? new optionalDeps.ethUtil.BN(this.setGasPrice(params.gasPrice))
      : await this.getGasPriceFromExternalAPI(this.staticsCoin?.name as string, params.apiKey);

    const bitgoFeeAddressNonce = await this.getAddressNonce(bitgoFeeAddress, params.apiKey);

    if (tokenContractAddress) {
      return this.recoverEthLikeTokenforEvmBasedRecovery(
        params,
        bitgoFeeAddressNonce,
        gasLimit,
        gasPrice,
        userKey,
        userSigningKey,
        params.apiKey
      );
    }

    // get balance of wallet
    const txAmount = await this.queryAddressBalance(walletContractAddress, params.apiKey);

    const bitgoFeePercentage = 0; // TODO: BG-71912 can change the fee% here.
    const bitgoFeeAmount = txAmount * (bitgoFeePercentage / 100);

    // build recipients object
    const recipients: Recipient[] = [
      {
        address: recoveryDestination,
        amount: new BigNumber(txAmount).minus(bitgoFeeAmount).toFixed(),
      },
    ];

    if (bitgoFeePercentage > 0) {
      if (_.isUndefined(bitgoDestinationAddress) || !this.isValidAddress(bitgoDestinationAddress)) {
        throw new Error('invalid bitgoDestinationAddress');
      }

      recipients.push({
        address: bitgoDestinationAddress,
        amount: bitgoFeeAmount.toString(10),
      });
    }

    // calculate batch data
    const BATCH_METHOD_NAME = 'batch';
    const BATCH_METHOD_TYPES = ['address[]', 'uint256[]'];
    const batchExecutionInfo = this.getBatchExecutionInfo(recipients);
    const batchData = optionalDeps.ethUtil.addHexPrefix(
      this.getMethodCallData(BATCH_METHOD_NAME, BATCH_METHOD_TYPES, batchExecutionInfo.values).toString('hex')
    );

    // Get sequence ID using contract call
    // we need to wait between making two explorer api calls to avoid getting banned
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const sequenceId = await this.querySequenceId(walletContractAddress, params.apiKey);

    const network = this.getNetwork();
    const batcherContractAddress = network?.batcherContractAddress as string;

    const txBuilder = this.getTransactionBuilder(params.common) as TransactionBuilder;
    txBuilder.counter(bitgoFeeAddressNonce);
    txBuilder.contract(walletContractAddress);
    let txFee;
    if (params.eip1559) {
      txFee = {
        eip1559: {
          maxPriorityFeePerGas: params.eip1559.maxPriorityFeePerGas,
          maxFeePerGas: params.eip1559.maxFeePerGas,
        },
      };
    } else {
      txFee = { fee: gasPrice.toString() };
    }
    txBuilder.fee({
      ...txFee,
      gasLimit: gasLimit.toString(),
    });

    const transferBuilder = txBuilder.transfer() as TransferBuilder;
    if (!batcherContractAddress) {
      transferBuilder
        .coin(this.staticsCoin?.name as string)
        .amount(batchExecutionInfo.totalAmount)
        .contractSequenceId(sequenceId)
        .expirationTime(this.getDefaultExpireTime())
        .to(recoveryDestination);
    } else {
      transferBuilder
        .coin(this.staticsCoin?.name as string)
        .amount(batchExecutionInfo.totalAmount)
        .contractSequenceId(sequenceId)
        .expirationTime(this.getDefaultExpireTime())
        .to(batcherContractAddress)
        .data(batchData);
    }

    if (params.walletPassphrase) {
      transferBuilder.key(userSigningKey);
    }

    // If the intended chain is arbitrum or optimism, we need to use wallet version 4
    // since these contracts construct operationHash differently
    if (params.intendedChain && ['arbeth', 'opeth'].includes(coins.get(params.intendedChain).family)) {
      txBuilder.walletVersion(4);
    }

    // If gasLimit was not passed as a param or if it is not cold/custody wallet, then fetch the gasLimit from Explorer
    if (!params.gasLimit && userKey && !userKey.startsWith('xpub')) {
      const sendData = txBuilder.getSendData();
      gasLimit = await this.getGasLimitFromExternalAPI(
        params.intendedChain as string,
        params.bitgoFeeAddress as string,
        params.walletContractAddress,
        sendData,
        params.apiKey
      );
      txBuilder.fee({
        ...txFee,
        gasLimit: gasLimit.toString(),
      });
    }

    // Get the balance of bitgoFeeAddress to ensure funds are available to pay fees
    await this.ensureSufficientBalance(bitgoFeeAddress, gasPrice, gasLimit, params.apiKey);

    const tx = await txBuilder.build();

    const txInfo = {
      recipients: recipients,
      expireTime: this.getDefaultExpireTime(),
      contractSequenceId: sequenceId,
      gasLimit: gasLimit.toString(10),
      isEvmBasedCrossChainRecovery: true,
    };

    const response: OfflineVaultTxInfo = {
      txHex: tx.toBroadcastFormat(),
      userKey,
      coin: this.getChain(),
      gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
      gasLimit,
      recipients: txInfo.recipients,
      walletContractAddress: tx.toJson().to,
      amount: batchExecutionInfo.totalAmount,
      backupKeyNonce: bitgoFeeAddressNonce,
      eip1559: params.eip1559,
      ...(txBuilder.getWalletVersion() === 4 ? { walletVersion: txBuilder.getWalletVersion() } : {}),
    };
    _.extend(response, txInfo);
    response.nextContractSequenceId = response.contractSequenceId;

    if (params.walletPassphrase) {
      const halfSignedTxn: HalfSignedTransaction = {
        halfSigned: {
          txHex: tx.toBroadcastFormat(),
          recipients: txInfo.recipients,
          expireTime: txInfo.expireTime,
        },
      };
      _.extend(response, halfSignedTxn);

      const feesUsed: FeesUsed = {
        gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
        gasLimit: optionalDeps.ethUtil.bufferToInt(gasLimit).toFixed(),
      };
      response['feesUsed'] = feesUsed;
    }

    return response;
  }

  /**
   * Query explorer for the balance of an address for a token
   * @param {string} tokenContractAddress - address where the token smart contract is hosted
   * @param {string} walletContractAddress - address of the wallet
   * @param {string} apiKey - optional API key to use instead of the one from the environment
   * @returns {BigNumber} token balaance in base units
   */
  async queryAddressTokenBalance(
    tokenContractAddress: string,
    walletContractAddress: string,
    apiKey?: string
  ): Promise<any> {
    if (!optionalDeps.ethUtil.isValidAddress(tokenContractAddress)) {
      throw new Error('cannot get balance for invalid token address');
    }
    if (!optionalDeps.ethUtil.isValidAddress(walletContractAddress)) {
      throw new Error('cannot get token balance for invalid wallet address');
    }

    const result = await this.recoveryBlockchainExplorerQuery(
      {
        chainid: this.getChainId().toString(),
        module: 'account',
        action: 'tokenbalance',
        contractaddress: tokenContractAddress,
        address: walletContractAddress,
        tag: 'latest',
      },
      apiKey
    );
    // throw if the result does not exist or the result is not a valid number
    if (!result || !result.result || isNaN(result.result)) {
      throw new RecoveryProviderError(
        `Could not obtain token address balance for ${tokenContractAddress} from Etherscan, got: ${result.result}`
      );
    }
    return new optionalDeps.ethUtil.BN(result.result, 10);
  }

  async recoverEthLikeTokenforEvmBasedRecovery(
    params: RecoverOptions,
    bitgoFeeAddressNonce: number,
    gasLimit,
    gasPrice,
    userKey,
    userSigningKey,
    apiKey?: string
  ) {
    // get token balance of wallet
    const txAmount = await this.queryAddressTokenBalance(
      params.tokenContractAddress as string,
      params.walletContractAddress,
      apiKey
    );

    // build recipients object
    const recipients: Recipient[] = [
      {
        address: params.recoveryDestination,
        amount: new BigNumber(txAmount).toFixed(),
      },
    ];

    // Get sequence ID using contract call
    // we need to wait between making two explorer api calls to avoid getting banned
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const sequenceId = await this.querySequenceId(params.walletContractAddress, params.apiKey);

    const txBuilder = this.getTransactionBuilder(params.common) as TransactionBuilder;
    txBuilder.counter(bitgoFeeAddressNonce);
    txBuilder.contract(params.walletContractAddress as string);
    let txFee;
    if (params.eip1559) {
      txFee = {
        eip1559: {
          maxPriorityFeePerGas: params.eip1559.maxPriorityFeePerGas,
          maxFeePerGas: params.eip1559.maxFeePerGas,
        },
      };
    } else {
      txFee = { fee: gasPrice.toString() };
    }
    txBuilder.fee({
      ...txFee,
      gasLimit: gasLimit.toString(),
    });

    const transferBuilder = txBuilder.transfer() as TransferBuilder;

    const network = this.getNetwork();
    const token = getToken(
      params.tokenContractAddress as string,
      network as EthLikeNetwork,
      this.staticsCoin?.family as string
    )?.name as string;

    transferBuilder
      .amount(txAmount)
      .contractSequenceId(sequenceId)
      .expirationTime(this.getDefaultExpireTime())
      .to(params.recoveryDestination);

    if (token) {
      transferBuilder.coin(token);
    } else {
      transferBuilder
        .coin(this.staticsCoin?.name as string)
        .tokenContractAddress(params.tokenContractAddress as string);
    }

    if (params.walletPassphrase) {
      txBuilder.transfer().key(userSigningKey);
    }
    // If the intended chain is arbitrum or optimism, we need to use wallet version 4
    // since these contracts construct operationHash differently
    if (params.intendedChain && ['arbeth', 'opeth'].includes(coins.get(params.intendedChain).family)) {
      txBuilder.walletVersion(4);
    }

    if (!params.gasLimit && userKey && !userKey.startsWith('xpub')) {
      const sendData = txBuilder.getSendData();
      gasLimit = await this.getGasLimitFromExternalAPI(
        params.intendedChain as string,
        params.bitgoFeeAddress as string,
        params.walletContractAddress,
        sendData,
        apiKey
      );
      txBuilder.fee({
        ...txFee,
        gasLimit: gasLimit.toString(),
      });
    }

    // Get the balance of bitgoFeeAddress to ensure funds are available to pay fees
    await this.ensureSufficientBalance(params.bitgoFeeAddress as string, gasPrice, gasLimit, params.apiKey);

    const tx = await txBuilder.build();

    const txInfo = {
      recipients: recipients,
      expireTime: this.getDefaultExpireTime(),
      contractSequenceId: sequenceId,
      gasLimit: gasLimit.toString(10),
      isEvmBasedCrossChainRecovery: true,
    };

    const response: OfflineVaultTxInfo = {
      txHex: tx.toBroadcastFormat(),
      userKey,
      coin: token ? token : this.getChain(),
      gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
      gasLimit,
      recipients: txInfo.recipients,
      walletContractAddress: tx.toJson().to,
      amount: txAmount.toString(),
      backupKeyNonce: bitgoFeeAddressNonce,
      eip1559: params.eip1559,
      ...(txBuilder.getWalletVersion() === 4 ? { walletVersion: txBuilder.getWalletVersion() } : {}),
    };
    _.extend(response, txInfo);
    response.nextContractSequenceId = response.contractSequenceId;

    if (params.walletPassphrase) {
      const halfSignedTxn: HalfSignedTransaction = {
        halfSigned: {
          txHex: tx.toBroadcastFormat(),
          recipients: txInfo.recipients,
          expireTime: txInfo.expireTime,
        },
      };
      _.extend(response, halfSignedTxn);

      const feesUsed: FeesUsed = {
        gasPrice: optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed(),
        gasLimit: optionalDeps.ethUtil.bufferToInt(gasLimit).toFixed(),
      };
      response['feesUsed'] = feesUsed;
    }

    return response;
  }

  /**
   * Validate evm based cross chain recovery params
   * @param params {RecoverOptions}
   * @returns {void}
   */
  validateEvmBasedRecoveryParams(params: RecoverOptions): void {
    if (_.isUndefined(params.bitgoFeeAddress) || !this.isValidAddress(params.bitgoFeeAddress)) {
      throw new Error('invalid bitgoFeeAddress');
    }

    if (_.isUndefined(params.walletContractAddress) || !this.isValidAddress(params.walletContractAddress)) {
      throw new Error('invalid walletContractAddress');
    }

    if (_.isUndefined(params.recoveryDestination) || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }
  }

  /**
   * Return types, values, and total amount in wei to send in a batch transaction, using the method signature
   * `distributeBatch(address[], uint256[])`
   * @param {Recipient[]} recipients - transaction recipients
   * @returns {GetBatchExecutionInfoRT} information needed to execute the batch transaction
   */
  getBatchExecutionInfo(recipients: Recipient[]): GetBatchExecutionInfoRT {
    const addresses: string[] = [];
    const amounts: string[] = [];
    let sum = new BigNumber('0');
    _.forEach(recipients, ({ address, amount }) => {
      addresses.push(address);
      amounts.push(amount as string);
      sum = sum.plus(amount);
    });

    return {
      values: [addresses, amounts],
      totalAmount: sum.toFixed(),
    };
  }

  /**
   * Get the data required to make an ETH function call defined by the given types and values
   *
   * @param {string} functionName - The name of the function being called, e.g. transfer
   * @param types The types of the function call in order
   * @param values The values of the function call in order
   * @return {Buffer} The combined data for the function call
   */
  getMethodCallData = (functionName, types, values) => {
    return Buffer.concat([
      // function signature
      optionalDeps.ethAbi.methodID(functionName, types),
      // function arguments
      optionalDeps.ethAbi.rawEncode(types, values),
    ]);
  };

  /**
   * Build arguments to call the send method on the wallet contract
   * @param txInfo
   */
  getSendMethodArgs(txInfo: GetSendMethodArgsOptions): SendMethodArgs[] {
    // Method signature is
    // sendMultiSig(address toAddress, uint value, bytes data, uint expireTime, uint sequenceId, bytes signature)
    return [
      {
        name: 'toAddress',
        type: 'address',
        value: txInfo.recipient.address,
      },
      {
        name: 'value',
        type: 'uint',
        value: txInfo.recipient.amount,
      },
      {
        name: 'data',
        type: 'bytes',
        value: optionalDeps.ethUtil.toBuffer(optionalDeps.ethUtil.addHexPrefix(txInfo.recipient.data || '')),
      },
      {
        name: 'expireTime',
        type: 'uint',
        value: txInfo.expireTime,
      },
      {
        name: 'sequenceId',
        type: 'uint',
        value: txInfo.contractSequenceId,
      },
      {
        name: 'signature',
        type: 'bytes',
        value: optionalDeps.ethUtil.toBuffer(optionalDeps.ethUtil.addHexPrefix(txInfo.signature)),
      },
    ];
  }

  /**
   * Recovers a tx with TSS key shares
   * same expected arguments as recover method, but with TSS key shares
   */
  protected async recoverTSS(
    params: RecoverOptions
  ): Promise<RecoveryInfo | OfflineVaultTxInfo | UnsignedSweepTxMPCv2> {
    this.validateRecoveryParams(params);
    // Clean up whitespace from entered values
    const userPublicOrPrivateKeyShare = (params.userKey ?? '').replace(/\s/g, '');
    const backupPrivateOrPublicKeyShare = (params.backupKey ?? '').replace(/\s/g, '');

    if (
      getIsUnsignedSweep({
        userKey: userPublicOrPrivateKeyShare,
        backupKey: backupPrivateOrPublicKeyShare,
        isTss: params.isTss,
      })
    ) {
      return this.buildUnsignedSweepTxnTSS(params);
    } else {
      const { userKeyShare, backupKeyShare, commonKeyChain } = await ECDSAUtils.getMpcV2RecoveryKeyShares(
        userPublicOrPrivateKeyShare,
        backupPrivateOrPublicKeyShare,
        params.walletPassphrase,
        this.bitgo
      );

      const { gasLimit, gasPrice } = await this.getGasValues(params);

      const MPC = new Ecdsa();
      const derivedCommonKeyChain = MPC.deriveUnhardened(commonKeyChain, 'm/0');
      const backupKeyPair = new KeyPairLib({ pub: derivedCommonKeyChain.slice(0, 66) });
      const baseAddress = backupKeyPair.getAddress();
      this.assertTssBaseAddressMatchesWallet(baseAddress, params);
      const unsignedTx = (await this.buildTssRecoveryTxn(baseAddress, gasPrice, gasLimit, params)).tx;
      const messageHash = unsignedTx.getMessageToSign(true);
      const signature = await ECDSAUtils.signRecoveryMpcV2(messageHash, userKeyShare, backupKeyShare, commonKeyChain);
      const ethCommmon = AbstractEthLikeNewCoins.getEthLikeCommon(params.eip1559, params.replayProtectionOptions);
      const signedTx = this.getSignedTxFromSignature(ethCommmon, unsignedTx, signature);

      return {
        id: addHexPrefix(signedTx.hash().toString('hex')),
        tx: addHexPrefix(signedTx.serialize().toString('hex')),
      };
    }
  }

  private async getGasValues(params: RecoverOptions): Promise<{ gasLimit: number; gasPrice: Buffer }> {
    const gasLimit = new optionalDeps.ethUtil.BN(this.setGasLimit(params.gasLimit));
    const gasPrice = params.eip1559
      ? new optionalDeps.ethUtil.BN(params.eip1559.maxFeePerGas)
      : new optionalDeps.ethUtil.BN(this.setGasPrice(params.gasPrice));
    return { gasLimit, gasPrice };
  }

  /**
   * Resolves the TSS common keychain for a recovery. Legacy callers put it in `backupKey` (and
   * `userKey`); Safe unsigned sweeps supply it as `bitgoKey` alone.
   * @param {RecoverOptions} params
   * @returns {string} the common keychain, stripped of whitespace
   */
  protected getTssCommonKeychain(params: { userKey?: string; backupKey?: string; bitgoKey?: string }): string {
    return (params.backupKey || params.userKey || params.bitgoKey || '').replace(/\s/g, '');
  }

  /**
   * Fails closed when the address derived from the TSS common keychain is not the wallet being
   * recovered, before any balance or fee query is made.
   * @param {string} baseAddress - address derived from the common keychain
   * @param {RecoverOptions} params
   */
  protected assertTssBaseAddressMatchesWallet(baseAddress: string, params: RecoverOptions): void {
    // This guard is the check itself: without an address to compare against there is nothing
    // stopping a wrong keychain, so refuse rather than skip.
    if (!params.walletContractAddress) {
      throw new Error('invalid walletContractAddress');
    }
    if (baseAddress.toLowerCase() !== params.walletContractAddress.toLowerCase()) {
      throw new RecoveryKeyMismatchError(
        `derived wallet base address ${baseAddress} does not match the given wallet contract address ${params.walletContractAddress}`
      );
    }
  }

  protected async buildUnsignedSweepTxnTSS(params: RecoverOptions): Promise<OfflineVaultTxInfo | UnsignedSweepTxMPCv2> {
    // MPCv2 coins derive the base address from the common keychain. Not every MPCv2 coin overrides
    // this method, so dispatch on the coin feature here rather than relying on each subclass.
    if (this.staticsCoin?.features.includes(CoinFeature.MPCV2)) {
      return this.buildUnsignedSweepTxnMPCv2(params);
    }

    const commonKeyChain = this.getTssCommonKeychain(params);
    const userPublicOrPrivateKeyShare = (params.userKey ?? '').replace(/\s/g, '') || commonKeyChain;

    const { gasLimit, gasPrice } = await this.getGasValues(params);

    const backupKeyPair = new KeyPairLib({ pub: commonKeyChain });
    const baseAddress = backupKeyPair.getAddress();
    this.assertTssBaseAddressMatchesWallet(baseAddress, params);
    const { txInfo, tx, nonce } = await this.buildTssRecoveryTxn(baseAddress, gasPrice, gasLimit, params);
    return this.formatForOfflineVaultTSS(
      txInfo,
      tx,
      userPublicOrPrivateKeyShare,
      commonKeyChain,
      gasPrice,
      gasLimit,
      nonce,
      params.eip1559,
      params.replayProtectionOptions
    );
  }

  protected async buildUnsignedSweepTxnMPCv2(params: RecoverOptions): Promise<UnsignedSweepTxMPCv2> {
    const { gasLimit, gasPrice } = await this.getGasValues(params);

    const recoverParams = params as RecoverOptions;
    await this.validateUnsignedSweepTSSParams(recoverParams);

    const commonKeyChain = this.getTssCommonKeychain(recoverParams);
    const derivationPath = recoverParams.derivationSeed ? getDerivationPath(recoverParams.derivationSeed) : 'm/0';
    const MPC = new Ecdsa();
    const derivedCommonKeyChain = MPC.deriveUnhardened(commonKeyChain, derivationPath);
    const backupKeyPair = new KeyPairLib({ pub: derivedCommonKeyChain.slice(0, 66) });
    const baseAddress = backupKeyPair.getAddress();
    // Only the m/0 base address is one the caller can know in advance and pass as
    // walletContractAddress. A derivationSeed deliberately sweeps a pseudorandom child
    // (m/999999/x/y), so there is nothing meaningful to compare it against.
    if (!recoverParams.derivationSeed) {
      this.assertTssBaseAddressMatchesWallet(baseAddress, params);
    }
    const { txInfo, tx, nonce } = await this.buildTssRecoveryTxn(baseAddress, gasPrice, gasLimit, params);
    return this.buildTxRequestForOfflineVaultMPCv2(
      txInfo,
      tx,
      derivationPath,
      nonce,
      gasPrice,
      gasLimit,
      params.eip1559,
      params.replayProtectionOptions,
      commonKeyChain
    );
  }

  async createBroadcastableSweepTransaction(params: MPCSweepRecoveryOptions): Promise<MPCTxs> {
    const req = params.signatureShares;
    const broadcastableTransactions: MPCTx[] = [];
    let lastScanIndex = 0;

    for (let i = 0; i < req.length; i++) {
      const transaction = req[i]?.txRequest?.transactions?.[0]?.unsignedTx as unknown as UnsignedTransactionTss;
      if (!req[i].ovc || !req[i].ovc[0].ecdsaSignature) {
        throw new Error('Missing signature(s)');
      }
      if (!transaction.signableHex) {
        throw new Error('Missing signable hex');
      }
      const signature = req[i].ovc[0].ecdsaSignature;
      if (!signature) {
        throw new Error('Signature is undefined');
      }
      const shares: string[] = signature.toString().split(':');
      if (shares.length !== 4) {
        throw new Error('Invalid signature');
      }
      const finalSignature: ECDSAMethodTypes.Signature = {
        recid: Number(shares[0]),
        r: shares[1],
        s: shares[2],
        y: shares[3],
      } as unknown as ECDSAMethodTypes.Signature;

      if (!transaction.coinSpecific?.commonKeyChain) {
        throw new Error(`Missing common keychain for transaction at index ${i}`);
      }
      const commonKeyChain = transaction.coinSpecific.commonKeyChain;
      if (!transaction.derivationPath) {
        throw new Error(`Missing derivation path for transaction at index ${i}`);
      }
      if (!commonKeyChain) {
        throw new Error(`Missing common key chain for transaction at index ${i}`);
      }

      const ethCommmon = AbstractEthLikeNewCoins.getEthLikeCommon(
        transaction.eip1559,
        transaction.replayProtectionOptions
      );
      let unsignedTx: EthLikeTxLib.FeeMarketEIP1559Transaction | EthLikeTxLib.Transaction;
      if (transaction.eip1559) {
        unsignedTx = FeeMarketEIP1559Transaction.fromSerializedTx(Buffer.from(transaction.serializedTxHex, 'hex'));
      } else {
        unsignedTx = LegacyTransaction.fromSerializedTx(Buffer.from(transaction.serializedTxHex, 'hex'));
      }
      const signedTx = this.getSignedTxFromSignature(ethCommmon, unsignedTx, finalSignature);
      broadcastableTransactions.push({
        serializedTx: addHexPrefix(signedTx.serialize().toString('hex')),
      });

      if (i === req.length - 1 && transaction.coinSpecific?.lastScanIndex) {
        lastScanIndex = transaction.coinSpecific?.lastScanIndex as number;
      }
    }

    return { transactions: broadcastableTransactions, lastScanIndex };
  }

  /**
   * Method to validate recovery params
   * @param {RecoverOptions} params
   * @returns {void}
   */
  private async validateUnsignedSweepTSSParams(params: RecoverOptions): Promise<void> {
    if (this.getTssCommonKeychain(params) === '') {
      throw new Error('missing commonKeyChain');
    }
    if (!_.isUndefined(params.derivationSeed) && typeof params.derivationSeed !== 'string') {
      throw new Error('invalid derivationSeed');
    }
    if (_.isUndefined(params.recoveryDestination) || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('missing or invalid destinationAddress');
    }
  }

  /**
   * Helper function for recover()
   * This transforms the unsigned transaction information into a format the BitGo offline vault expects
   * @param {UnformattedTxInfo} txInfo - tx info
   * @param {LegacyTransaction | FeeMarketEIP1559Transaction} ethTx - the ethereumjs tx object
   * @param {string} derivationPath - the derivationPath
   * @param {number} nonce - the nonce of the backup key address
   * @param {Buffer} gasPrice - gas price for the tx
   * @param {number} gasLimit - gas limit for the tx
   * @param {EIP1559} eip1559 - eip1559 params
   * @param replayProtectionOptions
   * @param commonKeyChain
   * @returns {Promise<OfflineVaultTxInfo>}
   */
  private buildTxRequestForOfflineVaultMPCv2(
    txInfo: UnformattedTxInfo,
    ethTx: LegacyTransaction | FeeMarketEIP1559Transaction,
    derivationPath: string,
    nonce: number,
    gasPrice: Buffer,
    gasLimit: number,
    eip1559?: EIP1559,
    replayProtectionOptions?: ReplayProtectionOptions,
    commonKeyChain?: string
  ): UnsignedSweepTxMPCv2 {
    if (!ethTx.to) {
      throw new Error('Eth tx must have a `to` address');
    }

    const fee = eip1559
      ? gasLimit * eip1559.maxFeePerGas
      : gasLimit * optionalDeps.ethUtil.bufferToInt(gasPrice).toFixed();

    const unsignedTx: UnsignedTransactionTss = {
      serializedTxHex: ethTx.serialize().toString('hex'),
      signableHex:
        ethTx instanceof FeeMarketEIP1559Transaction
          ? ethTx.getMessageToSign(false).toString('hex')
          : Buffer.from(RLP.encode(bufArrToArr(ethTx.getMessageToSign(false)))).toString('hex'),
      derivationPath: derivationPath,
      feeInfo: {
        fee: fee,
        feeString: fee.toString(),
      },
      parsedTx: {
        spendAmount: txInfo.recipient.amount,
        outputs: [
          {
            coinName: this.getChain(),
            address: txInfo.recipient.address,
            valueString: txInfo.recipient.amount,
          },
        ],
      },
      coinSpecific: {
        commonKeyChain: commonKeyChain,
      },
      eip1559: eip1559,
      replayProtectionOptions: replayProtectionOptions,
    };

    return {
      txRequests: [
        {
          walletCoin: this.getChain(),
          transactions: [
            {
              unsignedTx: unsignedTx,
              nonce: nonce,
              signatureShares: [],
            },
          ],
        },
      ],
    };
  }

  private async buildTssRecoveryTxn(baseAddress: string, gasPrice: any, gasLimit: any, params: RecoverOptions) {
    const txAmount = await this.validateBalanceAndGetTxAmount(baseAddress, gasPrice, gasLimit, params.apiKey);
    const nonce = await this.getAddressNonce(baseAddress, params.apiKey);
    const recipients = [
      {
        address: params.recoveryDestination,
        amount: txAmount.toString(10),
      },
    ];

    const txInfo = {
      recipient: recipients[0],
      expireTime: this.getDefaultExpireTime(),
      gasLimit: gasLimit.toString(10),
    };

    const txParams = {
      to: params.recoveryDestination,
      nonce: nonce,
      value: txAmount,
      gasPrice: gasPrice,
      gasLimit: gasLimit,
      data: Buffer.from('0x'),
      eip1559: params.eip1559,
      replayProtectionOptions: params.replayProtectionOptions,
    };

    const tx = AbstractEthLikeNewCoins.buildTransaction(txParams);
    return { txInfo, tx, nonce };
  }

  async validateBalanceAndGetTxAmount(baseAddress: string, gasPrice: BN, gasLimit: BN, apiKey?: string) {
    const baseAddressBalance = await this.queryAddressBalance(baseAddress, apiKey);
    let totalGasNeeded = gasPrice.mul(gasLimit);
    // On L2 chains with L1 data fees, add buffer for L1 fees
    if (this.staticsCoin?.family !== undefined && coinFamiliesWithL1Fees.includes(this.staticsCoin.family)) {
      totalGasNeeded = totalGasNeeded.add(new optionalDeps.ethUtil.BN(ethGasConfigs.l1GasFeeBuffer));
    }
    const weiToGwei = new BN(10 ** 9);
    if (baseAddressBalance.lt(totalGasNeeded)) {
      throw new Error(
        `Backup key address ${baseAddress} has balance ${baseAddressBalance.div(weiToGwei).toString()} Gwei.` +
          `This address must have a balance of at least ${totalGasNeeded.div(weiToGwei).toString()}` +
          ` Gwei to perform recoveries. Try sending some ETH to this address then retry.`
      );
    }
    const txAmount = baseAddressBalance.sub(totalGasNeeded);
    return txAmount;
  }

  /**
   * Make a query to blockchain explorer for information such as balance, token balance, solidity calls
   * @param query {Object} key-value pairs of parameters to append after /api
   * @param apiKey {string} optional API key to use instead of the one from the environment
   * @returns {Object} response from the blockchain explorer
   */
  async recoveryBlockchainExplorerQuery(query: Record<string, string>, apiKey?: string): Promise<any> {
    throw new Error('method not implemented');
  }

  /**
   * Creates the extra parameters needed to build a hop transaction
   * @param buildParams The original build parameters
   * @returns extra parameters object to merge with the original build parameters object and send to the platform
   */
  async createHopTransactionParams(buildParams: HopTransactionBuildOptions): Promise<HopParams> {
    const wallet = buildParams.wallet;
    const recipients = buildParams.recipients;
    const walletPassphrase = buildParams.walletPassphrase;

    const userKeychain = await this.keychains().get({ id: wallet.keyIds()[0] });
    const userPrv = await wallet.getUserPrv({ keychain: userKeychain, walletPassphrase });
    const userPrvBuffer = bip32.fromBase58(userPrv).privateKey;
    if (!userPrvBuffer) {
      throw new Error('invalid userPrv');
    }
    if (!recipients || !Array.isArray(recipients)) {
      throw new Error('expecting array of recipients');
    }

    // Right now we only support 1 recipient
    if (recipients.length !== 1) {
      throw new Error('must send to exactly 1 recipient');
    }
    const recipientAddress = recipients[0].address;
    const recipientAmount = recipients[0].amount as string;
    const feeEstimateParams = {
      recipient: recipientAddress,
      amount: recipientAmount,
      hop: true,
    };
    const feeEstimate: FeeEstimate = await this.feeEstimate(feeEstimateParams);

    const gasLimit = feeEstimate.gasLimitEstimate;
    const gasPrice = Math.round(feeEstimate.feeEstimate / gasLimit);
    const gasPriceMax = gasPrice * 5;
    // Payment id a random number so its different for every tx
    const paymentId = Math.floor(Math.random() * 10000000000).toString();
    const hopDigest: Buffer = AbstractEthLikeNewCoins.getHopDigest([
      recipientAddress,
      recipientAmount,
      gasPriceMax.toString(),
      gasLimit.toString(),
      paymentId,
    ]);

    const userReqSig = optionalDeps.ethUtil.addHexPrefix(
      Buffer.from(secp256k1.ecdsaSign(hopDigest, userPrvBuffer).signature).toString('hex')
    );

    return {
      hopParams: {
        gasPriceMax,
        userReqSig,
        paymentId,
        gasLimit,
      },
    };
  }

  /**
   * Validates that the hop prebuild from the HSM is valid and correct
   * @param {IWallet} wallet - The wallet that the prebuild is for
   * @param {HopPrebuild} hopPrebuild - The prebuild to validate
   * @param {Object} originalParams - The original parameters passed to prebuildTransaction
   * @param {Recipient[]} originalParams.recipients - The original recipients array
   * @returns {void}
   * @throws Error if The prebuild is invalid
   */
  async validateHopPrebuild(
    wallet: IWallet,
    hopPrebuild: HopPrebuild,
    originalParams?: { recipients: Recipient[] }
  ): Promise<void> {
    const { tx, id, signature } = hopPrebuild;

    // first, validate the HSM signature
    const serverXpub = common.Environments[this.bitgo.getEnv()].hsmXpub;
    const serverPubkeyBuffer: Buffer = bip32.fromBase58(serverXpub).publicKey;
    const signatureBuffer: Buffer = Buffer.from(optionalDeps.ethUtil.stripHexPrefix(signature), 'hex');
    const messageBuffer: Buffer = Buffer.from(
      optionalDeps.ethUtil.padToEven(optionalDeps.ethUtil.stripHexPrefix(id)),
      'hex'
    );

    const sig = new Uint8Array(signatureBuffer.slice(1));
    const isValidSignature: boolean = secp256k1.ecdsaVerify(sig, messageBuffer, serverPubkeyBuffer);
    if (!isValidSignature) {
      throw new Error(
        `Hop txid signature invalid - pub: ${serverXpub}, msg: ${messageBuffer?.toString()}, sig: ${signatureBuffer?.toString()}`
      );
    }

    const builtHopTx = optionalDeps.EthTx.TransactionFactory.fromSerializedData(optionalDeps.ethUtil.toBuffer(tx));
    // If original params are given, we can check them against the transaction prebuild params
    if (!_.isNil(originalParams)) {
      const { recipients } = originalParams;

      // Then validate that the tx params actually equal the requested params
      const originalAmount = new BigNumber(recipients[0].amount);
      const originalDestination: string = recipients[0].address;

      const hopAmount = new BigNumber(optionalDeps.ethUtil.bufferToHex(builtHopTx.value));
      if (!builtHopTx.to) {
        throw new Error(`Transaction does not have a destination address`);
      }
      const hopDestination = builtHopTx.to.toString();
      if (!hopAmount.eq(originalAmount)) {
        throw new Error(`Hop amount: ${hopAmount} does not equal original amount: ${originalAmount}`);
      }
      if (hopDestination.toLowerCase() !== originalDestination.toLowerCase()) {
        throw new Error(`Hop destination: ${hopDestination} does not equal original recipient: ${hopDestination}`);
      }
    }

    if (!builtHopTx.verifySignature()) {
      // We dont want to continue at all in this case, at risk of ETH being stuck on the hop address
      throw new Error(`Invalid hop transaction signature, txid: ${id}`);
    }
    if (optionalDeps.ethUtil.addHexPrefix(builtHopTx.hash().toString('hex')) !== id) {
      throw new Error(`Signed hop txid does not equal actual txid`);
    }
  }

  /**
   * Gets the hop digest for the user to sign. This is validated in the HSM to prove that the user requested this tx
   * @param {string[]} paramsArr - The parameters to hash together for the digest
   * @returns {Buffer}
   */
  public static getHopDigest(paramsArr: string[]): Buffer {
    const hash = Keccak('keccak256');
    hash.update([AbstractEthLikeNewCoins.hopTransactionSalt, ...paramsArr].join('$'));
    return hash.digest();
  }

  /**
   * Modify prebuild before sending it to the server. Add things like hop transaction params
   * @param {BuildOptions} buildParams - The whitelisted parameters for this prebuild
   * @param {boolean} buildParams.hop - True if this should prebuild a hop tx, else false
   * @param {Recipient[]} buildParams.recipients - The recipients array of this transaction
   * @param {Wallet} buildParams.wallet - The wallet sending this tx
   * @param {string} buildParams.walletPassphrase - the passphrase for this wallet
   * @returns {Promise<BuildOptions>}
   */
  async getExtraPrebuildParams(buildParams: BuildOptions): Promise<BuildOptions> {
    if (
      !_.isUndefined(buildParams.hop) &&
      buildParams.hop &&
      !_.isUndefined(buildParams.wallet) &&
      !_.isUndefined(buildParams.recipients) &&
      !_.isUndefined(buildParams.walletPassphrase)
    ) {
      if (this instanceof EthLikeToken) {
        throw new Error(
          `Hop transactions are not enabled for ERC-20 tokens, nor are they necessary. Please remove the 'hop' parameter and try again.`
        );
      }
      return (await this.createHopTransactionParams({
        wallet: buildParams.wallet,
        recipients: buildParams.recipients,
        walletPassphrase: buildParams.walletPassphrase,
      })) as any;
    }
    return {};
  }

  /**
   * Modify prebuild after receiving it from the server. Add things like nlocktime
   * @param {TransactionPrebuild} params - The prebuild to modify
   * @returns {TransactionPrebuild} The modified prebuild
   */
  async postProcessPrebuild(params: TransactionPrebuild): Promise<TransactionPrebuild> {
    if (!_.isUndefined(params.hopTransaction) && !_.isUndefined(params.wallet) && !_.isUndefined(params.buildParams)) {
      await this.validateHopPrebuild(params.wallet, params.hopTransaction, params.buildParams);
    }
    return params;
  }

  /**
   * Coin-specific things done before signing a transaction, i.e. verification
   * @param {PresignTransactionOptions} params
   * @returns {Promise<PresignTransactionOptions>}
   */
  async presignTransaction(params: PresignTransactionOptions): Promise<PresignTransactionOptions> {
    if (!_.isUndefined(params.hopTransaction) && !_.isUndefined(params.wallet) && !_.isUndefined(params.buildParams)) {
      await this.validateHopPrebuild(params.wallet, params.hopTransaction);
    }
    return params;
  }

  /**
   * Fetch fee estimate information from the server
   * @param {Object} params - The params passed into the function
   * @param {boolean} [params.hop] - True if we should estimate fee for a hop transaction
   * @param {string} [params.recipient] - The recipient of the transaction to estimate a send to
   * @param {string} [params.data] - The ETH tx data to estimate a send for
   * @returns {Object} The fee info returned from the server
   */
  async feeEstimate(params: FeeEstimateOptions): Promise<FeeEstimate> {
    const query: FeeEstimateOptions = {};
    if (params && params.hop) {
      query.hop = params.hop;
    }
    if (params && params.recipient) {
      query.recipient = params.recipient;
    }
    if (params && params.data) {
      query.data = params.data;
    }
    if (params && params.amount) {
      query.amount = params.amount;
    }

    return await this.bitgo.get(this.url('/tx/fee')).query(query).result();
  }

  /**
   * Generate secp256k1 key pair
   *
   * @param {Buffer} seed
   * @returns {KeyPair} object with generated pub and prv
   */
  generateKeyPair(seed: Buffer): KeyPair {
    if (!seed) {
      // An extended private key has both a normal 256 bit private key and a 256
      // bit chain code, both of which must be random. 512 bits is therefore the
      // maximum entropy and gives us maximum security against cracking.
      seed = randomBytes(512 / 8);
    }
    const extendedKey = bip32.fromSeed(seed);
    const xpub = extendedKey.neutered().toBase58();
    return {
      pub: xpub,
      prv: extendedKey.toBase58(),
    };
  }

  async parseTransaction(params: ParseTransactionOptions): Promise<ParsedTransaction> {
    return {};
  }

  /**
   * Get forwarder factory and implementation addresses for deposit address verification.
   * Forwarders are smart contracts that forward funds to the base wallet address.
   *
   * @param {number | undefined} forwarderVersion - The wallet version
   * @returns {object} Factory and implementation addresses for forwarders
   */
  getForwarderFactoryAddressesAndForwarderImplementationAddress(forwarderVersion: number | undefined): {
    forwarderFactoryAddress: string;
    forwarderImplementationAddress: string;
  } {
    const ethNetwork = this.getNetwork();

    switch (forwarderVersion) {
      case 1:
        if (!ethNetwork?.forwarderFactoryAddress || !ethNetwork?.forwarderImplementationAddress) {
          throw new Error('Forwarder factory addresses not configured for this network');
        }
        return {
          forwarderFactoryAddress: ethNetwork.forwarderFactoryAddress,
          forwarderImplementationAddress: ethNetwork.forwarderImplementationAddress,
        };
      case 2:
        if (!ethNetwork?.walletV2ForwarderFactoryAddress || !ethNetwork?.walletV2ForwarderImplementationAddress) {
          throw new Error('Wallet v2 factory addresses not configured for this network');
        }
        return {
          forwarderFactoryAddress: ethNetwork.walletV2ForwarderFactoryAddress,
          forwarderImplementationAddress: ethNetwork.walletV2ForwarderImplementationAddress,
        };
      case 4:
      case 5:
        if (!ethNetwork?.walletV4ForwarderFactoryAddress || !ethNetwork?.walletV4ForwarderImplementationAddress) {
          throw new Error(`Forwarder v${forwarderVersion} factory addresses not configured for this network`);
        }
        return {
          forwarderFactoryAddress: ethNetwork.walletV4ForwarderFactoryAddress,
          forwarderImplementationAddress: ethNetwork.walletV4ForwarderImplementationAddress,
        };
      default:
        throw new Error(`Forwarder version ${forwarderVersion} not supported`);
    }
  }

  /**
   * Get wallet base address factory and implementation addresses.
   * This is used for base address verification for V1, V2, V4, and V5 wallets.
   * The base address is the main wallet contract deployed via CREATE2.
   *
   * @param {number} walletVersion - The wallet version (1, 2, 4, or 5)
   * @returns {object} Factory and implementation addresses for the wallet base address
   * @throws {Error} if wallet version addresses are not configured
   */
  getWalletAddressFactoryAddressesAndImplementationAddress(walletVersion: number): {
    walletFactoryAddress: string;
    walletImplementationAddress: string;
  } {
    const ethNetwork = this.getNetwork();

    switch (walletVersion) {
      case 1:
        if (!ethNetwork?.walletFactoryAddress || !ethNetwork?.walletImplementationAddress) {
          throw new Error('Wallet v1 factory addresses not configured for this network');
        }
        return {
          walletFactoryAddress: ethNetwork.walletFactoryAddress,
          walletImplementationAddress: ethNetwork.walletImplementationAddress,
        };
      case 2:
        if (!ethNetwork?.walletV2FactoryAddress || !ethNetwork?.walletV2ImplementationAddress) {
          throw new Error('Wallet v2 factory addresses not configured for this network');
        }
        return {
          walletFactoryAddress: ethNetwork.walletV2FactoryAddress,
          walletImplementationAddress: ethNetwork.walletV2ImplementationAddress,
        };
      case 4:
      case 5:
        if (!ethNetwork?.walletV4ForwarderFactoryAddress || !ethNetwork?.walletV4ForwarderImplementationAddress) {
          throw new Error(`Wallet v${walletVersion} factory addresses not configured for this network`);
        }
        return {
          walletFactoryAddress: ethNetwork.walletV4ForwarderFactoryAddress,
          walletImplementationAddress: ethNetwork.walletV4ForwarderImplementationAddress,
        };
      default:
        throw new Error(`Wallet version ${walletVersion} not supported`);
    }
  }

  /**
   * Helper method to create a salt buffer from hex string.
   * Converts a hex salt string to a 32-byte buffer.
   *
   * @param {string} salt - The hex salt string
   * @returns {Buffer} 32-byte salt buffer
   */
  private createSaltBuffer(salt: string): Buffer {
    const ethUtil = optionalDeps.ethUtil;
    return ethUtil.setLengthLeft(Buffer.from(ethUtil.padToEven(ethUtil.stripHexPrefix(salt || '')), 'hex'), 32);
  }

  /**
   * Verify BIP32 wallet base address (V1, V2, V4).
   * These wallets use a wallet factory to deploy base addresses with CREATE2.
   * The address is derived from the keychains' ethAddresses and a salt.
   *
   * @param {VerifyBip32BaseAddressOptions} params - Verification parameters
   * @returns {object} Expected and actual addresses for comparison
   */
  private verifyCreate2BaseAddress(params: VerifyContractBaseAddressOptions): boolean {
    const { address, coinSpecific, keychains, walletVersion } = params;

    if (!coinSpecific.salt) {
      throw new Error(`missing salt for v${walletVersion} base address verification`);
    }

    // Get wallet factory and implementation addresses for the wallet version
    const { walletFactoryAddress, walletImplementationAddress } =
      this.getWalletAddressFactoryAddressesAndImplementationAddress(walletVersion);
    const initcode = getProxyInitcode(walletImplementationAddress);

    // Convert the wallet salt to a buffer, pad to 32 bytes
    const saltBuffer = this.createSaltBuffer(coinSpecific.salt);

    // Reconstruct calculationSalt using keychains' ethAddresses and wallet salt
    const ethAddresses = keychains.map((kc) => {
      if (!kc.ethAddress) {
        throw new Error(`keychain missing ethAddress for v${walletVersion} base address verification`);
      }
      return kc.ethAddress;
    });

    const calculationSalt = optionalDeps.ethUtil.bufferToHex(
      optionalDeps.ethAbi.soliditySHA3(['address[]', 'bytes32'], [ethAddresses, saltBuffer])
    );

    const expectedAddress = calculateForwarderV1Address(walletFactoryAddress, calculationSalt, initcode);

    if (expectedAddress !== address) {
      throw new UnexpectedAddressError(`address validation failure: expected ${expectedAddress} but got ${address}`);
    }

    return true;
  }

  /**
   * Verify forwarder receive address (deposit address).
   * Forwarder addresses are derived using CREATE2 from the base address and salt.
   *
   * @param {VerifyEthAddressOptions} params - Verification parameters
   * @param {number} forwarderVersion - The forwarder version
   * @returns {object} Expected and actual addresses for comparison
   */
  private verifyForwarderAddress(params: VerifyEthAddressOptions, forwarderVersion: number): boolean {
    const { address, coinSpecific, baseAddress } = params;

    const { forwarderFactoryAddress, forwarderImplementationAddress } =
      this.getForwarderFactoryAddressesAndForwarderImplementationAddress(forwarderVersion);
    const initcode = getProxyInitcode(forwarderImplementationAddress);
    const saltBuffer = this.createSaltBuffer(coinSpecific.salt || '');

    const { createForwarderParams, createForwarderTypes } =
      forwarderVersion === 4
        ? getCreateForwarderParamsAndTypes(baseAddress, saltBuffer, coinSpecific.feeAddress)
        : getCreateForwarderParamsAndTypes(baseAddress, saltBuffer);

    const calculationSalt = optionalDeps.ethUtil.bufferToHex(
      optionalDeps.ethAbi.soliditySHA3(createForwarderTypes, createForwarderParams)
    );

    const expectedAddress = calculateForwarderV1Address(forwarderFactoryAddress, calculationSalt, initcode);

    if (expectedAddress !== address) {
      throw new UnexpectedAddressError(`address validation failure: expected ${expectedAddress} but got ${address}`);
    }

    return true;
  }

  /**
   * Make sure an address is a wallet address and throw an error if it's not.
   * @param {Object} params
   * @param {string} params.address - The derived address string on the network
   * @param {Object} params.coinSpecific - Coin-specific details for the address such as a forwarderVersion
   * @param {string} params.baseAddress - The base address of the wallet on the network
   * @throws {InvalidAddressError}
   * @throws {InvalidAddressVerificationObjectPropertyError}
   * @throws {UnexpectedAddressError}
   * @returns {boolean} True iff address is a wallet address
   */
  async isWalletAddress(params: VerifyEthAddressOptions | TssVerifyEthAddressOptions): Promise<boolean> {
    const { address, impliedForwarderVersion, coinSpecific, baseAddress } = params;
    const forwarderVersion = impliedForwarderVersion ?? coinSpecific?.forwarderVersion;

    // Validate address format
    if (address && !this.isValidAddress(address)) {
      throw new InvalidAddressError(`invalid address: ${address}`);
    }

    // Forwarder version 0 addresses cannot be verified because we do not store the nonce value required for address derivation.
    if (forwarderVersion === 0) {
      return true;
    }

    // Determine if we are verifying a base address
    const isVerifyingBaseAddress = baseAddress && address === baseAddress;

    // TSS/MPC wallet address verification (V3, V5, V6)
    // V5 base addresses use TSS, but V5 forwarders use the regular forwarder verification
    const isTssWalletVersion = params.walletVersion === 3 || params.walletVersion === 5 || params.walletVersion === 6;
    const shouldUseTssVerification =
      isTssVerifyAddressOptions(params) && isTssWalletVersion && (params.walletVersion !== 5 || isVerifyingBaseAddress);

    if (shouldUseTssVerification) {
      if (isVerifyingBaseAddress) {
        const index = typeof params.index === 'string' ? parseInt(params.index, 10) : params.index;
        if (index !== 0) {
          throw new Error(
            `Base address verification requires index 0, but got index ${params.index}. ` +
              `The base address is always derived at index 0.`
          );
        }
      }

      return verifyMPCWalletAddress({ ...params, keyCurve: 'secp256k1' }, this.isValidAddress, (pubKey) => {
        return new KeyPairLib({ pub: pubKey }).getAddress();
      });
    }

    // From here on, we need baseAddress and coinSpecific for non-TSS verifications
    if (_.isUndefined(baseAddress) || !this.isValidAddress(baseAddress)) {
      throw new InvalidAddressError('invalid base address');
    }

    if (!_.isObject(coinSpecific)) {
      throw new InvalidAddressVerificationObjectPropertyError(
        'address validation failure: coinSpecific field must be an object'
      );
    }

    // BIP32 wallet base address verification (V1, V2, V4)
    if (isVerifyingBaseAddress && isVerifyContractBaseAddressOptions(params)) {
      return this.verifyCreate2BaseAddress(params);
    }

    // Forwarder receive address verification (deposit addresses)
    if (!isVerifyingBaseAddress) {
      return this.verifyForwarderAddress(params, forwarderVersion);
    }

    // If we reach here, it's a base address verification for an unsupported wallet version
    throw new Error(`Base address verification not supported for wallet version ${params.walletVersion}`);
  }

  /**
   * Locally derive an ETH wallet receive address from a derivation path, using the wallet's
   * commonKeychain only (no private keys, no network access). The inverse of
   * {@link isWalletAddress}: it *produces* the address via the same secp256k1 MPC derivation
   * that isWalletAddress checks against (`deriveMPCWalletAddress` + `KeyPair.getAddress()`),
   * so derive and verify can never diverge.
   *
   * Supports MPC/TSS wallets only (wallet versions 3, 5, 6). Legacy BIP32 forwarder wallets
   * (versions 1, 2, 4) derive per-index forwarder contract addresses and are handled separately.
   * @param params keychains (commonKeychain), derivation index, walletVersion, and optional SMC seed
   * @returns the derived address, the index used, and the HD derivation path
   */
  async deriveAddress(params: DeriveAddressOptions): Promise<DeriveAddressResult> {
    const { walletVersion, index } = params;
    const forwarderVersion = params.coinSpecific?.forwarderVersion;

    // Mirrors isWalletAddress's branching:
    // - MPC/TSS receive addresses: v3 & v6 (every index), and the v5 *base* address (index 0).
    // - Forwarder (CREATE2) receive addresses: legacy v1/v2/v4 wallets, and v5 forwarders (index > 0).
    const useMpc = walletVersion === 3 || walletVersion === 6 || (walletVersion === 5 && index === 0);
    if (useMpc) {
      const { address, derivationPath } = await deriveMPCWalletAddress(
        {
          // extractCommonKeychain validates the commonKeychain is present at runtime
          keychains: (params.keychains ?? []) as TssVerifyAddressOptions['keychains'],
          index,
          derivedFromParentWithSeed: params.derivedFromParentWithSeed,
          multisigTypeVersion: params.multisigTypeVersion,
          keyCurve: 'secp256k1',
        },
        (pubKey) => new KeyPairLib({ pub: pubKey }).getAddress()
      );

      return { address, index, derivationPath };
    }

    // Forwarder (CREATE2) derivation for legacy multisig / v5 forwarder receive addresses.
    if (forwarderVersion === 0) {
      throw new Error(
        'Forwarder version 0 addresses cannot be derived: the nonce required for address derivation is not stored.'
      );
    }
    if (forwarderVersion === 1 || forwarderVersion === 2 || forwarderVersion === 4) {
      const { baseAddress, coinSpecific } = params;
      if (!baseAddress) {
        throw new Error('baseAddress is required to derive a forwarder address');
      }
      const feeAddress = coinSpecific?.feeAddress ?? '';
      if (forwarderVersion === 4 && !feeAddress) {
        throw new Error('coinSpecific.feeAddress is required to derive a v4 forwarder address');
      }

      const { forwarderFactoryAddress, forwarderImplementationAddress } =
        this.getForwarderFactoryAddressesAndForwarderImplementationAddress(forwarderVersion);
      // For BitGo forwarders the per-address salt is the derivation index, so the forwarder
      // address is reproducible from (baseAddress, index) plus the network factory/implementation.
      const address = this.generateForwarderAddress(
        baseAddress,
        feeAddress,
        forwarderFactoryAddress,
        forwarderImplementationAddress,
        index
      );

      return { address, index, coinSpecific: { forwarderVersion } };
    }

    throw new Error(
      `deriveAddress: could not determine an ETH derivation strategy. Provide an MPC wallet ` +
        `(walletVersion 3/5/6 with commonKeychain), or a legacy forwarder (coinSpecific.forwarderVersion ` +
        `1/2/4 with baseAddress). Got walletVersion=${walletVersion}, forwarderVersion=${forwarderVersion}.`
    );
  }

  /**
   *
   * @param {TransactionPrebuild} txPrebuild
   * @returns {boolean}
   */
  verifyCoin(txPrebuild: TransactionPrebuild): boolean {
    const nativeCoin = this.getChain().split(':')[0];
    return txPrebuild.coin === nativeCoin;
  }

  /**
   * Generate transaction explanation for error reporting
   * @param txPrebuild - Transaction prebuild containing txHex and fee info
   * @returns Stringified JSON explanation
   */
  private async getTxExplanation(txPrebuild?: TransactionPrebuild): Promise<string | undefined> {
    if (!txPrebuild?.txHex || !txPrebuild?.gasPrice) {
      return undefined;
    }

    try {
      const explanation = await this.explainTransaction({
        txHex: txPrebuild.txHex,
        feeInfo: {
          fee: txPrebuild.gasPrice.toString(),
        },
      });
      return JSON.stringify(explanation, null, 2);
    } catch (e) {
      const errorDetails = {
        error: 'Failed to parse transaction explanation',
        txHex: txPrebuild.txHex,
        details: e instanceof Error ? e.message : String(e),
      };
      return JSON.stringify(errorDetails, null, 2);
    }
  }

  /**
   * Verify if a tss transaction is valid
   *
  /** @inheritdoc CoinWithSignableConsistency */
  assertSignableConsistency(serializedTxHex: string, signableHex: string): void {
    const common = AbstractEthLikeNewCoins.getCustomChainCommon(this.getChainId());
    // getCustomChainCommon defaults to the london hardfork, which is only valid for chains
    // that activated EIP-1559. Chains without it (e.g. BSC, XDC) sign under petersburg.
    if (!this.staticsCoin?.features.includes(CoinFeature.EIP1559)) {
      common.setHardfork(optionalDeps.EthCommon.Hardfork.Petersburg);
    }
    const ethTx = TransactionFactory.fromSerializedData(toBuffer(addHexPrefix(serializedTxHex)), { common });
    const derivedSignableHex =
      ethTx instanceof FeeMarketEIP1559Transaction
        ? ethTx.getMessageToSign(false).toString('hex')
        : Buffer.from(RLP.encode(bufArrToArr((ethTx as LegacyTransaction).getMessageToSign(false)))).toString('hex');
    if (derivedSignableHex !== signableHex) {
      throw new InvalidTransactionError('signableHex is inconsistent with serializedTxHex: possible server tampering');
    }
  }

  /**
   * Decode-and-assert for the ERC-7984 shield approve leg (defense-in-depth).
   *
   * The approve is signed through the chain coin, whose generic checks never parse calldata.
   * WP builds the bytes server-side; re-parse them here so the client signs only
   * `approve(wrapper, amount)` on the pair's underlying ERC-20 with the amount from the intent.
   * Fails closed on any deviation.
   *
   * Scope: this runs when the declared type is `wrapApprove`, and {@link assertWrapperApproveIsDeclared} also
   * forces any approve whose spender is a registered wrapper through it. Deliberately NOT covered: an approve
   * of a registered underlying to a third-party spender under another declared type (tokenApproval, defiApprove,
   * customTx) is indistinguishable from a legitimate approval, so a server that relabels the intent of such a
   * tx still skips this check on signing paths that carry no caller txParams (pendingApproval re-sign).
   */
  private async verifyWrapApproveTransaction(
    params: VerifyEthTransactionOptions,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { txParams, txPrebuild } = params;
    if (!txPrebuild?.txHex) {
      throw new Error('missing txHex in txPrebuild');
    }
    const wrapParams = txParams.wrapParams;
    if (!wrapParams?.tokenName || !wrapParams.amount) {
      return throwRecipientMismatch('wrapApprove transaction requires wrapParams with tokenName and amount', []);
    }

    let wrapper: Erc7984Coin;
    try {
      const staticsCoin = coins.get(wrapParams.tokenName);
      if (!(staticsCoin instanceof Erc7984Coin) || !staticsCoin.underlyingErc20Address) {
        throw new Error('not an ERC-7984 pair');
      }
      wrapper = staticsCoin;
    } catch {
      return throwRecipientMismatch(
        `wrapApprove: '${wrapParams.tokenName}' is not a registered ERC-7984 shield pair`,
        []
      );
    }

    const txBuilder = this.getTransactionBuilder();
    txBuilder.from(txPrebuild.txHex);
    const txJson = (await txBuilder.build()).toJson();
    const mismatch = (message: string, address = txJson.to, amount = txJson.value): Promise<never> =>
      throwRecipientMismatch(message, [{ address: address || '', amount: amount || '' }]);

    if (!txJson.to || txJson.to.toLowerCase() !== wrapper.underlyingErc20Address) {
      await mismatch('wrapApprove transaction must target the underlying ERC-20 of the wrapper');
    }
    if (txJson.value !== undefined && String(txJson.value) !== '0') {
      await mismatch('wrapApprove transaction must not carry native value');
    }

    let decoded: { spender: string; amount: string };
    try {
      decoded = decodeApproveCalldata(txJson.data || '');
    } catch (e) {
      return mismatch(
        `wrapApprove transaction must use ERC-20 approve(address,uint256) calldata — ${(e as Error).message}`
      );
    }
    if (decoded.spender.toLowerCase() !== wrapper.contractAddress.toLowerCase()) {
      await mismatch('wrapApprove transaction spender does not match the wrapper contract', decoded.spender);
    }
    if (decoded.amount !== wrapParams.amount) {
      await mismatch('wrapApprove transaction amount does not match the requested amount', txJson.to, decoded.amount);
    }
  }

  /**
   * Content-based guard for the ERC-7984 shield approve leg, for txs NOT declared `wrapApprove`.
   *
   * On signing paths that carry no caller txParams (pendingApproval re-sign) the declared type is the
   * server-persisted `intent.intentType`, so a compromised or buggy WP could relabel a mutated
   * `approve(wrapper, amount)` as another type and skip `verifyWrapApproveTransaction`. So an
   * `approve(address,uint256)` sent to a registered ERC-7984 underlying whose spender is that pair's wrapper
   * MUST be declared `wrapApprove` (and so pass the spender/amount check).
   *
   * A tx is rejected only when ALL of these hold:
   *   1. the tx targets a registered ERC-7984 underlying (`to` is in `getErc7984WrappersByUnderlying()`);
   *   2. the calldata is `approve(address,uint256)` (selector match);
   *   3. the spender (first ABI word) is that underlying's wrapper;
   *   4. the declared type is not `wrapApprove` (enforced by the caller, which only invokes this method then).
   *
   * Scoped to wrapper-directed approvals only: approvals of the same token to any other spender, transfers,
   * and every other call are untouched. Known exceptions to "only the shield journey approves the wrapper":
   * a dApp (WalletConnect) approving the wrapper directly would be rejected here, and the unbuilt Phase-2
   * `approve(0)` allowance-reset leg must be declared `wrapApprove` (or get its own branch).
   *
   * On multisig wallets the approve is wrapped in sendMultiSig(underlying, 0, approve(...), ...), so the inner
   * target and calldata are evaluated instead of the outer ones.
   *
   * Parsing is best-effort: if the tx cannot be parsed by this coin's builder the check is skipped, so it can
   * never introduce a new failure for a tx that was verifiable before.
   */
  private async assertWrapperApproveIsDeclared(
    params: VerifyEthTransactionOptions,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { txPrebuild } = params;
    if (!txPrebuild?.txHex) {
      return;
    }
    const wrappersByUnderlying = getErc7984WrappersByUnderlying();
    if (wrappersByUnderlying.size === 0) {
      return;
    }

    // Cheap prefilter: calldata is serialized as literal bytes, so an approve can only be present if the
    // 4-byte selector appears in the hex. Nearly every other tx returns here without touching the builder.
    if (!txPrebuild.txHex.toLowerCase().includes(approveMethodId.slice(2).toLowerCase())) {
      return;
    }

    let txJson: { to?: string; data?: string; value?: string };
    try {
      const txBuilder = this.getTransactionBuilder();
      txBuilder.from(txPrebuild.txHex);
      txJson = (await txBuilder.build()).toJson();
    } catch {
      // Not parseable by this builder: leave it to the type-specific checks and the signer.
      return;
    }

    let target = txJson.to;
    let data = (txJson.data || '').toLowerCase();
    if (data.startsWith(sendMultisigMethodId.toLowerCase())) {
      try {
        const inner = decodeNativeTransferData(txJson.data || '');
        target = inner.to;
        data = inner.data.toLowerCase();
      } catch {
        // Not a decodable sendMultiSig call: leave it to the type-specific checks and the signer.
        return;
      }
    }
    const wrappers = target ? wrappersByUnderlying.get(target.toLowerCase()) : undefined;
    // Read the spender leniently (first ABI word after the selector) rather than via the strict decoder: an
    // ERC-20 ignores trailing bytes, so approve(wrapper, amount) + junk would otherwise slip past a strict parse.
    if (!wrappers || !data.startsWith(approveMethodId.toLowerCase()) || data.length < 10 + 64) {
      return;
    }
    const spender = `0x${data.slice(10 + 24, 10 + 64)}`;
    if (wrappers.has(spender)) {
      await throwRecipientMismatch('approve() of an ERC-7984 wrapper must be declared as a wrapApprove intent', [
        { address: spender, amount: txJson.value || '' },
      ]);
    }
  }

  /**
   * Report a check verifyTssTransaction could not complete. Only the intent type and the missing
   * check are logged: addresses, amounts and calldata are not.
   */
  protected warnTssVerificationIncomplete(intentType: string, reason: string): void {
    console.warn(`[tss verification] ${intentType}: ${reason}`);
  }

  /**
   * Extract the bare token symbol after the optional `chain:` prefix (lowercased).
   */
  private static bareTokenSymbol(name: string): string {
    const idx = name.indexOf(':');
    return (idx >= 0 ? name.slice(idx + 1) : name).toLowerCase();
  }

  /**
   * Extract a valid 20-byte hex EVM contract address from a statics coin, if present.
   */
  private static getHexContractAddress(coin: Readonly<StaticsBaseCoin> | undefined): string | undefined {
    if (!coin || !('contractAddress' in coin) || typeof coin.contractAddress !== 'string') {
      return undefined;
    }
    return /^0x[0-9a-fA-F]{40}$/.test(coin.contractAddress) ? coin.contractAddress.toLowerCase() : undefined;
  }

  /**
   * Look up a declared token or coin name strictly on the signing coin's network.
   *
   * Never returns a coin from a different network (e.g. Ethereum's bare `usdt` when signing on
   * Arbitrum). When a bare symbol is supplied on a chain whose tokens are prefixed (`arbeth:usdt`),
   * resolves `${networkPrefix}:${name}` on the signing network first so cross-network bare names
   * cannot shadow same-network tokens.
   */
  private resolveSameNetworkStaticsCoin(name: string): Readonly<StaticsBaseCoin> | undefined {
    const self = coins.getOrUndefined(this.getChain());
    const network = self?.network ?? this.staticsCoin?.network;
    if (!network) {
      return undefined;
    }

    const direct = coins.getOrUndefined(name);
    if (direct && direct.network === network) {
      return direct;
    }

    // Bare symbol (no `chain:` prefix): try qualifying with the signing coin's chain prefix on
    // the same network (e.g. bare `usdt` -> `arbeth:usdt` on Arbitrum, or `hteth:stgusd1` on Hoodi).
    if (!name.includes(':')) {
      const basePrefix = this.getBaseChain().split(':')[0];
      const candidates = new Set<string>();
      if (basePrefix) {
        candidates.add(`${basePrefix}:${name}`);
        candidates.add(`${basePrefix}:${name.toLowerCase()}`);
      }
      const selfChainPrefix = this.getChain().includes(':') ? this.getChain().split(':')[0] : undefined;
      if (selfChainPrefix) {
        candidates.add(`${selfChainPrefix}:${name}`);
        candidates.add(`${selfChainPrefix}:${name.toLowerCase()}`);
      }
      const chainId = 'chainId' in network && typeof network.chainId === 'number' ? network.chainId : undefined;
      const chainIdPrefix = chainId !== undefined ? coins.coinNameFromChainId(chainId) : undefined;
      if (chainIdPrefix) {
        candidates.add(`${chainIdPrefix}:${name}`);
        candidates.add(`${chainIdPrefix}:${name.toLowerCase()}`);
      }
      for (const candidate of candidates) {
        const prefixed = coins.getOrUndefined(candidate);
        if (prefixed && prefixed.network === network) {
          return prefixed;
        }
      }
    }

    return undefined;
  }

  /**
   * Resolve a declared token to its contract from local statics on the signing coin's network.
   * With no token name, a token coin declares itself and a base coin declares no asset (`isToken: false`).
   * When signing on a token coin, a declared token name must agree with the signing token.
   *
   * `mismatch` marks a *known* conflict (an explicitly empty name, a declaration that names the
   * signing chain's native asset, a different signing token, or a token that statics knows on another
   * network) as opposed to a token nobody has registered here. Callers must fail closed on
   * `mismatch`; only a genuinely unregistered token may still warn and continue.
   */
  private resolveTssToken(tokenName?: string): {
    isToken: boolean;
    contract?: string;
    confidential?: boolean;
    reason?: string;
    mismatch?: boolean;
  } {
    // An explicitly empty (or whitespace-only) name is a declaration, never an omission: it must not
    // fall back to the signing token.
    if (typeof tokenName === 'string' && tokenName.trim() === '') {
      return {
        isToken: true,
        mismatch: true,
        reason: 'declared tokenName is empty and cannot be resolved to a contract',
      };
    }
    // Token coins (e.g. `txdc:usdc`, `arbeth:usdt`) resolve through their own chain name.
    const self = coins.getOrUndefined(this.getChain());
    const network = self?.network ?? this.staticsCoin?.network;
    const selfIsToken = Boolean(self?.isToken);
    const declared = tokenName ?? (selfIsToken ? self!.name : undefined);
    if (!declared) {
      return { isToken: false };
    }
    const token = this.resolveSameNetworkStaticsCoin(declared);
    if (token && !token.isToken && token.network === network) {
      if (selfIsToken) {
        return {
          isToken: true,
          mismatch: true,
          reason: `declared token '${declared}' does not match signing token '${self!.name}'`,
        };
      }
      return { isToken: false }; // the chain's own native coin
    }
    const contract = AbstractEthLikeNewCoins.getHexContractAddress(token);
    if (!token || token.network !== network || !contract) {
      // A name statics knows only on another network is a known cross-network conflict, not an
      // unregistered token. Anything absent from statics stays a warning-only unknown.
      const offNetwork = token ? undefined : coins.getOrUndefined(declared);
      const mismatch = Boolean(offNetwork && offNetwork.network !== network);
      return {
        isToken: true,
        mismatch,
        reason: `token '${declared}' cannot be resolved to a contract on this network`,
      };
    }
    if (selfIsToken && self) {
      const selfContract = AbstractEthLikeNewCoins.getHexContractAddress(self);
      if (
        !selfContract ||
        selfContract !== contract ||
        AbstractEthLikeNewCoins.bareTokenSymbol(token.name) !== AbstractEthLikeNewCoins.bareTokenSymbol(self.name)
      ) {
        return {
          isToken: true,
          mismatch: true,
          reason: `declared token '${declared}' does not match signing token '${self.name}'`,
        };
      }
    }
    if (token instanceof Erc7984Coin) {
      return {
        isToken: true,
        contract,
        confidential: true,
        reason: `token '${declared}' is an ERC-7984 token`,
      };
    }
    return { isToken: true, contract };
  }

  /**
   * Decode raw serialized EVM transaction bytes directly via `EthTransactionData.fromSerialized`,
   * bypassing `TransactionBuilder.from()` / `.build()` reserialization so calldata bytes cannot be
   * altered or normalized before verification.
   */
  private decodeRawTssTxFields(txHex: string | undefined): {
    to: string;
    value: string;
    data: string;
    nonce: number;
  } {
    if (!txHex) {
      throw new Error('missing txHex in txPrebuild');
    }
    const common = AbstractEthLikeNewCoins.getCustomChainCommon(this.getChainId());
    if (!this.staticsCoin?.features.includes(CoinFeature.EIP1559)) {
      common.setHardfork(optionalDeps.EthCommon.Hardfork.Petersburg);
    }
    const txJson = EthTransactionData.fromSerialized(txHex, common).toJson();
    return {
      to: (txJson.to ?? '').toLowerCase(),
      value: txJson.value ?? '0',
      data: (txJson.data || '0x').toLowerCase(),
      nonce: txJson.nonce,
    };
  }

  /**
   * Verify a single-recipient payment: explicit calldata must match exactly; otherwise the bytes
   * must be a plain native send or a canonical ERC-20 transfer of the declared token.
   */
  private async verifyTssSinglePayment(
    txParams: EthTransactionParams,
    recipient: ITransactionRecipient,
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    // Resolve the declared asset first: a declared ERC-7984 payment must never bypass the
    // confidential-transfer checks by supplying caller-authored explicit calldata.
    const token = this.resolveTssToken(recipient.tokenName ?? txParams.tokenName);
    // A known conflict (declared token vs signing token / network, or an explicitly empty name) is a
    // mismatch, never a warning: warn-and-continue would verify the wrong contract.
    if (token.mismatch) {
      await throwRecipientMismatch(`payment token declaration is invalid: ${token.reason}`, [
        { address: recipient.address, amount: String(recipient.amount) },
      ]);
    }

    if (token.confidential) {
      // ERC-7984 confidential token payment: MUST call confidentialTransfer(address,bytes32,bytes)
      // on the declared token contract with zero native value and matching recipient.
      // Encrypted amount (handle + inputProof) cannot be decrypted client-side and stays a warning.
      // Decode the exact signed bytes rather than a builder rebuild so calldata cannot be altered.
      const raw = this.decodeRawTssTxFields(txHex);
      const confidentialMismatch = (message: string, address = raw.to, amount = raw.value): Promise<never> =>
        throwRecipientMismatch(message, [{ address, amount }]);
      const expectedSelector = confidentialTransferWithProofMethodId.toLowerCase();
      if (!raw.data.startsWith(expectedSelector)) {
        await confidentialMismatch('ERC-7984 payment calldata must use confidentialTransfer(address,bytes32,bytes)');
      }
      if (!isCanonicalTssCalldata(raw.data, confidentialTransferWithProofTypes)) {
        await confidentialMismatch('ERC-7984 confidentialTransfer calldata is not canonical');
      }
      const [innerRecipient, encryptedHandle, inputProof] = decodeTssCalldataArgs(
        raw.data,
        confidentialTransferWithProofTypes
      );
      const decodedRecipient = addHexPrefix(innerRecipient as string).toLowerCase();
      if (!recipient.address || decodedRecipient !== recipient.address.toLowerCase()) {
        await confidentialMismatch(
          'destination address does not match with the recipient address',
          decodedRecipient,
          raw.value
        );
      }
      if (!tssValuesEqual(raw.value, '0')) {
        await confidentialMismatch('ERC-7984 confidential transfer must not carry native value');
      }
      if (!token.contract || raw.to !== token.contract) {
        await confidentialMismatch('transaction is not sent to the declared token contract');
      }
      const handleBuf = encryptedHandle as Buffer;
      const proofBuf = inputProof as Buffer;
      if (!handleBuf || handleBuf.length !== 32 || handleBuf.every((b) => b === 0)) {
        await confidentialMismatch('ERC-7984 confidentialTransfer encryptedHandle is missing or empty');
      }
      if (!proofBuf || proofBuf.length === 0) {
        await confidentialMismatch('ERC-7984 confidentialTransfer inputProof is missing or empty');
      }
      this.warnTssVerificationIncomplete(
        'transfer',
        `${token.reason}: encrypted amount cannot be verified against declared plaintext amount`
      );
      return;
    }

    // Decode the signed bytes directly: the typed builder classifies calldata by selector and throws
    // `Unsupported transaction type` for selectors it maps to a type it cannot load (for example
    // WETH `withdraw(uint256)` shares 0x2e1a7d4d with staking withdraw).
    const { to, value, data } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    // Explicit dApp / WalletConnect calldata: the caller authorised exactly these bytes, including
    // any native value sent with them.
    if (!isEmptyTssCalldata(recipient.data)) {
      if (to !== recipient.address.toLowerCase()) {
        await mismatch('destination address does not match with the recipient address');
      }
      if (!tssValuesEqual(value, recipient.amount)) {
        await mismatch('the transaction amount in txPrebuild does not match the value given by client');
      }
      if (data !== addHexPrefix(recipient.data as string).toLowerCase()) {
        await mismatch('transaction calldata does not match the calldata given by client');
      }
      return;
    }

    if (isEmptyTssCalldata(data)) {
      if (token.isToken) {
        await mismatch('token payment carries no ERC-20 transfer calldata');
      }
      if (!tssValuesEqual(value, recipient.amount)) {
        await mismatch('the transaction amount in txPrebuild does not match the value given by client');
      }
      if (to !== recipient.address.toLowerCase()) {
        await mismatch('destination address does not match with the recipient address');
      }
      return;
    }

    const transferMethodId = tssMethodId('transfer', TSS_ERC20_TRANSFER_TYPES);
    if (!data.startsWith(transferMethodId)) {
      await mismatch('payment calldata is not a native send or an ERC-20 transfer(address,uint256)');
    }
    if (!isCanonicalTssCalldata(data, TSS_ERC20_TRANSFER_TYPES)) {
      await mismatch('ERC-20 transfer calldata is not canonical');
    }
    const [innerRecipient, innerAmount] = decodeTssCalldataArgs(data, TSS_ERC20_TRANSFER_TYPES);
    const decodedRecipient = addHexPrefix(innerRecipient as string).toLowerCase();
    const decodedAmount = (innerAmount as BN).toString(10);
    if (!tssValuesEqual(decodedAmount, recipient.amount)) {
      await mismatch(
        'the transaction amount in txPrebuild does not match the value given by client',
        decodedRecipient,
        decodedAmount
      );
    }
    if (decodedRecipient !== recipient.address.toLowerCase()) {
      await mismatch('destination address does not match with the recipient address', decodedRecipient, decodedAmount);
    }
    if (!tssValuesEqual(value, '0')) {
      await mismatch('token transfer must not carry native value');
    }
    if (token.contract) {
      if (to !== token.contract) {
        await mismatch('transaction is not sent to the declared token contract');
      }
    } else {
      // No declared token (historic behaviour: recipient and amount are still enforced above) or a
      // token statics cannot resolve: the contract being called is unverified, not mismatched.
      this.warnTssVerificationIncomplete(
        'transfer',
        `${token.reason ?? 'payment declares no token'}: the token contract was not verified`
      );
    }
  }

  /**
   * Verify a multi-recipient payment sent through the network batcher: `batch` for the native
   * asset (value = sum of amounts), `batchTransferFrom` for a token (value = 0).
   */
  private async verifyTssBatchPayment(
    txParams: EthTransactionParams,
    recipients: ITransactionRecipient[],
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { to, value, data } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    // A missing batcher is incomplete verification; it must not hide the comparisons below.
    const batcher = this.getNetwork()?.batcherContractAddress;
    if (!batcher) {
      this.warnTssVerificationIncomplete(
        'transfer',
        'no batcher contract is configured: the batch destination was not verified'
      );
    } else if (to !== batcher.toLowerCase()) {
      await mismatch('batch transaction is not sent to the network batcher contract');
    }

    const nativeMethodId = tssMethodId('batch', TSS_NATIVE_BATCH_TYPES);
    const tokenMethodId = tssMethodId('batchTransferFrom', TSS_TOKEN_BATCH_TYPES);
    const isNativeBatch = data.startsWith(nativeMethodId);
    if (!isNativeBatch && !data.startsWith(tokenMethodId)) {
      await mismatch(
        'batch payment calldata is not batch(address[],uint256[]) or batchTransferFrom(address,address[],uint256[])'
      );
    }
    const types = isNativeBatch ? TSS_NATIVE_BATCH_TYPES : TSS_TOKEN_BATCH_TYPES;
    if (!isCanonicalTssCalldata(data, types)) {
      await mismatch('batch calldata is not canonical');
    }
    const decoded = decodeTssCalldataArgs(data, types);
    const [addresses, amounts] = (isNativeBatch ? decoded : decoded.slice(1)) as [string[], BN[]];
    if (addresses.length !== recipients.length) {
      await mismatch(`batch calldata has ${addresses.length} recipients but the intent has ${recipients.length}`);
    }
    for (let i = 0; i < recipients.length; i++) {
      const address = addHexPrefix(addresses[i]).toLowerCase();
      const amount = amounts[i].toString(10);
      if (address !== recipients[i].address.toLowerCase() || !tssValuesEqual(amount, recipients[i].amount)) {
        await mismatch(`batch calldata entry ${i} does not match the intent recipient`, address, amount);
      }
    }

    // Each recipient declares its own asset; a batch moves exactly one.
    const tokens = recipients.map((recipient) => this.resolveTssToken(recipient.tokenName ?? txParams.tokenName));
    for (const token of tokens) {
      // A known conflict (declared token vs signing token / network, or an explicitly empty name) is
      // a mismatch, never a warning: warn-and-continue would verify the wrong contract.
      if (token.mismatch) {
        await mismatch(`batch payment token declaration is invalid: ${token.reason}`);
      }
    }
    if (isNativeBatch) {
      if (tokens.some((token) => token.isToken)) {
        await mismatch('token batch payment must use batchTransferFrom calldata');
      }
      const total = recipients.reduce((sum, recipient) => sum + BigInt(String(recipient.amount)), 0n);
      if (!tssValuesEqual(value, total.toString())) {
        await mismatch('batch transaction value does not match the sum of intent amounts');
      }
      return;
    }

    if (!tssValuesEqual(value, '0')) {
      await mismatch('token batch transaction must not carry native value');
    }
    const tokenContract = addHexPrefix(decoded[0] as string).toLowerCase();
    for (const token of tokens) {
      if (token.confidential) {
        // ERC-7984 confidential tokens have no batchTransferFrom surface; a batch intent naming one is a mismatch.
        await mismatch('ERC-7984 confidential tokens cannot be paid through a batch', tokenContract);
      }
      if (!token.contract) {
        this.warnTssVerificationIncomplete(
          'transfer',
          `${token.reason ?? 'batch recipient declares no token'}: the batch token contract was not verified`
        );
      } else if (token.contract !== tokenContract) {
        await mismatch('batchTransferFrom token contract does not match the declared token', tokenContract);
      }
    }
  }

  /**
   * Verify a `tokenApproval` TSS intent against raw transaction bytes (CECHO-2689).
   *
   * Expected shape (fail closed on any deviation):
   *   - `to` = contract address of the declared token on this network
   *   - `value` = 0
   *   - `data` = canonical `approve(address,uint256)` (`0x095ea7b3`)
   *   - `spender` = this network's configured `batcherContractAddress`
   *   - `amount` = `MAX_UINT256` (`2^256 - 1`)
   */
  private async verifyTssTokenApproval(
    txParams: EthTransactionParams,
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { to, value, data } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    const token = this.resolveTssToken(txParams.tokenName);
    if (!token.isToken || !token.contract) {
      await mismatch(
        token.reason
          ? `tokenApproval: ${token.reason}`
          : 'tokenApproval transaction requires a declared tokenName resolvable to a contract on this network'
      );
    }

    const configuredBatcher = this.getNetwork()?.batcherContractAddress;
    if (!configuredBatcher) {
      await mismatch('tokenApproval: no batcher contract is configured for this network');
    }
    // Unreachable when the mismatch above threw; an empty string can never equal a decoded address.
    const batcherSpender = configuredBatcher ?? '';

    if (to !== token.contract) {
      await mismatch('tokenApproval transaction is not sent to the declared token contract');
    }
    if (!tssValuesEqual(value, '0')) {
      await mismatch('tokenApproval transaction must not carry native value');
    }

    const expectedSelector = approveMethodId.toLowerCase();
    if (!data.startsWith(expectedSelector)) {
      await mismatch('tokenApproval transaction must use ERC-20 approve(address,uint256) calldata');
    }
    if (!isCanonicalTssCalldata(data, TSS_ERC20_APPROVE_TYPES)) {
      await mismatch('tokenApproval approve calldata is not canonical');
    }

    const [rawSpender, rawAmount] = decodeTssCalldataArgs(data, TSS_ERC20_APPROVE_TYPES);
    const decodedSpender = addHexPrefix(rawSpender as string).toLowerCase();
    const decodedAmount = (rawAmount as BN).toString(10);

    if (decodedSpender !== batcherSpender.toLowerCase()) {
      await mismatch(
        'tokenApproval transaction spender does not match the network batcher contract',
        decodedSpender,
        decodedAmount
      );
    }
    if (!tssValuesEqual(decodedAmount, MAX_UINT256.toString())) {
      await mismatch('tokenApproval transaction amount must be MAX_UINT256', decodedSpender, decodedAmount);
    }
  }

  /**
   * Verify a `fillNonce` TSS intent against raw serialized transaction bytes (CECHO-2690).
   *
   * Expected shape (fail closed on any deviation):
   *   - `to` = the declared receive address when one is present (caller `txParams.receiveAddress`, or
   *     the stored intent's `receiveAddress` propagated by `resolveEffectiveTxParams`), otherwise
   *     `wallet.coinSpecific().baseAddress`. Wallet Platform sends this 1 wei self-send to the
   *     declared receive address, so the declaration is the destination the signer authorised. The
   *     verifier cannot re-derive arbitrary receive addresses, so it binds `to` to the declaration
   *     byte-for-byte (case-insensitive) and rejects an empty or malformed one instead of silently
   *     falling back to the base address.
   *   - `data` = empty (`0x`)
   *   - `value` = `0` or `1` wei (production EVM TSS self-sends use `1` wei)
   *   - `nonce`, when declared by the caller or the stored intent, equals the signed transaction nonce
   */
  private async verifyTssFillNonce(
    txParams: EthTransactionParams,
    wallet: IWallet,
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { to, value, data, nonce } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    const declaredReceiveAddress = txParams.receiveAddress;
    let expectedDestination: string;
    if (declaredReceiveAddress !== undefined && declaredReceiveAddress !== null) {
      // A declared receive address is the recipient the caller authorised: bind to it exactly, and
      // reject an empty or malformed declaration rather than falling back to the base address.
      const normalizedReceiveAddress = String(declaredReceiveAddress).trim().toLowerCase();
      if (!/^0x[0-9a-f]{40}$/.test(normalizedReceiveAddress)) {
        await mismatch(`fillNonce declared receiveAddress is not a valid EVM address: '${declaredReceiveAddress}'`);
        return;
      }
      expectedDestination = normalizedReceiveAddress;
    } else {
      const baseAddress = wallet.coinSpecific()?.baseAddress;
      if (!baseAddress) {
        await mismatch('fillNonce transaction requires a wallet base address to verify against');
        return;
      }
      expectedDestination = baseAddress.toLowerCase();
    }
    if (!to || to !== expectedDestination) {
      await mismatch(
        declaredReceiveAddress !== undefined && declaredReceiveAddress !== null
          ? 'fillNonce transaction destination does not match the declared receive address'
          : 'fillNonce transaction destination does not match wallet base address'
      );
    }
    if (!isEmptyTssCalldata(data)) {
      await mismatch('fillNonce transaction must not carry calldata');
    }
    if (!tssValuesEqual(value, '0') && !tssValuesEqual(value, '1')) {
      await mismatch('fillNonce transaction value must be 0 or 1 wei');
    }
    if (txParams.nonce !== undefined && txParams.nonce !== null) {
      const declaredNonce = String(txParams.nonce).trim();
      if (!TSS_NON_NEGATIVE_INT_RE.test(declaredNonce)) {
        await mismatch(`fillNonce declared nonce must be a non-negative integer, got '${txParams.nonce}'`);
      }
      if (!tssValuesEqual(declaredNonce, nonce)) {
        await mismatch(`fillNonce transaction nonce ${nonce} does not match the declared nonce ${declaredNonce}`);
      }
    }
  }

  /**
   * Verify a `transferToken` / `transfertoken` TSS intent against raw serialized transaction bytes (CECHO-2690).
   *
   * - ERC-721 / ERC-1155 NFT transfers stay warning-only for tokenId/quantity semantics, but only for
   *   a positively classified NFT (declared `tokenType` or a statics NFT coin): canonical NFT calldata
   *   for the declared standard, the declared contract, `from == wallet base address`, zero native
   *   value, and the decoded recipient are all enforced before the warning is emitted.
   * - ERC-20 transfers fail closed on recipient, amount, declared token contract, canonical
   *   `transfer(address,uint256)` calldata, and `value == 0`. The contract is the `@bitgo/statics`
   *   entry for a registered token, or — for a token statics cannot resolve on this network (newer
   *   than the bundled statics, or registered only through coinFactory/AMS on Wallet Platform) — the
   *   intent's declared 20-byte `tokenContractAddress`, with a warn that statics could not confirm it.
   *   A known conflict (`resolveTssToken` mismatch) and a declaration with no concrete contract stay
   *   fail-closed.
   * - Coordinates amount semantics with COINS-2263 (`BitGo/bitgo-microservices#64621`):
   *   when `tokenData.tokenQuantity` is present, it is the authoritative ERC-20 quantity, and
   *   `recipient.amount` must be either the canonical `'0'` placeholder or equal to `tokenQuantity`.
   */
  private async verifyTssTransferToken(
    txParams: EthTransactionParams,
    wallet: IWallet,
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const recipients = txParams.recipients ?? [];
    if (recipients.length !== 1) {
      await throwRecipientMismatch(
        `transferToken transaction must declare a single recipient, got ${recipients.length}`,
        []
      );
    }

    const recipient = recipients[0];
    const { to, value, data } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    const tokenData = recipient.tokenData;
    const tokenType = tokenData?.tokenType ? String(tokenData.tokenType).toUpperCase() : undefined;
    const selfCoin = coins.getOrUndefined(this.getChain());
    const network = selfCoin?.network ?? this.getNetwork();
    const declaredContract = tokenData?.tokenContractAddress ?? recipient.tokenAddress;
    const declaredTokenName = tokenData?.tokenName ?? recipient.tokenName ?? txParams.tokenName;
    // An explicitly empty (or whitespace-only) tokenName is a declaration, never an omission: it must
    // not fall back to the signing token or a contract-derived token.
    if (typeof declaredTokenName === 'string' && declaredTokenName.trim() === '') {
      await mismatch('transferToken declared tokenName is empty');
    }
    // Resolve declared token identities strictly on the signing coin's network so a bare symbol
    // (e.g. 'usdt' on Arbitrum) resolves to the same-network token ('arbeth:usdt'), never to a
    // token on another chain (e.g. Ethereum 'usdt').
    // `getToken` matches only the network *type* and coin family, so a contract registered on a
    // different network of the same type (e.g. Hoodi's `terc721:bitgoerc721` while signing on
    // another testnet) would come back as a foreign statics entry: require exact network identity.
    const declaredNameCoin = declaredTokenName ? this.resolveSameNetworkStaticsCoin(declaredTokenName) : undefined;
    const declaredContractCandidate =
      declaredContract && network ? getToken(declaredContract, network, this.getFamily()) : undefined;
    const declaredContractCoin =
      declaredContractCandidate && declaredContractCandidate.network === network
        ? declaredContractCandidate
        : undefined;
    // Positive NFT classification only: the declared tokenType, or a declared token name / contract
    // that resolves on this network in @bitgo/statics to a registered ERC-721 / ERC-1155 coin.
    // "Not a registered ERC-20" is NOT classification — otherwise any unregistered contract would
    // skip verification.
    let declaredNftStandard: 'ERC721' | 'ERC1155' | undefined;
    const selfIsNft = isRegisteredNftEvmToken(selfCoin);
    const declaredNftCoin = [
      declaredNameCoin,
      declaredContractCoin,
      !declaredTokenName && selfIsNft ? selfCoin : undefined,
    ].find(isRegisteredNftEvmToken);
    if (tokenType === 'ERC721' || tokenType === 'ERC1155') {
      declaredNftStandard = tokenType;
    } else if (declaredNftCoin) {
      declaredNftStandard = declaredNftCoin.asset === UnderlyingAsset.ERC1155 ? 'ERC1155' : 'ERC721';
    }
    const erc721Safe3Selector = tssMethodId('safeTransferFrom', TSS_ERC721_SAFE_TRANSFER_3_TYPES);
    const erc721Safe4Selector = tssMethodId('safeTransferFrom', TSS_ERC721_SAFE_TRANSFER_4_TYPES);
    const erc1155SafeSelector = tssMethodId('safeTransferFrom', TSS_ERC1155_SAFE_TRANSFER_TYPES);
    const erc721TransferFromSelector = tssMethodId('transferFrom', TSS_ERC721_SAFE_TRANSFER_3_TYPES);
    const isHederaEvm = this.getFamily() === 'hbarevm';
    const targetCoin = to && network ? getToken(to, network, this.getFamily()) : undefined;
    const targetIsRegisteredErc20 =
      !!targetCoin && targetCoin.network === network && isRegisteredFungibleEvmToken(targetCoin);

    // Canonical NFT transfer calldata for the declared standard, or `undefined` when the calldata is
    // not an NFT transfer of that standard. ERC-20 transferFrom(address,address,uint256) shares the
    // 3-argument selector, so it is only admitted on Hedera EVM (HTS NFTs), never against a
    // registered ERC-20 contract and never for a declared ERC-1155.
    const nftCalldataTypesFor = (standard: 'ERC721' | 'ERC1155'): string[] | undefined => {
      if (standard === 'ERC1155') {
        return data.startsWith(erc1155SafeSelector) && isCanonicalTssCalldata(data, TSS_ERC1155_SAFE_TRANSFER_TYPES)
          ? TSS_ERC1155_SAFE_TRANSFER_TYPES
          : undefined;
      }
      if (data.startsWith(erc721Safe3Selector) && isCanonicalTssCalldata(data, TSS_ERC721_SAFE_TRANSFER_3_TYPES)) {
        return TSS_ERC721_SAFE_TRANSFER_3_TYPES;
      }
      if (data.startsWith(erc721Safe4Selector) && isCanonicalTssCalldata(data, TSS_ERC721_SAFE_TRANSFER_4_TYPES)) {
        return TSS_ERC721_SAFE_TRANSFER_4_TYPES;
      }
      if (
        isHederaEvm &&
        !targetIsRegisteredErc20 &&
        data.startsWith(erc721TransferFromSelector) &&
        isCanonicalTssCalldata(data, TSS_ERC721_SAFE_TRANSFER_3_TYPES)
      ) {
        return TSS_ERC721_SAFE_TRANSFER_3_TYPES;
      }
      return undefined;
    };

    // NFT transferToken (ERC-721 / ERC-1155): the tokenId/quantity semantics stay warning-only until
    // a dedicated NFT verifier lands, but nothing else is relaxed. Canonical NFT calldata, the
    // declared contract, `from == wallet base address`, zero native value, and the decoded recipient
    // are all enforced so a compromised server cannot smuggle an ERC-20 transfer/approve, native
    // value, a different sender, or a different destination under an NFT label.
    //
    // Threat model: for contracts that are not in `@bitgo/statics`, `tokenType` and
    // `tokenContractAddress` are intent/server-declared, so "declared an NFT" is not proof that the
    // target really is an ERC-721/ERC-1155 — for unregistered contracts the NFT classification is
    // server-declared. Canonical calldata constrains the *encoding* of the call, not the behavior of
    // the contract it targets: `to` must be the declared or registered 20-byte contract on this
    // network, arg 0 (`from`) must be the wallet's own base address, arg 1 (`to`) must be the
    // declared recipient, and `value` must be 0 — but a target that does not implement the declared
    // standard may still treat those arguments however it likes. tokenId/quantity are not verified
    // semantically, and for the 4-argument ERC-721 form the trailing `bytes` argument is only checked
    // for canonical ABI shape; its contents are not semantically checked. This is an
    // encoding-and-recipient constraint, not a guarantee about the transfer the target performs.
    if (declaredNftStandard) {
      const nftCalldataTypes = nftCalldataTypesFor(declaredNftStandard);
      if (!nftCalldataTypes) {
        return await mismatch('NFT transferToken calldata must be a canonical NFT safeTransferFrom call');
      }
      // Require a concrete, same-network 20-byte contract address (either declared on the intent or
      // from a same-network statics NFT coin) and bind `to` to it before emitting a warn-only pass.
      // Generic placeholder NFT entries (e.g. `0xerc721:token`) have non-hex contracts and do not
      // satisfy this requirement on their own.
      const resolvedStaticsNftContract = AbstractEthLikeNewCoins.getHexContractAddress(declaredNftCoin);
      const normalizedDeclaredContract =
        declaredContract && /^0x[0-9a-fA-F]{40}$/.test(declaredContract) ? declaredContract.toLowerCase() : undefined;
      if (declaredContract && !normalizedDeclaredContract) {
        await mismatch('NFT transferToken declared contract address is invalid');
      }
      // If the intent declared a tokenName that resolves on a DIFFERENT network in statics (e.g.
      // `erc721:witch` on Ethereum while signing on Hoodi), fail closed even if a contract was also
      // supplied, so cross-network NFT names are never accepted.
      const globalNamedCoin = declaredTokenName ? coins.getOrUndefined(declaredTokenName) : undefined;
      if (declaredTokenName && globalNamedCoin && globalNamedCoin.network !== network && !declaredNameCoin) {
        await mismatch(`NFT transferToken declared token '${declaredTokenName}' does not belong to this network`);
      }
      if (declaredTokenName && !declaredNameCoin && !normalizedDeclaredContract) {
        await mismatch(
          `NFT transferToken declared token '${declaredTokenName}' cannot be resolved to a contract on this network`
        );
      }
      if (
        normalizedDeclaredContract &&
        resolvedStaticsNftContract &&
        normalizedDeclaredContract !== resolvedStaticsNftContract
      ) {
        await mismatch('NFT transferToken declared tokenContractAddress does not match the registered NFT contract');
      }
      const expectedNftContract = normalizedDeclaredContract ?? resolvedStaticsNftContract;
      if (!expectedNftContract) {
        return await mismatch('NFT transferToken requires a declared or registered same-network contract address');
      }
      if (to !== expectedNftContract) {
        await mismatch('NFT transferToken transaction is not sent to the declared contract');
      }
      if (!tssValuesEqual(value, '0')) {
        await mismatch('NFT transferToken transaction must not carry native value');
      }
      const [decodedNftFrom, decodedNftRecipient] = decodeTssCalldataArgs(data, nftCalldataTypes);
      // Bind arg 0 (`from`) to the wallet's own base address: a canonical `safeTransferFrom` /
      // `transferFrom` of someone else's token must never pass as this wallet's NFT transfer.
      // `coinSpecific().baseAddress` is the same wallet metadata the consolidation and fillNonce
      // verifiers trust, not caller txParams.
      const nftBaseAddress = wallet.coinSpecific()?.baseAddress;
      if (!nftBaseAddress) {
        await mismatch('NFT transferToken requires a wallet base address to bind the sender');
        return;
      }
      const decodedNftFromAddress = addHexPrefix(decodedNftFrom as string).toLowerCase();
      if (decodedNftFromAddress !== nftBaseAddress.toLowerCase()) {
        await mismatch('NFT transferToken sender does not match wallet base address', decodedNftFromAddress);
      }
      const decodedNftTo = addHexPrefix(decodedNftRecipient as string).toLowerCase();
      if (!recipient.address || decodedNftTo !== recipient.address.toLowerCase()) {
        await mismatch('NFT transferToken destination address does not match the recipient address', decodedNftTo);
      }
      this.warnTssVerificationIncomplete(
        'transferToken',
        `NFT token transfer (${declaredNftStandard}) verification is not implemented: only tokenId/quantity ` +
          'semantics were skipped; calldata shape, contract, sender, recipient, and zero native value were verified'
      );
      return;
    }
    if (tokenType && tokenType !== 'ERC20') {
      await mismatch(`transferToken unsupported tokenType '${tokenData?.tokenType}'`);
    }

    // Resolve authoritative ERC-20 amount (coordinated with COINS-2263):
    // - If tokenData.tokenQuantity is present, it must be a non-negative integer, and
    //   recipient.amount must be either the canonical '0' placeholder (or empty/undefined) or
    //   equal to tokenQuantity (prevents amount.value vs tokenQuantity spoofing).
    // - Otherwise fall back to recipient.amount (e.g. stored-intent path where resolveEffectiveTxParams
    //   did not forward tokenData, or direct callers supplying only amount).
    let expectedAmount: string;
    if (tokenData?.tokenQuantity !== undefined && tokenData?.tokenQuantity !== null) {
      const rawQty = String(tokenData.tokenQuantity).trim();
      if (!TSS_NON_NEGATIVE_INT_RE.test(rawQty)) {
        await mismatch(`transferToken tokenQuantity must be a non-negative integer, got '${tokenData.tokenQuantity}'`);
      }
      const trimmedAmount =
        recipient.amount === undefined || recipient.amount === null ? '' : String(recipient.amount).trim();
      if (trimmedAmount !== '') {
        if (!TSS_NON_NEGATIVE_INT_RE.test(trimmedAmount)) {
          await mismatch(`transferToken amount must be a non-negative integer, got '${recipient.amount}'`);
        }
        if (!tssValuesEqual(trimmedAmount, '0') && !tssValuesEqual(trimmedAmount, rawQty)) {
          await mismatch('transferToken amount does not match tokenData.tokenQuantity');
        }
      }
      expectedAmount = rawQty;
    } else {
      const rawAmount =
        recipient.amount === undefined || recipient.amount === null ? '' : String(recipient.amount).trim();
      if (!TSS_NON_NEGATIVE_INT_RE.test(rawAmount)) {
        await mismatch('transferToken requires a valid non-negative integer amount');
      }
      expectedAmount = rawAmount;
    }

    // Resolve declared ERC-20 token contract from @bitgo/statics on the signing coin's network
    // (fail closed if missing, cross-network, or unresolvable).
    // - If a tokenName is declared, it MUST resolve on this network (e.g. `usdt` -> `arbeth:usdt`
    //   on Arbitrum) and, when signing on a token-scoped wallet, must agree with the signing token.
    //   Never silently fall back to the signing token when the declared name fails to resolve or
    //   names a different token/network.
    // - If no tokenName is declared, resolve via declaredContractCoin on this network, or fall back
    //   to the signing token coin itself (when signing on a token wallet).
    let tokenLookup: string | undefined;
    if (declaredTokenName) {
      tokenLookup = declaredTokenName;
    } else if (declaredContractCoin) {
      tokenLookup = declaredContractCoin.name;
    }
    const token = this.resolveTssToken(tokenLookup);
    // A token statics cannot resolve on this network is a warning, not a conflict: tokens newer than
    // the bundled statics, and tokens registered only through coinFactory/AMS on Wallet Platform,
    // never enter the static `coins` map. When the intent declares a concrete 20-byte contract,
    // bind `to` and every ERC-20 check to that declaration and warn (mirroring the single-payment
    // path), instead of failing a transfer that the base branch warned-and-signed. A known conflict
    // (`mismatch`: cross-network name, different signing token, empty name), a confidential token,
    // and a declaration with no concrete contract address stay fail-closed.
    const normalizedDeclaredContract =
      declaredContract && /^0x[0-9a-fA-F]{40}$/.test(declaredContract) ? declaredContract.toLowerCase() : undefined;
    let expectedTokenContract: string;
    let unregisteredToken = false;
    if (token.isToken && token.contract && !token.confidential) {
      if (declaredContract && declaredContract.toLowerCase() !== token.contract) {
        await mismatch('transferToken declared tokenContractAddress does not match the registered token contract');
      }
      expectedTokenContract = token.contract;
    } else if (!token.mismatch && !token.confidential && normalizedDeclaredContract) {
      expectedTokenContract = normalizedDeclaredContract;
      unregisteredToken = true;
    } else {
      await mismatch(
        token.reason
          ? `transferToken: ${token.reason}`
          : 'transferToken requires a declared ERC-20 token resolvable to a contract on this network'
      );
      return;
    }
    if (to !== expectedTokenContract) {
      await mismatch('transferToken transaction is not sent to the declared token contract');
    }
    if (!tssValuesEqual(value, '0')) {
      await mismatch('transferToken transaction must not carry native value');
    }

    const transferSelector = tssMethodId('transfer', TSS_ERC20_TRANSFER_TYPES);
    if (!data.startsWith(transferSelector)) {
      await mismatch('transferToken calldata must use ERC-20 transfer(address,uint256)');
    }
    if (!isCanonicalTssCalldata(data, TSS_ERC20_TRANSFER_TYPES)) {
      await mismatch('transferToken ERC-20 transfer calldata is not canonical');
    }

    const [rawRecipient, rawAmount] = decodeTssCalldataArgs(data, TSS_ERC20_TRANSFER_TYPES);
    const decodedRecipient = addHexPrefix(rawRecipient as string).toLowerCase();
    const decodedAmount = (rawAmount as BN).toString(10);

    if (!recipient.address || decodedRecipient !== recipient.address.toLowerCase()) {
      await mismatch(
        'transferToken destination address does not match the recipient address',
        decodedRecipient,
        decodedAmount
      );
    }
    if (!tssValuesEqual(decodedAmount, expectedAmount)) {
      await mismatch(
        'transferToken amount in txPrebuild does not match the declared token amount',
        decodedRecipient,
        decodedAmount
      );
    }

    if (unregisteredToken) {
      this.warnTssVerificationIncomplete(
        'transferToken',
        `${token.reason ?? 'the declared token is not registered in @bitgo/statics on this network'}: the ` +
          'contract, transfer calldata, recipient, amount, and zero native value were checked against the ' +
          'declared tokenContractAddress, which statics could not confirm'
      );
    }
  }

  /**
   * Verify a `bridgeFunds` TSS intent against raw serialized transaction bytes (CECHO-2690).
   *
   * Only HyperEVM (`hypeevm` / `thypeevm`, family `hypeevm`) supports `bridgeFunds` on EVM:
   *   - `to` = HyperCore CoreWriter precompile (`0x3333...3333`)
   *   - `value` = `0`
   *   - `data` = canonical `sendRawAction(bytes)` (`0x17938e13`) where the payload is:
   *       `0x01` (version 1) || `0x000006` (actionId 6) || canonical ABI `(address, uint64, uint64)`
   *   - `destination` = coin's `systemAddress` from `@bitgo/statics`
   *   - `tokenId` = coin's `tokenId` from `@bitgo/statics` (`150` mainnet / `1105` testnet)
   *   - `amount` = `BigInt(declaredAmount.value) / 10^10` (18-decimal wei truncated to 8-decimal HyperCore units,
   *     mirroring WP's `convertFrom18To8Decimals`); sub-unit dust truncates away and is accepted, while a
   *     result of 0 (nothing would bridge) and anything above `uint64` (cannot be encoded) are rejected
   *   - `declaredAmount` comes from `txParams.intentAmount`, or the stored-intent `txParams.amount`
   *     shape that `resolveEffectiveTxParams` propagates — never from calldata
   *
   * All other EVM chains reject `bridgeFunds` outright.
   */
  private async verifyTssBridgeFunds(
    txParams: EthTransactionParams,
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { to, value, data } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    if (this.getFamily() !== 'hypeevm') {
      await mismatch(`bridgeFunds is not supported on EVM coin '${this.getChain()}'`);
    }
    if (txParams.recipients && txParams.recipients.length > 0) {
      await mismatch('bridgeFunds transaction must not declare recipients');
    }
    const rawAmount =
      txParams.intentAmount ??
      (typeof txParams.amount === 'object' && txParams.amount !== null ? txParams.amount : undefined);
    if (!rawAmount || typeof rawAmount.value !== 'string' || typeof rawAmount.symbol !== 'string') {
      await mismatch('bridgeFunds transaction requires a declared amount ({ value, symbol }) to verify against');
      return;
    }
    if (!TSS_NON_NEGATIVE_INT_RE.test(rawAmount.value.trim())) {
      await mismatch(`bridgeFunds declared amount must be a non-negative integer, got '${rawAmount.value}'`);
    }
    if (rawAmount.symbol.toLowerCase() !== this.getChain().toLowerCase()) {
      await mismatch(`bridgeFunds declared symbol '${rawAmount.symbol}' does not match chain '${this.getChain()}'`);
    }

    const staticCoin: unknown = coins.getOrUndefined(this.getChain()) ?? this.staticsCoin;
    const expectedTokenId =
      staticCoin && typeof staticCoin === 'object' && 'tokenId' in staticCoin && typeof staticCoin.tokenId === 'number'
        ? staticCoin.tokenId
        : undefined;
    const expectedSystemAddress =
      staticCoin &&
      typeof staticCoin === 'object' &&
      'systemAddress' in staticCoin &&
      typeof staticCoin.systemAddress === 'string' &&
      /^0x[0-9a-fA-F]{40}$/.test(staticCoin.systemAddress)
        ? staticCoin.systemAddress.toLowerCase()
        : undefined;
    if (expectedTokenId === undefined || expectedSystemAddress === undefined) {
      await mismatch(`bridgeFunds: missing HyperEVM bridge configuration in statics for '${this.getChain()}'`);
      return;
    }
    if (to !== HYPEEVM_CORE_WRITER_CONTRACT) {
      await mismatch('bridgeFunds transaction is not sent to the HyperEVM CoreWriter contract');
    }
    if (!tssValuesEqual(value, '0')) {
      await mismatch('bridgeFunds transaction must not carry native value');
    }

    const sendRawActionSelector = tssMethodId('sendRawAction', TSS_BRIDGE_SEND_RAW_ACTION_TYPES);
    if (!data.startsWith(sendRawActionSelector)) {
      await mismatch('bridgeFunds calldata must use sendRawAction(bytes)');
    }
    if (!isCanonicalTssCalldata(data, TSS_BRIDGE_SEND_RAW_ACTION_TYPES)) {
      await mismatch('bridgeFunds sendRawAction calldata is not canonical');
    }

    const [rawPayload] = decodeTssCalldataArgs(data, TSS_BRIDGE_SEND_RAW_ACTION_TYPES);
    const bridgePayload = rawPayload as Buffer;
    // Payload = 1 byte version (0x01) + 3 bytes actionId (0x000006) + 3 * 32-byte ABI words = 100 bytes exact
    if (!Buffer.isBuffer(bridgePayload) || bridgePayload.length !== 100) {
      await mismatch('bridgeFunds payload has invalid length');
    }
    if (!bridgePayload.subarray(0, 4).equals(HYPEEVM_BRIDGE_ACTION_HEADER)) {
      await mismatch('bridgeFunds payload header must be version 1 and actionId 6');
    }

    const innerArgs = bridgePayload.subarray(4);
    let decodedInner: TssDecodedArg[];
    try {
      decodedInner = getRawDecoded(TSS_HYPEEVM_BRIDGE_ARGS_TYPES, innerArgs);
      const reencodedInner = optionalDeps.ethAbi.rawEncode(
        TSS_HYPEEVM_BRIDGE_ARGS_TYPES,
        decodedInner.map(toTssEncodable)
      );
      if (!reencodedInner.equals(innerArgs)) {
        await mismatch('bridgeFunds inner bridge arguments are not canonical');
      }
    } catch (e) {
      if (e instanceof TxIntentMismatchRecipientError) {
        throw e;
      }
      await mismatch('bridgeFunds inner bridge arguments could not be decoded');
      return;
    }

    const [rawDestination, rawTokenId, rawScaledAmount] = decodedInner;
    const decodedDestination = addHexPrefix(rawDestination as string).toLowerCase();
    const decodedTokenId = (rawTokenId as BN).toString(10);
    const decodedScaledAmount = (rawScaledAmount as BN).toString(10);

    if (decodedDestination !== expectedSystemAddress) {
      await mismatch(
        'bridgeFunds destination does not match the HyperEVM system address',
        decodedDestination,
        decodedScaledAmount
      );
    }
    if (!tssValuesEqual(decodedTokenId, expectedTokenId.toString())) {
      await mismatch('bridgeFunds tokenId does not match the HyperEVM chain configuration', decodedDestination);
    }

    // HyperCore amounts are 8-decimal uint64 units, so the declared 18-decimal wei amount is
    // truncated — not rounded — exactly like WP's `convertFrom18To8Decimals`
    // (bitgo-microservices: packages/wallet-platform/app/controllers/api/v2/coins/hypeevm/utils.ts:145,
    // which carries an `@obligation` to use integer division so the encoded amount matches the
    // intent). A partial sub-unit remainder is therefore legitimate production behavior and must NOT
    // be rejected.
    // Only a declared amount that truncates to 0 is refused: it would bridge nothing while
    // consuming the intent, so it cannot be what the caller meant. The upper bound is the payload's
    // own uint64 limit — a larger amount cannot be carried by the calldata at all.
    const expectedScaledAmount = BigInt(rawAmount.value.trim()) / HYPEEVM_BRIDGE_DECIMAL_DIVISOR;
    if (expectedScaledAmount <= 0n) {
      await mismatch(
        `bridgeFunds declared amount must be at least one HyperCore unit (${HYPEEVM_BRIDGE_DECIMAL_DIVISOR} wei)`,
        decodedDestination,
        rawAmount.value
      );
    }
    if (expectedScaledAmount > UINT64_MAX) {
      await mismatch(
        'bridgeFunds declared amount exceeds the HyperCore uint64 limit',
        decodedDestination,
        expectedScaledAmount.toString()
      );
    }
    if (!tssValuesEqual(decodedScaledAmount, expectedScaledAmount.toString())) {
      await mismatch(
        'bridgeFunds scaled amount does not match the declared amount',
        decodedDestination,
        decodedScaledAmount
      );
    }
  }

  /**
   * Verify a `contractCall` / `customTx` (including kebab-case aliases) intent against the decoded
   * transaction. Fails closed unless exactly one recipient is declared and decoded `to`, `value`
   * (default 0) and `data` match the declared address, amount and calldata exactly.
   */
  private async verifyTssContractCall(
    txType: string,
    recipients: ITransactionRecipient[],
    txHex: string | undefined,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    if (recipients.length === 0) {
      await throwRecipientMismatch(`${txType} transaction requires a declared recipient to verify against`, []);
    }
    if (recipients.length > 1) {
      await throwRecipientMismatch(
        `${txType} transaction must declare a single recipient, got ${recipients.length}`,
        []
      );
    }

    const recipient = recipients[0];
    const { to, value, data } = this.decodeRawTssTxFields(txHex);
    const mismatch = (message: string, address = to, amount = value): Promise<never> =>
      throwRecipientMismatch(message, [{ address, amount }]);

    if (!recipient.address || to !== recipient.address.toLowerCase()) {
      await mismatch('destination address does not match with the recipient address');
    }
    const expectedAmount =
      recipient.amount === undefined || recipient.amount === null || recipient.amount === '' ? '0' : recipient.amount;
    if (!tssValuesEqual(value, expectedAmount)) {
      await mismatch('the transaction amount in txPrebuild does not match the value given by client');
    }
    const expectedData = isEmptyTssCalldata(recipient.data)
      ? '0x'
      : addHexPrefix(recipient.data as string).toLowerCase();
    if (data !== expectedData) {
      await mismatch('transaction calldata does not match the calldata given by client');
    }
  }

  /**
   * @param {VerifyEthTransactionOptions} params
   * @param {TransactionParams} params.txParams - params object passed to send
   * @param {TransactionPrebuild} params.txPrebuild - prebuild object returned by server
   * @param {Wallet} params.wallet - Wallet object to obtain keys to verify against
   * @returns {boolean}
   * @throws {TxIntentMismatchRecipientError} if transaction recipients don't match user intent
   */
  async verifyTssTransaction(params: VerifyEthTransactionOptions): Promise<boolean> {
    const { txParams, txPrebuild, wallet } = params;

    // Helper to throw TxIntentMismatchRecipientError with recipient details
    const throwRecipientMismatch = async (message: string, mismatchedRecipients: Recipient[]): Promise<never> => {
      const txExplanation = await this.getTxExplanation(txPrebuild);
      throw new TxIntentMismatchRecipientError(
        message,
        undefined,
        [txParams],
        txPrebuild?.txHex,
        mismatchedRecipients,
        txExplanation
      );
    };

    // One predicate for both the missing-params guard and the consolidation trigger so an empty
    // nested `prebuildTx.consolidateId` cannot mask a valid top-level `txPrebuild.consolidateId`.
    const hasConsolidateId = Boolean(txParams?.prebuildTx?.consolidateId || txPrebuild?.consolidateId);

    // A caller hint that the prebuild is a sweep to this wallet's base address. Computed here, with
    // the same truthiness the consolidation trigger has always used, so the generic missing-params
    // guard and the sweep trigger cannot disagree about whether the caller asked for a sweep.
    const consolidationFlagged = !!params.verification?.consolidationToBaseAddress;

    if (
      !txParams?.recipients &&
      !(
        hasConsolidateId ||
        txParams.stakingRequestId ||
        txParams.prebuildTx?.stakingRequestId ||
        (txParams.type && NO_RECIPIENT_TX_TYPES.has(txParams.type)) ||
        // The kebab-case aliases of contractCall/customTx are not in NO_RECIPIENT_TX_TYPES, but they
        // are verified fail-closed below, so they must not trip this generic guard either.
        (txParams.type && TSS_CONTRACT_CALL_INTENT_TYPES.has(txParams.type)) ||
        // A token consolidation may be persisted in kebab-case, which is also absent from
        // NO_RECIPIENT_TX_TYPES; both spellings are verified below.
        (txParams.type && TSS_CONSOLIDATION_INTENT_TYPES.has(txParams.type)) ||
        // A legitimate sweep declares no recipients and needs no type, so `txParams` may be empty
        // apart from the caller's `consolidationToBaseAddress` hint. Only a genuinely omitted type
        // qualifies: a malformed (`null`, `''`, `123`) type must still trip this guard and fail closed.
        (consolidationFlagged && txParams?.type === undefined)
      )
    ) {
      throw new Error('missing txParams');
    }
    if (!wallet || !txPrebuild) {
      throw new Error('missing params');
    }

    if (txParams.hop && txParams.recipients && txParams.recipients.length > 1) {
      throw new Error('tx cannot be both a batch and hop transaction');
    }

    // Stored tx requests persist a payment as `payment`; callers declare it as `transfer`.
    // Token consolidations may also be persisted in kebab-case (`consolidate-token`).
    //
    // A type that is present but not a non-blank string (`''`, `'   '`, `null`, a number) is a
    // malformed declaration, not an omitted one. It must fail closed instead of being collapsed
    // into "no type": otherwise `type: ''` plus a consolidateId would be silently reinterpreted as
    // a consolidation sweep, and a padded `' transfer '` would dodge the transfer verifier.
    const hasDeclaredType = txParams.type !== undefined;
    const rawType =
      hasDeclaredType && typeof txParams.type === 'string' && txParams.type.trim().length > 0
        ? txParams.type
        : undefined;
    const canonicalType = rawType === 'consolidate-token' ? 'consolidateToken' : rawType;
    const txType = canonicalType === 'payment' ? 'transfer' : canonicalType;

    // A consolidation is verified when the caller declares a consolidation intent type, or declares
    // no type at all while the prebuild/params carry a consolidateId. Both shortcuts are reserved
    // for a genuine request: a declared type is never reinterpreted as a sweep, so an
    // unknown/padded/malformed label cannot reach the sweep check instead of failing closed.
    const consolidationRecognised =
      (txType !== undefined && TSS_CONSOLIDATION_INTENT_TYPES.has(txType)) || (!hasDeclaredType && hasConsolidateId);
    // `consolidationToBaseAddress` is an explicit caller hint, not a wildcard: it may only stand in
    // for a genuinely omitted type. It must never rescue a malformed (`null`, `''`, `'   '`,
    // non-string) or unknown/non-consolidation declared type from failing closed.
    const consolidationTriggered = consolidationRecognised || (consolidationFlagged && !hasDeclaredType);

    if (!txType && !consolidationTriggered) {
      await throwRecipientMismatch('TSS transaction verification requires a declared intent type', []);
    }

    if (txType === 'transfer') {
      const recipients = txParams.recipients ?? [];
      if (recipients.length === 0) {
        await throwRecipientMismatch(`${rawType} transaction requires at least one declared recipient`, []);
      } else if (recipients.length === 1) {
        await this.verifyTssSinglePayment(txParams, recipients[0], txPrebuild.txHex, throwRecipientMismatch);
      } else {
        await this.verifyTssBatchPayment(txParams, recipients, txPrebuild.txHex, throwRecipientMismatch);
      }
    } else if (txType && TSS_CONTRACT_CALL_INTENT_TYPES.has(txType)) {
      await this.verifyTssContractCall(txType, txParams.recipients ?? [], txPrebuild.txHex, throwRecipientMismatch);
    } else if (txType && !TSS_DEDICATED_INTENT_TYPES.has(txType) && !consolidationTriggered) {
      if (isExemptUnverifiedTssIntent(txType, this.getFamily())) {
        this.warnTssVerificationIncomplete(
          txType,
          'no verifier is implemented for this intent type: the transaction was not compared against the intent'
        );
      } else {
        await throwRecipientMismatch(
          `no TSS transaction verifier is implemented for intent type '${txType}' on '${this.getChain()}'`,
          []
        );
      }
    }
    if (txParams.type && ['defiApprove', 'defiDeposit', 'defiWithdraw'].includes(txParams.type)) {
      const baseAddress = wallet.coinSpecific()?.baseAddress;
      const defiParams = txParams.defiParams;
      if (!baseAddress || !defiParams) {
        await throwRecipientMismatch('DeFi transaction is missing required intent parameters', []);
        return false;
      }

      const validatedBaseAddress = baseAddress as string;
      const validatedDefiParams = defiParams;
      const { to, value, data } = this.decodeRawTssTxFields(txPrebuild.txHex);
      const mismatch = async (message: string, address = to, amount = value): Promise<never> =>
        throwRecipientMismatch(message, [{ address: address || '', amount: amount || '' }]);

      // ERC-4626 DeFi approve, deposit, and withdraw never carry native ETH value
      // (native ETH wrapping uses the dedicated `wrap-native` intent, not `defiDeposit`).
      if (!tssValuesEqual(value, '0')) {
        await mismatch(`${txParams.type} transaction must not carry native value`);
      }

      if (txParams.type === 'defiApprove') {
        const selector = tssMethodId('approve', TSS_ERC20_APPROVE_TYPES);
        if (!data.startsWith(selector)) {
          await mismatch('defiApprove transaction must use ERC-20 approve(address,uint256) calldata');
        }
        if (!isCanonicalTssCalldata(data, TSS_ERC20_APPROVE_TYPES)) {
          await mismatch('defiApprove approve calldata is not canonical');
        }
        const [, amount] = decodeTssCalldataArgs(data, TSS_ERC20_APPROVE_TYPES);
        if (amount.toString() !== validatedDefiParams.amount) {
          await mismatch('defiApprove transaction amount does not match the requested amount', to, amount.toString());
        }
      } else if (txParams.type === 'defiDeposit') {
        const selector = tssMethodId('deposit', TSS_DEFI_DEPOSIT_TYPES);
        if (!data.startsWith(selector)) {
          await mismatch('defiDeposit transaction must use deposit(uint256,address) calldata');
        }
        // A first-time vault deposit may carry an ERC-8021 attribution suffix after the
        // arguments (DEFI-1687). Drop exactly one well-formed suffix; any other trailing bytes
        // still fail the canonical check.
        const depositData = stripErc8021AttributionSuffix(data);
        if (!isCanonicalTssCalldata(depositData, TSS_DEFI_DEPOSIT_TYPES)) {
          await mismatch('defiDeposit deposit calldata is not canonical');
        }
        const [amount, receiver] = decodeTssCalldataArgs(depositData, TSS_DEFI_DEPOSIT_TYPES);
        const decodedReceiver = addHexPrefix(receiver.toString()).toLowerCase();
        if (decodedReceiver !== validatedBaseAddress.toLowerCase()) {
          await mismatch(
            'defiDeposit transaction receiver does not match wallet base address',
            decodedReceiver,
            amount.toString()
          );
        }
        if (amount.toString() !== validatedDefiParams.amount) {
          await mismatch(
            'defiDeposit transaction amount does not match the requested amount',
            decodedReceiver,
            amount.toString()
          );
        }
      } else {
        const selector = tssMethodId('redeem', TSS_DEFI_REDEEM_TYPES);
        if (!data.startsWith(selector)) {
          await mismatch('defiWithdraw transaction must use redeem(uint256,address,address) calldata');
        }
        if (!isCanonicalTssCalldata(data, TSS_DEFI_REDEEM_TYPES)) {
          await mismatch('defiWithdraw redeem calldata is not canonical');
        }
        const [shares, receiver, owner] = decodeTssCalldataArgs(data, TSS_DEFI_REDEEM_TYPES);
        const decodedReceiver = addHexPrefix(receiver.toString()).toLowerCase();
        const decodedOwner = addHexPrefix(owner.toString()).toLowerCase();
        if (
          decodedReceiver !== validatedBaseAddress.toLowerCase() ||
          decodedOwner !== validatedBaseAddress.toLowerCase()
        ) {
          await mismatch(
            'defiWithdraw transaction receiver and owner must match wallet base address',
            decodedReceiver,
            shares.toString()
          );
        }
        if (shares.toString() !== validatedDefiParams.amount) {
          await mismatch(
            'defiWithdraw transaction shares do not match the requested amount',
            decodedReceiver,
            shares.toString()
          );
        }
      }
    }
    if (txParams.type === 'wrapApprove') {
      await this.verifyWrapApproveTransaction(params, throwRecipientMismatch);
    } else {
      // Declared as anything else: only an approve of a registered wrapper is rejected (see the method doc);
      // for every other tx this returns without parsing or after one best-effort parse.
      // Runs BEFORE tokenApproval so a relabeled approve(wrapper, ...) fails with the wrapper-approve error.
      await this.assertWrapperApproveIsDeclared(params, throwRecipientMismatch);
    }

    if (txParams.type === 'tokenApproval') {
      await this.verifyTssTokenApproval(txParams, txPrebuild.txHex, throwRecipientMismatch);
    } else if (txType === 'fillNonce') {
      await this.verifyTssFillNonce(txParams, wallet, txPrebuild.txHex, throwRecipientMismatch);
    } else if (txType === 'transferToken' || txType === 'transfertoken') {
      await this.verifyTssTransferToken(txParams, wallet, txPrebuild.txHex, throwRecipientMismatch);
    } else if (txType === 'bridgeFunds') {
      await this.verifyTssBridgeFunds(txParams, txPrebuild.txHex, throwRecipientMismatch);
    }

    // Verify consolidation transactions send to base address. Whenever a consolidation is
    // triggered — explicit caller flag, declared consolidation intent, or an ID-only
    // `consolidateId` — the sweep check is mandatory: warn-and-continue here would hand back
    // `true` for a transaction that was never compared against the intent.
    if (consolidationTriggered) {
      const baseAddress = wallet.coinSpecific()?.baseAddress;
      if (!baseAddress) {
        await throwRecipientMismatch('Unable to determine base address for consolidation', []);
        return false;
      }

      if (!txPrebuild.txHex || txPrebuild.txHex === '0x') {
        await throwRecipientMismatch('missing txHex in txPrebuild', []);
        return false;
      }

      // Decode the serialized transaction itself, not the TransactionBuilder round-trip: the builder
      // classifies short (< 4 byte) calldata as a native send and rebuilds it with empty calldata,
      // which would hide non-empty calldata on a native sweep.
      const txJson = EthTransactionData.fromSerialized(
        txPrebuild.txHex,
        getCommon(this.getNetwork() as EthLikeNetwork)
      ).toJson();
      const txTo = (txJson.to ?? '').toLowerCase();
      const txValue = txJson.value;
      const txData = (txJson.data || '0x').toLowerCase();

      // Verify the transaction recipient matches the base address
      if (!txTo) {
        throw new Error('Consolidation transaction is missing recipient address');
      }

      const erc20TransferSelector = tssMethodId('transfer', TSS_ERC20_TRANSFER_TYPES);

      if (!isEmptyTssCalldata(txData) && txData.startsWith(erc20TransferSelector)) {
        // For ERC20 token consolidations, txTo is the token contract address, not the actual
        // transfer recipient. Check the canonical shape before decoding so malformed calldata is a
        // recipient mismatch rather than a decoder error; the recipient is in the transfer args.
        if (!isCanonicalTssCalldata(txData, TSS_ERC20_TRANSFER_TYPES)) {
          await throwRecipientMismatch('Consolidation transaction calldata is not a canonical ERC-20 transfer', [
            { address: txTo, amount: txValue },
          ]);
        }
        const [recipientAddress] = decodeTssCalldataArgs(txData, TSS_ERC20_TRANSFER_TYPES);
        const decodedRecipient = addHexPrefix(recipientAddress.toString()).toLowerCase();
        if (decodedRecipient !== baseAddress.toLowerCase()) {
          await throwRecipientMismatch('Consolidation transaction recipient does not match wallet base address', [
            { address: decodedRecipient, amount: txValue },
          ]);
        }
        if (!tssValuesEqual(txValue, '0')) {
          await throwRecipientMismatch('Consolidation token transfer must not carry native value', [
            { address: txTo, amount: txValue },
          ]);
        }
        // Sweep amounts are not compared: a consolidation moves whatever the address holds.
        const token = this.resolveTssToken(txParams.tokenName);
        // A known conflict (declared token vs signing token / network, or an explicitly empty name)
        // is a mismatch, never a warning: warn-and-continue would sweep an unverified contract.
        if (token.mismatch) {
          await throwRecipientMismatch(`Consolidation token declaration is invalid: ${token.reason}`, [
            { address: txTo, amount: txValue },
          ]);
        }
        if (token.contract) {
          if (txTo !== token.contract) {
            await throwRecipientMismatch('Consolidation transaction does not call the declared token contract', [
              { address: txTo, amount: txValue },
            ]);
          }
        } else {
          this.warnTssVerificationIncomplete(
            'consolidate',
            `${token.reason}: the consolidation token contract was not verified`
          );
        }
      } else if (txTo !== baseAddress.toLowerCase()) {
        // Native coin consolidation: txTo is the actual recipient
        await throwRecipientMismatch('Consolidation transaction recipient does not match wallet base address', [
          { address: txTo, amount: txValue },
        ]);
      } else if (!isEmptyTssCalldata(txData)) {
        // A native consolidation is a plain send to the base address.
        await throwRecipientMismatch('Native consolidation transaction must not carry calldata', [
          { address: txTo, amount: txValue },
        ]);
      }
    }

    return true;
  }

  /**
   * Verify that a transaction prebuild complies with the original intention
   *
   * @param {VerifyEthTransactionOptions} params
   * @param {TransactionParams} params.txParams - params object passed to send
   * @param {TransactionPrebuild} params.txPrebuild - prebuild object returned by server
   * @param {Wallet} params.wallet - Wallet object to obtain keys to verify against
   * @returns {boolean}
   * @throws {TxIntentMismatchError} if transaction validation fails
   * @throws {TxIntentMismatchRecipientError} if transaction recipients don't match user intent
   */
  async verifyTransaction(params: VerifyEthTransactionOptions): Promise<boolean> {
    const ethNetwork = this.getNetwork();
    const { txParams, txPrebuild, wallet, walletType } = params;

    if (walletType === 'tss') {
      return this.verifyTssTransaction(params);
    }

    // Helper to throw TxIntentMismatchRecipientError with recipient details
    const throwRecipientMismatch = async (message: string, mismatchedRecipients: Recipient[]): Promise<never> => {
      const txExplanation = await this.getTxExplanation(txPrebuild);
      throw new TxIntentMismatchRecipientError(
        message,
        undefined,
        [txParams],
        txPrebuild?.txHex,
        mismatchedRecipients,
        txExplanation
      );
    };
    // ERC-7984 shield approval for non-TSS (onchain multisig) wallets: intent-based with no client
    // recipients — the multisig prebuild carries the sendMultiSig-wrapped approve calldata instead.
    // Checked before the generic recipient guards, which require txParams.recipients.
    if (txParams?.type === 'wrapApprove') {
      await this.verifyMultisigWrapApproveTransaction(params, throwRecipientMismatch);
      await this.throwIfPrebuildCoinMismatch(txParams, txPrebuild);
      return true;
    }

    // ERC-7984 intent legs (wrap / unwrap / finalizeUnwrap) for non-TSS (onchain multisig) wallets:
    // calldata is derived server-side from the intent or the journey, so no client recipients exist.
    // Content-based on the sendMultiSig args instead of the generic recipient guards.
    if (txParams?.type === 'wrap' || txParams?.type === 'unwrap' || txParams?.type === 'finalizeUnwrap') {
      await this.verifyMultisigErc7984IntentTransaction(params, throwRecipientMismatch);
      await this.throwIfPrebuildCoinMismatch(txParams, txPrebuild);
      return true;
    }

    if (!txParams?.recipients || !txPrebuild?.recipients || !wallet) {
      throw new Error('missing params');
    }

    // Every declared type that did not return above: only an approve of a registered wrapper is rejected, seen
    // through sendMultiSig (see assertWrapperApproveIsDeclared).
    await this.assertWrapperApproveIsDeclared(params, throwRecipientMismatch);

    const recipients = txParams.recipients!;

    if (txParams.hop && recipients.length > 1) {
      throw new Error('tx cannot be both a batch and hop transaction');
    }
    if (txPrebuild.recipients.length > 1) {
      throw new Error(
        `${this.getChain()} doesn't support sending to more than 1 destination address within a single transaction. Try again, using only a single recipient.`
      );
    }
    if (txParams.type === 'enabletoken') {
      // ERC-7984 token enablement: intercept before hop/batch/single routing.
      // Handles both base-address (txPrebuild → ACL) and forwarder (txPrebuild → forwarder) wallets,
      // for single or multiple tokens at once.
      await this.verifyMultisigEnableTokenTransaction(params, throwRecipientMismatch);
    } else if (txParams.hop && txPrebuild.hopTransaction) {
      // Check recipient amount for hop transaction
      if (recipients.length !== 1) {
        throw new Error(`hop transaction only supports 1 recipient but ${recipients.length} found`);
      }

      // Check tx sends to hop address
      const decodedHopTx = optionalDeps.EthTx.TransactionFactory.fromSerializedData(
        optionalDeps.ethUtil.toBuffer(txPrebuild.hopTransaction.tx)
      );
      const expectedHopAddress = optionalDeps.ethUtil.stripHexPrefix(decodedHopTx.getSenderAddress().toString());
      const actualHopAddress = optionalDeps.ethUtil.stripHexPrefix(txPrebuild.recipients[0].address);
      if (expectedHopAddress.toLowerCase() !== actualHopAddress.toLowerCase()) {
        await throwRecipientMismatch('recipient address of txPrebuild does not match hop address', [
          { address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() },
        ]);
      }

      // Convert TransactionRecipient array to Recipient array
      const hopRecipients: Recipient[] = recipients.map((r) => {
        return {
          address: r.address,
          amount: typeof r.amount === 'number' ? r.amount.toString() : r.amount,
        };
      });

      // Check destination address and amount
      await this.validateHopPrebuild(wallet, txPrebuild.hopTransaction, { recipients: hopRecipients });
    } else if (recipients.length > 1) {
      // Check total amount for batch transaction
      if (txParams.tokenName) {
        const expectedTotalAmount = new BigNumber(0);
        if (!expectedTotalAmount.isEqualTo(txPrebuild.recipients[0].amount)) {
          await throwRecipientMismatch(
            'batch token transaction amount in txPrebuild should be zero for token transfers',
            [{ address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() }]
          );
        }
      } else {
        let expectedTotalAmount = new BigNumber(0);
        for (let i = 0; i < recipients.length; i++) {
          expectedTotalAmount = expectedTotalAmount.plus(recipients[i].amount);
        }
        if (!expectedTotalAmount.isEqualTo(txPrebuild.recipients[0].amount)) {
          await throwRecipientMismatch(
            'batch transaction amount in txPrebuild received from BitGo servers does not match txParams supplied by client',
            [{ address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() }]
          );
        }
      }

      // Check batch transaction is sent to the batcher contract address for the chain
      const batcherContractAddress = ethNetwork?.batcherContractAddress;
      if (
        !batcherContractAddress ||
        batcherContractAddress.toLowerCase() !== txPrebuild.recipients[0].address.toLowerCase()
      ) {
        await throwRecipientMismatch('recipient address of txPrebuild does not match batcher address', [
          { address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() },
        ]);
      }
    } else {
      // Check recipient address and amount for normal transaction
      if (recipients.length !== 1) {
        throw new Error(`normal transaction only supports 1 recipient but ${recipients.length} found`);
      }
      const expectedAmount = new BigNumber(recipients[0].amount);
      if (!expectedAmount.isEqualTo(txPrebuild.recipients[0].amount)) {
        await throwRecipientMismatch(
          'normal transaction amount in txPrebuild received from BitGo servers does not match txParams supplied by client',
          [{ address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() }]
        );
      }
      if (this.isETHAddress(recipients[0].address) && recipients[0].address !== txPrebuild.recipients[0].address) {
        await throwRecipientMismatch(
          'destination address in normal txPrebuild does not match that in txParams supplied by client',
          [{ address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() }]
        );
      }
    }
    // Check coin is correct for all transaction types
    await this.throwIfPrebuildCoinMismatch(txParams, txPrebuild);
    return true;
  }

  /**
   * Check if address is valid eth address
   * @param address
   * @returns {boolean}
   */
  /**
   * Verifies an ERC-7984 token enablement (decryption delegation) transaction for multisig wallets.
   *
   * Two wallet shapes are supported:
   *
   *  Base-address wallet — txPrebuild targets the Zama ACL contract directly:
   *    txParams.recipients  : one entry per token, all with the wallet base address, amount '0'
   *    txPrebuild.recipients[0] : the Zama ACL contract address
   *
   *  Forwarder wallet — txPrebuild targets the forwarder which calls the ACL via callFromParent:
   *    txParams.recipients  : one entry per token, all with the forwarder address, amount '0'
   *    txPrebuild.recipients[0] : the forwarder address (matches txParams recipients)
   *
   * In both cases all amounts must be 0 and all txParams recipients must share the same address.
   */
  private async verifyMultisigEnableTokenTransaction(
    params: VerifyEthTransactionOptions,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { txParams, txPrebuild } = params;
    const recipients = txParams.recipients!;

    if (!recipients || recipients.length === 0) {
      throw new Error('token enablement transaction must have at least one recipient in txParams');
    }

    // All txParams recipients must have amount 0
    for (const r of recipients) {
      if (!new BigNumber(r.amount).isEqualTo(0)) {
        await throwRecipientMismatch('token enablement txParams recipients must all have amount 0', [
          { address: r.address, amount: String(r.amount) },
        ]);
      }
    }

    // txPrebuild recipient amount must be 0
    if (!new BigNumber(txPrebuild.recipients[0].amount).isEqualTo(0)) {
      await throwRecipientMismatch('token enablement transaction expected amount 0 in txPrebuild', [
        { address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() },
      ]);
    }

    // All txParams recipients must share the same address —
    // a single delegation tx covers one wallet, not multiple wallets simultaneously.
    const firstAddress = recipients[0].address.toLowerCase();
    for (const r of recipients) {
      if (r.address.toLowerCase() !== firstAddress) {
        await throwRecipientMismatch('token enablement txParams recipients must all have the same address', [
          { address: r.address, amount: String(r.amount) },
        ]);
      }
    }

    const prebuildAddress = txPrebuild.recipients[0].address.toLowerCase();
    const zamaAclContractAddress = (this.getNetwork() as EthLikeNetwork)?.zamaAclContractAddress;

    // Base-address wallet: txPrebuild targets the Zama ACL contract directly.
    // txParams recipients carry the wallet base address — the intentional address mismatch is expected.
    if (zamaAclContractAddress && prebuildAddress === zamaAclContractAddress.toLowerCase()) {
      return;
    }

    // Forwarder wallet: txPrebuild targets the forwarder address, which must match txParams recipients.
    if (prebuildAddress === firstAddress) {
      return;
    }

    // Neither recognised shape — txPrebuild address is not the ACL contract and doesn't match txParams
    await throwRecipientMismatch(
      'token enablement txPrebuild recipient must be the Zama ACL contract (base-address wallet) or match txParams recipients (forwarder wallet)',
      [{ address: txPrebuild.recipients[0].address, amount: txPrebuild.recipients[0].amount.toString() }]
    );
  }

  /**
   * Shared tail check for verify paths: the prebuild must be for the coin performing the verification.
   */
  private async throwIfPrebuildCoinMismatch(
    txParams: EthTransactionParams,
    txPrebuild: TransactionPrebuild
  ): Promise<void> {
    if (this.verifyCoin(txPrebuild)) {
      return;
    }
    const txExplanation = await this.getTxExplanation(txPrebuild);
    throw new TxIntentMismatchError(
      'coin in txPrebuild did not match that in txParams supplied by client',
      undefined,
      [txParams],
      txPrebuild?.txHex,
      txExplanation
    );
  }

  /**
   * Verifies an ERC-7984 wrapApprove (shield approval) transaction for non-TSS (onchain multisig) wallets.
   *
   * Multisig shape (server-built unsigned tx):
   *   tx.to   = wallet contract
   *   tx.data = sendMultiSig(underlyingErc20, 0, approve(wrapper, amount), expireTime, sequenceId, signature)
   *   txPrebuild.recipients[0] = { address: underlyingErc20, amount: '0', data: approve calldata }
   *
   * Checks: the sendMultiSig inner target is the wrapper pair's underlying ERC-20, the sendMultiSig
   * value is 0, the inner calldata is approve(wrapper, wrapParams.amount) exactly, and — when the
   * prebuild carries build recipients — that they mirror the sendMultiSig args encoded in txHex
   * (the client signs the operation hash over those recipients).
   */
  private async verifyMultisigWrapApproveTransaction(
    params: VerifyEthTransactionOptions,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { txParams, txPrebuild } = params;
    if (!txParams) {
      throw new Error('missing params');
    }
    const wrapParams = txParams.wrapParams;
    if (!txPrebuild?.txHex) {
      throw new Error('missing txHex in txPrebuild');
    }
    // CHALO-2010: the PA-rebuild path — the server derived the tx from the pending approval's own
    // intent data (the PA carries only the type and the pendingApprovalId; the intent's wrapParams
    // live in the journey). Strictness follows the presence of caller wrapParams, never the
    // pendingApprovalId alone: when wrapParams carries the intent, tokenName and amount are always
    // cross-checked. Only when wrapParams is absent AND a pendingApprovalId is present (the rebuild;
    // pendingApprovalId is caller-supplied txParams, so it grants no more than the bounded checks)
    // is the pair resolved from the tx's own calldata and the allowance bounded instead.
    const requested =
      wrapParams?.tokenName && wrapParams.amount
        ? { tokenName: wrapParams.tokenName, amount: wrapParams.amount }
        : undefined;
    if (!requested && (wrapParams?.tokenName || wrapParams?.amount || !txParams.pendingApprovalId)) {
      return throwRecipientMismatch('wrapApprove transaction requires wrapParams with tokenName and amount', []);
    }

    const txBuilder = this.getTransactionBuilder();
    txBuilder.from(txPrebuild.txHex);
    const txJson = (await txBuilder.build()).toJson();

    let innerTo: string;
    let innerAmount: string;
    let innerData: string;
    const data = txJson.data || '';
    if (!data.toLowerCase().startsWith(sendMultisigMethodId.toLowerCase())) {
      return throwRecipientMismatch(
        'wrapApprove multisig transaction must encode the approve call inside sendMultiSig',
        []
      );
    }

    try {
      const decoded = decodeNativeTransferData(data);
      innerTo = decoded.to;
      innerAmount = decoded.amount;
      innerData = decoded.data;
    } catch (e) {
      return throwRecipientMismatch(
        `wrapApprove multisig transaction failed to decode sendMultiSig calldata — ${(e as Error).message}`,
        []
      );
    }

    const mismatch = (message: string, address = innerTo, amount = innerAmount): Promise<never> =>
      throwRecipientMismatch(message, [{ address: address || '', amount: amount || '' }]);

    let approve: { spender: string; amount: string };
    try {
      approve = decodeApproveCalldata(innerData || '');
    } catch (e) {
      return mismatch(
        `wrapApprove transaction must use ERC-20 approve(address,uint256) calldata — ${(e as Error).message}`
      );
    }

    let wrapper: Erc7984Coin;
    let underlyingErc20Address: string;
    if (!requested) {
      // CHALO-2010: no caller wrapParams — resolve the pair by the approve's spender (the reverse
      // lookup over the registered ERC-7984 pairs on this network).
      const network = this.getNetwork();
      if (!network) {
        throw new Error('missing network for ERC-7984 intent verification');
      }
      const { byTokenName } = getErc7984WrappersForNetwork(network);
      const tokenName = [...byTokenName.entries()].find(([, addr]) => addr === approve.spender.toLowerCase())?.[0];
      const staticsCoin = tokenName ? coins.get(tokenName) : undefined;
      if (!(staticsCoin instanceof Erc7984Coin) || !staticsCoin.underlyingErc20Address) {
        return await mismatch('wrapApprove transaction spender is not a registered ERC-7984 wrapper', approve.spender);
      }
      wrapper = staticsCoin;
      underlyingErc20Address = staticsCoin.underlyingErc20Address.toLowerCase();
    } else {
      try {
        const staticsCoin = coins.get(requested.tokenName);
        if (!(staticsCoin instanceof Erc7984Coin) || !staticsCoin.underlyingErc20Address) {
          throw new Error('not an ERC-7984 pair');
        }
        wrapper = staticsCoin;
        underlyingErc20Address = staticsCoin.underlyingErc20Address.toLowerCase();
      } catch {
        return throwRecipientMismatch(
          `wrapApprove: '${requested.tokenName}' is not a registered ERC-7984 shield pair`,
          []
        );
      }
    }

    if (innerTo.toLowerCase() !== underlyingErc20Address) {
      await mismatch('wrapApprove transaction must target the underlying ERC-20 of the wrapper');
    }
    if (innerAmount !== '0') {
      await mismatch('wrapApprove transaction must not carry native value inside sendMultiSig');
    }

    if (approve.spender.toLowerCase() !== wrapper.contractAddress.toLowerCase()) {
      await mismatch('wrapApprove transaction spender does not match the wrapper contract', approve.spender);
    }
    if (requested) {
      if (approve.amount !== requested.amount) {
        await mismatch('wrapApprove transaction amount does not match the requested amount', innerTo, approve.amount);
      }
    } else if (!/^\d+$/.test(approve.amount) || BigInt(approve.amount) <= 0n || BigInt(approve.amount) >= MAX_UINT256) {
      // no caller intent to compare against: still bound the allowance (positive, not unlimited)
      await mismatch(
        'wrapApprove transaction amount must be a positive integer and not the unlimited allowance',
        innerTo,
        approve.amount
      );
    }

    await this.assertPrebuildRecipientMirrorsSendMultiSig(
      'wrapApprove',
      txPrebuild,
      { to: innerTo, amount: innerAmount, data: innerData },
      throwRecipientMismatch
    );
  }

  /**
   * Verifies an ERC-7984 intent leg (wrap / unwrap / finalizeUnwrap) for non-TSS (onchain multisig) wallets.
   *
   * Multisig shape (server-built unsigned tx):
   *   tx.to   = wallet contract
   *   tx.data = sendMultiSig(wrapper, 0, <intent calldata>, expireTime, sequenceId, signature)
   *   txPrebuild.recipients[0] = { address: wrapper, amount: '0', data: intent calldata }
   *
   * Client recipients never exist for these intents: user-leg builds derive the calldata from
   * wrapParams/unwrapParams, and server-leg PA rebuilds re-derive everything from the journey
   * (the PA carries only the type and pendingApprovalId). Verification is therefore content-based
   * on the sendMultiSig args:
   *   - unwrap: strict when unwrapParams is present — inner target must be the registered pair's
   *     wrapper for unwrapParams.tokenName; bounded on a PA rebuild (no unwrapParams, pendingApprovalId
   *     set) — inner target must be a registered ERC-7984 wrapper. Either way the unwrap args must be
   *     self-directed (wallet base address) and carry a non-empty encryptedAmount and inputProof.
   *   - wrap: strict when wrapParams is present (target wrapper + amount); bounded otherwise —
   *     inner target must be a registered ERC-7984 wrapper and the mint recipient the wallet base.
   *   - finalizeUnwrap: bounded — registered wrapper target and well-formed request fields.
   */
  private async verifyMultisigErc7984IntentTransaction(
    params: VerifyEthTransactionOptions,
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    const { txParams, txPrebuild } = params;
    if (!txParams) {
      throw new Error('missing params');
    }
    const type = txParams.type as 'wrap' | 'unwrap' | 'finalizeUnwrap';
    const intentParams = type === 'unwrap' ? txParams.unwrapParams : txParams.wrapParams;
    if (!txPrebuild?.txHex) {
      throw new Error('missing txHex in txPrebuild');
    }
    // CHALO-2023: the unwrap PA-rebuild carries only the type and the pendingApprovalId; the
    // unwrapParams live in the journey. Same gate as wrapApprove (CHALO-2010): strict whenever
    // unwrapParams names the pair; bounded only when unwrapParams is absent AND a pendingApprovalId
    // is present (caller-supplied, so it grants no more than the bounded checks).
    if (type === 'unwrap' && !intentParams?.tokenName && (intentParams || !txParams.pendingApprovalId)) {
      return throwRecipientMismatch('unwrap transaction requires unwrapParams with tokenName', []);
    }

    const txBuilder = this.getTransactionBuilder();
    txBuilder.from(txPrebuild.txHex);
    const txJson = (await txBuilder.build()).toJson();

    let innerTo: string;
    let innerAmount: string;
    let innerData: string;
    const data = txJson.data || '';
    if (!data.toLowerCase().startsWith(sendMultisigMethodId.toLowerCase())) {
      return throwRecipientMismatch(
        `${type} multisig transaction must encode the ${type} call inside sendMultiSig`,
        []
      );
    }

    try {
      const decoded = decodeNativeTransferData(data);
      innerTo = decoded.to;
      innerAmount = decoded.amount;
      innerData = decoded.data;
    } catch (e) {
      return throwRecipientMismatch(
        `${type} multisig transaction failed to decode sendMultiSig calldata — ${(e as Error).message}`,
        []
      );
    }

    const mismatch = (message: string, address = innerTo, amount = innerAmount): Promise<never> =>
      throwRecipientMismatch(message, [{ address: address || '', amount: amount || '' }]);
    if (innerAmount !== '0') {
      await mismatch(`${type} transaction must not carry native value inside sendMultiSig`);
    }

    const baseAddress = this.getVerifyWalletBaseAddress(params.wallet);
    if (!baseAddress) {
      throw new Error('missing required coin specific property baseAddress');
    }
    const network = this.getNetwork();
    if (!network) {
      throw new Error('missing network for ERC-7984 intent verification');
    }
    const { byTokenName: wrapperByTokenName, addresses: registeredWrappers } = getErc7984WrappersForNetwork(network);

    switch (type) {
      case 'wrap': {
        let decoded: { to: string; amount: string };
        try {
          decoded = decodeWrapCalldata(innerData || '');
        } catch (e) {
          return mismatch(
            `wrap transaction must use ERC-7984 wrap(address,uint256) calldata — ${(e as Error).message}`
          );
        }
        if (decoded.to.toLowerCase() !== baseAddress.toLowerCase()) {
          await mismatch('wrap transaction mint recipient must be the wallet base address', decoded.to, decoded.amount);
        }
        if (!/^\d+$/.test(decoded.amount) || BigInt(decoded.amount) <= 0n) {
          await mismatch('wrap transaction amount must be a positive integer', decoded.to, decoded.amount);
        }
        if (intentParams?.tokenName) {
          const wrapper = wrapperByTokenName.get(intentParams.tokenName);
          if (!wrapper) {
            return throwRecipientMismatch(
              `wrap: '${intentParams.tokenName}' is not a registered ERC-7984 shield pair`,
              []
            );
          }
          if (innerTo.toLowerCase() !== wrapper) {
            await mismatch('wrap transaction must target the registered wrapper contract');
          }
          if (decoded.amount !== intentParams.amount) {
            await mismatch('wrap transaction amount does not match the requested amount', decoded.to, decoded.amount);
          }
        } else if (!registeredWrappers.has(innerTo.toLowerCase())) {
          await mismatch('wrap transaction must target a registered ERC-7984 wrapper');
        }
        break;
      }
      case 'unwrap': {
        if (intentParams?.tokenName) {
          const wrapper = wrapperByTokenName.get(intentParams.tokenName);
          if (!wrapper) {
            return throwRecipientMismatch(
              `unwrap: '${intentParams.tokenName}' is not a registered ERC-7984 shield pair`,
              []
            );
          }
          if (innerTo.toLowerCase() !== wrapper) {
            await mismatch('unwrap transaction must target the registered wrapper contract');
          }
        } else if (!registeredWrappers.has(innerTo.toLowerCase())) {
          await mismatch('unwrap transaction must target a registered ERC-7984 wrapper');
        }
        let decoded: { from: string; to: string; encryptedAmount: string; inputProof: string };
        try {
          decoded = decodeUnwrapCalldata(innerData || '');
        } catch (e) {
          return mismatch(
            `unwrap transaction must use ERC-7984 unwrap(address,address,bytes32,bytes) calldata — ${
              (e as Error).message
            }`
          );
        }
        if (
          decoded.from.toLowerCase() !== baseAddress.toLowerCase() ||
          decoded.to.toLowerCase() !== baseAddress.toLowerCase()
        ) {
          await mismatch('unwrap transaction must be self-directed to the wallet base address');
        }
        if (!decoded.encryptedAmount || /^0x0+$/.test(decoded.encryptedAmount)) {
          await mismatch('unwrap transaction encryptedAmount is missing or empty');
        }
        if (!decoded.inputProof || decoded.inputProof === '0x') {
          await mismatch('unwrap transaction inputProof is missing or empty');
        }
        break;
      }
      case 'finalizeUnwrap': {
        if (!registeredWrappers.has(innerTo.toLowerCase())) {
          await mismatch('finalizeUnwrap transaction must target a registered ERC-7984 wrapper');
        }
        let decoded: { requestId: string; cleartextAmount: string; decryptionProof: string };
        try {
          decoded = decodeFinalizeUnwrapCalldata(innerData || '');
        } catch (e) {
          return mismatch(
            `finalizeUnwrap transaction must use ERC-7984 finalizeUnwrap(bytes32,uint64,bytes) calldata — ${
              (e as Error).message
            }`
          );
        }
        if (!decoded.requestId || /^0x0+$/.test(decoded.requestId)) {
          await mismatch('finalizeUnwrap transaction requestId is missing or empty');
        }
        if (
          !/^\d+$/.test(decoded.cleartextAmount) ||
          BigInt(decoded.cleartextAmount) <= 0n ||
          BigInt(decoded.cleartextAmount) > UINT64_MAX
        ) {
          await mismatch(
            'finalizeUnwrap transaction cleartextAmount must be a positive integer within uint64',
            innerTo,
            decoded.cleartextAmount
          );
        }
        if (!decoded.decryptionProof || decoded.decryptionProof === '0x') {
          await mismatch('finalizeUnwrap transaction decryptionProof is missing or empty');
        }
        break;
      }
      default:
        return throwRecipientMismatch(`unsupported ERC-7984 intent type '${type}'`, []);
    }

    await this.assertPrebuildRecipientMirrorsSendMultiSig(
      type,
      txPrebuild,
      { to: innerTo, amount: innerAmount, data: innerData },
      throwRecipientMismatch
    );
  }

  /**
   * The user key signs the sendMultiSig operation hash over `txPrebuild.recipients[0]` (address, amount, data),
   * not over txHex, so the verified sendMultiSig args only protect the signer when that recipient mirrors them
   * exactly. Exactly one recipient is required, and a missing recipient or missing calldata is a mismatch.
   */
  private async assertPrebuildRecipientMirrorsSendMultiSig(
    label: string,
    txPrebuild: VerifyEthTransactionOptions['txPrebuild'],
    inner: { to: string; amount: string; data: string },
    throwRecipientMismatch: (message: string, mismatchedRecipients: Recipient[]) => Promise<never>
  ): Promise<void> {
    // Same resolution order as the signer (Eth.signTransaction), so what is verified is what gets signed.
    const recipients = txPrebuild.recipients || txPrebuild.txInfo?.recipients;
    if (!Array.isArray(recipients) || recipients.length !== 1) {
      return throwRecipientMismatch(
        `${label} prebuild must carry exactly one recipient mirroring the sendMultiSig args encoded in txHex`,
        []
      );
    }
    const recipient = recipients[0];
    const detail = [{ address: recipient.address, amount: recipient.amount?.toString() ?? '' }];
    if (recipient.address?.toLowerCase() !== inner.to.toLowerCase()) {
      return throwRecipientMismatch(
        `${label} prebuild recipient address does not match the sendMultiSig target encoded in txHex`,
        detail
      );
    }
    if (!new BigNumber(recipient.amount).isEqualTo(inner.amount)) {
      return throwRecipientMismatch(
        `${label} prebuild recipient amount does not match the sendMultiSig value encoded in txHex`,
        detail
      );
    }
    const recipientData = 'data' in recipient && typeof recipient.data === 'string' ? recipient.data : undefined;
    if (recipientData === undefined) {
      return throwRecipientMismatch(
        `${label} prebuild recipient data is missing; it must mirror the sendMultiSig calldata encoded in txHex`,
        detail
      );
    }
    if (stripHexPrefix(recipientData).toLowerCase() !== stripHexPrefix(inner.data).toLowerCase()) {
      return throwRecipientMismatch(
        `${label} prebuild recipient data does not match the sendMultiSig calldata encoded in txHex`,
        detail
      );
    }
  }

  /** Wallet base (contract) address for onchain multisig verify paths; undefined when absent. */
  private getVerifyWalletBaseAddress(wallet: VerifyEthTransactionOptions['wallet']): string | undefined {
    if (!wallet) {
      return undefined;
    }
    const coinSpecific = typeof wallet.coinSpecific === 'function' ? wallet.coinSpecific() : wallet.coinSpecific;
    const ethCoinSpecific = coinSpecific as { baseAddress?: string; rootAddress?: string } | undefined;
    return ethCoinSpecific?.baseAddress ?? ethCoinSpecific?.rootAddress;
  }

  private isETHAddress(address: string): boolean {
    return !!address.match(/0x[a-fA-F0-9]{40}/);
  }

  /**
   * Transform message to accommodate specific blockchain requirements.
   * @param {string} message - the message to prepare
   * @return {string} the prepared message as a hex encoded string.
   */
  encodeMessage(message: string): string {
    const prefix = `\u0019Ethereum Signed Message:\n${message.length}`;
    return Buffer.from(prefix.concat(message)).toString('hex');
  }

  /**
   * Transform the Typed data to accomodate the blockchain requirements (EIP-712)
   * @param {TypedData} typedData - the typed data to prepare
   * @return {Buffer} a buffer of the result
   */
  encodeTypedData(typedData: TypedData): Buffer {
    const version = typedData.version;
    if (version === SignTypedDataVersion.V1) {
      throw new Error('SignTypedData v1 is not supported due to security concerns');
    }
    const typedDataRaw = JSON.parse(typedData.typedDataRaw);
    const sanitizedData = TypedDataUtils.sanitizeData(typedDataRaw as unknown as TypedMessage<any>);
    const parts: Buffer[] = [Buffer.from('1901', 'hex')];
    const eip712Domain = 'EIP712Domain';
    parts.push(TypedDataUtils.hashStruct(eip712Domain, sanitizedData.domain, sanitizedData.types, version));

    if (sanitizedData.primaryType !== eip712Domain) {
      parts.push(
        TypedDataUtils.hashStruct(
          sanitizedData.primaryType as string,
          sanitizedData.message,
          sanitizedData.types,
          version
        )
      );
    }
    return Buffer.concat(parts);
  }

  /**
   * Build the data to transfer an ERC-721 or ERC-1155 token to another address
   * @param params
   */
  buildNftTransferData(params: BuildNftTransferDataOptions): string {
    const { tokenContractAddress, recipientAddress, fromAddress } = params;
    switch (params.type) {
      case 'ERC721': {
        const tokenId = params.tokenId;
        const contractData = new ERC721TransferBuilder()
          .tokenContractAddress(tokenContractAddress)
          .to(recipientAddress)
          .from(fromAddress)
          .tokenId(tokenId)
          .build();
        return contractData;
      }

      case 'ERC1155': {
        const entries = params.entries;
        const transferBuilder = new ERC1155TransferBuilder()
          .tokenContractAddress(tokenContractAddress)
          .to(recipientAddress)
          .from(fromAddress);

        for (const entry of entries) {
          transferBuilder.entry(parseInt(entry.tokenId, 10), entry.amount);
        }

        return transferBuilder.build();
      }

      default:
        throw new Error(`Unsupported NFT type: ${params.type}`);
    }
  }

  /**
   * Fetch the gas price from the explorer
   * @param {string} wrongChainCoin - the coin that we're getting gas price for
   * @param {string} apiKey - optional API key to use instead of the one from the environment
   */
  async getGasPriceFromExternalAPI(wrongChainCoin: string, apiKey?: string): Promise<BN> {
    try {
      const res = await this.recoveryBlockchainExplorerQuery(
        {
          chainid: this.getChainId().toString(),
          module: 'proxy',
          action: 'eth_gasPrice',
        },
        apiKey
      );
      const gasPrice = new BN(res.result.slice(2), 16);
      console.log(` Got gas price: ${gasPrice}`);
      return gasPrice;
    } catch (e) {
      if (e instanceof RecoveryProviderError) {
        throw e;
      }
      throw new Error(`Failed to get gas price. Please make sure to use the api key of ${wrongChainCoin}`);
    }
  }

  /**
   * Fetch the gas limit from the explorer
   * @param intendedChain
   * @param from
   * @param to
   * @param data
   * @param {string} apiKey - optional API key to use instead of the one from the environment
   */
  async getGasLimitFromExternalAPI(
    intendedChain: string,
    from: string,
    to: string,
    data: string,
    apiKey?: string
  ): Promise<BN> {
    try {
      const res = await this.recoveryBlockchainExplorerQuery(
        {
          chainid: this.getChainId().toString(),
          module: 'proxy',
          action: 'eth_estimateGas',
          from,
          to,
          data,
        },
        apiKey
      );
      const gasLimit = new BN(res.result.slice(2), 16);
      console.log(`Got gas limit: ${gasLimit}`);
      return gasLimit;
    } catch (e) {
      if (e instanceof RecoveryProviderError) {
        throw e;
      }
      throw new Error(
        `Failed to get gas limit. Please make sure to use the privateKey aka userKey of ${intendedChain} wallet ${to}`
      );
    }
  }

  /**
   * Get the balance of bitgoFeeAddress to ensure funds are available to pay fees
   * @param bitgoFeeAddress
   * @param gasPrice
   * @param gasLimit
   * @param apiKey - optional API key to use instead of the one from the environment
   */
  async ensureSufficientBalance(bitgoFeeAddress: string, gasPrice: BN, gasLimit: BN, apiKey?: string): Promise<void> {
    const bitgoFeeAddressBalance = await this.queryAddressBalance(bitgoFeeAddress, apiKey);
    const totalGasNeeded = Number(gasPrice.mul(gasLimit));
    const weiToGwei = 10 ** 9;
    if (bitgoFeeAddressBalance.lt(totalGasNeeded)) {
      throw new Error(
        `Fee address ${bitgoFeeAddress} has balance ${(bitgoFeeAddressBalance / weiToGwei).toString()} Gwei.` +
          `This address must have a balance of at least ${(totalGasNeeded / weiToGwei).toString()}` +
          ` Gwei to perform recoveries. Try sending some ${this.getChain()} to this address then retry.`
      );
    }
  }
}
