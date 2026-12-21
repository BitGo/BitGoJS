import {
  TransactionExplanation as BaseTransactionExplanation,
  TransactionType as BitGoTransactionType,
  TssVerifyAddressOptions,
} from '@bitgo/sdk-core';

/**
 * Internal signing format of a VerifiedX native transfer, carried hex-encoded as `serializedTxHex`.
 * This is what the HSM (`BGM_VFX`) parses and recomputes the digest from. `Amount` and `Fee` are
 * strings holding the canonical decimal text exactly as it appears in the hash preimage.
 */
export interface VfxSigningFields {
  Timestamp: number;
  FromAddress: string;
  ToAddress: string;
  Amount: string;
  Fee: string;
  Nonce: number;
  TransactionType: 'TX';
  Data: null;
  /** Lowercase hex hash text; when present it must equal the hash recomputed from the fields. */
  Hash?: string;
}

export interface TxData {
  id: string;
  sender: string;
  recipient: string;
  /** In base units. */
  amount: string;
  /** In base units. */
  fee: string;
  nonce: number;
  timestamp: number;
  type: BitGoTransactionType;
}

export interface VfxTransactionExplanation extends BaseTransactionExplanation {
  type: BitGoTransactionType;
}

export interface TransactionHexParams {
  transactionHex: string;
  signableHex?: string;
}

export type TssVerifyVfxAddressOptions = TssVerifyAddressOptions;
