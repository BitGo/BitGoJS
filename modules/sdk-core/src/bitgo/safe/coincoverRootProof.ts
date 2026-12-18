/**
 * @prettier
 *
 * CoinCover safe-root issuance proof verification.
 *
 * CoinCover signs the RFC 8785 canonical JSON payload it returns as `signed_payload` with a
 * P-256 attestation key. Verification must use the exact received bytes of that string: the
 * payload is never re-serialised, because the signature covers those bytes and any
 * canonicalisation on our side would be a different message.
 *
 * Checks (each failure throws `CoinCoverRootProofError`):
 *   1. The DER signature verifies over the exact signed_payload bytes with a pinned key.
 *   2. signed_fields in the payload is exactly external_customer_id, external_package_id, key_id,
 *      and the payload signs exactly those plus public_key and signed_fields.
 *   3. key_id matches.
 *   4. external_customer_id and external_package_id match the enterprise and the safe.
 *   5. public_key, rebuilt for the slot, equals the stored root pub.
 *   6. The top-level signed_fields equals the signed one and is exactly the three fields (full
 *      verifier only).
 *   7. derived_root encodes the same key and chain code as public_key (full verifier only).
 *   8. derived_root is present in the slot's shape: xpub for secp256k1, pub for ed25519 (full
 *      verifier only).
 */

import { p256 } from '@noble/curves/p256';
import { bip32, networks } from '@bitgo/utxo-lib';
import { decodeDerivableEd25519Pub, encodeDerivableEd25519Pub, isDerivableEd25519Pub } from '@bitgo/sdk-lib-safes';

export interface CoinCoverRootProof {
  /** The stored root pub: a depth-0 xpub for secp256k1, a 103-char base32 pub||chainCode for ed25519. */
  pub: string;
  slot: 'secp256k1Multisig' | 'ed25519Multisig';
  /** CoinCover's id for the root (`key_id` in the response). */
  keyId: string;
  /** The response's `signed_payload`, verbatim. */
  signedPayload: string;
  /** The response's base64 DER ECDSA P-256 signature. */
  signature: string;
  /** BitGo's enterprise (public) id; must equal the proof's `external_customer_id`. */
  enterpriseId: string;
  /** The safe's public id; must equal the proof's `external_package_id`. */
  safeId: string;
  /** Pinned CoinCover attestation public keys for the environment. */
  attestationPublicKeys: readonly string[];
  /** The response's `derived_root`, in the slot's shape (`xpub` for secp256k1, `pub` for ed25519). */
  derivedRoot: CoinCoverDerivedRoot;
  /** The response's top-level `signed_fields`, verbatim. */
  signedFields: readonly string[];
}

/**
 * A root wallet platform already stored. Wallet platform keeps neither `derived_root` nor the
 * top-level `signed_fields`; both are unsigned response fields, and the signed payload still binds
 * the key, the ids and the signed fields.
 */
export type CoinCoverStoredRootProof = Omit<CoinCoverRootProof, 'derivedRoot' | 'signedFields'>;

/** CoinCover's `derived_root`: the issuer's own encoding of the same root, one field per curve. */
export interface CoinCoverDerivedRoot {
  /** secp256k1 only. The issuer's xpub, which is not depth 0; never stored. */
  xpub?: string;
  /** ed25519 only. The root pub as canonical 103-character base32 (pub32 ‖ chainCode32). */
  pub?: string;
}

/** The fields CoinCover signs for a safe root: exactly these, in any order. */
const SAFE_ROOT_SIGNED_FIELDS = ['external_customer_id', 'external_package_id', 'key_id'] as const;
/** Keys signed_payload must hold: public_key, the signed fields, and signed_fields itself. */
const SIGNED_PAYLOAD_KEYS = [...SAFE_ROOT_SIGNED_FIELDS, 'public_key', 'signed_fields'];

/** Thrown when a CoinCover safe-root proof fails; `check` names the failed check. */
export class CoinCoverRootProofError extends Error {
  constructor(public readonly check: string) {
    super(`CoinCover safe-root proof failed: ${check}`);
    this.name = 'CoinCoverRootProofError';
  }
}

function fail(check: string): never {
  throw new CoinCoverRootProofError(check);
}

/** True when the keys hold exactly the expected strings, each once, in any order. */
function hasExactKeys(keys: readonly unknown[], expected: readonly string[]): boolean {
  const sorted = keys.slice().sort();
  const wanted = expected.slice().sort();
  return sorted.length === wanted.length && sorted.every((key, i) => key === wanted[i]);
}

/** True for an array of exactly external_customer_id, external_package_id and key_id. */
function isSafeRootSignedFields(fields: unknown): fields is string[] {
  return Array.isArray(fields) && hasExactKeys(fields, SAFE_ROOT_SIGNED_FIELDS);
}

/** CoinCover's `public_key` is the public key followed by the chain code, both hex. */
function splitPublicKey(publicKey: string, slot: CoinCoverRootProof['slot']): { publicKey: Buffer; chainCode: Buffer } {
  if (!/^(?:[0-9a-f]{2})+$/.test(publicKey)) {
    fail('public_key is not lowercase hex');
  }
  const bytes = Buffer.from(publicKey, 'hex');
  if (slot === 'secp256k1Multisig') {
    const isCompressedPoint = bytes.length === 65 && (bytes[0] === 0x02 || bytes[0] === 0x03);
    if (!isCompressedPoint) {
      fail('public_key is not a compressed secp256k1 key plus chain code');
    }
    return { publicKey: bytes.subarray(0, 33), chainCode: bytes.subarray(33) };
  }
  if (bytes.length !== 64) {
    fail('public_key is not an ed25519 key plus chain code');
  }
  return { publicKey: bytes.subarray(0, 32), chainCode: bytes.subarray(32) };
}

/**
 * Encodes the root pub from CoinCover's raw `public_key`: a depth-0 xpub for secp256k1 (the
 * issuer's `derived_root.xpub` is not depth 0, so multi-level derivation from it fails), with xpub
 * version bytes on every network, or the 103-char base32 composite for ed25519.
 */
export function buildCoinCoverRootPub({
  publicKey,
  slot,
}: {
  publicKey: string;
  slot: CoinCoverRootProof['slot'];
}): string {
  const key = splitPublicKey(publicKey, slot);
  if (slot === 'ed25519Multisig') {
    // Not decoded as a curve point: the signature check has already authenticated these bytes,
    // so the issuer is trusted to send a valid ed25519 key.
    return encodeDerivableEd25519Pub(key.publicKey, key.chainCode);
  }
  try {
    return bip32.fromPublicKey(key.publicKey, key.chainCode, networks.bitcoin).toBase58();
  } catch {
    fail('public_key is not a valid secp256k1 key');
  }
}

/** `derived_root` must be in the slot's shape and encode `public_key`. */
function checkDerivedRoot(
  derivedRoot: CoinCoverDerivedRoot | undefined,
  publicKey: string,
  slot: CoinCoverRootProof['slot']
): void {
  if (typeof derivedRoot !== 'object' || derivedRoot === null) {
    fail('derived_root');
  }
  if (slot === 'secp256k1Multisig' && derivedRoot.pub !== undefined) {
    fail('derived_root has pub for the secp256k1 slot');
  }
  if (slot === 'ed25519Multisig' && derivedRoot.xpub !== undefined) {
    fail('derived_root has xpub for the ed25519 slot');
  }
  const expected = splitPublicKey(publicKey, slot);
  const expectedHex = Buffer.concat([expected.publicKey, expected.chainCode]).toString('hex');
  if (slot === 'ed25519Multisig') {
    if (typeof derivedRoot.pub !== 'string' || !isDerivableEd25519Pub(derivedRoot.pub)) {
      fail('derived_root.pub');
    }
    const decoded = decodeDerivableEd25519Pub(derivedRoot.pub);
    if (Buffer.concat([Buffer.from(decoded.pub), Buffer.from(decoded.chainCode)]).toString('hex') !== expectedHex) {
      fail('derived_root.pub does not encode public_key');
    }
    return;
  }
  if (typeof derivedRoot.xpub !== 'string') {
    fail('derived_root.xpub');
  }
  let node: { publicKey: Buffer; chainCode: Buffer };
  try {
    node = bip32.fromBase58(derivedRoot.xpub);
  } catch {
    fail('derived_root.xpub encoding');
  }
  if (Buffer.concat([node.publicKey, node.chainCode]).toString('hex') !== expectedHex) {
    fail('derived_root.xpub does not encode public_key');
  }
}

/** Unwraps a DER SubjectPublicKeyInfo for P-256 to its uncompressed point. */
function pointFromSpki(der: Buffer): Uint8Array | undefined {
  // 30 59 · 30 13 · OIDs · 03 42 00 · 04 || x || y — 91 bytes for P-256.
  const isP256Spki = der.length === 91 && der[0] === 0x30 && der[23] === 0x03 && der[26] === 0x04;
  return isP256Spki ? der.subarray(26) : undefined;
}

/**
 * Decodes a pinned attestation key. Accepts hex (compressed or uncompressed), PEM, base64 DER SPKI,
 * or base64 raw x||y; returns undefined for anything else, which never verifies.
 */
function parseAttestationPublicKey(encoded: string): Uint8Array | undefined {
  if (/-----BEGIN [A-Z ]+-----/.test(encoded)) {
    return pointFromSpki(Buffer.from(encoded.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''), 'base64'));
  }

  const isHexPoint = /^[0-9a-fA-F]+$/.test(encoded) && (encoded.length === 66 || encoded.length === 130);
  if (isHexPoint) {
    const bytes = Buffer.from(encoded, 'hex');
    const isCompressed = bytes.length === 33 && (bytes[0] === 0x02 || bytes[0] === 0x03);
    const isUncompressed = bytes.length === 65 && bytes[0] === 0x04;
    return isCompressed || isUncompressed ? bytes : undefined;
  }

  const raw = Buffer.from(encoded, 'base64');
  if (raw.length === 64 && raw.toString('base64').replace(/=+$/, '') === encoded.replace(/=+$/, '')) {
    return Buffer.concat([Buffer.from([0x04]), raw]);
  }
  return raw.length > 0 && raw[0] === 0x30 ? pointFromSpki(raw) : undefined;
}

/**
 * Runs every check on the signed payload: the signature, the payload's shape and signed fields,
 * the ids, and the root pub. Returns the validated `public_key` and the payload's signed fields.
 * The signature is checked first, so every later failure is about authenticated input.
 */
function verifySignedRoot(proof: CoinCoverStoredRootProof): { public_key: string; signed_fields: string[] } {
  if (proof.attestationPublicKeys.length === 0) {
    fail('no pinned attestation public keys');
  }
  // A pinned key that does not parse is skipped, so a malformed entry cannot block rotation; a
  // list where no key parses still fails, below, because nothing verifies.
  const pinnedKeys = proof.attestationPublicKeys
    .map(parseAttestationPublicKey)
    .filter((key): key is Uint8Array => key !== undefined);
  let signature: { r: bigint; s: bigint };
  try {
    signature = p256.Signature.fromDER(Buffer.from(proof.signature, 'base64'));
  } catch {
    fail('signature encoding');
  }
  const message = Buffer.from(proof.signedPayload, 'utf8');
  // noble hashes the message with SHA-256 (no Node crypto) and returns false for a key that is not
  // a curve point. CoinCover's signature may be high-S, so do not reject on malleability.
  const verified = pinnedKeys.some((pinnedKey) =>
    p256.verify({ r: signature.r, s: signature.s }, message, pinnedKey, { prehash: true, lowS: false })
  );
  if (!verified) {
    fail('signature');
  }

  let signed: unknown;
  try {
    signed = JSON.parse(proof.signedPayload);
  } catch {
    fail('signed payload is not valid JSON');
  }
  if (typeof signed !== 'object' || signed === null || Array.isArray(signed)) {
    fail('signed payload is not a JSON object');
  }
  if (!hasExactKeys(Object.keys(signed), SIGNED_PAYLOAD_KEYS)) {
    fail('signed payload fields');
  }

  const payload = signed as Record<string, unknown>;
  if (!isSafeRootSignedFields(payload.signed_fields)) {
    fail('signed payload signed_fields');
  }
  const signedFields = payload.signed_fields;
  if (payload.key_id !== proof.keyId) {
    fail('key_id');
  }
  if (payload.external_customer_id !== proof.enterpriseId) {
    fail('external_customer_id');
  }
  if (payload.external_package_id !== proof.safeId) {
    fail('external_package_id');
  }

  const publicKey = payload.public_key;
  if (typeof publicKey !== 'string') {
    fail('public_key is not lowercase hex');
  }
  if (buildCoinCoverRootPub({ publicKey, slot: proof.slot }) !== proof.pub) {
    fail('public_key does not match root pub');
  }

  return { public_key: publicKey, signed_fields: signedFields };
}

/**
 * Verifies the CoinCover issuance proof for a safe root. Resolves when every check listed at the
 * top of this file passes; throws `CoinCoverRootProofError` on the first failed check. The
 * signature is checked first, so every later failure is about authenticated input.
 */
export async function verifyCoinCoverSafeRootProof(proof: CoinCoverRootProof): Promise<void> {
  const payload = verifySignedRoot(proof);
  if (!isSafeRootSignedFields(proof.signedFields)) {
    fail('signed_fields');
  }
  if (!hasExactKeys(proof.signedFields, payload.signed_fields)) {
    fail('signed_fields does not match signed payload');
  }
  checkDerivedRoot(proof.derivedRoot, payload.public_key, proof.slot);
}

/**
 * Verifies the issuance proof of a root wallet platform already stored, whose `derived_root` and
 * top-level `signed_fields` were not kept. Both are unsigned response fields, and the signed
 * payload still binds the key, the ids and the signed fields. Runs checks 1-5 listed at the top of
 * this file; throws `CoinCoverRootProofError` on the first failed check.
 */
export async function verifyCoinCoverStoredRootProof(proof: CoinCoverStoredRootProof): Promise<void> {
  verifySignedRoot(proof);
}
