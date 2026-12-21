import assert from 'assert';
import crypto from 'crypto';
import {
  BaseBroadcastTransactionOptions,
  BaseBroadcastTransactionResult,
  BaseCoin,
  BaseTransaction,
  BitGoBase,
  decryptKeychainPrivateKey,
  EDDSAMethods,
  EDDSAMethodTypes,
  EddsaSigningMaterial,
  Environments,
  ErrorNoInputToRecover,
  getEddsaSigningMaterial as sharedGetEddsaSigningMaterial,
  isEddsaSigningMaterial,
  KeyPair,
  MPCAlgorithm,
  MPCRecoveryOptions,
  MPCConsolidationRecoveryOptions,
  MPCSweepRecoveryOptions,
  MPCSweepTxs,
  MPCTx,
  MPCTxs,
  MPCUnsignedTx,
  ParsedTransaction,
  ParseTransactionOptions as BaseParseTransactionOptions,
  RecoveryProviderError,
  RecoveryTxRequest,
  signEddsaMpcV2RecoveryTx,
  SignedTransaction,
  SignTransactionOptions,
  TransactionExplanation,
  TssVerifyAddressOptions,
  VerifyTransactionOptions,
  PopulatedIntent,
  PrebuildTransactionWithIntentOptions,
  MultisigType,
  multisigTypes,
  AuditDecryptedKeyParams,
  verifyEddsaTssWalletAddress,
} from '@bitgo/sdk-core';
import { BaseCoin as StaticsBaseCoin, BaseNetwork, coins, NetworkType, SuiCoin } from '@bitgo/statics';
import { createSuiGrpcClient, SuiGrpcClient } from './lib/grpcClient';
import BigNumber from 'bignumber.js';
import {
  KeyPair as SuiKeyPair,
  TokenTransferTransaction,
  Transaction,
  TransactionBuilder,
  TransactionBuilderFactory,
  TransferTransaction,
} from './lib';
import { assertEqualTransactionBlocks } from './lib/compareTransactionBlocks';
import { referencesGasCoin, withdrawsFromNonSender } from './lib/customTransactionBuilder';
import utils from './lib/utils';
import * as _ from 'lodash';
import { SuiBalanceInfo, SuiObjectInfo, SuiTransactionType } from './lib/iface';
import { CallArg } from './lib/mystenlab/types';
import { ValidDuringExpiration } from './lib/mystenlab/types/sui-bcs';
import {
  DEFAULT_GAS_OVERHEAD,
  DEFAULT_GAS_PRICE,
  DEFAULT_SCAN_FACTOR,
  MAX_GAS_BUDGET,
  MAX_GAS_OBJECTS,
  MAX_OBJECT_LIMIT,
  TOKEN_OBJECT_LIMIT,
} from './lib/constants';
import { auditEddsaPrivateKey, getDerivationPath } from '@bitgo/sdk-lib-mpc';
import nacl from 'tweetnacl';

export interface ExplainTransactionOptions {
  txHex: string;
}

export interface SuiParseTransactionOptions extends BaseParseTransactionOptions {
  txHex: string;
}

interface TransactionOutput {
  address: string;
  amount: string;
}

type TransactionInput = TransactionOutput;

export interface SuiParsedTransaction extends ParsedTransaction {
  // total assets being moved, including fees
  inputs: TransactionInput[];

  // where assets are moved to
  outputs: TransactionOutput[];

  fee: BigNumber;
}

export type SuiTransactionExplanation = TransactionExplanation;

export class Sui extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;
  // The gRPC client wraps a long-lived HTTP/2 channel; memoize one per coin
  // instance instead of paying a TCP+TLS handshake per node call.
  private suiGrpcClientPromise?: Promise<SuiGrpcClient>;
  protected constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Sui(bitgo, staticsCoin);
  }

  /**
   * Factor between the coin's base unit and its smallest subdivison
   */
  public getBaseFactor(): number {
    return 1e9;
  }

  public getChain(): string {
    return 'sui';
  }

  public getFamily(): string {
    return 'sui';
  }

  public getFullName(): string {
    return 'Sui';
  }

  getNetwork(): BaseNetwork {
    return this._staticsCoin.network;
  }

  /** @inheritDoc */
  supportsTss(): boolean {
    return true;
  }

  /** inherited doc */
  getDefaultMultisigType(): MultisigType {
    return multisigTypes.tss;
  }

  getMPCAlgorithm(): MPCAlgorithm {
    return 'eddsa';
  }

  allowsAccountConsolidations(): boolean {
    return true;
  }

  async verifyTransaction(params: VerifyTransactionOptions): Promise<boolean> {
    let totalAmount = new BigNumber(0);
    const { txPrebuild: txPrebuild, txParams: txParams, verification, wallet } = params;
    const rawTx = txPrebuild.txHex;
    if (!rawTx) {
      throw new Error('missing required tx prebuild property txHex');
    }

    if (txParams.type === 'customTx' || txParams.rawTx !== undefined) {
      this.verifyCustomTransaction(txParams.rawTx, rawTx);
    }

    const explainedTx = await this.explainTransaction({ txHex: rawTx });

    if (txParams.recipients && txParams.recipients.length > 0) {
      const filteredRecipients = txParams.recipients?.map((recipient) => {
        const filteredRecipient = _.pick(recipient, ['address', 'amount']);
        filteredRecipient.amount = new BigNumber(filteredRecipient.amount).toFixed();
        return filteredRecipient;
      });
      const filteredOutputs = explainedTx.outputs.map((output) => {
        const filteredOutput = _.pick(output, ['address', 'amount']);
        filteredOutput.amount = new BigNumber(filteredOutput.amount).toFixed();
        return filteredOutput;
      });

      if (!_.isEqual(filteredOutputs, filteredRecipients)) {
        throw new Error('Tx outputs does not match with expected txParams recipients');
      }
      for (const recipients of txParams.recipients) {
        totalAmount = totalAmount.plus(recipients.amount);
      }
      if (!totalAmount.isEqualTo(explainedTx.outputAmount)) {
        throw new Error('Tx total amount does not match with expected total amount field');
      }
    }

    if (verification?.consolidationToBaseAddress) {
      const baseAddress = wallet.coinSpecific()?.baseAddress || wallet.coinSpecific()?.rootAddress;

      for (const output of explainedTx.outputs) {
        if (output.address !== baseAddress) {
          throw new Error('Consolidation transaction output address does not match wallet base address');
        }
      }
    }

    return true;
  }

  /** Checks that the prebuilt customTx runs the caller's rawTx and only fills in gas within bounds */
  private verifyCustomTransaction(expectedRawTx: string | undefined, prebuiltTxHex: string): void {
    if (typeof expectedRawTx !== 'string' || expectedRawTx === '') {
      throw new Error('rawTx is required to verify customTx transaction');
    }
    const expected = Transaction.deserializeSuiTransaction(expectedRawTx);
    const prebuilt = Transaction.deserializeSuiTransaction(Buffer.from(prebuiltTxHex, 'hex').toString('base64'));

    if (prebuilt.sender !== expected.sender) {
      throw new Error('Custom transaction sender does not match expected rawTx sender');
    }
    assertEqualTransactionBlocks(prebuilt.tx, expected.tx);
    if (expected.expiration !== undefined && !_.isEqual(prebuilt.expiration, expected.expiration)) {
      throw new Error('Custom transaction expiration does not match expected rawTx expiration');
    }

    // GasCoin spends the gas payment coins, and a non-sender withdrawal spends the gas owner's balance
    const usesGasCoin = referencesGasCoin(expected.tx.transactions);
    // deserializeSuiTransaction returns unwrapped CallArg inputs
    const spendsGasOwnerFunds = usesGasCoin || withdrawsFromNonSender(expected.tx.inputs as CallArg[]);
    if (spendsGasOwnerFunds && prebuilt.gasData.owner !== expected.gasData.owner) {
      throw new Error('Custom transaction gas owner does not match expected rawTx gas owner');
    }
    if (usesGasCoin && expected.gasData.payment.length === 0) {
      throw new Error('Custom transaction referencing GasCoin must specify explicit gas payment');
    }
    if (usesGasCoin && !_.isEqual(prebuilt.gasData.payment, expected.gasData.payment)) {
      throw new Error('Custom transaction gas payment does not match expected rawTx gas payment');
    }

    const maxBudget = Math.max(expected.gasData.budget, MAX_GAS_BUDGET);
    if (prebuilt.gasData.budget > maxBudget) {
      throw new Error(`Custom transaction gas budget ${prebuilt.gasData.budget} exceeds allowed ${maxBudget}`);
    }
    const maxPrice = Math.max(expected.gasData.price, DEFAULT_GAS_PRICE);
    if (prebuilt.gasData.price > maxPrice) {
      throw new Error(`Custom transaction gas price ${prebuilt.gasData.price} exceeds allowed ${maxPrice}`);
    }
  }

  async isWalletAddress(params: TssVerifyAddressOptions): Promise<boolean> {
    return verifyEddsaTssWalletAddress(
      params,
      (address) => this.isValidAddress(address),
      (publicKey) => this.getAddressFromPublicKey(publicKey)
    );
  }

  async parseTransaction(params: SuiParseTransactionOptions): Promise<SuiParsedTransaction> {
    const transactionExplanation = await this.explainTransaction({ txHex: params.txHex });

    if (!transactionExplanation) {
      throw new Error('Invalid transaction');
    }

    let fee = new BigNumber(0);

    const suiTransaction = transactionExplanation as SuiTransactionExplanation;
    if (suiTransaction.outputs.length <= 0) {
      return {
        inputs: [],
        outputs: [],
        fee,
      };
    }

    const senderAddress = suiTransaction.outputs[0].address;
    if (suiTransaction.fee.fee !== '') {
      fee = new BigNumber(suiTransaction.fee.fee);
    }

    // assume 1 sender, who is also the fee payer
    const inputs = [
      {
        address: senderAddress,
        amount: new BigNumber(suiTransaction.outputAmount).plus(fee).toFixed(),
      },
    ];

    const outputs: TransactionOutput[] = suiTransaction.outputs.map((output) => {
      return {
        address: output.address,
        amount: new BigNumber(output.amount).toFixed(),
      };
    });

    return {
      inputs,
      outputs,
      fee,
    };
  }

  generateKeyPair(seed?: Buffer): KeyPair {
    const keyPair = seed ? new SuiKeyPair({ seed }) : new SuiKeyPair();
    const keys = keyPair.getKeys();
    if (!keys.prv) {
      throw new Error('Missing prv in key generation.');
    }
    return {
      pub: keys.pub,
      prv: keys.prv,
    };
  }

  isValidPub(_: string): boolean {
    throw new Error('Method not implemented.');
  }

  isValidPrv(_: string): boolean {
    throw new Error('Method not implemented.');
  }

  isValidAddress(address: string): boolean {
    return utils.isValidAddress(address);
  }

  signTransaction(_: SignTransactionOptions): Promise<SignedTransaction> {
    throw new Error('Method not implemented.');
  }

  /**
   * Explain a Sui transaction
   * @param params
   */
  async explainTransaction(params: ExplainTransactionOptions): Promise<SuiTransactionExplanation> {
    const factory = this.getBuilder();
    let rebuiltTransaction: BaseTransaction;

    try {
      const transactionBuilder = factory.from(Buffer.from(params.txHex, 'hex').toString('base64'));
      rebuiltTransaction = await transactionBuilder.build();
    } catch {
      throw new Error('Invalid transaction');
    }

    return rebuiltTransaction.explainTransaction();
  }

  private getBuilder(): TransactionBuilderFactory {
    return new TransactionBuilderFactory(coins.get(this.getChain()));
  }

  private getAddressFromPublicKey(derivedPublicKey: string) {
    // TODO(BG-59016) replace with account lib implementation
    return utils.getAddressFromPublicKey(derivedPublicKey);
  }

  /** @inheritDoc */
  async getSignablePayload(serializedTx: string): Promise<Buffer> {
    const factory = this.getBuilder();
    const rebuiltTransaction = await factory.from(serializedTx).build();
    return rebuiltTransaction.signablePayload;
  }

  /**
   * Returns the gRPC endpoint for the Sui network. gRPC is the only supported
   * transport for Sui node interactions: Sui is deprecating JSON-RPC (testnet
   * v1.82.1 onward), so a missing gRPC URL is a configuration error.
   */
  protected getPublicGrpcNodeUrl(): string {
    const url = Environments[this.bitgo.getEnv()].suiGrpcNodeUrl;
    if (!url) {
      throw new Error(
        `suiGrpcNodeUrl is not configured for environment ${this.bitgo.getEnv()}; SUI node calls require a gRPC endpoint`
      );
    }
    return url;
  }

  /**
   * Creates a native-gRPC Sui client for this coin's network.
   */
  protected async getSuiGrpcClient(): Promise<SuiGrpcClient> {
    this.suiGrpcClientPromise ??= (async () => {
      const network = this.getNetwork().type === NetworkType.MAINNET ? 'mainnet' : 'testnet';
      return await createSuiGrpcClient(this.getPublicGrpcNodeUrl(), network);
    })();
    return await this.suiGrpcClientPromise;
  }

  protected async getBalance(owner: string, coinType?: string): Promise<SuiBalanceInfo> {
    const client = await this.getSuiGrpcClient();
    return await utils.getBalance(client, owner, coinType);
  }

  protected async getInputCoins(owner: string, coinType?: string): Promise<SuiObjectInfo[]> {
    const client = await this.getSuiGrpcClient();
    return await utils.getInputCoins(client, owner, coinType);
  }

  protected async getFeeEstimate(txHex: string): Promise<BigNumber> {
    const client = await this.getSuiGrpcClient();
    return await utils.getFeeEstimate(client, txHex);
  }

  /**
   * Builds funds recovery transaction(s) without BitGo
   *
   * @param {MPCRecoveryOptions} params parameters needed to construct and
   * (maybe) sign the transaction
   *
   * @returns {MPCTx | MPCSweepTxs} array of the serialized transaction hex strings and indices
   * of the addresses being swept
   * @param {EddsaSigningMaterial} [precomputedMaterial] signing material detected once by the
   * caller (e.g. recoverConsolidations) to avoid re-decrypting the keycard on every loop iteration
   */
  async recover(params: MPCRecoveryOptions, precomputedMaterial?: EddsaSigningMaterial): Promise<MPCTxs | MPCSweepTxs> {
    if (!params.bitgoKey) {
      throw new Error('missing bitgoKey');
    }
    if (!params.recoveryDestination || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }

    const startIdx = utils.validateNonNegativeNumber(
      0,
      'Invalid starting index to scan for addresses',
      params.startingScanIndex
    );
    const numIterations = utils.validateNonNegativeNumber(20, 'Invalid scanning factor', params.scan);
    const endIdx = startIdx + numIterations;
    const bitgoKey = params.bitgoKey.replace(/\s/g, '');
    const MPC = await EDDSAMethods.getInitializedMpcInstance();

    for (let idx = startIdx; idx < endIdx; idx++) {
      const derivationPath = (params.seed ? getDerivationPath(params.seed) : 'm') + `/${idx}`;
      const derivedPublicKey = MPC.deriveUnhardened(bitgoKey, derivationPath).slice(0, 64);
      const senderAddress = this.getAddressFromPublicKey(derivedPublicKey);
      let availableBalance = new BigNumber(0);
      let fundsInAddressBalance = new BigNumber(0);
      try {
        const balanceInfo = await this.getBalance(senderAddress);
        availableBalance = new BigNumber(balanceInfo.totalBalance);
        fundsInAddressBalance = new BigNumber(balanceInfo.fundsInAddressBalance);
      } catch (e) {
        if (e instanceof RecoveryProviderError) {
          throw e;
        }
        throw new RecoveryProviderError(
          `Failed to query Sui balance for address ${senderAddress} at index ${idx} via ${this.getPublicGrpcNodeUrl()}: ${
            (e as Error).message
          }`,
          e
        );
      }
      if (availableBalance.minus(MAX_GAS_BUDGET).toNumber() <= 0) {
        continue;
      }

      // check for possible token recovery, recover the token provide by user
      if (params.tokenContractAddress) {
        const token = utils.getSuiTokenFromAddress(params.tokenContractAddress!, this.getNetwork()) as SuiCoin;
        if (!token) {
          throw new Error(`Sui Token Package ID not supported.`);
        }
        const coinType = `${token.packageId}::${token.module}::${token.symbol}`;
        try {
          const tokenBalanceInfo = await this.getBalance(senderAddress, coinType);
          const availableTokenBalance = new BigNumber(tokenBalanceInfo.totalBalance);
          if (availableTokenBalance.toNumber() <= 0) {
            continue;
          }
        } catch (e) {
          if (e instanceof RecoveryProviderError) {
            throw e;
          }
          throw new RecoveryProviderError(`Failed to query Sui token balance for address ${senderAddress}`, e);
        }
        return this.recoverSuiToken(
          params,
          token,
          senderAddress,
          derivationPath,
          derivedPublicKey,
          idx,
          bitgoKey,
          precomputedMaterial
        );
      }

      let inputCoins = await this.getInputCoins(senderAddress);
      inputCoins = inputCoins.sort((a, b) => {
        return b.balance.minus(a.balance).toNumber();
      });
      if (inputCoins.length > MAX_OBJECT_LIMIT) {
        inputCoins = inputCoins.slice(0, MAX_OBJECT_LIMIT);
      }
      // Include funds held in the address balance system (not in coin objects).
      // When gasData.payment is non-empty, Path 2c merges the address balance into GasCoin.
      // When gasData.payment is empty (address-balance only), Path 2b uses withdrawal+redeem_funds.
      const coinObjectsBalance = inputCoins.reduce((acc, obj) => acc.plus(obj.balance), new BigNumber(0));
      let netAmount = coinObjectsBalance.plus(fundsInAddressBalance).minus(MAX_GAS_BUDGET);

      const recipients = [
        {
          address: params.recoveryDestination,
          amount: netAmount.toString(),
        },
      ];

      // Case 2 self-funded: all balance is in address balance, no coin objects.
      // gasData.payment must be [] and a ValidDuring expiration is required to
      // prevent replay attacks when there are no gas coin objects to anchor uniqueness.
      let validDuringExpiration: { ValidDuring: ValidDuringExpiration } | undefined;
      if (fundsInAddressBalance.gt(0) && coinObjectsBalance.eq(0)) {
        const { epoch, chainId } = await utils.getChainContext(await this.getSuiGrpcClient());
        const nonce = crypto.randomBytes(4).readUInt32BE(0);
        validDuringExpiration = {
          ValidDuring: {
            minEpoch: { Some: epoch },
            maxEpoch: { Some: epoch + 1 },
            minTimestamp: { None: null },
            maxTimestamp: { None: null },
            chain: chainId,
            nonce,
          },
        };
      }

      // first build the unsigned txn
      const factory = new TransactionBuilderFactory(coins.get(this.getChain()));
      const txBuilder = factory
        .getTransferBuilder()
        .type(SuiTransactionType.Transfer)
        .sender(senderAddress)
        .send(recipients)
        .fundsInAddressBalance(fundsInAddressBalance.toString())
        .gasData({
          owner: senderAddress,
          price: DEFAULT_GAS_PRICE,
          budget: MAX_GAS_BUDGET,
          payment: inputCoins,
        });

      if (validDuringExpiration) {
        txBuilder.expiration(validDuringExpiration);
      }

      const tempTx = (await txBuilder.build()) as TransferTransaction;
      const feeEstimate = await this.getFeeEstimate(tempTx.toBroadcastFormat());
      const gasBudget = Math.trunc(feeEstimate.toNumber() * DEFAULT_GAS_OVERHEAD);

      netAmount = netAmount.plus(MAX_GAS_BUDGET).minus(gasBudget);
      recipients[0].amount = netAmount.toString();
      txBuilder.send(recipients);
      txBuilder.gasData({
        owner: senderAddress,
        price: DEFAULT_GAS_PRICE,
        budget: gasBudget,
        payment: inputCoins,
      });

      const isUnsignedSweep = !params.walletPassphrase;
      if (isUnsignedSweep) {
        return this.buildUnsignedSweepTransaction(txBuilder, senderAddress, bitgoKey, idx, derivationPath);
      }

      await this.signRecoveryTransaction(
        txBuilder,
        params,
        derivationPath,
        derivedPublicKey,
        false,
        precomputedMaterial
      );
      const tx = (await txBuilder.build()) as TransferTransaction;
      return {
        transactions: [
          {
            scanIndex: idx,
            recoveryAmount: netAmount.toString(),
            serializedTx: tx.toBroadcastFormat(),
            signature: Buffer.from(tx.serializedSig).toString('base64'),
            coin: this.getChain(),
          },
        ],
        lastScanIndex: idx,
      };
    }

    throw new ErrorNoInputToRecover(
      `Did not find an address with sufficient funds to recover. Please start the next scan at address index ${endIdx}. If it is token transaction, please keep sufficient Sui balance in the address for the transaction fee.`
    );
  }

  private async recoverSuiToken(
    params: MPCRecoveryOptions,
    token: SuiCoin,
    senderAddress: string,
    derivationPath: string,
    derivedPublicKey: string,
    idx: number,
    bitgoKey: string,
    precomputedMaterial?: EddsaSigningMaterial
  ): Promise<MPCTxs | MPCSweepTxs> {
    const coinType = `${token.packageId}::${token.module}::${token.symbol}`;
    let tokenObjects = await this.getInputCoins(senderAddress, coinType);
    tokenObjects = tokenObjects.sort((a, b) => {
      return b.balance.minus(a.balance).toNumber();
    });
    if (tokenObjects.length > TOKEN_OBJECT_LIMIT) {
      tokenObjects = tokenObjects.slice(0, TOKEN_OBJECT_LIMIT);
    }
    const coinObjectsBalance = tokenObjects.reduce((acc, obj) => acc.plus(obj.balance), new BigNumber(0));
    const tokenBalanceInfo = await this.getBalance(senderAddress, coinType);
    const tokenFundsInAddressBalance = new BigNumber(tokenBalanceInfo.fundsInAddressBalance);
    const netAmount = coinObjectsBalance.plus(tokenFundsInAddressBalance);
    const recipients = [
      {
        address: params.recoveryDestination,
        amount: netAmount.toString(),
      },
    ];

    const gasAmount = new BigNumber(MAX_GAS_BUDGET);
    let gasObjects = await this.getInputCoins(senderAddress);
    gasObjects = utils.selectObjectsInDescOrderOfBalance(gasObjects, gasAmount);
    if (gasObjects.length >= MAX_GAS_OBJECTS) {
      gasObjects = gasObjects.slice(0, MAX_GAS_OBJECTS - 1);
    }

    // first build the unsigned txn
    const factory = new TransactionBuilderFactory(token);
    const txBuilder = factory
      .getTokenTransferBuilder()
      .type(SuiTransactionType.TokenTransfer)
      .sender(senderAddress)
      .send(recipients)
      .fundsInAddressBalance(tokenFundsInAddressBalance.toString())
      .gasData({
        owner: senderAddress,
        price: DEFAULT_GAS_PRICE,
        budget: MAX_GAS_BUDGET,
        payment: gasObjects,
      });

    if (tokenObjects.length > 0) {
      txBuilder.inputObjects(tokenObjects);
    }

    const tempTx = (await txBuilder.build()) as TokenTransferTransaction;
    const feeEstimate = await this.getFeeEstimate(tempTx.toBroadcastFormat());
    const gasBudget = Math.trunc(feeEstimate.toNumber() * DEFAULT_GAS_OVERHEAD);

    txBuilder.gasData({
      owner: senderAddress,
      price: DEFAULT_GAS_PRICE,
      budget: gasBudget,
      payment: gasObjects,
    });

    const isUnsignedSweep = !params.walletPassphrase;
    if (isUnsignedSweep) {
      return this.buildUnsignedSweepTransaction(txBuilder, senderAddress, bitgoKey, idx, derivationPath, token);
    }

    await this.signRecoveryTransaction(txBuilder, params, derivationPath, derivedPublicKey, true, precomputedMaterial);
    const tx = (await txBuilder.build()) as TokenTransferTransaction;
    return {
      transactions: [
        {
          scanIndex: idx,
          recoveryAmount: netAmount.toString(),
          serializedTx: tx.toBroadcastFormat(),
          signature: Buffer.from(tx.serializedSig).toString('base64'),
          coin: token.name,
        },
      ],
      lastScanIndex: idx,
    };
  }

  private async buildUnsignedSweepTransaction(
    txBuilder: TransactionBuilder,
    senderAddress: string,
    bitgoKey: string,
    index: number,
    derivationPath: string,
    token?: SuiCoin
  ): Promise<MPCSweepTxs> {
    const isTokenTransaction = !!token;
    const unsignedTransaction = isTokenTransaction
      ? ((await txBuilder.build()) as TokenTransferTransaction)
      : ((await txBuilder.build()) as TransferTransaction);
    const serializedTx = unsignedTransaction.toBroadcastFormat();
    const serializedTxHex = Buffer.from(serializedTx, 'base64').toString('hex');
    const parsedTx = await this.parseTransaction({ txHex: serializedTxHex });
    const walletCoin = isTokenTransaction ? token.name : this.getChain();
    const output = parsedTx.outputs[0];
    const inputs = [
      {
        address: senderAddress,
        valueString: output.amount,
        value: new BigNumber(output.amount),
      },
    ];
    const outputs = [
      {
        address: output.address,
        valueString: output.amount,
        coinName: walletCoin,
      },
    ];
    const spendAmount = output.amount;
    const completedParsedTx = {
      inputs: inputs,
      outputs: outputs,
      spendAmount: spendAmount,
      type: isTokenTransaction ? SuiTransactionType.TokenTransfer : SuiTransactionType.Transfer,
    };
    const fee = parsedTx.fee;
    const feeInfo = { fee: fee.toNumber(), feeString: fee.toString() };
    const coinSpecific = { commonKeychain: bitgoKey };
    const transaction: MPCTx = {
      serializedTx: serializedTxHex,
      scanIndex: index,
      coin: walletCoin,
      signableHex: unsignedTransaction.signablePayload.toString('hex'),
      derivationPath,
      parsedTx: completedParsedTx,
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
    return { txRequests: [txRequest] };
  }

  /**
   * Detects MPCv1 vs MPCv2 keycard format and returns typed signing material.
   * Wrapped as a protected method so sinon can stub it in tests.
   */
  protected async getEddsaSigningMaterial(userKey: string, passphrase: string): Promise<EddsaSigningMaterial> {
    return sharedGetEddsaSigningMaterial(userKey, passphrase, this.bitgo);
  }

  /**
   * Runs the MPCv2 (MPS) recovery signing flow and returns the raw 64-byte Ed25519 signature.
   * Wrapped as a protected method so sinon can stub it in tests.
   */
  protected async signSuiMpcV2Recovery(params: Parameters<typeof signEddsaMpcV2RecoveryTx>[0]): Promise<Buffer> {
    return signEddsaMpcV2RecoveryTx(params);
  }

  private async signRecoveryTransaction(
    txBuilder: TransactionBuilder,
    params: MPCRecoveryOptions,
    derivationPath: string,
    derivedPublicKey: string,
    isTokenTransaction: boolean,
    precomputedMaterial?: EddsaSigningMaterial
  ) {
    // TODO(BG-51092): This looks like a common part which can be extracted out too
    const unsignedTx = isTokenTransaction
      ? ((await txBuilder.build()) as TokenTransferTransaction)
      : ((await txBuilder.build()) as TransferTransaction);
    assert(params.userKey, 'missing userKey');
    assert(params.backupKey, 'missing backupKey');
    assert(params.walletPassphrase, 'missing wallet passphrase');

    // Clean up whitespace from entered values
    const userKey = params.userKey.replace(/\s/g, '');
    const backupKey = params.backupKey.replace(/\s/g, '');
    const bitgoKey = params.bitgoKey.replace(/\s/g, '');

    const signingMaterial = isEddsaSigningMaterial(precomputedMaterial)
      ? precomputedMaterial
      : await this.getEddsaSigningMaterial(userKey, params.walletPassphrase);

    if (signingMaterial.version === 'v2') {
      const signature = await this.signSuiMpcV2Recovery({
        message: unsignedTx.signablePayload,
        userKey: signingMaterial.encryptedUserKey,
        backupKey,
        walletPassphrase: params.walletPassphrase,
        bitgoKey,
        derivationPath,
        bitgo: this.bitgo,
      });
      txBuilder.addSignature({ pub: derivedPublicKey }, signature);
      return;
    }

    /** TODO BG-52419 Implement Codec for parsing */
    const userSigningMaterial = JSON.parse(signingMaterial.userPrv) as EDDSAMethodTypes.UserSigningMaterial;

    const backupPrv = await decryptKeychainPrivateKey(this.bitgo, { encryptedPrv: backupKey }, params.walletPassphrase);
    assert(backupPrv, 'Error decrypting backup keychain: invalid password or corrupted key');
    const backupSigningMaterial = JSON.parse(backupPrv) as EDDSAMethodTypes.BackupSigningMaterial;

    // add signature
    const signatureHex = await EDDSAMethods.getTSSSignature(
      userSigningMaterial,
      backupSigningMaterial,
      derivationPath,
      unsignedTx
    );
    txBuilder.addSignature({ pub: derivedPublicKey }, signatureHex);
  }

  async broadcastTransaction({
    transactions,
  }: BaseBroadcastTransactionOptions): Promise<BaseBroadcastTransactionResult> {
    const txIds: string[] = [];
    let digest = '';
    if (!!transactions) {
      for (const txn of transactions) {
        try {
          digest = await utils.executeTransactionBlock(await this.getSuiGrpcClient(), txn.serializedTx, [
            txn.signature!,
          ]);
        } catch (e) {
          throw new Error(`Failed to broadcast transaction, error: ${e.message}`);
        }
        txIds.push(digest);
      }
    }
    return { txIds };
  }

  /** inherited doc */
  async createBroadcastableSweepTransaction(params: MPCSweepRecoveryOptions): Promise<MPCTxs> {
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
      const serializedTxBase64 = Buffer.from(transaction.serializedTx, 'hex').toString('base64');
      const txBuilder = this.getBuilder().from(serializedTxBase64);
      if (!transaction.coinSpecific?.commonKeychain) {
        throw new Error('Missing common keychain');
      }
      const commonKeychain = transaction.coinSpecific!.commonKeychain! as string;
      if (!transaction.derivationPath) {
        throw new Error('Missing derivation path');
      }
      const derivationPath = transaction.derivationPath as string;
      const derivedPublicKey = MPC.deriveUnhardened(commonKeychain, derivationPath).slice(0, 64);
      let signatureHex: Buffer;
      if (mpcv2SignatureHex) {
        // MPCv2 (OVC 5-pass): raw 64-byte Ed25519 signature. Verify against the
        // same derived public key the transaction is signed under, then embed as-is.
        const signature = Buffer.from(mpcv2SignatureHex, 'hex');
        const isValid = nacl.sign.detached.verify(messageBuffer, signature, Buffer.from(derivedPublicKey, 'hex'));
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
      txBuilder.addSignature({ pub: derivedPublicKey }, signatureHex);
      const signedTransaction = (await txBuilder.build()) as TransferTransaction;
      const serializedTx = signedTransaction.toBroadcastFormat();
      const outputAmount = signedTransaction.explainTransaction().outputAmount;

      broadcastableTransactions.push({
        serializedTx: serializedTx,
        scanIndex: transaction.scanIndex,
        signature: Buffer.from(signedTransaction.serializedSig).toString('base64'),
        recoveryAmount: outputAmount.toString(),
      });

      if (i === req.length - 1 && transaction.coinSpecific!.lastScanIndex) {
        lastScanIndex = transaction.coinSpecific!.lastScanIndex as number;
      }
    }

    return { transactions: broadcastableTransactions, lastScanIndex };
  }

  /**
   * Builds native SUI recoveries of receive addresses in batch without BitGo.
   * Funds will be recovered to base address first. You need to initiate another sweep txn after that.
   *
   * @param {MPCConsolidationRecoveryOptions} params - options for consolidation recovery.
   * @param {string} [params.startingScanIndex] - receive address index to start scanning from. default to 1 (inclusive).
   * @param {string} [params.endingScanIndex] - receive address index to end scanning at. default to startingScanIndex + 20 (exclusive).
   */
  async recoverConsolidations(params: MPCConsolidationRecoveryOptions): Promise<MPCTxs | MPCSweepTxs> {
    const isUnsignedSweep = !params.walletPassphrase;
    const startIdx = utils.validateNonNegativeNumber(
      1,
      'Invalid starting index to scan for addresses',
      params.startingScanIndex
    );
    const endIdx = utils.validateNonNegativeNumber(
      startIdx + DEFAULT_SCAN_FACTOR,
      'Invalid ending index to scan for addresses',
      params.endingScanIndex
    );

    if (startIdx < 1 || endIdx <= startIdx || endIdx - startIdx > 10 * DEFAULT_SCAN_FACTOR) {
      throw new Error(
        `Invalid starting or ending index to scan for addresses. startingScanIndex: ${startIdx}, endingScanIndex: ${endIdx}.`
      );
    }

    const bitgoKey = params.bitgoKey.replace(/\s/g, '');
    const userKey = params.userKey?.replace(/\s/g, '');

    // Detect signing material once to avoid re-decrypting the keycard on every loop iteration.
    const signingMaterial =
      userKey && params.walletPassphrase
        ? await this.getEddsaSigningMaterial(userKey, params.walletPassphrase)
        : undefined;

    const MPC = await EDDSAMethods.getInitializedMpcInstance();
    const derivationPath = (params.seed ? getDerivationPath(params.seed) : 'm') + '/0';
    const derivedPublicKey = MPC.deriveUnhardened(bitgoKey, derivationPath).slice(0, 64);
    const baseAddress = this.getAddressFromPublicKey(derivedPublicKey);

    const consolidationTransactions: any[] = [];
    let lastScanIndex = startIdx;
    for (let idx = startIdx; idx < endIdx; idx++) {
      const recoverParams = {
        userKey: params.userKey,
        backupKey: params.backupKey,
        bitgoKey: params.bitgoKey,
        walletPassphrase: params.walletPassphrase,
        seed: params.seed,
        tokenContractAddress: params.tokenContractAddress,
        recoveryDestination: baseAddress,
        startingScanIndex: idx,
        scan: 1,
      };

      let recoveryTransaction: MPCTxs | MPCSweepTxs;
      try {
        recoveryTransaction = await this.recover(recoverParams, signingMaterial);
      } catch (e) {
        if (e instanceof ErrorNoInputToRecover) {
          lastScanIndex = idx;
          continue;
        }
        throw e;
      }

      if (isUnsignedSweep) {
        consolidationTransactions.push((recoveryTransaction as MPCSweepTxs).txRequests[0]);
      } else {
        consolidationTransactions.push((recoveryTransaction as MPCTxs).transactions[0]);
      }
      lastScanIndex = idx;
    }

    if (consolidationTransactions.length === 0) {
      throw new ErrorNoInputToRecover(
        `Did not find an address with sufficient funds to recover. Please start the next scan at address index ${
          lastScanIndex + 1
        }.`
      );
    }

    if (isUnsignedSweep) {
      // lastScanIndex will be used to inform user the last address index scanned for available funds (so they can
      // appropriately adjust the scan range on the next iteration of consolidation recoveries). In the case of unsigned
      // sweep consolidations, this lastScanIndex will be provided in the coinSpecific of the last txn made.
      consolidationTransactions[
        consolidationTransactions.length - 1
      ].transactions[0].unsignedTx.coinSpecific.lastScanIndex = lastScanIndex;
      return { txRequests: consolidationTransactions };
    }

    return { transactions: consolidationTransactions, lastScanIndex };
  }

  /** inherited doc */
  setCoinSpecificFieldsInIntent(intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions): void {
    intent.unspents = params.unspents;
    intent.fundsInAddressBalance = params.fundsInAddressBalance;
    if (params.intentType === 'customTx' && params.rawTx) {
      intent.rawTx = params.rawTx;
    }
  }

  /** inherited doc */
  auditDecryptedKey({ publicKey, prv, multiSigType }: AuditDecryptedKeyParams) {
    if (multiSigType !== 'tss') {
      throw new Error('Unsupported multiSigType');
    }

    auditEddsaPrivateKey(prv, publicKey ?? '');
  }
}
