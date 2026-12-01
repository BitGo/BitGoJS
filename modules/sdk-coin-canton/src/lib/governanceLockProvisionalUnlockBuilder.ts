import { CantonGovernanceLockProvisionalUnlockIntent } from '@bitgo/public-types';
import {
  buildCantonGovernanceLockProvisionalUnlockMemo,
  parseCantonGovernanceLockProvisionalUnlockIntent,
} from './governanceLock';
import { GovernanceLockBuilder } from './governanceLockBuilder';

/**
 * Builds the CIP-0127 provisional FA unlock TSv1 request. Provisional locks return immediately with no
 * vesting, so the memo has no `vesting-start-time`. As with a regular unlock, `unlockAmount` is memo-level
 * data: the TSv1 transfer amount is always zero and no input holdings are selected.
 */
export class GovernanceLockProvisionalUnlockBuilder extends GovernanceLockBuilder<CantonGovernanceLockProvisionalUnlockIntent> {
  protected decodeIntent(input: unknown): CantonGovernanceLockProvisionalUnlockIntent {
    return parseCantonGovernanceLockProvisionalUnlockIntent(input);
  }

  protected transferAmount(): string {
    return '0';
  }

  protected memo(intent: CantonGovernanceLockProvisionalUnlockIntent): string {
    return buildCantonGovernanceLockProvisionalUnlockMemo(intent);
  }
}
