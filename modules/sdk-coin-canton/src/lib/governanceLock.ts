import { CantonGovernanceLockCreateIntent } from '@bitgo/public-types';
import { decodeOrElse } from '@bitgo/sdk-core';
import BigNumber from 'bignumber.js';

export const CIP_0127_LOCK_MANAGER_PARTY =
  'cip-127_lock-manager::1220000000000000000000000000000000000000000000000000000000000000abcd';

export interface CantonGovernanceLockCreateValidationOptions {
  /** Provisional FA locks exist only on networks running the required Splice release. */
  allowProvisionalFaLock?: boolean;
}

const SV_SUBJECT = /^[A-Za-z0-9-]+$/;
const PARTY_SUBJECT = /^[^\s&=:'"]+::[0-9a-fA-F]{68}$/;

/**
 * Decodes an untrusted create-lock intent with the public-types codec, which enforces the amount grammar,
 * merge/zero-amount pairing and the absence of a caller-supplied memo, then applies the network and subject
 * checks the codec does not cover.
 */
export function parseCantonGovernanceLockCreateIntent(
  input: unknown,
  options: CantonGovernanceLockCreateValidationOptions = {}
): CantonGovernanceLockCreateIntent {
  const intent = decodeOrElse('CantonGovernanceLockCreateIntent', CantonGovernanceLockCreateIntent, input, (errors) => {
    throw new Error(`invalid governance lock intent: ${errors}`);
  });
  if (intent.lockKind === 'provisional-fa-lock' && !options.allowProvisionalFaLock) {
    throw new Error('provisional FA locks are not enabled for this network');
  }
  // The codec only rejects whitespace, '&' and '='; the memo also needs the subject to be a well-formed
  // SV rights owner name or a full FA provider party id.
  const subjectPattern = intent.lockKind === 'sv-lock' ? SV_SUBJECT : PARTY_SUBJECT;
  if (!subjectPattern.test(intent.lockSubject)) {
    throw new Error(`invalid lock subject for ${intent.lockKind}`);
  }
  return intent;
}

/** Canonical CIP-0127 memo, stored in the TSv1 metadata key `splice.lfdecentralizedtrust.org/reason`. */
export function buildCantonGovernanceLockCreateMemo(intent: CantonGovernanceLockCreateIntent): string {
  return `cip-127/memo:request=create-lock&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`;
}

/** Converts a CC amount into Canton atomic units (10 decimals). */
export function cantonAmountToAtomicUnits(amount: string): string {
  return new BigNumber(amount).times(new BigNumber(10).pow(10)).toFixed(0);
}
