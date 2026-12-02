import { CantonGovernanceLockUnlockIntent } from '@bitgo/public-types';
import { buildCantonGovernanceLockUnlockMemo, parseCantonGovernanceLockUnlockIntent } from './governanceLock';
import { GovernanceLockBuilder } from './governanceLockBuilder';

/**
 * Builds the CIP-0127 regular (sv-lock / fa-lock) unlock-and-start-vesting TSv1 request.
 *
 * `unlockAmount` is memo-level data: the TSv1 transfer amount is always zero and is ignored by the network,
 * and no input holdings are selected. Provisional FA locks have no vesting start and use their own intent.
 */
export class GovernanceLockUnlockBuilder extends GovernanceLockBuilder<CantonGovernanceLockUnlockIntent> {
  protected decodeIntent(input: unknown): CantonGovernanceLockUnlockIntent {
    return parseCantonGovernanceLockUnlockIntent(input);
  }

  protected transferAmount(): string {
    return '0';
  }

  protected memo(intent: CantonGovernanceLockUnlockIntent): string {
    return buildCantonGovernanceLockUnlockMemo(intent);
  }
}
