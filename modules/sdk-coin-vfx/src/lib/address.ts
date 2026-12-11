import { secp256k1 } from '@noble/curves/secp256k1';
import bs58check from 'bs58check';
import { createHash } from 'crypto';
import {
  ADDRESS_PAYLOAD_LENGTH,
  ADDRESS_VERSION_MAINNET,
  ADDRESS_VERSION_TESTNET,
  RESERVE_ADDRESS_PREFIX,
} from './constants';

export type VfxNetwork = 'mainnet' | 'testnet';

const VERSION_BYTE: Record<VfxNetwork, number> = {
  mainnet: ADDRESS_VERSION_MAINNET,
  testnet: ADDRESS_VERSION_TESTNET,
};

/**
 * True if `address` is a regular VerifiedX address on `network`: Base58Check, 21-byte payload, the
 * network's version byte. Reserve ("xRBX…") addresses are rejected.
 */
export function isValidAddress(address: string, network: VfxNetwork): boolean {
  if (typeof address !== 'string' || address.startsWith(RESERVE_ADDRESS_PREFIX)) {
    return false;
  }
  let payload: Buffer;
  try {
    payload = Buffer.from(bs58check.decode(address));
  } catch {
    return false;
  }
  return payload.length === ADDRESS_PAYLOAD_LENGTH && payload[0] === VERSION_BYTE[network];
}

/** True if `publicKey` is a valid secp256k1 public key, compressed (33 bytes) or uncompressed (65 bytes), hex. */
export function isValidPublicKey(publicKey: string): boolean {
  if (typeof publicKey !== 'string' || !/^([0-9a-fA-F]{66}|[0-9a-fA-F]{130})$/.test(publicKey)) {
    return false;
  }
  try {
    secp256k1.ProjectivePoint.fromHex(publicKey).assertValidity();
    return true;
  } catch {
    return false;
  }
}

/**
 * Address of a secp256k1 public key: Base58Check(version + RIPEMD160(SHA256(uncompressed public key))).
 * Accepts a compressed or uncompressed key; MPC keys are compressed and are expanded first.
 */
export function getAddressFromPublicKey(publicKey: string, network: VfxNetwork): string {
  if (!isValidPublicKey(publicKey)) {
    throw new Error(`Invalid public key: ${publicKey}`);
  }
  const uncompressed = Buffer.from(secp256k1.ProjectivePoint.fromHex(publicKey).toRawBytes(false));
  const hash = createHash('ripemd160').update(createHash('sha256').update(uncompressed).digest()).digest();
  return bs58check.encode(Buffer.concat([Buffer.from([VERSION_BYTE[network]]), hash]));
}
