import assert from 'assert';
import BigNumber from 'bignumber.js';
import * as _ from 'lodash';
import TonWeb from 'tonweb';
import {
  BaseCoin,
  BitGoBase,
  decryptKeychainPrivateKey,
  EDDSAMethods,
  getEddsaSigningMaterial as sharedGetEddsaSigningMaterial,
  signEddsaMpcV2RecoveryTx,
  EddsaSigningMaterial,
  InvalidAddressError,
  KeyPair,
  MPCAlgorithm,
  MultisigType,
  multisigTypes,
  ParsedTransaction,
  ParseTransactionOptions,
  SignedTransaction,
  SignTransactionOptions,
  TransactionExplanation,
  TssVerifyAddressOptions,
  VerifyTransactionOptions,
  EDDSAMethodTypes,
  MPCRecoveryOptions,
  MPCTx,
  OvcInput,
  OvcOutput,
  Environments,
  ErrorNoInputToRecover,
  MPCSweepTxs,
  PublicKey,
  RecoveryProviderError,
  MPCTxs,
  MPCSweepRecoveryOptions,
  AuditDecryptedKeyParams,
  extractCommonKeychain,
} from '@bitgo/sdk-core';
import { auditEddsaPrivateKey, getDerivationPath } from '@bitgo/sdk-lib-mpc';
import nacl from 'tweetnacl';
import { BaseCoin as StaticsBaseCoin, coins } from '@bitgo/statics';
import { KeyPair as TonKeyPair } from './lib/keyPair';
import { TransactionBuilderFactory, Utils, TransferBuilder, TokenTransferBuilder, TransactionBuilder } from './lib';
import { explainTonTransaction, getSignablePayloadWasm, toBounceableAddressWasm } from './lib/explainTransactionWasm';
import { getFeeEstimate } from './lib/utils';

export interface TonParseTransactionOptions extends ParseTransactionOptions {
  txHex: string;
  fromAddressBounceable?: boolean;
  toAddressBounceable?: boolean;
}

export class Ton extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;
  protected constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);

    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }

    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Ton(bitgo, staticsCoin);
  }

  /**
   * Factor between the coin's base unit and its smallest subdivison
   */
  public getBaseFactor(): number {
    return 1e9;
  }

  public getChain(): string {
    return 'ton';
  }

  public getFamily(): string {
    return 'ton';
  }

  public getFullName(): string {
    return 'Gram';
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

  getAddressDetails(address: string): { address: string; memoId?: string } {
    const addressComponents = address.split('?memoId=');

    if (addressComponents.length > 1) {
      return {
        address: addressComponents[0],
        memoId: addressComponents[1],
      };
    } else {
      return {
        address: addressComponents[0],
      };
    }
  }

  /**
   * Verifies that the prebuilt transaction matches the user's intent.
   *
   * Compares (bounceable address, amount, memo) per output against txParams.recipients, plus the
   * total amount. TON custodial deposits are credited by the transfer's text comment (or the
   * jetton forward comment for token transfers), which BitGo models as a `?memoId=` suffix on
   * the recipient address. The parsed comment is bound to the intended memoId: a prebuild whose
   * comment differs from, is missing from, or is extra to the declared memo fails verification
   * on both the tton WASM and the mainnet TonWeb paths.
   */
  async verifyTransaction(params: VerifyTransactionOptions): Promise<boolean> {
    const { txPrebuild: txPrebuild, txParams: txParams } = params;
    const rawTx = txPrebuild.txHex;
    if (!rawTx) {
      throw new Error('missing required tx prebuild property txHex');
    }

    if (this.getChain() === 'tton') {
      const toBounceable = (address: string) => toBounceableAddressWasm(this.getAddressDetails(address).address);
      const txBase64 = Buffer.from(rawTx, 'hex').toString('base64');
      const explainedTx = await explainTonTransaction({ txBase64 });
      if (txParams.recipients !== undefined) {
        const filteredRecipients = await Promise.all(
          txParams.recipients.map(async (recipient) => {
            const { address, memoId } = this.getAddressDetails(recipient.address);
            const memo = this.resolveExpectedMemo(memoId, recipient.memo, txParams.memo?.value);
            return {
              address: await toBounceable(address),
              amount: BigInt(recipient.amount),
              ...(memo !== undefined ? { memo } : {}),
            };
          })
        );
        const filteredOutputs = await Promise.all(
          explainedTx.outputs.map(async (output) => ({
            address: await toBounceable(output.address),
            amount: BigInt(output.amount),
            ...(output.memo !== undefined && output.memo !== '' ? { memo: output.memo } : {}),
          }))
        );
        if (!_.isEqual(filteredOutputs, filteredRecipients)) {
          throw new Error('Tx outputs does not match with expected txParams recipients');
        }
        let totalAmount = new BigNumber(0);
        for (const recipient of txParams.recipients) {
          totalAmount = totalAmount.plus(recipient.amount);
        }
        if (!totalAmount.isEqualTo(explainedTx.outputAmount)) {
          throw new Error('Tx total amount does not match with expected total amount field');
        }
      }
      return true;
    }

    const txBuilder = this.getBuilder().from(Buffer.from(rawTx, 'hex').toString('base64'));
    const transaction = await txBuilder.build();

    const explainedTx = transaction.explainTransaction();
    if (txParams.recipients !== undefined) {
      const filteredRecipients = txParams.recipients?.map((recipient) => {
        const { address, memoId } = this.getAddressDetails(recipient.address);
        const memo = this.resolveExpectedMemo(memoId, recipient.memo, txParams.memo?.value);
        return {
          address: new TonWeb.Address(address).toString(true, true, true),
          amount: BigInt(recipient.amount),
          ...(memo !== undefined ? { memo } : {}),
        };
      });
      const filteredOutputs = explainedTx.outputs.map((output) => {
        return {
          address: new TonWeb.Address(output.address).toString(true, true, true),
          amount: BigInt(output.amount),
          ...(output.memo !== undefined && output.memo !== '' ? { memo: output.memo } : {}),
        };
      });
      if (!_.isEqual(filteredOutputs, filteredRecipients)) {
        throw new Error('Tx outputs does not match with expected txParams recipients');
      }
      let totalAmount = new BigNumber(0);
      for (const recipients of txParams.recipients) {
        totalAmount = totalAmount.plus(recipients.amount);
      }
      if (!totalAmount.isEqualTo(explainedTx.outputAmount)) {
        throw new Error('Tx total amount does not match with expected total amount field');
      }
    }
    return true;
  }

  /**
   * Resolve the memo a recipient's intent declares. Declared sources are the `?memoId=` suffix
   * of the recipient address (see getAddressDetails), `recipient.memo`, and the tx-level
   * `txParams.memo?.value` (sent by the web UIs alongside a bare recipient address, and restored
   * from `intent.memo` by `resolveEffectiveTxParams` on pending-approval re-signs). Empty strings
   * mean "no memo", and conflicting distinct declarations are rejected as ambiguous intent.
   * Returns undefined when no memo is declared anywhere.
   */
  private resolveExpectedMemo(
    memoId: string | undefined,
    recipientMemo: string | undefined,
    txMemo: string | undefined
  ): string | undefined {
    const declaredMemos = [memoId, recipientMemo, txMemo].filter(
      (memo): memo is string => memo !== undefined && memo !== ''
    );
    if (declaredMemos.some((memo) => memo !== declaredMemos[0])) {
      throw new Error('Tx outputs does not match with expected txParams recipients');
    }
    return declaredMemos[0];
  }

  async isWalletAddress(params: TssVerifyAddressOptions): Promise<boolean> {
    const { keychains, address: newAddress, index } = params;

    if (!this.isValidAddress(newAddress)) {
      throw new InvalidAddressError(`invalid address: ${newAddress}`);
    }

    const [address, memoId] = newAddress.split('?memoId=');

    // TON supports memoId for address tagging - verify it matches the index
    if (memoId) {
      return memoId === `${index}`;
    }

    const commonKeychain = extractCommonKeychain(keychains);

    const MPC = await EDDSAMethods.getInitializedMpcInstance();
    const derivationPath = 'm/' + index;
    const derivedPublicKey = MPC.deriveUnhardened(commonKeychain, derivationPath).slice(0, 64);
    const expectedAddress = await Utils.default.getAddressFromPublicKey(derivedPublicKey);

    return address === expectedAddress;
  }

  async parseTransaction(params: TonParseTransactionOptions): Promise<ParsedTransaction> {
    const factory = new TransactionBuilderFactory(coins.get(this.getChain()));
    const transactionBuilder = factory.from(Buffer.from(params.txHex, 'hex').toString('base64'));

    if (typeof params.toAddressBounceable === 'boolean') {
      transactionBuilder.toAddressBounceable(params.toAddressBounceable);
    }

    if (typeof params.fromAddressBounceable === 'boolean') {
      transactionBuilder.fromAddressBounceable(params.fromAddressBounceable);
    }

    const rebuiltTransaction = await transactionBuilder.build();
    const parsedTransaction = rebuiltTransaction.toJson();
    return {
      inputs: [
        {
          address: parsedTransaction.sender,
          amount: parsedTransaction.amount,
        },
      ],
      outputs: [
        {
          address: parsedTransaction.destination,
          amount: parsedTransaction.amount,
        },
      ],
    };
  }

  generateKeyPair(seed?: Buffer): KeyPair {
    const keyPair = seed ? new TonKeyPair({ seed }) : new TonKeyPair();
    const keys = keyPair.getKeys();
    if (!keys.prv) {
      throw new Error('Missing prv in key generation.');
    }
    return {
      pub: keys.pub,
      prv: keys.prv,
    };
  }

  isValidPub(pub: string): boolean {
    throw new Error('Method not implemented.');
  }

  isValidAddress(address: string): boolean {
    try {
      const addressBase64 = address.replace(/\+/g, '-').replace(/\//g, '_');
      const buf = Buffer.from(addressBase64.split('?memoId=')[0], 'base64');
      return buf.length === 36;
    } catch {
      return false;
    }
  }

  signTransaction(params: SignTransactionOptions): Promise<SignedTransaction> {
    throw new Error('Method not implemented.');
  }

  /** @inheritDoc */
  async getSignablePayload(serializedTx: string): Promise<Buffer> {
    if (this.getChain() === 'tton') {
      return getSignablePayloadWasm(serializedTx);
    }
    const factory = new TransactionBuilderFactory(coins.get(this.getChain()));
    const rebuiltTransaction = await factory.from(serializedTx).build();
    return rebuiltTransaction.signablePayload;
  }

  /** @inheritDoc */
  async explainTransaction(params: Record<string, any>): Promise<TransactionExplanation> {
    if (this.getChain() === 'tton') {
      try {
        const txBase64 = Buffer.from(params.txHex, 'hex').toString('base64');
        return await explainTonTransaction({ txBase64, toAddressBounceable: params.toAddressBounceable });
      } catch {
        throw new Error('Invalid transaction');
      }
    }
    try {
      const factory = new TransactionBuilderFactory(coins.get(this.getChain()));
      const transactionBuilder = factory.from(Buffer.from(params.txHex, 'hex').toString('base64'));

      const { toAddressBounceable, fromAddressBounceable } = params;

      if (typeof toAddressBounceable === 'boolean') {
        transactionBuilder.toAddressBounceable(toAddressBounceable);
      }

      if (typeof fromAddressBounceable === 'boolean') {
        transactionBuilder.fromAddressBounceable(fromAddressBounceable);
      }

      const rebuiltTransaction = await transactionBuilder.build();
      return rebuiltTransaction.explainTransaction();
    } catch {
      throw new Error('Invalid transaction');
    }
  }

  protected getPublicNodeUrl(): string {
    return Environments[this.bitgo.getEnv()].tonNodeUrl;
  }

  private getBuilder(): TransactionBuilderFactory {
    return new TransactionBuilderFactory(coins.get(this.getChain()));
  }

  /**
   * Discriminated union carrying keycard version and decrypted V1 user key (to avoid re-decryption).
   * V1 keycards are JSON; V2 keycards are CBOR-encoded reduced key shares.
   */
  private async getEddsaSigningMaterial(userKey: string, walletPassphrase: string): Promise<EddsaSigningMaterial> {
    return sharedGetEddsaSigningMaterial(userKey, walletPassphrase, this.bitgo);
  }

  private async decryptKeychain(encryptedKey: string, passphrase: string, label: string): Promise<string> {
    const prv = await decryptKeychainPrivateKey(this.bitgo, { encryptedPrv: encryptedKey }, passphrase);
    if (!prv) {
      throw new Error(`Error decrypting ${label} keychain: invalid password or corrupted key`);
    }
    return prv;
  }

  private async addRecoverySignature(
    signingMaterial: EddsaSigningMaterial,
    txBuilder: TransactionBuilder,
    senderAddr: string,
    unsignedTransaction: any,
    currPath: string,
    bitgoKey: string,
    backupKey: string,
    walletPassphrase: string
  ): Promise<void> {
    if (signingMaterial.version === 'v2') {
      const signature = await signEddsaMpcV2RecoveryTx({
        message: unsignedTransaction.signablePayload,
        userKey: signingMaterial.encryptedUserKey,
        backupKey,
        walletPassphrase,
        bitgoKey,
        derivationPath: currPath,
        bitgo: this.bitgo,
      });
      txBuilder.addSignature({ pub: senderAddr } as PublicKey, signature);
    } else {
      const userSigningMaterial = JSON.parse(signingMaterial.userPrv) as EDDSAMethodTypes.UserSigningMaterial;
      const backupPrv = await this.decryptKeychain(backupKey, walletPassphrase, 'backup');
      const backupSigningMaterial = JSON.parse(backupPrv) as EDDSAMethodTypes.BackupSigningMaterial;
      const signatureHex = await EDDSAMethods.getTSSSignature(
        userSigningMaterial,
        backupSigningMaterial,
        currPath,
        unsignedTransaction
      );
      txBuilder.addSignature({ pub: senderAddr } as PublicKey, signatureHex);
    }
  }

  async recover(
    params: MPCRecoveryOptions & { jettonMaster?: string; senderJettonAddress?: string }
  ): Promise<MPCTx | MPCSweepTxs> {
    if (!params.bitgoKey) {
      throw new Error('missing bitgoKey');
    }
    if (!params.recoveryDestination || !this.isValidAddress(params.recoveryDestination)) {
      throw new Error('invalid recoveryDestination');
    }
    if (!params.apiKey) {
      throw new Error('missing apiKey');
    }
    const bitgoKey = params.bitgoKey.replace(/\s/g, '');
    const isUnsignedSweep = !params.userKey && !params.backupKey && !params.walletPassphrase;

    // Build the transaction
    const tonweb = new TonWeb(new TonWeb.HttpProvider(this.getPublicNodeUrl(), { apiKey: params.apiKey }));
    const MPC = await EDDSAMethods.getInitializedMpcInstance();

    const index = params.index || 0;
    const currPath = params.seed ? getDerivationPath(params.seed) + `/${index}` : `m/${index}`;
    const accountId = MPC.deriveUnhardened(bitgoKey, currPath).slice(0, 64);
    const senderAddr = await Utils.default.getAddressFromPublicKey(accountId);
    let balance;
    try {
      balance = await tonweb.getBalance(senderAddr);
    } catch (e) {
      throw new RecoveryProviderError(`Failed to get TON balance for address ${senderAddr}`, e);
    }

    const jettonBalances: { minterAddress?: string; walletAddress: string; balance: string }[] = [];
    if (params.senderJettonAddress) {
      try {
        const jettonWalletData = await tonweb.provider.call(params.senderJettonAddress, 'get_wallet_data');
        const jettonBalance = jettonWalletData.stack[0][1];
        if (jettonBalance && new BigNumber(jettonBalance).gt(0)) {
          jettonBalances.push({
            walletAddress: params.senderJettonAddress,
            balance: jettonBalance,
          });
        }
      } catch (e) {
        throw new RecoveryProviderError(
          `Failed to query jetton balance for address ${params.senderJettonAddress}: ${e.message}`,
          e
        );
      }
    }

    const WalletClass = tonweb.wallet.all['v4R2'];
    const wallet = new WalletClass(tonweb.provider, {
      publicKey: tonweb.utils.hexToBytes(accountId),
      wc: 0,
    });
    let seqnoResult;
    try {
      seqnoResult = await wallet.methods.seqno().call();
    } catch (e) {
      throw new RecoveryProviderError(`Failed to query seqno for address ${senderAddr}`, e);
    }
    const seqno: number = seqnoResult !== null && seqnoResult !== undefined ? seqnoResult : 0;

    const factory = this.getBuilder();
    const expireAt = Math.floor(Date.now() / 1e3) + 60 * 60 * 24 * 7;

    let txBuilder: TransactionBuilder;
    let unsignedTransaction: any;
    let feeEstimate: number;
    let transactionType: 'ton' | 'jetton';

    if ((params.jettonMaster || params.senderJettonAddress) && jettonBalances.length > 0) {
      const jettonInfo = jettonBalances[0];
      const tonAmount = '50000000';
      const forwardTonAmount = '1';

      const totalRequiredTon = new BigNumber(tonAmount).plus(new BigNumber(forwardTonAmount));
      if (new BigNumber(balance).lt(totalRequiredTon)) {
        throw new Error(
          `Insufficient TON balance for jetton transfer. Required: ${totalRequiredTon.toString()} nanoTON, Available: ${balance}`
        );
      }

      txBuilder = factory
        .getTokenTransferBuilder()
        .sender(senderAddr)
        .sequenceNumber(seqno)
        .publicKey(accountId)
        .expireTime(expireAt);

      (txBuilder as TokenTransferBuilder).recipient(
        params.recoveryDestination,
        jettonInfo.walletAddress,
        tonAmount,
        jettonInfo.balance,
        forwardTonAmount
      );

      unsignedTransaction = await txBuilder.build();
      feeEstimate = parseInt(tonAmount, 10);
      transactionType = 'jetton';
    } else {
      if (new BigNumber(balance).isEqualTo(0)) {
        throw new ErrorNoInputToRecover('Did not find address with TON balance to recover');
      }

      const tonFeeEstimate = await getFeeEstimate(wallet, params.recoveryDestination, balance, seqno as number);

      const totalFeeEstimate = Math.round(
        (tonFeeEstimate.source_fees.in_fwd_fee +
          tonFeeEstimate.source_fees.storage_fee +
          tonFeeEstimate.source_fees.gas_fee +
          tonFeeEstimate.source_fees.fwd_fee) *
          1.5
      );

      if (new BigNumber(totalFeeEstimate).gte(balance)) {
        throw new Error(
          `Insufficient TON balance for transaction. Required: ${totalFeeEstimate} nanoTON, Available: ${balance}`
        );
      }

      txBuilder = factory
        .getTransferBuilder()
        .sender(senderAddr)
        .sequenceNumber(seqno)
        .publicKey(accountId)
        .expireTime(expireAt);

      (txBuilder as TransferBuilder).send({
        address: params.recoveryDestination,
        amount: new BigNumber(balance).minus(new BigNumber(totalFeeEstimate)).toString(),
      });

      unsignedTransaction = await txBuilder.build();
      feeEstimate = totalFeeEstimate;
      transactionType = 'ton';
    }

    if (!isUnsignedSweep) {
      assert(params.userKey, 'missing userKey');
      assert(params.backupKey, 'missing backupKey');
      assert(params.walletPassphrase, 'missing wallet passphrase');
      const signingMaterial = await this.getEddsaSigningMaterial(params.userKey, params.walletPassphrase);
      await this.addRecoverySignature(
        signingMaterial,
        txBuilder,
        senderAddr,
        unsignedTransaction,
        currPath,
        bitgoKey,
        params.backupKey.replace(/\s/g, ''),
        params.walletPassphrase
      );
    }

    const walletCoin = this.getChain();
    const coinSpecific = { commonKeychain: bitgoKey };

    if (isUnsignedSweep) {
      const completedTransaction = await txBuilder.build();
      const serializedTx = completedTransaction.toBroadcastFormat();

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
          coinName: output.coin,
        });
      }
      const spendAmount = completedTransaction.inputs.length === 1 ? completedTransaction.inputs[0].value : 0;
      const parsedTx = { inputs: inputs, outputs: outputs, spendAmount: spendAmount, type: transactionType };
      const feeInfo = { fee: feeEstimate, feeString: feeEstimate.toString() };

      const transaction: MPCTx = {
        serializedTx: serializedTx,
        scanIndex: index,
        coin: walletCoin,
        signableHex: completedTransaction.signablePayload.toString('hex'),
        derivationPath: currPath,
        parsedTx: parsedTx,
        feeInfo: feeInfo,
        coinSpecific: coinSpecific,
      };

      return { txRequests: [{ walletCoin, transactions: [{ unsignedTx: transaction, signatureShares: [] }] }] };
    }

    const completedTransaction = await txBuilder.build();
    const serializedTx = completedTransaction.toBroadcastFormat();

    const transaction: MPCTx = {
      serializedTx: serializedTx,
      scanIndex: index,
    };
    return transaction;
  }

  /**
   * Creates funds sweep recovery transaction(s) without BitGo
   *
   * @param {MPCSweepRecoveryOptions} params parameters needed to combine the signatures
   * and transactions to create broadcastable transactions
   *
   * @returns {MPCTxs} array of the serialized transaction hex strings and indices
   * of the addresses being swept
   */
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
      const tonKeyPair = new TonKeyPair({ pub: accountId });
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
      txBuilder.addSignature({ pub: tonKeyPair.getKeys().pub }, signatureHex);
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

  /** @inheritDoc */
  auditDecryptedKey({ publicKey, prv, multiSigType }: AuditDecryptedKeyParams) {
    if (multiSigType !== 'tss') {
      throw new Error('Unsupported multiSigType');
    }
    auditEddsaPrivateKey(prv, publicKey ?? '');
  }
}
