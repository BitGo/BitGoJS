import { secp256k1 } from '@noble/curves/secp256k1';
import bs58 from 'bs58';

export interface DecodedSignature {
  /** 32-byte r, hex. */
  r: string;
  /** 32-byte s, hex. */
  s: string;
  /** 65-byte uncompressed public key, hex, with the 04 prefix. */
  publicKey: string;
}

/**
 * Builds the `Signature` field: base64(DER(r, s)) + "." + base58(64-byte uncompressed public key
 * without the 04 prefix). Plain base58, no checksum. `s` is normalised to low-s.
 */
export function encodeSignature(r: string, s: string, publicKey: string): string {
  const signature = new secp256k1.Signature(BigInt(`0x${r}`), BigInt(`0x${s}`)).normalizeS();
  const point = secp256k1.ProjectivePoint.fromHex(publicKey);
  const uncompressed = Buffer.from(point.toRawBytes(false));
  const der = Buffer.from(signature.toDERRawBytes()).toString('base64');
  return `${der}.${bs58.encode(uncompressed.subarray(1))}`;
}

/** Splits a `Signature` field into r, s and the uncompressed public key. */
export function decodeSignature(signatureField: string): DecodedSignature {
  const parts = signatureField.split('.');
  if (parts.length !== 2) {
    throw new Error('Signature must be <base64 DER>.<base58 public key>');
  }
  const der = Buffer.from(parts[0], 'base64');
  if (der.toString('base64') !== parts[0]) {
    throw new Error('Signature DER must be canonical base64');
  }
  const signature = secp256k1.Signature.fromDER(der);
  const publicKeyBody = Buffer.from(bs58.decode(parts[1]));
  if (publicKeyBody.length !== 64) {
    throw new Error('Signature public key must be 64 bytes');
  }
  const publicKey = Buffer.concat([Buffer.from([0x04]), publicKeyBody]);
  secp256k1.ProjectivePoint.fromHex(publicKey).assertValidity();
  return {
    r: signature.r.toString(16).padStart(64, '0'),
    s: signature.s.toString(16).padStart(64, '0'),
    publicKey: publicKey.toString('hex'),
  };
}

/** Verifies a `Signature` field over a 32-byte digest with the public key it carries. */
export function verifySignature(signatureField: string, digest: Buffer): boolean {
  const { r, s, publicKey } = decodeSignature(signatureField);
  const signature = new secp256k1.Signature(BigInt(`0x${r}`), BigInt(`0x${s}`));
  return secp256k1.verify(signature, digest, publicKey, { prehash: false, lowS: true });
}
