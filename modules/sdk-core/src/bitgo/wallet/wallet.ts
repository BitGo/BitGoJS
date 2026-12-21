/**
 * @prettier
 */
import { TxSendBody, type AddressQueryResult } from '@bitgo/public-types';
import { CoinFamily } from '@bitgo/statics';
import assert from 'assert';
import BigNumber from 'bignumber.js';
import * as t from 'io-ts';
import { BigIntFromString } from 'io-ts-types';
import * as _ from 'lodash';
import { EncryptionVersion, HIGH_ENTROPY_ENCRYPTION_VERSION, IRequestTracer } from '../../api';
import * as common from '../../common';
import { AddressBook, IAddressBook } from '../address-book';
import {
  IBaseCoin,
  NFTTransferOptions,
  SignedMessage,
  SignedTransaction,
  SignedTransactionRequest,
  TransactionParams,
  TransactionPrebuild,
  VerifyAddressOptions,
} from '../baseCoin';
import { makeRandomKey } from '../bitcoin';
import { BitGoBase } from '../bitgoBase';
import { getSharedSecret } from '../ecdh';
import {
  AddressGenerationError,
  IncorrectPasswordError,
  MethodNotImplementedError,
  MissingEncryptedKeychainError,
  NeedUserSignupError,
} from '../errors';
import { SubmitTransactionResponse } from '../inscriptionBuilder';
import { drawKeycard } from '../internal';
import * as internal from '../internal/internal';
import {
  decryptKeychainPrivateKey,
  Keychain,
  KeychainWithEncryptedPrv,
  KeyEncryptionUpgradeFailureReason,
  KeyEncryptionUpgradeResult,
  KeyIndices,
  shouldUpgradeEncryption,
} from '../keychain';
import { CreateLightningInvoiceParams, LightningInvoiceResponse } from '../../lightning';
import { getLightningAuthKey } from '../lightning/lightningWalletUtil';
import { IPendingApproval, PendingApproval, PendingApprovals } from '../pendingApproval';
import { DefiVault } from '../defi';
import { GoStakingWallet, StakingWallet } from '../staking';
import { TradingAccount } from '../trading';
import { getTxRequest } from '../tss';
import {
  EddsaUnsignedTransaction,
  IntentOptionsForMessage,
  IntentOptionsForTypedData,
  RequestTracer,
  RequestType,
  TokenTransferRecipientParams,
  TokenType,
  TxRequest,
} from '../utils';
import { decodeWithCodec } from '../utils/codecs';
import { postWithCodec } from '../utils/postWithCodec';
import { EcdsaMPCv2Utils, EcdsaUtils } from '../utils/tss/ecdsa';
import EddsaUtils, { EddsaMPCv2Utils } from '../utils/tss/eddsa';
import { RedpallasMPCv2Utils } from '../utils/tss/redpallas';
import { getTxRequestApiVersion, validateTxRequestApiVersion } from '../utils/txRequest';
import { AttestationPayload, buildParamKeys, BuildParams, ERC7984_INTENT_TX_TYPES } from './BuildParams';
import {
  fetchRootKeychainForSafeChild,
  isSafeChildPublicOnlyKeychain,
  resolveSafeChildPrvForSharing,
  resolveSafeOwnerSigningPrv,
} from './safeKeychain';
import {
  AccelerateTransactionOptions,
  AddressesByBalanceOptions,
  AddressesOptions,
  BuildConsolidationTransactionOptions,
  BuildResourceDelegationTransactionOptions,
  BuildResourceManagementTransactionResult,
  BuildResourceUndelegationTransactionOptions,
  ResourceManagementSendResult,
  BuildTokenEnablementOptions,
  BulkCreateShareOption,
  BulkWalletShareKeychain,
  BulkWalletShareOptions,
  ChangeFeeOptions,
  ConsolidateUnspentsOptions,
  CreateAddressOptions,
  CreateBulkWalletShareListResponse,
  CreatePolicyRuleOptions,
  CreateShareOptions,
  CrossChainUTXO,
  DecryptedKeychainData,
  DeployForwardersOptions,
  DownloadKeycardOptions,
  FanoutUnspentsOptions,
  FetchCrossChainUTXOsOptions,
  FlushForwarderTokenOptions,
  ForwarderBalance,
  ForwarderBalanceOptions,
  FreezeOptions,
  FundForwarderParams,
  FundForwardersOptions,
  GetAddressOptions,
  GetPrvOptions,
  GetPotentialStuckTxsOptions,
  GetPotentialStuckTxsResult,
  GetTransactionOptions,
  GetTransferOptions,
  GetUserPrvOptions,
  type IWallet,
  ManageUnspentReservationOptions,
  MaximumSpendable,
  MaximumSpendableOptions,
  ModifyWebhookOptions,
  NftBalance,
  PaginationOptions,
  PrebuildAndSignTransactionOptions,
  PrebuildTransactionOptions,
  PrebuildTransactionResult,
  RecoverTokenOptions,
  RemovePolicyRuleOptions,
  RemoveUserOptions,
  SendManyOptions,
  SendNFTOptions,
  SendNFTResult,
  SendOptions,
  SharedKeyChain,
  ShareWalletOptions,
  SignAndSendTxRequestOptions,
  SignAndSendMessageTxRequestOptions,
  SimulateWebhookOptions,
  SubmitTransactionOptions,
  SubWalletType,
  SweepOptions,
  TransferBySequenceIdOptions,
  TransferCommentOptions,
  TransfersOptions,
  UnspentsOptions,
  UpdateAddressOptions,
  UpdateBuildDefaultOptions,
  UpdateWalletOptions,
  UpgradeEncryptionOptions,
  UpgradeEncryptionResult,
  UpgradeUserKeyEncryptionOptions,
  VerifyKeyOptions,
  VerifyKeyResult,
  WalletCoinSpecific,
  WalletData,
  WalletEcdsaChallenges,
  WalletSignMessageOptions,
  WalletSignTransactionOptions,
  WalletSignTypedDataOptions,
  WalletType,
  BuildTokenApprovalResponse,
  WalletInitResult,
  GetAccountResourcesOptions,
  GetAccountResourcesResponse,
  GetTokenStatusOptions,
  GetTokenStatusResponse,
  ListTokenReceiveAddressesOptions,
  ListTokenReceiveAddressesResponse,
  GetResourceDelegationsOptions,
  GetResourceDelegationsResponse,
} from './iWallet';

const debug = require('debug')('bitgo:v2:wallet');

type ManageUnspents = 'consolidate' | 'fanout';

const whitelistedSendParams = TxSendBody.type.types.flatMap((t) => Object.keys(t.props));
const TOKEN_RECEIVE_ADDRESSES_MAX_LIMIT = 50;

function validateErc3643StringParam(name: 'token' | 'addressId' | 'prevId', value: unknown): string {
  if (!_.isString(value) || value.length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value;
}

// TxSendBody in @bitgo/public-types does not declare unstakingParams yet, so /tx/initiate would
// drop it. Extend locally until the codec has it.
const TxInitiateBody = t.intersection([TxSendBody, t.partial({ unstakingParams: t.unknown })]);
const whitelistedInitiateParams = [...whitelistedSendParams, 'unstakingParams'];

export enum ManageUnspentsOptions {
  BUILD_ONLY,
  BUILD_SIGN_SEND,
}

function isPrebuildTransactionResult(
  prebuildTx: string | PrebuildTransactionResult | undefined
): prebuildTx is PrebuildTransactionResult {
  if (!prebuildTx || typeof prebuildTx === 'string') {
    return false;
  }
  return (prebuildTx as PrebuildTransactionResult).walletId !== undefined;
}

function validateDownloadKeycardParams(params: DownloadKeycardOptions = {}) {
  if (!window || !window.location) {
    throw new Error('The downloadKeycard function is only callable within a browser.');
  }

  const {
    jsPDF,
    QRCode,
    userKeychain,
    backupKeychain,
    bitgoKeychain,
    passphrase,
    passcodeEncryptionCode,
    walletKeyID,
    backupKeyID,
    activationCode = Math.floor(Math.random() * 900000 + 100000).toString(),
  } = params;

  if (!jsPDF || typeof jsPDF !== 'function') {
    throw new Error('Please pass in a valid jsPDF instance');
  }

  if (!userKeychain || typeof userKeychain !== 'object') {
    throw new Error(`Wallet keychain must have a 'user' property`);
  }

  if (!backupKeychain || typeof backupKeychain !== 'object') {
    throw new Error('Backup keychain is required and must be an object');
  }

  if (!bitgoKeychain || typeof bitgoKeychain !== 'object') {
    throw new Error('Bitgo keychain is required and must be an object');
  }

  if (walletKeyID && typeof walletKeyID !== 'string') {
    throw new Error('walletKeyID must be a string');
  }

  if (backupKeyID && typeof backupKeyID !== 'string') {
    throw new Error('backupKeyID must be a string');
  }

  if (typeof activationCode !== 'string') {
    throw new Error('Activation Code must be a string');
  }

  if (activationCode.length !== 6) {
    throw new Error('Activation code must be six characters');
  }

  return {
    jsPDF,
    QRCode,
    userKeychain,
    backupKeychain,
    bitgoKeychain,
    passphrase,
    passcodeEncryptionCode,
    walletKeyID,
    backupKeyID,
    activationCode,
  };
}

export class Wallet implements IWallet {
  public readonly bitgo: BitGoBase;
  public readonly baseCoin: IBaseCoin;
  public _wallet: WalletData;
  private _defi?: DefiVault;
  private readonly tssUtils:
    | EcdsaUtils
    | EcdsaMPCv2Utils
    | EddsaUtils
    | EddsaMPCv2Utils
    | RedpallasMPCv2Utils
    | undefined;
  private readonly _permissions?: string[];
  /** Root keychain from passphrase preflight; consumed by getUserPrv to avoid a second GET. */
  private validatedSafeRootKeychain?: KeychainWithEncryptedPrv;

  constructor(bitgo: BitGoBase, baseCoin: IBaseCoin, walletData: any) {
    this.bitgo = bitgo;
    this.baseCoin = baseCoin;
    this._wallet = walletData;
    const userId = _.get(bitgo, '_user.id');
    if (_.isString(userId)) {
      const userDetails = _.find(walletData.users, { user: userId });
      this._permissions = _.get(userDetails, 'permissions');
    }
    if (baseCoin?.supportsTss() && this._wallet.multisigType === 'tss') {
      switch (baseCoin.getMPCAlgorithm()) {
        case 'ecdsa':
          if (walletData.multisigTypeVersion === 'MPCv2') {
            this.tssUtils = new EcdsaMPCv2Utils(bitgo, baseCoin, this);
          } else {
            this.tssUtils = new EcdsaUtils(bitgo, baseCoin, this);
          }
          break;
        case 'eddsa':
          if (walletData.multisigTypeVersion === 'MPCv2') {
            this.tssUtils = new EddsaMPCv2Utils(bitgo, baseCoin, this);
          } else {
            this.tssUtils = new EddsaUtils(bitgo, baseCoin, this);
          }
          break;
        case 'redpallas':
          // RedPallas (Zcash Orchard shielded pool) is MPCv2-only; there is no MPCv1 variant.
          this.tssUtils = new RedpallasMPCv2Utils(bitgo, baseCoin, this);
          break;
        default:
          this.tssUtils = undefined;
      }
    }
  }

  /**
   * Build a URL using this wallet's id which can be used for BitGo API operations
   * @param extra API specific string to append to the wallet id
   */
  url(extra = ''): string {
    return this.baseCoin.url('/wallet/' + this.id() + extra);
  }

  /**
   * Get this wallet's id
   */
  id(): string {
    return this._wallet.id;
  }

  /**
   * Get the number of approvals required for spending funds from this wallet
   */
  approvalsRequired(): number {
    return this._wallet.approvalsRequired;
  }

  /**
   * Get the current balance of this wallet
   */
  balance(): number {
    return this._wallet.balance;
  }

  /** @deprecated use codec instead: t.exact(BuildParams).encode(v) */
  prebuildWhitelistedParams(): string[] {
    return buildParamKeys;
  }

  /**
   * This is a strict sub-set of prebuildWhitelistedParams
   */
  prebuildConsolidateAccountParams(): string[] {
    return [
      'consolidateAddresses',
      'consolidationMode',
      'nftCollectionId',
      'nftId',
      'feeRate',
      'maxFeeRate',
      'memo',
      'validFromBlock',
      'validToBlock',
      'preview',
      'keepAlive',
      'apiVersion',
    ];
  }

  /**
   * Get the confirmed balance of this wallet
   */
  confirmedBalance(): number {
    return this._wallet.confirmedBalance;
  }

  /**
   * Get the spendable balance of this wallet
   */
  spendableBalance(): number {
    return this._wallet.spendableBalance;
  }

  /**
   * Get a string representation of the balance of this wallet
   *
   * This is useful when balances have the potential to overflow standard javascript numbers
   */
  balanceString(): string {
    return this._wallet.balanceString;
  }

  /**
   * Get a string representation of the confirmed balance of this wallet
   *
   * This is useful when balances have the potential to overflow standard javascript numbers
   */
  confirmedBalanceString(): string {
    return this._wallet.confirmedBalanceString;
  }

  /**
   * Get a string representation of the spendable balance of this wallet
   *
   * This is useful when balances have the potential to overflow standard javascript numbers
   */
  spendableBalanceString(): string {
    return this._wallet.spendableBalanceString;
  }

  /**
   * Get the coin identifier for the type of coin this wallet holds
   */
  coin(): string {
    return this._wallet.coin;
  }

  type(): WalletType {
    return this._wallet.type || 'hot';
  }

  multisigType(): 'onchain' | 'tss' {
    return this._wallet.multisigType;
  }

  multisigTypeVersion(): 'MPCv2' | undefined {
    return this._wallet.multisigTypeVersion;
  }

  /**
   * Public id of the parent safe, if this wallet was minted in one.
   * @experimental
   */
  safeId(): string | undefined {
    return this._wallet.safe;
  }

  subType(): SubWalletType | undefined {
    return this._wallet.subType;
  }

  /**
   * Get the label (name) for this wallet
   */
  public label(): string {
    return this._wallet.label;
  }

  public flags(): { name: string; value: string }[] {
    return this._wallet.walletFlags ?? [];
  }

  public flag(name: string): string | undefined {
    return this.flags().find((flag) => flag.name === name)?.value;
  }

  /**
   * Get the public object ids for the keychains on this wallet.
   */
  public keyIds(): string[] {
    return this._wallet.keys;
  }

  /**
   * Get a receive address for this wallet
   */
  public receiveAddress(): string | undefined {
    return this._wallet.receiveAddress?.address;
  }

  /**
   * Get the wallet id of the wallet that this wallet was migrated from.
   *
   * For example, if this is a BCH wallet that was created from a BTC wallet,
   * the BCH wallet migrated from field would have the BTC wallet id.
   */
  public migratedFrom(): string | undefined {
    return this._wallet.migratedFrom;
  }

  /**
   * Return the token flush thresholds for this wallet
   * @return {*|Object} pairs of { [tokenName]: thresholds } base units
   */
  tokenFlushThresholds(): any {
    if (this.baseCoin.getFamily() !== 'eth') {
      throw new Error('not supported for this wallet');
    }
    return this._wallet.coinSpecific.tokenFlushThresholds;
  }

  /**
   * Get wallet properties which are specific to certain coin implementations
   */
  coinSpecific(): WalletCoinSpecific | undefined {
    return this._wallet.coinSpecific;
  }

  /**
   * Get all pending approvals on this wallet
   */
  pendingApprovals(): IPendingApproval[] {
    return this._wallet.pendingApprovals.map((currentApproval) => {
      return new PendingApproval(this.bitgo, this.baseCoin, currentApproval, this);
    });
  }

  /**
   * Refresh the wallet object by syncing with the back-end
   * @param params
   * @returns {Wallet}
   */
  async refresh(params: Record<string, never> = {}): Promise<Wallet> {
    this._wallet = await this.bitgo.get(this.url()).result();
    return this;
  }

  /**
   * List the transactions for a given wallet
   * @param params
   * @returns {*}
   */
  async transactions(params: PaginationOptions = {}): Promise<any> {
    const query: PaginationOptions = {};

    if (params.prevId) {
      if (!_.isString(params.prevId)) {
        throw new Error('invalid prevId argument, expecting string');
      }
      query.prevId = params.prevId;
    }

    if (params.limit) {
      if (!_.isNumber(params.limit)) {
        throw new Error('invalid limit argument, expecting number');
      }
      query.limit = params.limit;
    }

    return await this.bitgo
      .get(this.baseCoin.url('/wallet/' + this._wallet.id + '/tx'))
      .query(query)
      .result();
  }

  /**
   * List potentially stuck transactions for this wallet.
   * Age thresholds are opt-in; when both are supplied, the API uses OR semantics.
   */
  async getPotentialStuckTxs(params: GetPotentialStuckTxsOptions = {}): Promise<GetPotentialStuckTxsResult[]> {
    const query: GetPotentialStuckTxsOptions = {};
    if (params.minUnconfirmedMinutes !== undefined) query.minUnconfirmedMinutes = params.minUnconfirmedMinutes;
    if (params.minUnconfirmedBlocks !== undefined) query.minUnconfirmedBlocks = params.minUnconfirmedBlocks;
    if (params.expandSendTransferMetadata !== undefined) {
      query.expandSendTransferMetadata = params.expandSendTransferMetadata;
    }
    if (params.txid !== undefined) query.txid = params.txid;

    return this.bitgo
      .get(this.baseCoin.url('/wallet/' + this._wallet.id + '/potentialStuckTxs'))
      .query(query)
      .result();
  }

  /**
   * Return a list of nft tokens for this wallet. Will always return undefined if the wallet
   * was not initialized with the allTokens flag.
   *
   * @returns {NftBalance[] | undefined}
   */
  nftBalances(): NftBalance[] | undefined {
    if (this._wallet.nfts) {
      return Object.values(this._wallet.nfts).map((nftData) => nftData);
    }
    return undefined;
  }

  /**
   * Return a list of unsupported nft tokens for this wallet. Will always return undefined if the wallet
   * was not initialized with the allTokens flag.
   *
   * @returns {NftBalance[] | undefined}
   */
  unsupportedNftBalances(): NftBalance[] | undefined {
    if (this._wallet.unsupportedNfts) {
      return Object.values(this._wallet.unsupportedNfts).map((nftData) => nftData);
    }
    return undefined;
  }

  /**
   * Returns a list of the wallets nft & unsupported nfts.
   *
   * @returns {NftBalance[]}
   */
  async getNftBalances(): Promise<NftBalance[]> {
    const walletData: Partial<WalletData> = await this.bitgo.get(this.url()).query({ allTokens: true }).result();

    const supportedNfts = walletData?.nfts ? Object.values(walletData.nfts).map((balance) => balance) : [];

    const unsupportedNfts = walletData?.unsupportedNfts
      ? Object.values(walletData.unsupportedNfts).map((balance) => balance)
      : [];
    return [...supportedNfts, ...unsupportedNfts];
  }

  /**
   * List the transactions for a given wallet
   * @param params
   *  - txHash the transaction hash to search for
   * @returns {*}
   */
  async getTransaction(params: GetTransactionOptions = {}): Promise<any> {
    common.validateParams(params, ['txHash'], []);

    const paginatedOptions: PaginationOptions = {};
    if (!_.isUndefined(params.prevId)) {
      if (!_.isString(params.prevId)) {
        throw new Error('invalid prevId argument, expecting string');
      }
      paginatedOptions.prevId = params.prevId;
    }

    if (!_.isUndefined(params.limit)) {
      if (!_.isInteger(params.limit) || params.limit < 1) {
        throw new Error('invalid limit argument, expecting positive integer');
      }
      paginatedOptions.limit = params.limit;
    }

    const query = paginatedOptions;
    if (params.includeRbf) {
      query['includeRbf'] = params.includeRbf;
    }

    return await this.bitgo
      .get(this.url('/tx/' + params.txHash))
      .query(query)
      .result();
  }

  /**
   * List the transfers for a given wallet
   * @param params
   * @returns {*}
   */
  async transfers(params: TransfersOptions = {}): Promise<any> {
    const query: TransfersOptions = {};
    if (params.prevId) {
      if (!_.isString(params.prevId)) {
        throw new Error('invalid prevId argument, expecting string');
      }
      query.prevId = params.prevId;
    }

    if (params.limit) {
      if (!_.isNumber(params.limit)) {
        throw new Error('invalid limit argument, expecting number');
      }
      query.limit = params.limit;
    }

    if (params.allTokens) {
      if (!_.isBoolean(params.allTokens)) {
        throw new Error('invalid allTokens argument, expecting boolean');
      }
      query.allTokens = params.allTokens;
    }

    if (params.searchLabel) {
      if (!_.isString(params.searchLabel)) {
        throw new Error('invalid searchLabel argument, expecting string');
      }
      query.searchLabel = params.searchLabel;
    }

    if (params.address) {
      if (!_.isArray(params.address) && !_.isString(params.address)) {
        throw new Error('invalid address argument, expecting string or array');
      }
      if (_.isArray(params.address)) {
        params.address.forEach((address) => {
          if (!_.isString(address)) {
            throw new Error('invalid address argument, expecting array of address strings');
          }
        });
      }
      query.address = params.address;
    }

    if (params.dateGte) {
      if (!_.isString(params.dateGte)) {
        throw new Error('invalid dateGte argument, expecting string');
      }
      query.dateGte = params.dateGte;
    }

    if (params.dateLt) {
      if (!_.isString(params.dateLt)) {
        throw new Error('invalid dateLt argument, expecting string');
      }
      query.dateLt = params.dateLt;
    }

    if (!_.isNil(params.valueGte)) {
      if (!_.isNumber(params.valueGte)) {
        throw new Error('invalid valueGte argument, expecting number');
      }
      query.valueGte = params.valueGte;
    }

    if (!_.isNil(params.valueLt)) {
      if (!_.isNumber(params.valueLt)) {
        throw new Error('invalid valueLt argument, expecting number');
      }
      query.valueLt = params.valueLt;
    }

    if (!_.isNil(params.includeHex)) {
      if (!_.isBoolean(params.includeHex)) {
        throw new Error('invalid includeHex argument, expecting boolean');
      }
      query.includeHex = params.includeHex;
    }

    if (!_.isNil(params.state)) {
      if (!Array.isArray(params.state) && !_.isString(params.state)) {
        throw new Error('invalid state argument, expecting string or array');
      }

      if (Array.isArray(params.state)) {
        params.state.forEach((state) => {
          if (!_.isString(state)) {
            throw new Error('invalid state argument, expecting array of state strings');
          }
        });
      }
      query.state = params.state;
    }

    if (!_.isNil(params.type)) {
      if (!_.isString(params.type)) {
        throw new Error('invalid type argument, expecting string');
      }
      query.type = params.type;
    }

    if (!_.isNil(params.decorateUtxoSpecificFields)) {
      if (!_.isBoolean(params.decorateUtxoSpecificFields)) {
        throw new Error('invalid includeHex argument, expecting boolean');
      }
      query.decorateUtxoSpecificFields = params.decorateUtxoSpecificFields;
    }

    return await this.bitgo.get(this.url('/transfer')).query(query).result();
  }

  /**
   * Get transfers on this wallet
   * @param params
   */
  async getTransfer(params: GetTransferOptions = {}): Promise<any> {
    common.validateParams(params, ['id'], []);
    return await this.bitgo.get(this.url('/transfer/' + params.id)).result();
  }

  /**
   * Get a transaction by sequence id for a given wallet
   * @param params
   */
  async transferBySequenceId(params: TransferBySequenceIdOptions = {}): Promise<any> {
    common.validateParams(params, ['sequenceId'], []);
    return await this.bitgo.get(this.url('/transfer/sequenceId/' + params.sequenceId)).result();
  }

  /**
   * Get the maximum amount you can spend in a single transaction
   *
   * @param {Object} params - parameters object
   * @param {Number} params.limit - maximum number of selectable unspents
   * @param {Number | String} params.minValue - the minimum value of unspents to use in satoshis
   * @param {Number | String} params.maxValue - the maximum value of unspents to use in satoshis
   * @param {Number} params.minHeight - the minimum height of unspents on the block chain to use
   * @param {Number} params.minConfirms - all selected unspents will have at least this many confirmations
   * @param {Boolean} params.enforceMinConfirmsForChange - Enforces minConfirms on change inputs
   * @param {Number} params.feeRate - fee rate to use in calculation of maximum spendable in satoshis/kB
   * @param {Number} params.maxFeeRate - upper limit for feeRate in satoshis/kB
   * @param {String} params.recipientAddress - recipient addresses for a more accurate calculation of the maximum available to send
   * @returns {{maximumSpendable: Number, coin: String}}
   * NOTE : feeTxConfirmTarget omitted on purpose because gauging the maximum spendable amount with dynamic fees does not make sense
   */
  async maximumSpendable(params: MaximumSpendableOptions = {}): Promise<MaximumSpendable> {
    const filteredParams = _.pick(params, [
      'enforceMinConfirmsForChange',
      'feeRate',
      'limit',
      'maxFeeRate',
      'maxValue',
      'minConfirms',
      'minHeight',
      'minValue',
      'plainTarget',
      'recipientAddress',
      'target',
    ]);

    return await this.bitgo.get(this.url('/maximumSpendable')).query(filteredParams).result();
  }

  /**
   * List the unspents for a given wallet
   * @param params
   * @returns {*}
   */
  async unspents(params: UnspentsOptions = {}): Promise<any> {
    const query = _.pick(params, [
      'chains',
      'limit',
      'maxValue',
      'minConfirms',
      'minHeight',
      'minValue',
      'prevId',
      'segwit',
      'target',
      'unspentIds',
    ]);

    return this.bitgo.get(this.url('/unspents')).query(query).result();
  }

  /**
   * Consolidate or fanout unspents on a wallet
   *
   * @param {String} routeName - either `consolidate` or `fanout`
   *
   * @param {Object} params - parameters object
   *
   * Wallet parameters:
   * @param {String} params.walletPassphrase - the users wallet passphrase
   * @param {String} params.xprv - the private key in string form if the walletPassphrase is not available
   *
   * Fee parameters:
   * @param {Number} params.feeRate - The fee rate to use for the consolidation in satoshis/kB
   * @param {Number} params.maxFeeRate - upper limit for feeRate in satoshis/kB
   * @param {Number} params.maxFeePercentage - the maximum relative portion that you're willing to spend towards fees
   * @param {Number} params.feeTxConfirmTarget - estimate the fees to aim for first confirmation with this number of blocks
   *
   * Input parameters:
   * @param {Number | String} params.minValue - the minimum value of unspents to use in satoshis
   * @param {Number | String} params.maxValue - the maximum value of unspents to use in satoshis
   * @param {Number} params.minHeight - the minimum height of unspents on the block chain to use
   * @param {Number} params.minConfirms - all selected unspents will have at least this many confirmations
   * @param {Boolean} params.enforceMinConfirmsForChange - if true, minConfirms also applies to change outputs
   * @param {Number} params.limit                for routeName === 'consolidate'
   *                 params.maxNumInputsToUse    for routeName === 'fanout'
   *                  - maximum number of unspents you want to use in the transaction
   * Output parameters:
   * @param {Number} params.numUnspentsToMake - the number of new unspents to make
   * @param {Boolean} params.bulk - if set to True, this enables the consolidation of large number of unspents by creating multiple transactions,
   *                                with each transaction composed of 200 unspents, except for the last transaction which may have fewer unspents.
   */
  private async manageUnspents(
    routeName: ManageUnspents,
    params: ConsolidateUnspentsOptions | FanoutUnspentsOptions = {},
    option = ManageUnspentsOptions.BUILD_SIGN_SEND
  ): Promise<unknown> {
    if (this._wallet.type === 'custodial' && routeName === 'consolidate') {
      return this.initiateTransaction({ ...params, type: 'consolidate' });
    } else if (this._wallet.type === 'custodial' && routeName === 'fanout') {
      return this.initiateTransaction({ ...params, type: 'fanout' });
    }

    common.validateParams(params, [], ['walletPassphrase', 'xprv']);

    const reqId = new RequestTracer();
    const fanoutInputFormat = params.maxNumInputsToUse ? 'maxNumInputsToUse' : 'unspents';
    const filteredParams = _.pick(params, [
      'feeRate',
      'maxFeeRate',
      'maxFeePercentage',
      'feeTxConfirmTarget',

      'minValue',
      'maxValue',
      'minHeight',
      'minConfirms',
      'enforceMinConfirmsForChange',
      'targetAddress',
      'txFormat',
      'bulk',

      routeName === 'consolidate' ? 'limit' : fanoutInputFormat,
      'numUnspentsToMake',
    ]);
    this.bitgo.setRequestTracer(reqId);

    const buildResponse: TransactionPrebuild | TransactionPrebuild[] = await this.bitgo
      .post(this.url(`/${routeName}Unspents`))
      .send(filteredParams)
      .result();

    if (option === ManageUnspentsOptions.BUILD_ONLY) {
      return buildResponse;
    }

    const keychains = (await this.baseCoin
      .keychains()
      .getKeysForSigning({ wallet: this, reqId })) as unknown as Keychain[];

    // Validate that the platform-built transaction matches user parameters
    const txPrebuilds = Array.isArray(buildResponse) ? buildResponse : [buildResponse];
    await Promise.all(
      txPrebuilds.map((txPrebuild) =>
        this.baseCoin.verifyTransaction({
          txParams: params,
          txPrebuild,
          wallet: this,
          verification: {
            ...(params.verification ?? {}),
            keychains: {
              user: keychains[0],
              backup: keychains[1],
              bitgo: keychains[2],
            },
          },
          reqId,
        })
      )
    );

    const transactionParams = {
      ...params,
      keychain: keychains[0],
      pubs: keychains.map((k) => {
        assert(k.pub);
        return k.pub;
      }),
      // Building PSBTs with the bulk flag does not include the previous transaction for non-segwit inputs.
      // Manually override the signing and validating to not fail.
      allowNonSegwitSigningWithoutPrevTx: !!params.bulk,
    };

    const selectParams = _.pick(params, ['comment', 'otp', 'bulk']);

    const response = await Promise.all(
      txPrebuilds.map(async (txPrebuild) => {
        const signedTransaction = await this.signTransaction({
          ...transactionParams,
          txPrebuild,
        });
        const finalTxParams = _.extend({}, signedTransaction, selectParams, {
          type: routeName,
        });
        this.bitgo.setRequestTracer(reqId);
        return this.sendTransaction(finalTxParams, reqId);
      })
    );

    return Array.isArray(buildResponse) ? response : response[0];
  }

  /**
   * Manage the unspent reservations on the wallet
   *
   * @param params.create - create a new reservation
   * @param params.modify - modify an existing reservation
   * @param params.delete - delete an existing reservation
   */
  async manageUnspentReservations(params: ManageUnspentReservationOptions): Promise<{
    unspents: {
      id: string;
      walletId: string;
      expireTime: string;
      userId?: string;
    }[];
  }> {
    const filteredParams = _.pick(params, ['create', 'modify', 'delete']);
    this.bitgo.setRequestTracer(new RequestTracer());
    // The URL cannot contain the coinName, so we remove it from the URL
    const url = this.url(`/reservedunspents`).replace(`/${this.baseCoin.getChain()}`, '');
    if (filteredParams.create) {
      const filteredCreateParams = _.pick(params.create, ['unspentIds', 'expireTime']);
      return this.bitgo.post(url).send(filteredCreateParams).result();
    } else if (filteredParams.modify) {
      const filteredModifyParams = _.pick(params.modify, ['unspentIds', 'changes']);
      return this.bitgo.put(url).send(filteredModifyParams).result();
    } else if (filteredParams.delete) {
      const filteredDeleteParams = _.pick(params.delete, ['id']);
      return this.bitgo.del(url).query(filteredDeleteParams).result();
    } else {
      throw new Error('Did not detect a creation, modification, or deletion request.');
    }
  }

  /**
   * Consolidate unspents on a wallet
   *
   * @param {Object} params - parameters object
   * @param {String} params.walletPassphrase - the users wallet passphrase
   * @param {String} params.xprv - the private key in string form if the walletPassphrase is not available
   * @param {Number} params.feeRate - The fee rate to use for the consolidation in satoshis/kB
   * @param {Number} params.maxFeeRate - upper limit for feeRate in satoshis/kB
   * @param {Number} params.maxFeePercentage - the maximum relative portion that you're willing to spend towards fees
   * @param {Number} params.feeTxConfirmTarget - estimate the fees to aim for first confirmation with this number of blocks
   * @param {Number | String} params.minValue - the minimum value of unspents to use in satoshis
   * @param {Number | String} params.maxValue - the maximum value of unspents to use in satoshis
   * @param {Number} params.minHeight - the minimum height of unspents on the block chain to use
   * @param {Number} params.minConfirms - all selected unspents will have at least this many confirmations
   * @param {Boolean} params.enforceMinConfirmsForChange - if true, minConfirms also applies to change outputs
   * @param {Number} params.limit                for routeName === 'consolidate'
   *                 params.maxNumInputsToUse    for routeName === 'fanout'
   *                  - maximum number of unspents you want to use in the transaction
   * @param {Number} params.numUnspentsToMake - the number of new unspents to make. It is not applicable for if bulk consolidate.
   * @param {Boolean} params.bulk - if set to True, this enables the consolidation of large number of unspents by creating multiple transactions,
   *                                with each transaction composed of 200 unspents, except for the last transaction which may have fewer unspents.
   */
  async consolidateUnspents(
    params: ConsolidateUnspentsOptions = {},
    option = ManageUnspentsOptions.BUILD_SIGN_SEND
  ): Promise<unknown> {
    return this.manageUnspents('consolidate', params, option);
  }

  /**
   * Fanout unspents on a wallet
   *
   * @param {Object} params - parameters object
   * @param {String} params.walletPassphrase - the users wallet passphrase
   * @param {String} params.xprv - the private key in string form if the walletPassphrase is not available
   * @param {Number | String} params.minValue - the minimum value of unspents to use
   * @param {Number | String} params.maxValue - the maximum value of unspents to use
   * @param {Number} params.minHeight - the minimum height of unspents on the block chain to use
   * @param {Number} params.minConfirms - all selected unspents will have at least this many confirmations
   * @param {Number} params.maxFeePercentage - the maximum proportion of an unspent you are willing to lose to fees
   * @param {Number} params.feeTxConfirmTarget - estimate the fees to aim for first confirmation with this number of blocks
   * @param {Number} params.feeRate - The desired fee rate for the transaction in satoshis/kB
   * @param {Number} params.maxFeeRate - The max limit for a fee rate in satoshis/kB
   * @param {Number} params.maxNumInputsToUse - the number of unspents you want to use in the transaction
   * @param {Number} params.numUnspentsToMake - the number of new unspents to make
   *
   * @param {ManageUnspentsOptions} option - flag to toggle build and send or build only
   */
  async fanoutUnspents(
    params: FanoutUnspentsOptions = {},
    option = ManageUnspentsOptions.BUILD_SIGN_SEND
  ): Promise<unknown> {
    return this.manageUnspents('fanout', params, option);
  }

  /**
   * Set the token flush thresholds for the wallet. Updates the wallet.
   * Tokens will only be flushed from forwarder contracts if the balance is greater than the threshold defined here.
   * @param thresholds {Object} - pairs of { [tokenName]: threshold } (base units)
   */
  async updateTokenFlushThresholds(thresholds: any = {}): Promise<any> {
    if (this.baseCoin.getFamily() !== 'eth') {
      throw new Error('not supported for this wallet');
    }

    this._wallet = await this.bitgo
      .put(this.url())
      .send({
        tokenFlushThresholds: thresholds,
      })
      .result();
  }
  /**
      * Updates the wallet. Sets flags for deployForwardersManually and flushForwardersManually of the wallet.
      * @param forwarderFlags {Object} - {
        "coinSpecific": {
          [coinName]: {
            "deployForwardersManually": {Boolean},
            "flushForwardersManually": {Boolean}
          }
        }
      }
      */
  async updateForwarders(forwarderFlags: any = {}): Promise<any> {
    if (this.baseCoin.getFamily() !== 'eth') {
      throw new Error('not supported for this wallet');
    }
    this._wallet = await this.bitgo.put(this.url()).send(forwarderFlags).result();
  }

  /**
   * To manually deploy an ETH address
   *
   * @param {Object} params - parameters object
   * @param {String} [params.address] - addressId
   * @param {String} [params.id] - addressId could be received also as id
   * @returns {Object} Http response
   */
  async deployForwarders(params: DeployForwardersOptions): Promise<any> {
    if (_.isUndefined(params.address) && _.isUndefined(params.id)) {
      throw new Error('address or id of address required');
    }
    let query;
    if (params.address) {
      query = params.address;
    } else {
      query = params.id;
    }
    const url = this.url(`/address/${encodeURIComponent(query)}/deployment`);
    this._wallet = await this.bitgo.post(url).send(params).result();
    return this._wallet;
  }

  /**
   * To manually forward tokens from an ETH or CELO address
   *
   * @param {Object} params - parameters object
   * @param {String} params.tokenName - Name of token that needs to be forwarded from the address
   * @param {String} [params.address] -
   * @param {String} [params.address] - addressId
   * @param {String} [params.id] - addressId could be received also as id
   * @param {String} [params.gasPrice] - Explicit gas price to use when forwarding token from the forwarder contract (ETH and Celo only). If not given, defaults to the current estimated network gas price.
   * @param {String} [params.eip1559] - Specify eip1559 fee parameters in token forwarding transaction.
   * @returns {Object} Http response
   */
  async flushForwarderToken(params: FlushForwarderTokenOptions): Promise<any> {
    if (_.isUndefined(params.address) && _.isUndefined(params.id)) {
      throw new Error('address or id of address required');
    }
    let query;
    if (params.address) {
      query = params.address;
    } else {
      query = params.id;
    }
    const url = this.url(`/address/${encodeURIComponent(query)}/tokenforward`);
    this._wallet = await this.bitgo.post(url).send(params).result();
    return this._wallet;
  }

  /**
   * Sweep funds for a wallet
   *
   * @param {Object} params - parameters object
   * @param {String} params.address - The address to send all the funds in the wallet to
   * @param {String} params.walletPassphrase - the users wallet passphrase
   * @param {String} params.xprv - the private key in string form if the walletPassphrase is not available
   * @param {String} params.otp - Two factor auth code to enable sending the transaction
   * @param {Number} params.feeTxConfirmTarget - Estimate the fees to aim for first confirmation within this number of blocks
   * @param {Number} params.feeRate - The desired fee rate for the transaction in satoshis/kB
   * @param {Number} [params.maxFeeRate] - upper limit for feeRate in satoshis/kB
   * @param {Boolean} [params.allowPartialSweep] - allows sweeping 200 unspents when the wallet has more than that
   * @returns txHex {String} the txHex of the signed transaction
   */
  async sweep(params: SweepOptions = {}): Promise<any> {
    params = params || {};
    common.validateParams(params, ['address'], ['walletPassphrase', 'xprv', 'otp']);

    // The sweep API endpoint is only available to utxo-based coins

    if (!this.baseCoin.sweepWithSendMany()) {
      if (this.confirmedBalanceString() !== this.balanceString()) {
        throw new Error(
          'cannot sweep when unconfirmed funds exist on the wallet, please wait until all inbound transactions confirm'
        );
      }
      const value = await this.bitgo.get(this.url('/maximumSpendable')).result();
      const maximumSpendable = new BigNumber(value.maximumSpendable);
      if (value === undefined || maximumSpendable.isZero()) {
        throw new Error('no funds to sweep');
      }

      const sendManyParams: SendManyOptions = {
        ...params,
        recipients: [
          {
            address: params.address || '', // Ensure address is always a string
            amount: maximumSpendable.toString(),
          },
        ],
      };

      return this.sendMany(sendManyParams);
    }
    // the following flow works for all UTXO coins

    const reqId = new RequestTracer();
    const filteredParams = _.pick(params, [
      'address',
      'feeRate',
      'maxFeeRate',
      'feeTxConfirmTarget',
      'allowPartialSweep',
      'txFormat',
    ]);
    this.bitgo.setRequestTracer(reqId);
    const response = await this.bitgo.post(this.url('/sweepWallet')).send(filteredParams).result();

    const keychains: Keychain[] = await this.baseCoin.keychains().getKeysForSigning({ wallet: this, reqId });
    const pubs = keychains.map((keychain) => {
      assert(keychain.pub);
      return keychain.pub;
    });

    // Explaining the prebuild requires the wallet pub triple: the /sweepWallet response
    // does not include pubs and change outputs are classified against the wallet keys.
    const transaction = await this.baseCoin.explainTransaction({ ...response, pubs });
    if (transaction?.outputs.length) {
      const invalidOutputAddress = transaction.outputs.find((output) => output.address !== params.address);
      if (invalidOutputAddress) {
        throw new Error(`invalid sweep destination ${invalidOutputAddress.address}, specified ${params.address}`);
      }
    } else {
      throw new Error('invalid transaction, no destination address');
    }
    const transactionParams = {
      ...params,
      txPrebuild: response,
      pubs,
      keychain: keychains[0],
      userKeychain: keychains[0],
      backupKeychain: keychains.length > 1 ? keychains[1] : null,
      bitgoKeychain: keychains.length > 2 ? keychains[2] : null,
      prv: params.xprv,
    };
    const signedTransaction = await this.signTransaction(transactionParams);

    const selectParams = _.pick(params, ['otp']);
    const finalTxParams = _.extend({}, signedTransaction, selectParams);
    this.bitgo.setRequestTracer(reqId);
    return this.sendTransaction(finalTxParams, reqId);
  }

  /**
   * Freeze a given wallet
   * @param params
   * @returns {*}
   */
  async freeze(params: FreezeOptions = {}): Promise<any> {
    common.validateParams(params, [], []);

    if (params.duration) {
      if (!_.isNumber(params.duration)) {
        throw new Error('invalid duration: should be number of seconds');
      }
    }

    return await this.bitgo.post(this.url('/freeze')).send(params).result();
  }

  /**
   * Update comment of a transfer
   * @param params
   * @returns {*}
   */
  async transferComment(params: TransferCommentOptions = {}): Promise<any> {
    common.validateParams(params, ['id'], ['comment']);

    return await this.bitgo
      .post(this.baseCoin.url('/wallet/' + this._wallet.id + '/transfer/' + params.id + '/comment'))
      .send(params)
      .result();
  }

  /**
   * List the addresses for a given wallet
   * @param params
   * @returns {*}
   */
  async addresses(params: AddressesOptions = {}): Promise<AddressQueryResult> {
    common.validateParams(params, [], []);

    const query: AddressesOptions = {};

    if (params.mine) {
      query.mine = !!params.mine;
    }

    if (!_.isUndefined(params.prevId)) {
      if (!_.isString(params.prevId)) {
        throw new Error('invalid prevId argument, expecting string');
      }
      query.prevId = params.prevId;
    }

    if (params.sort) {
      if (!_.isNumber(params.sort)) {
        throw new Error('invalid sort argument, expecting number');
      }
      query.sort = params.sort;
    }

    if (params.limit) {
      if (!_.isNumber(params.limit)) {
        throw new Error('invalid limit argument, expecting number');
      }
      query.limit = params.limit;
    }

    if (params.labelContains) {
      if (!_.isString(params.labelContains)) {
        throw new Error('invalid labelContains argument, expecting string');
      }
      query.labelContains = params.labelContains;
    }

    if (!_.isUndefined(params.segwit)) {
      if (!_.isBoolean(params.segwit)) {
        throw new Error('invalid segwit argument, expecting boolean');
      }
      query.segwit = params.segwit;
    }

    if (!_.isUndefined(params.chains)) {
      if (!_.isArray(params.chains)) {
        throw new Error('invalid chains argument, expecting array of numbers');
      }
      query.chains = params.chains;
    }

    if (!_.isNil(params.includeBalances)) {
      if (!_.isBoolean(params.includeBalances)) {
        throw new Error('invalid includeBalances argument, expecting boolean');
      }
      query.includeBalances = params.includeBalances;
    }

    if (!_.isNil(params.includeTokens)) {
      if (!_.isBoolean(params.includeTokens)) {
        throw new Error('invalid includeTokens argument, expecting boolean');
      }
      query.includeTokens = params.includeTokens;
    }

    if (!_.isNil(params.includeTotalAddressCount)) {
      if (!_.isBoolean(params.includeTotalAddressCount)) {
        throw new Error('invalid includeTotalAddressCount argument, expecting boolean');
      }
      query.includeTotalAddressCount = params.includeTotalAddressCount;
    }

    if (params.returnBalancesForToken) {
      if (!_.isString(params.returnBalancesForToken)) {
        throw new Error('invalid returnBalancesForToken argument, expecting string');
      }
      query.returnBalancesForToken = params.returnBalancesForToken;
    }

    if (!_.isNil(params.pendingDeployment)) {
      if (!_.isBoolean(params.pendingDeployment)) {
        throw new Error('invalid pendingDeployment argument, expecting boolean');
      }
      query.pendingDeployment = params.pendingDeployment;
    }

    return this.bitgo
      .get(this.baseCoin.url('/wallet/' + this._wallet.id + '/addresses'))
      .query(query)
      .result();
  }

  /**
   * List the addresses sorted by balance for a given wallet
   * @param params
   * @returns {*}
   */
  async addressesByBalance(params: AddressesByBalanceOptions): Promise<any> {
    const query: AddressesByBalanceOptions = {
      token: params.token,
      nftCollectionId: params.nftCollectionId,
      nftId: params.nftId,
    };
    query.sort = params.sort ?? -1;
    query.page = params.page ?? 1;
    query.limit = params.limit ?? 500;

    if (!_.isNumber(query.sort)) {
      throw new Error('invalid sort argument, expecting number');
    }
    if (!_.isNumber(query.page)) {
      throw new Error('invalid page argument, expecting number');
    }
    if (!_.isNumber(query.limit)) {
      throw new Error('invalid limit argument, expecting number');
    }
    if (query.limit < 1 || query.limit > 500) {
      throw new Error('limit argument must be between 1 and 500');
    }

    // Assert that either both nftCollectionId and nftId are provided or neither are provided
    const hasNftCollectionId = !_.isUndefined(query.nftCollectionId);
    const hasNftId = !_.isUndefined(query.nftId);
    if (hasNftCollectionId !== hasNftId) {
      throw new Error('nftCollectionId and nftId must both be provided or both be omitted');
    }

    return this.bitgo
      .get(this.baseCoin.url('/wallet/' + this._wallet.id + '/addresses/balances'))
      .query(query)
      .result();
  }

  /**
   * Get a single wallet address by its id
   * @param params
   * @returns {*}
   */
  async getAddress(params: GetAddressOptions = {}): Promise<any> {
    common.validateParams(params, [], ['address', 'id']);
    let query;
    if (_.isUndefined(params.address) && _.isUndefined(params.id)) {
      throw new Error('address or id of address required');
    }
    if (params.address) {
      query = params.address;
    } else {
      query = params.id;
    }

    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }

    return this.bitgo
      .get(this.baseCoin.url(`/wallet/${this._wallet.id}/address/${encodeURIComponent(query)}`))
      .result();
  }

  /**
   * Create one or more new address(es) for use with this wallet.
   *
   * If the `count` field is defined and greater than 1, an object with a single
   * array property named `addresses` containing `count` address objects
   * will be returned. Otherwise, a single address object is returned.
   *
   * @param params
   * @param {Number} params.chain on which the new address should be created
   * @param {(Number|String)} params.gasPrice gas price for new address creation, if applicable
   * @param {String} params.label label for the new address(es)
   * @param {Number} params.count=1 number of new addresses which should be created (maximum 250)
   * @param {Number} params.forwarderVersion The version of address to create, if applicable
   * @param {Boolean} params.lowPriority Ethereum-specific param to create address using low priority fee address
   * @param {String} params.baseAddress base address of the wallet(optional parameter)
   * @param {Boolean} params.allowSkipVerifyAddress When set to false, it throws error if address verification is skipped for any reason. Default is true.
   * @param {String} params.onToken mandatory in case of the OFC wallet, the name of token to create address for
   * Address verification can be skipped when forwarderVersion is 0 and pendingChainInitialization is true OR
   * if 'coinSpecific' is not part of the response from api call to create address
   */
  async createAddress(params: CreateAddressOptions = {}): Promise<any> {
    const addressParams: CreateAddressOptions = {};
    const reqId = new RequestTracer();

    const {
      chain,
      gasPrice,
      label,
      lowPriority,
      forwarderVersion,
      format,
      count = 1,
      baseAddress,
      allowSkipVerifyAddress = true,
      onToken,
      evmKeyRingReferenceAddress,
    } = params;

    if (!_.isUndefined(chain)) {
      if (!_.isInteger(chain)) {
        throw new Error('chain has to be an integer');
      }
      addressParams.chain = chain;
    }

    if (!_.isUndefined(gasPrice)) {
      if (!_.isInteger(gasPrice) && (isNaN(Number(gasPrice)) || !_.isString(gasPrice))) {
        throw new Error('gasPrice has to be an integer or numeric string');
      }
      addressParams.gasPrice = gasPrice;
    }

    if (!_.isUndefined(forwarderVersion)) {
      if (!_.isInteger(forwarderVersion) || forwarderVersion < 0 || forwarderVersion > 5) {
        throw new Error('forwarderVersion has to be an integer 0, 1, 2, 3, 4 or 5');
      }
      addressParams.forwarderVersion = forwarderVersion;
    }

    if (!_.isUndefined(label)) {
      if (!_.isString(label)) {
        throw new Error('label has to be a string');
      }
      addressParams.label = label;
    }

    if (!_.isUndefined(baseAddress)) {
      if (!_.isString(baseAddress)) {
        throw new Error('baseAddress has to be a string');
      }
    }

    if (!_.isUndefined(allowSkipVerifyAddress)) {
      if (!_.isBoolean(allowSkipVerifyAddress)) {
        throw new Error('allowSkipVerifyAddress has to be a boolean');
      }
    }

    if (!_.isInteger(count) || count <= 0 || count > 250) {
      throw new Error('count has to be a number between 1 and 250');
    }

    if (!_.isUndefined(lowPriority)) {
      if (!_.isBoolean(lowPriority)) {
        throw new Error('lowPriority has to be a boolean');
      }
      addressParams.lowPriority = lowPriority;
    }

    if (!_.isUndefined(format)) {
      if (!_.isString(format)) {
        throw new Error('format has to be a string');
      }
      addressParams.format = format;
    }

    if (this.baseCoin.getFamily() === 'ofc') {
      if (!_.isUndefined(onToken)) {
        if (!_.isString(onToken)) {
          throw new Error('onToken has to be a string');
        }
        addressParams.onToken = onToken;
      } else {
        throw new Error('onToken is a mandatory parameter for OFC wallets');
      }
      if (!_.isString(onToken)) {
        throw new Error('onToken has to be a string');
      }
    }

    if (!_.isUndefined(evmKeyRingReferenceAddress)) {
      if (!_.isString(evmKeyRingReferenceAddress)) {
        throw new Error('evmKeyRingReferenceAddress has to be a string');
      }
      if (!this.baseCoin.isEVM()) {
        throw new Error('evmKeyRingReferenceAddress is only supported for EVM chains');
      }
      if (!this.baseCoin.isValidAddress(evmKeyRingReferenceAddress)) {
        throw new Error('evmKeyRingReferenceAddress must be a valid address');
      }
      addressParams.evmKeyRingReferenceAddress = evmKeyRingReferenceAddress;
    }

    // OFC coins skip address verification (isWalletAddress throws MethodNotImplementedError),
    // so fetching keychains is unnecessary and can fail for server-managed keys.
    const keychains =
      this.baseCoin.getFamily() === 'ofc'
        ? []
        : await Promise.all(this._wallet.keys.map((k) => this.baseCoin.keychains().get({ id: k, reqId })));
    const rootAddress = _.get(this._wallet, 'receiveAddress.address');

    const newAddresses = _.times(count, async () => {
      this.bitgo.setRequestTracer(reqId);
      const newAddress = (await this.bitgo
        .post(this.baseCoin.url('/wallet/' + this._wallet.id + '/address'))
        .send(addressParams)
        .result()) as any;

      newAddress.keychains = keychains;
      newAddress.baseAddress = baseAddress ?? _.get(this._wallet, 'coinSpecific.baseAddress');
      newAddress.format = addressParams.format;

      const verificationData: VerifyAddressOptions = _.merge({}, newAddress, {
        rootAddress,
        walletVersion: _.get(this._wallet, 'coinSpecific.walletVersion'),
        multisigTypeVersion: this.multisigTypeVersion(),
      });

      if (verificationData.error) {
        throw new AddressGenerationError(verificationData.error);
      }

      verificationData.impliedForwarderVersion = forwarderVersion ?? verificationData.coinSpecific?.forwarderVersion;

      // For SMC (Self-Managed Custodial) wallets, pass derivedFromParentWithSeed from user keychain
      // The verification function will compute the derivation prefix internally
      // Custodial wallets don't need this as their commonKeychain already accounts for the prefix
      if (this.multisigType() === 'tss' && this.type() === 'cold' && this._wallet.keys.length > KeyIndices.USER) {
        const userKeychain = keychains[KeyIndices.USER] as Keychain | undefined;
        verificationData.derivedFromParentWithSeed = userKeychain?.derivedFromParentWithSeed;
      }

      // This condition was added in first place because in celo, when verifyAddress method was called on addresses which were having pendingChainInitialization as true, it used to throw some error
      // In case of forwarder version 1 eth addresses, addresses need to be verified even if the pendingChainInitialization flag is true
      if (
        verificationData.coinSpecific &&
        (!verificationData.coinSpecific.pendingChainInitialization || verificationData.impliedForwarderVersion === 1)
      ) {
        // can't verify addresses which are pending chain initialization, as the address is hidden
        let isWalletAddress = false;
        try {
          isWalletAddress = await this.baseCoin.isWalletAddress(verificationData, this);
        } catch (e) {
          if (!(e instanceof MethodNotImplementedError)) {
            throw e;
          }
          // FIXME(BG-43225): implement this correctly
          isWalletAddress = true;
        }
        if (!isWalletAddress) {
          throw new Error(`not a wallet address`);
        }
      } else if (!allowSkipVerifyAddress) {
        throw new Error(`address verification skipped for count = ${count}`);
      }

      return newAddress;
    });

    if (newAddresses.length === 1) {
      return newAddresses[0];
    }

    return {
      addresses: await Promise.all(newAddresses),
    };
  }

  /**
   * Update properties on an address
   * @param params
   * @returns {*}
   */
  async updateAddress(params: UpdateAddressOptions = {}): Promise<any> {
    const address = params.address;

    if (!_.isString(address)) {
      throw new Error('missing required string parameter address');
    }

    const putParams = _.pick(params, ['label']);
    const url = this.url('/address/' + encodeURIComponent(address));

    return this.bitgo.put(url).send(putParams).result();
  }

  /**
   * Get account resources for the given addresses
   * @param params - options object containing addresses and optional destinationAddress
   * @returns {Promise<GetAccountResourcesResponse>} - response from WP API
   */
  async getAccountResources(params: GetAccountResourcesOptions): Promise<GetAccountResourcesResponse> {
    const { addresses, destinationAddress } = params;

    if (!Array.isArray(addresses)) {
      throw new Error('addresses must be an array');
    }

    if (addresses.length === 0) {
      throw new Error('addresses array cannot be empty');
    }

    const body: GetAccountResourcesOptions = { addresses };
    if (destinationAddress) {
      body.destinationAddress = destinationAddress;
    }

    return this.bitgo.post(this.url('/getAccountResources')).send(body).result();
  }

  /**
   * Get resource delegations for this wallet
   * @param params - optional filters: type, resource, limit, nextBatchPrevId
   * @returns {Promise<GetResourceDelegationsResponse>} - response from WP API
   */
  async getResourceDelegations(params?: GetResourceDelegationsOptions): Promise<GetResourceDelegationsResponse> {
    const queryParams: Record<string, string | number> = {};
    if (params?.type !== undefined) queryParams.type = params.type;
    if (params?.resource !== undefined) queryParams.resource = params.resource;
    if (params?.limit !== undefined) queryParams.limit = params.limit;
    if (params?.nextBatchPrevId !== undefined) queryParams.nextBatchPrevId = params.nextBatchPrevId;

    return this.bitgo.get(this.url('/resourcedelegations')).query(queryParams).result();
  }

  /**
   * Get address-scoped ERC-3643 token status for an owned wallet address.
   * Defaults to the canonical base address; live mode performs fresh reads and
   * operational mode returns only the persisted flush projection.
   */
  async getTokenStatus(params: GetTokenStatusOptions): Promise<GetTokenStatusResponse> {
    if (!params) {
      throw new Error('token must be a non-empty string');
    }
    const token = validateErc3643StringParam('token', params.token);
    const query: Record<string, string | boolean> = {};
    if (params.addressId !== undefined) {
      query.addressId = validateErc3643StringParam('addressId', params.addressId);
    }
    if (params.includeFlush !== undefined) {
      if (!_.isBoolean(params.includeFlush)) {
        throw new Error('includeFlush must be a boolean');
      }
      query.includeFlush = params.includeFlush;
    }
    if (params.mode !== undefined) {
      if (params.mode !== 'live' && params.mode !== 'operational') {
        throw new Error("mode must be 'live' or 'operational'");
      }
      query.mode = params.mode;
    }

    return this.bitgo
      .get(this.url('/token/' + encodeURIComponent(token) + '/status'))
      .query(query)
      .result();
  }

  /**
   * List bounded, metadata-only owned ERC-3643 receive-address candidates.
   */
  async listTokenReceiveAddresses(
    params: ListTokenReceiveAddressesOptions
  ): Promise<ListTokenReceiveAddressesResponse> {
    if (!params) {
      throw new Error('token must be a non-empty string');
    }
    const token = validateErc3643StringParam('token', params.token);
    const query: Record<string, string | number> = {};
    if (params.limit !== undefined) {
      if (!Number.isInteger(params.limit) || params.limit < 1 || params.limit > TOKEN_RECEIVE_ADDRESSES_MAX_LIMIT) {
        throw new Error(`limit must be an integer between 1 and ${TOKEN_RECEIVE_ADDRESSES_MAX_LIMIT}`);
      }
      query.limit = params.limit;
    }
    if (params.prevId !== undefined) {
      query.prevId = validateErc3643StringParam('prevId', params.prevId);
    }

    return this.bitgo
      .get(this.url('/token/' + encodeURIComponent(token) + '/addresses'))
      .query(query)
      .result();
  }

  async updateWalletBuildDefaults(params: UpdateBuildDefaultOptions): Promise<unknown> {
    common.validateParams(params, [], ['minFeeRate', 'changeAddressType', 'txFormat']);
    return this.updateWallet({
      buildDefaults: {
        minFeeRate: params.minFeeRate,
        changeAddressType: params.changeAddressType,
        txFormat: params.txFormat,
      },
    });
  }

  async updateWallet(params: UpdateWalletOptions): Promise<unknown> {
    const filteredParams = _.pick(params, ['coinSpecific', 'buildDefaults', 'label']);
    const { coinSpecific, ...rest } = filteredParams;
    return this.bitgo
      .put(this.url())
      .send({
        ...rest,
        ...(coinSpecific
          ? {
              coinSpecific: {
                [this.baseCoin.getChain()]: coinSpecific,
              },
            }
          : {}),
      })
      .result();
  }

  /**
   * List webhooks on this wallet
   * @param params
   */
  async listWebhooks(params: PaginationOptions = {}): Promise<any> {
    const query: PaginationOptions = {};
    if (params.prevId) {
      if (!_.isString(params.prevId)) {
        throw new Error('invalid prevId argument, expecting string');
      }
      query.prevId = params.prevId;
    }

    if (params.limit) {
      if (!_.isNumber(params.limit)) {
        throw new Error('invalid limit argument, expecting number');
      }
      query.limit = params.limit;
    }

    return this.bitgo.get(this.url('/webhooks')).query(query).result();
  }

  /**
   * Simulate wallet webhook, currently for webhooks of type transfer and pending approval
   * @param params
   * - webhookId (required) id of the webhook to be simulated
   * - transferId (optional but required for transfer webhooks) id of the simulated transfer
   * - pendingApprovalId (optional but required for pending approval webhooks) id of the simulated pending approval
   * @returns {*}
   */
  async simulateWebhook(params: SimulateWebhookOptions = {}): Promise<any> {
    common.validateParams(params, ['webhookId'], ['transferId', 'pendingApprovalId']);

    const hasTransferId = !!params.transferId;
    const hasPendingApprovalId = !!params.pendingApprovalId;
    if (!hasTransferId && !hasPendingApprovalId) {
      throw new Error('must supply either transferId or pendingApprovalId');
    }

    if (hasTransferId && hasPendingApprovalId) {
      throw new Error('must supply either transferId or pendingApprovalId, but not both');
    }

    // depending on the coin type of the wallet, the txHash has to adhere to its respective format
    // but the server takes care of that

    // only take the transferId and pendingApprovalId properties
    const filteredParams = _.pick(params, ['transferId', 'pendingApprovalId']);

    const webhookId = params.webhookId;
    return this.bitgo
      .post(this.url('/webhooks/' + webhookId + '/simulate'))
      .send(filteredParams)
      .result();
  }

  /**
   * Add a webhook to this wallet
   * @param params
   */
  async addWebhook(params: ModifyWebhookOptions = {}): Promise<any> {
    common.validateParams(params, ['url', 'type'], []);

    return this.bitgo.post(this.url('/webhooks')).send(params).result();
  }

  /**
   * Remove a webhook from this wallet
   * @param params
   */
  async removeWebhook(params: ModifyWebhookOptions = {}): Promise<any> {
    common.validateParams(params, ['url', 'type'], []);

    return this.bitgo.del(this.url('/webhooks')).send(params).result();
  }

  /**
   * Gets the user keychain for this wallet
   *
   * The user keychain is the first keychain of the wallet and usually has the encrypted prv stored on BitGo.
   * Useful when trying to get the users' keychain from the server before decrypting to sign a transaction.
   */
  async getEncryptedUserKeychain(): Promise<KeychainWithEncryptedPrv> {
    const tryKeyChain = async (index: number): Promise<KeychainWithEncryptedPrv> => {
      if (!this._wallet.keys || index >= this._wallet.keys.length) {
        throw new MissingEncryptedKeychainError();
      }

      const params = { id: this._wallet.keys[index] };

      const keychain = await this.baseCoin.keychains().get(params);
      // If we find the prv, then this is probably the user keychain we're looking for
      if (keychain.encryptedPrv) {
        return keychain as KeychainWithEncryptedPrv;
      }
      return tryKeyChain(index + 1);
    };

    return tryKeyChain(0);
  }

  private async getSafeOwnerChildKeychain(): Promise<(Keychain & { parent: string }) | undefined> {
    if (!this.safeId()) {
      return undefined;
    }
    const userKeyId = this._wallet.keys?.[KeyIndices.USER];
    if (!userKeyId) {
      return undefined;
    }
    const keychain = await this.baseCoin.keychains().get({ id: userKeyId });
    return isSafeChildPublicOnlyKeychain(this.safeId(), keychain) ? keychain : undefined;
  }

  /**
   * Gets the unencrypted private key for this wallet (be careful!)
   * Requires wallet passphrase
   *
   * @param params
   */
  async getPrv(params: GetPrvOptions = {}): Promise<any> {
    common.validateParams(params, [], ['walletPassphrase', 'prv']);

    // Prepare signing key
    if (_.isUndefined(params.prv) && _.isUndefined(params.walletPassphrase)) {
      throw new Error('must either provide prv or wallet passphrase');
    }

    if (!_.isUndefined(params.prv) && !_.isString(params.prv)) {
      throw new Error('prv must be a string');
    }

    if (!_.isUndefined(params.walletPassphrase) && !_.isString(params.walletPassphrase)) {
      throw new Error('walletPassphrase must be a string');
    }

    if (params.prv) {
      return params.prv;
    }

    const userKeychain = await this.getEncryptedUserKeychain();
    if (!params.walletPassphrase) {
      throw new Error('wallet passphrase was not provided');
    }
    const userPrv = await decryptKeychainPrivateKey(this.bitgo, userKeychain, params.walletPassphrase);
    if (!userPrv) {
      throw new Error('error decrypting wallet private key');
    }
    return userPrv;
  }

  private isMultiUserKeyWallet(): boolean {
    return this._wallet.coinSpecific?.features?.includes('multi-key-user-key') ?? false;
  }

  /**
   * Send an encrypted wallet share to BitGo.
   * @param params
   */
  async createShare(params: CreateShareOptions = {}): Promise<any> {
    common.validateParams(params, ['user', 'permissions'], []);

    const isMultiUserKeyWallet = this.isMultiUserKeyWallet();

    if (isMultiUserKeyWallet) {
      if (params.keychain && !_.isEmpty(params.keychain)) {
        throw new Error('keychain property must not be provided for multi-key-user-key wallets');
      }
      // Remove keychain from params if presents
      return await this.bitgo.post(this.url('/share')).send(_.omit(params, 'keychain')).result();
    }

    if (params.keychain && !_.isEmpty(params.keychain)) {
      if (
        !params.keychain.pub ||
        !params.keychain.encryptedPrv ||
        !params.keychain.fromPubKey ||
        !params.keychain.toPubKey ||
        !params.keychain.path
      ) {
        throw new Error('requires keychain parameters - pub, encryptedPrv, fromPubKey, toPubKey, path');
      }
    }

    return this.bitgo.post(this.url('/share')).send(params).result();
  }

  /**
   * Shares a wallet with multiple users by creating bulk wallet shares.
   *
   * @async
   * @param {BulkWalletShareOptions} params - The options for sharing wallets in bulk.
   * @param {Array<ShareOption>} params.shareOptions - An array of share option objects containing user and permissions information.
   * @param {Object} [params.shareOptions[].keychain] - The keychain object used to share the wallet.
   * @param {string} [params.shareOptions[].keychain.toPubKey] - The recipient's public key.
   * @param {string} [params.shareOptions[].keychain.path] - The derivation path of the keychain.
   * @param {string} params.shareOptions[].user - The user to share the wallet with.
   * @param {string} params.shareOptions[].permissions - The permissions granted to the user.
   * @param {string} [params.walletPassphrase] - The wallet passphrase used to decrypt the keychain.
   * @throws {Error} If `shareOptions` is empty, or if required keychain parameters (`toPubKey` and `path`) are missing when needed.
   * @throws {Error} If unable to decrypt the user keychain.
   * @returns {Promise<CreateBulkWalletShareListResponse>} A promise that resolves with the response of the bulk wallet share creation.
   */
  async createBulkWalletShare(params: BulkWalletShareOptions): Promise<CreateBulkWalletShareListResponse> {
    if (params.keyShareOptions.length === 0) {
      throw new Error('No share options provided');
    }

    const bulkCreateShareOptions: BulkCreateShareOption[] = [];

    // Check if any share option needs a keychain (has 'spend' permission)
    const anyNeedsKeychain = params.keyShareOptions.some((opt) => opt.permissions && opt.permissions.includes('spend'));

    // Fetch and decrypt the keychain ONCE for all users
    let decryptedKeychain: DecryptedKeychainData | undefined;

    if (anyNeedsKeychain) {
      try {
        decryptedKeychain = await this.getDecryptedKeychainForSharing(params.walletPassphrase);
      } catch (e) {
        this.rethrowUnlessColdWalletShare(e);
        decryptedKeychain = undefined;
      }
    }

    for (const shareOption of params.keyShareOptions) {
      try {
        common.validateParams(shareOption, ['userId', 'pubKey', 'path'], []);
      } catch (e) {
        if (!shareOption.pubKey) {
          throw new NeedUserSignupError(shareOption.userId);
        }
        throw e;
      }

      const needsKeychain = shareOption.permissions && shareOption.permissions.includes('spend');

      if (needsKeychain && decryptedKeychain) {
        const sharedKeychain = await this.encryptPrvForUser(
          decryptedKeychain.prv,
          decryptedKeychain.pub,
          shareOption.pubKey,
          shareOption.path,
          params.encryptionVersion
        );

        bulkCreateShareOptions.push({
          user: shareOption.userId,
          permissions: shareOption.permissions,
          keychain: sharedKeychain,
        });
      }
    }

    return await this.createBulkKeyShares(bulkCreateShareOptions);
  }

  /**
   * Creates bulk wallet share entries for specified share options.
   * Filters out share options that do not contain valid keychain information or have missing keychain fields.
   * If all share options are invalid or empty, it throws an error.
   * Sends a POST request to create the wallet shares for valid share options.
   *
   * @async
   * @param {BulkCreateShareOption[]} [params=[]] - The array of share options to process.
   *   Keychain entries must include the following fields: `pub`, `encryptedPrv`, `fromPubKey`, `toPubKey`, and `path`.
   * @returns {Promise<CreateBulkWalletShareListResponse>} A promise resolving to the result of the wallet shares creation.
   * @throws {Error} Throws an error if no valid share options are provided.
   */
  async createBulkKeyShares(params: BulkCreateShareOption[] = []): Promise<CreateBulkWalletShareListResponse> {
    params = params.filter((shareOption) => {
      try {
        common.validateParams(shareOption.keychain, ['pub', 'encryptedPrv', 'fromPubKey', 'toPubKey', 'path'], []);
        return true;
      } catch (e) {
        // Exclude share options with invalid keychain
        return false;
      }
    });

    if (!params || Object.keys(params).length === 0) {
      throw new Error('shareOptions cannot be empty');
    }

    const url = this.bitgo.url(`/wallet/${this._wallet.id}/walletshares`, 2);
    return this.bitgo.post(url).send({ shareOptions: params }).result();
  }

  /**
   * Gets keychain with encrypted private key to be shared for wallet sharing.
   */
  private async getEncryptedWalletKeychainForWalletSharing(): Promise<KeychainWithEncryptedPrv> {
    if (this.baseCoin.getFamily() === 'lnbtc') {
      // lightning coin does not use user key to sign the transactions from SDK.
      // it uses user auth key instead.
      return await getLightningAuthKey(this, 'userAuth');
    } else {
      return await this.getEncryptedUserKeychain();
    }
  }

  /**
   * Fetches and decrypts the wallet keychain for sharing.
   * This method fetches the keychain once and decrypts it, returning the decrypted
   * private key and public key info needed for sharing with multiple users.
   *
   * @param walletPassphrase - The passphrase to decrypt the keychain
   * @returns Object containing decrypted prv and pub, or undefined for cold wallets
   */
  async getDecryptedKeychainForSharing(
    walletPassphrase: string | undefined
  ): Promise<DecryptedKeychainData | undefined> {
    /**
     * For Safe owners: detect child safes first and derive the child private key from the root keychain if present.
     * Skip `lnbtc` as it uses the user auth key instead
     */
    if (this.baseCoin.getFamily() !== 'lnbtc') {
      const safeChildKeychain = await this.getSafeOwnerChildKeychain();
      if (safeChildKeychain) {
        if (!walletPassphrase) {
          throw new Error('Missing walletPassphrase argument');
        }
        return resolveSafeChildPrvForSharing({
          bitgo: this.bitgo,
          keychains: this.baseCoin.keychains(),
          walletId: this._wallet.id,
          multisigType: this._wallet.multisigType,
          coinFamily: this.baseCoin.getFamily(),
          childKeychain: safeChildKeychain,
          walletPassphrase,
        });
      }
    }

    const keychain = await this.getEncryptedWalletKeychainForWalletSharing();

    if (!keychain.encryptedPrv) {
      return undefined;
    }

    if (!walletPassphrase) {
      throw new Error('Missing walletPassphrase argument');
    }

    const prv = await decryptKeychainPrivateKey(this.bitgo, keychain, walletPassphrase);
    if (!prv) {
      throw new IncorrectPasswordError('Password shared is incorrect for this wallet');
    }

    // Only one of pub/commonPub/commonKeychain should be present in the keychain
    let pub = keychain.pub ?? keychain.commonPub;
    if (keychain.commonKeychain) {
      pub =
        this.baseCoin.getMPCAlgorithm() === 'eddsa'
          ? EddsaUtils.getPublicKeyFromCommonKeychain(keychain.commonKeychain)
          : EcdsaUtils.getPublicKeyFromCommonKeychain(keychain.commonKeychain);
    }

    if (!pub) {
      throw new Error('Unable to determine public key from keychain');
    }

    return { prv, pub };
  }

  /**
   * Encrypts a decrypted private key for sharing with a specific user.
   * This is the pure encryption step - no API calls, no decryption.
   *
   * @param decryptedPrv - The already-decrypted private key
   * @param pub - The wallet's public key
   * @param userPubkey - The recipient user's public key
   * @param path - The key path
   * @param encryptionVersion - Deprecated and ignored because the shared key is high entropy.
   * @returns The encrypted keychain for the recipient with all required fields
   */
  async encryptPrvForUser(
    decryptedPrv: string,
    pub: string,
    userPubkey: string,
    path: string,
    /** @deprecated Ignored because the shared key is high entropy. */
    encryptionVersion?: EncryptionVersion
  ): Promise<BulkWalletShareKeychain> {
    void encryptionVersion;
    const eckey = makeRandomKey();
    const secret = getSharedSecret(eckey, Buffer.from(userPubkey, 'hex')).toString('hex');
    // Use the fixed version for encryption to the recipient.
    const newEncryptedPrv = await this.bitgo.encrypt({
      password: secret,
      input: decryptedPrv,
      encryptionVersion: HIGH_ENTROPY_ENCRYPTION_VERSION,
    });

    const keychain: BulkWalletShareKeychain = {
      pub,
      encryptedPrv: newEncryptedPrv,
      fromPubKey: eckey.publicKey.toString('hex'),
      toPubKey: userPubkey,
      path: path,
    };

    assert(keychain.pub, 'pub must be defined for sharing');
    assert(keychain.encryptedPrv, 'encryptedPrv must be defined for sharing');
    assert(keychain.fromPubKey, 'fromPubKey must be defined for sharing');
    assert(keychain.toPubKey, 'toPubKey must be defined for sharing');
    assert(keychain.path, 'path must be defined for sharing');

    return keychain;
  }

  private rethrowUnlessColdWalletShare(e: unknown): void {
    if (!(e instanceof MissingEncryptedKeychainError)) {
      throw e;
    }
    if (this.safeId()) {
      throw new MissingEncryptedKeychainError(
        `Safe wallet ${this._wallet.id}: no keychain with an encryptedPrv and the safe child ` +
          `could not be resolved; refusing to create a spend share without key material.`
      );
    }
  }

  /**
   * Prepares a keychain for sharing with another user.
   * Fetches the wallet keychain, decrypts it, and encrypts it for the recipient.
   *
   * @param walletPassphrase - The passphrase to decrypt the keychain
   * @param pubkey - The recipient's public key
   * @param path - The key path
   * @param encryptionVersion - Deprecated and ignored because the shared key is high entropy.
   * @param decryptedKeychain - Pre-decrypted keychain for bulk sharing
   * @returns The encrypted keychain for the recipient
   */
  async prepareSharedKeychain(
    walletPassphrase: string | undefined,
    pubkey: string,
    path: string,
    /** @deprecated Ignored because the shared key is high entropy. */
    encryptionVersion?: EncryptionVersion,
    decryptedKeychain?: DecryptedKeychainData
  ): Promise<SharedKeyChain> {
    try {
      // Callers that share the same wallet with many recipients can pass the pre-decrypted
      // keychain to avoid re-running Argon2id per recipient. When absent, decrypt on demand.
      const keychain = decryptedKeychain ?? (await this.getDecryptedKeychainForSharing(walletPassphrase));
      if (!keychain) {
        return {};
      }
      return await this.encryptPrvForUser(keychain.prv, keychain.pub, pubkey, path, encryptionVersion);
    } catch (e) {
      this.rethrowUnlessColdWalletShare(e);
      // ignore this error because this looks like a cold wallet
      return {};
    }
  }

  /**
   * Share this wallet with another BitGo user.
   * @param params
   * @returns {*}
   */
  async shareWallet(params: ShareWalletOptions = {}): Promise<any> {
    common.validateParams(params, ['email', 'permissions'], ['walletPassphrase', 'message']);
    if (params.reshare !== undefined && !_.isBoolean(params.reshare)) {
      throw new Error('Expected reshare to be a boolean.');
    }

    if (params.skipKeychain !== undefined && !_.isBoolean(params.skipKeychain)) {
      throw new Error('Expected skipKeychain to be a boolean. ');
    }

    // Check if this is a multi-key-user-key OFC wallet
    // For multi-key-user-key wallets, skip keychain preparation regardless of other conditions
    const needsKeychain =
      !this.isMultiUserKeyWallet() &&
      !params.skipKeychain &&
      params.permissions &&
      params.permissions.indexOf('spend') !== -1;

    if (params.disableEmail !== undefined && !_.isBoolean(params.disableEmail)) {
      throw new Error('Expected disableEmail to be a boolean.');
    }

    if (!_.isString(params.email)) {
      throw new Error('missing required string parameter email');
    }

    const sharing = (await this.bitgo.getSharingKey({
      email: params.email.toLowerCase(),
    })) as any;
    let sharedKeychain;
    if (needsKeychain) {
      sharedKeychain = await this.prepareSharedKeychain(
        params.walletPassphrase,
        sharing.pubkey,
        sharing.path,
        params.encryptionVersion,
        params.decryptedKeychain
      );
    }

    const options: CreateShareOptions = {
      user: sharing.userId,
      permissions: params.permissions,
      reshare: params.reshare,
      message: params.message,
      disableEmail: params.disableEmail,
      skipKeychain: Object.keys(sharedKeychain ?? {}).length === 0,
      keychain: Object.keys(sharedKeychain ?? {}).length === 0 ? undefined : sharedKeychain,
    };

    return await this.createShare(options);
  }

  /**
   * Remove user from wallet
   * @param params
   * - userId Id of the user to remove
   * @return {*}
   */
  async removeUser(params: RemoveUserOptions = {}): Promise<any> {
    common.validateParams(params, ['userId'], []);

    const userId = params.userId;
    return await this.bitgo.del(this.url('/user/' + userId)).result();
  }

  /**
   * Fetch a transaction prebuild (unsigned transaction) from BitGo
   *
   * @param {Object} params
   * @param {{address: string, amount: string}} params.recipients - list of recipients and necessary recipient information
   * @param {Number} params.numBlocks - Estimates the approximate fee per kilobyte necessary for a transaction confirmation within numBlocks blocks
   * @param {Number} params.feeRate - the desired feeRate for the transaction in base units/kB
   * @param {Number} params.maxFeeRate - upper limit for feeRate in base units/kB
   * @param {Number} params.minConfirms - Minimum number of confirmations unspents going into this transaction should have
   * @param {Boolean} params.enforceMinConfirmsForChange - Enforce minimum number of confirmations on change (internal) inputs.
   * @param {Number} params.targetWalletUnspents - The desired count of unspents in the wallet. If the wallet’s current unspent count is lower than the target, up to four additional change outputs will be added to the transaction.
   * @param {Number | String} params.minValue - Ignore unspents smaller than this amount of base units
   * @param {Number | String} params.maxValue - Ignore unspents larger than this amount of base units
   * @param {Number} params.sequenceId - The sequence ID of the transaction
   * @param {Number} params.lastLedgerSequence - Absolute max ledger the transaction should be accepted in, whereafter it will be rejected.
   * @param {Number} params.ledgerSequenceDelta - Relative ledger height (in relation to the current ledger) that the transaction should be accepted in, whereafter it will be rejected.
   * @param {Number} params.gasPrice - Custom gas price to be used for sending the transaction
   * @param {Number} params.gasLimit - Custom gas limit to be used for sending the transaction
   * @param {Boolean} params.noSplitChange - Set to true to disable automatic change splitting for purposes of unspent management
   * @param {Array} params.unspents - The unspents to use in the transaction. Each unspent should be in the form prevTxId:nOutput
   * @param {String} params.changeAddress - Specifies the destination of the change output
   * @param {Boolean} params.nonParticipation - (Algorand) Non participating key reg transaction
   * @param {Number} params.validFromBlock - (Algorand) The minimum round this will run on
   * @param {Number} params.validToBlock - (Algorand) The maximum round this will run on
   * @param {Boolean} params.instant - Build this transaction to conform with instant sending coin-specific method (if available)
   * @param {Boolean} params.keepAlive - (Polkadot) keep address alive by sending the address minimum funding amount, used during wallet consolidation, true by default
   * @param {{value: String, type: String}} params.memo - Memo to use in transaction (supported by Stellar)
   * @param {String} param.transferId - transfer Id to use in transaction (supported by casper)
   * @param {String} params.addressType - The type of address to create for change. One of `p2sh`, `p2shP2wsh`, and `p2wsh`. Case-sensitive.
   * @param {Boolean} params.hop - Build this as an Ethereum hop transaction
   * @param {Object} params.reservation - Object to reserve the unspents that this tx build uses. Format is reservation = { expireTime: ISODateString, pendingApprovalId: String }
   * @param {String} params.walletPassphrase The passphrase to the wallet user key, to sign commitment data for Ethereum hop transactions
   * @param {String} params.walletContractAddress - The contract address used as the "to" field of a transaction
   * @returns {*}
   */
  async prebuildTransaction(params: PrebuildTransactionOptions = {}): Promise<PrebuildTransactionResult> {
    if (this._wallet.multisigType === 'tss') {
      return this.prebuildTransactionTxRequests(params);
    }

    if (params.type === 'bridging') {
      assert(params.bridgingParams, "'bridgingParams' is required for bridging intent");
    }

    // Whitelist params to build tx
    const whitelistedParams = this.baseCoin.preprocessBuildParams(_.pick(params, this.prebuildWhitelistedParams()));
    debug('prebuilding transaction: %O', whitelistedParams);

    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }
    const extraParams = await this.baseCoin.getExtraPrebuildParams(Object.assign(params, { wallet: this }));
    Object.assign(whitelistedParams, extraParams);
    // ERC-7984 intent builds derive recipients server-side; /tx/build requires the key (empty
    // array). Default on the outgoing body only - the caller's params flow into
    // prebuildAndSignTransaction, where a truthy recipients trips the prebuildTx check.
    if (params.type !== undefined && ERC7984_INTENT_TX_TYPES[params.type] === true) {
      whitelistedParams.recipients = whitelistedParams.recipients ?? [];
    }
    const queryParams = {
      offlineVerification: params.offlineVerification ? true : undefined,
    };

    const buildQuery = this.bitgo
      .post(this.baseCoin.url('/wallet/' + this.id() + '/tx/build'))
      .query(queryParams)
      .send(whitelistedParams)
      .result();

    const blockHeightQuery = _.isFunction((this.baseCoin as any).getLatestBlockHeight)
      ? (this.baseCoin as any).getLatestBlockHeight(params.reqId)
      : Promise.resolve(undefined);
    const queries = [buildQuery, blockHeightQuery];
    const [buildResponse, blockHeight] = (await Promise.all(queries)) as any;
    debug('postprocessing transaction prebuild: %O', buildResponse);
    if (!_.isUndefined(blockHeight)) {
      buildResponse.blockHeight = blockHeight;
    }
    let prebuild: TransactionPrebuild = (await this.baseCoin.postProcessPrebuild(
      Object.assign(buildResponse, {
        wallet: this,
        buildParams: whitelistedParams,
      })
    )) as any;
    delete prebuild.wallet;
    delete prebuild.buildParams;
    prebuild = _.extend({}, prebuild, { walletId: this.id() });
    if (this._wallet && this._wallet.coinSpecific && !params.walletContractAddress) {
      prebuild = _.extend({}, prebuild, {
        walletContractAddress: this._wallet.coinSpecific.baseAddress,
      });
    }
    prebuild = _.extend({}, prebuild, { reqId: params.reqId });
    debug('final transaction prebuild: %O', prebuild);
    return prebuild as PrebuildTransactionResult;
  }

  /**
   * Gets the User Keychain and sign a TSS transaction
   * @param txRequestId The transaction request id
   * @param walletPassphrase The wallet passphrase
   * @return Promise<SignedTransaction>
   */
  async getUserKeyAndSignTssTransaction({
    txRequestId,
    walletPassphrase,
    attestation,
  }: {
    txRequestId: string;
    walletPassphrase: string;
    /** Optional WebAuthn proof for the first TSS withdrawal-signing round; pass-through only. */
    attestation?: AttestationPayload;
  }): Promise<SignedTransaction> {
    if (this._wallet.multisigType !== 'tss') {
      throw new Error('getUserKeyAndSignTssTransaction is only supported for TSS wallets');
    }
    const reqId = new RequestTracer();
    // Doing a sanity check for password here to avoid doing further work if we know it's wrong
    const keychains = await this.getKeychainsAndValidatePassphrase({
      reqId,
      walletPassphrase,
    });
    const userKeychain = keychains[0];
    if (!userKeychain || (!userKeychain.encryptedPrv && !isSafeChildPublicOnlyKeychain(this.safeId(), userKeychain))) {
      throw new Error('the user keychain does not have property encryptedPrv');
    }

    return this.signTransaction({
      txPrebuild: { txRequestId },
      walletPassphrase,
      reqId,
      keychain: userKeychain,
      ...(attestation !== undefined && { attestation }),
    });
  }

  /**
   * Sign a transaction
   * @param params
   * - txPrebuild
   * - [keychain / key] (object) or prv (string)
   * - walletPassphrase (optional ONLY for OFC wallets with userKeySigningRequired = false)
   * - verifyTxParams (optional) - when provided, the transaction will be verified before signing
   *   - txParams: transaction parameters used for verification
   *   - verification: optional verification options
   * @return {*}
   */
  async signTransaction(params: WalletSignTransactionOptions = {}): Promise<SignedTransaction | TxRequest> {
    const { txPrebuild, apiVersion, txRequestId } = params;

    if (
      _.isFunction(params.customCommitmentGeneratingFunction) &&
      _.isFunction(params.customGShareGeneratingFunction) &&
      _.isFunction(params.customRShareGeneratingFunction)
    ) {
      // invoke external signer TSS for EdDSA workflow
      return this.signTransactionTssExternalSignerEdDSA(params, this.baseCoin);
    }

    if (
      _.isFunction(params.customPaillierModulusGeneratingFunction) &&
      _.isFunction(params.customKShareGeneratingFunction) &&
      _.isFunction(params.customMuDeltaShareGeneratingFunction) &&
      _.isFunction(params.customSShareGeneratingFunction)
    ) {
      // invoke external signer TSS for ECDSA workflow
      return this.signTransactionTssExternalSignerECDSA(this.baseCoin, params);
    }

    if (
      _.isFunction(params.customEddsaMPCv2SigningRound1GenerationFunction) &&
      _.isFunction(params.customEddsaMPCv2SigningRound2GenerationFunction) &&
      _.isFunction(params.customEddsaMPCv2SigningRound3GenerationFunction)
    ) {
      // invoke external signer TSS for EdDSA MPCv2 workflow
      return this.signTransactionTssExternalSignerEdDSAMPCv2(this.baseCoin, params);
    }

    if (
      _.isFunction(params.customMPCv2SigningRound1GenerationFunction) &&
      _.isFunction(params.customMPCv2SigningRound2GenerationFunction) &&
      _.isFunction(params.customMPCv2SigningRound3GenerationFunction)
    ) {
      // invoke external signer TSS for ECDSA MPCv2workflow
      return this.signTransactionTssExternalSignerECDSAMPCv2(this.baseCoin, params);
    }

    if (!txPrebuild || typeof txPrebuild !== 'object') {
      if (this.multisigType() === 'onchain') {
        throw new Error('txPrebuild is required for on-chain multisig wallets');
      }
      if (!txRequestId) {
        throw new Error('txPrebuild or txRequestId is required for TSS wallets');
      }
      // We only do this if we're not using the external signer TSS flow
      params.txPrebuild = { txRequestId };
    }

    // Verify transaction if verifyTxParams is provided
    if (params.verifyTxParams && txPrebuild?.txHex) {
      const verifyParams = {
        txPrebuild: { ...txPrebuild },
        txParams: params.verifyTxParams.txParams,
        wallet: this as IWallet,
        verification: params.verifyTxParams.verification,
        reqId: params.reqId,
        walletType: this.multisigType() as 'onchain' | 'tss',
      };

      await this.baseCoin.verifyTransaction(verifyParams);
    }

    if (
      params.walletPassphrase &&
      !(params.keychain || params.key) &&
      (this.type() === 'hot' || this.type() === undefined)
    ) {
      // this logic should only apply to hot wallets
      if (!_.isString(params.walletPassphrase)) {
        throw new Error('walletPassphrase must be a string');
      }
      const keychains = await this.getKeychainsAndValidatePassphrase({
        reqId: params.reqId,
        walletPassphrase: params.walletPassphrase,
      });
      const userKeychain = keychains[0];
      if (
        !userKeychain ||
        (!userKeychain.encryptedPrv && !isSafeChildPublicOnlyKeychain(this.safeId(), userKeychain))
      ) {
        throw new Error('the user keychain does not have property encryptedPrv');
      }
      params.keychain = userKeychain;
    }

    const presign = await this.baseCoin.presignTransaction({
      ...params,
      walletData: this._wallet,
      tssUtils: this.tssUtils,
    });

    if (
      this.multisigType() === 'tss' &&
      this.multisigTypeVersion() === 'MPCv2' &&
      this.baseCoin.getMPCAlgorithm() === 'eddsa' &&
      typeof params.txPrebuild === 'object' &&
      typeof presign.txPrebuild === 'object' &&
      params.txPrebuild.buildParams &&
      !presign.txPrebuild.buildParams
    ) {
      // Sol presign hook refreshes txPrebuild, but buildParams is SDK-local intent metadata.
      presign.txPrebuild.buildParams = params.txPrebuild.buildParams;
    }

    if (this.multisigType() === 'tss') {
      const prv = await this.getUserPrv(presign as GetUserPrvOptions);
      this.startUserKeyEncryptionUpgrade(presign as GetUserPrvOptions, params.upgradeEncryption);
      return this.signTransactionTss({
        ...presign,
        prv,
        apiVersion,
      });
    }

    let { pubs } = params;
    if (!pubs && this.baseCoin.keyIdsForSigning().length > 1) {
      const keychains = await this.baseCoin.keychains().getKeysForSigning({ wallet: this });
      pubs = keychains.map((k) => {
        assert(k.pub);
        return k.pub;
      });
    }

    const signTransactionParams = {
      ...presign,
      txPrebuild: { ...txPrebuild, walletId: this.id() },
      pubs,
      coin: this.baseCoin,
    };

    if (_.isFunction(params.customSigningFunction)) {
      if (typeof this.baseCoin.signWithCustomSigningFunction === 'function') {
        assert(pubs, 'pubs are required for custom signing');
        return this.baseCoin.signWithCustomSigningFunction(params.customSigningFunction, {
          ...signTransactionParams,
          pubs,
        });
      }
      const keys = await this.baseCoin.keychains().getKeysForSigning({ wallet: this });
      const signTransactionParamsWithSeed = {
        ...signTransactionParams,
        derivationSeed: keys[0]?.derivedFromParentWithSeed,
      };
      return params.customSigningFunction(signTransactionParamsWithSeed);
    }

    if (this.baseCoin.getFamily() === 'ofc') {
      const userKeySigningRequired = this.toTradingAccount().userKeySigningRequired;
      const prv = userKeySigningRequired ? await this.getUserPrv(presign as GetUserPrvOptions) : undefined;
      if (userKeySigningRequired) {
        this.startUserKeyEncryptionUpgrade(presign as GetUserPrvOptions, params.upgradeEncryption);
      }
      return this.baseCoin.signTransaction({
        ...signTransactionParams,
        prv,
        wallet: this,
      });
    }

    const prv = await this.getUserPrv(presign as GetUserPrvOptions);
    this.startUserKeyEncryptionUpgrade(presign as GetUserPrvOptions, params.upgradeEncryption);
    return this.baseCoin.signTransaction({
      ...signTransactionParams,
      prv,
      wallet: this,
    });
  }

  /**
   * Upgrade the stored encryption of this wallet's user key to the latest format, using the wallet
   * passphrase. Use it after a signing call to run the upgrade and show the outcome, for example in
   * a UI. It applies regardless of the `upgradeEncryptionOnSign` setting, never throws, and never
   * affects signing.
   *
   * @param params.walletPassphrase - the wallet passphrase that decrypts the user key
   * @param params.reqId - optional request tracer
   */
  async upgradeUserKeyEncryption(params: UpgradeUserKeyEncryptionOptions): Promise<KeyEncryptionUpgradeResult> {
    const { walletPassphrase, reqId } = params;
    let keychain: Keychain;
    try {
      keychain = await this.baseCoin.keychains().get({ id: this.keyIds()[KeyIndices.USER], reqId });
    } catch (e) {
      return { upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error };
    }
    return this.baseCoin.keychains().upgradeEncryption({ keychain, passphrase: walletPassphrase, reqId });
  }

  /**
   * Fire-and-forget upgrade of the user keychain's v1 `encryptedPrv` to v2, for signing paths
   * that just resolved the prv from `walletPassphrase` via `getUserPrv(params)`.
   *
   * Does nothing when the upgrade is not enabled for this call (per-call `upgradeEncryption`, else
   * the `upgradeEncryptionOnSign` setting), when the caller supplied `prv`, when there is no
   * passphrase, when the keychain has no `encryptedPrv`, or for safe child keychains (their prv
   * comes from the root key). The upgrade is never awaited and can never affect the signing result.
   *
   * @param params - the same options that were passed to `getUserPrv`
   * @param upgradeEncryption - the signing call's `upgradeEncryption` option
   */
  private startUserKeyEncryptionUpgrade(params: GetUserPrvOptions, upgradeEncryption?: boolean): void {
    const keychain = params.keychain || params.key;
    const walletPassphrase = params.walletPassphrase;
    if (
      params.prv ||
      !keychain?.encryptedPrv ||
      !_.isString(walletPassphrase) ||
      isSafeChildPublicOnlyKeychain(this.safeId(), keychain) ||
      !shouldUpgradeEncryption(this.bitgo, upgradeEncryption)
    ) {
      return;
    }
    void this.baseCoin.keychains().upgradeEncryption({ keychain, passphrase: walletPassphrase });
  }

  /**
   * Sign a typed structured data using TSS
   * @param params
   */
  async signTypedData(params: WalletSignTypedDataOptions): Promise<SignedMessage> {
    if (!this.baseCoin.supportsSigningTypedData()) {
      throw new Error(`Sign typed data not supported for ${this.baseCoin.getFullName()}`);
    }
    if (!params.typedData) {
      throw new Error(`Typed data required`);
    }
    if (this._wallet.multisigType !== 'tss') {
      throw new Error('Message signing only supported for TSS wallets');
    }
    if (_.isFunction(params.typedData.typedDataRaw)) {
      throw new Error('typedData.typedDataRaw must be JSON string');
    }
    if (_.isFunction((this.baseCoin as any).encodeTypedData)) {
      params.typedData.typedDataEncoded = (this.baseCoin as any).encodeTypedData(params.typedData);
    }
    const keychains = await this.baseCoin.keychains().getKeysForSigning({ wallet: this, reqId: params.reqId });
    const userPrvOptions: GetUserPrvOptions = {
      ...params,
      keychain: keychains[0],
    };
    assert(keychains[0].commonKeychain, 'Unable to find commonKeychain in keychains');
    const prv = await this.getUserPrv(userPrvOptions);
    this.startUserKeyEncryptionUpgrade(userPrvOptions, params.upgradeEncryption);
    const presign = {
      ...params,
      walletData: this._wallet,
      tssUtils: this.tssUtils,
      prv,
      keychain: keychains[0],
      backupKeychain: keychains.length > 1 ? keychains[1] : null,
      bitgoKeychain: keychains.length > 2 ? keychains[2] : null,
      pub: keychains.map((k) => k.pub),
      reqId: params.reqId,
    };
    return this.signTypedDataTss(presign);
  }

  /**
   *  Sign a message using TSS
   * @param params
   * - Message
   * - custodianMessageId
   */
  async signMessage(params: WalletSignMessageOptions = {}): Promise<SignedMessage> {
    if (!this.baseCoin.supportsMessageSigning()) {
      throw new Error(`Message signing not supported for ${this.baseCoin.getFullName()}`);
    }
    if (!params.message || !params.message.messageStandardType) {
      throw new Error('message and type required to sign message');
    }
    if (this._wallet.multisigType !== 'tss') {
      throw new Error('Message signing only supported for TSS wallets');
    }
    if (_.isFunction((this.baseCoin as any).encodeMessage)) {
      // Solana messages are signed as the exact UTF-8 bytes of messageRaw; no coin-specific
      // encoder may transform them (WalletConnect UTF-8-first contract).
      if (this.baseCoin.getFamily() === CoinFamily.SOL) {
        throw new Error(`encodeMessage is not supported for ${this.baseCoin.getFullName()}`);
      }
      params.message.messageEncoded = (this.baseCoin as any).encodeMessage(params.message.messageRaw);
    }
    const keychains = await this.baseCoin.keychains().getKeysForSigning({ wallet: this, reqId: params.reqId });
    const userPrvOptions: GetUserPrvOptions = {
      ...params,
      keychain: keychains[0],
    };
    assert(keychains[0].commonKeychain, 'Unable to find commonKeychain in keychains');
    const prv = await this.getUserPrv(userPrvOptions);
    this.startUserKeyEncryptionUpgrade(userPrvOptions, params.upgradeEncryption);
    const presign = {
      ...params,
      walletData: this._wallet,
      tssUtils: this.tssUtils,
      prv,
      keychain: keychains[0],
      backupKeychain: keychains.length > 1 ? keychains[1] : null,
      bitgoKeychain: keychains.length > 2 ? keychains[2] : null,
      reqId: params.reqId,
    };
    return this.signMessageTss(presign);
  }

  /**
   * Prepares and creates a sign message request for TSS wallets, that can be used later for signing.
   *
   * @param params - Parameters for creating the sign message request
   * @returns Promise<TxRequest> - The created transaction request for signing a message
   */
  async buildSignMessageRequest(params: WalletSignMessageOptions): Promise<TxRequest> {
    if (this._wallet.multisigType !== 'tss') {
      throw new Error('Message signing only supported for TSS wallets');
    }

    if (!this.baseCoin.supportsMessageSigning()) {
      throw new Error(`Message signing not supported for ${this.baseCoin.getFullName()}`);
    }

    if (!params.message?.messageRaw || !params.message?.messageStandardType) {
      throw new Error('message and type required to create message sign request');
    }
    const messageRaw = params.message.messageRaw;
    const messageStandardType = params.message.messageStandardType;

    const reqId = params.reqId || new RequestTracer();

    try {
      const intentOption: IntentOptionsForMessage = {
        custodianMessageId: params.custodianMessageId,
        reqId,
        intentType: 'signMessage',
        isTss: true,
        messageRaw,
        messageStandardType,
        signerAddress: params.message.signerAddress,
        preparedTransaction: params.message.preparedTransaction,
        ...(params.isWalletConnectTx !== undefined && { isWalletConnectTx: params.isWalletConnectTx }),
      };

      if (!this.tssUtils) {
        throw new Error('TSS utilities not available for this wallet');
      }
      return await this.tssUtils.buildSignMessageRequest(intentOption);
    } catch (error) {
      throw new Error(`Failed to create message sign request: ${error}`);
    }
  }

  /**
   * Get the user private key from either a derivation or an encrypted keychain.
   * Supports both v1 (SJCL) and v2 (Argon2id) envelopes.
   * @param [params.keychain / params.key] (object) or params.prv (string)
   * @param params.walletPassphrase (string)
   */
  async getUserPrv(params: GetUserPrvOptions = {}): Promise<string> {
    const userKeychain = params.keychain || params.key;
    let userPrv = params.prv;
    if (userPrv && typeof userPrv !== 'string') {
      throw new Error('prv must be a string');
    }

    // Auto-populate coldDerivationSeed for SMC keys that lack encryptedPrv.
    // Safe owners use hardened derivation; sharees already hold a child-level encryptedPrv.
    if (
      params.coldDerivationSeed === undefined &&
      params.keychain !== undefined &&
      params.keychain.derivedFromParentWithSeed !== undefined &&
      this.multisigType() === 'onchain' &&
      !params.keychain.encryptedPrv &&
      !this.safeId()
    ) {
      params.coldDerivationSeed = params.keychain.derivedFromParentWithSeed;
    }

    if (!userPrv) {
      if (!userKeychain || typeof userKeychain !== 'object') {
        throw new Error('keychain must be an object');
      }

      // Safe owner: resolve signing prv from the root (child keychain stays in params for TSS).
      if (isSafeChildPublicOnlyKeychain(this.safeId(), userKeychain)) {
        if (!params.walletPassphrase) {
          throw new Error('walletPassphrase property missing');
        }
        const rootKeychain = this.validatedSafeRootKeychain;
        this.validatedSafeRootKeychain = undefined;
        return resolveSafeOwnerSigningPrv({
          bitgo: this.bitgo,
          keychains: this.baseCoin.keychains(),
          walletId: this.id(),
          multisigType: this.multisigType(),
          coinFamily: this.baseCoin.getFamily(),
          childKeychain: userKeychain,
          walletPassphrase: params.walletPassphrase,
          rootKeychain,
        });
      }

      if (!userKeychain.encryptedPrv) {
        throw new Error('keychain does not have property encryptedPrv');
      }
      if (!params.walletPassphrase) {
        throw new Error('walletPassphrase property missing');
      }
      userPrv = await decryptKeychainPrivateKey(this.bitgo, userKeychain, params.walletPassphrase);
      if (!userPrv) {
        throw new IncorrectPasswordError();
      }
    } else if (userPrv && params.coldDerivationSeed) {
      const derivation = this.baseCoin.deriveKeyWithSeed({
        key: userPrv,
        seed: params.coldDerivationSeed,
      });
      userPrv = derivation.key;
    }
    return userPrv;
  }

  /**
   * Verify that user-held TSS signing material belongs to this wallet.
   *
   * Recombines the shares locally and compares the result against the user keychain's
   * `commonKeychain`, answering up front whether the material can sign for this wallet
   * instead of discovering a mismatch only when a signature fails. Supported for TSS EdDSA
   * (MPCv1) wallets; other wallet types are rejected.
   *
   * The result is a consistency check for a caller inspecting its own material, not proof of
   * possession, and must never be used as an authorization signal.
   *
   * `walletPassphrase` is deliberately not accepted: decrypting the BitGo-held `encryptedPrv`
   * and comparing it against the BitGo-held keychain is circular, and callers that hold their
   * own key material do not need it.
   *
   * @param params.prv - user signing material, the same string that would be passed as `prv` when signing
   * @param params.reqId - request tracer
   * @returns whether the recombined key matches the wallet's commonKeychain
   */
  async verifyKey(params: VerifyKeyOptions): Promise<VerifyKeyResult> {
    if (this.multisigType() !== 'tss' || !this.tssUtils?.supportsVerifyKey()) {
      throw new Error('Key verification is not supported for this wallet type');
    }
    const userKeyId = this.keyIds()?.[KeyIndices.USER];
    if (!userKeyId) {
      throw new Error('wallet is missing a user keychain id');
    }
    const userKeychain = await this.baseCoin.keychains().get({
      id: userKeyId,
      reqId: params.reqId,
    });
    const { commonKeychain } = userKeychain;
    if (!commonKeychain) {
      throw new Error('wallet keychain is missing commonKeychain');
    }
    return { match: await this.tssUtils.verifyKey({ prv: params.prv, commonKeychain }) };
  }

  /**
   * Get a transaction prebuild from BitGo, validate it, and then decrypt the user key and sign the transaction
   * @param params
   */
  async prebuildAndSignTransaction(params: PrebuildAndSignTransactionOptions = {}): Promise<SignedTransaction> {
    if (params.eip1559 && params.gasPrice) {
      const error: any = new Error('Only one of params.eip1559 and params.gasPrice may be specified');
      error.code = 'both_gasPrice_and_eip1559gasModel_specified';
      throw error;
    }

    if (params.prebuildTx && params.recipients) {
      const error: any = new Error('Only one of prebuildTx and recipients may be specified');
      error.code = 'both_prebuildtx_and_recipients_specified';
      throw error;
    }

    if (params.recipients && !Array.isArray(params.recipients)) {
      const error: any = new Error('expecting recipients array');
      error.code = 'recipients_not_array';
      throw error;
    }

    if (_.isArray(this._permissions) && !this._permissions.includes('spend')) {
      const error: any = new Error('no spend permission on this wallet');
      error.code = 'user_not_allowed_to_spend_from_wallet';
      throw error;
    }

    if (params.receiveAddress && (params.type === 'transfer' || params.type === 'transferToken')) {
      const error: any = new Error(`cannot use receive address for TSS transactions of type ${params.type}`);
      error.code = 'receive_address_not_allowed_for_tss_withdrawals';
      throw error;
    }

    // ERC-7984 intent types derive recipients server-side, so an empty array is a valid
    // server-derived shape here (mirroring acceleration) - only populated lists are rejected.
    const isErc7984IntentType = params.type !== undefined && ERC7984_INTENT_TX_TYPES[params.type] === true;
    if (
      params.recipients &&
      !(isErc7984IntentType && params.recipients.length === 0) &&
      (params.type === 'fillNonce' ||
        params.type === 'acceleration' ||
        params.type === 'wrapApprove' ||
        params.type === 'wrap' ||
        params.type === 'unwrap' ||
        params.type === 'finalizeUnwrap')
    ) {
      const error: any = new Error(`cannot provide recipients for transaction type ${params.type}`);
      error.code = 'recipients_not_allowed_for_fillnonce_and_acceleration_tx_type';
      throw error;
    }
    if (params.apiVersion) {
      validateTxRequestApiVersion(this, params.apiVersion);
    }

    // Doing a sanity check for password here to avoid doing further work if we know it's wrong
    const keychains = await this.getKeychainsAndValidatePassphrase({
      reqId: params.reqId,
      walletPassphrase: params.walletPassphrase,
      customSigningFunction: params.customSigningFunction,
    });

    const previewPrebuildTx =
      isPrebuildTransactionResult(params.prebuildTx) && params.prebuildTx.buildParams?.preview === true
        ? params.prebuildTx
        : undefined;
    let txPrebuildQuery: Promise<PrebuildTransactionResult | string>;
    if (previewPrebuildTx) {
      // If we prebuilt the txRequest with preview=true, then we should rebuild with preview=false to persist the request
      txPrebuildQuery = this.prebuildTransaction({
        ...params,
        ...{ ...previewPrebuildTx.buildParams, preview: false },
      });
    } else {
      txPrebuildQuery = params.prebuildTx ? Promise.resolve(params.prebuildTx) : this.prebuildTransaction(params);
    }

    // the prebuild can be overridden by providing an explicit tx
    const txPrebuild = (await txPrebuildQuery) as PrebuildTransactionResult;
    const createdAttestedTransferTxRequest =
      this._wallet.multisigType === 'tss' &&
      !!txPrebuild.txRequestId &&
      txPrebuild.buildParams?.attestation !== undefined &&
      (!params.prebuildTx || previewPrebuildTx !== undefined) &&
      (txPrebuild.buildParams?.type === 'transfer' || txPrebuild.buildParams?.type === 'transfertoken');

    try {
      await this.baseCoin.verifyTransaction({
        txParams: { ...txPrebuild.buildParams, ...params },
        txPrebuild,
        wallet: this,
        verification: params.verification ?? {},
        reqId: params.reqId,
        walletType: this._wallet.multisigType,
      });
    } catch (e) {
      console.error('transaction prebuild failed local validation:', e.message);
      console.error(
        'transaction params:',
        _.omit(params, ['keychain', 'prv', 'passphrase', 'walletPassphrase', 'key', 'wallet'])
      );
      // Sanitize to remove _token from bitgo
      const sanitizedPrebuild = {
        ..._.omit(txPrebuild, ['wallet']),
        wallet: {
          ...this,
          bitgo: _.omit(this.bitgo, ['_token']),
        },
      };
      console.error('transaction prebuild:', sanitizedPrebuild);
      console.trace(e);
      throw e;
    }
    // pass our three keys
    const signingParams = {
      ...params,
      txPrebuild,
      wallet: this,
      keychain: keychains[0],
      backupKeychain: keychains.length > 1 ? keychains[1] : null,
      bitgoKeychain: keychains.length > 2 ? keychains[2] : null,
      reqId: params.reqId,
    };
    if (createdAttestedTransferTxRequest) {
      // Wallet Platform consumes the nonce when creating the request; round 1 re-capture would fail.
      delete signingParams.attestation;
    }

    if (this._wallet.multisigType === 'onchain') {
      signingParams.pubs = keychains.map((k) => {
        assert(k.pub);
        return k.pub;
      });
    }

    if (this._wallet.multisigType === 'tss' && signingParams.txPrebuild.txRequestId) {
      assert(this.tssUtils, 'tssUtils must be defined for TSS wallets');
      const txRequest = await this.tssUtils.getTxRequest(signingParams.txPrebuild.txRequestId, params.reqId);
      if (this.tssUtils.isPendingApprovalTxRequestFull(txRequest)) {
        return txRequest;
      }
    }

    try {
      return await this.signTransaction(signingParams);
    } catch (error) {
      if (error.message.includes('insufficient funds')) {
        error.code = 'insufficient_funds';
        error.walletBalances = {
          balanceString: this.balanceString(),
          confirmedBalanceString: this.confirmedBalanceString(),
          spendableBalanceString: this.spendableBalanceString(),
          balance: this.balance(),
          confirmedBalance: this.confirmedBalance(),
          spendableBalance: this.spendableBalance(),
        };
        error.txParams = {
          ..._.omit(params, ['keychain', 'prv', 'passphrase', 'walletPassphrase', 'key', 'wallet']),
          wallet: {
            ...this,
            bitgo: _.omit(this.bitgo, ['_token']),
          },
        };
      }
      throw error;
    }
  }

  /**
   * Accelerate a transaction's confirmation using Child-Pays-For-Parent (CPFP) or Replace-By-Fee (RBF)
   * @param params
   */
  async accelerateTransaction(params: AccelerateTransactionOptions = {}): Promise<any> {
    this.validateAccelerationParams(params);

    params.recipients = [];

    return await this.submitTransaction({
      ...(await this.prebuildAndSignTransaction(params)),
      ...BuildParams.encode(params),
    });
  }

  private validateAccelerationParams(params: AccelerateTransactionOptions) {
    if (!params.cpfpTxIds && !params.rbfTxIds) {
      const error: any = new Error('must pass cpfpTxIds or rbfTxIds');
      error.code = 'cpfptxids_or_rbftxids_required';
      throw error;
    }

    if (params.cpfpTxIds && params.rbfTxIds) {
      const error: any = new Error('cannot specify both cpfpTxIds and rbfTxIds');
      error.code = 'cannot_specify_both_cpfp_and_rbf_txids';
      throw error;
    }

    if (params.cpfpTxIds) {
      this.validateCpfpParams(params);
    }

    if (params.rbfTxIds) {
      this.validateRbfParams(params);
    }

    if (params.recipients !== undefined) {
      if (!Array.isArray(params.recipients) || params.recipients.length !== 0) {
        throw new Error(`invalid value for 'recipients': must be empty array when set`);
      }
    }
  }

  private validateRbfParams(params: AccelerateTransactionOptions) {
    if (!Array.isArray(params.rbfTxIds) || params.rbfTxIds.length !== 1) {
      const error: any = new Error('expecting rbfTxIds to be an array of length 1');
      error.code = 'rbftxids_not_array';
      throw error;
    }

    if (!params.feeMultiplier) {
      const error: any = new Error('feeMultiplier must be set');
      error.code = 'feemultiplier_not_set';
      throw error;
    }

    if (params.feeMultiplier <= 1) {
      const error: any = new Error('feeMultiplier must be a greater than 1');
      error.code = 'feemultiplier_greater_than_one';
      throw error;
    }
  }

  private validateCpfpParams(params: AccelerateTransactionOptions) {
    // TODO(BG-9349): change the last check to > 0 and the error message once platform allows multiple transactions to
    // be bumped in the same CPFP transaction
    if (!Array.isArray(params.cpfpTxIds) || params.cpfpTxIds.length !== 1) {
      const error: any = new Error('expecting cpfpTxIds to be an array of length 1');
      error.code = 'cpfptxids_not_array';
      throw error;
    }

    if (_.isUndefined(params.cpfpFeeRate)) {
      if (params.noCpfpFeeRate !== true) {
        const error: any = new Error('cpfpFeeRate must be set unless noCpfpFeeRate is set');
        error.code = 'cpfpfeerate_not_set';
        throw error;
      }
    } else {
      if (!_.isInteger(params.cpfpFeeRate) || params.cpfpFeeRate < 0) {
        const error: any = new Error('cpfpFeeRate must be a non-negative integer');
        error.code = 'cpfpfeerate_not_nonnegative_integer';
        throw error;
      }
    }

    if (_.isUndefined(params.maxFee)) {
      if (params.noMaxFee !== true) {
        const error: any = new Error('maxFee must be set unless noMaxFee is set');
        error.code = 'maxfee_not_set';
        throw error;
      }
    } else {
      if (!_.isInteger(params.maxFee) || params.maxFee < 0) {
        const error: any = new Error('maxFee must be a non-negative integer');
        error.code = 'maxfee_not_nonnegative_integer';
        throw error;
      }
    }
  }

  /**
   * Submit a half-signed transaction to BitGo
   * @param params
   * - txHex: transaction hex to submit
   * - halfSigned: object containing transaction (txHex or txBase64) to submit
   * @param reqId - request tracer request id
   */
  async submitTransaction(params: SubmitTransactionOptions = {}, reqId?: IRequestTracer): Promise<any> {
    common.validateParams(params, [], ['otp', 'txHex', 'txRequestId']);
    const hasTxHex = !!params.txHex;
    const hasHalfSigned = !!params.halfSigned;

    if (params.txRequestId && (hasTxHex || hasHalfSigned)) {
      throw new Error('must supply exactly one of txRequestId, txHex, or halfSigned');
    } else if (!params.txRequestId && ((hasTxHex && hasHalfSigned) || (!hasTxHex && !hasHalfSigned))) {
      throw new Error('must supply either txHex or halfSigned, but not both');
    }
    return this.sendTransaction(params, reqId);
  }

  /**
   * Send coins to a recipient
   * @param params
   * @param params.address - the destination address
   * @param params.amount - the amount in satoshis/wei/base value to be sent
   * @param params.message - optional message to attach to transaction
   * @param params.data - [Ethereum Specific] optional data to pass to transaction
   * @param params.custodianTransactionId - [Ethereum/MMI Specific] id of transaction created via metamask
   * @param params.walletPassphrase - the passphrase to be used to decrypt the user key on this wallet
   * @param params.prv - the private key in string form, if walletPassphrase is not available
   * @param params.minConfirms - the minimum confirmation threshold for inputs
   * @param params.enforceMinConfirmsForChange - whether to enforce minConfirms for change inputs
   * @returns {*}
   */
  async send(params: SendOptions = {}): Promise<any> {
    common.validateParams(params, ['address'], ['message', 'data']);

    if (_.isUndefined(params.amount)) {
      throw new Error('missing required parameter amount');
    }

    if (_.isUndefined(params.address)) {
      throw new Error('missing required parameter address');
    }

    const coin = this.baseCoin;

    const amount = new BigNumber(params.amount);

    const isAmountNegative = amount.isNegative();
    const isAmountZero = amount.isZero();
    const isAmountDecimal = !amount.isInteger();

    _.some([isAmountNegative, !coin.valuelessTransferAllowed() && isAmountZero, isAmountDecimal], (condition) => {
      if (condition) {
        throw new Error('invalid argument for amount - Integer greater than zero or numeric string expected');
      }
    });

    const recipients: SendManyOptions['recipients'] = [
      {
        address: params.address,
        amount: params.amount,
      },
    ];
    if (params.tokenName) {
      recipients[0].tokenName = params.tokenName;
    }
    if (params.data && coin.transactionDataAllowed()) {
      recipients[0].data = params.data;
    }
    const sendManyOptions: SendManyOptions = Object.assign({}, params, {
      recipients,
    });
    return this.sendMany(sendManyOptions);
  }

  /**
   * Send an ERC-721 NFT or ERC-1155 NFT(s).
   *
   * This function constructs the appropriate call data for an ERC-721/1155 token transfer,
   * and calls the token contract with the data, and amount 0. This transaction will always produce
   * a pending approval.
   *
   * @param sendOptions Options to specify how the transaction should be sent.
   * @param sendNftOptions Options to specify the NFT(s) to be sent.
   *
   * @return A pending approval for the transaction.
   */
  async sendNft(sendOptions: SendNFTOptions, sendNftOptions: NFTTransferOptions): Promise<SendNFTResult> {
    const nftCollections = await this.getNftBalances();
    const { tokenContractAddress, recipientAddress, type } = sendNftOptions;

    const nftBalance = nftCollections.find((c) => c.metadata.tokenContractAddress === tokenContractAddress);
    if (!nftBalance) {
      throw new Error(`Collection not found for token contract ${tokenContractAddress}`);
    }

    if (!this.baseCoin.isValidAddress(recipientAddress)) {
      throw new Error(`Invalid recipient address ${recipientAddress}`);
    }
    const baseAddress = this.coinSpecific()?.baseAddress || this.coinSpecific()?.rootAddress;
    if (!baseAddress) {
      throw new Error('Missing base address for wallet');
    }

    if (nftBalance.type !== type) {
      throw new Error(`Specified NFT type ${type} does not match collection type ${nftBalance.type}`);
    }

    switch (sendNftOptions.type) {
      case 'ERC721': {
        if (!nftBalance.collections[sendNftOptions.tokenId]) {
          throw new Error(
            `Token ${sendNftOptions.tokenId} not found in collection ${tokenContractAddress} or does not have a spendable balance`
          );
        }

        const data = this.baseCoin.buildNftTransferData({
          ...sendNftOptions,
          fromAddress: baseAddress,
        });
        let recipient;
        if (this.baseCoin.getFamily() === 'vet') {
          recipient = {
            address: recipientAddress,
            amount: '1',
            tokenData: data,
          };
        } else if (this.baseCoin.getFamily() === 'hbarevm') {
          recipient = {
            address: sendNftOptions.tokenContractAddress,
            amount: '0',
            data,
            tokenName: nftBalance.metadata.name,
          };
        } else {
          recipient = {
            address: sendNftOptions.tokenContractAddress,
            amount: '0',
            data,
          };
        }
        return this.sendMany({
          ...sendOptions,
          recipients: [recipient],
        });
      }
      case 'ERC1155': {
        const entries = sendNftOptions.entries;
        for (const entry of entries) {
          if (!nftBalance.collections[entry.tokenId]) {
            throw new Error(
              `Token ${entry.tokenId} not found in collection ${sendNftOptions.tokenContractAddress} or does not have a spendable balance`
            );
          }
          if (nftBalance.collections[entry.tokenId] < entry.amount) {
            throw new Error(
              `Amount ${entry.amount} exceeds spendable balance of ${nftBalance.collections[entry.tokenId]} for token ${
                entry.tokenId
              }`
            );
          }
        }

        const data = this.baseCoin.buildNftTransferData({
          ...sendNftOptions,
          fromAddress: baseAddress,
        });
        return this.sendMany({
          ...sendOptions,
          recipients: [
            {
              address: sendNftOptions.tokenContractAddress,
              amount: '0',
              data: data,
            },
          ],
        });
      }

      case TokenType.DIGITAL_ASSET: {
        if (!nftBalance.collections[sendNftOptions.tokenId]) {
          throw new Error(
            `Token ${sendNftOptions.tokenId} not found in collection ${tokenContractAddress} or does not have a spendable balance`
          );
        }
        const tokenData: TokenTransferRecipientParams = {
          tokenType: sendNftOptions.type,
          tokenQuantity: '1', // This NFT standard will always have quantity of 1
          tokenContractAddress,
          tokenId: sendNftOptions.tokenId,
        };
        return this.sendMany({
          ...sendOptions,
          recipients: [
            {
              address: recipientAddress,
              amount: '1', // the amount needs to be non-zero for the transaction to be valid, it is ignored
              tokenData,
            },
          ],
        });
      }
    }
  }

  /**
   * Send money to multiple recipients
   * 1. Gets the user keychain by checking the wallet for a key which has an encrypted prv
   * 2. Decrypts user key
   * 3. Creates the transaction with default fee
   * 4. Signs transaction with decrypted user key
   * 5. Sends the transaction to BitGo
   * @param {object} params
   * @param {{address: string, amount: string}} params.recipients - list of recipients and necessary recipient information
   * @param {Number} params.numBlocks - Estimates the approximate fee per kilobyte necessary for a transaction confirmation within numBlocks blocks
   * @param {Number} params.feeRate - the desired feeRate for the transaction in satothis/kB
   * @param {Number} params.maxFeeRate - upper limit for feeRate in satoshis/kB
   * @param {Number} params.minConfirms - all selected unspents will have at least this many confirmations
   * @param {Boolean} params.enforceMinConfirmsForChange - Enforces minConfirms on change inputs
   * @param {Number} params.targetWalletUnspents - The desired count of unspents in the wallet
   * @param {String} params.message - optional message to attach to transaction
   * @param {Number | String} params.minValue - Ignore unspents smaller than this amount of satoshis
   * @param {Number | String} params.maxValue - Ignore unspents larger than this amount of satoshis
   * @param {Number} params.sequenceId - The sequence ID of the transaction
   * @param {Number} params.lastLedgerSequence - Absolute max ledger the transaction should be accepted in, whereafter it will be rejected.
   * @param {Number} params.ledgerSequenceDelta - Relative ledger height (in relation to the current ledger) that the transaction should be accepted in, whereafter it will be rejected.
   * @param {Number} params.gasPrice - Custom gas price to be used for sending the transaction
   * @param {Boolean} params.noSplitChange - Set to true to disable automatic change splitting for purposes of unspent management
   * @param {Array} params.unspents - The unspents to use in the transaction. Each unspent should be in the form prevTxId:nOutput
   * @param {String} params.comment - Any additional comment to attach to the transaction
   * @param {String} params.otp - Two factor auth code to enable sending the transaction
   * @param {String} params.changeAddress - Specifies the destination of the change output
   * @param {Boolean} params.instant - Send this transaction using coin-specific instant sending method (if available)
   * @param {{value: String, type: String}} params.memo - Memo to use in transaction (supported by Stellar)
   * @param {String} params.type - Type of the transaction (e.g. trustline)
   * @param {{token: params, action: String, limit: String}[]} options.trustlines - Array of trustlines to manage (supported by Stellar)
   * @returns {*}
   */
  async sendMany(params: SendManyOptions = {}): Promise<any> {
    common.validateParams(params, [], ['comment', 'otp']);
    debug('sendMany called');
    const reqId = params.reqId || new RequestTracer();
    params.reqId = reqId;
    this.bitgo.setRequestTracer(reqId);
    const coin = this.baseCoin;
    if (Array.isArray(params.recipients)) {
      // Close ATA is a rent reclaim, not a value transfer. Wallet Platform requires amount '0'.
      const isCloseAssociatedTokenAccount = params.type === 'closeAssociatedTokenAccount';
      params.recipients.forEach(function (recipient) {
        coin.checkRecipient(recipient, { allowZeroAmount: isCloseAssociatedTokenAccount });
        if (isCloseAssociatedTokenAccount && recipient.amount !== '0' && recipient.amount !== 0) {
          throw new Error("invalid argument for amount - closeAssociatedTokenAccount requires amount '0'");
        }
      });
    }

    if (this._wallet.multisigType === 'tss') {
      return this.sendManyTxRequests(params);
    }

    const selectParams = _.pick(params, [...this.prebuildWhitelistedParams(), 'comment', 'otp', 'hop']);

    if (this._wallet.type === 'custodial') {
      const extraParams = await this.baseCoin.getExtraPrebuildParams(Object.assign(params, { wallet: this }));
      Object.assign(selectParams, extraParams);
      return this.initiateTransaction(selectParams, reqId);
    }

    const halfSignedTransaction = await this.prebuildAndSignTransaction(params);
    const extraParams = await this.baseCoin.getExtraPrebuildParams(Object.assign(params, { wallet: this }));
    const finalTxParams = _.extend({}, halfSignedTransaction, selectParams, extraParams);
    return this.sendTransaction(finalTxParams, reqId);
  }

  /**
   * Recover an unsupported token from a BitGo multisig wallet
   * params are validated in Eth.prototype.recoverToken
   * @param params
   * @param params.tokenContractAddress the contract address of the unsupported token
   * @param params.recipient the destination address recovered tokens should be sent to
   * @param params.walletPassphrase the wallet passphrase
   * @param params.prv the xprv
   */
  async recoverToken(params: RecoverTokenOptions = {}): Promise<any> {
    if (this.baseCoin.getFamily() !== 'eth') {
      throw new Error('token recovery only supported for eth wallets');
    }

    const { tokenContractAddress, recipient } = params;

    if (_.isUndefined(tokenContractAddress)) {
      throw new Error('missing required string parameter tokenContractAddress');
    }

    if (_.isUndefined(recipient)) {
      throw new Error('missing required string parameter recipient');
    }

    const recoverTokenOptions = Object.assign({ tokenContractAddress, recipient }, params, { wallet: this });
    return this.baseCoin.recoverToken(recoverTokenOptions);
  }

  /**
   * Get transaction metadata for the oldest transaction that is still pending or attempted
   * @param params
   * @returns {Object} Object with txid, walletId, tx, and fee (if supported for coin)
   */
  async getFirstPendingTransaction(params: Record<string, never> = {}): Promise<any> {
    return internal.getFirstPendingTransaction({ walletId: this.id() }, this.baseCoin, this.bitgo);
  }

  /**
   * Change the fee on the pending transaction that corresponds to the given txid to the given new fee
   * @param params
   * @param {String} params.txid The transaction Id corresponding to the transaction whose fee is to be changed
   * @param {String} [params.fee] Optional - The new fee to apply to the denoted transaction
   * @param {Object} [params.eip1559] Optional - the eip1559 values to apply to the denoted transaction
   * @returns {String} The transaction ID of the new transaction that contains the new fee rate
   */
  async changeFee(params: ChangeFeeOptions = {}): Promise<any> {
    if (params.fee) common.validateParams(params, ['txid', 'fee'], []);
    if (params.eip1559) common.validateParams(params.eip1559, ['maxFeePerGas', 'maxPriorityFeePerGas']);
    return await this.bitgo
      .post(this.baseCoin.url('/wallet/' + this.id() + '/tx/changeFee'))
      .send(params)
      .result();
  }

  /**
   * Fetch info from merchant server
   * @param {Object} params The params passed into the function
   * @param {String} params.url The Url to retrieve info from
   * @returns {Object} The info returned from the merchant server
   * @deprecated
   */
  async getPaymentInfo(params: { url?: string } = {}): Promise<any> {
    params = params || {};
    common.validateParams(params, ['url'], []);

    return await this.bitgo.get(this.url('/paymentInfo')).query(params).result();
  }

  /**
   * Send json payment response
   * @param {Object} params The params passed into the function
   * @param {String} params.paymentUrl - The url to send the fully signed transaction to
   * @param {String} params.txHex - The transaction hex of the payment
   * @param {String} params.memo {String} - A memo supplied by the merchant, to be inserted into the transfer as the comment
   * @param {String} params.expires {String} - ISO Date format of when the payment request expires
   * @returns {Object} The info returned from the merchant server Payment Ack
   * @deprecated
   */
  async sendPaymentResponse(params: any = {}): Promise<any> {
    return await this.bitgo.post(this.url('/sendPayment')).send(params).result();
  }

  /**
   * Create a policy rule
   * @param params
   * @param params.condition condition object
   * @param params.action action object
   * @returns {*}
   */
  async createPolicyRule(params: CreatePolicyRuleOptions = {}): Promise<any> {
    common.validateParams(params, ['id', 'type'], ['message']);

    if (!_.isObject(params.condition)) {
      throw new Error('missing parameter: conditions object');
    }

    if (!_.isObject(params.action)) {
      throw new Error('missing parameter: action object');
    }

    return await this.bitgo.post(this.url('/policy/rule')).send(params).result();
  }

  /**
   * Update a policy rule
   * @param params
   * @param params.condition condition object
   * @param params.action action object
   * @returns {*}
   */
  async setPolicyRule(params: any = {}) {
    common.validateParams(params, ['id', 'type'], ['message']);

    if (!_.isObject(params.condition)) {
      throw new Error('missing parameter: conditions object');
    }

    if (!_.isObject(params.action)) {
      throw new Error('missing parameter: action object');
    }

    return await this.bitgo.put(this.url('/policy/rule')).send(params).result();
  }

  /**
   * Remove Policy Rule
   * @param params
   * @returns {*}
   */
  async removePolicyRule(params: RemovePolicyRuleOptions = {}): Promise<any> {
    common.validateParams(params, ['id'], ['message']);

    return await this.bitgo.del(this.url('/policy/rule')).send(params).result();
  }

  /**
   * Remove this wallet
   * @param params
   * @returns {*}
   */
  async remove(params: Record<string, never> = {}): Promise<any> {
    return this.bitgo.del(this.url()).result();
  }

  /**
   * Fetches crossChain UTXOs
   * Currently only for AVAX
   * @param {string} params.sourceChain the sourcechain to pick UTXOs, if not given, then pick from all available chains [P, C]
   */
  fetchCrossChainUTXOs(params: FetchCrossChainUTXOsOptions): Promise<CrossChainUTXO[]> {
    const query = _.pick(params, ['sourceChain']);
    return this.bitgo.get(this.url('/crossChainUnspents')).query(query).result();
  }

  /**
   * Extract a JSON representable version of this wallet
   */
  toJSON(): WalletData {
    return this._wallet;
  }

  /**
   * Create a lightning invoice for this wallet.
   * Supported for OFC (trading) and BTC wallets.
   * Uses the same wallet-platform endpoint as lnbtc wallets.
   * @param params.valueSat - Invoice value in satoshis - if not provided, a zero-value invoice is created
   * @param params.memo - Optional memo/description
   * @param params.expiry - Optional expiry in seconds (not supported for trading wallets)
   */
  async createLightningInvoice(params: CreateLightningInvoiceParams): Promise<LightningInvoiceResponse> {
    const family = this.baseCoin.getFamily();
    if (family !== 'ofc' && family !== 'btc') {
      throw new Error('createLightningInvoice is only supported for OFC and BTC wallets');
    }

    const body: Record<string, unknown> = {};
    if (params.valueSat !== undefined) {
      body.valueSat = params.valueSat;
    }
    if (params.memo !== undefined) {
      body.memo = params.memo;
    }
    if (params.expiry !== undefined) {
      body.expiry = params.expiry;
    }

    const response = await this.bitgo
      .post(this.bitgo.url(`/wallet/${this.id()}/lightning/invoice`, 2))
      .send(body)
      .result();

    return response as LightningInvoiceResponse;
  }

  /**
   * Create a trading account from this wallet
   */
  toTradingAccount(): TradingAccount {
    if (this.baseCoin.getFamily() !== 'ofc') {
      throw new Error('Can only convert an Offchain (OFC) wallet to a trading account');
    }
    return new TradingAccount(this._wallet.enterprise, this, this.bitgo);
  }

  /**
   * Get the address book for this wallet
   */
  toAddressBook(): IAddressBook {
    if (this.baseCoin.getFamily() !== 'ofc') {
      throw new Error('Can only use an Offchain (OFC) wallet for the address book');
    }
    return new AddressBook(this._wallet.enterprise, this.bitgo, this);
  }

  /**
   * Access DeFi vault operations for this wallet (deposit, withdraw, resume).
   */
  get defi(): DefiVault {
    if (!this._defi) {
      this._defi = new DefiVault(this);
    }
    return this._defi;
  }

  /**
   * Create a staking wallet from this wallet
   */
  toStakingWallet(): StakingWallet {
    const isEthTss =
      this.baseCoin.getFamily() == 'eth' && this._wallet.coinSpecific?.walletVersion
        ? this._wallet.coinSpecific.walletVersion >= 3
        : false;
    return new StakingWallet(this, isEthTss);
  }

  /**
   * Create a go staking wallet from this wallet
   */
  toGoStakingWallet(): GoStakingWallet {
    if (this.baseCoin.getFamily() !== 'ofc') {
      throw new Error('Can only convert an Offchain (OFC) wallet to a staking wallet');
    }
    return new GoStakingWallet(this);
  }

  /**
   * Creates and downloads PDF keycard for wallet (requires response from wallets.generateWallet).
   * `encryptionVersion` applies to the backup key. Box D uses its fixed version.
   *
   * Note: this is example code and is not the version used on bitgo.com
   *
   * @param params
   *   * jsPDF - an instance of the jsPDF library
   *   * QRCode - an instance of the QRious library
   *   * userKeychain - a wallet's private user keychain
   *   * backupKeychain - a wallet's private backup keychain
   *   * bitgoKeychain - a wallet's private bitgo keychain
   *   * passphrase - the wallet passphrase
   *   * passcodeEncryptionCode - the encryption secret used for Box D
   *   * activationCode - a randomly generated six-digit activation code
   *   * walletKeyID - the Key ID used for deriving a cold wallet's signing key
   *   * backupKeyID - the Key ID used for deriving a cold wallet's backup key
   * @returns {*}
   */
  async downloadKeycard(params: DownloadKeycardOptions = {}): Promise<void> {
    const {
      jsPDF,
      QRCode,
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      passphrase,
      passcodeEncryptionCode,
      walletKeyID,
      backupKeyID,
      activationCode,
    } = validateDownloadKeycardParams(params);
    const { encryptionVersion } = params;

    const coinShortName = this.baseCoin.type;
    const coinName = this.baseCoin.getFullName();
    const walletLabel = this._wallet.label;

    const doc = await drawKeycard({
      jsPDF,
      QRCode,
      encrypt: (p) => this.bitgo.encrypt(p),
      encryptionVersion,
      coinShortName,
      coinName,
      activationCode,
      walletLabel,
      passphrase,
      passcodeEncryptionCode,
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      walletKeyID,
      backupKeyID,
    });

    doc.save(`BitGo Keycard for ${walletLabel}.pdf`);
  }

  /**
   * Upgrade this wallet's keychain encryption from v1 (SJCL / PBKDF2-SHA256 + AES-256-CCM) to
   * v2 (Argon2id + AES-256-GCM) and, optionally, regenerate the keycard PDF.
   *
   * Steps:
   *   1. Unlock the BitGo session (skipped in dry-run).
   *   2. Validate MPCv2 requirements (boxA/boxB when relevant).
   *   3. Resolve the current and original passphrases (deriving from boxD if needed).
   *   4. Re-encrypt user and backup keychains from v1 to v2 and PUT them to the server.
   *   5. Re-encrypt MPCv2 reducedEncryptedPrv shares from boxA/boxB (keycard-only, no server PUT).
   *   6. Invoke the injected {@link UpgradeEncryptionPdfGenerator} to regenerate the keycard PDF.
   *
   * @returns the generated PDF and wallet label, or undefined in dry-run or when no PDF generator is provided.
   */
  async upgradeEncryption(params: UpgradeEncryptionOptions): Promise<UpgradeEncryptionResult | undefined> {
    const {
      passphrase: passphraseArg,
      otp,
      boxD,
      boxA,
      boxB,
      passcodeEncryptionCode: pecArg,
      dryRun = false,
      generatePdf,
    } = params;

    if (!passphraseArg && !boxD) {
      throw new Error('Either passphrase or boxD must be provided.');
    }

    const coinName = this.baseCoin.getChain();
    const walletId = this.id();
    const walletLabel = this.label();
    const keychainsApi = this.baseCoin.keychains();

    if (dryRun) console.log('[dry-run] No changes will be persisted.');

    if (!dryRun) {
      try {
        await this.bitgo
          .post(this.bitgo.microservicesUrl('/api/v1/user/unlock'))
          .send({ otp: otp ?? '0000000', duration: 600 })
          .result();
        console.log('Session unlocked.');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('already unlocked longer')) {
          console.log('Session already unlocked (longer duration) — proceeding.');
        } else {
          throw err;
        }
      }
    }

    console.log(`Wallet: ${walletLabel} (${walletId})`);

    if (this.multisigTypeVersion() === 'MPCv2' && (!boxA || !boxB)) {
      throw new Error(
        'This is an MPCv2 wallet. boxA and boxB are required to re-encrypt the reducedEncryptedPrv ' +
          'key shares stored on the keycard. Without them the new keycard will be missing Box A and Box B.'
      );
    }

    // PEC is needed to decrypt boxD (when provided) and to generate Box D in the new keycard.
    // Always fetched when boxD is provided; otherwise skipped in dry-run.
    const needsPec = boxD || !dryRun;
    const pecResolved: string | undefined =
      pecArg ?? (needsPec ? await this.fetchPasscodeEncryptionCode(coinName, walletId) : undefined);

    if (!pecResolved && !dryRun) {
      throw new Error(
        'passcodeEncryptionCode is required — pass passcodeEncryptionCode or ensure the endpoint is accessible'
      );
    }

    // pecResolved is guaranteed to be a string when not in dry-run; dry-run returns early before use.
    const passcodeEncryptionCode = pecResolved as string;

    // Resolve the wallet passphrase and the original passphrase (if different).
    //
    // Two scenarios:
    //   1. passphrase omitted, boxD provided: passphrase was never changed. Box D decrypts to the
    //      current passphrase. Derive it — no separate originalPassphrase needed.
    //   2. passphrase provided, boxD provided: passphrase was changed after creation. Box D holds
    //      the original (needed to decrypt the backup key, which was encrypted at creation time).
    let passphrase: string;
    let originalPassphrase: string | undefined;

    if (!passphraseArg) {
      passphrase = await this.bitgo.decrypt({ input: boxD as string, password: passcodeEncryptionCode });
      console.log('Passphrase derived from Box D.');
    } else {
      passphrase = passphraseArg;
      if (boxD && passcodeEncryptionCode) {
        originalPassphrase = await this.bitgo.decrypt({ input: boxD, password: passcodeEncryptionCode });
        console.log('Recovered original passphrase from Box D.');
      }
    }

    const keyIds = this.keyIds();
    const allKeychains = await Promise.all(keyIds.map((id) => keychainsApi.get({ id })));
    const userKeychain = allKeychains.find((k) => k.source === 'user') ?? allKeychains[KeyIndices.USER];
    const backupKeychain = allKeychains.find((k) => k.source === 'backup');
    const bitgoKeychain = allKeychains.find((k) => k.source === 'bitgo');

    const updated: Array<{ type: string; id: string }> = [];
    const skipped: Array<{ type: string; reason: string }> = [];

    // Re-encrypt user key. Always encrypted with the current passphrase (BitGo re-encrypts on
    // password change), so no originalPassphrase fallback is needed here. originalEncryptedPrv
    // is set to the new value so BitGo's password-change flow stays consistent.
    if (userKeychain.encryptedPrv) {
      if (keychainsApi.getEncryptionVersion(userKeychain.encryptedPrv) === 2) {
        skipped.push({ type: 'user', reason: 'already v2' });
      } else {
        const newEncryptedPrv = await keychainsApi.reencryptAsV2(userKeychain.encryptedPrv, passphrase);
        userKeychain.encryptedPrv = newEncryptedPrv;
        if (!dryRun) {
          await this.bitgo
            .put(this.baseCoin.url(`/key/${encodeURIComponent(userKeychain.id)}`))
            .send({ encryptedPrv: newEncryptedPrv, originalEncryptedPrv: newEncryptedPrv, pub: userKeychain.pub })
            .result();
        }
        updated.push({ type: 'user', id: userKeychain.id });
      }
    } else {
      skipped.push({ type: 'user', reason: 'no encryptedPrv' });
    }

    // Re-encrypt backup key. May be encrypted under the original passphrase if the wallet
    // password was changed after creation — fall back to originalPassphrase if current fails.
    // Source: server-stored encryptedPrv (preferred) or boxB for older/keycard-only wallets.
    const serverStored = !!backupKeychain?.encryptedPrv;
    const backupSource = backupKeychain?.encryptedPrv ?? boxB;
    if (backupSource) {
      if (keychainsApi.getEncryptionVersion(backupSource) === 2) {
        skipped.push({ type: 'backup', reason: 'already v2' });
      } else {
        const newEncryptedPrv = await this.reencryptCreationTimeKey(
          backupSource,
          passphrase,
          originalPassphrase,
          'backup key'
        );
        if (backupKeychain) backupKeychain.encryptedPrv = newEncryptedPrv;
        if (!dryRun && serverStored && backupKeychain) {
          // Only PUT if the key was server-stored; boxB-only wallets have no server record.
          await this.bitgo
            .put(this.baseCoin.url(`/key/${encodeURIComponent(backupKeychain.id)}`))
            .send({ encryptedPrv: newEncryptedPrv })
            .result();
        }
        const backupId = backupKeychain?.id ?? boxB ?? 'unknown';
        updated.push({ type: serverStored ? 'backup' : 'backup (keycard only)', id: backupId });
      }
    } else {
      skipped.push({ type: 'backup', reason: 'public key only' });
    }

    if (dryRun) {
      console.log('Skipped (dry-run):');
      skipped.forEach((s) => console.log(`  ${s.type}: ${s.reason}`));
      console.log('Would re-encrypt:');
      updated.forEach((u) => console.log(`  ${u.type} key ${u.id}`));
      console.log('[dry-run] Done — no changes persisted.');
      return undefined;
    }

    if (updated.length > 0) {
      console.log('Re-encrypted:');
      updated.forEach((u) => console.log(`  ${u.type} key ${u.id}`));
    }
    if (skipped.length > 0) {
      console.log('Skipped:');
      skipped.forEach((s) => console.log(`  ${s.type}: ${s.reason}`));
    }

    // Re-encrypt MPCv2 key shares (keycard-only — not stored server-side).
    if (boxA) {
      userKeychain.reducedEncryptedPrv = await this.reencryptCreationTimeKey(
        boxA,
        passphrase,
        originalPassphrase,
        'boxA'
      );
      updated.push({ type: 'user reducedEncryptedPrv (keycard only)', id: userKeychain.id });
    }
    if (boxB && backupKeychain?.encryptedPrv) {
      // MPCv2: encryptedPrv exists server-side but reducedEncryptedPrv does not.
      // Re-encrypt boxB so the new keycard uses the reduced form instead of the full blob.
      backupKeychain.reducedEncryptedPrv = await this.reencryptCreationTimeKey(
        boxB,
        passphrase,
        originalPassphrase,
        'boxB'
      );
      updated.push({ type: 'backup reducedEncryptedPrv (keycard only)', id: backupKeychain.id });
    }

    if (!generatePdf || !backupKeychain || !bitgoKeychain) {
      console.log('Done (no PDF generator provided).');
      return undefined;
    }

    const doc = await generatePdf({
      coinName,
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      passphrase,
      passcodeEncryptionCode,
      walletLabel,
    });

    console.log('Done.');
    return { doc, walletLabel };
  }

  /**
   * Re-encrypt a ciphertext that was written at wallet creation time (backup key, boxA, boxB).
   * These are not re-encrypted on password change, so the encryption passphrase may still be
   * the original one from when the wallet was created. Try the current passphrase first; fall
   * back to `originalPassphrase` if provided.
   */
  private async reencryptCreationTimeKey(
    encryptedPrv: string,
    passphrase: string,
    originalPassphrase: string | undefined,
    keyDescription: string
  ): Promise<string> {
    const keychainsApi = this.baseCoin.keychains();
    try {
      return await keychainsApi.reencryptAsV2(encryptedPrv, passphrase);
    } catch (err) {
      if (!originalPassphrase) {
        throw new Error(
          `Failed to decrypt ${keyDescription} with the provided passphrase. If the wallet passphrase ` +
            'was changed after creation, pass boxD so the original passphrase can be recovered.'
        );
      }
      const prv = await this.bitgo.decrypt({ input: encryptedPrv, password: originalPassphrase });
      return this.bitgo.encrypt({ input: prv, password: passphrase, encryptionVersion: 2 });
    }
  }

  private async fetchPasscodeEncryptionCode(coin: string, walletId: string): Promise<string> {
    const response = (await this.bitgo
      .post(this.bitgo.microservicesUrl(`/api/v2/${coin}/wallet/${walletId}/passcoderecovery`))
      .result()) as { recoveryInfo?: { passcodeEncryptionCode?: string } };
    if (!response.recoveryInfo || typeof response.recoveryInfo.passcodeEncryptionCode !== 'string') {
      throw new Error(
        'passcoderecovery endpoint did not return a passcodeEncryptionCode — pass passcodeEncryptionCode manually'
      );
    }
    return response.recoveryInfo.passcodeEncryptionCode;
  }

  /**
   * Builds a set of consolidation transactions for a wallet.
   * @param params
   *     consolidateAddresses - these are the on-chain receive addresses we want to pick a consolidation amount from
   */
  async buildAccountConsolidations(
    params: BuildConsolidationTransactionOptions = {}
  ): Promise<PrebuildTransactionResult[]> {
    if (!this.baseCoin.allowsAccountConsolidations()) {
      throw new Error(`${this.baseCoin.getFullName()} does not allow account consolidations.`);
    }

    // Whitelist params to build tx
    const whitelistedParams = _.pick(params, this.prebuildConsolidateAccountParams());
    debug('prebuilding consolidation transaction: %O', whitelistedParams);

    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }

    // this could return 100 build transactions
    const buildResponse = (await this.bitgo
      .post(this.baseCoin.url('/wallet/' + this.id() + '/consolidateAccount/build'))
      .send(whitelistedParams)
      .result()) as any;

    if (buildResponse.length === 0) {
      throw new Error('No receive addresses with balance found to consolidate.');
    }

    // we need to step over each prebuild now - should be in an array in the body
    const consolidations: PrebuildTransactionResult[] = [];
    for (const consolidateAccountBuild of buildResponse) {
      let prebuild: PrebuildTransactionResult = (await this.baseCoin.postProcessPrebuild(
        Object.assign(consolidateAccountBuild, {
          wallet: this,
          buildParams: whitelistedParams,
        })
      )) as PrebuildTransactionResult;

      delete prebuild.wallet;
      delete prebuild.buildParams;

      prebuild = _.extend({}, prebuild, { walletId: this.id() });
      debug('final consolidation transaction prebuild: %O', prebuild);

      consolidations.push(prebuild);
    }
    return consolidations;
  }

  /**
   * Builds and sends a set of consolidation transactions for a wallet.
   * @param params
   *     prebuildTx   - this is the pre-build consolidation tx. this is a normally built tx with
   *                    an additional parameter of consolidateId.
   *     verification - normal keychains, etc. for verification
   */
  async sendAccountConsolidation(params: PrebuildAndSignTransactionOptions = {}): Promise<any> {
    if (!this.baseCoin.allowsAccountConsolidations()) {
      throw new Error(`${this.baseCoin.getFullName()} does not allow account consolidations.`);
    }

    if (this._wallet.type === 'custodial' && this._wallet.multisigType !== 'tss') {
      params.type = 'consolidate';
      return this.initiateTransaction(params as TxSendBody, params.reqId);
    }

    // one of a set of consolidation transactions
    if (typeof params.prebuildTx === 'string' || params.prebuildTx === undefined) {
      throw new Error('Invalid build of account consolidation.');
    }

    if (!params.prebuildTx.consolidateId) {
      throw new Error('Failed to find consolidation id on consolidation transaction.');
    }

    if (this._wallet.multisigType === 'tss') {
      if (!params.prebuildTx.txRequestId) {
        throw new Error('Consolidation request missing txRequestId.');
      }

      return await this.sendManyTxRequests(params);
    }

    const signedPrebuild = (await this.prebuildAndSignTransaction(params)) as any;

    // decorate with our consolidation id
    signedPrebuild.consolidateId = params.prebuildTx.consolidateId;

    delete signedPrebuild.wallet;

    return await this.submitTransaction(signedPrebuild, params.reqId);
  }

  /**
   * Builds and sends a set of account consolidations. This is intended to flush many balances to the root wallet balance.
   * @param params -
   *     consolidateAddresses - these are the on-chain receive addresses we want to pick a consolidation amount from
   */
  async sendAccountConsolidations(params: BuildConsolidationTransactionOptions = {}): Promise<any> {
    if (!this.baseCoin.allowsAccountConsolidations()) {
      throw new Error(`${this.baseCoin.getFullName()} does not allow account consolidations.`);
    }

    const apiVersion =
      params.apiVersion ??
      (this.tssUtils && this.tssUtils.supportedTxRequestVersions().includes('full') ? 'full' : undefined);

    // Doing a sanity check for password here to avoid doing further work if we know it's wrong
    await this.getKeychainsAndValidatePassphrase({
      reqId: params.reqId,
      walletPassphrase: params.walletPassphrase,
      customSigningFunction: params.customSigningFunction,
    });

    // this gives us a set of account consolidation transactions
    const unsignedBuilds = await this.buildAccountConsolidations({
      ...params,
      apiVersion: apiVersion,
    });
    if (unsignedBuilds && unsignedBuilds.length > 0) {
      // Get wallet's base address to validate destination addresses
      const baseAddress = this._wallet.coinSpecific?.baseAddress || this._wallet.coinSpecific?.rootAddress;
      // Validate all transactions
      for (const build of unsignedBuilds) {
        if (baseAddress) {
          debug('verifying txHex', JSON.stringify(build));
          //Verify transactions send funds to the base address
          if (
            !(await this.baseCoin.verifyTransaction({
              txPrebuild: build,
              txParams: params,
              verification: {
                consolidationToBaseAddress: true,
              },
              wallet: this,
              walletType: this._wallet.multisigType,
            }))
          ) {
            throw new Error('Found output that does not consolidate funds to base address');
          }
        }
      }
      const successfulTxs: any[] = [];
      const failedTxs: { message: string; name: string }[] = [];
      for (const unsignedBuild of unsignedBuilds) {
        // fold any of the parameters we used to build this transaction into the unsignedBuild
        const unsignedBuildWithOptions: PrebuildAndSignTransactionOptions = Object.assign({}, params);
        unsignedBuildWithOptions.apiVersion = apiVersion;
        unsignedBuildWithOptions.prebuildTx = unsignedBuild;
        try {
          const sendTx = await this.sendAccountConsolidation(unsignedBuildWithOptions);
          successfulTxs.push(sendTx);
        } catch (e) {
          failedTxs.push({ message: e.message, name: e.name });
        }
      }

      return {
        success: successfulTxs,
        failure: failedTxs,
      };
    }
  }

  /**
   * Shared build logic for resource delegation and undelegation.
   * POSTs to the given endpoint and post-processes each prebuild.
   */
  private async buildResourceManagementTransactions(
    type: 'delegateResource' | 'undelegateResource',
    params: BuildResourceDelegationTransactionOptions | BuildResourceUndelegationTransactionOptions
  ): Promise<BuildResourceManagementTransactionResult> {
    if (!this.baseCoin.supportsResourceDelegation()) {
      throw new Error(`${this.baseCoin.getFullName()} does not support resource delegation.`);
    }

    if (type === 'delegateResource') {
      const delegationParams = params as BuildResourceDelegationTransactionOptions;
      if (!delegationParams.delegations || delegationParams.delegations.length === 0) {
        throw new Error('delegations must be a non-empty array.');
      }
    } else {
      const undelegationParams = params as BuildResourceUndelegationTransactionOptions;
      if (!undelegationParams.undelegations || undelegationParams.undelegations.length === 0) {
        throw new Error('undelegations must be a non-empty array.');
      }
    }

    const endpoint = type === 'delegateResource' ? '/delegateResources/build' : '/undelegateResources/build';
    const whitelistedParams =
      type === 'delegateResource'
        ? _.pick(params as BuildResourceDelegationTransactionOptions, ['delegations', 'apiVersion'])
        : _.pick(params as BuildResourceUndelegationTransactionOptions, ['undelegations', 'apiVersion']);
    debug('prebuilding resource management transactions (%s): %O', endpoint, whitelistedParams);

    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }

    const buildResponse = (await this.bitgo
      .post(this.baseCoin.url('/wallet/' + this.id() + endpoint))
      .send(whitelistedParams)
      .result()) as { transactions: any[]; errors: any[] };

    if (!Array.isArray(buildResponse.transactions)) {
      throw new Error(`Unexpected response from ${endpoint}: missing transactions array`);
    }

    const buildFailures: { message: string; receiverAddress?: string }[] = [];
    if (buildResponse.errors?.length > 0) {
      debug('build errors from %s: %O', endpoint, buildResponse.errors);
      for (const err of buildResponse.errors) {
        buildFailures.push({
          message: err.error ?? err.message ?? String(err),
          receiverAddress: err.receiverAddress,
        });
      }
    }

    const prebuilds: PrebuildTransactionResult[] = [];
    for (const rawTx of buildResponse.transactions) {
      let prebuild: PrebuildTransactionResult = (await this.baseCoin.postProcessPrebuild(
        Object.assign(rawTx, { wallet: this, buildParams: params })
      )) as PrebuildTransactionResult;

      delete prebuild.wallet;
      delete prebuild.buildParams;

      // For TSS wallets the build endpoint returns only { txRequestId, stakingParams } — no txHex.
      // Fetch the full txRequest to obtain serializedTxHex and populate txHex so that
      // verifyTransaction (called inside prebuildAndSignTransaction) has the transaction bytes
      // it needs. This mirrors what prebuildTransactionTxRequests does for other tx types.
      if (this._wallet.multisigType === 'tss' && !prebuild.txHex && prebuild.txRequestId) {
        const txRequest = await getTxRequest(this.bitgo, this.id(), prebuild.txRequestId, params.reqId);
        const unsignedTx =
          txRequest.apiVersion === 'full' ? txRequest.transactions?.[0]?.unsignedTx : txRequest.unsignedTxs?.[0];
        if (!unsignedTx?.serializedTxHex) {
          throw new Error(
            `Expected serializedTxHex on TSS resource management prebuild for txRequestId ${prebuild.txRequestId}`
          );
        }
        prebuild = _.extend({}, prebuild, { txHex: unsignedTx.serializedTxHex });
      }

      prebuild = _.extend({}, prebuild, { walletId: this.id() });
      debug('final resource management transaction prebuild: %O', prebuild);
      prebuilds.push(prebuild);
    }
    return { prebuilds, buildFailures };
  }

  /**
   * Shared signing logic for a single resource management transaction (delegation or undelegation).
   * Signing flow by wallet type (mirrors sendAccountConsolidation):
   *   - TSS (hot or custodial)    → sendManyTxRequests  (requires txRequestId on prebuildTx)
   *   - Custodial non-TSS         → initiateTransaction (BitGo auto-signs with its key)
   *   - Hot non-TSS               → prebuildAndSignTransaction + submitTransaction
   */
  private async sendResourceManagementTransaction(
    type: 'delegateResource' | 'undelegateResource',
    params: PrebuildAndSignTransactionOptions
  ): Promise<ResourceManagementSendResult> {
    // Custodial non-TSS: BitGo holds the key, send for BitGo approval and signing.
    // The /tx/initiate API builds and signs server-side. Promote stakingParams and
    // recipients from the prebuild to the top level so they survive the TxSendBody
    // whitelist applied inside initiateTransaction.
    if (this._wallet.type === 'custodial' && this._wallet.multisigType !== 'tss') {
      params.type = type;
      if (typeof params.prebuildTx === 'object' && params.prebuildTx) {
        if (params.prebuildTx.stakingParams) {
          params.stakingParams = params.prebuildTx.stakingParams;
        }
        if (params.prebuildTx.recipients) {
          params.recipients = params.prebuildTx.recipients;
        }
      }
      return this.initiateTransaction(params as TxSendBody, params.reqId);
    }

    if (typeof params.prebuildTx === 'string' || params.prebuildTx === undefined) {
      throw new Error('Invalid prebuild for resource management transaction.');
    }

    // TSS path (hot or custodial): signing service holds the key shares
    if (this._wallet.multisigType === 'tss') {
      if (!params.prebuildTx.txRequestId) {
        throw new Error('Resource management request missing txRequestId for TSS wallet.');
      }
      return await this.sendManyTxRequests(params);
    }

    // Hot non-TSS: user holds the key, sign locally and submit
    const signedPrebuild = (await this.prebuildAndSignTransaction(params)) as any;
    delete signedPrebuild.wallet;
    // Relay stakingParams from the prebuild so send.ts can populate it on the transfer document
    if (typeof params.prebuildTx === 'object' && params.prebuildTx.stakingParams) {
      signedPrebuild.stakingParams = params.prebuildTx.stakingParams;
    }
    return await this.submitTransaction(signedPrebuild, params.reqId);
  }

  /**
   * Shared build → sign → send loop for resource delegation and undelegation.
   * Validates the wallet passphrase upfront, then sends each transaction individually.
   * Returns { success, failure } so partial success is handled gracefully.
   */
  private async sendResourceManagementTransactions(
    type: 'delegateResource' | 'undelegateResource',
    params: BuildResourceDelegationTransactionOptions | BuildResourceUndelegationTransactionOptions
  ): Promise<{ success: ResourceManagementSendResult[]; failure: { message: string; receiverAddress?: string }[] }> {
    if (!this.baseCoin.supportsResourceDelegation()) {
      throw new Error(`${this.baseCoin.getFullName()} does not support resource delegation.`);
    }

    const apiVersion =
      params.apiVersion ??
      (this.tssUtils && this.tssUtils.supportedTxRequestVersions().includes('full') ? 'full' : undefined);

    // Validate passphrase upfront to fail fast before building N transactions
    await this.getKeychainsAndValidatePassphrase({
      reqId: params.reqId,
      walletPassphrase: params.walletPassphrase,
      customSigningFunction: params.customSigningFunction,
    });

    const { prebuilds: unsignedBuilds, buildFailures } = await this.buildResourceManagementTransactions(type, {
      ...params,
      apiVersion,
    });
    const successfulTxs: ResourceManagementSendResult[] = [];
    const failedTxs: { message: string; receiverAddress?: string }[] = [...buildFailures];

    const entries =
      type === 'delegateResource'
        ? (params as BuildResourceDelegationTransactionOptions).delegations
        : (params as BuildResourceUndelegationTransactionOptions).undelegations;

    for (let i = 0; i < unsignedBuilds.length; i++) {
      const unsignedBuild = unsignedBuilds[i];
      const receiverAddress = entries[i]?.receiverAddress;
      const unsignedBuildWithOptions: PrebuildAndSignTransactionOptions = {
        ...params,
        apiVersion,
        prebuildTx: unsignedBuild,
      };
      try {
        const sendTx = await this.sendResourceManagementTransaction(type, unsignedBuildWithOptions);
        successfulTxs.push(sendTx);
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        failedTxs.push({ message, receiverAddress });
      }
    }

    return { success: successfulTxs, failure: failedTxs };
  }

  /**
   * Builds a set of resource delegation transactions for the given delegation entries.
   * Each entry delegates resources (e.g. ENERGY, BANDWIDTH) from this wallet's root address
   * to a receiver address. Modelled after buildAccountConsolidations.
   *
   * @param params.delegations - Array of { receiverAddress, amount, resource } entries
   * @returns Unsigned prebuild transaction results, one per delegation entry
   */
  async buildResourceDelegations(
    params: BuildResourceDelegationTransactionOptions
  ): Promise<BuildResourceManagementTransactionResult> {
    return this.buildResourceManagementTransactions('delegateResource', params);
  }

  /**
   * Signs and sends a single resource delegation transaction.
   * @param params.prebuildTx - A single prebuild result from buildResourceDelegations
   */
  async sendResourceDelegation(params: PrebuildAndSignTransactionOptions = {}): Promise<ResourceManagementSendResult> {
    if (!this.baseCoin.supportsResourceDelegation()) {
      throw new Error(`${this.baseCoin.getFullName()} does not support resource delegation.`);
    }
    return this.sendResourceManagementTransaction('delegateResource', params);
  }

  /**
   * Builds, signs, and sends all resource delegation transactions in a single call.
   * @param params.delegations - Array of { receiverAddress, amount, resource } entries
   */
  async sendResourceDelegations(
    params: BuildResourceDelegationTransactionOptions
  ): Promise<{ success: ResourceManagementSendResult[]; failure: { message: string; receiverAddress?: string }[] }> {
    return this.sendResourceManagementTransactions('delegateResource', params);
  }

  /**
   * Builds a set of resource undelegation transactions for the given entries.
   * Each entry reclaims delegated resources from this wallet's root address back from
   * a receiver address. Modelled after buildResourceDelegations.
   *
   * @param params.undelegations - Array of { receiverAddress, amount, resource } entries
   * @returns Unsigned prebuild transaction results, one per undelegation entry
   */
  async buildResourceUndelegations(
    params: BuildResourceUndelegationTransactionOptions
  ): Promise<BuildResourceManagementTransactionResult> {
    return this.buildResourceManagementTransactions('undelegateResource', params);
  }

  /**
   * Signs and sends a single resource undelegation transaction.
   * @param params.prebuildTx - A single prebuild result from buildResourceUndelegations
   */
  async sendResourceUndelegation(
    params: PrebuildAndSignTransactionOptions = {}
  ): Promise<ResourceManagementSendResult> {
    if (!this.baseCoin.supportsResourceDelegation()) {
      throw new Error(`${this.baseCoin.getFullName()} does not support resource delegation.`);
    }
    return this.sendResourceManagementTransaction('undelegateResource', params);
  }

  /**
   * Builds, signs, and sends all resource undelegation transactions in a single call.
   * @param params.undelegations - Array of { receiverAddress, amount, resource } entries
   */
  async sendResourceUndelegations(
    params: BuildResourceUndelegationTransactionOptions
  ): Promise<{ success: ResourceManagementSendResult[]; failure: { message: string; receiverAddress?: string }[] }> {
    return this.sendResourceManagementTransactions('undelegateResource', params);
  }

  /**
   * Builds a set of transactions that enables the specified tokens
   * @param params -
   *    enableTokens: Token enablement operations we want to perform
   * @returns Unsigned transactions that enables the specified tokens
   */
  public async buildTokenEnablements(
    params: BuildTokenEnablementOptions = { enableTokens: [] }
  ): Promise<PrebuildTransactionResult[]> {
    const teConfig = this.baseCoin.getTokenEnablementConfig();
    if (!teConfig.requiresTokenEnablement) {
      throw new Error(`${this.baseCoin.getFullName()} does not require token enablements`);
    }

    // Validate wallet type if coin requires it
    if (typeof teConfig.validateWallet === 'function' && this._wallet.type) {
      teConfig.validateWallet(this._wallet.type);
    }

    if (params.enableTokens.length === 0) {
      throw new Error('No tokens are being specified');
    }
    if (params.recipients) {
      throw new Error('Can not specify recipients for token enablement transactions');
    }

    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }

    // Split query if we can't enable multiple tokens in one tx
    if (!teConfig.supportsMultipleTokenEnablements && params.enableTokens.length > 1) {
      const queries = params.enableTokens.map(async (enableToken) => {
        return this.buildTokenEnablements({
          ...params,
          enableTokens: [enableToken],
        });
      });
      const results = await Promise.all(queries);
      return results.flat();
    }

    const buildParams: PrebuildTransactionOptions = _.pick(params, this.prebuildWhitelistedParams());
    if (!buildParams.type) {
      const tokenName = params.enableTokens[0]?.name;
      buildParams.type = (tokenName && teConfig.getEnableTokenType?.(tokenName)) ?? 'enabletoken';
    }
    if (params.configureAccount !== undefined) {
      buildParams.configureAccount = params.configureAccount;
    }
    // Check if we build with intent
    if (this._wallet.multisigType === 'tss') {
      // Populate recipients from enableTokens so verifyTransaction can access tokenName.
      // enableTokens is kept (not deleted) since the server needs it to build the transaction.
      buildParams.recipients = params.enableTokens.map((token) => {
        const address =
          token.address || this._wallet.coinSpecific?.baseAddress || this._wallet.coinSpecific?.rootAddress;
        if (!address) {
          throw new Error('Wallet does not have base address, must specify with token param');
        }
        return {
          tokenName: token.name,
          address,
          amount: '0',
        };
      });
      return [await this.prebuildTransaction(buildParams)];
    } else {
      // Rewrite tokens into recipients for buildTransaction
      buildParams.recipients = params.enableTokens.map((token) => {
        // If token has non address, take the first wallet address is stored in its coin-specific property
        // In account-based coin implementations that use wallet contracts, the address is called baseAddress (e.g. eth-like, xtz)
        // for others it's called rootAddress (e.g. xrp, xlm, algo, trx)
        const address =
          token.address || this._wallet.coinSpecific?.baseAddress || this._wallet.coinSpecific?.rootAddress;
        if (!address) {
          throw new Error('Wallet does not have base address, must specify with token param');
        }
        return {
          tokenName: token.name,
          address,
          amount: '0',
        };
      });
      delete buildParams.enableTokens;
      const prebuildTx = await this.prebuildTransaction(buildParams);
      prebuildTx.buildParams = buildParams;
      return [prebuildTx];
    }
  }

  /**
   * Builds wallet initialization
   * @param {PrebuildTransactionOptions} params
   * @returns {Promise<PrebuildTransactionResult>}
   */
  public async buildWalletInitialization(params: PrebuildTransactionOptions): Promise<PrebuildTransactionResult> {
    if (!this.baseCoin.requiresWalletInitializationTransaction()) {
      throw new Error(`Wallet initialization is not required for ${this.baseCoin.getFullName()}`);
    }
    if (this._wallet.multisigType !== 'tss') {
      throw new Error('Wallet initialization transaction is only supported for TSS wallets');
    }
    if (params.reqId) {
      this.bitgo.setRequestTracer(params.reqId);
    }
    const buildParams: PrebuildTransactionOptions = _.pick(params, this.prebuildWhitelistedParams());
    if (!buildParams.type) {
      buildParams.type = 'createAccount';
    }
    return await this.prebuildTransaction(buildParams);
  }

  /**
   * Signs and sends a single unsigned token enablement transaction
   * @param params
   * @returns
   *   - The response from sending the transaction for hot/cold wallets
   *   - The response from initiating the transaction for custodial wallets
   */
  public async sendTokenEnablement(params: PrebuildAndSignTransactionOptions = {}): Promise<any> {
    const teConfig = this.baseCoin.getTokenEnablementConfig();
    params.verification = params.verification ?? {};
    params.verification.verifyTokenEnablement = params.verification.verifyTokenEnablement ?? true;
    if (!teConfig.requiresTokenEnablement) {
      throw new Error(`${this.baseCoin.getFullName()} does not require token enablement transactions`);
    }

    // Validate wallet type if coin requires it
    if (teConfig.validateWallet && this._wallet.type) {
      teConfig.validateWallet(this._wallet.type);
    }

    if (
      typeof params.prebuildTx === 'string' ||
      (params.prebuildTx?.buildParams?.type !== 'enabletoken' &&
        params.prebuildTx?.buildParams?.type !== 'enableMpt' &&
        params.prebuildTx?.buildParams?.type !== 'disabletoken')
    ) {
      throw new Error('Invalid build of token enablement.');
    }

    if (this._wallet.multisigType === 'tss') {
      return await this.sendManyTxRequests(params);
    } else {
      switch (this._wallet.type) {
        case 'hot':
        case 'cold':
          const signedPrebuild = await this.prebuildAndSignTransaction(params);
          return await this.submitTransaction(signedPrebuild, params.reqId);
        case 'custodial':
        case 'backing':
          return this.initiateTransaction(params.prebuildTx.buildParams, params.reqId);
      }
    }
  }

  /**
   * Some chains require tokens to be enabled before they can be received/sent.
   * This is a dedicated function that enables tokens.
   *
   * Builds, signs, and sends a set of transactions that enables the specified tokens
   * @param params -
   *    enableTokens: Token enablement operations we want to perform
   * @return
   *    success: Successful responses from sendTokenEnablement
   *    failure: Errors from failed transactions
   */
  public async sendTokenEnablements(params: BuildTokenEnablementOptions = { enableTokens: [] }): Promise<{
    success: any[];
    failure: Error[];
  }> {
    const unsignedBuilds = await this.buildTokenEnablements(params);

    const successfulTxs: any[] = [];
    const failedTxs = new Array<Error>();
    for (const unsignedBuild of unsignedBuilds) {
      const unsignedBuildWithOptions: PrebuildAndSignTransactionOptions = {
        ...params,
        prebuildTx: unsignedBuild,
      };
      try {
        const sendTx = await this.sendTokenEnablement(unsignedBuildWithOptions);
        successfulTxs.push(sendTx);
      } catch (e) {
        failedTxs.push(e);
      }
    }

    return {
      success: successfulTxs,
      failure: failedTxs,
    };
  }

  /**
   * The chain canton, requires the wallet to be initialized by sending out a transaction
   * to be onboarded onto the validator.
   * Builds, Signs and sends a transaction that initializes the canton wallet
   * @param params
   */
  public async sendWalletInitialization(params: PrebuildTransactionOptions = {}): Promise<WalletInitResult> {
    const prebuildTx = await this.buildWalletInitialization(params);
    const unsignedBuildWithOptions: PrebuildAndSignTransactionOptions = {
      ...params,
      prebuildTx,
    };
    const successfulTxs: PrebuildTransactionResult[] = [];
    const failedTxs = new Array<Error>();
    try {
      const sendTx = await this.sendManyTxRequests(unsignedBuildWithOptions);
      successfulTxs.push(sendTx);
    } catch (e) {
      failedTxs.push(e);
    }
    return {
      success: successfulTxs,
      failure: failedTxs,
    };
  }

  /* MARK: TSS Helpers */

  /**
   * Prebuilds a transaction for a TSS wallet.
   *
   * @param params prebuild transaction options
   */
  private async prebuildTransactionTxRequests(
    params: PrebuildTransactionOptions = {}
  ): Promise<PrebuildTransactionResult> {
    const reqId = params.reqId || new RequestTracer();
    this.bitgo.setRequestTracer(reqId);
    const apiVersion = getTxRequestApiVersion(this, params.apiVersion);
    // Two options different implementations of fees seems to now be supported, for now we will support both to be backwards compatible
    // TODO(BG-59685): deprecate one of these so that we have a single way to pass fees
    let feeOptions;
    if (params.feeOptions) {
      feeOptions = params.feeToken ? { ...params.feeOptions, feeToken: params.feeToken } : params.feeOptions;
    } else if (params.gasPrice !== undefined || params.eip1559 !== undefined) {
      feeOptions =
        params.gasPrice !== undefined
          ? {
              gasPrice: params.gasPrice,
              gasLimit: params.gasLimit,
              ...(params.feeToken !== undefined && { feeToken: params.feeToken }),
            }
          : {
              maxFeePerGas: Number(params.eip1559?.maxFeePerGas),
              maxPriorityFeePerGas: Number(params.eip1559?.maxPriorityFeePerGas),
              gasLimit: params.gasLimit,
              ...(params.feeToken !== undefined && { feeToken: params.feeToken }),
            };
    } else if (params.feeToken !== undefined) {
      feeOptions = { feeToken: params.feeToken };
    } else if (params.gasLimit !== undefined) {
      feeOptions = { gasLimit: params.gasLimit };
    } else {
      feeOptions = undefined;
    }

    let txRequest: TxRequest;
    switch (params.type) {
      case 'transfer':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'payment',
            sequenceId: params.sequenceId,
            comment: params.comment,
            recipients: params.recipients || [],
            unifiedRecipientPreference: params.unifiedRecipientPreference,
            memo: params.memo,
            nonce: params.nonce,
            feeOptions,
            feeToken: params.feeToken,
            custodianTransactionId: params.custodianTransactionId,
            // SIMD-0296/0385 wire version for structured intents (SOL only).
            version: params.version,
            unspents: params.unspents,
            senderAddress: params.senderAddress,
            isTestTransaction: params.isTestTransaction,
            isWalletConnectTx: params.isWalletConnectTx as boolean | undefined,
            videoApprovers: params.videoApprovers,
            ...(params.attestation !== undefined && { attestation: params.attestation }),
          },
          apiVersion,
          params.preview
        );
        break;
      case 'transfertoken':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            isTss: params.isTss,
            intentType: 'transferToken',
            recipients: params.recipients || [],
            nonce: params.nonce,
            feeOptions,
            feeToken: params.feeToken,
            unspents: params.unspents,
            sequenceId: params.sequenceId,
            videoApprovers: params.videoApprovers,
            ...(params.attestation !== undefined && { attestation: params.attestation }),
          },
          apiVersion,
          params.preview
        );
        break;
      case 'enabletoken':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'enableToken',
            recipients: params.recipients || [],
            enableTokens: params.enableTokens,
            configureAccount: params.configureAccount,
            memo: params.memo,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'disabletoken':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'disableToken',
            recipients: params.recipients || [],
            enableTokens: params.enableTokens,
            memo: params.memo,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'closeAssociatedTokenAccount':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'closeAssociatedTokenAccount',
            recipients: params.recipients || [],
            memo: params.memo,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'acceleration':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'acceleration',
            comment: params.comment,
            lowFeeTxid: params.lowFeeTxid,
            receiveAddress: params.receiveAddress,
            feeOptions,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'fillNonce':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'fillNonce',
            comment: params.comment,
            nonce: params.nonce,
            receiveAddress: params.receiveAddress,
            feeOptions,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'tokenApproval':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'tokenApproval',
            tokenName: params.tokenName,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'wrapApprove':
      case 'wrap':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: params.type === 'wrap' ? 'wrap' : 'wrapApprove',
            wrapParams: params.wrapParams as { tokenName: string; amount: string },
            feeOptions,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'confidentialTransfer':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'confidentialTransfer',
            sequenceId: params.sequenceId,
            comment: params.comment,
            recipients: params.recipients || [],
            tokenName: params.tokenName,
            operation: params.operation,
            amount: typeof params.amount === 'string' ? params.amount : undefined,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'unwrap':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'unwrap',
            unwrapParams: params.unwrapParams as { tokenName: string; amount: string },
            feeOptions,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'createAccount':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'createAccount',
            recipients: params.recipients || [],
          },
          apiVersion,
          params.preview
        );
        break;
      case 'transferAccept': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'transferAccept',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cosignDelegationAccept': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cosignDelegationAccept',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'allocationAllocate': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'allocationAllocate',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'transferReject': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'transferReject',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'transferOfferWithdrawn': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'transferOfferWithdrawn',
            transferOfferId: params.transferOfferId,
            sequenceId: params.transferOfferId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'allocationOfferWithdrawn': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'allocationOfferWithdrawn',
            transferOfferId: params.transferOfferId,
            sequenceId: params.transferOfferId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonEndInvestorOnboardingOffer': {
        if (!params.endInvestorPartyId) {
          throw new Error('endInvestorPartyId is required for cantonEndInvestorOnboardingOffer intent');
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonEndInvestorOnboardingOffer',
            endInvestorPartyId: params.endInvestorPartyId,
            comment: params.comment,
            sequenceId: params.sequenceId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonEndInvestorOnboardingAccept': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonEndInvestorOnboardingAccept',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonEndInvestorOnboardingReject': {
        if (!params.reason) {
          throw new Error('reason is required for cantonEndInvestorOnboardingReject intent');
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonEndInvestorOnboardingReject',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
            reason: params.reason,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonEndInvestorOnboardingCancel': {
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonEndInvestorOnboardingCancel',
            txRequestId: params.txRequestId,
            sequenceId: params.txRequestId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonEndInvestorOffboarding': {
        if (!params.endInvestorPartyId) {
          throw new Error('endInvestorPartyId is required for cantonEndInvestorOffboarding intent');
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonEndInvestorOffboarding',
            endInvestorPartyId: params.endInvestorPartyId,
            comment: params.comment,
            sequenceId: params.sequenceId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonParticipantOnboardingRequest': {
        if (
          !params.operator ||
          !params.provider ||
          !params.compliance ||
          !params.registrar ||
          !params.clientOnboarder
        ) {
          throw new Error(
            'operator, provider, compliance, registrar, and clientOnboarder are required for cantonParticipantOnboardingRequest intent'
          );
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonParticipantOnboardingRequest',
            operator: params.operator,
            provider: params.provider,
            compliance: params.compliance,
            registrar: params.registrar,
            clientOnboarder: params.clientOnboarder,
            expirationIso: params.expirationIso,
            comment: params.comment,
            sequenceId: params.sequenceId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonParticipantAllowListAdd':
      case 'cantonParticipantAllowListRemove': {
        if (!params.endInvestorPartyIds || params.endInvestorPartyIds.length === 0) {
          throw new Error(`endInvestorPartyIds is required for ${params.type} intent`);
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: params.type,
            endInvestorPartyIds: params.endInvestorPartyIds,
            participantPartyId: params.participantPartyId,
            participantServiceCid: params.participantServiceCid,
            allowListCid: params.allowListCid,
            credentialCids: params.credentialCids,
            comment: params.comment,
            sequenceId: params.sequenceId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonBroadridgeStandingDelegation': {
        if (!params.executorPartyId) {
          throw new Error('executorPartyId is required for cantonBroadridgeStandingDelegation intent');
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonBroadridgeStandingDelegation',
            executorPartyId: params.executorPartyId,
            comment: params.comment,
            sequenceId: params.sequenceId,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonGovernanceLockCreate': {
        if (!params.cantonGovernanceLockParams) {
          throw new Error('cantonGovernanceLockParams is required for cantonGovernanceLockCreate intent');
        }
        const { amount, ...lockParams } = params.cantonGovernanceLockParams;
        // The intent carries the amount as a plain Canton base-unit integer string; the
        // shared { value, symbol } component shape is unwrapped here.
        const amountString = typeof amount === 'string' ? amount : amount.value;
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonGovernanceLockCreate',
            cantonGovernanceLockParams: { ...lockParams, amount: amountString },
            sequenceId: params.sequenceId,
            comment: params.comment,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonGovernanceLockUnlock': {
        if (!params.cantonGovernanceLockUnlockParams) {
          throw new Error('cantonGovernanceLockUnlockParams is required for cantonGovernanceLockUnlock intent');
        }
        const { unlockAmount, ...unlockParams } = params.cantonGovernanceLockUnlockParams;
        // The intent carries the amount as a plain Canton base-unit integer string; the
        // shared { value, symbol } component shape is unwrapped here.
        const unlockAmountString = typeof unlockAmount === 'string' ? unlockAmount : unlockAmount.value;
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonGovernanceLockUnlock',
            cantonGovernanceLockUnlockParams: { ...unlockParams, unlockAmount: unlockAmountString },
            sequenceId: params.sequenceId,
            comment: params.comment,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonGovernanceLockProvisionalUnlock': {
        if (!params.cantonGovernanceLockProvisionalUnlockParams) {
          throw new Error(
            'cantonGovernanceLockProvisionalUnlockParams is required for cantonGovernanceLockProvisionalUnlock intent'
          );
        }
        const { unlockAmount, ...provisionalUnlockParams } = params.cantonGovernanceLockProvisionalUnlockParams;
        const provisionalUnlockAmount = typeof unlockAmount === 'string' ? unlockAmount : unlockAmount.value;
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonGovernanceLockProvisionalUnlock',
            cantonGovernanceLockProvisionalUnlockParams: {
              ...provisionalUnlockParams,
              unlockAmount: provisionalUnlockAmount,
            },
            sequenceId: params.sequenceId,
            comment: params.comment,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'cantonCommand': {
        if (!params.cantonCommandParams) {
          throw new Error('cantonCommandParams is required for cantonCommand intent');
        }
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'cantonCommand',
            cantonCommandParams: params.cantonCommandParams,
            tokenName: params.tokenName,
            sequenceId: params.sequenceId,
            comment: params.comment,
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'customTx':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'customTx',
            sequenceId: params.sequenceId,
            comment: params.comment,
            solInstructions: params.solInstructions,
            solVersionedTransactionData: params.solVersionedTransactionData,
            aptosCustomTransactionParams: params.aptosCustomTransactionParams,
            rawTx: params.rawTx,
            recipients: params.recipients || [],
            nonce: params.nonce,
            memo: params.memo,
            feeOptions,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'bridgeFunds':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'bridgeFunds',
            sequenceId: params.sequenceId,
            comment: params.comment,
            amount: params.intentAmount,
            nonce: params.nonce,
            feeOptions,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'Export':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'export',
            sequenceId: params.sequenceId,
            comment: params.comment,
            recipients: params.recipients || [],
            nonce: params.nonce,
            feeOptions,
            feeToken: params.feeToken,
          },
          apiVersion,
          params.preview
        );
        break;
      case 'Import':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'import',
            sequenceId: params.sequenceId,
            comment: params.comment,
            recipients: params.recipients || [],
          },
          apiVersion,
          params.preview
        );
        break;
      case 'ImportToC':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'importtoc',
            sequenceId: params.sequenceId,
            comment: params.comment,
            recipients: params.recipients || [],
          },
          apiVersion,
          params.preview
        );
        break;
      case 'defiApprove':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'defi-approve',
            defiParams: params.defiParams as {
              vaultId: string;
              amount: string;
            },
          },
          apiVersion,
          params.preview
        );
        break;
      case 'defiDeposit':
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'defi-deposit',
            defiParams: params.defiParams as {
              vaultId: string;
              amount: string;
              operationId?: string;
            },
          },
          apiVersion,
          params.preview
        );
        break;
      case 'defiWithdraw': {
        const defiWithdrawParams = decodeWithCodec(
          t.type({ vaultId: t.string, amount: BigIntFromString }),
          params.defiParams,
          'defiWithdraw.defiParams'
        );
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: 'defi-withdraw',
            defiParams: { ...defiWithdrawParams, amount: defiWithdrawParams.amount.toString() },
          },
          apiVersion,
          params.preview
        );
        break;
      }
      case 'wrapNative':
      case 'unwrapNative': {
        // WETH9 amounts are 18dp and exceed Number.MAX_SAFE_INTEGER, so amount is
        // decoded as a numeric string and handed on as a string, never a number.
        const wrapNativeParams = decodeWithCodec(
          t.type({ vaultId: t.string, amount: BigIntFromString }),
          params.defiParams,
          `${params.type}.defiParams`
        );
        txRequest = await this.tssUtils!.prebuildTxWithIntent(
          {
            reqId,
            intentType: params.type === 'wrapNative' ? 'wrap-native' : 'unwrap-native',
            defiParams: { ...wrapNativeParams, amount: wrapNativeParams.amount.toString() },
          },
          apiVersion,
          params.preview
        );
        break;
      }
      default:
        throw new Error(`transaction type not supported: ${params.type}`);
    }

    let unsignedTx: EddsaUnsignedTransaction;

    if (txRequest.apiVersion === 'full') {
      if (txRequest.transactions?.length !== 1) {
        throw new Error(`Expected a single unsigned tx for tx request with id: ${txRequest.txRequestId}`);
      }

      unsignedTx = txRequest.transactions[0].unsignedTx;
    } else {
      if (txRequest.unsignedTxs.length !== 1) {
        throw new Error(`Expected a single unsigned tx for tx request with id: ${txRequest.txRequestId}`);
      }
      unsignedTx = txRequest.unsignedTxs[0];
    }

    // A shield or an unshield names its amount at the top level. It is not a build param of any other coin, so it is
    // kept here only for this type: a preview prebuild is re-created from its buildParams when it is sent.
    const isCantonAllowList =
      params.type === 'cantonParticipantAllowListAdd' || params.type === 'cantonParticipantAllowListRemove';
    const whitelistedParams = {
      ..._.pick(params, this.prebuildWhitelistedParams()),
      ...(params.type === 'confidentialTransfer' && params.amount !== undefined && { amount: params.amount }),
      ...(isCantonAllowList && {
        ...(params.endInvestorPartyIds !== undefined && { endInvestorPartyIds: params.endInvestorPartyIds }),
        ...(params.participantPartyId !== undefined && { participantPartyId: params.participantPartyId }),
        ...(params.participantServiceCid !== undefined && { participantServiceCid: params.participantServiceCid }),
        ...(params.allowListCid !== undefined && { allowListCid: params.allowListCid }),
        ...(params.credentialCids !== undefined && { credentialCids: params.credentialCids }),
      }),
    };
    return {
      walletId: this.id(),
      wallet: this,
      txRequestId: txRequest.txRequestId,
      txHex: unsignedTx.serializedTxHex,
      buildParams: whitelistedParams,
      feeInfo: unsignedTx.feeInfo,
      ...(txRequest.pendingApprovalId && {
        pendingApprovalId: txRequest.pendingApprovalId,
      }),
    };
  }

  /**
   * Signs a transaction from a TSS EdDSA wallet using external signer.
   *
   * @param params signing options
   */
  private async signTransactionTssExternalSignerEdDSA(
    params: WalletSignTransactionOptions = {},
    coin: IBaseCoin
  ): Promise<TxRequest> {
    let txRequestId = '';
    if (params.txRequestId) {
      txRequestId = params.txRequestId;
    } else if (params.txPrebuild && params.txPrebuild.txRequestId) {
      txRequestId = params.txPrebuild.txRequestId;
    } else {
      throw new Error('TxRequestId required to sign TSS transactions with External Signer.');
    }

    if (!params.customCommitmentGeneratingFunction) {
      throw new Error('Generator function for commitment required to sign transactions with External Signer.');
    }

    if (!params.customRShareGeneratingFunction) {
      throw new Error('Generator function for R share required to sign transactions with External Signer.');
    }

    if (!params.customGShareGeneratingFunction) {
      throw new Error('Generator function for G share required to sign transactions with External Signer.');
    }

    assert(this.tssUtils, 'tssUtils must be defined');
    // adding this to rebuild the transaction just before signing for EdDSA transaction using external signer
    const reqId = params.reqId || undefined;
    await this.tssUtils.deleteSignatureShares(txRequestId, reqId);

    try {
      return await this.tssUtils.signEddsaTssUsingExternalSigner(
        txRequestId,
        params.customCommitmentGeneratingFunction,
        params.customRShareGeneratingFunction,
        params.customGShareGeneratingFunction,
        reqId,
        params.attestation
      );
    } catch (e) {
      debug('failed to sign transaction %O', e);
      throw e;
    }
  }

  /**
   * Signs and sends a transaction request from a TSS (hot) wallet, or a SMC (cold) wallet with an external signer.
   * Meant to be used for a transaction request where the signing process is aborted.
   *
   * Always clears any existing signature shares before signing, for both full and lite transaction
   * requests, so a resumed/retried sign (including one picked up by a different user than whoever
   * last touched this transaction request) restarts cleanly instead of building on stale shares.
   *
   * @param params
   *    txRequestId - The ID of the transaction request.
   *    walletPassphrase - The passphrase for the wallet.
   *    isTxRequestFull - Flag indicating if the transaction request is full.
   * @returns A promise that resolves to a SignedTransaction.
   */
  public async signAndSendTxRequest(params: SignAndSendTxRequestOptions): Promise<SignedTransaction> {
    await this.tssUtils?.deleteSignatureShares(params.txRequestId);

    // Clearing shares above resets the request to its first signing round, so the attestation
    // rides on round one. It is not sent with the lite submit below: round one consumes its nonce.
    const ret = await this.getUserKeyAndSignTssTransaction({
      walletPassphrase: params.walletPassphrase,
      txRequestId: params.txRequestId,
      ...(params.attestation !== undefined && { attestation: params.attestation }),
    });
    if (!params.isTxRequestFull) {
      // It is assumed that if its not a full tx request, then it is a lite tx request
      const submitTx = await this.submitTransaction({
        txRequestId: params.txRequestId,
      });
      return submitTx;
    }
    return ret;
  }

  /**
   * Signs the message of a full (apiVersion === 'full') message-sign
   * transaction request from a TSS wallet whose user signing material is
   * held server-side and decryptable via wallet passphrase (hot wallets —
   * there is no distinct warm wallet type). Meant to be used for a
   * message-sign request whose signing was parked behind a pending approval
   * by the message-signing policy and resumed after the approval was
   * resolved. Message-sign transaction requests are full-only: the lite
   * (deprecated) request flow never carries messages.
   *
   * Cold / external-signer wallets do not use this method: they resume via
   * wallet.signMessage({ message: { ..., txRequestId }, prv }), which routes
   * through the same pendingApproval guard and message signing path.
   *
   * Unlike signAndSendTxRequest, this signs through the message path
   * (signTxRequestForMessage with the WP-persisted messageEncoded); the
   * transaction signer has no transaction to sign on a message-only request.
   * The method only signs — delivery of the signature to the requestor is
   * completed server-side once the signature shares are ingested.
   *
   * If the request is still parked behind a pending approval (txRequest
   * state 'pendingApproval'), resolves with the pendingApprovalId instead
   * of signing (same contract as signMessage/signTypedData).
   *
   * @param params
   *    txRequestId - The ID of the message-sign transaction request.
   *    walletPassphrase - The passphrase for the wallet.
   *    reqId - Optional request tracer.
   * @returns A promise that resolves to a SignedMessage.
   */
  public async signAndSendMessageTxRequest(params: SignAndSendMessageTxRequestOptions): Promise<SignedMessage> {
    if (this._wallet.multisigType !== 'tss') {
      throw new Error('Message signing only supported for TSS wallets');
    }
    const reqId = params.reqId ?? new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    const keychains = await this.getKeychainsAndValidatePassphrase({
      reqId,
      walletPassphrase: params.walletPassphrase,
    });
    const userKeychain = keychains[0];
    if (!userKeychain || !userKeychain.encryptedPrv) {
      throw new Error('the user keychain does not have property encryptedPrv');
    }

    const txRequest = await getTxRequest(this.bitgo, this.id(), params.txRequestId, reqId);

    // The message-signing policy may still park the request behind a pending
    // approval; resolve with the pendingApprovalId instead of signing.
    if (this.tssUtils?.isPendingApprovalTxRequestFull(txRequest)) {
      assert(txRequest.pendingApprovalId, 'Unable to find pendingApprovalId on a pendingApproval-state txRequest');
      return {
        state: 'pendingApproval',
        coin: this.coin(),
        messageRaw: txRequest.messages?.[0]?.messageRaw ?? '',
        txRequestId: txRequest.txRequestId,
        pendingApprovalId: txRequest.pendingApprovalId,
      };
    }

    assert(
      txRequest.messages && txRequest.messages.length > 0,
      'Unable to find messages in txRequest for message signing'
    );
    const message = txRequest.messages[0];
    const messageEncoded = message.messageEncoded;
    assert(messageEncoded, 'Unable to find messageEncoded in txRequest message');

    const signedMessageRequest = await this.tssUtils!.signTxRequestForMessage({
      txRequest,
      prv: await this.getUserPrv({
        keychain: userKeychain,
        walletPassphrase: params.walletPassphrase,
      }),
      reqId,
      messageRaw: message.messageRaw,
      messageEncoded,
      bufferToSign: Buffer.from(messageEncoded, 'hex'),
    });
    assert(signedMessageRequest.messages, 'Unable to find messages in signedMessageRequest');
    assert(signedMessageRequest.messages[0].txHash, 'Unable to find txHash in signedMessageRequest.messages');
    const signedState = signedMessageRequest.state;
    if (signedState !== 'delivered') {
      throw new Error(`Unexpected txRequest state after message signing: ${signedState}`);
    }
    return {
      state: signedState,
      coin: this.coin(),
      txHash: signedMessageRequest.messages[0].txHash,
      signature: signedMessageRequest.messages[0].txHash,
      messageRaw: message.messageRaw,
      messageEncoded,
      txRequestId: signedMessageRequest.txRequestId,
    };
  }

  /**
   * Ensures signature shares are in a clean state before signing a transaction.
   * Automatically deletes signature shares for Full TxRequests before signing to prevent
   * issues with stale or partial signatures.
   * Use this for Express API and other integrations that need automatic cleanup of signatures.
   *
   * @param params - signing options
   * @returns signed transaction
   */
  public async ensureCleanSigSharesAndSignTransaction(
    params: WalletSignTransactionOptions = {}
  ): Promise<SignedTransaction | TxRequest> {
    const txRequestId = params.txRequestId || params.txPrebuild?.txRequestId;

    if (txRequestId && this.tssUtils && this.multisigType() === 'tss') {
      const txRequest = await this.tssUtils.getTxRequest(txRequestId);

      // Always clean signature shares for Full TxRequests before signing
      const isFull =
        txRequest.apiVersion === 'full' &&
        ((txRequest.transactions ?? []).length > 0 || (txRequest.messages ?? []).length > 0);

      if (isFull) {
        await this.tssUtils.deleteSignatureShares(txRequestId);
      }
    }

    return this.signTransaction(params);
  }

  /**
   * Signs a transaction from a TSS ECDSA wallet using external signer.
   *
   * @param params signing options
   */
  private async signTransactionTssExternalSignerECDSA(
    coin: IBaseCoin,
    params: WalletSignTransactionOptions = {}
  ): Promise<TxRequest> {
    let txRequestId = '';
    if (params.txRequestId) {
      txRequestId = params.txRequestId;
    } else if (params.txPrebuild && params.txPrebuild.txRequestId) {
      txRequestId = params.txPrebuild.txRequestId;
    } else {
      throw new Error('TxRequestId required to sign TSS transactions with External Signer.');
    }

    if (!params.customPaillierModulusGeneratingFunction) {
      throw new Error('Generator function for paillier modulus required to sign transactions with External Signer.');
    }

    if (!params.customKShareGeneratingFunction) {
      throw new Error('Generator function for K share required to sign transactions with External Signer.');
    }

    if (!params.customMuDeltaShareGeneratingFunction) {
      throw new Error('Generator function for MuDelta share required to sign transactions with External Signer.');
    }

    if (!params.customSShareGeneratingFunction) {
      throw new Error('Generator function for S share required to sign transactions with External Signer.');
    }

    assert(this.tssUtils, 'tssUtils must be defined');
    try {
      return await this.tssUtils.signEcdsaTssUsingExternalSigner(
        {
          txRequest: txRequestId,
          reqId: params.reqId || new RequestTracer(),
          attestation: params.attestation,
        },
        RequestType.tx,
        params.customPaillierModulusGeneratingFunction,
        params.customKShareGeneratingFunction,
        params.customMuDeltaShareGeneratingFunction,
        params.customSShareGeneratingFunction
      );
    } catch (e) {
      debug('failed to sign transaction %O', e);
      throw e;
    }
  }

  /**
   * Signs a transaction from a TSS EdDSA MPCv2 wallet using external signer.
   *
   * @param params signing options
   */
  private async signTransactionTssExternalSignerEdDSAMPCv2(
    coin: IBaseCoin,
    params: WalletSignTransactionOptions = {}
  ): Promise<TxRequest> {
    let txRequestId = '';
    if (params.txRequestId) {
      txRequestId = params.txRequestId;
    } else if (params.txPrebuild && params.txPrebuild.txRequestId) {
      txRequestId = params.txPrebuild.txRequestId;
    } else {
      throw new Error('TxRequestId required to sign TSS transactions with External Signer.');
    }

    if (!params.customEddsaMPCv2SigningRound1GenerationFunction) {
      throw new Error(
        'Generator function for EdDSA MPCv2 Round 1 share required to sign transactions with External Signer.'
      );
    }

    if (!params.customEddsaMPCv2SigningRound2GenerationFunction) {
      throw new Error(
        'Generator function for EdDSA MPCv2 Round 2 share required to sign transactions with External Signer.'
      );
    }

    if (!params.customEddsaMPCv2SigningRound3GenerationFunction) {
      throw new Error(
        'Generator function for EdDSA MPCv2 Round 3 share required to sign transactions with External Signer.'
      );
    }

    assert(this.tssUtils, 'tssUtils must be defined');
    try {
      return await this.tssUtils.signEddsaMPCv2TssUsingExternalSigner(
        {
          txRequest: txRequestId,
          reqId: params.reqId || new RequestTracer(),
          attestation: params.attestation,
        },
        params.customEddsaMPCv2SigningRound1GenerationFunction,
        params.customEddsaMPCv2SigningRound2GenerationFunction,
        params.customEddsaMPCv2SigningRound3GenerationFunction
      );
    } catch (e) {
      debug('failed to sign transaction %O', e);
      throw e;
    }
  }

  /**
   * Signs a transaction from a TSS ECDSA wallet using external signer.
   *
   * @param params signing options
   */
  private async signTransactionTssExternalSignerECDSAMPCv2(
    coin: IBaseCoin,
    params: WalletSignTransactionOptions = {}
  ): Promise<TxRequest> {
    let txRequestId = '';
    if (params.txRequestId) {
      txRequestId = params.txRequestId;
    } else if (params.txPrebuild && params.txPrebuild.txRequestId) {
      txRequestId = params.txPrebuild.txRequestId;
    } else {
      throw new Error('TxRequestId required to sign TSS transactions with External Signer.');
    }

    if (!params.customMPCv2SigningRound1GenerationFunction) {
      throw new Error('Generator function for MPCv2 Round 1 share required to sign transactions with External Signer.');
    }

    if (!params.customMPCv2SigningRound2GenerationFunction) {
      throw new Error('Generator function for MPCv2 Round 2 share required to sign transactions with External Signer.');
    }

    if (!params.customMPCv2SigningRound3GenerationFunction) {
      throw new Error('Generator function for MPCv2 Round 3 share required to sign transactions with External Signer.');
    }

    assert(this.tssUtils, 'tssUtils must be defined');
    try {
      return await this.tssUtils.signEcdsaMPCv2TssUsingExternalSigner(
        {
          txRequest: txRequestId,
          reqId: params.reqId || new RequestTracer(),
          attestation: params.attestation,
        },
        params.customMPCv2SigningRound1GenerationFunction,
        params.customMPCv2SigningRound2GenerationFunction,
        params.customMPCv2SigningRound3GenerationFunction
      );
    } catch (e) {
      debug('failed to sign transaction %O', e);
      throw e;
    }
  }

  /**
   * Signs a transaction from a TSS wallet.
   *
   * @param params signing options
   */
  private async signTransactionTss(params: WalletSignTransactionOptions = {}): Promise<SignedTransaction> {
    if (!params.txPrebuild) {
      throw new Error('txPrebuild required to sign transactions with TSS');
    }

    if (!params.txPrebuild.txRequestId) {
      throw new Error('txRequestId required to sign transactions with TSS');
    }

    if (!params.prv) {
      throw new Error('prv required to sign transactions with TSS');
    }

    const txRequest: string | TxRequest = params.txPrebuild.txRequestId;
    const txParams: TransactionParams | undefined = params.txPrebuild.buildParams;

    try {
      return await this.tssUtils!.signTxRequest({
        txRequest,
        txParams,
        prv: params.prv,
        reqId: params.reqId || new RequestTracer(),
        apiVersion: params.apiVersion,
        ...(params.attestation !== undefined && { attestation: params.attestation }),
      });
    } catch (e) {
      debug('failed to sign transaction %O', e);
      throw e;
    }
  }

  /**
   * Signs a message from a TSS wallet.
   *
   * @param params signing options
   */
  private async signMessageTss(params: WalletSignMessageOptions = {}): Promise<SignedMessage> {
    if (!params.reqId) {
      params.reqId = new RequestTracer();
    }

    if (!params.prv) {
      throw new Error('prv required to sign message with TSS');
    }

    let txRequest;
    assert(params.message, 'message required for message signing');
    const messageRaw = params.message.messageRaw;

    if (!params.message.txRequestId) {
      const intentOption: IntentOptionsForMessage = {
        custodianMessageId: params.custodianMessageId,
        reqId: params.reqId,
        intentType: 'signMessage',
        isTss: true,
        messageRaw,
        messageStandardType: params.message.messageStandardType,
        signerAddress: params.message.signerAddress,
        preparedTransaction: params.message.preparedTransaction,
        ...(params.isWalletConnectTx !== undefined && { isWalletConnectTx: params.isWalletConnectTx }),
      };
      txRequest = await this.tssUtils!.buildSignMessageRequest(intentOption);
      params.message.txRequestId = txRequest.txRequestId;
    } else {
      txRequest = await getTxRequest(this.bitgo, this.id(), params.message.txRequestId, params.reqId);
    }

    // A message-signing policy can park the request behind a pending approval.
    // Signing cannot proceed until the approval is resolved; surface the
    // pendingApprovalId instead of attempting MPC rounds against a parked request
    // (which would fail at send with a pendingDelivery state error).
    if (this.tssUtils!.isPendingApprovalTxRequestFull(txRequest)) {
      assert(txRequest.pendingApprovalId, 'Unable to find pendingApprovalId on a pendingApproval-state txRequest');
      return {
        state: 'pendingApproval',
        coin: this.coin(),
        messageRaw,
        txRequestId: txRequest.txRequestId,
        pendingApprovalId: txRequest.pendingApprovalId,
      };
    }

    assert(
      txRequest.messages && txRequest.messages.length > 0,
      'Unable to find messages in txRequest for message signing'
    );
    const messageEncoded = txRequest.messages[0].messageEncoded;

    const signedMessageRequest = await this.tssUtils!.signTxRequestForMessage({
      txRequest,
      prv: params.prv,
      reqId: params.reqId || new RequestTracer(),
      messageRaw,
      messageEncoded,
      bufferToSign: Buffer.from(messageEncoded, 'hex'),
    });
    assert(signedMessageRequest.messages, 'Unable to find messages in signedMessageRequest');
    if (this.baseCoin.getFamily() === CoinFamily.ETH) {
      assert(
        signedMessageRequest.messages[0].combineSigShare,
        'Unable to find combineSigShare in signedMessageRequest.messages'
      );
    }
    const { txHash } = signedMessageRequest.messages[0];
    assert(txHash, 'Unable to find txHash in signedMessageRequest.messages');
    // messageRaw on the signed request is the WP-persisted payload that was validated and
    // encoded before signing; the caller's echo is unverifiable on the resume path.
    const signedMessageRaw = signedMessageRequest.messages[0].messageRaw ?? messageRaw;
    const signedState = signedMessageRequest.state;
    if (signedState !== 'delivered') {
      throw new Error(`Unexpected txRequest state after message signing: ${signedState}`);
    }
    return {
      state: signedState,
      coin: this.coin(),
      txHash,
      signature: txHash,
      messageRaw: signedMessageRaw,
      messageEncoded,
      txRequestId: signedMessageRequest.txRequestId,
    };
  }

  /**
   * Signs a typed data from a TSS wallet.
   * @param params
   * @private
   */
  private async signTypedDataTss(params: WalletSignTypedDataOptions): Promise<SignedMessage> {
    if (!params.reqId) {
      params.reqId = new RequestTracer();
    }
    if (!params.prv) {
      throw new Error('prv required to sign typed data with TSS');
    }

    let txRequest;
    assert(params.typedData, 'typedData required for typed data signing');
    if (!params.typedData.txRequestId) {
      const intentOptions: IntentOptionsForTypedData = {
        custodianMessageId: params.custodianMessageId,
        reqId: params.reqId,
        intentType: 'signTypedStructuredData',
        isTss: true,
        typedDataRaw: params.typedData.typedDataRaw,
        typedDataEncoded: params.typedData.typedDataEncoded!.toString('hex'),
        ...(params.isWalletConnectTx !== undefined && { isWalletConnectTx: params.isWalletConnectTx }),
      };
      txRequest = await this.tssUtils!.createTxRequestWithIntentForTypedDataSigning(intentOptions);
      params.typedData.txRequestId = txRequest.txRequestId;
    } else {
      txRequest = await getTxRequest(this.bitgo, this.id(), params.typedData.txRequestId, params.reqId);
    }

    // A message-signing policy can park the request behind a pending approval.
    // Signing cannot proceed until the approval is resolved; surface the
    // pendingApprovalId instead of attempting MPC rounds against a parked request.
    if (this.tssUtils!.isPendingApprovalTxRequestFull(txRequest)) {
      assert(txRequest.pendingApprovalId, 'Unable to find pendingApprovalId on a pendingApproval-state txRequest');
      return {
        state: 'pendingApproval',
        coin: this.coin(),
        messageRaw: params.typedData.typedDataRaw,
        txRequestId: txRequest.txRequestId,
        pendingApprovalId: txRequest.pendingApprovalId,
      };
    }

    const signedTypedDataRequest = await this.tssUtils!.signTxRequestForMessage({
      txRequest,
      prv: params.prv,
      reqId: params.reqId || new RequestTracer(),
      messageRaw: JSON.stringify(params.typedData.typedDataRaw),
      messageEncoded: params.typedData.typedDataEncoded!.toString('hex'),
      bufferToSign: params.typedData.typedDataEncoded!,
    });
    assert(signedTypedDataRequest.messages, 'Unable to find messages in signedTypedDataRequest');
    assert(
      signedTypedDataRequest.messages[0].combineSigShare,
      'Unable to find combineSigShare in signedTypedDataRequest.messages'
    );
    const { txHash } = signedTypedDataRequest.messages[0];
    assert(txHash, 'Unable to find txHash in signedTypedDataRequest.messages');
    const signedState = signedTypedDataRequest.state;
    if (signedState !== 'delivered') {
      throw new Error(`Unexpected txRequest state after typed data signing: ${signedState}`);
    }
    return {
      state: signedState,
      coin: this.coin(),
      txHash,
      signature: txHash,
      messageRaw: params.typedData.typedDataRaw,
      messageEncoded: params.typedData.typedDataEncoded!.toString('hex'),
      txRequestId: signedTypedDataRequest.txRequestId,
    };
  }

  /**
   * Builds, signs, and sends a transaction from a TSS wallet.
   *
   * @param params send options
   */
  private async sendManyTxRequests(params: SendManyOptions = {}): Promise<any> {
    params.apiVersion = getTxRequestApiVersion(this, params.apiVersion);

    const signedTransaction = (await this.prebuildAndSignTransaction(params)) as SignedTransactionRequest;
    if (!signedTransaction.txRequestId) {
      throw new Error('txRequestId missing from signed transaction');
    }

    if (params.apiVersion === 'full') {
      const latestTxRequest = await getTxRequest(this.bitgo, this.id(), signedTransaction.txRequestId, params.reqId);
      const reqId = params.reqId || new RequestTracer();
      this.bitgo.setRequestTracer(reqId);
      const transfer: {
        state: string;
        pendingApproval?: string;
        txid?: string;
      } = await this.bitgo
        .post(
          this.bitgo.url(
            '/wallet/' + this._wallet.id + '/txrequests/' + signedTransaction.txRequestId + '/transfers',
            2
          )
        )
        .send()
        .result();
      if (latestTxRequest.state === 'pendingApproval') {
        const pendingApprovals = new PendingApprovals(this.bitgo, this.baseCoin);
        const pendingApproval = await pendingApprovals.get({
          id: latestTxRequest.pendingApprovalId,
        });
        return {
          pendingApproval: pendingApproval.toJSON(),
          txRequest: latestTxRequest,
        };
      }
      return {
        transfer,
        txRequest: latestTxRequest,
        txid: (latestTxRequest.transactions ?? [])[0]?.signedTx?.id,
        tx: (latestTxRequest.transactions ?? [])[0]?.signedTx?.tx,
        status: transfer.state,
      };
    }

    const reqId = params.reqId || undefined;
    return this.tssUtils?.sendTxRequest(signedTransaction.txRequestId, reqId);
  }

  /**
   * Send funds from a fee address to a forwarder. Only supports eth-like coins.
   *
   * @param {Object} params - parameters object
   * @param {String} params.forwarderAddress - Address of the forwarder to send funds to.
   * @param {String} params.amount - Amount to send the forwarder (optional). If not given, defaults to sending an estimate of the amount needed for a fund recovery
   * @returns {*}
   */
  public async fundForwarder(params: FundForwardersOptions): Promise<WalletData> {
    if (_.isUndefined(params.forwarderAddress)) {
      throw new Error('forwarder address required');
    }
    const url = this.url('/fundForwarder');
    this._wallet = await this.bitgo.post(url).send(params).result();
    return this._wallet;
  }

  /**
   * Send funds from a fee address to a forwarder.
   *
   * @param {Object} params - parameters object
   * @param {List} params.forwarders - list of fund forwarder options
   * @returns {*}
   */
  public async fundForwarders(params: FundForwarderParams): Promise<WalletData> {
    if (_.isUndefined(params.forwarders) || params.forwarders.length == 0) {
      throw new Error('fund forwarder options required');
    }
    const url = this.url('/fundforwarders');
    this._wallet = await this.bitgo.post(url).send(params).result();
    return this._wallet;
  }

  /**
   * Gets forwarder's balance
   * @param params - optional query parameters
   * @returns List of forwarder address and balance
   * if params is not set then returns low balance forwarders
   */
  public async getForwarderBalance(params?: ForwarderBalanceOptions): Promise<ForwarderBalance[]> {
    const query: ForwarderBalanceOptions = {};
    if (params?.maximumBalance) {
      query.maximumBalance = params?.maximumBalance;
    }

    if (params?.minimumBalance) {
      query.minimumBalance = params?.minimumBalance;
    }

    const url = this.url(`/forwarders/balances`);
    const response = await this.bitgo.get(url).query(query).result();
    return response as ForwarderBalance[];
  }

  /**
   * Gets the ecdsa tss challenges for a wallet.
   * These are static challenges that have been verified by an enterprise admin.
   * Callers should verify that an enterprise admin signed the challenge values before using them.
   *
   * @returns {Promise<WalletEcdsaChallenges>}
   */
  async getChallengesForEcdsaSigning(): Promise<WalletEcdsaChallenges> {
    // note: this is not a coin specific route, we cannot use this.url(..)
    const url = this.bitgo.url(`/wallet/${this.id()}/challenges`, 2);
    return await this.bitgo.get(url).query({}).result();
  }

  private sendTransaction(params: TxSendBody, reqId?: IRequestTracer) {
    // extract the whitelisted params from the top level, in case
    // other invalid params are present that would fail encoding
    // and fall back to the body params
    const whitelistedParams = this.baseCoin.preprocessBuildParams(_.pick(params, whitelistedSendParams));
    const reqTracer = reqId || new RequestTracer();
    this.bitgo.setRequestTracer(reqTracer);
    return postWithCodec(
      this.bitgo,
      this.baseCoin.url('/wallet/' + this.id() + '/tx/send'),
      t.intersection([TxSendBody, t.partial({ locktime: t.number })]),
      whitelistedParams
    ).result();
  }

  private initiateTransaction(params: t.TypeOf<typeof TxInitiateBody>, reqId?: IRequestTracer) {
    // extract the whitelisted params from the top level, in case
    // other invalid params are present that would fail encoding
    // and fall back to the body params
    const whitelistedParams = this.baseCoin.preprocessBuildParams(_.pick(params, whitelistedInitiateParams));
    const reqTracer = reqId || new RequestTracer();
    this.bitgo.setRequestTracer(reqTracer);
    return postWithCodec(
      this.bitgo,
      this.baseCoin.url('/wallet/' + this.id() + '/tx/initiate'),
      TxInitiateBody,
      whitelistedParams
    ).result();
  }

  /**
   * Get wallet keychains and validate passphrase if necessary
   * @param {PrebuildTransactionOptions} params - prebuild transaction options
   * @param {string} params.walletPassphrase - wallet passphrase
   * @param {string} params.reqId - request id for tracing purposes
   * @param {Function} params.customSigningFunction - custom signing function for external signing
   * @returns {Promise<Keychain[]>}
   */
  private async getKeychainsAndValidatePassphrase({
    customSigningFunction,
    walletPassphrase,
    reqId,
  }: PrebuildTransactionOptions & WalletSignTransactionOptions): Promise<Keychain[]> {
    const keychains = await this.baseCoin.keychains().getKeysForSigning({ wallet: this, reqId });
    this.validatedSafeRootKeychain = undefined;

    // Doing a sanity check for password here to avoid doing further work if we know it's wrong
    // we ignore this check with if customSigningFunction is provided
    //  which means that the user is handling the signing in external signing mode
    if (!customSigningFunction && walletPassphrase) {
      const userKeychain = keychains?.[0];
      let keychainToValidate = userKeychain;
      // Owner child keys have no encryptedPrv; check the passphrase against the root key instead.
      if (isSafeChildPublicOnlyKeychain(this.safeId(), userKeychain)) {
        this.validatedSafeRootKeychain = await fetchRootKeychainForSafeChild(this.baseCoin.keychains(), userKeychain);
        keychainToValidate = this.validatedSafeRootKeychain;
      }
      if (keychainToValidate?.encryptedPrv) {
        if (!(await decryptKeychainPrivateKey(this.bitgo, keychainToValidate, walletPassphrase))) {
          this.validatedSafeRootKeychain = undefined;
          throw new IncorrectPasswordError();
        }
      }
    }
    return keychains;
  }

  /**
   * Approve token for use with a batcher contract
   * This function builds, signs, and sends a token approval transaction
   *
   * @param {string} walletPassphrase - The passphrase to be used to decrypt the user key
   * @param {string} tokenName - The name of the token to be approved
   * @returns {Promise<any>} The transaction details
   */
  async approveErc20Token(walletPassphrase: string, tokenName: string): Promise<SubmitTransactionResponse> {
    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    let tokenApprovalBuild;
    try {
      const url = this.baseCoin.url(`/wallet/${this.id()}/token/approval/build`);
      tokenApprovalBuild = await this.bitgo
        .post(url)
        .send({
          tokenName: tokenName,
        })
        .result();
    } catch (e) {
      throw e;
    }

    const keychains = await this.getKeychainsAndValidatePassphrase({
      reqId,
      walletPassphrase,
    });

    const signingParams = {
      txPrebuild: tokenApprovalBuild,
      keychain: keychains[0],
      walletPassphrase,
      reqId,
    };

    const halfSignedTransaction = await this.signTransaction(signingParams);
    const finalTxParams = _.extend({}, halfSignedTransaction);

    return this.sendTransaction(finalTxParams, reqId);
  }

  /**
   * Build token approval transaction for ERC20 tokens
   * If walletPassphrase is provided, also signs and sends the transaction
   *
   * @param {string} tokenName - The name of the token to be approved
   * @param {string} [walletPassphrase] - Optional wallet passphrase for signing and sending
   * @returns {Promise<BuildTokenApprovalResponse | SubmitTransactionResponse>} The token approval build response or transaction details if signed
   */
  async buildErc20TokenApproval(
    tokenName: string,
    walletPassphrase?: string
  ): Promise<BuildTokenApprovalResponse | SubmitTransactionResponse> {
    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    let tokenApprovalBuild: BuildTokenApprovalResponse;
    const url = this.baseCoin.url(`/wallet/${this.id()}/token/approval/build`);
    try {
      tokenApprovalBuild = await this.bitgo
        .post(url)
        .send({
          tokenName: tokenName,
        })
        .result();
    } catch (error) {
      throw new Error(`error building erc20 token approval tx: ${error}`);
    }

    if (!walletPassphrase) {
      return tokenApprovalBuild;
    }

    const keychains = await this.getKeychainsAndValidatePassphrase({
      reqId,
      walletPassphrase,
    });

    const signingParams = {
      txPrebuild: tokenApprovalBuild,
      keychain: keychains[0],
      walletPassphrase,
      reqId,
    };

    const halfSignedTransaction = await this.signTransaction(signingParams);
    const finalTxParams = _.extend({}, halfSignedTransaction);

    return this.sendTransaction(finalTxParams, reqId);
  }
}
