import * as pgp from 'openpgp';

/**
 * PGP signing and verification shared by every MPC protocol's comms layer. Keep protocol
 * comms layers re-exporting from here rather than copying: the EdDSA MPS verifier was copied
 * from an older pattern without clock-skew tolerance, and the RedPallas copy inherited the gap.
 */

/**
 * How far a peer's signature may be dated ahead of the local clock. Air-gapped offline vault
 * consoles (OVC) can drift by hours from the HSM that signs BitGo's messages.
 */
export const SIGNATURE_DATE_TOLERANCE_MS = 24 * 60 * 60 * 1000;

/** A PGP detached-signed message by a party.
 * `message` is the raw payload encoded as base64.
 * `signature` is an armored PGP detached signature over those bytes.
 */
export interface MPSSignedMessage {
  message: string;
  signature: string;
}

export interface VerifyMpsMessageOptions {
  /**
   * Accept a signature dated up to `SIGNATURE_DATE_TOLERANCE_MS` ahead of the local clock.
   * Off by default. The signer key, the signature itself, and the signing key's validity at
   * signing time are still checked.
   */
  allowClockSkew?: boolean;
}

export interface ExtractKeyOptions {
  /**
   * Accept a key whose self-signature is dated up to `SIGNATURE_DATE_TOLERANCE_MS` ahead of
   * the local clock — e.g. a peer ceremony key generated on a machine whose clock has drifted.
   * Off by default. The key's cryptographic validity is still checked.
   */
  allowClockSkew?: boolean;
}

/**
 * PGP detached-signs raw WASM bytes with the given private key.
 * Returns an MPSSignedMessage with the base64-encoded payload and armored signature.
 */
export async function detachSignMpsMessage(
  rawBytes: Buffer | Uint8Array,
  signingKey: pgp.PrivateKey
): Promise<MPSSignedMessage> {
  const signature = await pgp.sign({
    message: await pgp.createMessage({ binary: rawBytes }),
    signingKeys: signingKey,
    detached: true,
  });
  return {
    message: Buffer.from(rawBytes).toString('base64'),
    signature: signature as string,
  };
}

/**
 * Verifies a PGP detached signature on an MPSSignedMessage and returns the decoded raw bytes.
 * Throws if the signature is invalid or not present.
 */
export async function verifyMpsMessage(
  msg: MPSSignedMessage,
  verificationKey: pgp.Key,
  options: VerifyMpsMessageOptions = {}
): Promise<Buffer> {
  const rawBytes = Buffer.from(msg.message, 'base64');
  const signature = await pgp.readSignature({ armoredSignature: msg.signature });
  const result = await pgp.verify({
    message: await pgp.createMessage({ binary: rawBytes }),
    signature,
    verificationKeys: verificationKey,
    expectSigned: true,
    ...(options.allowClockSkew ? { date: clockSkewTolerantVerificationDate(signature) } : {}),
  });
  await result.signatures[0].verified;
  return rawBytes;
}

/**
 * OpenPGP.js uses `date` only for the message signature's "created in the future" and "expired"
 * checks; the signing key is validated at the signature's creation time either way. Verifying at
 * the signature's own creation time, clamped to [now, now + tolerance], lifts the future-dated
 * rejection by exactly the observed skew instead of shifting the expiry check by the full window.
 */
function clockSkewTolerantVerificationDate(signature: pgp.Signature): Date {
  const now = Date.now();
  // Only a single-signer detached signature has an unambiguous creation time; anything else
  // falls back to strict verification at `now`.
  const created = signature.packets.length === 1 ? signature.packets[0].created?.getTime() ?? now : now;
  return new Date(Math.min(Math.max(created, now), now + SIGNATURE_DATE_TOLERANCE_MS));
}

/**
 * `getEncryptionKey` checks the key's self-signatures and expiry against `date`. Validating at the
 * key's own creation time, clamped to [now, now + tolerance] like `clockSkewTolerantVerificationDate`,
 * lifts the future-dated rejection by exactly the observed skew without moving expiry checks forward
 * by the full window, so a key that is valid now still passes. A peer whose clock is behind ours
 * needs no allowance: its timestamps are already in our past.
 */
function keyValidationDate(key: pgp.Key, options: ExtractKeyOptions): Date | undefined {
  if (!options.allowClockSkew) {
    return undefined;
  }
  const now = Date.now();
  const created = Math.max(
    key.keyPacket.created.getTime(),
    ...key.subkeys.map((subkey) => subkey.keyPacket.created.getTime())
  );
  return new Date(Math.min(Math.max(created, now), now + SIGNATURE_DATE_TOLERANCE_MS));
}

/**
 * Extracts the X25519 public key bytes from a GPG key's encryption subkey.
 * Works for both public-only and private keys — use this for third-party keys (e.g. BitGo's).
 *
 * @param key - A GPG key with an X25519 encryption subkey.
 * @param options - Pass `allowClockSkew` to accept a peer key dated ahead of the local clock.
 * @returns 32-byte X25519 public key.
 */
export async function extractEd25519PublicKey(key: pgp.Key, options: ExtractKeyOptions = {}): Promise<Buffer> {
  const { keyPacket } = await key.getEncryptionKey(undefined, keyValidationDate(key, options));
  return Buffer.from((keyPacket.publicParams as { Q: Uint8Array }).Q).subarray(1);
}

/**
 * Extracts the X25519 public and private key bytes from a GPG ed25519 private key's
 * encryption subkey. Encapsulates the keyPacket internals and the little-endian scalar
 * reversal in one place so sdk-core only deals with plain Buffers.
 *
 * @param privateKey - An ed25519 GPG private key with an X25519 encryption subkey.
 * @param options - Pass `allowClockSkew` to accept a key dated ahead of the local clock.
 * @returns  [pk, sk] — 32-byte X25519 public key and private scalar.
 */
export async function extractEd25519KeyPair(
  privateKey: pgp.PrivateKey,
  options: ExtractKeyOptions = {}
): Promise<[Buffer, Buffer]> {
  const encKey = await privateKey.getEncryptionKey(undefined, keyValidationDate(privateKey, options));
  const pk = Buffer.from((encKey.keyPacket.publicParams as { Q: Uint8Array }).Q).subarray(1);
  const sk = Buffer.from(
    (encKey.keyPacket as unknown as { privateParams: { d: Uint8Array } }).privateParams.d
  ).reverse();
  return [pk, sk];
}
