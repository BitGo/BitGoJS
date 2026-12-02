import { CantonGovernanceLockCreateIntent } from '@bitgo/public-types';
import { BaseCoin as CoinConfig } from '@bitgo/statics';
import {
  buildCantonGovernanceLockCreateMemo,
  CantonGovernanceLockCreateValidationOptions,
  parseCantonGovernanceLockCreateIntent,
} from './governanceLock';
import { GovernanceLockBuilder } from './governanceLockBuilder';

/**
 * Builds the CIP-0127 create-lock (initial lock, top-up, or explicit zero-value merge) TSv1 request.
 * A zero `amount` (only valid with `merge: true`) tells the backend to select no input holdings.
 */
export class GovernanceLockCreateBuilder extends GovernanceLockBuilder<CantonGovernanceLockCreateIntent> {
  constructor(
    _coinConfig: Readonly<CoinConfig>,
    private readonly _validationOptions: CantonGovernanceLockCreateValidationOptions = {}
  ) {
    super(_coinConfig);
  }

  protected decodeIntent(input: unknown): CantonGovernanceLockCreateIntent {
    return parseCantonGovernanceLockCreateIntent(input, this._validationOptions);
  }

  protected transferAmount(intent: CantonGovernanceLockCreateIntent): string {
    return intent.amount;
  }

  protected memo(intent: CantonGovernanceLockCreateIntent): string {
    return buildCantonGovernanceLockCreateMemo(intent);
  }
}
