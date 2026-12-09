/**
 * @prettier
 */
import * as secp256k1 from 'secp256k1';
import { createHash, Hash, randomBytes } from 'crypto';
import { CoinFamily, BaseCoin as StaticsBaseCoin } from '@bitgo/statics';
import { bip32 } from '@bitgo/secp256k1';
import * as request from 'superagent';
import {
  BaseCoin,
  BitGoBase,
  ErrorNoInputToRecover,
  common,
  getBip32Keys,
  getIsKrsRecovery,
  getIsUnsignedSweep,
  KeyPair,
  KeyIndices,
  MethodNotImplementedError,
  MPCAlgorithm,
  ParsedTransaction,
  ParseTransactionOptions,
  RecoveryProviderError,
  SignedTransaction,
  SignTransactionOptions,
  TransactionExplanation,
  TransactionFee,
  TransactionPrebuild as BaseTransactionPrebuild,
  TransactionRecipient as Recipient,
  TransactionParams,
  VerifyAddressOptions,
  VerifyTransactionOptions,
  BaseTransaction,
  MultisigType,
  multisigTypes,
  AuditDecryptedKeyParams,
  AddressCoinSpecific,
  verifyMPCWalletAddress,
  isTssVerifyAddressOptions,
} from '@bitgo/sdk-core';
import { auditEcdsaPrivateKey } from '@bitgo/sdk-lib-mpc';
import { Enum, Interface, Utils, WrappedBuilder, KeyPair as TronKeyPair } from './lib';
import { ValueFields, TransactionReceipt, RawData } from './lib/iface';

/** Narrow wallet shape needed by consolidation destination validation. */
interface WalletWithCoinSpecific {
  coinSpecific?(): { baseAddress?: string; rootAddress?: string } | undefined;
}
import { getBuilder } from './lib/builder';
import { isInteger, isUndefined } from 'lodash';

/**
 * Contract types that are validated by checking owner_address against the wallet's base address.
 * These are kept in sync: OWNER_VALIDATED_CONTRACT_TYPES (TSS/numeric enum) and
 * OWNER_VALIDATED_MULTISIG_CONTRACT_TYPES (multisig/string) cover the same set.
 */
const OWNER_VALIDATED_CONTRACT_TYPES: Enum.ContractType[] = [
  Enum.ContractType.FreezeBalanceV2,
  Enum.ContractType.UnfreezeBalanceV2,
  Enum.ContractType.WithdrawExpireUnfreeze,
  Enum.ContractType.VoteWitness,
  Enum.ContractType.WithdrawBalance,
  Enum.ContractType.DelegateResourceContract,
  Enum.ContractType.UnDelegateResourceContract,
  Enum.ContractType.AccountCreate,
  Enum.ContractType.AccountPermissionUpdate,
];

const OWNER_VALIDATED_MULTISIG_CONTRACT_TYPES: string[] = [
  'FreezeBalanceV2Contract',
  'UnfreezeBalanceV2Contract',
  'WithdrawExpireUnfreezeContract',
  'VoteWitnessContract',
  'WithdrawBalanceContract',
  'DelegateResourceContract',
  'UnDelegateResourceContract',
  'AccountCreateContract',
  'AccountPermissionUpdateContract',
];

/**
 * Explicit allowlist of non-transfer TriggerSmartContract function selectors that
 * validateTriggerSmartContract accepts. Any other selector is rejected to prevent a
 * tampered prebuild from calling an arbitrary function (approve, transferFrom, etc.)
 * on the intended contract and passing validation.
 *
 * Keys are the 4-byte selector (8 hex chars, lowercase).
 * Values are human-readable names for error messages.
 */
const ALLOWED_NON_TRANSFER_SELECTORS: Record<string, string> = {
  '79cc6790': 'burnFrom(address,uint256)',
  '40c10f19': 'mint(address,uint256)',
};

export const MINIMUM_TRON_MSIG_TRANSACTION_FEE = 1e6;
export const SAFE_TRON_TRANSACTION_FEE = 2.1 * 1e6; // TRON foundation recommends 2.1 TRX as fees for guaranteed transaction
export const SAFE_TRON_TOKEN_TRANSACTION_FEE = 100 * 1e6; // TRON foundation recommends 100 TRX as fees for guaranteed transaction
export const RECOVER_TRANSACTION_EXPIRY = 86400000; // 24 hour
export const DEFAULT_SCAN_FACTOR = 20; // default number of receive addresses to scan for funds

export interface TronSignTransactionOptions extends SignTransactionOptions {
  txPrebuild: TransactionPrebuild;
  prv: string;
}

export interface TxInfo {
  recipients: Recipient[];
  from: string;
  txid: string;
}

export interface AddressInfo {
  address: string;
  chain: number;
  index: number;
}

export interface TronTransactionExplanation extends TransactionExplanation {
  expiration: number;
  timestamp: number;
}

export interface TransactionPrebuild extends BaseTransactionPrebuild {
  txHex: string;
  txInfo: TxInfo;
  addressInfo?: AddressInfo;
  feeInfo: TransactionFee;
}

export interface ExplainTransactionOptions {
  txHex?: string; // txHex is poorly named here; it is just a wrapped JSON object
  halfSigned?: {
    txHex: string; // txHex is poorly named here; it is just a wrapped JSON object
  };
  feeInfo: TransactionFee;
}

export interface RecoveryOptions {
  userKey: string; // Box A
  backupKey: string; // Box B
  bitgoKey: string; // Box C - for multisig: BitGo's xpub; for TSS: the commonKeychain (compressed secp256k1 hex)
  recoveryDestination: string; // base58 address
  krsProvider?: string;
  tokenContractAddress?: string;
  walletPassphrase?: string;
  startingScanIndex?: number;
  scan?: number;
  isTss?: boolean;
}

export interface ConsolidationRecoveryOptions {
  userKey: string;
  backupKey: string;
  bitgoKey: string;
  tokenContractAddress?: string;
  startingScanIndex?: number; // default to 1 (inclusive)
  endingScanIndex?: number; // default to startingScanIndex + 20 (exclusive)
}

export interface ConsolidationRecoveryBatch {
  transactions: RecoveryTransaction[];
}

export interface FeeInfo {
  fee: string;
}

export interface RecoveryTransaction {
  txHex?: string;
  feeInfo?: FeeInfo;
  coin?: string;
  tx?: TransactionPrebuild;
  recoveryAmount?: number;
  tokenTxs?: TransactionReceipt[];
  addressInfo?: AddressInfo;
}

export enum NodeTypes {
  Full,
  Solidity,
}

/**
 * This structure is not a complete model of the AccountResponse from a node.
 */
export interface AccountResponse {
  data: [Interface.AccountInfo];
}

export interface TrxVerifyAddressOptions extends VerifyAddressOptions {
  index?: number | string;
  chain?: number;
  coinSpecific?: AddressCoinSpecific & {
    index?: number | string;
    chain?: number;
  };
}

function isTrxVerifyAddressOptions(params: VerifyAddressOptions): params is TrxVerifyAddressOptions {
  return (
    'index' in params ||
    'chain' in params ||
    ('coinSpecific' in params &&
      params.coinSpecific !== undefined &&
      ('index' in params.coinSpecific || 'chain' in params.coinSpecific))
  );
}

export class Trx extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;

  constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  getChain() {
    return this._staticsCoin.name;
  }

  getFamily(): CoinFamily {
    return this._staticsCoin.family;
  }

  getFullName() {
    return this._staticsCoin.fullName;
  }

  getBaseFactor() {
    return Math.pow(10, this._staticsCoin.decimalPlaces);
  }

  /** @inheritdoc */
  transactionDataAllowed() {
    return true;
  }

  /** inherited doc */
  getDefaultMultisigType(): MultisigType {
    return multisigTypes.onchain;
  }

  /** @inheritDoc */
  supportsTss(): boolean {
    return true;
  }

  /** @inheritDoc */
  getMPCAlgorithm(): MPCAlgorithm {
    return 'ecdsa';
  }

  /** @inheritDoc */
  getHashFunction(): Hash {
    return createHash('sha256');
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Trx(bitgo, staticsCoin);
  }

  /**
   * Flag for sending value of 0
   * @returns {boolean} True if okay to send 0 value, false otherwise
   */
  valuelessTransferAllowed(): boolean {
    return true;
  }

  /** @inheritDoc */
  allowsAccountConsolidations(): boolean {
    return true;
  }

  /** @inheritDoc */
  supportsResourceDelegation(): boolean {
    return true;
  }

  /**
   * Checks if this is a valid TRON address in any accepted representation:
   * base58 (T...), 41-prefixed hex, or 0x-prefixed EVM-style hex (COINS-1575).
   *
   * @param address - the address to validate
   * @param opts - optional validation options
   * @param opts.strictBase58 - when true, only the canonical Base58 form is accepted and
   *   hex representations (0x-prefixed EVM-style or 41-prefixed) are rejected
   */
  isValidAddress(address: string, opts?: { strictBase58?: boolean }): boolean {
    if (!address) {
      return false;
    }

    if (opts?.strictBase58) {
      return Utils.isBase58Address(address);
    }

    return Utils.isBase58Address(address) || Utils.isHexAddress(address);
  }

  /**
   * Checks if this is a valid hex representation of a TRON address
   * (0x-prefixed 20-byte, or 41-prefixed 21-byte).
   * @param address hex address
   */
  isValidHexAddress(address: string): boolean {
    return Utils.isHexAddress(address);
  }

  /**
   * Convert any accepted TRON address form to canonical base58.
   * Hex (0x... / 41...) and base58 all encode the same 21-byte address.
   */
  canonicalAddress(address: string): string {
    if (!this.isValidAddress(address)) {
      return address;
    }
    return Utils.getBase58AddressFromHexAddress(address);
  }

  /**
   * Generate ed25519 key pair
   *
   * @param seed
   * @returns {Object} object with generated pub, prv
   */
  generateKeyPair(seed?: Buffer): KeyPair {
    // TODO: move this and address creation logic to account-lib
    if (!seed) {
      // An extended private key has both a normal 256 bit private key and a 256 bit chain code, both of which must be
      // random. 512 bits is therefore the maximum entropy and gives us maximum security against cracking.
      seed = randomBytes(512 / 8);
    }
    const hd = bip32.fromSeed(seed);
    return {
      pub: hd.neutered().toBase58(),
      prv: hd.toBase58(),
    };
  }

  isValidXpub(xpub: string): boolean {
    try {
      return bip32.fromBase58(xpub).isNeutered();
    } catch (e) {
      return false;
    }
  }

  isValidPub(pub: string): boolean {
    if (this.isValidXpub(pub)) {
      // xpubs can be converted into regular pubs, so technically it is a valid pub
      return true;
    }
    return new RegExp('^04[a-zA-Z0-9]{128}$').test(pub);
  }

  async parseTransaction(params: ParseTransactionOptions): Promise<ParsedTransaction> {
    return {};
  }

  async isWalletAddress(params: VerifyAddressOptions): Promise<boolean> {
    const { address, keychains } = params;

    if (isTssVerifyAddressOptions(params)) {
      return verifyMPCWalletAddress(
        { ...params, keyCurve: 'secp256k1' },
        this.isValidAddress.bind(this),
        (pubKey: string) => new TronKeyPair({ pub: pubKey }).getAddress()
      );
    }

    if (!isTrxVerifyAddressOptions(params)) {
      throw new Error('Invalid or missing index for address verification');
    }

    const rawIndex = params.index ?? params.coinSpecific?.index;
    const index = Number(rawIndex);
    if (isNaN(index)) {
      throw new Error('Invalid index. index must be a number.');
    }

    const chain = Number(params.chain ?? params.coinSpecific?.chain ?? 0);

    if (!this.isValidAddress(address)) {
      throw new Error(`Invalid address: ${address}`);
    }

    // Root address verification (Index 0)
    if (index === 0) {
      const bitgoPub = keychains && keychains.length > KeyIndices.BITGO ? keychains[KeyIndices.BITGO].pub : undefined;
      if (!bitgoPub) {
        throw new Error('BitGo public key required for root address verification');
      }
      return this.verifyRootAddress(address, bitgoPub);
    }

    // Receive address verification (Index > 0)
    if (index > 0) {
      const userPub = keychains && keychains.length > KeyIndices.USER ? keychains[KeyIndices.USER].pub : undefined;
      if (!userPub) {
        throw new Error('User public key required for receive address verification');
      }
      return this.verifyReceiveAddress(address, userPub, index, chain);
    }

    throw new Error('Invalid index for address verification');
  }

  /**
   * Cryptographically verify that an address is the root address derived from BitGo's public key
   */
  private verifyRootAddress(address: string, bitgoPub: string): boolean {
    if (!this.isValidXpub(bitgoPub)) {
      throw new Error('Invalid bitgo public key');
    }
    const uncompressedPub = this.xpubToUncompressedPub(bitgoPub);
    const byteArrayAddr = Utils.getByteArrayFromHexAddress(uncompressedPub);
    const rawAddress = Utils.getRawAddressFromPubKey(byteArrayAddr);
    const derivedAddress = Utils.getBase58AddressFromByteArray(rawAddress);
    return derivedAddress === address;
  }

  /**
   * Cryptographically verify that an address is a receive address derived from user's key
   */
  private verifyReceiveAddress(address: string, userPub: string, index: number, chain: number): boolean {
    if (!this.isValidXpub(userPub)) {
      throw new Error('Invalid user public key');
    }
    const derivationPath = `0/0/${chain}/${index}`;
    const parentKey = bip32.fromBase58(userPub);
    const childKey = parentKey.derivePath(derivationPath);
    const derivedPubKeyHex = childKey.publicKey.toString('hex');
    const keypair = new TronKeyPair({ pub: derivedPubKeyHex });
    const derivedAddress = keypair.getAddress();
    return derivedAddress === address;
  }

  async verifyTransaction(params: VerifyTransactionOptions): Promise<boolean> {
    const { txParams, txPrebuild, walletType, wallet } = params;

    if (!txParams) {
      throw new Error('missing txParams');
    }

    if (!txPrebuild) {
      throw new Error('missing txPrebuild');
    }

    if (!txPrebuild.txHex) {
      throw new Error('missing txHex in txPrebuild');
    }

    if (walletType === 'tss') {
      // For TSS wallets, verifyTransaction is called from two places:
      // 1. prebuildAndSignTransaction (wallet.ts) — txHex is serializedTxHex, a full JSON string
      //    containing { txID, raw_data, raw_data_hex }.
      // 2. ECDSA signing flow (ecdsa.ts) — txHex is signableHex, the raw protobuf bytes (raw_data_hex).
      // We need to extract the raw_data_hex in case 1 before decoding.
      const rawDataHex = this.extractRawDataHex(txPrebuild.txHex);
      const decodedTx = Utils.decodeTransaction(rawDataHex);

      // decodedTx uses a numeric enum for contract type (from protobuf decoding),
      // unlike the multisig path which checks the string 'TransferContract' from node JSON.
      if (decodedTx.contractType === Enum.ContractType.Transfer) {
        // For Transfer contracts, decoded contract is an array with one element.
        // Addresses from decodeTransaction are already in base58 format (converted by decodeTransferContract).
        if (!Array.isArray(decodedTx.contract) || decodedTx.contract.length !== 1) {
          throw new Error('Invalid Transfer contract structure.');
        }
        return this.validateTransferContract(decodedTx.contract[0], txParams, wallet, true);
      }

      if (decodedTx.contractType === Enum.ContractType.TriggerSmartContract) {
        // TRC20 token transfers are TriggerSmartContract transactions. Wallets are sometimes
        // constructed with the native coin instance (e.g. bitgo.coin('trx').wallets().get() on a
        // trx:<token> wallet), which routes their verification here, so validate the recipient
        // and amount instead of throwing (CECHO-2248). This is the same validation performed by
        // TrxToken.verifyTransaction and still fails closed on any mismatch.
        return this.validateTriggerSmartContract(decodedTx, txParams, txPrebuild, wallet);
      }

      // Staking, voting, resource management, account setup, and permission update contracts:
      // These do not transfer funds to external recipients, but we must verify the owner_address
      // belongs to this wallet to prevent signing transactions for other accounts (CHALO-2126).
      // Note: only owner_address is validated here. Fields like receiver_address (DelegateResource),
      // votes (VoteWitness), or new permission keys (AccountPermissionUpdate) are not checked because
      // txParams does not yet carry structured intent for these operations. This is intentional and
      // matches the current SDK contract — a follow-up may add deeper intent validation.
      if (decodedTx.contractType !== undefined && OWNER_VALIDATED_CONTRACT_TYPES.includes(decodedTx.contractType)) {
        return this.validateDecodedContractOwnerAddress(decodedTx, wallet);
      }

      // Fail closed: unknown contract types must not be signed (CHALO-2126).
      const typeName = decodedTx.contractType !== undefined ? Enum.ContractType[decodedTx.contractType] : 'undefined';
      throw new Error(`Unsupported contract type for TSS verification: ${typeName} (${decodedTx.contractType})`);
    }

    // On-chain multisig path: txHex is a full transaction JSON string (with txID, raw_data, raw_data_hex).
    // The builder parses this JSON and addresses remain in hex format from the node response.
    const rawTx = txPrebuild.txHex;
    const txBuilder = getBuilder(this.getChain()).from(rawTx);
    const tx = await txBuilder.build();
    const txJson = tx.toJson();

    if (!txJson.raw_data || !txJson.raw_data.contract || txJson.raw_data.contract.length !== 1) {
      throw new Error('Number of contracts is greater than 1.');
    }

    const contract = txJson.raw_data.contract[0];

    if (contract.type === 'TransferContract') {
      return this.validateTransferContract(contract, txParams, wallet);
    }

    if (contract.type === 'TriggerSmartContract') {
      // TRC20 token transfer on multisig path: decode and validate like the TSS path (CHALO-2126).
      const rawDataHex = this.extractRawDataHex(rawTx);
      const decodedTx = Utils.decodeTransaction(rawDataHex);
      return this.validateTriggerSmartContract(decodedTx, txParams, txPrebuild, wallet);
    }

    // Staking, voting, resource management, account setup, and permission update contracts:
    // Validate owner_address belongs to this wallet (CHALO-2126).
    // See OWNER_VALIDATED_CONTRACT_TYPES comment for why only owner_address is checked.
    if (OWNER_VALIDATED_MULTISIG_CONTRACT_TYPES.includes(contract.type)) {
      return this.validateMultisigContractOwnerAddress(contract, wallet);
    }

    // Fail closed: unknown contract types must not be signed (CHALO-2126).
    throw new Error(`Unsupported contract type for verification: ${contract.type}`);
  }

  /**
   * Extract the raw protobuf hex (raw_data_hex) from a TSS txHex.
   *
   * TSS verifyTransaction is called from two places:
   *   1. prebuildAndSignTransaction — txHex is a full JSON string containing raw_data_hex.
   *   2. ECDSA signing flow — txHex is already the raw protobuf hex (raw_data_hex).
   *
   * This helper handles both formats so callers don't duplicate the try/catch.
   */
  protected extractRawDataHex(txHex: string): string {
    try {
      return JSON.parse(txHex).raw_data_hex;
    } catch {
      console.debug(`Could not parse txHex as JSON for coin ${this.getChain()}, using txHex directly`);
      return txHex;
    }
  }

  /**
   * Validate Transfer contract (native TRX transfer).
   * Shared by both on-chain multisig and TSS wallet verification paths.
   *
   * @param contract The contract object from the transaction
   * @param txParams The original transaction parameters
   * @param wallet The wallet object, used to verify consolidation destinations
   * @param addressesInBase58 When true, addresses are already in base58 format (TSS path via protobuf decoding).
   *   When false (default), addresses are in hex and need conversion (on-chain multisig path via builder JSON).
   */
  private validateTransferContract(
    contract: any,
    txParams: any,
    wallet: WalletWithCoinSpecific | undefined,
    addressesInBase58 = false
  ): boolean {
    if (!('parameter' in contract) || !contract.parameter?.value) {
      throw new Error('Invalid Transfer contract structure');
    }

    const value = contract.parameter.value as ValueFields;

    // Validate amount
    if (!value.amount || value.amount < 0) {
      throw new Error('Invalid transfer amount');
    }

    const actualDestination = addressesInBase58
      ? Utils.getBase58AddressFromHexAddress(value.to_address)
      : Utils.getBase58AddressFromHex(value.to_address);

    if (txParams.recipients && txParams.recipients.length === 1) {
      // Client-supplied recipients: validate destination and amount match exactly
      const recipient = txParams.recipients[0];
      const expectedAmount = recipient.amount.toString();
      // Canonicalize client-supplied address (base58 / 0x... / 41...) before comparing (COINS-1575).
      const expectedDestination = Utils.getBase58AddressFromHexAddress(recipient.address);
      const actualAmount = value.amount.toString();

      if (expectedAmount !== actualAmount) {
        throw new Error('transaction amount in txPrebuild does not match the value given by client');
      }

      if (expectedDestination.toLowerCase() !== actualDestination.toLowerCase()) {
        throw new Error('destination address does not match with the recipient address');
      }
    } else if (txParams.recipients && txParams.recipients.length > 1) {
      // Bulk withdrawal (sendMany): the platform builds one TransferContract per recipient,
      // so txParams.recipients has all entries but this prebuild matches only one.
      // Verify the prebuild's destination + amount matches at least one recipient.
      const actualAmount = value.amount.toString();
      const matched = txParams.recipients.some((recipient: Recipient) => {
        const expectedDestination = Utils.getBase58AddressFromHexAddress(recipient.address);
        const expectedAmount = recipient.amount.toString();
        return expectedAmount === actualAmount && expectedDestination.toLowerCase() === actualDestination.toLowerCase();
      });
      if (!matched) {
        throw new Error('transaction in txPrebuild does not match any recipient in txParams');
      }
    } else {
      // No recipients (consolidation flow): destination must be a wallet-owned address (CHALO-2125)
      this.validateConsolidationDestination(wallet, actualDestination);
    }

    return true;
  }

  /**
   * Validate that a given address matches the wallet's own base address.
   * @param context Describes what is being validated (e.g. 'consolidation destination', 'contract owner')
   */
  private validateAddressMatchesWallet(
    wallet: WalletWithCoinSpecific | undefined,
    actualAddress: string,
    context: string
  ): void {
    const coinSpecific = wallet?.coinSpecific?.();
    const baseAddress = coinSpecific?.baseAddress || coinSpecific?.rootAddress;
    if (!baseAddress) {
      throw new Error(`missing wallet base address for ${context} validation`);
    }
    if (Utils.getBase58AddressFromHexAddress(baseAddress).toLowerCase() !== actualAddress.toLowerCase()) {
      throw new Error(`${context} does not match wallet base address`);
    }
  }

  /**
   * Validate that a consolidation destination is the wallet's own base address.
   * Shared by both native TRX and TRC20 validation paths (CHALO-2125).
   */
  private validateConsolidationDestination(
    wallet: WalletWithCoinSpecific | undefined,
    actualDestination: string
  ): void {
    this.validateAddressMatchesWallet(wallet, actualDestination, 'consolidation destination');
  }

  /**
   * Validate that the owner_address of a decoded (TSS path) contract belongs to this wallet.
   * Used for staking, voting, resource management, account setup, and permission update contracts
   * that do not transfer funds to external recipients (CHALO-2126).
   */
  private validateDecodedContractOwnerAddress(decodedTx: RawData, wallet: WalletWithCoinSpecific | undefined): boolean {
    let ownerAddress: string | undefined;

    if (decodedTx.contractType === Enum.ContractType.AccountPermissionUpdate) {
      // AccountPermissionUpdate decoded contract is a single object (not array-wrapped)
      ownerAddress = (decodedTx.contract as unknown as Interface.AccountPermissionUpdateContract).ownerAddress;
    } else {
      // All other decoded contracts are arrays with parameter.value.owner_address
      const contracts = decodedTx.contract as Array<{ parameter?: { value?: { owner_address?: string } } }>;
      ownerAddress = contracts[0]?.parameter?.value?.owner_address;
    }

    if (!ownerAddress) {
      throw new Error('Missing owner_address in contract');
    }

    // Decoded addresses are already in base58 format; canonicalize for comparison.
    const ownerBase58 = Utils.getBase58AddressFromHexAddress(ownerAddress);
    this.validateAddressMatchesWallet(wallet, ownerBase58, 'contract owner_address');
    return true;
  }

  /**
   * Validate that the owner_address of a multisig-path (JSON) contract belongs to this wallet.
   * Used for staking, voting, resource management, account setup, and permission update contracts
   * on the on-chain multisig path (CHALO-2126).
   */
  private validateMultisigContractOwnerAddress(
    contract: { parameter?: { value?: { owner_address?: string } } },
    wallet: WalletWithCoinSpecific | undefined
  ): boolean {
    const ownerAddressHex = contract?.parameter?.value?.owner_address;
    if (!ownerAddressHex) {
      throw new Error('Missing owner_address in contract');
    }

    // Multisig path addresses are in hex format (41-prefixed); convert to base58.
    const ownerBase58 = Utils.getBase58AddressFromHex(ownerAddressHex);
    this.validateAddressMatchesWallet(wallet, ownerBase58, 'contract owner_address');
    return true;
  }

  /**
   * Validate a TriggerSmartContract (TRC20 token transfer) on the TSS path.
   * Shared by native Trx.verifyTransaction (which receives token transfers whose verification
   * was routed through the native coin) and TrxToken.verifyTransaction.
   *
   * Always verifies contract structure and ABI decodability. When recipients are present,
   * validates destination and amount against client intent. When absent (consolidation),
   * validates the destination is the wallet's base address (CHALO-2125).
   */
  protected validateTriggerSmartContract(
    decodedTx: RawData,
    txParams: TransactionParams,
    txPrebuild: BaseTransactionPrebuild,
    wallet?: WalletWithCoinSpecific
  ): boolean {
    if (!Array.isArray(decodedTx.contract) || decodedTx.contract.length !== 1) {
      throw new Error('Invalid TriggerSmartContract structure');
    }

    const triggerContract = decodedTx.contract[0] as Interface.TriggerSmartContract;
    // data is base64-encoded from protobuf decoding; convert to hex for selector check and decodeDataParams
    const contractData = Buffer.from(triggerContract.parameter.value.data, 'base64').toString('hex');

    // Branch on the 4-byte function selector. Only transfer(address,uint256) encodes a recipient
    // and amount that can be compared against txParams. Selectors in ALLOWED_NON_TRANSFER_SELECTORS
    // (burnFrom, mint) are supply-controller calls: validate target contract and that the client
    // declared no native TRX value. Any other selector is rejected to prevent a tampered prebuild
    // from calling an arbitrary function (approve, transferFrom, etc.) on the intended contract.
    const TRANSFER_SELECTOR = 'a9059cbb';
    const selector = contractData.length >= 8 ? contractData.substring(0, 8).toLowerCase() : '';
    if (selector !== TRANSFER_SELECTOR) {
      if (!ALLOWED_NON_TRANSFER_SELECTORS[selector]) {
        throw new Error(
          `unsupported function selector for TriggerSmartContract: ${selector || '(empty)'}. ` +
            `Only transfer (a9059cbb), burnFrom (79cc6790), and mint (40c10f19) are supported.`
        );
      }
      const recipients =
        txParams.recipients || (txPrebuild.txInfo as { recipients?: Recipient[] } | undefined)?.recipients;
      if (!recipients || recipients.length !== 1) {
        throw new Error('non-transfer TriggerSmartContract requires exactly one recipient (the contract address)');
      }
      // Require the client to declare zero native TRX value — non-transfer calls must not move TRX.
      if (recipients[0].amount.toString() !== '0') {
        throw new Error('non-transfer TriggerSmartContract must have amount "0"');
      }
      const actualContractAddress = triggerContract.parameter.value.contract_address;
      const expectedContractAddress = Utils.getBase58AddressFromHexAddress(recipients[0].address);
      if (actualContractAddress.toLowerCase() !== expectedContractAddress.toLowerCase()) {
        throw new Error('contract address in txPrebuild does not match the value given by client');
      }
      // If the client provided calldata in recipients[0].data, the prebuild calldata must
      // match it exactly. This binds the ABI-encoded arguments (e.g. mint recipient and
      // amount) so a tampered prebuild cannot substitute mint(attacker, N) on the intended
      // contract.
      //
      // When recipients[0].data is absent (current supply-controller flows), the calldata
      // arguments are not independently verified here. The server-signed prebuild is the
      // trust anchor for those arguments. This is an accepted limitation: exploiting it
      // requires a compromised BitGo server, not merely a tampered API response.
      const recipientCalldata = (recipients[0] as Recipient & { data?: string }).data;
      if (recipientCalldata) {
        const expectedCalldata = recipientCalldata.replace(/^0x/, '').toLowerCase();
        if (contractData.toLowerCase() !== expectedCalldata) {
          throw new Error('calldata in txPrebuild does not match the value given by client');
        }
      }
      return true;
    }

    let recipientHex: string;
    let transferAmount: { toString(): string };
    try {
      [recipientHex, transferAmount] = Utils.decodeDataParams(['address', 'uint256'], contractData) as [
        string,
        { toString(): string }
      ];
    } catch (e) {
      throw new Error(`Failed to decode TRC20 transfer ABI data: ${e instanceof Error ? e.message : String(e)}`);
    }

    // recipientHex has '41' hex prefix; convert to base58 for comparison.
    const actualDestination = Utils.getBase58AddressFromHex(recipientHex);

    const recipients =
      txParams.recipients || (txPrebuild.txInfo as { recipients?: Recipient[] } | undefined)?.recipients;
    if (!recipients || recipients.length === 0) {
      // No recipients (consolidation flow): destination must be a wallet-owned address (CHALO-2125)
      this.validateConsolidationDestination(wallet, actualDestination);
      return true;
    }
    if (recipients.length !== 1) {
      throw new Error('invalid required property recipients');
    }

    // Canonicalize the client-supplied address too so 0x... / 41... match base58 outputs (COINS-1575).
    const actualAmount = transferAmount.toString();
    const expectedDestination = Utils.getBase58AddressFromHexAddress(recipients[0].address);
    const expectedAmount = recipients[0].amount.toString();

    if (actualAmount !== expectedAmount) {
      throw new Error('transaction amount in txPrebuild does not match the value given by client');
    }

    if (expectedDestination.toLowerCase() !== actualDestination.toLowerCase()) {
      throw new Error('destination address does not match with the recipient address');
    }

    return true;
  }

  /** @inheritDoc */
  async getSignablePayload(serializedTx: string): Promise<Buffer> {
    const txBuilder = getBuilder(this.getChain()).from(serializedTx);
    const rebuiltTransaction = await txBuilder.build();
    return rebuiltTransaction.signablePayload;
  }

  /**
   * Derive a user key using the chain path of the address
   * @param key
   * @param path
   * @returns {string} derived private key
   */
  deriveKeyWithPath({ key, path }: { key: string; path: string }): string {
    const keychain = bip32.fromBase58(key);
    const derivedKeyNode = keychain.derivePath(path);
    return derivedKeyNode.toBase58();
  }

  /**
   * Assemble keychain and half-sign prebuilt transaction
   *
   * @param params
   * @param params.txPrebuild {Object} prebuild object returned by platform
   * @param params.prv {String} user prv
   * @returns Bluebird<SignedTransaction>
   */
  async signTransaction(params: TronSignTransactionOptions): Promise<SignedTransaction> {
    const txBuilder = getBuilder(this.getChain()).from(params.txPrebuild.txHex);

    let key;
    const { chain, index } = params.txPrebuild?.addressInfo ?? { chain: 0, index: 0 };
    if (chain === 0 && index === 0) {
      key = params.prv;
    } else {
      const derivationPath = `0/0/${chain}/${index}`;
      key = this.deriveKeyWithPath({ key: params.prv, path: derivationPath });
    }
    txBuilder.sign({ key });

    const transaction = await txBuilder.build();
    const response = {
      txHex: JSON.stringify(transaction.toJson()),
    };
    if (transaction.toJson().signature.length >= 2) {
      return response;
    }
    // Half signed transaction
    return {
      halfSigned: response,
    };
  }

  /**
   * Return boolean indicating whether input is valid seed for the coin
   *
   * @param prv - the prv to be checked
   */
  isValidXprv(prv: string): boolean {
    try {
      return !bip32.fromBase58(prv).isNeutered();
    } catch {
      return false;
    }
  }

  /**
   * Convert a message to string in hexadecimal format.
   *
   * @param message {Buffer|String} message to sign
   * @return the message as a hexadecimal string
   */
  toHexString(message: string | Buffer): string {
    if (typeof message === 'string') {
      return Buffer.from(message).toString('hex');
    } else if (Buffer.isBuffer(message)) {
      return message.toString('hex');
    } else {
      throw new Error('Invalid messaged passed to signMessage');
    }
  }

  /**
   * Sign message with private key
   *
   * @param key
   * @param message
   */
  async signMessage(key: KeyPair, message: string | Buffer): Promise<Buffer> {
    const toSign = this.toHexString(message);

    let prv: string | undefined = key.prv;
    if (this.isValidXprv(prv)) {
      prv = bip32.fromBase58(prv).privateKey?.toString('hex');
    }

    if (!prv) {
      throw new Error('no privateKey');
    }
    let sig = Utils.signString(toSign, prv, true);

    // remove the preceding 0x
    sig = sig.replace(/^0x/, '');

    return Buffer.from(sig, 'hex');
  }

  /**
   * Converts an xpub to a uncompressed pub
   * @param xpub
   */
  xpubToUncompressedPub(xpub: string): string {
    if (!this.isValidXpub(xpub)) {
      throw new Error('invalid xpub');
    }

    const publicKey = bip32.fromBase58(xpub).publicKey;
    return Buffer.from(secp256k1.publicKeyConvert(publicKey, false /* compressed */)).toString('hex');
  }

  /**
   * Modify prebuild before sending it to the server.
   * @param buildParams The whitelisted parameters for this prebuild
   */
  async getExtraPrebuildParams(buildParams: any): Promise<any> {
    if (buildParams.recipients[0].data && buildParams.feeLimit) {
      buildParams.recipients[0].feeLimit = buildParams.feeLimit;
    }
  }

  pubToHexAddress(pub: string): string {
    const byteArrayAddr = Utils.getByteArrayFromHexAddress(pub);
    const rawAddress = Utils.getRawAddressFromPubKey(byteArrayAddr);
    return Utils.getHexAddressFromByteArray(rawAddress);
  }

  xprvToCompressedPrv(xprv: string): string {
    if (!this.isValidXprv(xprv)) {
      throw new Error('invalid xprv');
    }

    const hdNode = bip32.fromBase58(xprv);
    if (!hdNode.privateKey) {
      throw new Error('no privateKey');
    }
    return hdNode.privateKey.toString('hex');
  }

  private getNodeUrl(node: NodeTypes): string {
    switch (node) {
      case NodeTypes.Full:
        return common.Environments[this.bitgo.getEnv()].tronNodes.full;
      case NodeTypes.Solidity:
        return common.Environments[this.bitgo.getEnv()].tronNodes.solidity;
      default:
        throw new Error('node type not found');
    }
  }
  /**
   * Make a query to Trongrid for information such as balance, token balance, solidity calls
   * @param query {Object} key-value pairs of parameters to append after /api
   * @returns {Object} response from Trongrid
   */
  private async recoveryPost(query: { path: string; jsonObj: any; node: NodeTypes }): Promise<any> {
    const nodeUri = this.getNodeUrl(query.node);

    let response;
    try {
      response = await request
        .post(nodeUri + query.path)
        .type('json')
        .send(query.jsonObj);
    } catch (e) {
      throw new RecoveryProviderError('could not reach Tron node', e);
    }

    if (!response.ok) {
      throw new RecoveryProviderError('could not reach Tron node');
    }

    // unfortunately, it doesn't look like most TRON nodes return valid json as body
    try {
      return JSON.parse(response.text);
    } catch (e) {
      throw new RecoveryProviderError('malformed response from Tron node', e);
    }
  }

  /**
   * Make a query to Trongrid for information such as balance, token balance, solidity calls
   * @param query {Object} key-value pairs of parameters to append after /api
   * @returns {Object} response from Trongrid
   */
  private async recoveryGet(query: { path: string; jsonObj: any; node: NodeTypes }): Promise<any> {
    const nodeUri = this.getNodeUrl(query.node);

    let response;
    try {
      response = await request
        .get(nodeUri + query.path)
        .type('json')
        .send(query.jsonObj);
    } catch (e) {
      throw new RecoveryProviderError('could not reach Tron node', e);
    }

    if (!response.ok) {
      throw new RecoveryProviderError('could not reach Tron node');
    }

    // unfortunately, it doesn't look like most TRON nodes return valid json as body
    try {
      return JSON.parse(response.text);
    } catch (e) {
      throw new RecoveryProviderError('malformed response from Tron node', e);
    }
  }

  /**
   * Query our explorer for the balance of an address
   * @param address {String} the address encoded in hex
   * @returns {BigNumber} address balance
   */
  private async getAccountBalancesFromNode(address: string): Promise<AccountResponse> {
    return await this.recoveryGet({
      path: '/v1/accounts/' + address,
      jsonObj: {},
      node: NodeTypes.Full,
    });
  }

  /**
   * Retrieves our build transaction from a node.
   * @param toAddr hex-encoded address
   * @param fromAddr hex-encoded address
   * @param amount
   */
  private async getBuildTransaction(
    toAddr: string,
    fromAddr: string,
    amount: number
  ): Promise<Interface.TransactionReceipt> {
    // our addresses should be base58, we'll have to encode to hex
    return await this.recoveryPost({
      path: '/wallet/createtransaction',
      jsonObj: {
        to_address: toAddr,
        owner_address: fromAddr,
        amount,
      },
      node: NodeTypes.Full,
    });
  }

  /**
   * Retrieves our build transaction from a node.
   * @param toAddr hex-encoded address
   * @param fromAddr hex-encoded address
   * @param amount
   */
  private async getTriggerSmartContractTransaction(
    toAddr: string,
    fromAddr: string,
    amount: string,
    contractAddr: string
  ): Promise<{ transaction: Interface.TransactionReceipt }> {
    const functionSelector = 'transfer(address,uint256)';
    const types = ['address', 'uint256'];
    const values = [toAddr, amount];
    const parameter = Utils.encodeDataParams(types, values, '');
    return await this.recoveryPost({
      path: '/wallet/triggersmartcontract',
      jsonObj: {
        owner_address: fromAddr,
        contract_address: contractAddr,
        function_selector: functionSelector,
        parameter: parameter,
        fee_limit: 100000000,
      },
      node: NodeTypes.Full,
    });
  }

  /**
   * Throws an error if any keys in the ownerKeys collection don't match the keys array we pass
   * @param ownerKeys
   * @param keys
   */
  checkPermissions(ownerKeys: { address: string; weight: number }[], keys: string[]) {
    keys = keys.map((k) => k.toUpperCase());

    ownerKeys.map((key) => {
      const hexKey = key.address.toUpperCase();
      if (!keys.includes(hexKey)) {
        throw new Error(`pub address ${hexKey} not found in account`);
      }

      if (key.weight !== 1) {
        throw new Error('owner permission is invalid for this structure');
      }
    });
  }

  /**
   * Format for offline vault signing
   * @param {BaseTransaction} tx
   * @param {number} fee
   * @param {number} recoveryAmount
   * @returns {RecoveryTransaction}
   */
  formatForOfflineVault(
    tx: BaseTransaction,
    fee: number,
    recoveryAmount: number,
    addressInfo?: AddressInfo
  ): RecoveryTransaction {
    const txJSON = tx.toJson();
    const format = {
      txHex: JSON.stringify(txJSON),
      recoveryAmount,
      feeInfo: {
        fee: `${fee}`,
      },
      tx: txJSON, // Leaving it as txJSON for backwards compatibility
      coin: this.getChain(),
    };
    return addressInfo ? { ...format, addressInfo } : format;
  }

  /**
   * Builds a funds recovery transaction without BitGo.
   * We need to do three queries during this:
   * 1) Node query - how much money is in the account
   * 2) Build transaction - build our transaction for the amount
   * 3) Send signed build - send our signed build to a public node
   *
   * Note 1: for base address recoveries, fund will be recovered to recovery destination if base address balance is
   * more than 2.1 TRX for native TRX recovery and 100 TRX for token recover. For receive addresses, fund will be
   * recovered to base address first then swept to base address(decided as the universal pattern in team meeting).
   *
   * Note 2: the function supports token sweep from base address.
   * TODO: support token sweep from receive address.
   *
   * @param params
   */
  async recover(params: RecoveryOptions): Promise<RecoveryTransaction> {
    if (params.isTss) {
      return this.recoverTss(params);
    }

    const isKrsRecovery = getIsKrsRecovery(params);
    const isUnsignedSweep = getIsUnsignedSweep(params);

    if (!this.isValidAddress(params.recoveryDestination)) {
      throw new Error('Invalid destination address!');
    }

    let startIdx = params.startingScanIndex;
    if (isUndefined(startIdx)) {
      startIdx = 1;
    } else if (!isInteger(startIdx) || startIdx < 0) {
      throw new Error('Invalid starting index to scan for addresses');
    }

    let numIteration = params.scan;
    if (isUndefined(numIteration)) {
      numIteration = 20;
    } else if (typeof numIteration === 'string') {
      numIteration = parseInt(numIteration, 10);
    }

    if (!isInteger(numIteration) || numIteration <= 0) {
      throw new Error('Invalid scanning factor');
    }

    // get our user, backup keys
    const keys = await getBip32Keys(this.bitgo, params, { requireBitGoXpub: false });

    // we need to decode our bitgoKey to a base58 address
    const bitgoHexAddr = this.pubToHexAddress(this.xpubToUncompressedPub(params.bitgoKey));
    let recoveryFromAddrHex = bitgoHexAddr;
    let recoveryToAddressHex = Utils.getHexAddressFromBase58Address(params.recoveryDestination);

    // call the node to get our account balance for base address
    let account = await this.getAccountBalancesFromNode(Utils.getBase58AddressFromHex(recoveryFromAddrHex));
    let recoveryAmount = account.data[0].balance;

    let userXPrv = keys[0].toBase58();
    let isReceiveAddress = false;
    let addressInfo: AddressInfo | undefined;
    const tokenContractAddr = params.tokenContractAddress;
    // check for possible token recovery, recover the token provide by user
    if (tokenContractAddr) {
      let rawTokenTxn: any | undefined;
      for (const token of account.data[0].trc20) {
        if (token[tokenContractAddr]) {
          const amount = token[tokenContractAddr];
          const tokenContractAddrHex = Utils.getHexAddressFromBase58Address(tokenContractAddr);
          rawTokenTxn = (
            await this.getTriggerSmartContractTransaction(
              recoveryToAddressHex,
              recoveryFromAddrHex,
              amount,
              tokenContractAddrHex
            )
          ).transaction;
          recoveryAmount = parseInt(amount, 10);
          break;
        }
      }

      // build and sign token txns
      if (rawTokenTxn) {
        // Check there is sufficient of the native asset to cover fees
        const trxBalance = account.data[0].balance;
        if (trxBalance < SAFE_TRON_TOKEN_TRANSACTION_FEE) {
          throw new Error(
            `Amount of funds to recover ${trxBalance} is less than ${SAFE_TRON_TOKEN_TRANSACTION_FEE} and wouldn't be able to fund a trc20 send`
          );
        }

        const txBuilder = getBuilder(this.getChain()).from(rawTokenTxn);
        // Default expiry is 1 minute which is too short for recovery purposes
        // extend the expiry to 1 day
        txBuilder.extendValidTo(RECOVER_TRANSACTION_EXPIRY);
        // this tx should be enough to drop into a node
        if (isUnsignedSweep) {
          return this.formatForOfflineVault(await txBuilder.build(), SAFE_TRON_TOKEN_TRANSACTION_FEE, recoveryAmount);
        }

        const userPrv = this.xprvToCompressedPrv(userXPrv);

        txBuilder.sign({ key: userPrv });

        // krs recoveries don't get signed
        if (!isKrsRecovery && !isReceiveAddress) {
          const backupXPrv = keys[1].toBase58();
          const backupPrv = this.xprvToCompressedPrv(backupXPrv);

          txBuilder.sign({ key: backupPrv });
        }
        return this.formatForOfflineVault(await txBuilder.build(), SAFE_TRON_TOKEN_TRANSACTION_FEE, recoveryAmount);
      } else {
        throw new ErrorNoInputToRecover('Not found token to recover, please check token balance');
      }
    }
    // let us recover the native Tron
    if (recoveryAmount > SAFE_TRON_TRANSACTION_FEE) {
      const userXPub = keys[0].neutered().toBase58();
      const backupXPub = keys[1].neutered().toBase58();

      // check multisig permissions
      const keyHexAddresses = [
        this.pubToHexAddress(this.xpubToUncompressedPub(userXPub)),
        this.pubToHexAddress(this.xpubToUncompressedPub(backupXPub)),
        bitgoHexAddr,
      ];
      // run checks to ensure this is a valid tx - permissions match our signer keys
      const ownerKeys: { address: string; weight: number }[] = [];
      for (const key of account.data[0].owner_permission.keys) {
        const address = Utils.getHexAddressFromBase58Address(key.address);
        const weight = key.weight;
        ownerKeys.push({ address, weight });
      }
      const activePermissionKeys: { address: string; weight: number }[] = [];
      for (const key of account.data[0].active_permission[0].keys) {
        const address = Utils.getHexAddressFromBase58Address(key.address);
        const weight = key.weight;
        activePermissionKeys.push({ address, weight });
      }
      this.checkPermissions(ownerKeys, keyHexAddresses);
      this.checkPermissions(activePermissionKeys, keyHexAddresses);
    } else {
      // Check receive addresses for funds
      // Check for first derived wallet with funds
      // Receive addresses are derived from the user key
      for (let i = startIdx; i < numIteration + startIdx; i++) {
        const derivationPath = `0/0/0/${i}`;
        const userKey = keys[0].derivePath(derivationPath);
        const xpub = userKey.neutered();
        const receiveAddress = this.pubToHexAddress(this.xpubToUncompressedPub(xpub.toBase58()));
        const address = Utils.getBase58AddressFromHex(receiveAddress);
        // call the node to get our account balance
        const accountInfo = await this.getAccountBalancesFromNode(address);

        if (accountInfo.data[0] && accountInfo.data[0].balance > SAFE_TRON_TRANSACTION_FEE) {
          account = accountInfo;
          recoveryAmount = accountInfo.data[0].balance;
          userXPrv = userKey.toBase58(); // assign derived userXPrx
          isReceiveAddress = true;
          recoveryFromAddrHex = receiveAddress;
          recoveryToAddressHex = bitgoHexAddr;
          addressInfo = {
            address,
            chain: 0,
            index: i,
          };
          break;
        }
      }
    }

    // a sweep potentially needs to pay for multi-sig transfer, destination account activation and bandwidth
    // TRON foundation recommends 2.1 TRX for guaranteed confirmation
    if (!recoveryAmount || SAFE_TRON_TRANSACTION_FEE >= recoveryAmount) {
      throw new Error(
        `Amount of funds to recover ${recoveryAmount} is less than ${SAFE_TRON_TRANSACTION_FEE} and wouldn't be able to fund a send`
      );
    }

    const recoveryAmountMinusFees = recoveryAmount - SAFE_TRON_TRANSACTION_FEE;
    const buildTx = await this.getBuildTransaction(recoveryToAddressHex, recoveryFromAddrHex, recoveryAmountMinusFees);

    // construct our tx
    const txBuilder = (getBuilder(this.getChain()) as WrappedBuilder).from(buildTx);
    // Default expiry is 1 minute which is too short for recovery purposes
    // extend the expiry to 1 day
    txBuilder.extendValidTo(RECOVER_TRANSACTION_EXPIRY);
    const tx = await txBuilder.build();

    // this tx should be enough to drop into a node
    if (isUnsignedSweep) {
      return this.formatForOfflineVault(tx, SAFE_TRON_TRANSACTION_FEE, recoveryAmountMinusFees, addressInfo);
    }

    const userPrv = this.xprvToCompressedPrv(userXPrv);

    txBuilder.sign({ key: userPrv });

    // krs recoveries don't get signed
    if (!isKrsRecovery && !isReceiveAddress) {
      const backupXPrv = keys[1].toBase58();
      const backupPrv = this.xprvToCompressedPrv(backupXPrv);

      txBuilder.sign({ key: backupPrv });
    }
    const txSigned = await txBuilder.build();
    return this.formatForOfflineVault(txSigned, SAFE_TRON_TRANSACTION_FEE, recoveryAmountMinusFees, addressInfo);
  }

  /**
   * Builds a TSS (MPC/ECDSA) funds recovery transaction without BitGo.
   * TSS wallets are single-address (no receive address scanning) and use a single-key signing model
   * (no Tron on-chain multisig permission structure).
   *
   * For unsigned sweeps: pass xpub-format userKey/backupKey so getIsUnsignedSweep() returns true.
   * For signed recovery: pass encrypted userKey JSON and walletPassphrase; the decrypted value
   * is a raw secp256k1 private key hex (not a BIP32 xprv).
   *
   * @param params - RecoveryOptions with isTss: true. bitgoKey is the commonKeychain
   *   (compressed secp256k1 public key hex, 66 chars).
   */
  private async recoverTss(params: RecoveryOptions): Promise<RecoveryTransaction> {
    const isUnsignedSweep = getIsUnsignedSweep(params);

    if (!this.isValidAddress(params.recoveryDestination)) {
      throw new Error('Invalid destination address!');
    }

    // Derive wallet address from commonKeychain using same method as verifyMPCWalletAddress
    const walletAddress = new TronKeyPair({ pub: params.bitgoKey }).getAddress();
    const walletAddressHex = Utils.getHexAddressFromBase58Address(walletAddress);
    const recoveryToAddressHex = Utils.getHexAddressFromBase58Address(params.recoveryDestination);

    const account = await this.getAccountBalancesFromNode(walletAddress);

    if (!account.data[0]) {
      throw new ErrorNoInputToRecover(`Account ${walletAddress} not found or has no data`);
    }

    const tokenContractAddr = params.tokenContractAddress;

    if (tokenContractAddr) {
      let rawTokenTxn: any | undefined;
      let recoveryAmount = 0;

      for (const token of account.data[0].trc20) {
        if (token[tokenContractAddr]) {
          const amount = token[tokenContractAddr];
          const tokenContractAddrHex = Utils.getHexAddressFromBase58Address(tokenContractAddr);
          rawTokenTxn = (
            await this.getTriggerSmartContractTransaction(
              recoveryToAddressHex,
              walletAddressHex,
              amount,
              tokenContractAddrHex
            )
          ).transaction;
          recoveryAmount = parseInt(amount, 10);
          break;
        }
      }

      if (!rawTokenTxn) {
        throw new ErrorNoInputToRecover('Not found token to recover, please check token balance');
      }

      const trxBalance = account.data[0].balance;
      if (trxBalance < SAFE_TRON_TOKEN_TRANSACTION_FEE) {
        throw new Error(
          `Amount of funds to recover ${trxBalance} is less than ${SAFE_TRON_TOKEN_TRANSACTION_FEE} and wouldn't be able to fund a trc20 send`
        );
      }

      const txBuilder = getBuilder(this.getChain()).from(rawTokenTxn);
      txBuilder.extendValidTo(RECOVER_TRANSACTION_EXPIRY);

      if (isUnsignedSweep) {
        return this.formatForOfflineVault(await txBuilder.build(), SAFE_TRON_TOKEN_TRANSACTION_FEE, recoveryAmount);
      }

      const userPrvHex = await this.bitgo.decrypt({
        password: params.walletPassphrase!,
        input: params.userKey,
      });
      txBuilder.sign({ key: userPrvHex });
      return this.formatForOfflineVault(await txBuilder.build(), SAFE_TRON_TOKEN_TRANSACTION_FEE, recoveryAmount);
    }

    // Native TRX recovery
    const recoveryAmount = account.data[0].balance;

    if (!recoveryAmount || SAFE_TRON_TRANSACTION_FEE >= recoveryAmount) {
      throw new Error(
        `Amount of funds to recover ${recoveryAmount} is less than ${SAFE_TRON_TRANSACTION_FEE} and wouldn't be able to fund a send`
      );
    }

    const recoveryAmountMinusFees = recoveryAmount - SAFE_TRON_TRANSACTION_FEE;
    const buildTx = await this.getBuildTransaction(recoveryToAddressHex, walletAddressHex, recoveryAmountMinusFees);

    const txBuilder = (getBuilder(this.getChain()) as WrappedBuilder).from(buildTx);
    txBuilder.extendValidTo(RECOVER_TRANSACTION_EXPIRY);
    const tx = await txBuilder.build();

    if (isUnsignedSweep) {
      return this.formatForOfflineVault(tx, SAFE_TRON_TRANSACTION_FEE, recoveryAmountMinusFees);
    }

    const userPrvHex = await this.bitgo.decrypt({
      password: params.walletPassphrase!,
      input: params.userKey,
    });
    txBuilder.sign({ key: userPrvHex });
    const txSigned = await txBuilder.build();
    return this.formatForOfflineVault(txSigned, SAFE_TRON_TRANSACTION_FEE, recoveryAmountMinusFees);
  }

  /**
   * Builds native TRX recoveries of receive addresses in batch without BitGo.
   * Funds will be recovered to base address first. You need to initiate another sweep txn after that.
   * Note: there will be another recoverTokenConsolidations function to support token recover from receive addresses.
   *
   * @param {ConsolidationRecoveryOptions} params - options for consolidation recovery.
   * @param {string} [params.startingScanIndex] - receive address index to start scanning from. default to 1 (inclusive).
   * @param {string} [params.endingScanIndex] - receive address index to end scanning at. default to startingScanIndex + 20 (exclusive).
   */
  async recoverConsolidations(params: ConsolidationRecoveryOptions): Promise<ConsolidationRecoveryBatch> {
    const isUnsignedConsolidations = getIsUnsignedSweep(params);
    const startIdx = params.startingScanIndex || 1;
    const endIdx = params.endingScanIndex || startIdx + DEFAULT_SCAN_FACTOR;

    if (startIdx < 1 || endIdx <= startIdx || endIdx - startIdx > 10 * DEFAULT_SCAN_FACTOR) {
      throw new Error(
        `Invalid starting or ending index to scan for addresses. startingScanIndex: ${startIdx}, endingScanIndex: ${endIdx}.`
      );
    }

    const keys = await getBip32Keys(this.bitgo, params, { requireBitGoXpub: false });
    const baseAddrHex = this.pubToHexAddress(this.xpubToUncompressedPub(params.bitgoKey));

    const txnsBatch: RecoveryTransaction[] = [];
    for (let i = startIdx; i < endIdx; i++) {
      const derivationPath = `0/0/0/${i}`;
      const userKey = keys[0].derivePath(derivationPath);
      const userKeyXPub = userKey.neutered();
      const receiveAddressHex = this.pubToHexAddress(this.xpubToUncompressedPub(userKeyXPub.toBase58()));
      const receiveAddress = Utils.getBase58AddressFromHex(receiveAddressHex);
      // call the node to get our account balance
      const accountInfo = await this.getAccountBalancesFromNode(receiveAddress);

      if (accountInfo.data[0] && accountInfo.data[0].balance > SAFE_TRON_TRANSACTION_FEE) {
        let recoveryAmount = 0;
        // Tokens must be consolidate before the native asset. First construct token txns
        let rawTokenTxn: any | undefined;

        // check for possible token recovery, recover the token provide by user
        if (params.tokenContractAddress) {
          if (accountInfo.data[0].balance > SAFE_TRON_TOKEN_TRANSACTION_FEE && accountInfo.data[0].trc20[0]) {
            const tokenDataArray = accountInfo.data[0].trc20;
            for (const tokenData of tokenDataArray) {
              const contractAddress = Object.keys(tokenData) as Array<string>;
              if (params.tokenContractAddress === contractAddress[0]) {
                const amount = tokenData[contractAddress[0]];
                const tokenContractAddrHex = Utils.getHexAddressFromBase58Address(contractAddress[0]);
                rawTokenTxn = (
                  await this.getTriggerSmartContractTransaction(
                    baseAddrHex,
                    receiveAddressHex,
                    amount,
                    tokenContractAddrHex
                  )
                ).transaction;
                recoveryAmount = parseInt(amount, 10);
                break;
              }
            }
          }
          // build and sign token txns
          if (rawTokenTxn) {
            const addressInfo = {
              address: receiveAddress,
              chain: 0,
              index: i,
            };
            const txBuilder = getBuilder(this.getChain()).from(rawTokenTxn);
            // Default expiry is 1 minute which is too short for recovery purposes
            // extend the expiry to 1 day
            txBuilder.extendValidTo(RECOVER_TRANSACTION_EXPIRY);
            // this tx should be enough to drop into a node
            if (!isUnsignedConsolidations) {
              const userPrv = this.xprvToCompressedPrv(userKey.toBase58());
              // receive address only needs to be signed by user key
              txBuilder.sign({ key: userPrv });
            }
            const tx = await txBuilder.build();
            txnsBatch.push(
              this.formatForOfflineVault(tx, SAFE_TRON_TOKEN_TRANSACTION_FEE, recoveryAmount, addressInfo)
            );
          }
        } else {
          const addressBalance = accountInfo.data[0].balance;
          const addressInfo = {
            address: receiveAddress,
            chain: 0,
            index: i,
          };
          const recoveryAmount = addressBalance - SAFE_TRON_TRANSACTION_FEE;
          const buildTx = await this.getBuildTransaction(baseAddrHex, receiveAddressHex, recoveryAmount);
          // construct our tx
          const txBuilder = (getBuilder(this.getChain()) as WrappedBuilder).from(buildTx);
          // Default expiry is 1 minute which is too short for recovery purposes
          // extend the expiry to 1 day
          txBuilder.extendValidTo(RECOVER_TRANSACTION_EXPIRY);

          if (!isUnsignedConsolidations) {
            const userPrv = this.xprvToCompressedPrv(userKey.toBase58());
            // receive address only needs to be signed by user key
            txBuilder.sign({ key: userPrv });
          }
          const tx = await txBuilder.build();
          txnsBatch.push(this.formatForOfflineVault(tx, SAFE_TRON_TRANSACTION_FEE, recoveryAmount, addressInfo));
        }
      }
    }

    return {
      transactions: txnsBatch,
    };
  }

  /**
   * Explain a Tron transaction from txHex
   * @param params
   */
  async explainTransaction(params: ExplainTransactionOptions): Promise<TronTransactionExplanation> {
    const txHex = params.txHex || (params.halfSigned && params.halfSigned.txHex);
    if (!txHex || !params.feeInfo) {
      throw new Error('missing explain tx parameters');
    }
    const txBuilder = getBuilder(this.getChain()).from(txHex);
    const tx = await txBuilder.build();
    const outputs = [
      {
        amount: tx.outputs[0].value.toString(),
        address: tx.outputs[0].address, // Should turn it into a readable format, aka base58
      },
    ];

    const displayOrder = [
      'id',
      'outputAmount',
      'changeAmount',
      'outputs',
      'changeOutputs',
      'fee',
      'timestamp',
      'expiration',
    ];

    return {
      displayOrder,
      id: tx.id,
      outputs,
      outputAmount: outputs[0].amount,
      changeOutputs: [], // account based does not use change outputs
      changeAmount: '0', // account base does not make change
      fee: params.feeInfo,
      timestamp: tx.validFrom,
      expiration: tx.validTo,
    };
  }

  /** @inheritDoc */
  auditDecryptedKey({ multiSigType, publicKey, prv }: AuditDecryptedKeyParams) {
    if (multiSigType === 'tss') {
      auditEcdsaPrivateKey(prv as string, publicKey as string);
    } else {
      throw new MethodNotImplementedError();
    }
  }
}
