import { AvalancheNetwork, BaseCoin as StaticsBaseCoin, CoinFamily, coins } from '@bitgo/statics';
import {
  BaseCoin,
  BitGoBase,
  KeyPair,
  VerifyAddressOptions,
  SignedTransaction,
  ParseTransactionOptions,
  BaseTransaction,
  InvalidTransactionError,
  SigningError,
  TransactionType,
  InvalidAddressError,
  UnexpectedAddressError,
  ITransactionRecipient,
  ParsedTransaction,
  MultisigType,
  multisigTypes,
  AuditDecryptedKeyParams,
  MethodNotImplementedError,
} from '@bitgo/sdk-core';
import { ADDRESS_SEPARATOR } from './lib/iface';
import * as AvaxpLib from './lib';
import {
  AvaxpSignTransactionOptions,
  ExplainTransactionOptions,
  AvaxpVerifyTransactionOptions,
  AvaxpTransactionStakingOptions,
  AvaxpTransactionParams,
} from './iface';
import utils from './lib/utils';
import _ from 'lodash';
import BigNumber from 'bignumber.js';
import { isValidAddress as isValidEthAddress } from 'ethereumjs-util';
import { SECPTransferOutput, ImportTx as PvmImportTx } from 'avalanche/dist/apis/platformvm';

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

export class AvaxP extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;

  constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new AvaxP(bitgo, staticsCoin);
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
    return multisigTypes.onchain;
  }

  /**
   * Check if staking txn is valid, based on expected tx params.
   *
   * @param {AvaxpTransactionStakingOptions} stakingOptions expected staking params to check against
   * @param {AvaxpLib.TransactionExplanation} explainedTx explained staking transaction
   */
  validateStakingTx(
    stakingOptions: AvaxpTransactionStakingOptions,
    explainedTx: AvaxpLib.TransactionExplanation
  ): void {
    const filteredRecipients = [{ address: stakingOptions.nodeID, amount: stakingOptions.amount }];
    const filteredOutputs = explainedTx.outputs.map((output) => _.pick(output, ['address', 'amount']));

    if (!_.isEqual(filteredOutputs, filteredRecipients)) {
      throw new Error('Tx outputs does not match with expected txParams');
    }
    if (stakingOptions?.amount !== explainedTx.outputAmount) {
      throw new Error('Tx total amount does not match with expected total amount field');
    }
  }

  /**
   * Check if export txn is valid, based on expected tx params.
   *
   * @param {ITransactionRecipient[]} recipients expected recipients and info
   * @param {AvaxpLib.TransactionExplanation} explainedTx explained export transaction
   */
  validateExportTx(recipients: ITransactionRecipient[], explainedTx: AvaxpLib.TransactionExplanation): void {
    if (recipients.length !== 1 || explainedTx.outputs.length !== 1) {
      throw new Error('Export Tx requires one recipient');
    }

    const maxImportFee = (this._staticsCoin.network as AvalancheNetwork).maxImportFee;
    const recipientAmount = new BigNumber(recipients[0].amount);
    if (
      recipientAmount.isGreaterThan(explainedTx.outputAmount) ||
      recipientAmount.plus(maxImportFee).isLessThan(explainedTx.outputAmount)
    ) {
      throw new Error(
        `Tx total amount ${explainedTx.outputAmount} does not match with expected total amount field ${recipientAmount} and max import fee ${maxImportFee}`
      );
    }

    if (explainedTx.outputs && !utils.isValidAddress(explainedTx.outputs[0].address)) {
      throw new Error(`Invalid P-chain address ${explainedTx.outputs[0].address}`);
    }
  }

  /**
   * Check if import txn into P is valid, based on expected tx params.
   *
   * @param {AvaxpLib.AvaxpEntry[]} explainedTxInputs tx inputs (unspents to be imported)
   * @param {AvaxpTransactionParams} txParams expected tx info to check against
   */
  validateImportTx(explainedTxInputs: AvaxpLib.AvaxpEntry[], txParams: AvaxpTransactionParams): void {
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
   * Check that an import to P-chain pays the wallet's own address (CECHO-2808).
   * The expected destination comes from txParams recipients when supplied, else from
   * the wallet's rootAddress, else from the wallet's receiveAddress. When both the
   * recipient and the wallet anchor are present they must agree — an import pays the
   * wallet itself, so a disagreeing pair is ambiguous and fails closed instead of one
   * source silently overriding the other. Addresses are tilde-joined owner sets;
   * comparison is order- and case-insensitive over the sorted owner set.
   *
   * @param {string} outputAddress P-chain destination of the import output (from the parsed prebuild)
   * @param {AvaxpVerifyTransactionOptions} params verification params carrying intent and wallet
   * @throws Error when no expected destination is available or the destination does not match
   */
  validateImportDestination(outputAddress: string, params: AvaxpVerifyTransactionOptions): void {
    const recipientAddress =
      params.txParams.recipients && params.txParams.recipients.length > 0
        ? params.txParams.recipients[0].address
        : undefined;
    // Use rootAddress only in valid P-chain form: a non-P rootAddress would fail
    // isValidAddress downstream and block every P-chain import even when recipients
    // or receiveAddress provide a good anchor — treat an ill-formed rootAddress as
    // absent and fall through instead.
    const walletRootAddressRaw = params.wallet?.coinSpecific()?.rootAddress;
    const walletRootAddress =
      walletRootAddressRaw && utils.isValidAddress(walletRootAddressRaw) ? walletRootAddressRaw : undefined;

    if (recipientAddress && walletRootAddress) {
      if (!utils.isValidAddress(recipientAddress)) {
        throw new Error(`Invalid import destination intent: ${recipientAddress} / ${walletRootAddress}`);
      }
      if (normalizeAddressSet(recipientAddress) !== normalizeAddressSet(walletRootAddress)) {
        throw new Error(
          `Import destination intent conflict: txParams recipient ${recipientAddress} does not match wallet rootAddress ${walletRootAddress}`
        );
      }
    }

    // receiveAddress is a redundancy fallback: every production avaxp wallet carries
    // a tilde-joined rootAddress (verified across all prod avaxp wallets), and
    // sdk-core serves the same address via receiveAddress — kept so a wallet whose
    // coinSpecific lacks rootAddress still verifies against wallet data rather than
    // failing closed.
    const walletReceiveAddress = params.wallet?.receiveAddress();
    // Priority order: the caller's intent, then wallet-anchored data. When no
    // wallet is supplied, recipients[0] is the only anchor — correct under the
    // same trust contract as the C-chain branch (recipients originate from the
    // user's request, never from the prebuild).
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
   * Bind the import-to-P output's spend policy (CECHO-2808): the output must be
   * immediately spendable (locktime 0), consume at least one UTXO, and be
   * structurally sound (threshold between 1 and the owner count).
   *
   * The output threshold is deliberately NOT bound to a single expected value here:
   * avaxp wallets are all onchain 2-of-3 multisig (no TSS support —
   * supportsTss() is false and no MPC path exists in this module), but the import
   * OUTPUT threshold is chosen by the platform prebuild, which mirrors the consumed
   * UTXO's threshold — and an external sender can create a wallet-addressed UTXO
   * with any threshold, so binding the output to the consumed UTXO's threshold
   * would false-reject legitimate imports while a hard-coded 2 would false-reject
   * externally-funded ones. Structural sanity (1 <= t <= owner count) is what is
   * verifiable client-side; the owner-set binding in validateImportDestination is
   * what keeps the funds on wallet-controlled addresses. Binding the output
   * threshold to the wallet's actual spend policy is tracked as a follow-up ticket.
   *
   * @param {AvaxpLib.Transaction} tx the parsed transaction carrying the raw outputs
   * @throws Error when the output locktime is nonzero, the import consumes no UTXOs,
   * or the output threshold is structurally invalid
   */
  validateImportOutputPolicy(tx: AvaxpLib.Transaction): void {
    const importTx = tx.avaxPTransaction as unknown as PvmImportTx;
    const outs = importTx.getOuts();
    if (outs.length === 0) {
      throw new Error('Import transaction exposes no outputs; refusing to verify');
    }
    const output = outs[0].getOutput();
    if (!(output instanceof SECPTransferOutput)) {
      // Only the import-to-P branch reaches here and its output is always a
      // SECPTransferOutput; a different shape means a parser/builder change and
      // must fail with a clear error rather than a downstream TypeError.
      throw new Error(`Unsupported import output type ${output.constructor.name}; refusing to verify`);
    }

    const locktime = output.getLocktime();
    if (!locktime.isZero()) {
      throw new Error(
        `Import output locktime ${locktime.toString()} must be 0 — a time-locked output would freeze the wallet's funds`
      );
    }

    if (importTx.getImportInputs().length === 0) {
      throw new Error('Import transaction consumes no UTXOs; refusing to verify');
    }

    // Base ins never occur in legitimate BitGo avaxp P-imports — the import builder
    // hardcodes an empty base-ins list (importTxBuilder.ts) and the fee is burned
    // from the imported amount — but the wire format permits them, and a prebuild
    // carrying wallet UTXOs here burns them as fee / spends them invisible to the
    // explained-inputs fee cap and unspents check. Refuse any base input.
    if (importTx.getIns().length > 0) {
      throw new Error('Import transaction consumes non-import P-chain inputs; refusing to verify');
    }

    const threshold = output.getThreshold();
    const ownerCount = output.getAddresses().length;
    if (threshold < 1 || threshold > ownerCount) {
      throw new Error(`Import output threshold ${threshold} is invalid for ${ownerCount} owner(s); refusing to verify`);
    }
  }

  /**
   * Bound the fee burned by an import-to-P (CECHO-2808): the difference between the
   * consumed input value and the output value is burned as the import fee. Without
   * this check, a prebuild paying the right destination a dust amount while burning
   * the rest as fee would pass verification. The avaxp PVM import fee is a flat
   * per-tx baseTxFee (fixture imports burn ≤1M vs the 10M maxImportFee), so the
   * flat network maxImportFee cap is the correct bound. Fails closed when either
   * total is not a finite number — a field mismatch must never silently disable the cap.
   *
   * P-chain only, deliberately: the C-chain import fee is dynamic —
   * feeRate × costImportTx (importInCTxBuilder.ts), scaling with tx size and the
   * C-chain gas price — so the flat cap false-rejects valid imports with many UTXOs
   * or high fee rates, and no client-side fee-rate ceiling exists to scale it.
   *
   * @param {AvaxpLib.TransactionExplanation} explainedTx parsed import explanation
   * @throws Error when the output exceeds the consumed inputs, or the burned fee
   * exceeds the network's maxImportFee
   */
  validateImportFee(explainedTx: AvaxpLib.TransactionExplanation): void {
    const maxImportFee = (this._staticsCoin.network as AvalancheNetwork).maxImportFee;
    // Input entries carry `value` (the UTXO amount); output entries carry `amount`.
    const consumedTotal = (explainedTx.inputs as Array<{ value: string }>).reduce(
      (sum, input) => sum.plus(input.value),
      new BigNumber(0)
    );
    const importedTotal = new BigNumber(explainedTx.outputs[0].amount);
    if (!consumedTotal.isFinite() || !importedTotal.isFinite()) {
      throw new Error('Import fee cap: input/output totals are not finite numbers; refusing to verify');
    }
    const burnedFee = consumedTotal.minus(importedTotal);
    if (burnedFee.isNegative()) {
      // Output exceeds the consumed inputs — consensus-invalid, but fail closed
      // rather than letting an obviously malformed prebuild pass verification.
      throw new Error(
        `Import output ${importedTotal.toString()} exceeds consumed inputs ${consumedTotal.toString()}; refusing to verify`
      );
    }
    if (burnedFee.isGreaterThan(maxImportFee)) {
      throw new Error(
        `Import burns ${burnedFee.toString()} in fees, exceeding the network maxImportFee ${maxImportFee}`
      );
    }
  }

  /**
   * Loose sanity bound on the C-chain import fee (CECHO-2808): the C import fee is
   * dynamic — feeRate × costImportTx (importInCTxBuilder.ts) — with no builder
   * ceiling and no client-side fee-rate reference, so the flat PVM cap cannot bound
   * it without false-rejecting valid high-fee imports. But an over-burned import is
   * silently constructible and consensus-valid (the EVMOutput amount underflow
   * serializes by magnitude and Avalanche permits over-burn), so a prebuild could
   * burn almost all of the imported value as fee. Reject economically abusive
   * prebuilds outright: the output must be positive and must not exceed the
   * consumed inputs, and the burned fee must not exceed half the consumed value —
   * the real fixture burns 1.2%, and no legitimate import spends more on gas than
   * it delivers. A precise feeRate-scaled ceiling is tracked as CECHO-2959.
   *
   * @param {AvaxpLib.TransactionExplanation} explainedTx parsed import explanation
   * @throws Error when the output is non-positive, exceeds the consumed inputs, or
   * the burned fee exceeds half the consumed value
   */
  validateImportFeeSanity(explainedTx: AvaxpLib.TransactionExplanation): void {
    // Input entries carry `value` (the UTXO amount); output entries carry `amount`.
    const consumedTotal = (explainedTx.inputs as Array<{ value: string }>).reduce(
      (sum, input) => sum.plus(input.value),
      new BigNumber(0)
    );
    const importedTotal = new BigNumber(explainedTx.outputs[0].amount);
    if (!consumedTotal.isFinite() || !importedTotal.isFinite()) {
      throw new Error('Import fee bound: input/output totals are not finite numbers; refusing to verify');
    }
    const burnedFee = consumedTotal.minus(importedTotal);
    if (importedTotal.isLessThanOrEqualTo(0) || burnedFee.isNegative()) {
      throw new Error(
        `C-chain import output ${importedTotal.toString()} must be positive and not exceed consumed inputs ${consumedTotal.toString()}; refusing to verify`
      );
    }
    if (burnedFee.isGreaterThan(consumedTotal.dividedBy(2))) {
      throw new Error(
        `C-chain import burns ${burnedFee.toString()} of ${consumedTotal.toString()} consumed (over half) as fee; refusing to verify`
      );
    }
  }

  async verifyTransaction(params: AvaxpVerifyTransactionOptions): Promise<boolean> {
    const txHex = params.txPrebuild && params.txPrebuild.txHex;
    if (!txHex) {
      throw new Error('missing required tx prebuild property txHex');
    }
    let tx;
    try {
      const txBuilder = this.getBuilder().from(txHex);
      tx = await txBuilder.build();
    } catch (error) {
      throw new Error('Invalid transaction');
    }
    const explainedTx = tx.explainTransaction();
    const { type, stakingOptions } = params.txParams;
    // WP intentType aliases (lowercase, @bitgo/public-types intentTypes registry) map
    // to TransactionType enum keys before the gate. 'ImportToC' (a legacy SDK value,
    // not an intentType) aliases to 'Import' — the C-chain import builder's own
    // transactionType is Import (importInCTxBuilder.ts), and the previous gate
    // exemption for 'ImportToC' skipped the type check entirely (TODO(BG-62112),
    // resolved here). Unknown values fall through unchanged and fail the gate below
    // (TransactionType[unknown] is undefined), preserving pre-fix strictness.
    //
    // Known-but-unsupported WP intents are deliberately NOT aliased:
    // - 'stake': unlike flrp (delegation-only staking), avaxp permissionless staking
    //   is validator-only (PermissionlessValidatorTxBuilder) and no WP avaxp staking
    //   intent has been evidenced.
    // - 'export': the lowercase intent reaches verifyTransaction only via the TSS
    //   signing path, which avaxp never uses (onchain-multisig-only), and the Export
    //   branch does not yet bind destinations/owners (the avaxp mirror of flrp
    //   CECHO-2716 has not landed) — aliasing it would make an unbound path reachable.
    //   PascalCase 'Export' (the real SDK send flow) is unaffected: it resolves
    //   through TransactionType directly. Re-add the alias when the export-side
    //   binding lands.
    // Both fail with a specific error below instead of the generic gate message.
    const unsupportedIntentTypes = new Set(['stake', 'export']);
    if (type && unsupportedIntentTypes.has(type)) {
      throw new Error(
        `Intent type '${type}' is a known wallet-platform intent but is not supported by avaxp verification`
      );
    }
    const intentTypeAliases: Record<string, string> = {
      import: 'Import',
      importtoc: 'Import',
      ImportToC: 'Import',
    };
    const normalizedType = type ? intentTypeAliases[type] ?? type : type;

    if (!normalizedType || explainedTx.type !== TransactionType[normalizedType]) {
      throw new Error('Tx type does not match with expected txParams type');
    }

    switch (explainedTx.type) {
      // @deprecated
      case TransactionType.AddDelegator:
      case TransactionType.AddValidator:
      case TransactionType.AddPermissionlessDelegator:
      case TransactionType.AddPermissionlessValidator:
        this.validateStakingTx(stakingOptions, explainedTx);
        break;
      case TransactionType.Export:
        if (!params.txParams.recipients || params.txParams.recipients?.length !== 1) {
          throw new Error('Export Tx requires a recipient');
        } else {
          this.validateExportTx(params.txParams.recipients, explainedTx);
        }
        break;
      case TransactionType.Import:
        if (tx.isTransactionForCChain) {
          // Import to C-chain: the single output pays all imported value to a C-chain
          // address, which must equal the expected recipient (CECHO-2808) — a prebuild
          // paying the wallet's in-flight UTXOs to any other address must fail.
          if (explainedTx.outputs.length !== 1) {
            throw new Error('Expected 1 output in import transaction');
          }
          if (!params.txParams.recipients || params.txParams.recipients.length !== 1) {
            throw new Error('Expected 1 recipient in import transaction');
          }
          const importDestination = explainedTx.outputs[0].address;
          const expectedCDestination = params.txParams.recipients[0].address;
          if (typeof importDestination !== 'string' || !isValidEthAddress(importDestination)) {
            throw new Error(`Invalid C-chain import destination: ${importDestination}`);
          }
          // TRUST CONTRACT: the expected recipient must originate from the user's
          // request — sdk-core passes the caller's txParams (or a wallet-platform
          // intent resolved from the persisted user request) — and never from the
          // prebuild under verification. This check binds prebuild -> intent; it
          // cannot bind prebuild -> wallet (there is no wallet-side C-chain anchor:
          // the paired C address is keccak(pubkey)[12:], underivable from the
          // P-chain rootAddress). Violating this contract upstream (passing
          // prebuild-derived recipients as txParams) voids the check by construction.
          if (typeof expectedCDestination !== 'string' || !isValidEthAddress(expectedCDestination)) {
            throw new Error(`Invalid expected C-chain import recipient: ${expectedCDestination}`);
          }
          if (importDestination.toLowerCase() !== expectedCDestination.toLowerCase()) {
            throw new Error(
              `Import destination ${importDestination} does not match the expected recipient ${expectedCDestination}`
            );
          }
          // No flat fee cap on the C-chain branch (dynamic feeRate × costImportTx
          // fee — a flat cap false-rejects valid high-fee imports), but a loose
          // sanity bound rejects economically abusive near-fully-burned prebuilds.
          this.validateImportFeeSanity(explainedTx);
        } else {
          // Import to P-chain: the output owner set receiving the imported value must be
          // the wallet's own address, with its spend policy preserved (CECHO-2808).
          if (explainedTx.outputs.length !== 1) {
            throw new Error('Expected 1 output in import transaction');
          }
          this.validateImportTx(explainedTx.inputs, params.txParams);
          this.validateImportDestination(explainedTx.outputs[0].address, params);
          this.validateImportOutputPolicy(tx);
          this.validateImportFee(explainedTx);
        }
        break;
      default:
        throw new Error('Tx type is not supported yet');
    }
    return true;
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
    if (!keychains || keychains.length !== 3) {
      throw new Error('Invalid keychains');
    }

    // multisig addresses are separated by ~
    const splitAddresses = address.split('~');

    // derive addresses from keychain
    const unlockAddresses = keychains.map((keychain) =>
      new AvaxpLib.KeyPair({ pub: keychain.pub }).getAddress(this._staticsCoin.network.type)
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
   * Generate Avaxp key pair
   *
   * @param {Buffer} seed - Seed from which the new keypair should be generated, otherwise a random seed is used
   * @returns {Object} object with generated pub and prv
   */
  generateKeyPair(seed?: Buffer): KeyPair {
    const keyPair = seed ? new AvaxpLib.KeyPair({ seed }) : new AvaxpLib.KeyPair();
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
      new AvaxpLib.KeyPair({ pub });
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
      new AvaxpLib.KeyPair({ prv });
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

    return AvaxpLib.Utils.isValidAddress(address);
  }

  /**
   * Signs Avaxp transaction
   */
  async signTransaction(params: AvaxpSignTransactionOptions): Promise<SignedTransaction> {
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
  async explainTransaction(params: ExplainTransactionOptions): Promise<AvaxpLib.TransactionExplanation> {
    const txHex = params.txHex ?? params?.halfSigned?.txHex;
    if (!txHex) {
      throw new Error('missing transaction hex');
    }
    try {
      const txBuilder = this.getBuilder().from(txHex);
      const tx = await txBuilder.build();
      return tx.explainTransaction();
    } catch (e) {
      throw new Error(`Invalid transaction: ${e.message}`);
    }
  }

  recoverySignature(message: Buffer, signature: Buffer): Buffer {
    return AvaxpLib.Utils.recoverySignature(this._staticsCoin.network as AvalancheNetwork, message, signature);
  }

  async signMessage(key: KeyPair, message: string | Buffer): Promise<Buffer> {
    const prv = new AvaxpLib.KeyPair(key).getPrivateKey();
    if (!prv) {
      throw new SigningError('Invalid key pair options');
    }
    if (typeof message === 'string') {
      message = Buffer.from(message, 'hex');
    }
    return AvaxpLib.Utils.createSignature(this._staticsCoin.network as AvalancheNetwork, message, prv);
  }

  private getBuilder(): AvaxpLib.TransactionBuilderFactory {
    return new AvaxpLib.TransactionBuilderFactory(coins.get(this.getChain()));
  }

  /** @inheritDoc */
  auditDecryptedKey(params: AuditDecryptedKeyParams): void {
    /** https://bitgoinc.atlassian.net/browse/COIN-4213 */
    throw new MethodNotImplementedError();
  }
}
