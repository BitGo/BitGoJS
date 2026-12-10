import { BaseCoin as StaticsBaseCoin, CoinFamily, coins, FlareNetwork } from '@bitgo/statics';
import {
  AuditDecryptedKeyParams,
  BaseCoin,
  BitGoBase,
  EcdsaUtils,
  IWallet,
  KeyPair,
  MPCAlgorithm,
  MultisigType,
  multisigTypes,
  ParsedTransaction,
  ParseTransactionOptions,
  SignedTransaction,
  VerifyAddressOptions,
  TransactionType,
  ITransactionRecipient,
  InvalidAddressError,
  UnexpectedAddressError,
  InvalidTransactionError,
  BaseTransaction,
  SigningError,
  MethodNotImplementedError,
  SignableTransaction,
  isAvalancheAtomicTx,
} from '@bitgo/sdk-core';
import * as FlrpLib from './lib';
import {
  ADDRESS_SEPARATOR,
  CreatePairedWalletParams,
  CreatePairedWalletResponse,
  Dimensions,
  FeeDimensions,
  FlrpEntry,
  FlrpExplainTransactionOptions,
  FlrpSignTransactionOptions,
  FlrpTransactionParams,
  FlrpVerifyTransactionOptions,
} from './lib/iface';
import utils from './lib/utils';
import BigNumber from 'bignumber.js';
import { isValidAddress as isValidEthAddress, keccak256 } from 'ethereumjs-util';
import { createHash } from 'crypto';
import { ecc } from '@bitgo/secp256k1';
import { pvm as FlarePvm, Common as FlareCommon, pvmSerial, UnsignedTx, TransferOutput } from '@flarenetwork/flarejs';

// P-chain dynamic-fee protocol constants (Flare fee weights, order: bandwidth, dbRead,
// dbWrite, compute) — the same weights the fixture feeState and flarejs use.
const PVM_FEE_WEIGHTS: Dimensions = {
  [FeeDimensions.Bandwidth]: 1,
  [FeeDimensions.DBRead]: 1000,
  [FeeDimensions.DBWrite]: 1000,
  [FeeDimensions.Compute]: 4,
};
// Ceiling on the dynamic-fee gas price used to bound export fees: ~4x the observed
// network price (251 on mainnet/testnet fee states, minPrice 250), leaving spike
// headroom while still bounding burned fees proportionally to the tx's own gas.
// If the network price sustainably exceeds ~250 nFLR for an extended period this
// value should be updated via statics; a stale ceiling would over-reject legitimate
// exports once the actual fee rises above it.
const GAS_PRICE_CEILING = 1_000n;

/**
 * Normalize an address (or tilde-joined owner set) for comparison: case-insensitive
 * and order-insensitive over the sorted owner set. Handles both single addresses and
 * multisig owner sets for P-chain destinations.
 */
function normalizeAddressSet(address: string): string {
  return address
    .split(ADDRESS_SEPARATOR)
    .map((a) => a.trim().toLowerCase())
    .sort()
    .join(ADDRESS_SEPARATOR);
}

export class Flrp extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;

  constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Flrp(bitgo, staticsCoin);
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
  getBaseFactor(): string | number {
    return Math.pow(10, this._staticsCoin.decimalPlaces);
  }

  /** inherited doc */
  getDefaultMultisigType(): MultisigType {
    return multisigTypes.tss;
  }

  /** @inheritdoc */
  supportsTss(): boolean {
    return true;
  }

  /** @inheritdoc */
  getMPCAlgorithm(): MPCAlgorithm {
    return 'ecdsa';
  }

  async verifyTransaction(params: FlrpVerifyTransactionOptions): Promise<boolean> {
    const txHex = params.txPrebuild && params.txPrebuild.txHex;
    if (!txHex) {
      throw new Error('missing required tx prebuild property txHex');
    }
    let tx;
    try {
      const txBuilder = this.getBuilder().from(txHex);
      tx = await txBuilder.build();
    } catch (error) {
      throw new Error(`Invalid transaction: ${error.message}`);
    }
    const explainedTx = tx.explainTransaction();

    const type = params.txParams.type;
    // WP intentType aliases (lowercase) must map to TransactionType enum keys.
    // 'ImportToC' aliases to 'Import' (TransactionType has no ImportToC key — the previous
    // gate exemption for it was masking that gap and skipped the type check entirely).
    const normalizedType =
      type === 'stake'
        ? 'AddPermissionlessDelegator'
        : type === 'export'
        ? 'Export'
        : type === 'import' || type === 'importtoc' || type === 'ImportToC'
        ? 'Import'
        : type;

    // When type is provided, verify it matches the parsed transaction.
    // When type is not provided (MPC/TSS intent flow where buildParams are unavailable),
    // rely on explainedTx.type from the parsed hex — but every branch below still
    // validates the destination/value fields it can bind to intent.
    if (normalizedType && explainedTx.type !== TransactionType[normalizedType]) {
      throw new Error('Tx type does not match with expected txParams type');
    }

    switch (explainedTx.type) {
      case TransactionType.Export:
        if (!params.txParams.recipients || params.txParams.recipients?.length !== 1) {
          throw new Error('Export Tx requires a recipient');
        } else {
          await this.validateExportTx(params.txParams.recipients, explainedTx, tx, params);
        }
        break;
      case TransactionType.Import:
        if (tx.isTransactionForCChain) {
          // Import to C-chain: the single output pays all imported value to a C-chain
          // address, which must equal the expected recipient (CECHO-2717) — a prebuild
          // paying the wallet's in-flight UTXOs to any other address must fail.
          if (explainedTx.outputs.length !== 1) {
            throw new Error('Expected 1 output in import transaction');
          }
          if (!params.txParams.recipients || params.txParams.recipients.length !== 1) {
            throw new Error('Expected 1 recipient in import transaction');
          }
          const importDestination = explainedTx.outputs[0].address;
          const expectedCDestination = params.txParams.recipients[0].address;
          if (!isValidEthAddress(importDestination)) {
            throw new Error(`Invalid C-chain import destination: ${importDestination}`);
          }
          // The expected recipient must come from the caller's request — the TSS signing
          // flow resolves recipients from the persisted intent, and prebuild flows carry
          // the caller's request params. RESIDUAL TRUST ASSUMPTION: on the TSS path the
          // intent itself is stored server-side, so a platform that controls both the
          // intent and the prebuild is not caught by this comparison; there is no
          // wallet-side C-chain anchor to cross-check against either (the paired C
          // address is keccak(pubkey)[12:], which cannot be derived from the P-chain
          // rootAddress — bech32 carries only ripemd160(pubkey)). Defense against a
          // fully compromised platform rests on the sdk-core digest-binding work, not here.
          if (typeof expectedCDestination !== 'string' || !isValidEthAddress(expectedCDestination)) {
            throw new Error(`Invalid expected C-chain import recipient: ${expectedCDestination}`);
          }
          if (importDestination.toLowerCase() !== expectedCDestination.toLowerCase()) {
            throw new Error(
              `Import destination ${importDestination} does not match the expected recipient ${expectedCDestination}`
            );
          }
          this.validateImportTx(explainedTx.inputs, params.txParams);
          this.validateImportFee(explainedTx);
        } else {
          // Import to P-chain: the output owner set receiving the imported value must be
          // the wallet's own address, with its spend policy preserved (CECHO-2717).
          if (explainedTx.outputs.length !== 1) {
            throw new Error('Expected 1 output in import transaction');
          }
          this.validateImportTx(explainedTx.inputs, params.txParams);
          this.validateImportDestination(explainedTx.outputs[0].address, params);
          this.validateImportOutputPolicy(tx);
          this.validateImportFee(explainedTx);
        }
        break;
      case TransactionType.AddPermissionlessDelegator:
        if (params.txParams.stakingOptions) {
          this.validateDelegationTx(params.txParams, explainedTx, tx);
          await this.validateDelegationOwners(tx, params);
        } else {
          // MPC staking-service flow (CECHO-2715): txRequests are created by
          // staking-service with no buildParams, so txParams arrives via
          // resolveEffectiveTxParams from the persisted intent. Since CECHO-2904 that
          // resolver surfaces intent.stakingOptions (nodeID/amount/durationSeconds,
          // rewardAddress when declared) into txParams, so the intent branch above binds
          // them. This wallet-anchored fallback remains only for txRequests whose
          // persisted intent carries no usable stakingOptions (legacy requests) and for
          // direct callers: the stake/change ownership checks still run, failing closed
          // when no wallet anchor is available. Residual: nodeID/rewards/amount stay
          // unbound on this path.
          const walletAnchor = params.wallet?.coinSpecific()?.rootAddress || params.wallet?.receiveAddress();
          this.validateDelegationWalletOwnership(tx, walletAnchor);
        }
        break;
      default:
        throw new Error('Tx type is not supported yet');
    }
    return true;
  }

  /**
   * Check if export txn is valid, based on expected tx params.
   * Besides the amount window, binds the exported outputs and change outputs to
   * wallet-owned addresses (CECHO-2716): a malicious prebuild spending the wallet's
   * UTXOs while paying an attacker-owned export output or change must fail.
   *
   * @param {ITransactionRecipient[]} recipients expected recipients and info
   * @param {FlrpLib.TransactionExplanation} explainedTx explained export transaction
   * @param {FlrpLib.Transaction} tx parsed transaction, used to distinguish the export direction
   * @param {FlrpVerifyTransactionOptions} params verification params carrying the wallet
   */
  async validateExportTx(
    recipients: ITransactionRecipient[],
    explainedTx: FlrpLib.TransactionExplanation,
    tx: FlrpLib.Transaction,
    params: FlrpVerifyTransactionOptions
  ): Promise<void> {
    const maxImportFee = (this._staticsCoin.network as FlareNetwork).maxImportFee;
    const recipientAmount = new BigNumber(recipients[0].amount);
    if (
      recipientAmount.isGreaterThan(explainedTx.outputAmount) ||
      recipientAmount.plus(maxImportFee).isLessThan(explainedTx.outputAmount)
    ) {
      throw new Error(
        `Tx total amount ${explainedTx.outputAmount} does not match with expected total amount field ${recipientAmount} and max import fee ${maxImportFee}`
      );
    }

    // Guard against a zero-output export before accessing outputs[0]; also ensures a
    // two-output exploit (attacker destination at outputs[1]) is fully covered below.
    if (!explainedTx.outputs || explainedTx.outputs.length === 0) {
      throw new Error('Export tx has no exported outputs; refusing to verify');
    }
    for (const output of explainedTx.outputs) {
      if (!utils.isValidAddress(output.address)) {
        throw new Error(`Invalid P-chain address ${output.address}`);
      }
    }
    if (tx.isTransactionForCChain) {
      // C→P export: every exported output must pay the P-chain destination named by
      // the recipient. Bind all outputs when the caller carries the destination
      // (CECHO-2716). A two-output prebuild whose second output pays an attacker is
      // caught by looping over all outputs rather than checking only outputs[0].
      // RESIDUAL: an empty placeholder leaves the destination unbound — legitimate
      // external destinations are held server-side, so wallet-binding here would
      // false-reject cross-wallet exports. Tracked as CECHO-2867 (supply the
      // destination client-side so it can be bound).
      const expectedExportDestination = recipients[0].address;
      if (expectedExportDestination) {
        if (!utils.isValidAddress(expectedExportDestination)) {
          throw new Error(`Invalid expected export destination: ${expectedExportDestination}`);
        }
        for (const output of explainedTx.outputs) {
          if (normalizeAddressSet(output.address) !== normalizeAddressSet(expectedExportDestination)) {
            throw new Error(
              `Export destination ${output.address} does not match the expected recipient ${expectedExportDestination}`
            );
          }
        }
      }
    } else {
      // P→C export: ALL exported outputs and every P-chain change output must be
      // wallet-owned. A two-output prebuild that hides an attacker-owned second output
      // behind a wallet-owned first output is caught by looping over all outputs
      // (CECHO-2716).
      //
      // The owner anchor is DERIVED FROM THE WALLET'S KEYCHAINS (client-verified key
      // material, the same derivation isWalletAddress uses) — not from platform-served
      // wallet fields: a compromised platform controls the prebuild AND
      // rootAddress/receiveAddress, so those cannot anchor the ownership check.
      // Fail closed when the keychain-derived owner set is unavailable.
      const anchorOwners = await this.deriveWalletOwnerSetFromKeychains(params.wallet);
      if (anchorOwners.size === 0) {
        throw new Error('Unable to verify P-chain export: could not derive the wallet owner set from keychains');
      }
      for (const output of explainedTx.outputs) {
        this.requireWalletOwnedAddresses('Export output', output.address, anchorOwners);
      }
      for (const changeOutput of explainedTx.changeOutputs) {
        this.requireWalletOwnedAddresses('Export change output', changeOutput.address, anchorOwners);
      }
      // Locktime/threshold policy on the raw outputs (review hardening for
      // CECHO-2716): a wallet-owned output with a far-future locktime or a malformed
      // threshold would lock or strand the funds rather than steal them, but must
      // still fail verification.
      this.validateExportOutputPolicy(tx);
      // Bound the implied burned fee (review hardening for CECHO-2716): the ceiling
      // scales with the tx's own gas so many-input exports stay verifiable.
      this.validateExportFee(explainedTx, tx);
    }
  }

  /**
   * Derive the wallet's P-chain owner addresses from its keychain public keys —
   * the same derivation isWalletAddress performs. Keychains are fetched by the
   * wallet's key IDs; their public key material is the client-trusted source of
   * wallet identity, unlike platform-served wallet fields (rootAddress/receiveAddress),
   * which a compromised platform controls alongside the prebuild.
   * TSS/MPC keychains carry the joint public key in `commonKeychain` (130 hex chars:
   * 33-byte compressed public key + 32-byte chain code — the same field sdk-core's
   * verifyMPCWalletAddress reads) and may not populate `pub`. The compressed public
   * key is extracted from it exactly as sdk-core's EcdsaUtils does; a malformed
   * commonKeychain throws and fails closed. The address is derived from the root
   * public key with no HD derivation path — the same convention flrp's isWalletAddress
   * MPC branch uses, which production createAddress verification already exercises.
   * FLRP TSS wallets use the root-key address directly (ripemd160(sha256(pubkey)));
   * no m/{index} sub-paths exist in production FLRP MPC wallets, so root-key
   * derivation matches what the builder pays. A keychain with neither pub nor
   * commonKeychain yields an incomplete owner set that fails closed in the caller.
   *
   * @param {IWallet} wallet the wallet whose keychains define the owner set
   * @returns the wallet's normalized owner addresses; empty when no keychains resolve
   */
  private async deriveWalletOwnerSetFromKeychains(wallet: IWallet | undefined): Promise<Set<string>> {
    if (!wallet) {
      return new Set();
    }
    const keyIds = wallet.keyIds();
    if (keyIds.length === 0) {
      return new Set();
    }
    const keychains = await Promise.all(keyIds.map(async (keyId) => wallet.baseCoin.keychains().get({ id: keyId })));
    const publicKeys = keychains.map((keychain) => {
      if (typeof keychain.pub === 'string') {
        return keychain.pub;
      }
      if (typeof keychain.commonKeychain === 'string') {
        // A TSS commonKeychain is the 33-byte compressed public key followed by the
        // 32-byte chain code (130 hex chars) — NOT a bare public key. Extract the
        // public key exactly as sdk-core's EcdsaUtils does; a malformed length throws
        // and fails closed rather than feeding chain-code bytes to KeyPair.
        return EcdsaUtils.getPublicKeyFromCommonKeychain(keychain.commonKeychain);
      }
      return undefined;
    });
    if (publicKeys.some((pub) => typeof pub !== 'string')) {
      return new Set();
    }
    const networkType = this._staticsCoin.network.type;
    const ownerAddresses = publicKeys.map((pub) => new FlrpLib.KeyPair({ pub: pub as string }).getAddress(networkType));
    return new Set(ownerAddresses.map((address) => address.toLowerCase()));
  }

  /**
   * Bind the P→C export's output spend policy (review hardening for CECHO-2716):
   * every exported output and change output must be immediately spendable
   * (locktime 0) and structurally sound (threshold between 1 and the owner count).
   * A wallet-owned output with a far-future locktime freezes the funds; a threshold
   * above the owner count strands them. The exact threshold is not bound to the
   * wallet's configuration — no authoritative expected threshold reaches
   * verifyTransaction (TSS wallets use 1, custodial m-of-n uses m), and the SDK's
   * MPC builder legitimately produces single-key outputs, so neither threshold
   * equality nor a minimum owner count can be enforced without false-rejecting
   * legitimate exports. The keychain-derived wallet-ownership requirement in
   * validateExportTx is what prevents platform-controlled theft; pinning the
   * expected owner set / threshold by wallet type is tracked as CECHO-2868.
   *
   * @param {FlrpLib.Transaction} tx parsed P→C export carrying the raw outputs
   * @throws Error when any output locktime is nonzero or its threshold is invalid
   */
  private validateExportOutputPolicy(tx: FlrpLib.Transaction): void {
    const pvmExportTx = (tx.getFlareTransaction() as UnsignedTx).getTx() as pvmSerial.ExportTx;
    const outputs = [...pvmExportTx.outs, ...pvmExportTx.baseTx.outputs];
    for (const transferableOutput of outputs) {
      const output = transferableOutput.output as TransferOutput;
      const locktime = output.getLocktime();
      if (locktime !== 0n) {
        throw new Error(
          `Export output locktime ${locktime} must be 0 — a time-locked output would freeze the wallet's funds`
        );
      }
      const threshold = output.getThreshold();
      const ownerCount = output.getOwners().length;
      if (threshold < 1 || threshold > ownerCount) {
        throw new Error(
          `Export output threshold ${threshold} is invalid for ${ownerCount} owner(s); refusing to verify`
        );
      }
    }
  }

  /**
   * Bound the fee burned by a P→C export (review hardening for CECHO-2716): the
   * difference between the consumed input value and the exported amount plus change
   * is burned as the export fee. Without this check, a prebuild with a tiny
   * wallet-owned change output could burn the remainder of the spent UTXOs as fee
   * and still verify.
   *
   * The ceiling scales with the tx's own gas (flarejs getTxComplexity × the P-chain
   * fee weights, times a gas-price ceiling of ~4x the observed network price) — a
   * flat cap would false-reject legitimate many-input exports, since the P-chain
   * dynamic fee grows linearly with input count (~1M nFLR per 2-of-3 input at the
   * observed price 251, so ≥10 inputs already exceed the flat maxImportFee). The
   * flat maxImportFee remains the floor of the bound. Fails closed when any total
   * is not a finite number.
   *
   * @param {FlrpLib.TransactionExplanation} explainedTx parsed export explanation
   * @param {FlrpLib.Transaction} tx parsed export carrying the raw tx for gas computation
   * @throws Error when the burned fee exceeds the complexity-scaled fee bound or
   * totals are not finite
   */
  private validateExportFee(explainedTx: FlrpLib.TransactionExplanation, tx: FlrpLib.Transaction): void {
    const maxImportFee = (this._staticsCoin.network as FlareNetwork).maxImportFee;
    // Input entries carry `value` (the UTXO amount); output and change entries carry `amount`.
    const consumedTotal = (explainedTx.inputs as Array<{ value: string }>).reduce(
      (sum, input) => sum.plus(input.value),
      new BigNumber(0)
    );
    const payoutTotal = explainedTx.outputs
      .concat(explainedTx.changeOutputs)
      .reduce(
        (sum, output) => sum.plus((output as { value?: string; amount: string }).value ?? output.amount),
        new BigNumber(0)
      );
    if (!consumedTotal.isFinite() || !payoutTotal.isFinite()) {
      throw new Error('Export fee bound: input/output totals are not finite numbers; refusing to verify');
    }
    const burnedFee = consumedTotal.minus(payoutTotal);
    // Ceiling = flat network fee bound + the tx's own gas at a spike-adjusted price.
    const rawTx = (tx.getFlareTransaction() as UnsignedTx).getTx();
    const gas = FlareCommon.dimensionsToGas(FlarePvm.getTxComplexity(rawTx), PVM_FEE_WEIGHTS);
    const feeCeiling = new BigNumber(maxImportFee).plus(new BigNumber((gas * GAS_PRICE_CEILING).toString()));
    if (burnedFee.isGreaterThan(feeCeiling)) {
      throw new Error(
        `Export burns ${burnedFee.toString()} in fees, exceeding the complexity-scaled fee bound ${feeCeiling.toString()} (gas ${gas} at price ${GAS_PRICE_CEILING})`
      );
    }
  }

  /**
   * Require every address in an (optionally tilde-joined) owner set to be one of the
   * wallet's own addresses. Addresses are normalized (case-insensitive, sorted).
   *
   * Note: an output owned solely by the platform-held key at threshold 1 passes this
   * check — it is not a foreign-address theft, but it does reduce the user key's
   * effective spend control. Pinning the expected threshold and owner set by wallet
   * type is tracked as CECHO-2868.
   *
   * @param {string} label which output is being checked, for the error message
   * @param {string} address the output's tilde-joined owner-set address from the parsed tx
   * @param {Set<string>} anchorOwners the wallet's normalized owner addresses
   */
  private requireWalletOwnedAddresses(label: string, address: string, anchorOwners: Set<string>): void {
    if (!utils.isValidAddress(address)) {
      throw new Error(`Invalid ${label} address: ${address}`);
    }
    const foreignOwner = normalizeAddressSet(address)
      .split(ADDRESS_SEPARATOR)
      .find((owner) => !anchorOwners.has(owner));
    if (foreignOwner) {
      throw new Error(`${label} pays non-wallet address ${foreignOwner}; refusing to verify`);
    }
  }

  /**
   * Check if import txn into P is valid, based on expected tx params.
   *
   * @param {FlrpEntry[]} explainedTxInputs tx inputs (unspents to be imported)
   * @param {FlrpTransactionParams} txParams expected tx info to check against
   */
  validateImportTx(explainedTxInputs: FlrpEntry[], txParams: FlrpTransactionParams): void {
    if (txParams.unspents) {
      if (explainedTxInputs.length !== txParams.unspents.length) {
        throw new Error(`Expected ${txParams.unspents.length} UTXOs, transaction had ${explainedTxInputs.length}`);
      }

      const unspents = new Set(txParams.unspents);

      for (const unspent of explainedTxInputs) {
        if (!unspents.has(unspent.id)) {
          throw new Error(`Transaction should not contain the UTXO: ${unspent.id}`);
        }
      }
    }
  }

  /**
   * Check that an import to P-chain pays the wallet's own address (CECHO-2717).
   * The expected destination comes from txParams recipients when supplied, else from
   * the wallet's rootAddress. Addresses are tilde-joined owner sets; comparison is
   * order- and case-insensitive over the sorted owner set.
   *
   * @param {string} outputAddress P-chain destination of the import output (from the parsed prebuild)
   * @param {FlrpVerifyTransactionOptions} params verification params carrying intent and wallet
   * @throws Error when no expected destination is available or the destination does not match
   */
  validateImportDestination(outputAddress: string, params: FlrpVerifyTransactionOptions): void {
    const recipientAddress =
      params.txParams.recipients && params.txParams.recipients.length > 0
        ? params.txParams.recipients[0].address
        : undefined;
    const walletRootAddress = params.wallet?.coinSpecific()?.rootAddress;

    // When both intent sources are present they must agree — an import pays the wallet
    // itself, so a recipient that disagrees with the wallet's rootAddress is ambiguous
    // and fails closed instead of one source silently overriding the other (review
    // hardening for CECHO-2717).
    if (recipientAddress && walletRootAddress) {
      if (!utils.isValidAddress(recipientAddress) || !utils.isValidAddress(walletRootAddress)) {
        throw new Error(`Invalid import destination intent: ${recipientAddress} / ${walletRootAddress}`);
      }
      if (normalizeAddressSet(recipientAddress) !== normalizeAddressSet(walletRootAddress)) {
        throw new Error(
          `Import destination intent conflict: txParams recipient ${recipientAddress} does not match wallet rootAddress ${walletRootAddress}`
        );
      }
    }

    // receiveAddress is a second wallet-anchored source (platform wallet data, not the
    // prebuild under verification) — used as a last-resort anchor so wallets whose
    // coinSpecific lacks a P-form rootAddress still verify instead of failing closed.
    const walletReceiveAddress = params.wallet?.receiveAddress();
    const expectedDestination = recipientAddress || walletRootAddress || walletReceiveAddress;

    if (!expectedDestination) {
      throw new Error(
        'Unable to verify import destination: no expected address provided in txParams.recipients or wallet rootAddress'
      );
    }

    if (!utils.isValidAddress(outputAddress)) {
      throw new Error(`Invalid P-chain import destination: ${outputAddress}`);
    }
    if (!utils.isValidAddress(expectedDestination)) {
      throw new Error(`Invalid expected import destination: ${expectedDestination}`);
    }

    if (normalizeAddressSet(outputAddress) !== normalizeAddressSet(expectedDestination)) {
      throw new Error(
        `Import destination ${outputAddress} does not match the expected wallet destination ${expectedDestination}`
      );
    }
  }

  /**
   * Bind the import-to-P output's spend policy (review hardening for CECHO-2717):
   * the output must be immediately spendable (locktime 0), consume at least one UTXO,
   * and be structurally sound (threshold between 1 and the owner count).
   *
   * The output threshold is deliberately NOT bound to the consumed UTXOs' thresholds:
   * those are set by whoever created the atomic UTXO (the earlier export) and may
   * legitimately differ from the wallet's output threshold — importing a 1-of-N UTXO
   * into a 2-of-3 output is valid, and equality here would reject flows the base branch
   * verified. No client-side authoritative expected threshold exists either (TSS
   * wallets use 1, custodial m-of-n uses m, and neither reaches verifyTransaction),
   * so threshold weakening within the wallet's own owner set is not verifiable here —
   * the owner-set binding in validateImportDestination is what keeps the funds on
   * wallet-controlled addresses.
   *
   * @param {FlrpLib.Transaction} tx the parsed transaction carrying the raw outputs
   * @throws Error when the output locktime is nonzero, the import consumes no UTXOs,
   * or the output threshold is structurally invalid
   */
  validateImportOutputPolicy(tx: FlrpLib.Transaction): void {
    const pvmImportTx = (tx.getFlareTransaction() as UnsignedTx).getTx() as pvmSerial.ImportTx;
    const output = pvmImportTx.baseTx.outputs[0].output as TransferOutput;

    const locktime = output.getLocktime();
    if (locktime !== 0n) {
      throw new Error(
        `Import output locktime ${locktime} must be 0 — a time-locked output would freeze the wallet's funds`
      );
    }

    if (pvmImportTx.ins.length === 0) {
      throw new Error('Import transaction consumes no UTXOs; refusing to verify');
    }

    const threshold = output.getThreshold();
    const ownerCount = output.getOwners().length;
    if (threshold < 1 || threshold > ownerCount) {
      throw new Error(`Import output threshold ${threshold} is invalid for ${ownerCount} owner(s); refusing to verify`);
    }
  }

  /**
   * Bound the fee burned by an import (review hardening for CECHO-2717): the
   * difference between consumed input value and the output value is burned as the
   * import fee. Without this check, a prebuild paying the right destination a dust
   * amount while burning the rest as fee would pass verification.
   *
   * @param {FlrpLib.TransactionExplanation} explainedTx parsed import explanation
   * @throws Error when the burned fee exceeds the network's maxImportFee
   */
  validateImportFee(explainedTx: FlrpLib.TransactionExplanation): void {
    const maxImportFee = (this._staticsCoin.network as FlareNetwork).maxImportFee;
    // Input entries carry `value` (the UTXO amount); output entries carry `amount`.
    // Fail closed when either total is not a finite number — a field mismatch must
    // never silently disable the cap.
    const consumedTotal = (explainedTx.inputs as Array<{ value: string }>).reduce(
      (sum, input) => sum.plus(input.value),
      new BigNumber(0)
    );
    const importedTotal = new BigNumber(explainedTx.outputs[0].amount);
    if (!consumedTotal.isFinite() || !importedTotal.isFinite()) {
      throw new Error('Import fee cap: input/output totals are not finite numbers; refusing to verify');
    }
    const burnedFee = consumedTotal.minus(importedTotal);
    if (burnedFee.isGreaterThan(maxImportFee)) {
      throw new Error(
        `Import burns ${burnedFee.toString()} in fees, exceeding the network maxImportFee ${maxImportFee}`
      );
    }
  }

  /**
   * Validate AddPermissionlessDelegator transaction parameters.
   * Binds the requested nodeID, stake amount, and lock period to the parsed
   * transaction: the validator nodeId must equal the requested nodeID, the staked
   * weight (exposed as explainedTx.outputAmount) must equal the requested amount,
   * and the on-chain staking window (endTime − startTime) must equal the requested
   * durationSeconds exactly — Wallet Platform builds delegations with
   * endTime = startTime + durationSeconds (the +1h start buffer shifts the window
   * but cancels in the difference), so no tolerance is needed. Every binding fails
   * closed when the parsed tx exposes nothing to compare against. The rewards-owner
   * binding lives in validateDelegationOwners (rewardAddress is an optional field of
   * the persisted staking intent — Wallet Platform accepts stake builds without one
   * — so its presence is checked there, not here).
   *
   * @param {FlrpTransactionParams} txParams - Expected transaction parameters
   * @param {FlrpLib.TransactionExplanation} explainedTx - Parsed transaction explanation
   * @param {FlrpLib.Transaction} tx - Parsed delegation transaction (start/end window source)
   */
  validateDelegationTx(
    txParams: FlrpTransactionParams,
    explainedTx: FlrpLib.TransactionExplanation,
    tx: FlrpLib.Transaction
  ): void {
    if (!txParams.stakingOptions) {
      throw new Error('Delegation transaction requires stakingOptions');
    }

    const { nodeID, amount, durationSeconds } = txParams.stakingOptions;

    if (!nodeID) {
      throw new Error('Delegation transaction requires nodeID');
    }

    if (!amount) {
      throw new Error('Delegation transaction requires amount');
    }

    if (!durationSeconds) {
      throw new Error('Delegation transaction requires durationSeconds');
    }

    let declaredDuration: bigint;
    try {
      declaredDuration = BigInt(durationSeconds);
    } catch {
      throw new Error(`Invalid stakingOptions.durationSeconds '${durationSeconds}': not an integer second count`);
    }

    // Validate nodeID format using utility method
    if (!utils.isValidNodeID(nodeID)) {
      throw new Error(`Invalid nodeID format: ${nodeID}`);
    }
    // Bind the staked node: the parsed transaction's validator nodeId (exposed as the
    // delegation output address) must equal the requested nodeID — a prebuild staking
    // to a different node than the user chose must fail (review hardening for CECHO-2717).
    // Fail closed when the parsed tx exposes no nodeId: there is nothing to compare.
    const txNodeId = explainedTx.outputs.length > 0 ? explainedTx.outputs[0].address : undefined;
    if (!txNodeId) {
      throw new Error('Delegation transaction does not expose the validator nodeId; refusing to verify');
    }
    if (txNodeId !== nodeID) {
      throw new Error(`Delegation nodeID mismatch: expected ${nodeID}, transaction delegates to ${txNodeId}`);
    }

    // Bind the stake amount: the parsed transaction's total output amount is the
    // validator weight for a delegation (transaction.ts outputs getter), so it must
    // equal the requested amount. Fail closed when the parsed tx exposes no amount,
    // mirroring the nodeId guard — an absent amount must skip nothing (CECHO-2904 review).
    if (!explainedTx.outputAmount) {
      throw new Error('Delegation transaction does not expose an output amount; refusing to verify');
    }
    const expectedAmount = new BigNumber(amount);
    const actualAmount = new BigNumber(explainedTx.outputAmount);
    if (!expectedAmount.isEqualTo(actualAmount)) {
      throw new Error(`Delegation amount mismatch: expected ${amount}, transaction has ${explainedTx.outputAmount}`);
    }

    // Bind the lock period: the parsed transaction's on-chain staking window
    // (endTime − startTime) must equal the requested durationSeconds exactly. A
    // compromised platform keeping the nodeID and amount while changing the lock
    // period must fail (CECHO-2904 review). Wallet Platform computes
    // endTime = startTime + durationSeconds (the +DELEGATOR_PERIOD_BUFFER_SEC start
    // buffer shifts the window but cancels in the difference) and the SDK builder
    // passes the times through verbatim, so an exact comparison needs no tolerance.
    const validator = this.getDelegatorTx(tx).subnetValidator.validator;
    const onChainDuration = validator.endTime.value() - validator.startTime.value();
    if (onChainDuration !== declaredDuration) {
      throw new Error(
        `Delegation duration mismatch: expected ${durationSeconds}s, transaction locks for ${onChainDuration}s`
      );
    }
  }

  /**
   * Bind the delegation's wallet-owned outputs (CECHO-2715): EVERY stake output's
   * owner set and every change-output owner must be contained in the wallet's owner
   * set (stake outputs are built from the signing keys — a SUBSET of the wallet's full
   * owner set — so exact-set equality would reject every multisig delegation). The
   * wallet anchor is REQUIRED in both the intent and no-intent paths: without it the
   * change-output redirection check — which nodeID/amount/rewards checks do not
   * cover — cannot run, so a missing anchor fails closed. Fails closed when the
   * parsed transaction exposes no stake outputs.
   *
   * @param {FlrpLib.Transaction} tx parsed delegation transaction
   * @param {string | undefined} walletAnchor the wallet's rootAddress or receiveAddress
   */
  validateDelegationWalletOwnership(tx: FlrpLib.Transaction, walletAnchor: string | undefined): void {
    const network = this._staticsCoin.network as FlareNetwork;
    const pvmDelegatorTx = this.getDelegatorTx(tx);

    if (pvmDelegatorTx.stake.length === 0) {
      throw new Error('Delegation transaction exposes no stake outputs; refusing to verify');
    }

    if (!walletAnchor) {
      throw new Error('Unable to verify delegation: no wallet address available in rootAddress or receiveAddress');
    }

    const anchorOwnerSet = normalizeAddressSet(walletAnchor);
    const anchorOwners = new Set(anchorOwnerSet.split(ADDRESS_SEPARATOR));
    const requireWalletOwned = (label: string, address: string): void => {
      const ownerList = normalizeAddressSet(address).split(ADDRESS_SEPARATOR);
      const foreignOwner = ownerList.find((owner) => !anchorOwners.has(owner));
      if (foreignOwner) {
        throw new Error(`${label} ${foreignOwner} is not one of the wallet's own addresses ${walletAnchor}`);
      }
    };

    // A delegation can carry several stake outputs; a malicious prebuild could put a
    // wallet-owned output first and an attacker-owned one after it, so EVERY stake
    // output is bound, not just the first. Stake owners use SUBSET containment:
    // stake outputs are built from the signing keys, a subset of the wallet's full
    // owner set, so exact-set equality would reject every multisig delegation. A
    // threshold-sanity check (1 ≤ threshold ≤ owners) applies per output; stake
    // LOCKTIME is not checked — stake locking until the period end is expected
    // delegation behavior, unlike change which must be immediately spendable.
    for (const [index, stakeOutput] of pvmDelegatorTx.stake.entries()) {
      const stakeOutputTyped = stakeOutput.output as TransferOutput;
      const stakeOwnerCount = stakeOutputTyped.getOwners().length;
      const stakeThreshold = stakeOutputTyped.getThreshold();
      if (stakeThreshold < 1 || stakeThreshold > stakeOwnerCount) {
        throw new Error(
          `Delegation stake output ${index} threshold ${stakeThreshold} is invalid for ${stakeOwnerCount} owner(s); refusing to verify`
        );
      }
      const stakeOwners = stakeOutputTyped
        .getOwners()
        .map((owner) => utils.addressToString(network.hrp, 'P', Buffer.from(owner)))
        .sort()
        .join(ADDRESS_SEPARATOR);
      requireWalletOwned(`Delegation stake output ${index} owner`, stakeOwners);
    }

    // Surplus inputs are returned as the delegation's P-chain change outputs. Each
    // change output must be immediately spendable (locktime 0), structurally sound
    // (1 ≤ threshold ≤ owner count), and carry EXACTLY the wallet's owner set — the
    // builder pays change to the wallet's full from-address set, so exact-set
    // equality keeps a single-key change output (e.g. only the BitGo key at
    // threshold 1) from letting the platform control the surplus alone, while
    // builder-produced change still passes. mapOutputToEntry only accepts plain
    // TransferableOutputs; a non-transferable (e.g. stakeable-locked) change output
    // throws there — a fail-closed outcome for a shape the SDK builder never
    // produces, not a false reject.
    const changeOutputs = pvmDelegatorTx.baseTx.outputs;
    for (const [index, changeOutput] of changeOutputs.entries()) {
      const output = changeOutput.output as TransferOutput;
      const locktime = output.getLocktime();
      if (locktime !== 0n) {
        throw new Error(
          `Delegation change output ${index} locktime ${locktime} must be 0 — a time-locked output would freeze the wallet's funds`
        );
      }
      const threshold = output.getThreshold();
      const ownerCount = output.getOwners().length;
      if (threshold < 1 || threshold > ownerCount) {
        throw new Error(
          `Delegation change output ${index} threshold ${threshold} is invalid for ${ownerCount} owner(s); refusing to verify`
        );
      }
      const changeEntry = utils.mapOutputToEntry(network)(changeOutput);
      if (normalizeAddressSet(changeEntry.address) !== anchorOwnerSet) {
        throw new Error(
          `Delegation change output ${index} owner set ${changeEntry.address} does not match the wallet's full owner set ${walletAnchor}`
        );
      }
    }
  }

  /**
   * Extract the parsed P-chain delegation transaction from the built SDK transaction.
   * Shared by the delegation ownership and rewards-owner verifications so both derive
   * the underlying tx the same way.
   *
   * @param {FlrpLib.Transaction} tx parsed delegation transaction
   */
  private getDelegatorTx(tx: FlrpLib.Transaction): pvmSerial.AddPermissionlessDelegatorTx {
    return (tx.getFlareTransaction() as UnsignedTx).getTx() as pvmSerial.AddPermissionlessDelegatorTx;
  }

  /**
   * Bind the delegation's stake and reward ownership (review hardening for CECHO-2717,
   * intent surfacing for CECHO-2904): a compromised platform can serve a delegation to
   * the right node for the right amount while returning the stake to an attacker owner
   * set or paying rewards to an attacker address. The stake owner set is bound to the
   * wallet's own addresses (subset containment; see validateDelegationWalletOwnership),
   * and the delegator rewards owner is bound as follows:
   *   - a declared stakingOptions.rewardAddress must match the on-chain rewards owner
   *     by decoded address bytes (P-/C-bech32, 0x-hex and raw-hex forms all match);
   *   - with NO declared rewardAddress, the on-chain rewards owner must be derived from
   *     the wallet's own key material (see deriveWalletRewardOwnersFromKeychains) —
   *     the platform decides whether rewardAddress reaches the intent, so leaving the
   *     rewards owner unbound would let a compromised platform pay rewards anywhere.
   *     Fails closed when the keychain-derived set is unavailable.
   * Fails closed when the parsed transaction exposes no stake outputs or no single
   * rewards owner.
   *
   * @param {FlrpLib.Transaction} tx parsed delegation transaction
   * @param {FlrpVerifyTransactionOptions} params verification params carrying intent and wallet
   */
  async validateDelegationOwners(tx: FlrpLib.Transaction, params: FlrpVerifyTransactionOptions): Promise<void> {
    const rewardAddress = params.txParams.stakingOptions?.rewardAddress;
    const walletAnchor = params.wallet?.coinSpecific()?.rootAddress || params.wallet?.receiveAddress();
    this.validateDelegationWalletOwnership(tx, walletAnchor);

    const pvmDelegatorTx = this.getDelegatorTx(tx);
    const rewardsOwner = pvmDelegatorTx.getDelegatorRewardsOwner();
    if (rewardsOwner.addrs.length !== 1) {
      throw new Error(
        `Delegation rewards owner must be a single address, transaction has ${rewardsOwner.addrs.length} owner(s)`
      );
    }
    const onChainRewardBytes = Buffer.from(rewardsOwner.addrs[0].toBytes());

    if (rewardAddress) {
      // Compare rewards owners by decoded address bytes so every accepted form of
      // stakingOptions.rewardAddress matches: bech32 P-/C- prefixed forms and 0x-prefixed
      // or raw hex (parseAddress decodes all of them).
      let expectedRewardBytes: Buffer;
      try {
        expectedRewardBytes = utils.parseAddress(rewardAddress);
      } catch (error) {
        throw new Error(`Invalid stakingOptions.rewardAddress '${rewardAddress}': ${(error as Error).message}`);
      }
      if (!onChainRewardBytes.equals(expectedRewardBytes)) {
        throw new Error(
          `Delegation rewards owner 0x${onChainRewardBytes.toString(
            'hex'
          )} does not match the requested rewardAddress ${rewardAddress}`
        );
      }
      return;
    }

    // CECHO-2904 review: no rewardAddress declared. The rewards owner must still be
    // provably derived from the wallet's USER key: Wallet Platform's undeclared fallback
    // pays keccak-derived rewards to the user key (coinSpecific.rewardAddress, bgms
    // coins/flrp/flrp.ts:895/:1142) and the SDK builder's default pays the user's
    // P-chain address (_fromAddresses[0], permissionlessDelegatorTxBuilder.ts:364-367),
    // so only the user key's derivations are honest undeclared recipients. Fail closed
    // when they cannot be derived: an undeclared rewards owner that is not provably
    // user-key-derived must not verify.
    const walletRewardOwners = await this.deriveWalletRewardOwnersFromKeychains(params.wallet);
    if (walletRewardOwners.size === 0) {
      throw new Error(
        'Unable to verify delegation rewards: no stakingOptions.rewardAddress declared and the wallet owner set could not be derived from keychains'
      );
    }
    const onChainRewardHex = onChainRewardBytes.toString('hex');
    if (!walletRewardOwners.has(onChainRewardHex)) {
      throw new Error(
        `Delegation rewards owner 0x${onChainRewardHex} is not derived from the wallet's keys (no stakingOptions.rewardAddress declared)`
      );
    }
  }

  /**
   * Derive the addresses the wallet's USER key can legitimately receive delegation
   * rewards at, as lowercase 20-byte hex: the user keychain's P-chain address hash
   * (ripemd160(sha256(pub)), the bech32 payload of KeyPair.getAddress — the SDK
   * builder's default rewards-owner form) and its keccak-derived EVM reward-address
   * hash (keccak256(uncompressed pub)[12:], the derivation Wallet Platform uses for
   * coinSpecific.rewardAddress via deriveEvmRewardAddress, bgms coins/flrp/flrp.ts:130
   * — the fallback the staking flow passes to the builder when the intent declares no
   * rewardAddress).
   *
   * Only the USER keychain (keyIds()[0] — wallet.keys is [user, backup, bitgo] by
   * construction, wallets.ts createWallet order) is derived: the backup and BitGo
   * from the user key, and the platform controls the BitGo key alone — deriving their
   * addresses too would let a compromised platform pay undeclared rewards to an
   * address it controls (CECHO-2904 review #5). TSS wallets are unaffected: their
   * single common key IS the leading keychain. The keychain public key comes from the
   * same client-trusted source as deriveWalletOwnerSetFromKeychains — plain `pub`, or
   * `commonKeychain` for TSS keychains. Empty — callers must fail closed — when the
   * user keychain is missing, exposes no public key, or is not actually the user's
   * (a keychain record whose source marks it as the backup or BitGo key means the
   * wallet's key list is misconfigured; nothing is accepted).
   *
   * @param {IWallet} wallet the wallet whose user keychain defines the reward owners
   * @returns the set of acceptable reward-owner 20-byte hex strings
   */
  private async deriveWalletRewardOwnersFromKeychains(wallet: IWallet | undefined): Promise<Set<string>> {
    if (!wallet) {
      return new Set();
    }
    const keyIds = wallet.keyIds();
    const userKeyId = keyIds[0];
    if (!userKeyId) {
      return new Set();
    }
    const keychain = await wallet.baseCoin.keychains().get({ id: userKeyId });
    if (keychain.source === 'backup' || keychain.source === 'bitgo') {
      return new Set();
    }
    const pub =
      typeof keychain.pub === 'string'
        ? keychain.pub
        : typeof keychain.commonKeychain === 'string'
        ? // A TSS commonKeychain is the 33-byte compressed public key followed by the
          // 32-byte chain code (130 hex chars) — NOT a bare public key. Extract the
          // public key exactly as sdk-core's EcdsaUtils does (same extraction as
          // deriveWalletOwnerSetFromKeychains).
          EcdsaUtils.getPublicKeyFromCommonKeychain(keychain.commonKeychain)
        : undefined;
    if (typeof pub !== 'string') {
      return new Set();
    }
    const pubBytes = Buffer.from(pub, 'hex');
    const rewardOwners = new Set<string>();
    const pChainHash = createHash('ripemd160').update(createHash('sha256').update(pubBytes).digest()).digest();
    rewardOwners.add(pChainHash.toString('hex'));
    const uncompressed = Buffer.from(ecc.pointCompress(pubBytes, false));
    const evmRewardHash = keccak256(uncompressed.subarray(1)).subarray(12);
    rewardOwners.add(evmRewardHash.toString('hex'));
    return rewardOwners;
  }

  private getBuilder(): FlrpLib.TransactionBuilderFactory {
    return new FlrpLib.TransactionBuilderFactory(coins.get(this.getChain()));
  }

  /**
   * Check if address is valid, then make sure it matches the root address.
   *
   * @param params.address address to validate
   * @param params.keychains public keys to generate the wallet
   */
  async isWalletAddress(params: VerifyAddressOptions): Promise<boolean> {
    const { address, keychains } = params;

    if (!this.isValidAddress(address)) {
      throw new InvalidAddressError(`invalid address: ${address}`);
    }

    // multisig addresses are separated by ~
    const splitAddresses = address.split('~');

    // MPC/TSS: single address derived from common keychain
    if (splitAddresses.length === 1 && keychains?.length === 1) {
      const expectedAddr = new FlrpLib.KeyPair({ pub: keychains[0].pub }).getAddress(this._staticsCoin.network.type);
      if (expectedAddr !== address) {
        throw new UnexpectedAddressError(`address validation failure: ${address} is not of this wallet`);
      }
      return true;
    }

    if (!keychains || keychains.length !== 3) {
      throw new Error('Invalid keychains');
    }

    // derive addresses from keychain
    const unlockAddresses = keychains.map((keychain) =>
      new FlrpLib.KeyPair({ pub: keychain.pub }).getAddress(this._staticsCoin.network.type)
    );

    if (splitAddresses.length !== unlockAddresses.length) {
      throw new UnexpectedAddressError(`address validation failure: multisig address length does not match`);
    }

    if (!this.adressesArraysMatch(splitAddresses, unlockAddresses)) {
      throw new UnexpectedAddressError(`address validation failure: ${address} is not of this wallet`);
    }

    return true;
  }

  /**
   * Validate that two multisig address arrays have the same elements, order doesnt matter
   * @param addressArray1
   * @param addressArray2
   * @returns true if address arrays have the same addresses
   * @private
   */
  private adressesArraysMatch(addressArray1: string[], addressArray2: string[]) {
    return JSON.stringify(addressArray1.sort()) === JSON.stringify(addressArray2.sort());
  }

  /**
   * Generate Flrp key pair
   *
   * @param {Buffer} seed - Seed from which the new keypair should be generated, otherwise a random seed is used
   * @returns {Object} object with generated pub and prv
   */
  generateKeyPair(seed?: Buffer): KeyPair {
    const keyPair = seed ? new FlrpLib.KeyPair({ seed }) : new FlrpLib.KeyPair();
    const keys = keyPair.getKeys();

    if (!keys.prv) {
      throw new Error('Missing prv in key generation.');
    }

    return {
      pub: keys.pub,
      prv: keys.prv,
    };
  }

  /**
   * Return boolean indicating whether input is valid public key for the coin
   *
   * @param {string} pub the prv to be checked
   * @returns is it valid?
   */
  isValidPub(pub: string): boolean {
    try {
      new FlrpLib.KeyPair({ pub });
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Return boolean indicating whether input is valid private key for the coin
   *
   * @param {string} prv the prv to be checked
   * @returns is it valid?
   */
  isValidPrv(prv: string): boolean {
    try {
      new FlrpLib.KeyPair({ prv });
      return true;
    } catch (e) {
      return false;
    }
  }

  isValidAddress(address: string | string[]): boolean {
    if (address === undefined) {
      return false;
    }

    // validate eth address for cross-chain txs to c-chain
    if (typeof address === 'string' && isValidEthAddress(address)) {
      return true;
    }

    return FlrpLib.Utils.isValidAddress(address);
  }

  /**
   * Get the raw bytes that need to be signed by the MPC ceremony.
   * MPC.sign() internally SHA-256 hashes, so return raw unsigned tx bytes.
   */
  async getSignablePayload(txHex: string): Promise<Buffer> {
    const txBuilder = this.getBuilder().from(txHex);
    const tx = (await txBuilder.build()) as FlrpLib.Transaction;
    return Buffer.from(tx.signablePayload);
  }

  /**
   * Inject an MPC-produced signature into an unsigned transaction.
   * @param txHex - Unsigned transaction hex
   * @param signature - 65-byte ECDSA signature (r || s || recovery)
   * @returns Signed transaction hex
   */
  async addSignatureToTransaction(txHex: string, signature: Buffer): Promise<string> {
    const txBuilder = this.getBuilder().from(txHex);
    const tx = await txBuilder.build();
    (tx as FlrpLib.Transaction).addExternalSignature(new Uint8Array(signature));
    return tx.toBroadcastFormat();
  }

  /**
   * Signs Avaxp transaction
   */
  async signTransaction(params: FlrpSignTransactionOptions): Promise<SignedTransaction> {
    // deserialize raw transaction (note: fromAddress has onchain order)
    const txBuilder = this.getBuilder().from(params.txPrebuild.txHex);
    const key = params.prv;

    // push the keypair to signer array
    txBuilder.sign({ key });

    // build the transaction
    const transaction: BaseTransaction = await txBuilder.build();
    if (!transaction) {
      throw new InvalidTransactionError('Error while trying to build transaction');
    }
    return transaction.signature.length >= 2
      ? { txHex: transaction.toBroadcastFormat() }
      : { halfSigned: { txHex: transaction.toBroadcastFormat() } };
  }

  async parseTransaction(params: ParseTransactionOptions): Promise<ParsedTransaction> {
    return {};
  }

  /**
   * Explain a Avaxp transaction from txHex
   * @param params
   * @param callback
   */
  async explainTransaction(params: FlrpExplainTransactionOptions): Promise<FlrpLib.TransactionExplanation> {
    const txHex = params.txHex ?? params?.halfSigned?.txHex;
    if (!txHex) {
      throw new Error('missing transaction hex');
    }
    try {
      const txBuilder = this.getBuilder().from(txHex);
      const tx = (await txBuilder.build()) as FlrpLib.Transaction;
      const explanation = tx.explainTransaction();

      // For a C→P export (ExportInC viewed from the FLRP P-chain perspective), the
      // exportedOutputs contain the P-chain UTXO amount, which is the gross amount
      // BEFORE the import fee is deducted. The platform uses this explanation to show
      // the "pending import amount" before the ImportInP is confirmed. To avoid
      // displaying a higher-than-actual amount, subtract the minimum import-to-P fee
      // so the displayed amount reflects the expected net P-chain receipt.
      if (tx.isTransactionForCChain && explanation.type === TransactionType.Export) {
        const minImportToPFee = BigInt((this._staticsCoin.network as FlareNetwork).minImportToPFee);
        const adjustedOutputs = explanation.outputs.map((o) => ({
          ...o,
          amount: (BigInt(o.amount) - minImportToPFee).toString(),
        }));
        const adjustedOutputAmount = (BigInt(explanation.outputAmount) - minImportToPFee).toString();
        return {
          ...explanation,
          outputs: adjustedOutputs,
          outputAmount: adjustedOutputAmount,
        };
      }

      return explanation;
    } catch (e) {
      throw new Error(`Invalid transaction: ${e.message}`);
    }
  }

  recoverySignature(messageHash: Buffer, signature: Buffer): Buffer {
    return FlrpLib.Utils.recoverySignature(messageHash, signature);
  }

  async signMessage(key: KeyPair, message: string | Buffer): Promise<Buffer> {
    const prv = new FlrpLib.KeyPair(key).getPrivateKey();
    if (!prv) {
      throw new SigningError('Invalid key pair options');
    }
    if (typeof message === 'string') {
      message = Buffer.from(message, 'hex');
    }
    return FlrpLib.Utils.createSignature(this._staticsCoin.network as FlareNetwork, message, prv);
  }

  /**
   * Returns true when the signableHex for this transaction is already the
   * final signing hash (SHA-256 for Avalanche atomic txs), and the MPC
   * signing flow should use it directly without additional hashing.
   */
  isSignablePreHashed(unsignedTx: SignableTransaction): boolean {
    return isAvalancheAtomicTx(unsignedTx);
  }

  /** @inheritDoc */
  auditDecryptedKey(params: AuditDecryptedKeyParams): void {
    throw new MethodNotImplementedError();
  }

  async createPairedWallet(params: CreatePairedWalletParams): Promise<CreatePairedWalletResponse> {
    const { walletId, label } = params;
    return this.bitgo
      .post(this.url(`/wallet/${walletId}/create-paired-wallet`))
      .send(label ? { label } : {})
      .result();
  }
}
