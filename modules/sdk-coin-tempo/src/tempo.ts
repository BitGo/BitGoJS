/**
 * @prettier
 */
import {
  AbstractEthLikeNewCoins,
  RecoverOptions,
  OfflineVaultTxInfo,
  UnsignedSweepTxMPCv2,
  RecoveryInfo,
  TransactionBuilder,
  VerifyEthTransactionOptions,
  VerifyEthAddressOptions,
  TssVerifyEthAddressOptions,
  optionalDeps,
  KeyPair,
} from '@bitgo/abstract-eth';
import type * as EthLikeCommon from '@ethereumjs/common';
import {
  BaseCoin,
  BitGoBase,
  InvalidAddressError,
  InvalidMemoIdError,
  MPCAlgorithm,
  ParseTransactionOptions,
  ParsedTransaction,
  UnexpectedAddressError,
  PopulatedIntent,
  PrebuildTransactionWithIntentOptions,
  common,
  Ecdsa,
  ECDSAUtils,
  getIsUnsignedSweep,
} from '@bitgo/sdk-core';
import { getDerivationPath } from '@bitgo/sdk-lib-mpc';
import { BaseCoin as StaticsBaseCoin, coins, ContractAddressDefinedToken } from '@bitgo/statics';
import { ethers } from 'ethers';
import { RawContractCall, Tip20Operation, Tip20Transaction, Tip20TransactionBuilder } from './lib';
import {
  amountToTip20Units,
  tip20UnitsToAmount,
  isTip20Transaction,
  isValidMemoId as isValidMemoIdUtil,
} from './lib/utils';
import { MAINNET_COIN, PATH_USD_TOKEN_MAINNET, PATH_USD_TOKEN_TESTNET } from './lib/constants';
import * as url from 'url';
import * as querystring from 'querystring';

const TEMPO_PAYMENT_INTENT_TYPES = new Set(['transfer', 'payment']);
const TEMPO_CONTRACT_CALL_INTENT_TYPES = new Set(['contractCall', 'contract-call', 'customTx', 'custom-tx']);
const TEMPO_CONSOLIDATION_INTENT_TYPES = new Set(['consolidate', 'consolidateToken', 'consolidate-token']);
const TEMPO_FILL_NONCE_INTENT_TYPE = 'fillNonce';
const TEMPO_ACCELERATION_INTENT_TYPE = 'acceleration';
const NON_NEGATIVE_INT_RE = /^\d+$/;
const EVM_ADDRESS_RE = /^0x[0-9a-f]{40}$/;
const ERC20_TRANSFER_SELECTOR = '0xa9059cbb';
// 0x + 4-byte selector (8) + 32-byte address word (64) + 32-byte uint256 word (64)
const CANONICAL_ERC20_TRANSFER_HEX_LENGTH = 2 + 8 + 64 + 64;
const ZERO_PADDED_ADDRESS_PREFIX = '0'.repeat(24);
function bigIntValuesEqual(a: unknown, b: unknown): boolean {
  const strA = String(a);
  const strB = String(b);
  if (strA.trim() === '' || strB.trim() === '') {
    return false;
  }
  try {
    return BigInt(strA) === BigInt(strB);
  } catch {
    return false;
  }
}

export class Tempo extends AbstractEthLikeNewCoins {
  protected constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo, staticsCoin);
  }

  /**
   * Factory method to create Tempo instance
   */
  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Tempo(bitgo, staticsCoin);
  }

  /**
   * Get the chain identifier
   */
  getChain(): string {
    return this._staticsCoin?.name || 'tempo';
  }

  /**
   * Get the full chain name
   */
  getFullName(): string {
    return 'Tempo';
  }

  /** @inheritdoc */
  getBaseFactor(): number {
    return 1e6;
  }

  /**
   * Check if value-less transfers are allowed
   * EVM-based chains allow zero-value transfers for smart contract interactions
   */
  valuelessTransferAllowed(): boolean {
    return true;
  }

  /**
   * Check if TSS is supported
   */
  supportsTss(): boolean {
    return true;
  }

  /**
   * Get the MPC algorithm (ECDSA for EVM chains)
   */
  getMPCAlgorithm(): MPCAlgorithm {
    return 'ecdsa';
  }

  /**
   * Evaluates whether an address string is valid for Tempo
   * Supports addresses with optional memoId query parameter (e.g., 0x...?memoId=123)
   * @param address - The address to validate
   * @returns true if address is valid
   */
  isValidAddress(address: string): boolean {
    if (typeof address !== 'string') {
      return false;
    }

    try {
      const { baseAddress } = this.getAddressDetails(address);
      return optionalDeps.ethUtil.isValidAddress(optionalDeps.ethUtil.addHexPrefix(baseAddress));
    } catch (e) {
      return false;
    }
  }

  /**
   * Parse address into base address and optional memoId
   * Throws InvalidAddressError for invalid address formats
   * @param address - Address string, potentially with ?memoId=X suffix
   * @returns Object containing address, baseAddress, and memoId (null if not present)
   * @throws InvalidAddressError if address format is invalid
   */
  getAddressDetails(address: string): { address: string; baseAddress: string; memoId: string | null } {
    if (typeof address !== 'string') {
      throw new InvalidAddressError(`invalid address: ${address}`);
    }

    const destinationDetails = url.parse(address);
    const baseAddress = destinationDetails.pathname || '';

    // No query string - just a plain address
    if (destinationDetails.pathname === address) {
      return {
        address,
        baseAddress: address,
        memoId: null,
      };
    }

    // Has query string - must contain memoId
    if (!destinationDetails.query) {
      throw new InvalidAddressError(`invalid address: ${address}`);
    }

    const queryDetails = querystring.parse(destinationDetails.query);

    // Query string must contain memoId
    if (!queryDetails.memoId) {
      throw new InvalidAddressError(`invalid address: ${address}, unknown query parameters`);
    }

    // Only one memoId allowed
    if (Array.isArray(queryDetails.memoId)) {
      throw new InvalidAddressError(
        `memoId may only be given at most once, but found ${queryDetails.memoId.length} instances in address ${address}`
      );
    }

    // Reject if there are other query parameters besides memoId
    const queryKeys = Object.keys(queryDetails);
    if (queryKeys.length !== 1) {
      throw new InvalidAddressError(`invalid address: ${address}, only memoId query parameter is allowed`);
    }

    // Validate memoId format
    if (!this.isValidMemoId(queryDetails.memoId)) {
      throw new InvalidMemoIdError(`invalid address: '${address}', memoId is not valid`);
    }

    return {
      address,
      baseAddress,
      memoId: queryDetails.memoId,
    };
  }

  /**
   * Validate that a memoId is a valid non-negative integer string
   * @param memoId - The memoId to validate
   * @returns true if valid
   */
  isValidMemoId(memoId: string): boolean {
    return isValidMemoIdUtil(memoId);
  }

  /**
   * Tempo uses memoId-based addresses rather than forwarder contracts.
   * Verify that the address belongs to this wallet by checking that the
   * base (EVM) portion matches the wallet's base address.
   */
  async isWalletAddress(params: VerifyEthAddressOptions | TssVerifyEthAddressOptions): Promise<boolean> {
    const { address, baseAddress } = params;
    const rootAddress = (params as unknown as Record<string, unknown>).rootAddress as string | undefined;

    if (!address) {
      throw new InvalidAddressError('address is required');
    }

    if (!this.isValidAddress(address)) {
      throw new InvalidAddressError(`invalid address: ${address}`);
    }

    const { baseAddress: addressBase } = this.getAddressDetails(address);

    const walletBaseAddress = baseAddress || rootAddress;
    if (!walletBaseAddress) {
      throw new InvalidAddressError('baseAddress or rootAddress is required for verification');
    }

    const { baseAddress: walletBase } = this.getAddressDetails(walletBaseAddress);

    if (addressBase.toLowerCase() !== walletBase.toLowerCase()) {
      throw new UnexpectedAddressError(`address validation failure: expected ${walletBase} but got ${addressBase}`);
    }

    return true;
  }

  /**
   * Parse a serialised Tempo transaction and return its operations as SDK outputs.
   * @inheritdoc
   */
  async parseTransaction(params: ParseTransactionOptions): Promise<ParsedTransaction> {
    const txHex = (params.txHex || (params as any).halfSigned?.txHex) as string | undefined;
    if (!txHex) {
      return {};
    }
    if (!isTip20Transaction(txHex)) {
      return {};
    }
    const txBuilder = this.getTransactionBuilder();
    txBuilder.from(txHex);
    const tx = (await txBuilder.build()) as Tip20Transaction;
    return {
      inputs: tx.inputs.map((input) => ({
        address: input.address,
        amount: input.value,
        coin: this.getChain(),
      })),
      outputs: tx.outputs.map((output) => ({
        address: output.address,
        amount: output.value,
        coin: this.getChain(),
      })),
    };
  }

  /**
   * Verify that a Tempo transaction matches the intended recipients and amounts.
   * @inheritdoc
   */
  async verifyTransaction(params: VerifyEthTransactionOptions): Promise<boolean> {
    const { txParams, txPrebuild } = params;

    // Fail-closed intent-type dispatch (CECHO-2962): Tempo overrides verifyTransaction directly
    // and does not reach AbstractEthLikeNewCoins.verifyTssTransaction. Reject malformed types
    // ('', '   ', null, non-strings) and any unsupported/unknown intent type (such as
    // 'bridgeFunds', 'tokenApproval') before inspecting txHex.
    const hasDeclaredType = txParams?.type !== undefined;
    const rawType =
      hasDeclaredType && typeof txParams.type === 'string' && txParams.type.trim().length > 0
        ? txParams.type
        : undefined;

    if (hasDeclaredType && !rawType) {
      throw new Error('Invalid transaction intent type');
    }

    const isPaymentType = rawType !== undefined && TEMPO_PAYMENT_INTENT_TYPES.has(rawType);
    const isContractCallType = rawType !== undefined && TEMPO_CONTRACT_CALL_INTENT_TYPES.has(rawType);
    const isConsolidationType = rawType !== undefined && TEMPO_CONSOLIDATION_INTENT_TYPES.has(rawType);
    const isFillNonceType = rawType === TEMPO_FILL_NONCE_INTENT_TYPE;
    const isAccelerationType = rawType === TEMPO_ACCELERATION_INTENT_TYPE;

    if (
      rawType !== undefined &&
      !isPaymentType &&
      !isContractCallType &&
      !isConsolidationType &&
      !isFillNonceType &&
      !isAccelerationType
    ) {
      throw new Error(`${rawType} is not supported on Tempo`);
    }
    const hasConsolidateId = Boolean(txParams?.prebuildTx?.consolidateId || txPrebuild?.consolidateId);
    const consolidationFlagged = !!params.verification?.consolidationToBaseAddress;
    // Consolidation shortcuts apply only when no non-consolidation intent type was declared, so
    // an explicit payment/contractCall/unknown type can never be reinterpreted as a sweep.
    const consolidationTriggered =
      isConsolidationType || (!hasDeclaredType && (hasConsolidateId || consolidationFlagged));

    if (!txPrebuild?.txHex) {
      throw new Error('missing txHex in txPrebuild');
    }

    // signableHex may arrive without the 0x prefix (e.g. from the TSS signing flow).
    const txHex = txPrebuild.txHex.startsWith('0x') ? txPrebuild.txHex : '0x' + txPrebuild.txHex;
    if (!isTip20Transaction(txHex)) {
      throw new Error(`Invalid Tempo transaction hex: expected a 0x76 TIP-20 transaction`);
    }

    const txBuilder = this.getTransactionBuilder();
    txBuilder.from(txHex);
    const tx = (await txBuilder.build()) as Tip20Transaction;
    const operations = tx.getOperations();
    const rawCalls = tx.getRawCalls();

    // A TIP-20 transaction is either all token transfer operations OR raw contract calls — never mixed.
    // A mixed payload would let unverified value movement ride along next to the verified part, so fail closed.
    if (operations.length > 0 && rawCalls.length > 0) {
      throw new Error(
        `Transaction mixes ${operations.length} token operation(s) with ${rawCalls.length} raw call(s); ` +
          `this is not a supported send shape`
      );
    }

    if (operations.length === 0 && rawCalls.length === 0) {
      throw new Error('Transaction contains no operations or calls to verify');
    }

    // Token-substitution check (CECHO-2718): the contract the prebuild executes against must
    // match the token implied by user intent — the coin's own contract address for TIP-20
    // token wallets, or an explicit tokenName in txParams.
    const expectedTokenContractAddress = this.getExpectedTokenContractAddress(txParams);
    if (expectedTokenContractAddress) {
      for (let i = 0; i < operations.length; i++) {
        const op = operations[i];
        if (op.token.toLowerCase() !== expectedTokenContractAddress.toLowerCase()) {
          throw new Error(
            `Operation ${i} token contract mismatch: expected ${expectedTokenContractAddress}, got ${op.token}`
          );
        }
      }
    }

    if (isFillNonceType) {
      this.verifyFillNonceTransaction(txParams, params.wallet, tx, operations, rawCalls);
      this.verifyFeeToken(tx, txParams);
      return true;
    }

    if (isAccelerationType) {
      this.verifyAccelerationTransaction(txParams, tx, rawCalls, expectedTokenContractAddress);
      this.verifyFeeToken(tx, txParams);
      return true;
    }

    const recipients = txParams?.recipients;
    const hasRecipients = Boolean(recipients && recipients.length > 0);

    // Fail closed when recipients are absent/empty on any non-consolidation flow (CECHO-2962).
    // For token wallets with no explicit recipients and a raw call targeting another contract,
    // preserve the explicit token-contract mismatch diagnostic before failing on missing recipients.
    if (!hasRecipients && !consolidationTriggered) {
      if (expectedTokenContractAddress && rawCalls.length > 0 && !isContractCallType) {
        this.verifyRawCallsTargetExpectedToken(rawCalls, expectedTokenContractAddress);
      }
      const intentLabel = rawType ? `${rawType} transaction` : 'Transaction verification';
      throw new Error(`${intentLabel} requires at least one declared recipient`);
    }

    // Verify explicit recipients against the transaction calls/operations.
    if (hasRecipients && recipients) {
      if (rawCalls.length > 0) {
        // Contract call transaction — raw calls matched 1-to-1 against recipients (to, value, data)
        if (rawCalls.length !== recipients.length) {
          throw new Error(
            `Transaction has ${rawCalls.length} call(s) but ${recipients.length} recipient(s) were requested`
          );
        }
        for (let i = 0; i < rawCalls.length; i++) {
          const rawCall = rawCalls[i];
          const recipient = recipients[i];
          if (!recipient.address || rawCall.to.toLowerCase() !== recipient.address.split('?')[0].toLowerCase()) {
            throw new Error(`Raw call ${i} address mismatch: expected ${recipient.address}, got ${rawCall.to}`);
          }
          const actualValue = rawCall.value ?? '0';
          const expectedValue =
            recipient.amount === undefined || recipient.amount === null || recipient.amount === ''
              ? '0'
              : recipient.amount;
          if (!bigIntValuesEqual(actualValue, expectedValue)) {
            throw new Error(`Raw call ${i} value mismatch: expected ${expectedValue}, got ${actualValue}`);
          }
          if (!recipient.data || rawCall.data.toLowerCase() !== recipient.data.toLowerCase()) {
            throw new Error(`Raw call ${i} calldata mismatch`);
          }
        }
      } else {
        // Token transfer transaction — operations matched 1-to-1 against recipients
        if (operations.length !== recipients.length) {
          throw new Error(
            `Transaction has ${operations.length} operation(s) but ${recipients.length} recipient(s) were requested`
          );
        }
        for (let i = 0; i < operations.length; i++) {
          const op = operations[i];
          const recipient = recipients[i];
          if (!recipient.address) {
            throw new Error(`Operation ${i} recipient mismatch: expected ${recipient.address}, got ${op.to}`);
          }
          const recipientBaseAddress = recipient.address.split('?')[0];
          if (op.to.toLowerCase() !== recipientBaseAddress.toLowerCase()) {
            throw new Error(`Operation ${i} recipient mismatch: expected ${recipient.address}, got ${op.to}`);
          }
          const opAmountBaseUnits = amountToTip20Units(op.amount).toString();
          if (
            recipient.amount === undefined ||
            recipient.amount === null ||
            opAmountBaseUnits !== recipient.amount.toString()
          ) {
            throw new Error(`Operation ${i} amount mismatch: expected ${recipient.amount}, got ${opAmountBaseUnits}`);
          }

          // Per-recipient token identity (CECHO-2718): TSS signing flows populate
          // tokenName on each recipient from the persisted intent. An explicit
          // per-recipient intent must resolve — unknown names throw rather than skip.
          if (recipient.tokenName) {
            const expectedRecipientToken = this.resolveTokenContractAddress(recipient.tokenName);
            if (op.token.toLowerCase() !== expectedRecipientToken.toLowerCase()) {
              throw new Error(
                `Operation ${i} token contract mismatch: expected ${expectedRecipientToken}, got ${op.token}`
              );
            }
          }

          // Memo-substitution check (CECHO-2718): the memo actually encoded in the
          // transferWithMemo calldata must equal the memo the user requested — via the
          // ?memoId= suffix of the recipient address or the recipient's memo field.
          // An added, removed, or substituted memo must fail verification.
          const requestedMemo = this.getRequestedMemo(recipient);
          if ((op.memo ?? undefined) !== requestedMemo) {
            throw new Error(
              `Operation ${i} memo mismatch: expected ${requestedMemo ?? 'no memo'}, got ${op.memo ?? 'no memo'}`
            );
          }
        }
      }
    }

    // Verify consolidation sweeps send only to this wallet's base address.
    if (consolidationTriggered) {
      this.verifyConsolidationCalls(params.wallet, operations, rawCalls, expectedTokenContractAddress);
    }

    this.verifyFeeToken(tx, txParams);

    return true;
  }

  /**
   * Verify fee token on a TIP-20 transaction when explicitly declared in txParams.
   */
  protected verifyFeeToken(tx: Tip20Transaction, txParams?: VerifyEthTransactionOptions['txParams']): void {
    if (txParams?.feeToken) {
      const txFeeToken = tx.getFeeToken();
      if (txFeeToken?.toLowerCase() !== txParams.feeToken.toLowerCase()) {
        throw new Error(`Fee token mismatch: expected ${txParams.feeToken}, got ${txFeeToken || 'none'}`);
      }
    }
  }

  /**
   * Verify a `fillNonce` TSS intent against a decoded TIP-20 transaction.
   *
   * Expected shape (fail closed on any deviation, mirroring AbstractEthLikeNewCoins.verifyTssFillNonce):
   *   - Single raw self-send call (no TIP-20 token transfer operations)
   *   - `to` = declared `txParams.receiveAddress` (validated as a 20-byte EVM address), or wallet
   *     `baseAddress` / `rootAddress` when `receiveAddress` is omitted
   *   - `data` = empty (`0x` or empty string)
   *   - `value` = `0` or `1` wei
   *   - `nonce`, when declared in `txParams.nonce`, equals the signed transaction nonce
   */
  protected verifyFillNonceTransaction(
    txParams: VerifyEthTransactionOptions['txParams'],
    wallet: VerifyEthTransactionOptions['wallet'],
    tx: Tip20Transaction,
    operations: Tip20Operation[],
    rawCalls: RawContractCall[]
  ): void {
    if (operations.length > 0 || rawCalls.length !== 1) {
      throw new Error(
        `fillNonce transaction must contain exactly one self-send call, got ${operations.length} operation(s) and ${rawCalls.length} raw call(s)`
      );
    }

    const call = rawCalls[0];
    const declaredReceiveAddress = (txParams as { receiveAddress?: unknown } | undefined)?.receiveAddress;
    let expectedDestination: string;
    if (declaredReceiveAddress !== undefined && declaredReceiveAddress !== null) {
      const rawReceiveAddress = String(declaredReceiveAddress).trim();
      const baseReceiveAddress = rawReceiveAddress.split('?')[0].toLowerCase();
      if (!EVM_ADDRESS_RE.test(baseReceiveAddress)) {
        throw new Error(`fillNonce declared receiveAddress is not a valid EVM address: '${declaredReceiveAddress}'`);
      }
      expectedDestination = baseReceiveAddress;
    } else {
      const walletCoinSpecific = wallet?.coinSpecific?.();
      const walletBaseAddress = walletCoinSpecific?.baseAddress || walletCoinSpecific?.rootAddress;
      if (!walletBaseAddress) {
        throw new Error('fillNonce transaction requires a wallet base address to verify against');
      }
      const { baseAddress } = this.getAddressDetails(walletBaseAddress);
      expectedDestination = baseAddress.toLowerCase();
    }

    if (call.to.toLowerCase() !== expectedDestination) {
      throw new Error(
        declaredReceiveAddress !== undefined && declaredReceiveAddress !== null
          ? `fillNonce transaction destination does not match the declared receive address: expected ${expectedDestination}, got ${call.to}`
          : `fillNonce transaction destination does not match wallet base address: expected ${expectedDestination}, got ${call.to}`
      );
    }

    const normalizedData = (call.data ?? '').trim().toLowerCase();
    if (normalizedData !== '' && normalizedData !== '0x') {
      throw new Error('fillNonce transaction must not carry calldata');
    }

    const callValue = call.value ?? '0';
    if (!bigIntValuesEqual(callValue, '0') && !bigIntValuesEqual(callValue, '1')) {
      throw new Error(`fillNonce transaction value must be 0 or 1 wei, got ${callValue}`);
    }

    this.verifyDeclaredNonce('fillNonce', txParams, tx);
  }

  /**
   * Verify an `acceleration` (RBF replacement) TSS intent against a decoded TIP-20 transaction.
   *
   * Mirrors AbstractEthLikeNewCoins (CECHO-2871): Tempo TSS wallets enable
   * STUCK_TRANSACTION_MANAGEMENT_TSS, and Wallet Platform prebuilds replacement transactions
   * without carrying the original recipients in txParams. When a nonce is declared, enforce
   * that the replacement transaction uses that exact nonce.
   *
   * Acceleration prebuilds also carry no recipients — and the SDK's acceleration intent
   * declares no nonce — so the nonce check alone leaves raw calls unverified. Reapply the
   * base-branch guard (CECHO-2718): when a token identity is known, every raw call must
   * target that token contract. Token transfer operations are already checked against it
   * in verifyTransaction, so valid TIP-20 accelerations still pass.
   */
  protected verifyAccelerationTransaction(
    txParams: VerifyEthTransactionOptions['txParams'],
    tx: Tip20Transaction,
    rawCalls: RawContractCall[],
    expectedTokenContractAddress?: string
  ): void {
    if (expectedTokenContractAddress && rawCalls.length > 0) {
      this.verifyRawCallsTargetExpectedToken(rawCalls, expectedTokenContractAddress);
    }
    this.verifyDeclaredNonce('acceleration', txParams, tx);
  }

  /**
   * Without explicit recipients there is no calldata to compare raw calls against, so a
   * token-substituted raw call (e.g. a plain transfer() on another token contract, or a
   * transferWithMemo whose memo does not decode as an operation) would otherwise ride
   * through unverified. Fail closed: every raw call must target the intended token contract.
   */
  protected verifyRawCallsTargetExpectedToken(rawCalls: RawContractCall[], expectedTokenContractAddress: string): void {
    for (let i = 0; i < rawCalls.length; i++) {
      if (rawCalls[i].to.toLowerCase() !== expectedTokenContractAddress.toLowerCase()) {
        throw new Error(
          `Raw call ${i} targets ${rawCalls[i].to} instead of the expected token contract ` +
            `${expectedTokenContractAddress}; refusing to verify a call to an unexpected contract`
        );
      }
    }
  }

  /**
   * When `txParams.nonce` is declared, validate that it is a non-negative integer and equals
   * the decoded TIP-20 transaction nonce.
   */
  protected verifyDeclaredNonce(
    intentLabel: string,
    txParams: VerifyEthTransactionOptions['txParams'],
    tx: Tip20Transaction
  ): void {
    const rawNonce = (txParams as { nonce?: unknown } | undefined)?.nonce;
    if (rawNonce === undefined || rawNonce === null) {
      return;
    }
    const declaredNonce = String(rawNonce).trim();
    if (!NON_NEGATIVE_INT_RE.test(declaredNonce)) {
      throw new Error(`${intentLabel} declared nonce must be a non-negative integer, got '${rawNonce}'`);
    }
    const txNonce = tx.toJson().nonce;
    if (!bigIntValuesEqual(declaredNonce, txNonce)) {
      throw new Error(`${intentLabel} transaction nonce ${txNonce} does not match the declared nonce ${declaredNonce}`);
    }
  }

  /**
   * Verify that a consolidation transaction only sweeps tokens to this wallet's base address.
   * For TIP-20 operations, every operation destination must match the wallet base address
   * (token contract is enforced above when expectedTokenContractAddress is known).
   * For raw calls, only canonical zero-value ERC-20 transfer(address,uint256) calls targeting
   * the wallet base address (and expected token contract when known) are accepted.
   */
  protected verifyConsolidationCalls(
    wallet: VerifyEthTransactionOptions['wallet'],
    operations: Tip20Operation[],
    rawCalls: RawContractCall[],
    expectedTokenContractAddress?: string
  ): void {
    const walletCoinSpecific = wallet?.coinSpecific?.();
    const walletBaseAddress = walletCoinSpecific?.baseAddress || walletCoinSpecific?.rootAddress;
    if (!walletBaseAddress) {
      throw new Error('Unable to determine base address for consolidation');
    }
    const { baseAddress: expectedBaseAddress } = this.getAddressDetails(walletBaseAddress);
    const normalizedBaseAddress = expectedBaseAddress.toLowerCase();

    if (operations.length > 0) {
      for (let i = 0; i < operations.length; i++) {
        const op = operations[i];
        if (op.to.toLowerCase() !== normalizedBaseAddress) {
          throw new Error(
            `Consolidation operation ${i} recipient mismatch: expected wallet base address ${expectedBaseAddress}, got ${op.to}`
          );
        }
      }
      return;
    }

    for (let i = 0; i < rawCalls.length; i++) {
      const rawCall = rawCalls[i];
      if (!bigIntValuesEqual(rawCall.value ?? '0', '0')) {
        throw new Error(`Consolidation raw call ${i} must not carry native value, got ${rawCall.value}`);
      }
      const data = rawCall.data.toLowerCase();
      if (
        !data.startsWith(ERC20_TRANSFER_SELECTOR) ||
        data.length !== CANONICAL_ERC20_TRANSFER_HEX_LENGTH ||
        !/^0x[0-9a-f]+$/.test(data) ||
        data.slice(10, 34) !== ZERO_PADDED_ADDRESS_PREFIX
      ) {
        throw new Error(`Consolidation raw call ${i} calldata is not a canonical ERC-20 transfer`);
      }
      const decodedRecipient = `0x${data.slice(34, 74)}`;
      if (decodedRecipient !== normalizedBaseAddress) {
        throw new Error(
          `Consolidation raw call ${i} recipient mismatch: expected wallet base address ${expectedBaseAddress}, got ${decodedRecipient}`
        );
      }
      if (expectedTokenContractAddress && rawCall.to.toLowerCase() !== expectedTokenContractAddress.toLowerCase()) {
        throw new Error(
          `Consolidation raw call ${i} targets ${rawCall.to} instead of the expected token contract ${expectedTokenContractAddress}`
        );
      }
    }
  }

  /**
   * The TIP-20 token contract address the transaction must transfer against,
   * as implied by user intent. TIP-20 token coins (Tip20Token) override this
   * with their own contract address. For the base Tempo coin, an explicit
   * txParams.tokenName is resolved through statics and must resolve — an
   * unresolvable name means intent cannot be verified, so this throws.
   *
   * Returns undefined when the request carries no token identity at the coin
   * or txParams level. Verification then falls back to per-recipient tokenName
   * (set on recipients by the TSS signing flow from the persisted intent) inside
   * the recipients loop. The residual gap — a base-coin prebuild with token
   * operations and no token identity anywhere — is accepted: consolidation and
   * other platform-driven flows legitimately call verifyTransaction without a
   * user-chosen token, and they cannot be verified without breaking.
   */
  protected getExpectedTokenContractAddress(txParams?: VerifyEthTransactionOptions['txParams']): string | undefined {
    if (!txParams?.tokenName) {
      return undefined;
    }
    return this.resolveTokenContractAddress(txParams.tokenName);
  }

  /**
   * Resolve a user-supplied tokenName to its TIP-20 contract address.
   * @throws Error if the name is unknown in statics or does not define a token
   * contract — explicit token intent must be verifiable, never silently skipped.
   */
  protected resolveTokenContractAddress(tokenName: string): string {
    let token: Readonly<StaticsBaseCoin>;
    try {
      token = coins.get(tokenName);
    } catch {
      throw new Error(
        `tokenName '${tokenName}' is unknown; refusing to verify a token transfer whose intended token cannot be identified`
      );
    }
    if (!(token instanceof ContractAddressDefinedToken)) {
      throw new Error(
        `tokenName '${tokenName}' does not define a token contract address; refusing to verify a token transfer whose intended token cannot be identified`
      );
    }
    return token.contractAddress.toString();
  }

  /**
   * Extract the memo the user requested for a recipient: either the memoId
   * suffix of the recipient address (`0x...?memoId=N`) or the recipient's memo
   * field. An empty-string memo field counts as no memo, matching the encoder
   * (an empty memo is encoded as a zero bytes32 and decodes back as undefined).
   * If both forms are present they must agree — an ambiguous memo request fails
   * closed rather than silently preferring one.
   * Returns undefined when no memo was requested.
   * @throws Error if the recipient address carries a malformed query string or
   * the two memo forms disagree
   */
  protected getRequestedMemo(
    recipient: NonNullable<VerifyEthTransactionOptions['txParams']['recipients']>[number]
  ): string | undefined {
    let memoId: string | undefined;
    if (recipient.address.includes('?')) {
      // getAddressDetails validates the full format: only a single, valid memoId allowed
      memoId = this.getAddressDetails(recipient.address).memoId ?? undefined;
    }
    const memoField =
      'memo' in recipient && typeof recipient.memo === 'string' && recipient.memo !== '' ? recipient.memo : undefined;
    if (memoId !== undefined && memoField !== undefined && memoId !== memoField) {
      throw new Error(
        `Recipient '${recipient.address}' carries both ?memoId=${memoId} and memo '${memoField}'; ambiguous memo request`
      );
    }
    return memoId ?? memoField;
  }

  /**
   * Set coin-specific fields in the intent for Tempo TSS transactions.
   * Ensures feeToken is properly wired through the intent for Tempo transactions.
   * @param intent - The populated intent to modify
   * @param params - The parameters containing feeToken
   */
  setCoinSpecificFieldsInIntent(intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions): void {
    if (params.feeToken) {
      intent.feeOptions = intent.feeOptions
        ? { ...intent.feeOptions, feeToken: params.feeToken }
        : { feeToken: params.feeToken };
    }
  }

  /**
   * Query the Tempo Alchemy RPC for recovery balance/nonce information.
   * Routes through queryTempoRpc using the URL from environments.ts.
   */
  async recoveryBlockchainExplorerQuery(
    query: Record<string, string>,
    apiKey?: string
  ): Promise<Record<string, unknown>> {
    const evmConfig = common.Environments[this.bitgo.getEnv()].evm;
    const coinFamily = this.getFamily();
    if (!evmConfig || !(coinFamily in evmConfig)) {
      throw new Error(`env config missing for ${coinFamily} in ${this.bitgo.getEnv()}`);
    }
    const token = apiKey || evmConfig[coinFamily].apiToken;
    const rpcUrl = evmConfig[coinFamily].baseUrl;
    return this.queryTempoRpc(query, rpcUrl, token);
  }

  /**
   * Translates Etherscan-style recovery queries into Tempo Alchemy JSON-RPC calls.
   *
   * Supported:
   *   account/balance      → returns { result: '0' } (no native coin on Tempo)
   *   account/tokenbalance → eth_call (balanceOf selector 0x70a08231) → { result: decimalString }
   *   account/txlist       → eth_getTransactionCount → { nonce: number }
   */
  private async queryTempoRpc(
    query: Record<string, string>,
    rpcUrl: string,
    apiKey?: string
  ): Promise<Record<string, unknown>> {
    const endpoint = apiKey ? `${rpcUrl}${apiKey}` : rpcUrl;
    const { module, action, address, contractaddress, tag } = query;

    let method: string;
    let params: unknown[];

    if (module === 'account' && action === 'balance') {
      return { result: '0' };
    } else if (module === 'account' && action === 'tokenbalance') {
      const paddedAddr = (address ?? '').replace(/^0x/, '').padStart(64, '0');
      method = 'eth_call';
      params = [{ to: contractaddress, data: '0x70a08231' + paddedAddr }, tag ?? 'latest'];
    } else if (module === 'account' && action === 'txlist') {
      method = 'eth_getTransactionCount';
      params = [address, 'latest'];
    } else {
      throw new Error(`queryTempoRpc: unsupported module=${module} action=${action}`);
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method, params, id: 1 }),
    });

    if (!res.ok) {
      throw new Error(`Could not reach Tempo RPC endpoint (HTTP ${res.status})`);
    }

    const body = (await res.json()) as { result?: unknown; error?: { message: string } };
    if (body.error) {
      throw new Error(`Tempo RPC error: ${body.error.message}`);
    }

    if (module === 'account' && action === 'txlist') {
      return { nonce: parseInt(body.result as string, 16) };
    }

    try {
      return { result: BigInt(body.result as string).toString() };
    } catch {
      return { result: '0' };
    }
  }

  /**
   * Shared helper: queries the token balance, computes sweep amount, and builds
   * an unsigned TIP-20 transfer transaction. Used by both recovery paths.
   *
   * - tokenContractAddress: the token to sweep (defaults to pathUSD)
   * - feeToken: always pathUSD
   * - If sweeping pathUSD itself, reserves gasLimit × maxFeePerGas / 10^12 pathUSD units for fees.
   */
  private async buildTempoSweepTx(
    walletAddress: string,
    params: RecoverOptions
  ): Promise<{ tx: Tip20Transaction; nonce: number; sweepAmount: bigint; gasMarginUnits: bigint }> {
    if (!params.tokenContractAddress) {
      throw new Error('tokenContractAddress is required for sweep');
    }
    const tokenAddress = params.tokenContractAddress;

    const pathUsdTokenName = this.getChain() === MAINNET_COIN ? PATH_USD_TOKEN_MAINNET : PATH_USD_TOKEN_TESTNET;
    const pathUsdAddress = (coins.get(pathUsdTokenName) as unknown as { contractAddress: string }).contractAddress;

    const rawBalance = await this.queryAddressTokenBalance(tokenAddress, walletAddress, params.apiKey);
    const balance = BigInt(rawBalance.toString());

    const isPathUsd = tokenAddress.toLowerCase() === pathUsdAddress.toLowerCase();
    const gasLimitBig = BigInt(params.gasLimit ?? 700_000);
    const maxFeePerGasBig = BigInt(params.eip1559?.maxFeePerGas ?? 20_000_000_000);
    // 75% buffer on top of gasLimit × maxFeePerGas to cover actual on-chain gas variance
    const gasMarginUnits = (gasLimitBig * maxFeePerGasBig * 175n) / (10n ** 12n * 100n);
    const sweepAmount = isPathUsd ? balance - gasMarginUnits : balance;

    if (sweepAmount <= 0n) {
      throw new Error(
        `Insufficient balance in ${tokenAddress}: ${balance} units (minimum required: ${
          isPathUsd ? gasMarginUnits + 1n : 1n
        })`
      );
    }

    const sweepAmountHuman = tip20UnitsToAmount(sweepAmount);
    const nonce = await this.getAddressNonce(walletAddress, params.apiKey);

    const txBuilder = this.getTransactionBuilder() as unknown as Tip20TransactionBuilder;
    txBuilder
      .addOperation({ token: tokenAddress, to: params.recoveryDestination, amount: sweepAmountHuman })
      .feeToken(pathUsdAddress)
      .nonce(nonce)
      .gas(gasLimitBig)
      .maxFeePerGas(maxFeePerGasBig)
      .maxPriorityFeePerGas(BigInt(params.eip1559?.maxPriorityFeePerGas ?? 10_000_000_000));

    const tx = (await txBuilder.build()) as Tip20Transaction;
    return { tx, nonce, sweepAmount, gasMarginUnits };
  }

  /**
   * Overrides the base-class recoverTSS to use TIP-20 transactions instead of standard ETH.
   *
   * Two paths:
   *   - Unsigned sweep (plain public key shares): delegates to buildUnsignedSweepTxnTSS
   *   - Signed sweep (encrypted keys + passphrase): builds and signs a TIP-20 tx via MPC
   */
  protected async recoverTSS(
    params: RecoverOptions
  ): Promise<RecoveryInfo | OfflineVaultTxInfo | UnsignedSweepTxMPCv2> {
    this.validateRecoveryParams(params);
    const userKey = (params.userKey ?? '').replace(/\s/g, '');
    const backupKey = (params.backupKey ?? '').replace(/\s/g, '');

    if (getIsUnsignedSweep({ userKey, backupKey, isTss: params.isTss })) {
      return this.buildUnsignedSweepTxnTSS(params);
    }

    // Signed sweep: decrypt MPC v2 key shares
    const { userKeyShare, backupKeyShare, commonKeyChain } = await ECDSAUtils.getMpcV2RecoveryKeyShares(
      userKey,
      backupKey,
      params.walletPassphrase,
      this.bitgo
    );

    const MPC = new Ecdsa();
    const derivedCommonKeyChain = MPC.deriveUnhardened(commonKeyChain, 'm/0');
    const backupKeyPair = new KeyPair({ pub: derivedCommonKeyChain.slice(0, 66) });
    const baseAddress = backupKeyPair.getAddress();
    this.assertTssBaseAddressMatchesWallet(baseAddress, params);

    const { tx: unsignedTx } = await this.buildTempoSweepTx(baseAddress, params);
    const serializedHex = await unsignedTx.serialize();

    // Hash the unsigned 0x76 tx — matches Tip20TransactionBuilder's own signing logic
    const msgHashHex = ethers.utils.keccak256(ethers.utils.arrayify(serializedHex));
    const messageHash = Buffer.from(msgHashHex.replace('0x', ''), 'hex');

    const signature = await ECDSAUtils.signRecoveryMpcV2(messageHash, userKeyShare, backupKeyShare, commonKeyChain);

    // ECDSAMethodTypes.Signature.r/s are 64-char hex WITHOUT 0x prefix
    unsignedTx.setSignature({
      r: `0x${signature.r}`,
      s: `0x${signature.s}`,
      yParity: signature.recid,
    });

    const signedHex = await unsignedTx.serialize();
    const txId = ethers.utils.keccak256(ethers.utils.arrayify(signedHex));
    return { id: txId, tx: signedHex };
  }

  /**
   * Builds an unsigned TIP-20 sweep transaction for the offline vault (unsigned sweep path).
   * Called by recoverTSS when plain public key shares are provided.
   */
  protected async buildUnsignedSweepTxnTSS(params: RecoverOptions): Promise<OfflineVaultTxInfo | UnsignedSweepTxMPCv2> {
    const backupKey = this.getTssCommonKeychain(params);
    if (!backupKey) {
      throw new Error('missing commonKeyChain');
    }
    const derivationPath = params.derivationSeed ? getDerivationPath(params.derivationSeed) : 'm/0';
    const MPC = new Ecdsa();
    const derivedCommonKeyChain = MPC.deriveUnhardened(backupKey, derivationPath);
    const backupKeyPair = new KeyPair({ pub: derivedCommonKeyChain.slice(0, 66) });
    const baseAddress = backupKeyPair.getAddress();
    // Fail closed on a wrong keychain, as the base class does. A derivationSeed sweeps a
    // pseudorandom child the caller cannot predict, so there is nothing to compare against.
    if (!params.derivationSeed) {
      this.assertTssBaseAddressMatchesWallet(baseAddress, params);
    }

    const { tx, nonce, sweepAmount, gasMarginUnits } = await this.buildTempoSweepTx(baseAddress, params);
    const serializedHex = await tx.serialize();
    const serializedTxHex = serializedHex.replace('0x', '');
    const signableHex = ethers.utils.keccak256(ethers.utils.arrayify(serializedHex)).replace('0x', '');

    return {
      txRequests: [
        {
          walletCoin: this.getChain(),
          transactions: [
            {
              unsignedTx: {
                serializedTxHex,
                signableHex,
                derivationPath,
                feeInfo: {
                  fee: Number(gasMarginUnits),
                  feeString: tip20UnitsToAmount(gasMarginUnits),
                },
                parsedTx: {
                  spendAmount: tip20UnitsToAmount(sweepAmount),
                  outputs: [
                    {
                      coinName: this.getChain(),
                      address: params.recoveryDestination,
                      valueString: tip20UnitsToAmount(sweepAmount),
                    },
                  ],
                },
                coinSpecific: { commonKeyChain: backupKey },
                eip1559: params.eip1559,
                replayProtectionOptions: params.replayProtectionOptions,
              },
              nonce,
              signatureShares: [],
            },
          ],
        },
      ],
    };
  }

  /**
   * Get transaction builder for Tempo.
   */
  protected getTransactionBuilder(common?: EthLikeCommon.default): TransactionBuilder {
    return new Tip20TransactionBuilder(coins.get(this.getBaseChain())) as unknown as TransactionBuilder;
  }
}
