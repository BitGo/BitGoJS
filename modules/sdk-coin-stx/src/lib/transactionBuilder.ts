import BigNumber from 'bignumber.js';
import BigNum from 'bn.js';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import {
  AuthType,
  BytesReader,
  compressPublicKey,
  createSingleSigSpendingCondition,
  deserializeTransaction,
  emptyMessageSignature,
  isSingleSig,
  sigHashPreSign,
  nextVerification,
  publicKeyFromSignatureVrs,
  StacksWireType,
  PubKeyEncoding,
} from '@stacks/transactions';
import { StacksNetwork } from '@stacks/network';
import {
  BaseAddress,
  BaseFee,
  BaseKey,
  BaseTransactionBuilder,
  BuildTransactionError,
  InvalidParameterValueError,
  InvalidTransactionError,
  ParseTransactionError,
  SigningError,
  xprvToRawPrv,
} from '@bitgo/sdk-core';
import { Transaction } from './transaction';
import { KeyPair } from './keyPair';
import { SignatureData } from './iface';
import { isValidAddress, removeHexPrefix, isValidMemo, isValidPublicKey } from './utils';
import { DEFAULT_MULTISIG_SIG_NUMBER } from './constants';
import { toStacksNetwork } from './network';

export abstract class TransactionBuilder extends BaseTransactionBuilder {
  private _transaction: Transaction;
  protected _fee: BaseFee;
  protected _nonce: number;
  protected _memo: string;
  protected _numberSignatures: number;
  protected _multiSignerKeyPairs: KeyPair[];
  protected _signatures: SignatureData[];
  protected _network: StacksNetwork;
  protected _fromPubKeys: string[];
  // true once the key set is fixed by the caller or by the parsed transaction, not by `sign()`
  private _hasOwnPubKeys = false;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
    this._multiSignerKeyPairs = [];
    this._fromPubKeys = [];
    this._signatures = [];
    this._numberSignatures = DEFAULT_MULTISIG_SIG_NUMBER;
    this._network = toStacksNetwork(_coinConfig);
    this._transaction = new Transaction(_coinConfig);
  }

  /**
   * Initialize the transaction builder fields using the decoded transaction data
   *
   * @param {Transaction} tx the transaction data
   */
  initBuilder(tx: Transaction): void {
    this.transaction = tx;
    // check if it is signed or unsigned tx
    if (tx.stxTransaction.auth.spendingCondition === undefined) {
      throw new InvalidTransactionError('spending condition cannot be undefined');
    }
    const txData = tx.toJson();
    this.fee({ fee: txData.fee.toString() });
    this.nonce(txData.nonce);
    let sigHash = tx.stxTransaction.verifyBegin();

    const authType = tx.stxTransaction.auth.authType ? tx.stxTransaction.auth.authType : AuthType.Standard;
    if (isSingleSig(tx.stxTransaction.auth.spendingCondition)) {
      this._numberSignatures = 1;
      if (tx.stxTransaction.auth.spendingCondition.signature.data !== emptyMessageSignature().data) {
        const signature = tx.stxTransaction.auth.spendingCondition.signature;
        sigHash = sigHashPreSign(
          sigHash,
          authType,
          new BigNum(this._fee.fee).toString(),
          new BigNum(this._nonce).toString()
        );
        this._signatures.push({ ...signature, index: 0, sigHash });
        this._fromPubKeys = [publicKeyFromSignatureVrs(sigHash, signature.data)];
      }
    } else {
      this._numberSignatures = tx.stxTransaction.auth.spendingCondition.signaturesRequired;
      tx.stxTransaction.auth.spendingCondition.fields.forEach((field, index) => {
        if (field.contents.type === StacksWireType.MessageSignature) {
          const signature = field.contents;
          const nextVerify = nextVerification(
            sigHash,
            authType,
            new BigNum(this._fee.fee).toString(),
            new BigNum(this._nonce).toString(),
            PubKeyEncoding.Compressed, // useless param as Compressed is hardcoded in stacks lib
            signature.data
          );
          sigHash = nextVerify.nextSigHash;
          this._signatures.push({ ...signature, index, sigHash });
          this._fromPubKeys.push(Buffer.from(nextVerify.pubKey.data).toString('hex'));
        } else {
          // v7 deserializes an uncompressed-tagged pubkey field back to the 65-byte key; normalise
          // to compressed so it matches the compressed signer keys (from signatures / `sign()`) and
          // the append step, preventing duplicate entries on a rebuild.
          this._fromPubKeys.push(compressPublicKey(field.contents.data));
        }
      });
    }
    this._hasOwnPubKeys = this._fromPubKeys.length > 0;
  }

  /** @inheritdoc */
  protected fromImplementation(rawTransaction: string): Transaction {
    const tx = new Transaction(this._coinConfig);
    this.validateRawTransaction(rawTransaction);
    const stackstransaction = deserializeTransaction(new BytesReader(removeHexPrefix(rawTransaction)));
    tx.stxTransaction = stackstransaction;
    this.initBuilder(tx);
    return this.transaction;
  }

  // region Base Builder
  /** @inheritdoc */
  protected async buildImplementation(): Promise<Transaction> {
    const isMultiSig: boolean = this._fromPubKeys.length > 1;
    // `@stacks/transactions` v7 pre-populates a multisig spending condition with the public keys
    // passed to `makeUnsigned*`. v2 left the field list empty and this builder re-derives it below
    // (one auth field per signer: a signature when available, otherwise the public key). Clear the
    // pre-populated keys so the serialized auth fields stay byte-identical to the previous behaviour.
    const spendingCondition = this._transaction.stxTransaction?.auth?.spendingCondition;
    if (spendingCondition && !isSingleSig(spendingCondition)) {
      spendingCondition.fields = [];
    }
    this._transaction.stxTransaction.setFee(new BigNum(this._fee.fee).toString());
    this._transaction.stxTransaction.setNonce(new BigNum(this._nonce).toString());

    for (let index = 0; index < this._fromPubKeys.length; index++) {
      const pubKey = this._fromPubKeys[index];
      const signature = this.getSignature(pubKey, index);
      if (signature) {
        await this.transaction.signWithSignatures(signature, isMultiSig);
      } else {
        const prvKey = this.getPrivateKey(pubKey, index);
        if (prvKey) {
          await this.transaction.sign(prvKey);
        } else if (isMultiSig) {
          await this.transaction.appendOrigin(pubKey);
        }
      }
    }

    this._transaction.loadInputsAndOutputs();
    return this._transaction;
  }

  private getSignature = (_: string, index: number): SignatureData | undefined =>
    this._signatures.find((s) => s.index === index);
  private getPrivateKey = (pubKey: string, _: number): KeyPair | undefined =>
    this._multiSignerKeyPairs.find((kp) => this.isKeyPairFor(kp, pubKey));
  private isKeyPairFor = (kp: KeyPair, pubKey: string): boolean =>
    kp.getKeys(true).pub === pubKey || kp.getKeys().pub === pubKey;

  /** @inheritdoc */
  protected signImplementation(key: BaseKey): Transaction {
    this.checkDuplicatedKeys(key);
    let prv = key.key;
    if (prv.startsWith('xprv')) {
      const rawPrv = xprvToRawPrv(prv);
      prv = new KeyPair({ prv: rawPrv }).getKeys(true).prv;
    }
    const signer = new KeyPair({ prv: prv });
    this.validateSigner(signer);

    // Signing the transaction is an operation that relies on all the data being set,
    // so we set the source here and leave the actual signing for the build step
    this._multiSignerKeyPairs.push(signer);
    if (!this._hasOwnPubKeys) {
      // No key set to sign against yet: the signers define it, until `fromPubKey` is called
      const publicKey = signer.getKeys(signer.getCompressed()).pub;
      if (!this._fromPubKeys.includes(publicKey)) {
        this._fromPubKeys.push(publicKey);
      }
    }
    return this.transaction;
  }

  /**
   * Validates that the signer is one of the transaction's own keys. Accepting any other key would
   * change the sender address, e.g. turn a 2-of-3 into a 2-of-4.
   *
   * @param {KeyPair} signer - The key pair to check
   */
  private validateSigner(signer: KeyPair): void {
    let isOwnKey = true;
    if (this._hasOwnPubKeys) {
      isOwnKey = this._fromPubKeys.some((pubKey) => this.isKeyPairFor(signer, pubKey));
    } else {
      // An unsigned single-sig transaction only carries the hash of its key
      const condition = this._transaction.stxTransaction?.auth?.spendingCondition;
      if (condition && isSingleSig(condition)) {
        isOwnKey = [signer.getKeys(true).pub, signer.getKeys().pub].some(
          (pubKey) => createSingleSigSpendingCondition(condition.hashMode, pubKey, 0, 0).signer === condition.signer
        );
      }
    }
    if (!isOwnKey) {
      throw new SigningError(`Signing key ${signer.getKeys(true).pub} is not one of the transaction's keys`);
    }
  }

  /** @inheritdoc */
  protected get transaction(): Transaction {
    return this._transaction;
  }

  /** @inheritdoc */
  protected set transaction(transaction: Transaction) {
    this._transaction = transaction;
  }

  /**
   * Validates that the given key is not already in this._multiSignerKeyPairs
   *
   * @param {BaseKey} key - The key to check
   */
  private checkDuplicatedKeys(key: BaseKey) {
    this._multiSignerKeyPairs.forEach((_sourceKeyPair) => {
      if (_sourceKeyPair.getKeys().prv === key.key) {
        throw new SigningError('Repeated sign: ' + key.key);
      }
    });
  }

  /**
   * Set the transaction fees
   *
   * @param {BaseFee} fee The maximum gas to pay
   * @returns {TransactionBuilder} This transaction builder
   */
  fee(fee: BaseFee): this {
    this.validateValue(new BigNumber(fee.fee));
    this._fee = fee;
    return this;
  }

  nonce(n: number): this {
    this._nonce = n;
    return this;
  }

  fromPubKey(senderPubKey: string | string[]): this {
    const pubKeys = senderPubKey instanceof Array ? senderPubKey : [senderPubKey];
    this._fromPubKeys = [];
    pubKeys.forEach((key) => {
      if (isValidPublicKey(key)) {
        this._fromPubKeys.push(key);
      } else {
        throw new InvalidParameterValueError('Invalid public key');
      }
    });
    this._hasOwnPubKeys = this._fromPubKeys.length > 0;
    // `sign` may be called before the key set is known
    this._multiSignerKeyPairs.forEach((signer) => this.validateSigner(signer));
    return this;
  }

  /**
   *  Set the memo
   *
   * @param {string} memo
   * @returns {TransactionBuilder} This transaction builder
   */
  memo(memo: string): this {
    if (!isValidMemo(memo)) {
      throw new BuildTransactionError('Memo is too long');
    }
    this._memo = memo;
    return this;
  }

  /**
   *  Set the number of signatures for multi-sig
   *
   * @param {number} numSigns
   * @returns {TransactionBuilder} This transaction builder
   */
  numberSignatures(numSigns: number): this {
    this.validateValue(new BigNumber(numSigns));
    this._numberSignatures = numSigns;
    return this;
  }

  // region Validators
  /** @inheritdoc */
  validateAddress(address: BaseAddress, addressFormat?: string): void {
    if (!isValidAddress(address.address)) {
      throw new BuildTransactionError('Invalid address ' + address.address);
    }
  }

  /** @inheritdoc */
  validateKey(key: BaseKey): void {
    const keyPair = new KeyPair({ prv: key.key });
    if (!keyPair.getKeys().prv) {
      throw new BuildTransactionError('Invalid key');
    }
  }

  /** @inheritdoc */
  validateRawTransaction(rawTransaction: string): void {
    if (!rawTransaction) {
      throw new InvalidTransactionError('Raw transaction is empty');
    }
    try {
      deserializeTransaction(new BytesReader(removeHexPrefix(rawTransaction)));
    } catch (e) {
      throw new ParseTransactionError('There was an error parsing the raw transaction');
    }
  }

  /** @inheritdoc */
  validateTransaction(transaction?: Transaction): void {
    this.validateFee();
    this.validateNonce();
  }

  /** @inheritdoc */
  validateValue(value: BigNumber): void {
    if (value.isLessThan(0)) {
      throw new BuildTransactionError('Value cannot be less than zero');
    }
  }

  /**
   * Validates that the fee field is defined
   */
  private validateFee(): void {
    if (this._fee === undefined) {
      throw new BuildTransactionError('Invalid transaction: missing fee');
    }
    try {
      this.validateValue(new BigNumber(this._fee.fee));
    } catch (e) {
      throw new BuildTransactionError('Invalid fee');
    }
  }

  /**
   * Validates that nonce is defined
   */
  private validateNonce(): void {
    if (this._nonce === undefined) {
      throw new BuildTransactionError('Invalid transaction: missing nonce');
    }
    try {
      this.validateValue(new BigNumber(this._nonce));
    } catch (e) {
      throw new BuildTransactionError(`Invalid nonce ${this._nonce}`);
    }
  }
}
