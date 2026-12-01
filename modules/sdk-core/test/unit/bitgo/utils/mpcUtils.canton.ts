import assert from 'assert';
import * as sinon from 'sinon';
import { IBaseCoin, KeychainsTriplet } from '../../../../src/bitgo/baseCoin';
import { BitGoBase } from '../../../../src/bitgo/bitgoBase';
import { RequestTracer } from '../../../../src';
import { MpcUtils } from '../../../../src/bitgo/utils/mpcUtils';
import {
  CantonGovernanceLockCreateParams,
  PopulatedIntent,
  PrebuildTransactionWithIntentOptions,
} from '../../../../src/bitgo/utils/tss/baseTypes';

class TestMpcUtils extends MpcUtils {
  createKeychains(): Promise<KeychainsTriplet> {
    return Promise.reject(new Error('unused'));
  }
}

describe('populateIntent cantonBroadridgeStandingDelegation', function () {
  const reqId = new RequestTracer();
  let mpcUtils: TestMpcUtils;
  let coin: IBaseCoin;

  beforeEach(function () {
    const mockBitgo = { getEnv: sinon.stub().returns('test') } as unknown as BitGoBase;
    coin = {
      getChain: () => 'tcanton',
      getFamily: () => 'canton',
      isEVM: () => false,
      supportsTss: () => true,
      setCoinSpecificFieldsInIntent: (intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions) => {
        intent.executorPartyId = params.executorPartyId;
      },
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, coin);
  });

  it('populates the executor party without recipients', function () {
    const intent = mpcUtils.populateIntent(coin, {
      reqId,
      intentType: 'cantonBroadridgeStandingDelegation',
      executorPartyId: 'executor::1220bbbb',
    });

    assert.strictEqual(intent.intentType, 'cantonBroadridgeStandingDelegation');
    assert.strictEqual(intent.executorPartyId, 'executor::1220bbbb');
    assert.strictEqual(intent.recipients, undefined);
  });

  it('requires executorPartyId', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, {
          reqId,
          intentType: 'cantonBroadridgeStandingDelegation',
        }),
      /executorPartyId.*required/
    );
  });

  it('rejects the intent for non-Canton coins', function () {
    const nonCantonCoin = { ...coin, getFamily: () => 'eth' } as unknown as IBaseCoin;
    assert.throws(
      () =>
        mpcUtils.populateIntent(nonCantonCoin, {
          reqId,
          intentType: 'cantonBroadridgeStandingDelegation',
          executorPartyId: 'executor::1220bbbb',
        }),
      /only supported for the canton coin family/
    );
  });
});

describe('populateIntent cantonGovernanceLockCreate', function () {
  const reqId = new RequestTracer();
  const FA_SUBJECT = 'fa-provider::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158';
  let mpcUtils: TestMpcUtils;
  let coin: IBaseCoin;

  beforeEach(function () {
    const mockBitgo = { getEnv: sinon.stub().returns('test') } as unknown as BitGoBase;
    coin = {
      getChain: () => 'tcanton',
      getFamily: () => 'canton',
      isEVM: () => false,
      supportsTss: () => true,
      setCoinSpecificFieldsInIntent: (intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions) => {
        if (params.cantonGovernanceLockParams) {
          intent.lockKind = params.cantonGovernanceLockParams.lockKind;
          intent.lockSubject = params.cantonGovernanceLockParams.lockSubject;
          intent.amount = params.cantonGovernanceLockParams.amount;
          intent.merge = params.cantonGovernanceLockParams.merge;
        }
      },
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, coin);
  });

  const lockParams = (overrides: Partial<CantonGovernanceLockCreateParams> = {}): CantonGovernanceLockCreateParams => ({
    lockKind: 'sv-lock',
    lockSubject: 'Example-SV-1',
    amount: '100000000000',
    ...overrides,
  });

  const params = (
    overrides: Partial<PrebuildTransactionWithIntentOptions> = {}
  ): PrebuildTransactionWithIntentOptions => ({
    reqId,
    intentType: 'cantonGovernanceLockCreate',
    cantonGovernanceLockParams: lockParams(),
    sequenceId: 'client-seq-1',
    ...overrides,
  });

  it('populates the lock fields without recipients', function () {
    const intent = mpcUtils.populateIntent(coin, params());
    assert.strictEqual(intent.intentType, 'cantonGovernanceLockCreate');
    assert.strictEqual(intent.lockKind, 'sv-lock');
    assert.strictEqual(intent.lockSubject, 'Example-SV-1');
    assert.strictEqual(intent.amount, '100000000000');
    assert.strictEqual(intent.sequenceId, 'client-seq-1');
    assert.strictEqual(intent.recipients, undefined);
  });

  it('accepts an fa-lock and an explicit zero-value merge', function () {
    const intent = mpcUtils.populateIntent(
      coin,
      params({
        cantonGovernanceLockParams: lockParams({
          lockKind: 'fa-lock',
          lockSubject: FA_SUBJECT,
          amount: '0',
          merge: true,
        }),
      })
    );
    assert.strictEqual(intent.lockKind, 'fa-lock');
    assert.strictEqual(intent.amount, '0');
    assert.strictEqual(intent.merge, true);
  });

  it('rejects a zero amount without merge', function () {
    assert.throws(
      () => mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ amount: '0' }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
  });

  it('rejects merge with a positive amount', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ amount: '5', merge: true }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
  });

  it('rejects missing or malformed lock fields', function () {
    assert.throws(
      () => mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ lockKind: undefined }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ lockSubject: undefined }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ lockSubject: 'sv one' }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
    assert.throws(
      () => mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ amount: undefined }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, params({ cantonGovernanceLockParams: lockParams({ amount: '1.12345678901' }) })),
      /invalid cantonGovernanceLockCreate intent/
    );
  });

  it('requires cantonGovernanceLockParams', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, {
          reqId,
          intentType: 'cantonGovernanceLockCreate',
        }),
      /cantonGovernanceLockParams.*required/
    );
  });

  it('rejects the intent for non-Canton coins', function () {
    const nonCantonCoin = { ...coin, getFamily: () => 'eth' } as unknown as IBaseCoin;
    assert.throws(() => mpcUtils.populateIntent(nonCantonCoin, params()), /only supported for the canton coin family/);
  });
});
