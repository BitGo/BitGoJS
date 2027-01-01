/**
 * @prettier
 */

import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import {
  AccountInfo,
  Connection,
  MessageV0,
  PublicKey as SolPublicKey,
  SystemInstruction,
  SystemProgram,
  SYSVAR_RECENT_BLOCKHASHES_PUBKEY,
  VersionedTransaction,
} from '@solana/web3.js';
import BigNumber from 'bignumber.js';
import * as base58 from 'bs58';
import * as _ from 'lodash';
import * as request from 'superagent';
import { logger } from '@bitgo/logger';
import nacl from 'tweetnacl';
import assert from 'assert';

import {
  AuditDecryptedKeyParams,
  BaseBroadcastTransactionOptions,
  BaseBroadcastTransactionResult,
  BaseCoin,
  ParseTransactionOptions as BaseParseTransactionOptions,
  BaseTransaction,
  TransactionPrebuild as BaseTransactionPrebuild,
  BitGoBase,
  EDDSAMethods,
  EDDSAMethodTypes,
  Environments,
  InvalidTransactionError,
  ErrorNoInputToRecover,
  ITokenEnablement,
  KeyPair,
  MAX_SOL_MESSAGE_BYTES,
  Memo,
  Message,
  MessageStandardType,
  MPCAlgorithm,
  MPCConsolidationRecoveryOptions,
  MPCRecoveryOptions,
  MPCSweepRecoveryOptions,
  MPCSweepTxs,
  MPCTx,
  MPCTxs,
  MPCUnsignedTx,
  MultisigType,
  multisigTypes,
  NoRecipientIntentSpec,
  OvcInput,
  OvcOutput,
  ParsedTransaction,
  PopulatedIntent,
  PrebuildTransactionWithIntentOptions,
  PresignTransactionOptions,
  PublicKey,
  RecoveryProviderError,
  RecoveryTxRequest,
  SignedTransaction,
  SignTransactionOptions,
  SolInstruction,
  SolVersionedTransactionData,
  TokenEnablement,
  TokenEnablementConfig,
  TransactionExplanation,
  TransactionParams,
  TransactionRecipient,
  TransactionType,
  VerifyTransactionOptions,
  TssVerifyAddressOptions,
  validateSiwsMessage,
  verifyEddsaTssWalletAddress,
  verifyNoRecipientIntent,
  deriveMPCWalletAddress,
  DeriveAddressOptions,
  DeriveAddressResult,
  UnexpectedAddressError,
  getEddsaSigningMaterial,
  signEddsaMpcV2RecoveryTx,
} from '@bitgo/sdk-core';
import { auditEddsaPrivateKey, getDerivationPath } from '@bitgo/sdk-lib-mpc';
import { BaseNetwork, CoinFamily, coins, SolCoin, BaseCoin as StaticsBaseCoin } from '@bitgo/statics';
import {
  KeyPair as SolKeyPair,
  Transaction,
  TransactionBuilder,
  TransactionBuilderFactory,
  explainSolTransaction,
  injectVersionedNonceAdvanceInstruction,
} from './lib';
import {
  AtaClose,
  AtaRecoverNested,
  DurableNonceParams,
  ExtraAccountMeta,
  StakingAuthorize,
  StakingDelegate,
  StakingDeactivate,
  TransactionExplanation as SolLibTransactionExplanation,
  VersionedTransactionData,
} from './lib/iface';
import { InstructionBuilderTypes, MEMO_PROGRAM_PK } from './lib/constants';
import {
  ResolvePermissionlessThawResult,
  SolAccountFetcher,
  buildSolAccountConnection,
  resolvePermissionlessThaw as resolvePermissionlessThawLib,
  resolveTransferHookAccounts as resolveTransferHookAccountsLib,
} from './lib/token2022Resolve';
import {
  getAssociatedTokenAccountAddress,
  getMarinadeUnstakeTransfer,
  getSolTokenFromAddress,
  getSolTokenFromTokenName,
  isConfidentialTransferSpendInstructionSet,
  isValidAddress,
  isValidBase64,
  isValidHex,
  isValidPrivateKey,
  isValidPublicKey,
  validateRawTransaction,
} from './lib/utils';
import { validateRawTransactionV1 } from './lib/serialization/parseWireTransaction';

export const DEFAULT_SCAN_FACTOR = 20; // default number of receive addresses to scan for funds

export interface TransactionFee {
  fee: string;
}

export type SolTransactionExplanation = TransactionExplanation;

export interface ExplainTransactionOptions {
  txBase64: string;
  feeInfo: TransactionFee;
  tokenAccountRentExemptAmount?: string;
  coinName?: string;
}

export interface TxInfo {
  recipients: TransactionRecipient[];
  from: string;
  txid: string;
}

// `ResolvePermissionlessThawResult` now lives in `./lib/token2022Resolve`; re-exported here to
// preserve the existing `@bitgo-beta/sdk-coin-sol` public export surface.
export type { ResolvePermissionlessThawResult };

export interface SolSignTransactionOptions extends SignTransactionOptions {
  txPrebuild: TransactionPrebuild;
  prv: string | string[];
  pubKeys?: string[];
}

export interface TransactionPrebuild extends BaseTransactionPrebuild {
  txBase64: string;
  txInfo: TxInfo;
  source: string;
}

export interface SolVerifyTransactionOptions extends VerifyTransactionOptions {
  memo?: Memo;
  feePayer: string;
  blockhash: string;
  durableNonce?: { walletNonceAddress: string; authWalletAddress: number };
}

/**
 * Transaction types an enterprise fee address may pay for. A wallet's own fee address is accepted as the fee payer of
 * these only; CustomTx, the stake authorize types, wallet initialization and the rest must be paid by the wallet root
 * (or by a fee payer the caller declared), exactly as before.
 */
const SPONSORABLE_TRANSACTION_TYPES: ReadonlySet<TransactionType> = new Set([
  TransactionType.Send,
  TransactionType.AssociatedTokenAccountInitialization,
  TransactionType.StakingActivate,
  TransactionType.StakingDeactivate,
  TransactionType.StakingWithdraw,
  TransactionType.StakingDelegate,
]);

interface TransactionOutput {
  address: string;
  amount: number | string;
  tokenName?: string;
}

type TransactionInput = TransactionOutput;

export interface SolParsedTransaction extends ParsedTransaction {
  // total assets being moved, including fees
  inputs: TransactionInput[];

  // where assets are moved to
  outputs: TransactionOutput[];
}

export interface SolParseTransactionOptions extends BaseParseTransactionOptions {
  txBase64: string;
  feeInfo: TransactionFee;
  tokenAccountRentExemptAmount?: string;
}

interface SolDurableNonceFromNode {
  authority: string;
  blockhash: string;
}

interface TokenAmount {
  amount: string;
  decimals: number;
  uiAmount: number;
  uiAmountString: string;
}

interface TokenAccountInfo {
  isNative: boolean;
  mint: string;
  owner: string;
  state: string;
  tokenAmount: TokenAmount;
}

interface TokenAccount {
  info: TokenAccountInfo;
  pubKey: string;
  tokenName?: string;
}

export interface SolRecoveryOptions extends MPCRecoveryOptions {
  durableNonce?: {
    publicKey: string;
    secretKey: string;
  };
  tokenContractAddress?: string;
  closeAtaAddress?: string;
  // destination address where token should be sent before closing the ATA address
  recoveryDestinationAtaAddress?: string;
  // nested ATA address (ATA whose owner is another ATA) to recover tokens from
  nestedAtaAddress?: string;
  // the ATA that owns the nested ATA (and where recovered tokens will be sent)
  ownerAtaAddress?: string;
  // the token mint address for both ATAs (required when recovering from nested ATA)
  tokenMintAddress?: string;
  programId?: string; // programId of the token
  apiKey?: string; // API key for node requests
  // Pre-resolved signing route; when set, skips per-call keycard decryption in recover().
  multisigTypeVersion?: 'MPCv2';
}

export interface SolConsolidationRecoveryOptions extends MPCConsolidationRecoveryOptions {
  durableNonces: {
    publicKeys: string[];
    secretKey: string;
  };
  tokenContractAddress?: string;
  apiKey?: string; // API key for node requests
  programId?: string; // programId of the token
}

const HEX_REGEX = /^[0-9a-fA-F]+$/;
// 'enabletoken' explains as AssociatedTokenAccountInitialization for plain ATA
// enables and as ConfidentialTransfer for CT enables (CreateATA + ConfigureAccount
// + VerifyPubkeyValidity — CHALO-1883).
const BLIND_SIGNING_TX_TYPES_TO_CHECK: Record<string, string[]> = {
  enabletoken: ['AssociatedTokenAccountInitialization', 'ConfidentialTransfer'],
};

/**
 * Get amount string corrected for architecture-specific endianness issues.
 *
 * On s390x (big-endian) architecture, the Solana transaction parser (via @solana/web3.js)
 * incorrectly reads little-endian u64 amounts as big-endian, resulting in corrupted values.
 *
 * This function corrects all amounts on s390x by swapping byte order to undo
 * the incorrect byte order that happened during transaction parsing.
 *
 * @param amount - The amount to check and potentially fix
 * @returns The corrected amount as a string
 */
export function getAmountBasedOnEndianness(amount: string | number): string {
  const amountStr = String(amount);

  // Only s390x architecture has this endianness issue
  const isS390x = process.arch === 's390x';
  if (!isS390x) {
    return amountStr;
  }

  try {
    const amountBN = BigInt(amountStr);
    // On s390x, the parser ALWAYS reads u64 as big-endian when it's actually little-endian
    // So we ALWAYS need to swap bytes to get the correct value
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64BE(amountBN, 0);
    const fixed = buf.readBigUInt64LE(0);
    return fixed.toString();
  } catch (e) {
    // If conversion fails, return original value
    return amountStr;
  }
}

export class Sol extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;

  constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Sol(bitgo, staticsCoin);
  }

  allowsAccountConsolidations(): boolean {
    return true;
  }

  supportsTss(): boolean {
    return true;
  }

  /** @inheritDoc */
  supportsMessageSigning(): boolean {
    return true;
  }

  /** @inheritDoc */
  validateSignableMessage(message: Pick<Message, 'messageRaw' | 'messageStandardType' | 'signerAddress'>): void {
    if (message.messageStandardType !== MessageStandardType.SIMPLE) {
      throw new Error(
        `SOL message signing supports only the ${MessageStandardType.SIMPLE} standard, got ${message.messageStandardType}`
      );
    }
    if (!message.signerAddress) {
      throw new Error('signerAddress is required to sign a SOL message');
    }
    if (!message.messageRaw) {
      throw new Error('messageRaw is required to sign a SOL message');
    }
    const messageBytes = Buffer.byteLength(message.messageRaw);
    if (messageBytes > MAX_SOL_MESSAGE_BYTES) {
      throw new Error(`SOL message exceeds maximum size: ${messageBytes} > ${MAX_SOL_MESSAGE_BYTES} bytes`);
    }
    // The signing stack (BGM_SOL_MESSAGE) signs only well-formed SIWS messages; reject
    // non-SIWS here so failures surface client-side instead of mid-ceremony.
    validateSiwsMessage(message.messageRaw);
  }

  /** inherited doc */
  getDefaultMultisigType(): MultisigType {
    return multisigTypes.tss;
  }

  getMPCAlgorithm(): MPCAlgorithm {
    return 'eddsa';
  }

  getChain(): string {
    return this._staticsCoin.name;
  }

  getFamily(): CoinFamily {
    return this._staticsCoin.family;
  }

  getFullName(): string {
    return this._staticsCoin.fullName;
  }

  getNetwork(): BaseNetwork {
    return this._staticsCoin.network;
  }

  getBaseFactor(): string | number {
    return Math.pow(10, this._staticsCoin.decimalPlaces);
  }

  verifyTxType(expectedTypeFromUserParams: string, actualTypeFromDecoded: string | undefined): void {
    const allowedTypes = BLIND_SIGNING_TX_TYPES_TO_CHECK[expectedTypeFromUserParams] ?? [];
    if (!actualTypeFromDecoded || !allowedTypes.includes(actualTypeFromDecoded)) {
      throw new Error(
        `Invalid transaction type on token enablement: expected "${allowedTypes.join(
          '" or "'
        )}", got "${actualTypeFromDecoded}".`
      );
    }
  }

  throwIfMissingTokenEnablementsOrReturn(explanation: TransactionExplanation): ITokenEnablement[] {
    if (!explanation.tokenEnablements || explanation.tokenEnablements.length === 0)
      throw new Error('Missing tx token enablements data on token enablement tx prebuild');
    return explanation.tokenEnablements;
  }

  throwIfMissingEnableTokenConfigOrReturn(txParams: TransactionParams): TokenEnablement[] {
    if (!txParams.enableTokens || txParams.enableTokens.length === 0) throw new Error('Missing enable token config');
    return txParams.enableTokens;
  }

  verifyTokenName(tokenEnablementsPrebuild: ITokenEnablement[], enableTokensConfig: TokenEnablement[]): void {
    enableTokensConfig.forEach((enableTokenConfig) => {
      const expectedTokenName = enableTokenConfig.name;
      tokenEnablementsPrebuild.forEach((tokenEnablement) => {
        if (!tokenEnablement.tokenName) throw new Error('Missing token name on token enablement tx');
        if (tokenEnablement.tokenName !== expectedTokenName)
          throw new Error(
            `Invalid token name: expected ${expectedTokenName}, got ${tokenEnablement.tokenName} on token enablement tx`
          );
      });
    });
  }

  async verifyTokenAddress(
    tokenEnablementsPrebuild: ITokenEnablement[],
    enableTokensConfig: TokenEnablement[]
  ): Promise<void> {
    for (const enableTokenConfig of enableTokensConfig) {
      const expectedTokenAddress = enableTokenConfig.address;
      const expectedTokenName = enableTokenConfig.name;

      if (!expectedTokenAddress) throw new Error('Missing token address on token enablement tx');
      if (!expectedTokenName) throw new Error('Missing token name on token enablement tx');

      for (const tokenEnablement of tokenEnablementsPrebuild) {
        let tokenMintAddress: Readonly<SolCoin> | undefined;
        try {
          tokenMintAddress = getSolTokenFromTokenName(expectedTokenName);
        } catch {
          throw new Error(`Unable to derive ATA for token address: ${expectedTokenAddress}`);
        }
        if (
          !tokenMintAddress ||
          tokenMintAddress.tokenAddress === undefined ||
          tokenMintAddress.programId === undefined
        ) {
          throw new Error(`Unable to get token mint address for ${expectedTokenName}`);
        }
        let ata: string;
        try {
          ata = await getAssociatedTokenAccountAddress(
            tokenMintAddress.tokenAddress,
            expectedTokenAddress,
            true,
            tokenMintAddress.programId
          );
        } catch {
          throw new Error(`Unable to derive ATA for token address: ${expectedTokenAddress}`);
        }
        if (ata !== tokenEnablement.address) {
          throw new Error(
            `Invalid token address: expected ${ata}, got ${tokenEnablement.address} on token enablement tx`
          );
        }
      }
    }
  }

  /**
   * For transactions typed as `CloseAssociatedTokenAccount` (includes SPL close-account and
   * recover-nested flows), enforce that rent / authority aligns with the wallet root when known.
   *
   * No-op when `walletRootAddress` is not provided (e.g. uninitialized wallets).
   */
  private verifyCloseAssociatedTokenAccountFamilyRoots(
    transaction: Transaction,
    walletRootAddress: string | undefined
  ): void {
    if (!walletRootAddress) {
      return;
    }

    const txJson = transaction.toJson();

    for (const instruction of txJson.instructionsData) {
      if (instruction.type === InstructionBuilderTypes.CloseAssociatedTokenAccount) {
        const closeInstruction = instruction as AtaClose;
        if (closeInstruction.params.destinationAddress !== walletRootAddress) {
          throw new Error(
            `Close ATA destination must be wallet root address. Expected ${walletRootAddress}, got ${closeInstruction.params.destinationAddress}`
          );
        }
      } else if (instruction.type === InstructionBuilderTypes.RecoverNestedAssociatedTokenAccount) {
        const recoverNestedInstruction = instruction as AtaRecoverNested;
        if (recoverNestedInstruction.params.walletAddress !== walletRootAddress) {
          throw new Error(
            `Recover nested wallet address must be wallet root address. Expected ${walletRootAddress}, got ${recoverNestedInstruction.params.walletAddress}`
          );
        }
      }
    }
  }

  /**
   * When the caller supplies `recipients` for a close-ATA prebuild, require they match the
   * on-chain ATA accounts being closed (order-independent) and carry zero amount (intent-only).
   * Recover-nested-only txs have no close instructions; this is a no-op in that case.
   */
  private verifyCloseAtaRecipientsMatchCloseInstructions(
    transaction: Transaction,
    recipients: TransactionRecipient[]
  ): void {
    const txJson = transaction.toJson();
    const closeAtaAccountAddresses = txJson.instructionsData
      .filter((inst) => inst.type === InstructionBuilderTypes.CloseAssociatedTokenAccount)
      .map((inst) => (inst as AtaClose).params.accountAddress);

    if (closeAtaAccountAddresses.length === 0) {
      return;
    }

    for (const recipient of recipients) {
      if (recipient.tokenName) {
        throw new Error('Close ATA recipients must not specify tokenName');
      }
      if (!new BigNumber(String(recipient.amount ?? '0')).isZero()) {
        throw new Error('Close ATA recipients must have zero amount');
      }
    }

    const sortedRecipients = [...recipients.map((r) => r.address)].sort();
    const sortedCloses = [...closeAtaAccountAddresses].sort();
    if (!_.isEqual(sortedRecipients, sortedCloses)) {
      throw new Error(
        'Close ATA txParams.recipients addresses must match the ATA account addresses in the transaction instructions'
      );
    }
  }

  private hasSolVersionedTransactionData(
    txParams: TransactionParams
  ): txParams is TransactionParams & { solVersionedTransactionData: SolVersionedTransactionData } {
    return 'solVersionedTransactionData' in txParams && txParams.solVersionedTransactionData !== undefined;
  }

  private hasSolInstructions(
    txParams: TransactionParams
  ): txParams is TransactionParams & { solInstructions: SolInstruction[] } {
    const p = txParams as unknown as { solInstructions?: unknown };
    return Array.isArray(p.solInstructions) && (p.solInstructions as unknown[]).length > 0;
  }

  /**
   * Compare the user-supplied solInstructions against the actual instructions in a CustomTx prebuild.
   * Exactly two server-added wrapper instructions are stripped by position before comparison:
   *   - Index 0: AdvanceNonceAccount (nonce infrastructure, never user-supplied). Only stripped
   *     if it is the very first instruction; any further AdvanceNonceAccount instructions are
   *     treated as user-supplied and must appear in solInstructions.
   *   - Last index: the 'WalletConnectDefiCustomTx' memo (CustomTx classification marker added
   *     by the server). Only stripped when it is the last instruction; a user-supplied memo at
   *     any other position is left in place and verified against solInstructions.
   * All other instructions — including ComputeBudget — are treated as user-supplied and must
   * appear in txParams.solInstructions exactly and in order.
   *
   * Note: the server never auto-adds ComputeBudget instructions for CustomTx. If ComputeBudget
   * instructions are present, the user included them in solInstructions.
   *
   * Throws if the instructions differ in count, programId, keys, or data.
   */
  private verifyCustomTxInstructions(transaction: Transaction, expectedInstructions: SolInstruction[]): void {
    const SYSTEM_PROGRAM_ID = SystemProgram.programId.toString();
    const MEMO_PROGRAM_ID = new SolPublicKey(MEMO_PROGRAM_PK).toString();
    const allInstructions = transaction.solTransaction.instructions;

    // Strip only index 0 if it is an AdvanceNonceAccount (server-added nonce infra).
    // A second AdvanceNonceAccount at any other position is NOT stripped and causes a
    // count mismatch, preventing a rogue injected nonce advance from being silently ignored.
    let startIdx = 0;
    if (allInstructions.length > 0) {
      const first = allInstructions[0];
      if (first.programId.toString() === SYSTEM_PROGRAM_ID) {
        try {
          if (SystemInstruction.decodeInstructionType(first) === 'AdvanceNonceAccount') {
            startIdx = 1;
          }
        } catch {
          // Not a recognised system instruction; treat as user-supplied
        }
      }
    }

    // Strip only the last instruction if it is the WalletConnectDefiCustomTx marker memo
    // (server-added CustomTx classifier). A user-supplied memo at any other position is NOT
    // stripped, so it must appear in solInstructions and will be verified byte-for-byte.
    let endIdx = allInstructions.length;
    if (endIdx > startIdx) {
      const last = allInstructions[endIdx - 1];
      if (
        last.programId.toString() === MEMO_PROGRAM_ID &&
        last.data.toString('utf-8').includes('WalletConnectDefiCustomTx')
      ) {
        endIdx--;
      }
    }

    const userInstructions = allInstructions.slice(startIdx, endIdx);

    if (userInstructions.length !== expectedInstructions.length) {
      throw new Error(
        `CustomTx prebuild instruction count mismatch: expected ${expectedInstructions.length}, got ${userInstructions.length}`
      );
    }

    for (let i = 0; i < expectedInstructions.length; i++) {
      const expected = expectedInstructions[i];
      const actual = userInstructions[i];

      if (actual.programId.toString() !== expected.programId) {
        throw new Error(
          `CustomTx prebuild instruction ${i} programId mismatch: expected ${
            expected.programId
          }, got ${actual.programId.toString()}`
        );
      }

      if (actual.keys.length !== expected.keys.length) {
        throw new Error(
          `CustomTx prebuild instruction ${i} key count mismatch: expected ${expected.keys.length}, got ${actual.keys.length}`
        );
      }

      for (let j = 0; j < expected.keys.length; j++) {
        const ak = actual.keys[j];
        const ek = expected.keys[j];
        if (ak.pubkey.toString() !== ek.pubkey || ak.isSigner !== ek.isSigner || ak.isWritable !== ek.isWritable) {
          throw new Error(`CustomTx prebuild instruction ${i} key ${j} mismatch`);
        }
      }

      // Normalize expected.data to Buffer using the same encoding logic as the builder
      let expectedData: Buffer;
      if (isValidBase64(expected.data)) {
        expectedData = Buffer.from(expected.data, 'base64');
      } else if (isValidHex(expected.data)) {
        expectedData = Buffer.from(expected.data, 'hex');
      } else {
        expectedData = Buffer.from(expected.data, 'utf8');
      }

      if (!actual.data.equals(expectedData)) {
        throw new Error(`CustomTx prebuild instruction ${i} data mismatch`);
      }
    }
  }

  private validateVersionedTransactionData(versionedData: SolVersionedTransactionData): VersionedTransactionData {
    if (!versionedData || typeof versionedData !== 'object') {
      throw new Error('solVersionedTransactionData must be an object');
    }

    if ('version' in versionedData && versionedData.version !== undefined && versionedData.version !== 0) {
      throw new Error(`unsupported versioned transaction version: ${String(versionedData.version)}`);
    }

    if (!Array.isArray(versionedData.versionedInstructions) || versionedData.versionedInstructions.length === 0) {
      throw new Error('versioned transaction must have at least one instruction');
    }

    if (!Array.isArray(versionedData.staticAccountKeys) || versionedData.staticAccountKeys.length === 0) {
      throw new Error('versioned transaction must have at least one static account key');
    }

    if (!versionedData.messageHeader || typeof versionedData.messageHeader !== 'object') {
      throw new Error('versioned transaction must have a message header');
    }

    const { numRequiredSignatures, numReadonlySignedAccounts, numReadonlyUnsignedAccounts } =
      versionedData.messageHeader;
    const staticLen = versionedData.staticAccountKeys.length;
    if (
      !Number.isInteger(numRequiredSignatures) ||
      numRequiredSignatures < 1 ||
      !Number.isInteger(numReadonlySignedAccounts) ||
      numReadonlySignedAccounts < 0 ||
      !Number.isInteger(numReadonlyUnsignedAccounts) ||
      numReadonlyUnsignedAccounts < 0 ||
      numReadonlySignedAccounts > numRequiredSignatures ||
      numRequiredSignatures + numReadonlyUnsignedAccounts > staticLen
    ) {
      throw new Error('versioned transaction has an invalid message header');
    }

    const seenStaticKeys = new Set<string>();
    for (const key of versionedData.staticAccountKeys) {
      let canonical: string;
      try {
        canonical = new SolPublicKey(key).toBase58();
      } catch {
        throw new Error(`versioned transaction contains invalid static account key: ${String(key)}`);
      }
      if (canonical !== key) {
        throw new Error(`versioned transaction contains non-canonical static account key: ${key}`);
      }
      if (seenStaticKeys.has(key)) {
        throw new Error(`versioned transaction contains duplicate static account key: ${key}`);
      }
      seenStaticKeys.add(key);
    }

    if (versionedData.addressLookupTables !== undefined && !Array.isArray(versionedData.addressLookupTables)) {
      throw new Error('versioned transaction addressLookupTables must be an array');
    }
    const addressLookupTables = versionedData.addressLookupTables ?? [];
    let lookupKeyCount = 0;
    for (const alt of addressLookupTables) {
      if (!alt || typeof alt !== 'object') {
        throw new Error('versioned transaction contains invalid address lookup table entry');
      }
      let canonicalAlt: string;
      try {
        canonicalAlt = new SolPublicKey(alt.accountKey).toBase58();
      } catch {
        throw new Error(`versioned transaction contains invalid ALT accountKey: ${String(alt.accountKey)}`);
      }
      if (canonicalAlt !== alt.accountKey) {
        throw new Error(`versioned transaction contains non-canonical ALT accountKey: ${alt.accountKey}`);
      }
      if (!Array.isArray(alt.writableIndexes) || !Array.isArray(alt.readonlyIndexes)) {
        throw new Error('versioned transaction ALT writableIndexes and readonlyIndexes must be arrays');
      }
      for (const idx of [...alt.writableIndexes, ...alt.readonlyIndexes]) {
        if (!Number.isInteger(idx) || idx < 0 || idx > 255) {
          throw new Error(`versioned transaction ALT contains invalid index: ${String(idx)}`);
        }
      }
      lookupKeyCount += alt.writableIndexes.length + alt.readonlyIndexes.length;
    }

    const totalAccountKeys = staticLen + lookupKeyCount;
    for (const ix of versionedData.versionedInstructions) {
      if (!ix || typeof ix !== 'object') {
        throw new Error('versioned transaction contains invalid instruction');
      }
      if (!Number.isInteger(ix.programIdIndex) || ix.programIdIndex < 0 || ix.programIdIndex >= staticLen) {
        throw new Error(`versioned transaction instruction has out-of-bounds programIdIndex: ${ix.programIdIndex}`);
      }
      if (!Array.isArray(ix.accountKeyIndexes)) {
        throw new Error('versioned transaction instruction accountKeyIndexes must be an array');
      }
      for (const idx of ix.accountKeyIndexes) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= totalAccountKeys) {
          throw new Error(`versioned transaction instruction has out-of-bounds accountKeyIndex: ${idx}`);
        }
      }
      if (typeof ix.data !== 'string') {
        throw new Error('versioned transaction instruction data must be a base58 string');
      }
      try {
        base58.decode(ix.data);
      } catch {
        throw new Error('versioned transaction instruction data is not valid base58');
      }
    }

    return {
      versionedInstructions: versionedData.versionedInstructions,
      addressLookupTables,
      staticAccountKeys: versionedData.staticAccountKeys,
      messageHeader: versionedData.messageHeader,
      recentBlockhash: versionedData.recentBlockhash,
    };
  }

  private decodeVersionedAdvanceNonceInstruction(message: MessageV0): DurableNonceParams | undefined {
    if (message.compiledInstructions.length === 0) {
      return undefined;
    }
    const ix0 = message.compiledInstructions[0];
    const staticKeys = message.staticAccountKeys;
    if (ix0.programIdIndex >= staticKeys.length) {
      return undefined;
    }
    if (staticKeys[ix0.programIdIndex].toBase58() !== SystemProgram.programId.toBase58()) {
      return undefined;
    }
    // SystemProgram.AdvanceNonceAccount discriminator is 4-byte little-endian uint32(4).
    if (ix0.data.length !== 4 || ix0.data[0] !== 4 || ix0.data[1] !== 0 || ix0.data[2] !== 0 || ix0.data[3] !== 0) {
      return undefined;
    }
    if (ix0.accountKeyIndexes.length !== 3) {
      return undefined;
    }
    const [nonceIdx, sysvarIdx, authIdx] = ix0.accountKeyIndexes;
    if (nonceIdx >= staticKeys.length || sysvarIdx >= staticKeys.length || authIdx >= staticKeys.length) {
      return undefined;
    }
    if (staticKeys[sysvarIdx].toBase58() !== SYSVAR_RECENT_BLOCKHASHES_PUBKEY.toBase58()) {
      return undefined;
    }

    const { numRequiredSignatures, numReadonlySignedAccounts, numReadonlyUnsignedAccounts } = message.header;
    const nonceIsWritable =
      nonceIdx < numRequiredSignatures - numReadonlySignedAccounts ||
      (nonceIdx >= numRequiredSignatures && nonceIdx < staticKeys.length - numReadonlyUnsignedAccounts);
    const authIsSigner = authIdx < numRequiredSignatures;
    if (!nonceIsWritable || !authIsSigner) {
      return undefined;
    }

    return {
      walletNonceAddress: staticKeys[nonceIdx].toBase58(),
      authWalletAddress: staticKeys[authIdx].toBase58(),
    };
  }

  private assertVersionedMessageMatchesData(message: MessageV0, expected: VersionedTransactionData): void {
    const { header } = message;
    if (
      header.numRequiredSignatures !== expected.messageHeader.numRequiredSignatures ||
      header.numReadonlySignedAccounts !== expected.messageHeader.numReadonlySignedAccounts ||
      header.numReadonlyUnsignedAccounts !== expected.messageHeader.numReadonlyUnsignedAccounts
    ) {
      throw new Error('Versioned transaction messageHeader does not match solVersionedTransactionData');
    }

    if (message.staticAccountKeys.length !== expected.staticAccountKeys.length) {
      throw new Error('Versioned transaction staticAccountKeys length does not match solVersionedTransactionData');
    }
    for (let i = 0; i < expected.staticAccountKeys.length; i++) {
      if (message.staticAccountKeys[i].toBase58() !== expected.staticAccountKeys[i]) {
        throw new Error(`Versioned transaction staticAccountKeys[${i}] does not match solVersionedTransactionData`);
      }
    }

    const expectedAlts = expected.addressLookupTables ?? [];
    if (message.addressTableLookups.length !== expectedAlts.length) {
      throw new Error('Versioned transaction addressTableLookups length does not match solVersionedTransactionData');
    }
    for (let i = 0; i < expectedAlts.length; i++) {
      const actualAlt = message.addressTableLookups[i];
      const expectedAlt = expectedAlts[i];
      if (
        actualAlt.accountKey.toBase58() !== expectedAlt.accountKey ||
        !_.isEqual(actualAlt.writableIndexes, expectedAlt.writableIndexes) ||
        !_.isEqual(actualAlt.readonlyIndexes, expectedAlt.readonlyIndexes)
      ) {
        throw new Error(`Versioned transaction addressTableLookups[${i}] does not match solVersionedTransactionData`);
      }
    }

    if (message.compiledInstructions.length !== expected.versionedInstructions.length) {
      throw new Error('Versioned transaction instruction count does not match solVersionedTransactionData');
    }
    for (let i = 0; i < expected.versionedInstructions.length; i++) {
      const actualIx = message.compiledInstructions[i];
      const expectedIx = expected.versionedInstructions[i];
      const expectedData = Buffer.from(base58.decode(expectedIx.data));
      if (
        actualIx.programIdIndex !== expectedIx.programIdIndex ||
        !_.isEqual(actualIx.accountKeyIndexes, expectedIx.accountKeyIndexes) ||
        !Buffer.from(actualIx.data).equals(expectedData)
      ) {
        throw new Error(`Versioned transaction instruction[${i}] does not match solVersionedTransactionData`);
      }
    }
  }

  /**
   * Fully deserialize a Solana v0 versioned transaction and verify its message
   * (header, staticAccountKeys, addressTableLookups, and compiledInstructions)
   * matches txParams.solVersionedTransactionData (or the exact deterministic
   * durable-nonce-injected form when Wallet Platform prepends AdvanceNonceAccount).
   *
   * Note: recentBlockhash is intentionally not pinned to versionedData.recentBlockhash
   * because Wallet Platform refreshes stale blockhashes before signing (DEFI-820).
   *
   * @param params - verification parameters
   * @returns true if verification passes
   */
  private async verifyVersionedTransaction(params: SolVerifyTransactionOptions): Promise<boolean> {
    const { txParams, txPrebuild, durableNonce, verification: verificationOptions } = params;
    const rawTx = txPrebuild.txBase64 || txPrebuild.txHex;

    if (!rawTx) {
      throw new Error('missing required tx prebuild property txBase64 or txHex');
    }

    if (!this.hasSolVersionedTransactionData(txParams)) {
      throw new Error('solVersionedTransactionData is required for versioned transaction verification');
    }

    if (txParams.type !== undefined && txParams.type !== 'customTx') {
      throw new Error('solVersionedTransactionData is only supported for customTx transactions');
    }

    if (txParams.recipients && txParams.recipients.length > 0) {
      throw new Error('recipients are not supported with solVersionedTransactionData');
    }

    if (txPrebuild.consolidateId !== undefined || verificationOptions?.consolidationToBaseAddress) {
      throw new Error('consolidations are not supported with solVersionedTransactionData');
    }

    const versionedData = this.validateVersionedTransactionData(txParams.solVersionedTransactionData);

    let txBytes: Buffer;
    if (HEX_REGEX.test(rawTx) && rawTx.length % 2 === 0) {
      txBytes = Buffer.from(rawTx, 'hex');
    } else if (/^[A-Za-z0-9+/]+={0,2}$/.test(rawTx)) {
      txBytes = Buffer.from(rawTx, 'base64');
    } else {
      throw new Error('failed to validate versioned transaction format: invalid raw transaction encoding');
    }

    if (txBytes.length < 1) {
      throw new Error('failed to validate versioned transaction format: transaction bytes are empty');
    }

    let deserializedTx: VersionedTransaction;
    try {
      deserializedTx = VersionedTransaction.deserialize(txBytes);
    } catch (error) {
      throw new Error(`failed to deserialize versioned transaction: ${error.message}`);
    }

    if (deserializedTx.version !== 0) {
      throw new Error(`transaction is not a v0 versioned transaction: got ${String(deserializedTx.version)}`);
    }

    const reserializedBytes = Buffer.from(deserializedTx.serialize());
    if (!reserializedBytes.equals(txBytes)) {
      throw new Error('versioned transaction has non-canonical encoding or trailing bytes');
    }

    const message = deserializedTx.message as MessageV0;
    const actualIxCount = message.compiledInstructions.length;
    const expectedIxCount = versionedData.versionedInstructions.length;

    if (actualIxCount === expectedIxCount) {
      this.assertVersionedMessageMatchesData(message, versionedData);

      if (durableNonce) {
        const decodedNonce = this.decodeVersionedAdvanceNonceInstruction(message);
        if (
          !decodedNonce ||
          decodedNonce.walletNonceAddress !== durableNonce.walletNonceAddress ||
          decodedNonce.authWalletAddress !== String(durableNonce.authWalletAddress)
        ) {
          throw new Error('Tx durableNonce does not match with param durableNonce');
        }
      }
    } else if (actualIxCount === expectedIxCount + 1) {
      const decodedNonce = this.decodeVersionedAdvanceNonceInstruction(message);
      if (!decodedNonce) {
        throw new Error('Versioned transaction contains unexpected extra instruction');
      }

      if (durableNonce) {
        if (
          decodedNonce.walletNonceAddress !== durableNonce.walletNonceAddress ||
          decodedNonce.authWalletAddress !== String(durableNonce.authWalletAddress)
        ) {
          throw new Error('Tx durableNonce does not match with param durableNonce');
        }
      } else {
        // Without an explicit durableNonce param, do not allow nonce injection to escalate
        // privileges of accounts already present in the user's staticAccountKeys.
        const origHeader = versionedData.messageHeader;
        const origStaticLen = versionedData.staticAccountKeys.length;
        const existingAuthIdx = versionedData.staticAccountKeys.indexOf(decodedNonce.authWalletAddress);
        if (existingAuthIdx >= origHeader.numRequiredSignatures) {
          throw new Error('Injected nonce authority cannot escalate an existing non-signer account to a signer');
        }
        const existingNonceIdx = versionedData.staticAccountKeys.indexOf(decodedNonce.walletNonceAddress);
        if (existingNonceIdx >= 0) {
          const wasReadonlySigner =
            existingNonceIdx >= origHeader.numRequiredSignatures - origHeader.numReadonlySignedAccounts &&
            existingNonceIdx < origHeader.numRequiredSignatures;
          const wasReadonlyNonSigner = existingNonceIdx >= origStaticLen - origHeader.numReadonlyUnsignedAccounts;
          if (wasReadonlySigner || wasReadonlyNonSigner) {
            throw new Error('Injected nonce account cannot escalate an existing read-only account to writable');
          }
        }
      }

      const expectedWithNonce = injectVersionedNonceAdvanceInstruction(versionedData, decodedNonce);
      this.assertVersionedMessageMatchesData(message, expectedWithNonce);
    } else {
      throw new Error('Versioned transaction instruction count does not match solVersionedTransactionData');
    }

    const declaredFeePayer =
      params.feePayer ??
      (typeof txParams === 'object' &&
      txParams !== null &&
      'feePayer' in txParams &&
      typeof txParams.feePayer === 'string'
        ? txParams.feePayer
        : undefined);
    const actualFeePayer = message.staticAccountKeys[0].toBase58();
    if (declaredFeePayer && actualFeePayer !== declaredFeePayer) {
      throw new Error(
        `Tx fee payer ${actualFeePayer} does not match the declared sponsored fee payer ${declaredFeePayer}`
      );
    }

    const walletRootAddress = params.wallet?.coinSpecific()?.rootAddress;
    if (walletRootAddress) {
      const requiredSigners = message.staticAccountKeys
        .slice(0, message.header.numRequiredSignatures)
        .map((key) => key.toBase58());
      if (!requiredSigners.includes(walletRootAddress)) {
        throw new Error('Wallet root address is not a required signer of the versioned transaction');
      }
    }

    return true;
  }

  /**
   * The enterprise fee address recorded on the wallet, if any.
   *
   * Read defensively: wallet objects built from partial data (or test doubles) may have no toJSON, and a wallet that
   * was never given a fee address must behave exactly as before.
   */
  private getWalletFeeAddress(wallet: SolVerifyTransactionOptions['wallet']): string | undefined {
    try {
      const walletData = typeof wallet?.toJSON === 'function' ? (wallet.toJSON() as unknown) : undefined;
      const feeAddress = (walletData as { feeAddress?: unknown } | undefined)?.feeAddress;
      return typeof feeAddress === 'string' && feeAddress.length > 0 ? feeAddress : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Whether the outputs of a staking transaction are only those its type produces: at most one. A deactivation has no
   * output at all (full unstake, Jito unstake) or one, the rent that funds the new unstaking account of a partial
   * unstake, and that output must go to that unstaking account. Anything else, such as a transfer to another address
   * appended to a deactivation, is not an expected output.
   */
  private stakingOutputsAreExpected(transaction: Transaction, outputs: { address: string }[]): boolean {
    if (outputs.length > 1) {
      return false;
    }
    if (outputs.length === 0 || transaction.type !== TransactionType.StakingDeactivate) {
      return true;
    }
    const deactivate = transaction
      .toJson()
      .instructionsData.find((instruction) => instruction.type === InstructionBuilderTypes.StakingDeactivate) as
      | StakingDeactivate
      | undefined;
    return (
      deactivate?.params.unstakingAddress !== undefined && outputs[0].address === deactivate.params.unstakingAddress
    );
  }

  /**
   * Compares the recipients of a Marinade unstake intent with the transfer the transaction makes. The transaction has
   * no explained outputs (see getMarinadeUnstakeTransfer), so the transfer is the only thing the recipients can name:
   * exactly one recipient, paid to the transfer's destination, for the transfer's amount, and not a token.
   */
  private verifyMarinadeUnstakeRecipient(
    transfer: NonNullable<ReturnType<typeof getMarinadeUnstakeTransfer>>,
    recipients: {
      address: string;
      amount: string | number;
      tokenName?: string;
      tokenAddress?: string;
      programId?: string;
    }[]
  ): void {
    if (recipients.length !== 1) {
      throw new Error('Marinade unstake must have exactly one recipient');
    }
    const [recipient] = recipients;
    if (
      recipient.tokenName !== undefined ||
      recipient.tokenAddress !== undefined ||
      recipient.programId !== undefined
    ) {
      throw new Error('Marinade unstake recipient must not be a token transfer');
    }
    if (recipient.address !== transfer.toPubkey.toString()) {
      throw new Error('Marinade unstake recipient does not match the transaction transfer');
    }
    if (!new BigNumber(String(recipient.amount)).isEqualTo(new BigNumber(transfer.lamports.toString()))) {
      throw new Error('Marinade unstake recipient amount does not match the transaction transfer');
    }
  }

  /**
   * The single address a CT token enablement intent is for, with the token names it asks for, or undefined when the
   * intent does not name exactly one address. The addresses come from `enableTokens[].address`, or from the intent
   * recipients that the signing step passes when `enableTokens` is absent.
   */
  private getCtEnablementIntent(
    txParams: SolVerifyTransactionOptions['txParams']
  ): { owner: string; tokenNames: Set<string> } | undefined {
    const enableTokens = txParams.enableTokens ?? [];
    const entries = enableTokens.length
      ? enableTokens.map((t) => ({ address: t.address, tokenName: t.name }))
      : (txParams.recipients ?? []).map((r) => ({ address: r.address, tokenName: r.tokenName }));
    const owners = new Set(entries.map((entry) => entry.address));
    const [owner] = owners;
    if (owners.size !== 1 || !owner) {
      return undefined;
    }
    const tokenNames = new Set(entries.map((entry) => entry.tokenName).filter((name): name is string => !!name));
    return { owner, tokenNames };
  }

  /**
   * For a confidential-transfer token enablement, returns the address that owns the token accounts being created, or
   * undefined when it cannot be bound to the intent. Undefined never fails verification by itself: the caller then
   * applies the usual wallet-root fee payer rule.
   *
   * The owner is returned only when the transaction moves no funds (it has no outputs), every ATA creation in it is
   * owned by the address the intent names, creates exactly the ATA derived for that address, and names the token the
   * intent asked for.
   *
   * Who pays is deliberately not tied to one party, so the check holds whichever way wallet-platform funds the setup:
   * every ATA creation must be paid by the transaction's own fee payer, and that fee payer must be one of
   * - the owner (the owner funds its own setup, as wallet-platform does today),
   * - the wallet root (the root funds it, as for a regular token enablement),
   * - the wallet's enterprise fee address (`wallet.feeAddress`, a sponsored setup), or
   * - the fee payer the caller declared (the exact match against it is enforced by verifyTransaction itself).
   * A fee payer outside that set makes the owner unverified.
   */
  private async getVerifiedCtEnablementOwner(
    transaction: Transaction,
    explainedTx: TransactionExplanation,
    txParams: SolVerifyTransactionOptions['txParams'],
    allowedFeePayers: (string | undefined)[]
  ): Promise<string | undefined> {
    const intent = this.getCtEnablementIntent(txParams);
    if (!intent || explainedTx.outputs.length) {
      return undefined;
    }
    const { owner, tokenNames } = intent;

    // Read the ATA creations from the raw instructions: when a transaction is parsed from bytes (as at signing) the
    // decoded instructionsData carries no ATA details, because those only survive from the builder's metadata.
    const ataInstructions = transaction.solTransaction.instructions.filter(
      (ix) => ix.programId.toString() === ASSOCIATED_TOKEN_PROGRAM_ID.toString()
    );
    if (!ataInstructions.length) {
      return undefined;
    }
    if (tokenNames.size) {
      const enabledTokenNames = (explainedTx.tokenEnablements ?? []).map((t) => t.tokenName);
      if (!enabledTokenNames.length || enabledTokenNames.some((name) => !name || !tokenNames.has(name))) {
        return undefined;
      }
    }
    const feePayer = transaction.toJson().feePayer;
    if (!feePayer || ![owner, ...allowedFeePayers].includes(feePayer)) {
      return undefined;
    }
    // Create ATA account order: payer, ata, owner, mint, system program, token program.
    for (const ix of ataInstructions) {
      const [payer, ata, ataOwner, mint, , tokenProgram] = ix.keys.map((key) => key.pubkey.toString());
      if (!tokenProgram || payer !== feePayer || ataOwner !== owner) {
        return undefined;
      }
      try {
        const expectedAta = await getAssociatedTokenAccountAddress(mint, owner, true, tokenProgram);
        if (expectedAta !== ata) {
          return undefined;
        }
      } catch {
        // An address or program that cannot be derived from is not one the intent can name.
        return undefined;
      }
    }
    return owner;
  }

  /**
   * Validate every Authorize instruction in a staking authorize transaction against the intent.
   *
   * Fails closed: missing intent fields (`newWithdrawPublicKey`, `stakeAccount`) or wallet root
   * address abort verification. Every Authorize instruction is validated so a second instruction
   * cannot re-authorize an unrelated stake account or hand staker authority to an attacker.
   *
   * The `authorize` intent is strictly a withdraw-authority handover: every instruction, Staker included,
   * must move authority to `newWithdrawPublicKey`, so a staker-only rotation or a Staker/Withdrawer pair to
   * different targets is rejected. A future staker-rotation intent needs its own validator.
   *
   * The optional lockup custodian on an Authorize instruction is not compared to the intent: it is a
   * signer-only account that authorizes changes while a lockup is in force and receives no authority itself.
   */
  private verifyStakingAuthorizeInstructions(
    transaction: Transaction,
    txParams: TransactionParams,
    walletRootAddress: string | undefined
  ): void {
    if (!txParams.newWithdrawPublicKey) {
      throw new InvalidTransactionError(
        'StakingAuthorize intent is missing newWithdrawPublicKey, cannot verify withdraw authority'
      );
    }
    if (!txParams.stakeAccount) {
      throw new InvalidTransactionError('StakingAuthorize intent is missing stakeAccount, cannot verify stake account');
    }
    if (!walletRootAddress) {
      throw new InvalidTransactionError('StakingAuthorize verification requires the wallet root address');
    }

    const authorizeInstructions = transaction
      .toJson()
      .instructionsData.filter(
        (instruction): instruction is StakingAuthorize => instruction.type === InstructionBuilderTypes.StakingAuthorize
      )
      .map((instruction) => instruction.params);

    if (authorizeInstructions.length === 0) {
      throw new InvalidTransactionError('StakingAuthorize transaction contains no authorize instructions');
    }

    let withdrawerChanges = 0;
    for (const params of authorizeInstructions) {
      if (params.stakingAddress !== txParams.stakeAccount) {
        throw new InvalidTransactionError(
          `StakingAuthorize stakingAddress does not match intended stakeAccount: expected ${txParams.stakeAccount} but got ${params.stakingAddress}`
        );
      }
      if (params.oldAuthorizeAddress !== walletRootAddress) {
        throw new InvalidTransactionError(
          `StakingAuthorize oldAuthorizeAddress does not match wallet root address: expected ${walletRootAddress} but got ${params.oldAuthorizeAddress}`
        );
      }
      if (params.newAuthorizeAddress !== txParams.newWithdrawPublicKey) {
        throw new InvalidTransactionError(
          `StakingAuthorize newAuthorizeAddress does not match intended newWithdrawPublicKey: expected ${
            txParams.newWithdrawPublicKey
          } but got ${params.newAuthorizeAddress} (${params.authorizeType ?? 'unknown'} authority)`
        );
      }
      if (params.authorizeType === 'Withdrawer') {
        withdrawerChanges++;
      }
    }

    if (withdrawerChanges === 0) {
      throw new InvalidTransactionError(
        'StakingAuthorize transaction does not transfer the withdraw authority: <no withdraw authority change>'
      );
    }
  }

  /**
   * Collect expected stake account addresses from `txParams.stakingAddress` / `txParams.stakingAddresses`.
   */
  private collectExpectedStakeAccounts(txParams: TransactionParams): Set<string> {
    const expected = new Set<string>();
    if (typeof txParams.stakingAddress === 'string' && txParams.stakingAddress !== '') {
      expected.add(txParams.stakingAddress);
    }
    if (Array.isArray(txParams.stakingAddresses)) {
      for (const addr of txParams.stakingAddresses) {
        if (typeof addr === 'string' && addr !== '') {
          expected.add(addr);
        }
      }
    }
    return expected;
  }

  /**
   * Validate every StakingDelegate instruction against the declared `delegate` intent.
   *
   * Fails closed on missing `validatorAddress`, `stakingAddress`/`stakingAddresses`, or wallet root.
   */
  private verifyStakingDelegateInstructions(
    transaction: Transaction,
    txParams: TransactionParams,
    walletRootAddress: string | undefined
  ): void {
    if (!txParams.validatorAddress) {
      throw new InvalidTransactionError('StakingDelegate intent is missing validatorAddress, cannot verify validator');
    }
    const expectedStakeAccounts = this.collectExpectedStakeAccounts(txParams);
    if (expectedStakeAccounts.size === 0) {
      throw new InvalidTransactionError(
        'StakingDelegate intent is missing stakingAddress or stakingAddresses, cannot verify stake account'
      );
    }
    if (!walletRootAddress) {
      throw new InvalidTransactionError('StakingDelegate verification requires the wallet root address');
    }

    const delegateInstructions = transaction
      .toJson()
      .instructionsData.filter(
        (instruction): instruction is StakingDelegate => instruction.type === InstructionBuilderTypes.StakingDelegate
      )
      .map((instruction) => instruction.params);

    if (delegateInstructions.length === 0) {
      throw new InvalidTransactionError('StakingDelegate transaction contains no delegate instructions');
    }

    const seenStakeAccounts = new Set<string>();
    for (const params of delegateInstructions) {
      if (params.validator !== txParams.validatorAddress) {
        throw new InvalidTransactionError(
          `StakingDelegate validator does not match intended validatorAddress: expected ${txParams.validatorAddress} but got ${params.validator}`
        );
      }
      if (!expectedStakeAccounts.has(params.stakingAddress)) {
        throw new InvalidTransactionError(
          `StakingDelegate stakingAddress ${params.stakingAddress} is not in intended stake accounts`
        );
      }
      if (params.fromAddress !== walletRootAddress) {
        throw new InvalidTransactionError(
          `StakingDelegate authority does not match wallet root address: expected ${walletRootAddress} but got ${params.fromAddress}`
        );
      }
      seenStakeAccounts.add(params.stakingAddress);
    }

    if (seenStakeAccounts.size !== expectedStakeAccounts.size) {
      throw new InvalidTransactionError(
        `StakingDelegate transaction covers ${seenStakeAccounts.size} stake account(s), expected ${expectedStakeAccounts.size}`
      );
    }
  }

  /**
   * Validate every StakingDeactivate instruction against the declared `deactivate` intent.
   *
   * Fails closed on missing `stakingAddress`/`stakingAddresses` or wallet root, and rejects
   * unexpected outputs (e.g. an appended transfer).
   */
  private verifyStakingDeactivateInstructions(
    transaction: Transaction,
    explainedTx: SolLibTransactionExplanation,
    txParams: TransactionParams,
    walletRootAddress: string | undefined
  ): void {
    const expectedStakeAccounts = this.collectExpectedStakeAccounts(txParams);
    if (expectedStakeAccounts.size === 0) {
      throw new InvalidTransactionError(
        'StakingDeactivate intent is missing stakingAddress or stakingAddresses, cannot verify stake account'
      );
    }
    if (!walletRootAddress) {
      throw new InvalidTransactionError('StakingDeactivate verification requires the wallet root address');
    }
    if (!this.stakingOutputsAreExpected(transaction, explainedTx.outputs)) {
      throw new InvalidTransactionError('StakingDeactivate transaction contains unexpected outputs');
    }

    const deactivateInstructions = transaction
      .toJson()
      .instructionsData.filter(
        (instruction): instruction is StakingDeactivate =>
          instruction.type === InstructionBuilderTypes.StakingDeactivate
      )
      .map((instruction) => instruction.params);

    if (deactivateInstructions.length === 0) {
      throw new InvalidTransactionError('StakingDeactivate transaction contains no deactivate instructions');
    }

    const seenStakeAccounts = new Set<string>();
    for (const params of deactivateInstructions) {
      if (!expectedStakeAccounts.has(params.stakingAddress)) {
        throw new InvalidTransactionError(
          `StakingDeactivate stakingAddress ${params.stakingAddress} is not in intended stake accounts`
        );
      }
      if (params.fromAddress !== walletRootAddress) {
        throw new InvalidTransactionError(
          `StakingDeactivate authority does not match wallet root address: expected ${walletRootAddress} but got ${params.fromAddress}`
        );
      }
      seenStakeAccounts.add(params.stakingAddress);
    }

    if (seenStakeAccounts.size !== expectedStakeAccounts.size) {
      throw new InvalidTransactionError(
        `StakingDeactivate transaction covers ${seenStakeAccounts.size} stake account(s), expected ${expectedStakeAccounts.size}`
      );
    }
  }

  private extractNoRecipientVerifyContext(context: unknown): {
    explainedTx: SolLibTransactionExplanation;
    transaction: Transaction;
    walletRootAddress: string | undefined;
  } {
    if (
      typeof context !== 'object' ||
      context === null ||
      !('transaction' in context) ||
      !('explainedTx' in context) ||
      !(context.transaction instanceof Transaction)
    ) {
      throw new InvalidTransactionError('Missing decoded SOL transaction context for no-recipient intent validation');
    }
    const walletRootAddress =
      'walletRootAddress' in context && typeof context.walletRootAddress === 'string'
        ? context.walletRootAddress
        : undefined;
    return {
      explainedTx: context.explainedTx as SolLibTransactionExplanation,
      transaction: context.transaction,
      walletRootAddress,
    };
  }

  /**
   * Authorize and delegate txs move no funds. The parsers already reject unexpected instructions; this is defense
   * in depth so their safety does not rest on the parsers staying strict.
   */
  private assertNoOutputs(explainedTx: SolLibTransactionExplanation, label: string): void {
    if (explainedTx.outputs.length > 0) {
      throw new InvalidTransactionError(`${label} transaction must not contain outputs`);
    }
  }

  /** @inheritDoc */
  getNoRecipientIntentValidators(): Record<string, NoRecipientIntentSpec> {
    return {
      authorize: {
        expectedDecodedTypes: [
          TransactionType[TransactionType.StakingAuthorize],
          TransactionType[TransactionType.StakingAuthorizeRaw],
        ],
        verifyIntentFields: (context, txParams) => {
          const { explainedTx, transaction, walletRootAddress } = this.extractNoRecipientVerifyContext(context);
          this.assertNoOutputs(explainedTx, 'StakingAuthorize');
          this.verifyStakingAuthorizeInstructions(transaction, txParams, walletRootAddress);
        },
      },
      delegate: {
        expectedDecodedTypes: [TransactionType[TransactionType.StakingDelegate]],
        verifyIntentFields: (context, txParams) => {
          const { explainedTx, transaction, walletRootAddress } = this.extractNoRecipientVerifyContext(context);
          this.assertNoOutputs(explainedTx, 'StakingDelegate');
          this.verifyStakingDelegateInstructions(transaction, txParams, walletRootAddress);
        },
      },
      deactivate: {
        expectedDecodedTypes: [TransactionType[TransactionType.StakingDeactivate]],
        verifyIntentFields: (context, txParams) => {
          const { explainedTx, transaction, walletRootAddress } = this.extractNoRecipientVerifyContext(context);
          this.verifyStakingDeactivateInstructions(transaction, explainedTx, txParams, walletRootAddress);
        },
      },
    };
  }

  async verifyTransaction(params: SolVerifyTransactionOptions): Promise<boolean> {
    // asset name to transfer amount map
    const totalAmount: Record<string, BigNumber> = {};
    const coinConfig = coins.get(this.getChain());
    const {
      txParams: txParams,
      txPrebuild: txPrebuild,
      memo: memo,
      durableNonce: durableNonce,
      verification: verificationOptions,
    } = params;

    if (this.hasSolVersionedTransactionData(txParams)) {
      return this.verifyVersionedTransaction(params);
    }

    const transaction = new Transaction(coinConfig);
    // Allow unsupported tokens (not in static map) to use their mint address as tokenName during parsing
    transaction.setUseTokenAddressTokenName(true);
    const rawTx = txPrebuild.txBase64 || txPrebuild.txHex;
    const consolidateId = txPrebuild.consolidateId;

    const walletRootAddress = params.wallet.coinSpecific()?.rootAddress;

    if (!rawTx) {
      throw new Error('missing required tx prebuild property txBase64 or txHex');
    }

    let rawTxBase64 = rawTx;
    if (HEX_REGEX.test(rawTx)) {
      rawTxBase64 = Buffer.from(rawTx, 'hex').toString('base64');
    }
    transaction.fromRawTransaction(rawTxBase64);
    const explainedTx = transaction.explainTransaction();
    const isCloseAssociatedTokenAccountTx = transaction.type === TransactionType.CloseAssociatedTokenAccount;
    const walletFeeAddress = this.getWalletFeeAddress(params.wallet);
    // A consolidation that only the TSS signing step can recognise: it re-verifies from the transaction request alone,
    // so the txPrebuild carries no consolidateId and no verification options, and txParams.type (taken from the
    // persisted intent) is the only signal. The intent recipients of a consolidation describe only its native leg and
    // buffered amounts, so they cannot be compared with the transaction, and its fee payer is the swept address or the
    // enterprise fee address (or a gas tank), never the wallet root, so who pays is deliberately not checked here, as
    // for consolidateId. This path is taken only when the old rules would reject the fee payer anyway: a consolidation
    // paid by the wallet root keeps the strict recipient comparison below, and a fee payer the caller declared is
    // still matched exactly.
    // txParams.type is caller-controlled on the client path (at signing it comes from the persisted intent), so it is
    // not what keeps funds safe: every output must go to the wallet root or its token account, whatever the label.
    const isConsolidationByTxParamsType =
      consolidateId === undefined &&
      (txParams.type === 'consolidate' || txParams.type === 'consolidateToken') &&
      !isCloseAssociatedTokenAccountTx &&
      transaction.type === TransactionType.Send &&
      !!walletRootAddress &&
      transaction.toJson().feePayer !== walletRootAddress;
    if (isConsolidationByTxParamsType && explainedTx.outputs.length === 0) {
      throw new Error('Consolidation transaction must contain at least one output');
    }
    // A stake activation, a partial unstake (split + deactivate) and a claim (withdraw) each have one output, but their
    // intent has no recipient to name: staking intents carry `recipients: []`, and the TSS signing step passes that on
    // as an empty list, not as undefined. Comparing an empty list with that output can never match, so it is treated as
    // "no recipients", exactly like a staking intent without a recipients field. That is allowed only while the
    // outputs are the ones the transaction type itself produces (see stakingOutputsAreExpected): a deactivation may
    // legitimately carry a transfer, so an extra output must still reach the strict comparison below. Every other
    // transaction type keeps the strict comparison, and a non-empty list is still compared.
    const isStakingWithoutRecipients =
      (transaction.type === TransactionType.StakingActivate ||
        transaction.type === TransactionType.StakingDeactivate ||
        transaction.type === TransactionType.StakingWithdraw) &&
      Array.isArray(txParams.recipients) &&
      txParams.recipients.length === 0 &&
      this.stakingOutputsAreExpected(transaction, explainedTx.outputs);

    // CustomTx-specific verification (CHALO-2055):
    //
    // Exploit 2: A malicious prebuild can use the 'WalletConnectDefiCustomTx' memo to launder
    // Transfer/TokenTransfer instructions into CustomTx classification, bypassing the consolidation
    // output check (which loops over zero outputs for CustomTx). Reject any CustomTx consolidation.
    //
    // Exploit 1: When the user supplied solInstructions, compare them byte-for-byte against the
    // prebuild to prevent an attacker from substituting arbitrary instructions (drain, Approve, etc.)
    // while the wallet signs without noticing.
    if (transaction.type === TransactionType.CustomTx) {
      if (consolidateId !== undefined) {
        throw new Error('CustomTx transactions are not valid for consolidation');
      }
      if (this.hasSolInstructions(txParams)) {
        this.verifyCustomTxInstructions(transaction, txParams.solInstructions);
      }
    }

    // A Marinade unstake produces no explained outputs, so the only thing tying its transfer to this wallet
    // is the source. The source is the wallet root, not the fee payer, since sponsored fee payers exist.
    const marinadeUnstakeTransfer =
      transaction.type === TransactionType.StakingDeactivate
        ? getMarinadeUnstakeTransfer(transaction.solTransaction.instructions)
        : undefined;
    if (marinadeUnstakeTransfer && marinadeUnstakeTransfer.fromPubkey.toString() !== walletRootAddress) {
      throw new Error('Marinade unstake transfer must be sent from the wallet root address');
    }
    // The intent of a Marinade unstake names the order address and amount it pays as its one recipient, but the
    // transaction explains with no outputs, so the strict comparison below can never match it. Its transfer is
    // compared with the recipient directly instead: a genuine Marinade unstake (see getMarinadeUnstakeTransfer) with a
    // recipients list must carry exactly one recipient that is the transfer's destination and amount. A list that does
    // not match is rejected here, and every other transaction type keeps the strict comparison.
    const marinadeUnstakeRecipients =
      marinadeUnstakeTransfer !== undefined && Array.isArray(txParams.recipients) && txParams.recipients.length > 0
        ? txParams.recipients
        : undefined;
    const isMarinadeUnstakeWithRecipient = marinadeUnstakeRecipients !== undefined;
    if (marinadeUnstakeTransfer && marinadeUnstakeRecipients) {
      this.verifyMarinadeUnstakeRecipient(marinadeUnstakeTransfer, marinadeUnstakeRecipients);
    }
    // The PrepareForRevoke memo carries the user and the unstake amount, which the transfer checks above do not
    // bind. The signing step hands the intent's memo in through txParams (resolveEffectiveTxParams), not through the
    // top-level memo compared below, so compare it here whenever it is present.
    const intentMemo = txParams.memo?.value;
    if (marinadeUnstakeTransfer && intentMemo !== undefined && intentMemo !== explainedTx.memo) {
      throw new Error('Marinade unstake memo does not match the transaction memo');
    }

    if (txParams.type === 'enabletoken' && verificationOptions?.verifyTokenEnablement) {
      this.verifyTxType(txParams.type, explainedTx.type);
      const tokenEnablementsPrebuild = this.throwIfMissingTokenEnablementsOrReturn(explainedTx);
      const enableTokensConfig = this.throwIfMissingEnableTokenConfigOrReturn(txParams);

      this.verifyTokenName(tokenEnablementsPrebuild, enableTokensConfig);
      await this.verifyTokenAddress(tokenEnablementsPrebuild, enableTokensConfig);
    }

    if (isCloseAssociatedTokenAccountTx) {
      this.verifyCloseAssociatedTokenAccountFamilyRoots(transaction, walletRootAddress);
      if (txParams.recipients !== undefined) {
        this.verifyCloseAtaRecipientsMatchCloseInstructions(transaction, txParams.recipients);
      }
    }

    const noRecipientValidators = this.getNoRecipientIntentValidators();
    const hasRegisteredNoRecipientValidator =
      typeof txParams.type === 'string' && Object.prototype.hasOwnProperty.call(noRecipientValidators, txParams.type);
    // A decoded StakingAuthorize / StakingAuthorizeRaw / StakingDelegate always requires a validator, even when the
    // declared type is missing or points elsewhere, so a mislabelled prebuild cannot skip its checks. A decoded
    // StakingDeactivate is validated only when the declared type is registered ('deactivate'): an unstake (native,
    // Marinade, Jito) legitimately decodes to it with declared types this table does not cover, and binding those
    // paths to the intent's stake accounts is deliberately left to a follow-up. Until then, any declared recipient
    // list — empty included — still constrains it through isStakingWithoutRecipients / stakingOutputsAreExpected
    // and the recipient comparison below.
    const requiresNoRecipientValidator =
      hasRegisteredNoRecipientValidator ||
      transaction.type === TransactionType.StakingAuthorize ||
      transaction.type === TransactionType.StakingAuthorizeRaw ||
      transaction.type === TransactionType.StakingDelegate;
    if (requiresNoRecipientValidator) {
      verifyNoRecipientIntent(
        noRecipientValidators,
        txParams,
        { explainedTx, transaction, walletRootAddress },
        TransactionType[transaction.type]
      );
    }

    // Confidential-transfer (CT) token enablement is verified as its own case so the rules of every other intent and
    // transaction type stay untouched. At signing, txParams.type is the persisted intentType ('enableToken') and the
    // recipients are the intent's zero-amount recipient, neither of which the generic checks below can explain.
    // The fee payer wallet-platform declared for this transaction, if any. A declared fee payer is always matched
    // exactly further down, so a CT enablement may be paid by it too (a future sponsored setup).
    const declaredFeePayer =
      params.feePayer ??
      (typeof txParams === 'object' &&
      txParams !== null &&
      'feePayer' in txParams &&
      typeof txParams.feePayer === 'string'
        ? txParams.feePayer
        : undefined);
    const isCtEnablementTx =
      (txParams.type === 'enabletoken' || txParams.type === 'enableToken') &&
      explainedTx.type === TransactionType[TransactionType.ConfidentialTransfer];
    const ctEnablementOwner = isCtEnablementTx
      ? await this.getVerifiedCtEnablementOwner(transaction, explainedTx, txParams, [
          walletRootAddress,
          walletFeeAddress,
          declaredFeePayer,
        ])
      : undefined;
    // A CT enablement is exempt from the generic recipient checks only once its owner is verified; otherwise it keeps
    // the strict rules of every other intent.
    const isTokenEnablementTx = txParams.type === 'enabletoken' || !!ctEnablementOwner;
    // A CT spend (transfer, withdraw, deposit) explains with no outputs: the amount and destination live in the
    // proof and the token program instruction, not in a plain transfer, and a withdraw or deposit has no destination
    // at all. The sendMany recipient (token, amount, destination) therefore cannot be matched against explained outputs.
    // The exemption needs the prebuild to declare confidentialTransfer AND the transaction to be a CT that creates no
    // token account AND to hold nothing but CT, proof, compute-budget, memo and nonce instructions, so any other type,
    // a CT-looking wire that also enables a token, or one with an extra instruction (a spend added next to the CT
    // ones does not show up in the explained outputs) keeps the strict comparison and is refused.
    const isCtSpendTx =
      txParams.type === 'confidentialTransfer' &&
      explainedTx.type === TransactionType[TransactionType.ConfidentialTransfer] &&
      (explainedTx.tokenEnablements?.length ?? 0) === 0 &&
      isConfidentialTransferSpendInstructionSet(transaction.solTransaction.instructions);
    // A prebuild that declares confidentialTransfer must be a plain CT spend, with or without recipients: a shield or
    // an unshield carries none, so the recipient checks below never run for it and would otherwise sign anything.
    if (txParams.type === 'confidentialTransfer' && !isCtSpendTx) {
      throw new Error(
        'confidentialTransfer prebuild is not a confidential transfer spend: it must hold only confidential-transfer, proof, compute-budget, memo and nonce-advance instructions and enable no token'
      );
    }
    // users do not input recipients for consolidation requests as they are generated by the server
    // Close-ATA txs do not populate explainedTx.outputs; recipients carry ATA addresses for intent only.
    if (
      txParams.recipients !== undefined &&
      !isTokenEnablementTx &&
      !isCtSpendTx &&
      !isCloseAssociatedTokenAccountTx &&
      !isConsolidationByTxParamsType &&
      !isStakingWithoutRecipients &&
      !isMarinadeUnstakeWithRecipient
    ) {
      const filteredRecipients = txParams.recipients?.map((recipient) =>
        _.pick(recipient, ['address', 'amount', 'tokenName', 'tokenAddress', 'programId'])
      );
      const filteredOutputs = explainedTx.outputs.map((output) => _.pick(output, ['address', 'amount', 'tokenName']));

      if (filteredRecipients.length !== filteredOutputs.length) {
        throw new Error('Number of tx outputs does not match with number of txParams recipients');
      }

      // For each recipient, check if it's a token tx (tokenName will exist if so)
      // If it is a token tx, verify that the recipient address equals the derived address from explainedTx
      // Derive the ATA if it is a native address and confirm it is equal to the explained tx recipient
      const recipientChecks = await Promise.all(
        filteredRecipients.map(async (recipientFromUser, index) => {
          const recipientFromTx = filteredOutputs[index]; // This address should be an ATA

          // Compare the BigNumber values because amount is (string | number)
          // Apply s390x endianness fix if needed
          const userAmountStr = String(recipientFromUser.amount);
          const txAmountStr = getAmountBasedOnEndianness(recipientFromTx.amount);

          const userAmount = new BigNumber(userAmountStr);
          const txAmount = new BigNumber(txAmountStr);
          if (!userAmount.isEqualTo(txAmount)) {
            return false;
          }

          // Compare the addresses and tokenNames
          // Else if the addresses are not the same, check the derived ATA for parity
          if (
            recipientFromUser.address === recipientFromTx.address &&
            recipientFromUser.tokenName === recipientFromTx.tokenName
          ) {
            return true;
          } else if (recipientFromUser.address !== recipientFromTx.address && recipientFromUser.tokenName) {
            // Try to check if the user's derived ATA is equal to the tx recipient address
            // If getAssociatedTokenAccountAddress throws an error, then we are unable to derive the ATA for that address.
            // Return false and throw an error if that is the case.
            try {
              const tokenFromMap = getSolTokenFromTokenName(recipientFromUser.tokenName);
              const mintAddress = tokenFromMap?.tokenAddress ?? recipientFromUser.tokenAddress;
              const programId = tokenFromMap?.programId ?? recipientFromUser.programId;

              if (!mintAddress) {
                return false;
              }

              return getAssociatedTokenAccountAddress(mintAddress, recipientFromUser.address, true, programId).then(
                (ata: string) => {
                  return ata === recipientFromTx.address;
                }
              );
            } catch {
              // Unable to derive ATA
              return false;
            }
          }
          return false;
        })
      );

      if (recipientChecks.includes(false)) {
        throw new Error('Tx outputs does not match with expected txParams recipients');
      }
    } else if (verificationOptions?.consolidationToBaseAddress || isConsolidationByTxParamsType) {
      //verify funds are sent to walletRootAddress for a consolidation
      const filteredOutputs = explainedTx.outputs.map((output) => _.pick(output, ['address', 'amount', 'tokenName']));

      // Cache to store already derived ATA addresses
      const ataAddressCache: Record<string, string> = {};

      for (const output of filteredOutputs) {
        if (output.tokenName) {
          // Check cache first before deriving ATA address
          if (!ataAddressCache[output.tokenName]) {
            const tokenFromMap = getSolTokenFromTokenName(output.tokenName);
            if (tokenFromMap?.tokenAddress && tokenFromMap?.programId) {
              ataAddressCache[output.tokenName] = await getAssociatedTokenAccountAddress(
                tokenFromMap.tokenAddress,
                walletRootAddress as string,
                true,
                tokenFromMap.programId
              );
            } else {
              // For unsupported tokens, explainTransaction sets tokenName to the mint address itself.
              // Attempt ATA derivation using tokenName as the mint address; programId defaults to TOKEN_PROGRAM_ID.
              ataAddressCache[output.tokenName] = await getAssociatedTokenAccountAddress(
                output.tokenName,
                walletRootAddress as string,
                true
              );
            }
          }

          if (ataAddressCache[output.tokenName] !== output.address) {
            throw new Error('tx outputs does not match with expected address');
          }
        } else if (output.address !== walletRootAddress) {
          throw new Error('tx outputs does not match with expected address');
        }
      }
    }

    const transactionJson = transaction.toJson();
    if (memo && memo.value !== explainedTx.memo) {
      throw new Error('Tx memo does not match with expected txParams recipient memo');
    }
    if (
      txParams.recipients &&
      !isTokenEnablementTx &&
      !isCloseAssociatedTokenAccountTx &&
      !isConsolidationByTxParamsType &&
      !isStakingWithoutRecipients &&
      !isMarinadeUnstakeWithRecipient &&
      !isCtSpendTx
    ) {
      for (const recipients of txParams.recipients) {
        // totalAmount based on each token
        const assetName = recipients.tokenName || this.getChain();
        const amount = totalAmount[assetName] || new BigNumber(0);
        totalAmount[assetName] = amount.plus(recipients.amount);
      }

      // total output amount from explainedTx
      const explainedTxTotal: Record<string, BigNumber> = {};

      for (const output of explainedTx.outputs) {
        // Apply s390x endianness fix to output amounts before summing
        const outputAmountStr = getAmountBasedOnEndianness(output.amount);

        // total output amount based on each token
        const assetName = output.tokenName || this.getChain();
        const amount = explainedTxTotal[assetName] || new BigNumber(0);
        explainedTxTotal[assetName] = amount.plus(outputAmountStr);
      }

      if (!_.isEqual(explainedTxTotal, totalAmount)) {
        throw new Error('Tx total amount does not match with expected total amount field');
      }
    }

    // For non-consolidate transactions, feePayer must be the wallet's root address,
    // or — when wallet-platform declares a sponsored fee payer — exactly that address.
    // The closed match only accepts the specific fee payer declared for this
    // transaction; every other non-root fee payer still throws. (CHALO-1749)
    if (consolidateId === undefined && !isCloseAssociatedTokenAccountTx) {
      if (declaredFeePayer) {
        // Sponsored: WP declared the fee payer for this transaction — strict match.
        // A mismatch means the transaction's fee payer was tampered with or the
        // wrong prebuild was returned. This applies to a consolidation recognised by txParams.type as well: only the
        // wallet-root fallback below is skipped for it, an explicit declaration is never ignored.
        if (transactionJson.feePayer !== declaredFeePayer) {
          throw new Error(
            `Tx fee payer ${transactionJson.feePayer} does not match the declared sponsored fee payer ${declaredFeePayer}`
          );
        }
      } else if (
        !isConsolidationByTxParamsType &&
        transactionJson.feePayer !== walletRootAddress &&
        // CT enablement: getVerifiedCtEnablementOwner has already bound the fee payer to the owner, the wallet root or
        // the wallet's enterprise fee address, so a verified CT enablement needs no further fee payer check.
        !ctEnablementOwner &&
        !(
          walletFeeAddress !== undefined &&
          transactionJson.feePayer === walletFeeAddress &&
          SPONSORABLE_TRANSACTION_TYPES.has(transaction.type)
        )
      ) {
        // Today's behavior: fee payer must be the wallet root, or the wallet's own enterprise fee address
        // for the transaction types the fee address can sponsor
        throw new Error('Tx fee payer is not the wallet root address');
      }
    }

    if (durableNonce && !_.isEqual(explainedTx.durableNonce, durableNonce)) {
      throw new Error('Tx durableNonce does not match with param durableNonce');
    }

    return true;
  }

  async isWalletAddress(params: TssVerifyAddressOptions): Promise<boolean> {
    const result = await verifyEddsaTssWalletAddress(
      params,
      (address) => this.isValidAddress(address),
      (publicKey) => this.getAddressFromPublicKey(publicKey)
    );

    if (!result) {
      throw new UnexpectedAddressError(`address validation failure: ${params.address} is not a wallet address`);
    }

    return true;
  }

  /**
   * Locally derive a SOL wallet receive address from a derivation path, using the wallet's
   * commonKeychain only (no private keys, no network access). This is the inverse of
   * {@link isWalletAddress}: it *produces* the address via the same EdDSA TSS derivation that
   * isWalletAddress checks against, so the two can never diverge.
   * @param params keychains (commonKeychain), derivation index, and optional SMC seed
   * @returns the derived address, the index used, and the HD derivation path
   */
  async deriveAddress(params: DeriveAddressOptions): Promise<DeriveAddressResult> {
    // Derive the native owner (wallet) address from the commonKeychain.
    const { address: ownerAddress, derivationPath } = await deriveMPCWalletAddress(
      {
        // extractCommonKeychain validates the commonKeychain is present at runtime
        keychains: (params.keychains ?? []) as TssVerifyAddressOptions['keychains'],
        index: params.index,
        derivedFromParentWithSeed: params.derivedFromParentWithSeed,
        multisigTypeVersion: params.multisigTypeVersion,
        keyCurve: 'ed25519',
      },
      (publicKey) => this.getAddressFromPublicKey(publicKey)
    );

    // No token requested: return the native SOL receive address.
    if (!params.tokenName) {
      return { address: ownerAddress, index: params.index, derivationPath };
    }

    // Token requested: the deposit address is the owner's Associated Token Account (ATA) for the
    // token's mint, derived the same way SOL token addresses are produced elsewhere in this coin.
    const token = getSolTokenFromTokenName(params.tokenName);
    if (!token || token.tokenAddress === undefined || token.programId === undefined) {
      throw new Error(`unknown or unsupported SOL token: ${params.tokenName}`);
    }
    const address = await getAssociatedTokenAccountAddress(token.tokenAddress, ownerAddress, true, token.programId);

    return { address, index: params.index, derivationPath };
  }

  /**
   * Converts a Solana public key to an address
   * @param publicKey Hex-encoded public key (64 hex characters = 32 bytes)
   * @returns Base58-encoded Solana address
   */
  getAddressFromPublicKey(publicKey: string): string {
    const publicKeyBuffer = Buffer.from(publicKey, 'hex');
    return base58.encode(publicKeyBuffer);
  }

  /**
   * Generate Solana key pair
   *
   * @param {Buffer} seed - Seed from which the new SolKeyPair should be generated, otherwise a random seed is used
   * @returns {Object} object with generated pub and prv
   */
  generateKeyPair(seed?: Buffer | undefined): KeyPair {
    const result = seed ? new SolKeyPair({ seed }).getKeys() : new SolKeyPair().getKeys();
    return result as KeyPair;
  }

  /**
   * Return boolean indicating whether input is valid public key for the coin
   *
   * @param {string} pub the prv to be checked
   * @returns is it valid?
   */
  isValidPub(pub: string): boolean {
    return isValidPublicKey(pub);
  }

  /**
   * Return boolean indicating whether input is valid private key for the coin
   *
   * @param {string} prv the prv to be checked
   * @returns is it valid?
   */
  isValidPrv(prv: string): boolean {
    return isValidPrivateKey(prv);
  }

  isValidAddress(address: string): boolean {
    return isValidAddress(address);
  }

  async signMessage(key: KeyPair, message: string | Buffer): Promise<Buffer> {
    const solKeypair = new SolKeyPair({ prv: key.prv });
    return Buffer.from(solKeypair.signMessage(message));
  }

  /**
   * Signs Solana transaction
   * @param params
   * @param callback
   */
  async signTransaction(params: SolSignTransactionOptions): Promise<SignedTransaction> {
    const factory = this.getBuilder();
    const rawTx = params.txPrebuild.txHex || params.txPrebuild.txBase64;
    const txBuilder = factory.from(rawTx);
    txBuilder.sign({ key: params.prv });
    const transaction: BaseTransaction = await txBuilder.build();

    if (!transaction) {
      throw new Error('Invalid transaction');
    }

    const serializedTx = (transaction as BaseTransaction).toBroadcastFormat();

    return {
      txHex: serializedTx,
    } as any;
  }

  async parseTransaction(params: SolParseTransactionOptions): Promise<SolParsedTransaction> {
    // explainTransaction now uses WASM for testnet automatically
    const transactionExplanation = await this.explainTransaction({
      txBase64: params.txBase64,
      feeInfo: params.feeInfo,
      tokenAccountRentExemptAmount: params.tokenAccountRentExemptAmount,
    });

    if (!transactionExplanation) {
      throw new Error('Invalid transaction');
    }

    const solTransaction = transactionExplanation as SolTransactionExplanation;
    if (solTransaction.outputs.length <= 0) {
      return {
        inputs: [],
        outputs: [],
      };
    }

    const senderAddress = solTransaction.outputs[0].address;
    const feeAmount = new BigNumber(solTransaction.fee.fee);

    // assume 1 sender, who is also the fee payer
    const inputs = [
      {
        address: senderAddress,
        amount: new BigNumber(solTransaction.outputAmount).plus(feeAmount).toNumber(),
      },
    ];

    const outputs: TransactionOutput[] = solTransaction.outputs.map(({ address, amount, tokenName }) => {
      const output: TransactionOutput = { address, amount };
      if (tokenName) {
        output.tokenName = tokenName;
      }
      return output;
    });

    return {
      inputs,
      outputs,
    };
  }

  /**
   * Explain a Solana transaction from txBase64
   * Uses WASM-based parsing for testnet, with fallback to legacy builder approach.
   * @param params
   */
  async explainTransaction(params: ExplainTransactionOptions): Promise<SolTransactionExplanation> {
    // Use WASM-based parsing for testnet (simpler, faster, no @solana/web3.js rebuild)
    if (this.getChain() === 'tsol') {
      return this.explainTransactionWithWasm(params) as SolTransactionExplanation;
    }

    // Legacy approach for mainnet (until WASM is fully validated)
    const factory = this.getBuilder();
    let rebuiltTransaction;

    try {
      const transactionBuilder = factory.from(params.txBase64);
      if (transactionBuilder instanceof TransactionBuilder) {
        const txBuilder = transactionBuilder as TransactionBuilder;
        txBuilder.fee({ amount: params.feeInfo.fee });
        if (params.tokenAccountRentExemptAmount) {
          txBuilder.associatedTokenAccountRent(params.tokenAccountRentExemptAmount);
        }
      }
      rebuiltTransaction = await transactionBuilder.build();
    } catch (e) {
      logger.error(e);
      throw new Error('Invalid transaction');
    }

    const explainedTransaction = (rebuiltTransaction as BaseTransaction).explainTransaction();

    return explainedTransaction as SolTransactionExplanation;
  }

  /**
   * Explain a Solana transaction using WASM parsing (bypasses @solana/web3.js rebuild).
   * Delegates to standalone explainSolTransaction().
   */
  explainTransactionWithWasm(params: ExplainTransactionOptions): SolLibTransactionExplanation {
    return explainSolTransaction({ ...params, coinName: params.coinName ?? this.getChain() });
  }

  /** @inheritDoc */
  async getSignablePayload(serializedTx: string): Promise<Buffer> {
    const factory = this.getBuilder();
    const rebuiltTransaction = await factory.from(serializedTx).build();
    return rebuiltTransaction.signablePayload;
  }

  /** @inheritDoc */
  async presignTransaction(params: PresignTransactionOptions): Promise<PresignTransactionOptions> {
    // Hot wallet txns are only valid for 1-2 minutes.
    // To buy more time, we rebuild the transaction with a new blockhash right before we sign.
    if (params.walletData.type !== 'hot') {
      return Promise.resolve(params);
    }

    const txRequestId = params.txPrebuild?.txRequestId;
    if (txRequestId === undefined) {
      throw new Error('Missing txRequestId');
    }

    const { tssUtils } = params;

    await tssUtils!.deleteSignatureShares(txRequestId);
    const recreated = await tssUtils!.getTxRequest(txRequestId);
    let txHex = '';
    if (recreated.unsignedTxs) {
      txHex = recreated.unsignedTxs[0]?.serializedTxHex;
    } else {
      txHex = recreated.transactions ? recreated.transactions[0]?.unsignedTx.serializedTxHex : '';
    }

    if (!txHex) {
      throw new Error('Missing serialized tx hex');
    }

    return Promise.resolve({
      ...params,
      txPrebuild: recreated,
      txHex,
    });
  }

  protected getPublicNodeUrl(apiKey?: string): string {
    if (apiKey) {
      return Environments[this.bitgo.getEnv()].solAlchemyNodeUrl + `/${apiKey}`;
    }
    return Environments[this.bitgo.getEnv()].solNodeUrl;
  }

  /**
   * Make a request to one of the public SOL nodes available
   * @param params.payload
   */
  protected async getDataFromNode(
    params: { payload?: Record<string, unknown> },
    apiKey?: string
  ): Promise<request.Response> {
    const nodeUrl = this.getPublicNodeUrl(apiKey);
    let response: request.Response;
    try {
      response = await request.post(nodeUrl).send(params.payload);
    } catch (e) {
      console.debug(e);
      throw new RecoveryProviderError(`Unable to call endpoint: '/' from node: ${nodeUrl}`);
    }
    // Solana returns HTTP 200 with a JSON-RPC `error` field (no `result`) for RPC-level
    // failures such as rate limiting, invalid params, or transient node errors.
    if (response.body && response.body.error) {
      throw new RecoveryProviderError(`RPC error: ${JSON.stringify(response.body.error)}`);
    }
    return response;
  }

  protected async getBlockhash(apiKey?: string): Promise<string> {
    const response = await this.getDataFromNode(
      {
        payload: {
          id: '1',
          jsonrpc: '2.0',
          method: 'getLatestBlockhash',
          params: [
            {
              commitment: 'finalized',
            },
          ],
        },
      },
      apiKey
    );
    if (response.status !== 200) {
      throw new RecoveryProviderError('Account not found');
    }

    return response.body.result.value.blockhash;
  }

  protected async getFeeForMessage(message: string, apiKey?: string): Promise<number> {
    const response = await this.getDataFromNode(
      {
        payload: {
          id: '1',
          jsonrpc: '2.0',
          method: 'getFeeForMessage',
          params: [
            message,
            {
              commitment: 'finalized',
            },
          ],
        },
      },
      apiKey
    );
    if (response.status !== 200) {
      throw new RecoveryProviderError('Account not found');
    }

    return response.body.result.value;
  }

  protected async getRentExemptAmount(apiKey?: string): Promise<number> {
    const response = await this.getDataFromNode(
      {
        payload: {
          jsonrpc: '2.0',
          id: '1',
          method: 'getMinimumBalanceForRentExemption',
          params: [165],
        },
      },
      apiKey
    );
    if (response.status !== 200 || response.error) {
      throw new RecoveryProviderError(JSON.stringify(response.error));
    }

    return response.body.result;
  }

  protected async getAccountBalance(pubKey: string, apiKey?: string): Promise<number> {
    const response = await this.getDataFromNode(
      {
        payload: {
          id: '1',
          jsonrpc: '2.0',
          method: 'getBalance',
          params: [pubKey],
        },
      },
      apiKey
    );
    if (response.status !== 200) {
      throw new RecoveryProviderError('Account not found');
    }
    return response.body.result.value;
  }

  protected async getAccountInfo(pubKey: string, apiKey?: string): Promise<SolDurableNonceFromNode> {
    const response = await this.getDataFromNode(
      {
        payload: {
          id: '1',
          jsonrpc: '2.0',
          method: 'getAccountInfo',
          params: [
            pubKey,
            {
              encoding: 'jsonParsed',
            },
          ],
        },
      },
      apiKey
    );
    if (response.status !== 200) {
      throw new RecoveryProviderError('Account not found');
    }
    return {
      authority: response.body.result.value.data.parsed.info.authority,
      blockhash: response.body.result.value.data.parsed.info.blockhash,
    };
  }

  protected async getTokenAccountsByOwner(pubKey = '', programId = '', apiKey?: string): Promise<[] | TokenAccount[]> {
    const response = await this.getDataFromNode(
      {
        payload: {
          id: '1',
          jsonrpc: '2.0',
          method: 'getTokenAccountsByOwner',
          params: [
            pubKey,
            {
              programId:
                programId.toString().toLowerCase() === TOKEN_2022_PROGRAM_ID.toString().toLowerCase()
                  ? TOKEN_2022_PROGRAM_ID.toString()
                  : TOKEN_PROGRAM_ID.toString(),
            },
            {
              encoding: 'jsonParsed',
            },
          ],
        },
      },
      apiKey
    );
    if (response.status !== 200) {
      throw new RecoveryProviderError('Account not found');
    }

    if (response.body.result.value.length !== 0) {
      const tokenAccounts: TokenAccount[] = [];
      for (const tokenAccount of response.body.result.value) {
        tokenAccounts.push({ info: tokenAccount.account.data.parsed.info, pubKey: tokenAccount.pubKey });
      }
      return tokenAccounts;
    }

    return [];
  }

  protected async getTokenAccountInfo(pubKey: string, apiKey?: string): Promise<TokenAccount> {
    const response = await this.getDataFromNode(
      {
        payload: {
          id: '1',
          jsonrpc: '2.0',
          method: 'getAccountInfo',
          params: [
            pubKey,
            {
              encoding: 'jsonParsed',
            },
          ],
        },
      },
      apiKey
    );
    if (response.status !== 200) {
      throw new RecoveryProviderError('Account not found');
    }
    return {
      pubKey: pubKey,
      info: response.body.result.value.data.parsed.info,
    };
  }

  /**
   * Build a minimal `Connection`-like shim backed by {@link getDataFromNode}.
   *
   * `@solana/spl-token`'s transfer-hook resolution helpers only require
   * `getAccountInfo(publicKey)` returning an `AccountInfo<Buffer>`. Rather than
   * open a second RPC transport, we reuse the existing public-node request path
   * as the {@link SolAccountFetcher} (base64-decoding the JSON-RPC response here),
   * then adapt it via {@link buildSolAccountConnection}.
   *
   * @param {string} [apiKey] - optional Alchemy API key threaded to the node URL
   * @returns {Connection} a shim exposing `getAccountInfo`, cast to `Connection`
   */
  protected buildTransferHookConnection(apiKey?: string): Connection {
    const fetch: SolAccountFetcher = async (address: string): Promise<AccountInfo<Buffer> | null> => {
      const response = await this.getDataFromNode(
        {
          payload: {
            id: '1',
            jsonrpc: '2.0',
            method: 'getAccountInfo',
            params: [address, { encoding: 'base64' }],
          },
        },
        apiKey
      );
      if (response.status !== 200) {
        throw new RecoveryProviderError('Account not found');
      }
      const value = response.body?.result?.value;
      if (!value) {
        return null;
      }
      const [data] = value.data as [string, string];
      return {
        executable: value.executable,
        owner: new SolPublicKey(value.owner),
        lamports: value.lamports,
        data: Buffer.from(data, 'base64'),
        rentEpoch: value.rentEpoch,
      };
    };
    return buildSolAccountConnection(fetch);
  }

  /**
   * Resolve the Token-2022 Transfer Hook extra accounts for a specific transfer.
   *
   * Thin wrapper around {@link resolveTransferHookAccountsLib}: builds a connection
   * over this coin's node transport and delegates the resolution. See the standalone
   * function in `./lib/token2022Resolve` for the full behavior.
   *
   * Builders remain offline, so the caller (e.g. wallet-platform) is responsible
   * for invoking this and threading the result into the token-transfer builder via
   * `transferHookAccounts(...)`. When the mint has no Transfer Hook, this returns
   * an empty array and callers can omit the param.
   *
   * @param {string} mint - the Token-2022 mint address
   * @param {string} source - the source token account (sender ATA)
   * @param {string} destination - the destination token account (recipient ATA)
   * @param {string} owner - the source account owner / transfer authority
   * @param {string} amount - the raw transfer amount in base units
   * @param {string} [apiKey] - optional Alchemy API key threaded to the node URL
   * @returns {Promise<ExtraAccountMeta[]>} ordered extra account metas, or [] when no hook
   */
  async resolveTransferHookAccounts(
    mint: string,
    source: string,
    destination: string,
    owner: string,
    amount: string,
    apiKey?: string
  ): Promise<ExtraAccountMeta[]> {
    const connection = this.buildTransferHookConnection(apiKey);
    return resolveTransferHookAccountsLib(connection, { mint, source, destination, owner, amount });
  }

  /**
   * Resolve the sRFC-37 Token ACL permissionless-thaw dependencies for a token account.
   *
   * Thin wrapper around {@link resolvePermissionlessThawLib}: builds a connection
   * over this coin's node transport and delegates the resolution. See the standalone
   * function in `./lib/token2022Resolve` for the full behavior.
   *
   * Builders remain offline, so the caller (e.g. wallet-platform) invokes this and threads the
   * result into the token-transfer builder via `permissionlessThaw(...)`, which bundles the thaw
   * atomically with any ATA creation and the transfer. When the mint is not a Token ACL mint, or
   * permissionless thaw is disabled, this returns `{ applicable: false }` and callers skip the thaw.
   *
   * @param {string} mint - the Token-2022 mint address
   * @param {string} tokenAccount - the token account (ATA) to thaw
   * @param {string} tokenAccountOwner - the owner of the token account
   * @param {string} authority - the signer invoking the thaw (fee payer / authority)
   * @param {string} [apiKey] - optional Alchemy API key threaded to the node URL
   * @returns {Promise<ResolvePermissionlessThawResult>} the resolved thaw params, or `{ applicable: false }`
   */
  async resolvePermissionlessThaw(
    mint: string,
    tokenAccount: string,
    tokenAccountOwner: string,
    authority: string,
    apiKey?: string
  ): Promise<ResolvePermissionlessThawResult> {
    const connection = this.buildTransferHookConnection(apiKey);
    return resolvePermissionlessThawLib(connection, { mint, tokenAccount, tokenAccountOwner, authority });
  }

  /** inherited doc */
  async createBroadcastableSweepTransaction(params: MPCSweepRecoveryOptions): Promise<MPCTxs> {
    if (!params.signatureShares) {
      ('Missing transaction(s)');
    }
    const req = params.signatureShares;
    const broadcastableTransactions: MPCTx[] = [];
    let lastScanIndex = 0;

    for (let i = 0; i < req.length; i++) {
      const MPC = await EDDSAMethods.getInitializedMpcInstance();
      const transaction = req[i].txRequest.transactions[0].unsignedTx;
      const ovc = req[i].ovc?.[0];
      const mpcv2SignatureHex = ovc?.eddsaMpcv2Signature;
      if (!ovc || (!mpcv2SignatureHex && !ovc.eddsaSignature)) {
        throw new Error('Missing signature(s)');
      }
      if (!transaction.signableHex) {
        throw new Error('Missing signable hex');
      }
      const messageBuffer = Buffer.from(transaction.signableHex!, 'hex');
      const txBuilder = this.getBuilder().from(transaction.serializedTx as string);
      if (!transaction.coinSpecific?.commonKeychain) {
        throw new Error('Missing common keychain');
      }
      const commonKeychain = transaction.coinSpecific!.commonKeychain! as string;
      if (!transaction.derivationPath) {
        throw new Error('Missing derivation path');
      }
      const derivationPath = transaction.derivationPath as string;
      const accountId = MPC.deriveUnhardened(commonKeychain, derivationPath).slice(0, 64);
      const bs58EncodedPublicKey = new SolKeyPair({ pub: accountId }).getAddress();

      let signatureHex: Buffer;
      if (mpcv2SignatureHex) {
        // MPCv2 (OVC 5-pass): raw 64-byte Ed25519 signature. Verify against the
        // same derived public key the transaction is signed under, then embed as-is.
        const signature = Buffer.from(mpcv2SignatureHex, 'hex');
        const isValid = nacl.sign.detached.verify(messageBuffer, signature, Buffer.from(accountId, 'hex'));
        if (!isValid) {
          throw new Error('Invalid signature');
        }
        signatureHex = signature;
      } else {
        const result = MPC.verify(messageBuffer, ovc.eddsaSignature);
        if (!result) {
          throw new Error('Invalid signature');
        }
        signatureHex = Buffer.concat([
          Buffer.from(ovc.eddsaSignature.R, 'hex'),
          Buffer.from(ovc.eddsaSignature.sigma, 'hex'),
        ]);
      }

      // add combined signature from ovc
      const publicKeyObj = { pub: bs58EncodedPublicKey };
      txBuilder.addSignature(publicKeyObj as PublicKey, signatureHex);

      const signedTransaction = await txBuilder.build();
      const serializedTx = signedTransaction.toBroadcastFormat();

      broadcastableTransactions.push({
        serializedTx: serializedTx,
        scanIndex: transaction.scanIndex,
      });

      if (i === req.length - 1 && transaction.coinSpecific!.lastScanIndex) {
        lastScanIndex = transaction.coinSpecific!.lastScanIndex as number;
      }
    }

    return { transactions: broadcastableTransactions, lastScanIndex };
  }

  /**
   * Builds a funds recovery transaction without BitGo
   * @param {SolRecoveryOptions} params parameters needed to construct and
   * (maybe) sign the transaction
   *
   * @returns {MPCTx | MPCSweepTxs} the serialized transaction hex string and index
   * of the address being swept
   */
  async recover(params: SolRecoveryOptions): Promise<MPCTx | MPCSweepTxs> {
    if (!params.bitgoKey) {
      throw new Error('missing bitgoKey');
    }

    if (!params.recoveryDestination || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }

    const bitgoKey = params.bitgoKey.replace(/\s/g, '');
    const isUnsignedSweep = !params.walletPassphrase;

    // Validate signing keys and detect MPCv2 format early for signed recovery.
    // When multisigTypeVersion is pre-resolved by the caller (e.g. recoverConsolidations),
    // skip keycard decryption to avoid redundant work on each loop iteration.
    const isMpcV2 =
      params.multisigTypeVersion === 'MPCv2'
        ? true
        : await this.isMpcv2SigningMaterial(params.userKey, params.backupKey, params.walletPassphrase);

    let balance = 0;

    const index = params.index || 0;
    const currPath = params.seed ? getDerivationPath(params.seed) + `/${index}` : `m/${index}`;

    const MPC = await EDDSAMethods.getInitializedMpcInstance();
    const accountId = MPC.deriveUnhardened(bitgoKey, currPath).slice(0, 64);
    const bs58EncodedPublicKey = new SolKeyPair({ pub: accountId }).getAddress();

    balance = await this.getAccountBalance(bs58EncodedPublicKey, params.apiKey);

    const factory = this.getBuilder();
    const walletCoin = this.getChain();

    let txBuilder;
    let blockhash = await this.getBlockhash(params.apiKey);
    let rentExemptAmount;
    let authority = '';
    let totalFee = new BigNumber(0);
    let totalFeeForTokenRecovery = new BigNumber(0);

    // check for possible token recovery, recover the token provide by user
    if (params.tokenContractAddress) {
      let isUnsupportedToken = false;
      const tokenAccounts = await this.getTokenAccountsByOwner(bs58EncodedPublicKey, params.programId, params.apiKey);
      if (tokenAccounts.length !== 0) {
        // there exists token accounts on the given address, but need to check certain conditions:
        // 1. if there is a recoverable balance
        // 2. if the token is supported by bitgo
        const recovereableTokenAccounts: TokenAccount[] = [];
        for (const tokenAccount of tokenAccounts) {
          if (params.tokenContractAddress === tokenAccount.info.mint) {
            const tokenAmount = new BigNumber(tokenAccount.info.tokenAmount.amount);
            const network = this.getNetwork();
            const token = getSolTokenFromAddress(tokenAccount.info.mint, network); // todo(WIN-5894) fix for ams

            if (!token) {
              isUnsupportedToken = true;
            }
            if (tokenAmount.gt(new BigNumber(0))) {
              tokenAccount.tokenName = token?.name || 'Unsupported Token';
              recovereableTokenAccounts.push(tokenAccount);
            }
            break;
          }
        }

        if (recovereableTokenAccounts.length !== 0) {
          rentExemptAmount = await this.getRentExemptAmount(params.apiKey);

          txBuilder = factory
            .getTokenTransferBuilder()
            .nonce(blockhash)
            .sender(bs58EncodedPublicKey)
            .associatedTokenAccountRent(rentExemptAmount.toString())
            .feePayer(bs58EncodedPublicKey);

          // need to get all token accounts of the recipient address and need to create them if they do not exist
          const recipientTokenAccounts = await this.getTokenAccountsByOwner(
            params.recoveryDestination,
            params.programId,
            params.apiKey
          );

          for (const tokenAccount of recovereableTokenAccounts) {
            let recipientTokenAccountExists = false;
            for (const recipientTokenAccount of recipientTokenAccounts as TokenAccount[]) {
              if (recipientTokenAccount.info.mint === tokenAccount.info.mint) {
                recipientTokenAccountExists = true;
                break;
              }
            }

            const recipientTokenAccount = await getAssociatedTokenAccountAddress(
              tokenAccount.info.mint,
              params.recoveryDestination,
              false,
              params.programId?.toString()
            );
            const tokenName = tokenAccount.tokenName as string;
            const sendParams = {
              address: recipientTokenAccount,
              amount: tokenAccount.info.tokenAmount.amount,
              tokenName,
              ...(isUnsupportedToken
                ? {
                    tokenAddress: tokenAccount.info.mint,
                    programId: params.programId?.toString(),
                    decimalPlaces: tokenAccount.info.tokenAmount.decimals,
                  }
                : {}),
            };
            txBuilder.send(sendParams);

            if (!recipientTokenAccountExists) {
              // recipient token account does not exist for token and must be created
              txBuilder.createAssociatedTokenAccount({
                ownerAddress: params.recoveryDestination,
                tokenName: tokenName,
                ...(isUnsupportedToken ? { tokenAddress: tokenAccount.info.mint } : {}),
                programId:
                  params.programId?.toString().toLowerCase() === TOKEN_2022_PROGRAM_ID.toString().toLowerCase()
                    ? TOKEN_2022_PROGRAM_ID.toString()
                    : TOKEN_PROGRAM_ID.toString(),
              });
              // add rent exempt amount to total fee for each token account that has to be created
              totalFeeForTokenRecovery = totalFeeForTokenRecovery.plus(rentExemptAmount);
            }
          }
        } else {
          throw new ErrorNoInputToRecover('Not enough token funds to recover');
        }
      } else {
        // there are no recoverable token accounts , need to check if there are tokens to recover
        throw new ErrorNoInputToRecover('Did not find token account to recover tokens, please check token account');
      }
    } else {
      txBuilder = factory
        .getTransferBuilder()
        .nonce(blockhash)
        .sender(bs58EncodedPublicKey)
        .send({ address: params.recoveryDestination, amount: balance.toString() })
        .feePayer(bs58EncodedPublicKey);
    }

    if (params.durableNonce) {
      const durableNonceInfo = await this.getAccountInfo(params.durableNonce.publicKey, params.apiKey);
      blockhash = durableNonceInfo.blockhash;
      authority = durableNonceInfo.authority;

      txBuilder.nonce(blockhash, {
        walletNonceAddress: params.durableNonce.publicKey,
        authWalletAddress: authority,
      });
    }

    // build the transaction without fee
    const unsignedTransactionWithoutFee = (await txBuilder.build()) as Transaction;
    const serializedMessage = unsignedTransactionWithoutFee.solTransaction.serializeMessage().toString('base64');

    const baseFee = await this.getFeeForMessage(serializedMessage, params.apiKey);
    const feePerSignature = params.durableNonce ? baseFee / 2 : baseFee;
    totalFee = totalFee.plus(new BigNumber(baseFee));
    totalFeeForTokenRecovery = totalFeeForTokenRecovery.plus(new BigNumber(baseFee));
    if (totalFee.gt(balance)) {
      throw new ErrorNoInputToRecover('Did not find address with funds to recover');
    }

    if (params.tokenContractAddress) {
      // Check if there is sufficient native solana to recover tokens
      if (new BigNumber(balance).lt(totalFeeForTokenRecovery)) {
        throw new ErrorNoInputToRecover(
          'Not enough funds to pay for recover tokens fees, have: ' +
            balance +
            ' need: ' +
            totalFeeForTokenRecovery.toString()
        );
      }
      txBuilder.fee({ amount: feePerSignature });
    } else {
      const netAmount = new BigNumber(balance).minus(totalFee);
      txBuilder = factory
        .getTransferBuilder()
        .nonce(blockhash)
        .sender(bs58EncodedPublicKey)
        .send({ address: params.recoveryDestination, amount: netAmount.toString() })
        .feePayer(bs58EncodedPublicKey)
        .fee({ amount: feePerSignature });

      if (params.durableNonce) {
        txBuilder.nonce(blockhash, {
          walletNonceAddress: params.durableNonce.publicKey,
          authWalletAddress: authority,
        });
      }
    }

    if (!isUnsignedSweep) {
      // Sign the txn
      if (!params.userKey) {
        throw new Error('missing userKey');
      }

      if (!params.backupKey) {
        throw new Error('missing backupKey');
      }

      if (!params.walletPassphrase) {
        throw new Error('missing wallet passphrase');
      }

      // build the transaction with fee
      const unsignedTransaction = (await txBuilder.build()) as Transaction;

      await this.addRecoverySignature(
        params,
        txBuilder,
        bs58EncodedPublicKey,
        isMpcV2,
        unsignedTransaction,
        currPath,
        bitgoKey
      );
    }

    if (params.durableNonce) {
      // add durable nonce account signature
      txBuilder.sign({ key: params.durableNonce.secretKey });
    }

    const completedTransaction = await txBuilder.build();
    const serializedTx = completedTransaction.toBroadcastFormat();
    const derivationPath = params.seed ? getDerivationPath(params.seed) + `/${index}` : `m/${index}`;
    const inputs: OvcInput[] = [];
    for (const input of completedTransaction.inputs) {
      inputs.push({
        address: input.address,
        valueString: input.value,
        value: new BigNumber(input.value).toNumber(),
      });
    }
    const outputs: OvcOutput[] = [];
    for (const output of completedTransaction.outputs) {
      outputs.push({
        address: output.address,
        valueString: output.value,
        coinName: output.coin ? output.coin : walletCoin,
      });
    }
    const spendAmount = completedTransaction.inputs.length === 1 ? completedTransaction.inputs[0].value : 0;
    const parsedTx = { inputs: inputs, outputs: outputs, spendAmount: spendAmount, type: '' };
    const feeInfo = { fee: totalFeeForTokenRecovery.toNumber(), feeString: totalFee.toString() };
    const coinSpecific = { commonKeychain: bitgoKey };
    if (isUnsignedSweep) {
      const transaction: MPCTx = {
        serializedTx: serializedTx,
        scanIndex: index,
        coin: walletCoin,
        signableHex: completedTransaction.signablePayload.toString('hex'),
        derivationPath: derivationPath,
        parsedTx: parsedTx,
        feeInfo: feeInfo,
        coinSpecific: coinSpecific,
      };
      const unsignedTx: MPCUnsignedTx = { unsignedTx: transaction, signatureShares: [] };
      const transactions: MPCUnsignedTx[] = [unsignedTx];
      const txRequest: RecoveryTxRequest = {
        txRequestId: `${walletCoin}-${index}`,
        transactions: transactions,
        walletCoin: walletCoin,
      };
      const txRequests: MPCSweepTxs = { txRequests: [txRequest] };
      return txRequests;
    }
    const transaction: MPCTx = {
      serializedTx: serializedTx,
      scanIndex: index,
    };
    return transaction;
  }

  /**
   * Builds a funds recovery transaction without BitGo
   * @param {SolRecoveryOptions} params parameters needed to construct and
   * (maybe) sign the transaction
   *
   * @returns {BaseBroadcastTransactionResult[]} the serialized transaction hex string and index
   * of the address being swept
   */
  async recoverCloseATA(params: SolRecoveryOptions): Promise<BaseBroadcastTransactionResult[]> {
    if (!params.bitgoKey) {
      throw new Error('missing bitgoKey');
    }

    if (!params.recoveryDestination || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }

    if (!params.closeAtaAddress || !this.isValidAddress(params.closeAtaAddress)) {
      throw new Error('invalid closeAtaAddress');
    }

    const bitgoKey = params.bitgoKey.replace(/\s/g, '');

    // Validate signing keys and detect MPCv2 format early
    const isMpcV2 = await this.isMpcv2SigningMaterial(params.userKey, params.backupKey, params.walletPassphrase);

    // Build the transaction
    let balance = 0;

    const index = params.index || 0;
    const currPath = params.seed ? getDerivationPath(params.seed) + `/${index}` : `m/${index}`;

    const MPC = await EDDSAMethods.getInitializedMpcInstance();
    const accountId = MPC.deriveUnhardened(bitgoKey, currPath).slice(0, 64);
    const bs58EncodedPublicKey = new SolKeyPair({ pub: accountId }).getAddress();

    const accountBalance = await this.getAccountBalance(bs58EncodedPublicKey);

    balance = await this.getAccountBalance(params.closeAtaAddress);
    if (balance <= 0) {
      throw new ErrorNoInputToRecover('Did not find closeAtaAddress with sol funds to recover');
    }

    const factory = this.getBuilder();

    let txBuilder;
    let blockhash;
    const recovertTxns: BaseBroadcastTransactionResult[] = [];

    const rentExemptAmount = await this.getRentExemptAmount();

    // do token recovery before closing ATA address
    // check if any token is present on the closeAtaAddress
    const tokenInfo = await this.getTokenAccountInfo(params.closeAtaAddress);
    const tokenBalance = Number(tokenInfo.info.tokenAmount.amount);

    if (tokenBalance > 0) {
      // closeATA address has some token balance, it needs to be withdrawn before closing ATA
      console.log(
        `closeATA address ${params.closeAtaAddress} has token balance ${tokenBalance}, it needs to be withdrawn before closing ATA address`
      );

      if (!params.recoveryDestinationAtaAddress || !this.isValidAddress(params.recoveryDestinationAtaAddress)) {
        throw new Error('invalid recoveryDestinationAtaAddress');
      }

      blockhash = await this.getBlockhash(params.apiKey);

      txBuilder = factory
        .getTokenTransferBuilder()
        .nonce(blockhash)
        .sender(bs58EncodedPublicKey)
        .associatedTokenAccountRent(rentExemptAmount.toString())
        .feePayer(bs58EncodedPublicKey);
      const unsignedTransaction = (await txBuilder.build()) as Transaction;
      const serializedMessage = unsignedTransaction.solTransaction.serializeMessage().toString('base64');
      const feePerSignature = await this.getFeeForMessage(serializedMessage, params.apiKey);
      const baseFee = params.durableNonce ? feePerSignature * 2 : feePerSignature;
      const totalFee = new BigNumber(baseFee);
      if (totalFee.gt(accountBalance)) {
        throw new ErrorNoInputToRecover('Did not find address with funds to recover');
      }
      txBuilder.fee({ amount: feePerSignature });

      const network = this.getNetwork();
      const token = getSolTokenFromAddress(tokenInfo.info.mint, network); // todo(WIN-5894) fix for ams
      txBuilder.send({
        address: params.recoveryDestinationAtaAddress,
        amount: tokenBalance,
        tokenName: token?.name,
      });

      const tokenRecoveryTxn = await this.signAndGenerateBroadcastableTransaction(
        params,
        txBuilder,
        bs58EncodedPublicKey,
        isMpcV2
      );
      const serializedTokenRecoveryTxn = (await tokenRecoveryTxn).serializedTx;
      const broadcastTokenRecoveryTxn = await this.broadcastTransaction({
        serializedSignedTransaction: serializedTokenRecoveryTxn,
      });
      logger.log(broadcastTokenRecoveryTxn);
      recovertTxns.push(broadcastTokenRecoveryTxn);
    }

    // after recovering the token amount, attempting to close the ATA address
    if (params.closeAtaAddress) {
      blockhash = await this.getBlockhash(params.apiKey);

      const ataCloseBuilder = () => {
        const txBuilder = factory.getCloseAtaInitializationBuilder();
        txBuilder.nonce(blockhash);
        txBuilder.sender(bs58EncodedPublicKey);
        txBuilder.accountAddress(params.closeAtaAddress ?? '');
        txBuilder.destinationAddress(params.recoveryDestination);
        txBuilder.authorityAddress(bs58EncodedPublicKey);
        txBuilder.associatedTokenAccountRent(rentExemptAmount.toString());
        return txBuilder;
      };
      txBuilder = ataCloseBuilder();
    }
    const closeATARecoveryTxn = await this.signAndGenerateBroadcastableTransaction(
      params,
      txBuilder,
      bs58EncodedPublicKey,
      isMpcV2
    );
    const serializedCloseATARecoveryTxn = (await closeATARecoveryTxn).serializedTx;
    const broadcastCloseATARecoveryTxn = await this.broadcastTransaction({
      serializedSignedTransaction: serializedCloseATARecoveryTxn,
    });
    logger.log(broadcastCloseATARecoveryTxn);
    recovertTxns.push(broadcastCloseATARecoveryTxn);

    return recovertTxns;
  }

  /**
   * Recovers tokens from a nested ATA — an ATA whose owner is another ATA rather than a wallet address.
   *
   * This situation occurs when an external sender mistakenly calls createAssociatedTokenAccount with
   * an ATA address as the owner instead of the root wallet address. The result is a "nested ATA"
   * (ATA-2) owned by the wallet's normal ATA (ATA-1). Because ATA-1 is a PDA with no private key,
   * the standard recoverCloseATA flow cannot sign for ATA-2.
   *
   * This method uses the Associated Token Account program's RecoverNested instruction, which allows
   * the root wallet owner to sign and atomically move tokens from ATA-2 → ATA-1 and close ATA-2,
   * returning the rent-exempt SOL to the wallet address.
   *
   * @param {SolRecoveryOptions} params - recovery params, requires nestedAtaAddress, ownerAtaAddress,
   *   and tokenMintAddress in addition to the standard keychain fields
   */
  async recoverNestedAta(params: SolRecoveryOptions): Promise<BaseBroadcastTransactionResult> {
    if (!params.bitgoKey) {
      throw new Error('missing bitgoKey');
    }

    if (!params.recoveryDestination || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }

    if (!params.nestedAtaAddress || !this.isValidAddress(params.nestedAtaAddress)) {
      throw new Error('invalid nestedAtaAddress');
    }

    if (!params.ownerAtaAddress || !this.isValidAddress(params.ownerAtaAddress)) {
      throw new Error('invalid ownerAtaAddress');
    }

    if (!params.tokenMintAddress || !this.isValidAddress(params.tokenMintAddress)) {
      throw new Error('invalid tokenMintAddress');
    }

    const bitgoKey = params.bitgoKey.replace(/\s/g, '');
    const userKey = params.userKey?.replace(/\s/g, '') ?? '';

    const isMpcV2 = params.walletPassphrase
      ? (await getEddsaSigningMaterial(userKey, params.walletPassphrase, this.bitgo)).version === 'v2'
      : false;

    const index = params.index || 0;
    const currPath = params.seed ? getDerivationPath(params.seed) + `/${index}` : `m/${index}`;
    const accountId = (await EDDSAMethods.getInitializedMpcInstance())
      .deriveUnhardened(bitgoKey, currPath)
      .slice(0, 64);
    const bs58EncodedPublicKey = new SolKeyPair({ pub: accountId }).getAddress();

    const blockhash = await this.getBlockhash(params.apiKey);
    const rentExemptAmount = await this.getRentExemptAmount();

    const factory = this.getBuilder();
    const txBuilder = factory.getRecoverNestedAtaBuilder();
    txBuilder.nonce(blockhash);
    txBuilder.sender(bs58EncodedPublicKey);
    txBuilder.feePayer(bs58EncodedPublicKey);
    txBuilder.associatedTokenAccountRent(rentExemptAmount.toString());
    txBuilder.nestedAccountAddress(params.nestedAtaAddress);
    txBuilder.nestedMintAddress(params.tokenMintAddress);
    txBuilder.destinationAccountAddress(params.ownerAtaAddress);
    txBuilder.ownerAccountAddress(params.ownerAtaAddress);
    txBuilder.ownerMintAddress(params.tokenMintAddress);
    txBuilder.walletAddress(bs58EncodedPublicKey);

    const recoverNestedTxn = await this.signAndGenerateBroadcastableTransaction(
      params,
      txBuilder,
      bs58EncodedPublicKey,
      isMpcV2
    );

    const serializedTxn = (await recoverNestedTxn).serializedTx;
    const broadcastResult = await this.broadcastTransaction({
      serializedSignedTransaction: serializedTxn,
    });
    logger.log(broadcastResult);

    return broadcastResult;
  }

  async signAndGenerateBroadcastableTransaction(
    params: SolRecoveryOptions,
    txBuilder: TransactionBuilder,
    bs58EncodedPublicKey: string,
    isMpcV2 = false
  ): Promise<MPCTx> {
    if (!params.userKey) {
      throw new Error('missing userKey');
    }

    if (!params.backupKey) {
      throw new Error('missing backupKey');
    }

    if (!params.walletPassphrase) {
      throw new Error('missing wallet passphrase');
    }

    const unsignedTransaction = (await txBuilder.build()) as Transaction;
    const index = params.index || 0;
    const currPath = params.seed ? getDerivationPath(params.seed) + `/${index}` : `m/${index}`;

    await this.addRecoverySignature(
      params,
      txBuilder,
      bs58EncodedPublicKey,
      isMpcV2,
      unsignedTransaction,
      currPath,
      params.bitgoKey.replace(/\s/g, '')
    );

    const completedTransaction = await txBuilder.build();
    const serializedTx = completedTransaction.toBroadcastFormat();
    const transaction: MPCTx = {
      serializedTx: serializedTx,
      scanIndex: index,
    };
    return transaction;
  }

  /**
   * Builds native SOL recoveries of receive addresses in batch without BitGo.
   * Funds will be recovered to base address first. You need to initiate another sweep txn after that.
   *
   * @param {SolConsolidationRecoveryOptions} params - options for consolidation recovery.
   * @param {string} [params.startingScanIndex] - receive address index to start scanning from. default to 1 (inclusive).
   * @param {string} [params.endingScanIndex] - receive address index to end scanning at. default to startingScanIndex + 20 (exclusive).
   */
  async recoverConsolidations(params: SolConsolidationRecoveryOptions): Promise<MPCTxs | MPCSweepTxs> {
    if (!params.bitgoKey) {
      throw new Error('missing bitgoKey');
    }

    const isUnsignedSweep = !params.walletPassphrase;
    const startIdx = params.startingScanIndex || 1;
    const endIdx = params.endingScanIndex || startIdx + DEFAULT_SCAN_FACTOR;

    if (startIdx < 1 || endIdx <= startIdx || endIdx - startIdx > 10 * DEFAULT_SCAN_FACTOR) {
      throw new Error(
        `Invalid starting or ending index to scan for addresses. startingScanIndex: ${startIdx}, endingScanIndex: ${endIdx}.`
      );
    }

    // validate durable nonces array
    if (!params.durableNonces) {
      throw new Error('Missing durable nonces');
    }
    if (!params.durableNonces.publicKeys) {
      throw new Error('Invalid durable nonces: missing public keys');
    }
    if (!params.durableNonces.secretKey) {
      throw new Error('Invalid durable nonces array: missing secret key');
    }

    const bitgoKey = params.bitgoKey.replace(/\s/g, '');
    const userKey = params.userKey?.replace(/\s/g, '') ?? '';

    // Detect once at the top to avoid decrypting the keycard on every iteration of the scan loop.
    // For unsigned sweep (no passphrase), isMpcV2 is false — cold MPCv2 is out of scope.
    const isMpcV2 = params.walletPassphrase
      ? (await getEddsaSigningMaterial(userKey, params.walletPassphrase, this.bitgo)).version === 'v2'
      : false;

    const baseAddressIndex = 0;
    const baseAddressPath = params.seed
      ? getDerivationPath(params.seed) + `/${baseAddressIndex}`
      : `m/${baseAddressIndex}`;
    const baseAccountId = (await EDDSAMethods.getInitializedMpcInstance())
      .deriveUnhardened(bitgoKey, baseAddressPath)
      .slice(0, 64);
    const baseAddress = new SolKeyPair({ pub: baseAccountId }).getAddress();

    let durableNoncePubKeysIndex = 0;
    const durableNoncePubKeysLength = params.durableNonces.publicKeys.length;
    const consolidationTransactions: any[] = [];
    let lastScanIndex = startIdx;

    for (let i = startIdx; i < endIdx; i++) {
      const recoverParams = {
        userKey: params.userKey,
        backupKey: params.backupKey,
        bitgoKey: params.bitgoKey,
        walletPassphrase: params.walletPassphrase,
        multisigTypeVersion: isMpcV2 ? ('MPCv2' as const) : undefined,
        recoveryDestination: baseAddress,
        seed: params.seed,
        index: i,
        durableNonce: {
          publicKey: params.durableNonces.publicKeys[durableNoncePubKeysIndex],
          secretKey: params.durableNonces.secretKey,
        },
        tokenContractAddress: params.tokenContractAddress,
        apiKey: params.apiKey,
        programId: params.programId,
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
        consolidationTransactions.push((recoveryTransaction as MPCSweepTxs).txRequests[0]);
      } else {
        consolidationTransactions.push(recoveryTransaction);
      }

      lastScanIndex = i;
      durableNoncePubKeysIndex++;
      if (durableNoncePubKeysIndex >= durableNoncePubKeysLength) {
        // no more available nonce accounts to create transactions
        break;
      }
    }

    if (consolidationTransactions.length === 0) {
      throw new ErrorNoInputToRecover('Did not find an address with funds to recover');
    }

    if (isUnsignedSweep) {
      // lastScanIndex will be used to inform user the last address index scanned for available funds (so they can
      // appropriately adjust the scan range on the next iteration of consolidation recoveries). In the case of unsigned
      // sweep consolidations, this lastScanIndex will be provided in the coinSpecific of the last txn made.
      const lastTransactionCoinSpecific = {
        commonKeychain:
          consolidationTransactions[consolidationTransactions.length - 1].transactions[0].unsignedTx.coinSpecific
            .commonKeychain,
        lastScanIndex: lastScanIndex,
      };
      consolidationTransactions[consolidationTransactions.length - 1].transactions[0].unsignedTx.coinSpecific =
        lastTransactionCoinSpecific;
      const consolidationSweepTransactions: MPCSweepTxs = { txRequests: consolidationTransactions };
      return consolidationSweepTransactions;
    }

    return { transactions: consolidationTransactions, lastScanIndex };
  }

  getTokenEnablementConfig(): TokenEnablementConfig {
    return {
      requiresTokenEnablement: true,
      supportsMultipleTokenEnablements: true,
    };
  }

  private getBuilder(): TransactionBuilderFactory {
    return new TransactionBuilderFactory(coins.get(this.getChain()));
  }

  private async addRecoverySignature(
    params: SolRecoveryOptions,
    txBuilder: TransactionBuilder,
    bs58EncodedPublicKey: string,
    isMpcV2: boolean,
    unsignedTransaction: Transaction,
    currPath: string,
    bitgoKey: string
  ): Promise<void> {
    assert(params.userKey, 'missing userKey');
    assert(params.backupKey, 'missing backupKey');
    const userKey = params.userKey.replace(/\s/g, '');
    const backupKey = params.backupKey.replace(/\s/g, '');

    if (!isMpcV2) {
      let userPrv: string;
      try {
        userPrv = await this.bitgo.decrypt({
          input: userKey,
          password: params.walletPassphrase!,
        });
      } catch (e) {
        throw new Error(`Error decrypting user keychain: ${e.message}`);
      }
      const userSigningMaterial = JSON.parse(userPrv) as EDDSAMethodTypes.UserSigningMaterial;

      let backupPrv: string;
      try {
        backupPrv = await this.bitgo.decrypt({
          input: backupKey,
          password: params.walletPassphrase!,
        });
      } catch (e) {
        throw new Error(`Error decrypting backup keychain: ${e.message}`);
      }
      const backupSigningMaterial = JSON.parse(backupPrv) as EDDSAMethodTypes.BackupSigningMaterial;

      const signatureHex = await EDDSAMethods.getTSSSignature(
        userSigningMaterial,
        backupSigningMaterial,
        currPath,
        unsignedTransaction
      );
      txBuilder.addSignature({ pub: bs58EncodedPublicKey } as PublicKey, signatureHex);
    } else {
      const signature = await signEddsaMpcV2RecoveryTx({
        message: unsignedTransaction.signablePayload,
        userKey,
        backupKey,
        walletPassphrase: params.walletPassphrase!,
        bitgoKey,
        derivationPath: currPath,
        bitgo: this.bitgo,
      });
      txBuilder.addSignature({ pub: bs58EncodedPublicKey } as PublicKey, signature);
    }
  }

  private async isMpcv2SigningMaterial(
    userKey?: string,
    backupKey?: string,
    walletPassphrase?: string
  ): Promise<boolean> {
    if (!walletPassphrase) return false;
    if (!userKey) throw new Error('missing userKey');
    if (!backupKey) throw new Error('missing backupKey');
    const material = await getEddsaSigningMaterial(userKey.replace(/\s/g, ''), walletPassphrase, this.bitgo);
    return material.version === 'v2';
  }

  async broadcastTransaction({
    serializedSignedTransaction,
  }: BaseBroadcastTransactionOptions): Promise<BaseBroadcastTransactionResult> {
    let rawBytes: Buffer | undefined;
    let isV1 = false;
    try {
      rawBytes = Buffer.from(serializedSignedTransaction, 'base64');
      // v1 (SIMD-0296/0385) transactions start with the 0x81 version prefix.
      isV1 = rawBytes.length > 0 && rawBytes[0] === 0x81;
    } catch {
      // Malformed or non-string input: not a v1 transaction. Fall through to the
      // legacy validateRawTransaction path, which raises a descriptive error.
    }

    if (isV1) {
      // Structural + signature validation parity with the legacy path (which uses
      // validateRawTransaction(raw, true, true)). The 4096-byte v1 size limit is
      // enforced inside validateRawTransactionV1 (parseWireTransaction).
      validateRawTransactionV1(rawBytes!);
    } else {
      validateRawTransaction(serializedSignedTransaction, true, true);
    }

    const response = await this.getDataFromNode({
      payload: {
        id: '1',
        jsonrpc: '2.0',
        method: 'sendTransaction',
        params: [
          serializedSignedTransaction,
          {
            encoding: 'base64',
          },
        ],
      },
    });

    if (response.body.error) {
      throw new Error('Error broadcasting transaction: ' + response.body.error.message);
    }

    return { txId: response.body.result };
  }

  /** @inheritDoc */
  auditDecryptedKey({ prv, publicKey, multiSigType }: AuditDecryptedKeyParams) {
    if (multiSigType !== 'tss') {
      throw new Error('Unsupported multiSigType');
    }
    auditEddsaPrivateKey(prv, publicKey ?? '');
  }

  /** @inheritDoc */
  setCoinSpecificFieldsInIntent(intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions): void {
    // Handle custom instructions for Solana
    if (params.solInstructions) {
      intent.solInstructions = params.solInstructions;
    }

    // Handle versioned transaction data for Solana
    if (params.solVersionedTransactionData) {
      intent.solVersionedTransactionData = params.solVersionedTransactionData;
    }

    // Wire-version marker for structured intents (SIMD-0296/0385). Wallet Platform
    // selects the v1 server-side builder when the payment intent carries version: 1.
    if (params.version !== undefined) {
      intent.version = params.version;
    }

    // enableToken's ConfigureAccount opt-in (Solana Token-2022 confidential transfers).
    // Scoped to enableToken like the sdk-core tail, and guarded on `!== undefined`: an
    // explicit `null` is rejected by the Wallet Platform intent codec, and an absent key
    // keeps the legacy ATA-init lane untouched.
    if (params.intentType === 'enableToken' && params.configureAccount !== undefined) {
      intent.configureAccount = params.configureAccount;
    }
  }
}
