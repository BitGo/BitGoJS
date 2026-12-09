import { BaseKey, BaseTransaction, InvalidTransactionError, TransactionType } from '@bitgo/sdk-core';
import { BaseCoin as CoinConfig, NetworkType } from '@bitgo/statics';
import { fromDecimalText, isCanonicalDecimalText } from './amount';
import { getAddressFromPublicKey, isValidAddress, VfxNetwork } from './address';
import { TX_TYPE_NAME, TX_TYPE_NUMBER } from './constants';
import { computeHashText, signingDigest } from './hash';
import { TxData, VfxSigningFields, VfxTransactionExplanation } from './iface';
import { encodeSignature, verifySignature } from './signature';

/** The only keys the internal signing format may carry. */
const SIGNING_FIELD_KEYS: Record<string, true> = {
  Timestamp: true,
  FromAddress: true,
  ToAddress: true,
  Amount: true,
  Fee: true,
  Nonce: true,
  TransactionType: true,
  Data: true,
  Hash: true,
};

export class Transaction extends BaseTransaction {
  protected _fields?: VfxSigningFields;

  constructor(_coinConfig: Readonly<CoinConfig>) {
    super(_coinConfig);
  }

  get network(): VfxNetwork {
    return this._coinConfig.network.type === NetworkType.MAINNET ? 'mainnet' : 'testnet';
  }

  get fields(): VfxSigningFields {
    if (!this._fields) {
      throw new InvalidTransactionError('Empty transaction');
    }
    return this._fields;
  }

  set fields(fields: VfxSigningFields) {
    this.validateFields(fields);
    const hash = computeHashText(fields);
    if (fields.Hash !== undefined && fields.Hash !== hash) {
      throw new InvalidTransactionError(`Hash ${fields.Hash} does not match the transaction fields (${hash})`);
    }
    this._fields = {
      Timestamp: fields.Timestamp,
      FromAddress: fields.FromAddress,
      ToAddress: fields.ToAddress,
      Amount: fields.Amount,
      Fee: fields.Fee,
      Nonce: fields.Nonce,
      TransactionType: fields.TransactionType,
      Data: fields.Data,
      Hash: hash,
    };
    this._id = hash;
    this._signatures = [];
  }

  /** Hex of the UTF-8 hash text; MPCv2 signs SHA-256 of these bytes (`getHashFunction`). */
  get signableHex(): string {
    return Buffer.from(this.fields.Hash as string, 'utf8').toString('hex');
  }

  /** Parses the internal signing format (hex of UTF-8 JSON, as produced by `toInternalHex`). */
  fromRawTransaction(rawTransaction: string): void {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(Buffer.from(rawTransaction, 'hex').toString('utf8'));
    } catch (e) {
      throw new InvalidTransactionError(`Invalid VFX transaction: ${(e as Error).message}`);
    }
    this.fields = parsed as unknown as VfxSigningFields;
  }

  /**
   * Adds an ECDSA signature (r, s hex) made with `publicKey` over `signingDigest(hash)`. The signature
   * is checked before it is kept, and the key must derive the sender address.
   */
  addSignature(r: string, s: string, publicKey: string): void {
    const fields = this.fields;
    if (getAddressFromPublicKey(publicKey, this.network) !== fields.FromAddress) {
      throw new InvalidTransactionError('Signing public key does not derive the sender address');
    }
    const signature = encodeSignature(r, s, publicKey);
    if (!verifySignature(signature, signingDigest(fields.Hash as string))) {
      throw new InvalidTransactionError('Signature does not verify over the transaction hash');
    }
    this._signatures = [signature];
  }

  /**
   * Internal signing format: hex of the UTF-8 JSON of the signing fields (what the HSM parses), always
   * in the same key order with no whitespace. `verifyTransaction` requires the prebuilt hex to equal
   * this form byte for byte, so the bytes that were verified are the bytes the HSM signs.
   */
  toInternalHex(): string {
    return Buffer.from(JSON.stringify(this.fields), 'utf8').toString('hex');
  }

  /**
   * Node JSON for `SendRawTransaction`. Amount and Fee are written as numeric literals with their
   * canonical text (`1.0`, never `1`), so the JSON is assembled by hand rather than by `JSON.stringify`.
   */
  toBroadcastFormat(): string {
    const fields = this.fields;
    const [signature] = this._signatures;
    if (!signature) {
      throw new InvalidTransactionError('Transaction is not signed');
    }
    return (
      `{"Hash":${JSON.stringify(fields.Hash)},"ToAddress":${JSON.stringify(fields.ToAddress)},` +
      `"FromAddress":${JSON.stringify(fields.FromAddress)},"Amount":${fields.Amount},"Nonce":${fields.Nonce},` +
      `"Fee":${fields.Fee},"Timestamp":${fields.Timestamp},"Data":null,` +
      `"Signature":${JSON.stringify(signature)},"TransactionType":${TX_TYPE_NUMBER}}`
    );
  }

  /** @inheritdoc */
  toJson(): TxData {
    const fields = this.fields;
    return {
      id: fields.Hash as string,
      sender: fields.FromAddress,
      recipient: fields.ToAddress,
      amount: fromDecimalText(fields.Amount),
      fee: fromDecimalText(fields.Fee),
      nonce: fields.Nonce,
      timestamp: fields.Timestamp,
      type: TransactionType.Send,
    };
  }

  /** @inheritdoc */
  explainTransaction(): VfxTransactionExplanation {
    const json = this.toJson();
    return {
      displayOrder: ['id', 'outputAmount', 'changeAmount', 'outputs', 'changeOutputs', 'fee', 'type'],
      id: json.id,
      outputs: [{ address: json.recipient, amount: json.amount }],
      outputAmount: json.amount,
      changeOutputs: [],
      changeAmount: '0',
      fee: { fee: json.fee },
      type: json.type,
    };
  }

  /** @inheritdoc */
  canSign(_key: BaseKey): boolean {
    return false;
  }

  private validateFields(fields: VfxSigningFields): void {
    if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) {
      throw new InvalidTransactionError('Transaction must be a JSON object');
    }
    const unexpected = Object.keys(fields).filter((key) => SIGNING_FIELD_KEYS[key] !== true);
    if (unexpected.length > 0) {
      throw new InvalidTransactionError(`Unexpected transaction fields: ${unexpected.join(', ')}`);
    }
    if (fields.TransactionType !== TX_TYPE_NAME) {
      throw new InvalidTransactionError(`Unsupported transaction type: ${fields.TransactionType}`);
    }
    if (fields.Data !== null) {
      throw new InvalidTransactionError('Data must be null for a native transfer');
    }
    if (!Number.isSafeInteger(fields.Timestamp) || fields.Timestamp <= 0) {
      throw new InvalidTransactionError(`Invalid timestamp: ${fields.Timestamp}`);
    }
    if (!Number.isSafeInteger(fields.Nonce) || fields.Nonce < 0) {
      throw new InvalidTransactionError(`Invalid nonce: ${fields.Nonce}`);
    }
    for (const [name, address] of [
      ['FromAddress', fields.FromAddress],
      ['ToAddress', fields.ToAddress],
    ] as const) {
      if (!isValidAddress(address, this.network)) {
        throw new InvalidTransactionError(`Invalid ${name}: ${address}`);
      }
    }
    for (const [name, text] of [
      ['Amount', fields.Amount],
      ['Fee', fields.Fee],
    ] as const) {
      if (typeof text !== 'string' || !isCanonicalDecimalText(text)) {
        throw new InvalidTransactionError(`${name} must be canonical decimal text, got: ${text}`);
      }
      try {
        fromDecimalText(text);
      } catch (e) {
        throw new InvalidTransactionError(`Invalid ${name}: ${(e as Error).message}`);
      }
    }
    if (fromDecimalText(fields.Amount) === '0') {
      throw new InvalidTransactionError('Amount must be greater than zero');
    }
  }
}
