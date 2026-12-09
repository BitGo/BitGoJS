import {
  AuditDecryptedKeyParams,
  BaseCoin,
  BitGoBase,
  InvalidAddressError,
  KeyPair,
  MethodNotImplementedError,
  MPCAlgorithm,
  MultisigType,
  multisigTypes,
  ParsedTransaction,
  ParseTransactionOptions,
  SignedTransaction,
  SignTransactionOptions,
  UnexpectedAddressError,
  VerifyTransactionOptions,
  verifyMPCWalletAddress,
} from '@bitgo/sdk-core';
import { auditEcdsaPrivateKey } from '@bitgo/sdk-lib-mpc';
import { BaseCoin as StaticsBaseCoin, NetworkType } from '@bitgo/statics';
import BigNumber from 'bignumber.js';
import { createHash, Hash } from 'crypto';
import { getAddressFromPublicKey, isValidAddress, isValidPublicKey, VfxNetwork } from './lib/address';
import { computeFee, MAX_FEE_BASE_UNITS } from './lib/fee';
import { TransactionHexParams, TssVerifyVfxAddressOptions, VfxTransactionExplanation } from './lib/iface';
import { KeyPair as VfxKeyPair } from './lib/keyPair';
import { TransactionBuilderFactory } from './lib/transactionBuilderFactory';

export class Vfx extends BaseCoin {
  protected readonly _staticsCoin: Readonly<StaticsBaseCoin>;

  protected constructor(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>) {
    super(bitgo);
    if (!staticsCoin) {
      throw new Error('missing required constructor parameter staticsCoin');
    }
    this._staticsCoin = staticsCoin;
  }

  static createInstance(bitgo: BitGoBase, staticsCoin?: Readonly<StaticsBaseCoin>): BaseCoin {
    return new Vfx(bitgo, staticsCoin);
  }

  getChain(): string {
    return this._staticsCoin.name;
  }

  getBaseChain(): string {
    return this._staticsCoin.name;
  }

  getFamily(): string {
    return this._staticsCoin.family;
  }

  getFullName(): string {
    return this._staticsCoin.fullName;
  }

  getBaseFactor(): number {
    return Math.pow(10, this._staticsCoin.decimalPlaces);
  }

  get network(): VfxNetwork {
    return this._staticsCoin.network.type === NetworkType.MAINNET ? 'mainnet' : 'testnet';
  }

  /** @inheritdoc */
  supportsTss(): boolean {
    return true;
  }

  /** @inheritdoc */
  getDefaultMultisigType(): MultisigType {
    return multisigTypes.tss;
  }

  /** @inheritdoc */
  getMPCAlgorithm(): MPCAlgorithm {
    return 'ecdsa';
  }

  /** @inheritdoc VerifiedX signs SHA-256 of the transaction hash text, which is the signableHex. */
  getHashFunction(): Hash {
    return createHash('sha256');
  }

  isValidAddress(address: string): boolean {
    return isValidAddress(address, this.network);
  }

  isValidPub(pub: string): boolean {
    return isValidPublicKey(pub);
  }

  isValidPrv(prv: string): boolean {
    return /^[0-9a-fA-F]{64}$/.test(prv);
  }

  generateKeyPair(seed?: Buffer): KeyPair {
    const keyPair = seed ? new VfxKeyPair({ seed }) : new VfxKeyPair();
    const { pub, prv } = keyPair.getKeys();
    if (!prv) {
      throw new Error('Missing private key');
    }
    return { pub, prv };
  }

  /** @inheritdoc */
  async isWalletAddress(params: TssVerifyVfxAddressOptions): Promise<boolean> {
    const { address } = params;
    if (!this.isValidAddress(address)) {
      throw new InvalidAddressError(`invalid address: ${address}`);
    }
    const matches = await verifyMPCWalletAddress(
      { ...params, keyCurve: 'secp256k1' },
      this.isValidAddress.bind(this),
      (publicKey) => getAddressFromPublicKey(publicKey, this.network)
    );
    if (!matches) {
      throw new UnexpectedAddressError(`address validation failure: address ${address} is not a wallet address`);
    }
    return true;
  }

  /**
   * Explains a transaction in the internal signing format. If `signableHex` is given, it must equal
   * the hex of the hash recomputed from the transaction fields.
   */
  async explainTransaction(params: TransactionHexParams): Promise<VfxTransactionExplanation> {
    const transaction = this.getBuilderFactory().from(params.transactionHex).transaction;
    if (params.signableHex !== undefined && params.signableHex.toLowerCase() !== transaction.signableHex) {
      throw new Error('signableHex does not match the transaction');
    }
    return transaction.explainTransaction();
  }

  /**
   * Checks the transaction about to be signed. `txHex` is the serialized transaction and `txInfo` the
   * signableHex (coin feature TSS_VERIFY_USE_SERIALIZED_TX_HEX). Fails closed: the serialized bytes
   * must be the canonical internal form, `signableHex` must be its hash, there must be exactly one
   * intended recipient matching the transfer, the fee must be the formula fee and the sender must be
   * the wallet's root address.
   */
  async verifyTransaction(params: VerifyTransactionOptions): Promise<boolean> {
    const { txParams, txPrebuild, wallet } = params;
    const txHex = txPrebuild?.txHex;
    if (!txHex) {
      throw new Error('missing required tx prebuild property txHex');
    }
    const transaction = this.getBuilderFactory().from(txHex).transaction;
    if (transaction.toInternalHex() !== txHex.toLowerCase()) {
      throw new Error('serialized transaction is not in canonical form');
    }
    const signableHex = typeof txPrebuild.txInfo === 'string' ? txPrebuild.txInfo : undefined;
    if (signableHex !== undefined && signableHex.toLowerCase() !== transaction.signableHex) {
      throw new Error('signableHex does not match the transaction');
    }
    const fields = transaction.fields;
    const json = transaction.toJson();

    const expectedFee = computeFee({
      from: fields.FromAddress,
      to: fields.ToAddress,
      amountText: fields.Amount,
      nonce: fields.Nonce,
      timestamp: fields.Timestamp,
    });
    if (json.fee !== expectedFee || new BigNumber(json.fee).isGreaterThan(MAX_FEE_BASE_UNITS)) {
      throw new Error(`Transaction fee ${json.fee} does not match the expected fee ${expectedFee}`);
    }

    const rootAddress = wallet?.coinSpecific()?.rootAddress;
    if (typeof rootAddress !== 'string') {
      throw new Error('missing wallet root address to verify the transaction sender');
    }
    if (rootAddress !== fields.FromAddress) {
      throw new Error(`Transaction sender ${fields.FromAddress} is not the wallet address ${rootAddress}`);
    }

    // Every VFX transaction is a single-recipient send, so the intent must name exactly one recipient.
    const recipients = txParams?.recipients;
    if (!Array.isArray(recipients) || recipients.length === 0) {
      throw new Error('missing recipients to verify the transaction against');
    }
    if (recipients.length > 1) {
      throw new Error(
        `${this.getChain()} doesn't support sending to more than 1 destination address within a single transaction. Try again, using only a single recipient.`
      );
    }
    const [recipient] = recipients;
    if (recipient.address !== json.recipient || !new BigNumber(recipient.amount).isEqualTo(json.amount)) {
      throw new Error('Tx outputs does not match with expected txParams recipients');
    }
    return true;
  }

  /** @inheritdoc */
  async parseTransaction(_params: ParseTransactionOptions): Promise<ParsedTransaction> {
    return {};
  }

  // TSS-only: signing happens through threshold ECDSA, never with a single key.
  async signTransaction(_params: SignTransactionOptions): Promise<SignedTransaction> {
    throw new MethodNotImplementedError('signTransaction');
  }

  /** @inheritdoc */
  auditDecryptedKey({ multiSigType, prv, publicKey }: AuditDecryptedKeyParams): void {
    if (multiSigType !== 'tss') {
      throw new Error('Unsupported multisigtype');
    }
    auditEcdsaPrivateKey(prv as string, publicKey as string);
  }

  private getBuilderFactory(): TransactionBuilderFactory {
    return new TransactionBuilderFactory(this._staticsCoin);
  }
}
