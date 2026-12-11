import {
  CantonGovernanceLockCreateIntent,
  CantonGovernanceLockProvisionalUnlockIntent,
  CantonGovernanceLockUnlockIntent,
} from '@bitgo/public-types';
import BigNumber from 'bignumber.js';
import { decodeOrElse } from '@bitgo/sdk-core';

export const CIP_0127_LOCK_MANAGER_PARTY =
  'cip-127_lock-manager::1220000000000000000000000000000000000000000000000000000000000000abcd';

/** Canton Coin has 10 decimal places: 1 CC = 10^10 base units. */
const CANTON_COIN_DECIMAL_PLACES = 10;

/**
 * Converts a Canton base-unit integer string (`1 CC = 10^10` base units) to the CC decimal string that the
 * CIP-0127 memo carries (`unlock-amount=<CC>`, `transfer-amount=<CC>`).
 *
 * @obligation the input MUST be a non-negative integer string and the output MUST be a plain decimal (never
 *   exponential notation) — consequence: a fractional input would be silently rescaled into a wrong CC value
 *   inside a memo the lock manager treats as authoritative, mis-locking funds
 */
export function cantonBaseUnitsToCcString(baseUnits: string): string {
  if (!/^\d+$/.test(baseUnits)) {
    throw new Error(`invalid governance lock amount: expected an integer string of base units, got '${baseUnits}'`);
  }
  return new BigNumber(baseUnits).shiftedBy(-CANTON_COIN_DECIMAL_PLACES).toFixed();
}

/** Intent types the Canton verifier checks against the prepared transaction. */
export const CANTON_GOVERNANCE_LOCK_INTENT_TYPES: readonly string[] = [
  'cantonGovernanceLockCreate',
  'cantonGovernanceLockUnlock',
  'cantonGovernanceLockProvisionalUnlock',
];

/** A regular unlock must start vesting in the future, but no more than 24 hours ahead. */
const MAX_VESTING_START_AHEAD_MS = 24 * 60 * 60 * 1000;

export interface CantonGovernanceLockCreateValidationOptions {
  /** Provisional FA locks exist only on networks running the required Splice release. */
  allowProvisionalFaLock?: boolean;
}

const SV_SUBJECT = /^[A-Za-z0-9-]+$/;
const PARTY_SUBJECT = /^[^\s&=:'"]+::[0-9a-fA-F]{68}$/;

const invalidIntent = (errors: string): never => {
  throw new Error(`invalid governance lock intent: ${errors}`);
};

// The codec only rejects whitespace, '&' and '='; the memo also needs the subject to be a well-formed
// SV rights owner name or a full FA provider party id.
function assertLockSubject(lockKind: string, lockSubject: string): void {
  const subjectPattern = lockKind === 'sv-lock' ? SV_SUBJECT : PARTY_SUBJECT;
  if (!subjectPattern.test(lockSubject)) {
    throw new Error(`invalid lock subject for ${lockKind}`);
  }
}

/**
 * Decodes an untrusted create-lock intent with the public-types codec, which enforces the amount grammar,
 * merge/zero-amount pairing and the absence of a caller-supplied memo, then applies the network and subject
 * checks the codec does not cover.
 */
export function parseCantonGovernanceLockCreateIntent(
  input: unknown,
  options: CantonGovernanceLockCreateValidationOptions = {}
): CantonGovernanceLockCreateIntent {
  const intent = decodeOrElse(
    'CantonGovernanceLockCreateIntent',
    CantonGovernanceLockCreateIntent,
    input,
    invalidIntent
  );
  if (intent.lockKind === 'provisional-fa-lock' && !options.allowProvisionalFaLock) {
    throw new Error('provisional FA locks are not enabled for this network');
  }
  assertLockSubject(intent.lockKind, intent.lockSubject);
  return intent;
}

/**
 * Decodes an untrusted regular (sv-lock / fa-lock) unlock intent. Provisional FA locks have their own
 * intent with no vesting start, so they are rejected here. When `checkVestingWindow` is set, the vesting
 * start must be in the future and no more than 24 hours ahead; the network re-checks it at processing time.
 */
export function parseCantonGovernanceLockUnlockIntent(
  input: unknown,
  { checkVestingWindow = true }: { checkVestingWindow?: boolean } = {}
): CantonGovernanceLockUnlockIntent {
  if ((input as { lockKind?: unknown } | null)?.lockKind === 'provisional-fa-lock') {
    throw new Error('provisional FA locks unlock through the provisional unlock intent, not the regular unlock');
  }
  const intent = decodeOrElse(
    'CantonGovernanceLockUnlockIntent',
    CantonGovernanceLockUnlockIntent,
    input,
    invalidIntent
  );
  assertLockSubject(intent.lockKind, intent.lockSubject);
  if (checkVestingWindow) {
    const now = Date.now();
    const vestingStart = new Date(intent.vestingStartTime).getTime();
    if (vestingStart <= now) throw new Error('vestingStartTime must be in the future');
    if (vestingStart > now + MAX_VESTING_START_AHEAD_MS) {
      throw new Error('vestingStartTime must be no more than 24 hours in the future');
    }
  }
  return intent;
}

/**
 * Decodes an untrusted provisional FA unlock intent. Provisional locks return immediately with no vesting,
 * so the codec requires `lockKind` to be `provisional-fa-lock` and rejects any `vestingStartTime`.
 */
export function parseCantonGovernanceLockProvisionalUnlockIntent(
  input: unknown
): CantonGovernanceLockProvisionalUnlockIntent {
  const intent = decodeOrElse(
    'CantonGovernanceLockProvisionalUnlockIntent',
    CantonGovernanceLockProvisionalUnlockIntent,
    input,
    invalidIntent
  );
  assertLockSubject(intent.lockKind, intent.lockSubject);
  return intent;
}

/** Canonical CIP-0127 memo, stored in the TSv1 metadata key `splice.lfdecentralizedtrust.org/reason`. */
export function buildCantonGovernanceLockCreateMemo(intent: CantonGovernanceLockCreateIntent): string {
  return `cip-127/memo:request=create-lock&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`;
}

/**
 * `unlock-amount` in the memo is authoritative and is carried in CC; the intent carries base units. The TSv1
 * transfer amount is ignored and kept at zero.
 */
export function buildCantonGovernanceLockUnlockMemo(intent: CantonGovernanceLockUnlockIntent): string {
  return (
    `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=${cantonBaseUnitsToCcString(intent.unlockAmount)}` +
    `&vesting-start-time=${intent.vestingStartTime}&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`
  );
}

/** Same request as a regular unlock but with no `vesting-start-time`: the funds return immediately. */
export function buildCantonGovernanceLockProvisionalUnlockMemo(
  intent: CantonGovernanceLockProvisionalUnlockIntent
): string {
  return (
    `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=${cantonBaseUnitsToCcString(intent.unlockAmount)}` +
    `&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`
  );
}

/** What the prepared TSv1 transfer must carry for a lock intent. */
export interface ExpectedGovernanceLockTransfer {
  /** Transfer amount in Canton base units (`1 CC = 10^10`), as carried by the intent. */
  amount: string;
  memo: string;
}

/** Decodes any supported lock intent and derives the transfer the prepared transaction must match. */
export function expectedGovernanceLockTransfer(input: unknown): ExpectedGovernanceLockTransfer {
  switch ((input as { intentType?: unknown } | null)?.intentType) {
    case 'cantonGovernanceLockCreate': {
      // Network enablement of provisional FA locks is enforced where the intent is built; here the
      // intent is only the reference the prepared transaction is compared against.
      const intent = parseCantonGovernanceLockCreateIntent(input, { allowProvisionalFaLock: true });
      return { amount: intent.amount, memo: buildCantonGovernanceLockCreateMemo(intent) };
    }
    case 'cantonGovernanceLockUnlock': {
      // The vesting window was enforced when the request was built; signing happens later.
      const intent = parseCantonGovernanceLockUnlockIntent(input, { checkVestingWindow: false });
      return { amount: '0', memo: buildCantonGovernanceLockUnlockMemo(intent) };
    }
    case 'cantonGovernanceLockProvisionalUnlock': {
      const intent = parseCantonGovernanceLockProvisionalUnlockIntent(input);
      return { amount: '0', memo: buildCantonGovernanceLockProvisionalUnlockMemo(intent) };
    }
    default:
      throw new Error('unsupported governance lock intent type');
  }
}

/** Lock params as the caller passes them to `prebuildAndSignTransaction`; amounts may use the `{ value }` shape. */
export interface CantonGovernanceLockTxParams {
  type?: string;
  cantonGovernanceLockParams?: { lockKind?: string; lockSubject?: string; amount?: unknown; merge?: boolean };
  cantonGovernanceLockUnlockParams?: {
    lockKind?: string;
    lockSubject?: string;
    unlockAmount?: unknown;
    vestingStartTime?: string;
  };
  cantonGovernanceLockProvisionalUnlockParams?: { lockKind?: string; lockSubject?: string; unlockAmount?: unknown };
}

const unwrapAmount = (amount: unknown): unknown =>
  typeof amount === 'object' && amount !== null && 'value' in amount ? (amount as { value: unknown }).value : amount;

/**
 * Rebuilds the typed lock intent from the lock the caller asked for. Used for the local check that runs right
 * after the prebuild, before a signing path has the persisted txRequest intent to hand to the verifier. The result
 * is untrusted input: `expectedGovernanceLockTransfer` decodes and validates it. Returns undefined when the
 * params for the given `type` are absent, so the verifier fails closed.
 */
export function governanceLockIntentFromTxParams(txParams: CantonGovernanceLockTxParams): unknown {
  switch (txParams.type) {
    case 'cantonGovernanceLockCreate': {
      const params = txParams.cantonGovernanceLockParams;
      if (!params) return undefined;
      const { lockKind, lockSubject, merge } = params;
      return {
        intentType: txParams.type,
        lockKind,
        lockSubject,
        amount: unwrapAmount(params.amount),
        ...(merge !== undefined && { merge }),
      };
    }
    case 'cantonGovernanceLockUnlock': {
      const params = txParams.cantonGovernanceLockUnlockParams;
      if (!params) return undefined;
      const { lockKind, lockSubject, vestingStartTime } = params;
      return {
        intentType: txParams.type,
        lockKind,
        lockSubject,
        unlockAmount: unwrapAmount(params.unlockAmount),
        vestingStartTime,
      };
    }
    case 'cantonGovernanceLockProvisionalUnlock': {
      const params = txParams.cantonGovernanceLockProvisionalUnlockParams;
      if (!params) return undefined;
      const { lockKind, lockSubject } = params;
      return { intentType: txParams.type, lockKind, lockSubject, unlockAmount: unwrapAmount(params.unlockAmount) };
    }
    default:
      return undefined;
  }
}
