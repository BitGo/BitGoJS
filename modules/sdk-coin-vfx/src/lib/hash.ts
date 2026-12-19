import { createHash } from 'crypto';
import { VfxSigningFields } from './iface';

/**
 * Hash preimage: Timestamp + FromAddress + ToAddress + Amount + Fee + Nonce + TransactionType + Data,
 * joined with no separators (VerifiedX-Core `Transaction.GetHashPreimage`). `TransactionType` is the
 * enum name. A null `Data` contributes nothing, so a native transfer's preimage ends with `TX`.
 */
export function buildPreimage(fields: VfxSigningFields): string {
  return `${fields.Timestamp}${fields.FromAddress}${fields.ToAddress}${fields.Amount}${fields.Fee}${fields.Nonce}${fields.TransactionType}`;
}

/**
 * Transaction hash text: lowercase hex of SHA-256 over the lowercase hex text of SHA-256(preimage).
 * This is the transaction id on chain and the message that is signed.
 */
export function computeHashText(fields: VfxSigningFields): string {
  const firstPass = createHash('sha256').update(buildPreimage(fields), 'utf8').digest('hex');
  return createHash('sha256').update(firstPass, 'utf8').digest('hex');
}

/** The 32-byte ECDSA digest: SHA-256 over the UTF-8 bytes of the hash text. */
export function signingDigest(hashText: string): Buffer {
  return createHash('sha256').update(hashText, 'utf8').digest();
}
