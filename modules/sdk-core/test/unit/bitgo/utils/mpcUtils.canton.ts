import assert from 'assert';
import * as sinon from 'sinon';
import { IBaseCoin, KeychainsTriplet } from '../../../../src/bitgo/baseCoin';
import { BitGoBase } from '../../../../src/bitgo/bitgoBase';
import { RequestTracer } from '../../../../src';
import { MpcUtils } from '../../../../src/bitgo/utils/mpcUtils';
import {
  CantonGovernanceLockCreateParams,
  CantonGovernanceLockProvisionalUnlockParams,
  CantonGovernanceLockUnlockParams,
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

describe('populateIntent cantonGovernanceLockUnlock', function () {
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
        if (params.cantonGovernanceLockUnlockParams) {
          intent.lockKind = params.cantonGovernanceLockUnlockParams.lockKind;
          intent.lockSubject = params.cantonGovernanceLockUnlockParams.lockSubject;
          intent.unlockAmount = params.cantonGovernanceLockUnlockParams.unlockAmount;
          intent.vestingStartTime = params.cantonGovernanceLockUnlockParams.vestingStartTime;
        }
      },
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, coin);
  });

  const unlockParams = (
    overrides: Partial<CantonGovernanceLockUnlockParams> = {}
  ): CantonGovernanceLockUnlockParams => {
    const base: CantonGovernanceLockUnlockParams = {
      lockKind: 'sv-lock',
      lockSubject: 'Example-SV-1',
      unlockAmount: '50000000000',
      vestingStartTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    };
    return { ...base, ...overrides };
  };

  const params = (
    overrides: Partial<PrebuildTransactionWithIntentOptions> = {}
  ): PrebuildTransactionWithIntentOptions => ({
    reqId,
    intentType: 'cantonGovernanceLockUnlock',
    cantonGovernanceLockUnlockParams: unlockParams(),
    sequenceId: 'client-seq-1',
    ...overrides,
  });

  it('populates the unlock fields without recipients', function () {
    const input = params();
    const intent = mpcUtils.populateIntent(coin, input);
    assert.strictEqual(intent.intentType, 'cantonGovernanceLockUnlock');
    assert.strictEqual(intent.lockKind, 'sv-lock');
    assert.strictEqual(intent.lockSubject, 'Example-SV-1');
    assert.strictEqual(intent.unlockAmount, '50000000000');
    assert.strictEqual(intent.vestingStartTime, input.cantonGovernanceLockUnlockParams?.vestingStartTime);
    assert.strictEqual(intent.recipients, undefined);
  });

  it('accepts an fa-lock unlock', function () {
    const intent = mpcUtils.populateIntent(
      coin,
      params({ cantonGovernanceLockUnlockParams: unlockParams({ lockKind: 'fa-lock', lockSubject: FA_SUBJECT }) })
    );
    assert.strictEqual(intent.lockKind, 'fa-lock');
  });

  it('rejects a vesting start in the past', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(
          coin,
          params({
            cantonGovernanceLockUnlockParams: unlockParams({
              vestingStartTime: new Date(Date.now() - 60 * 1000).toISOString(),
            }),
          })
        ),
      /vestingStartTime.*must be in the future/
    );
  });

  it('rejects a vesting start more than 24 hours ahead', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(
          coin,
          params({
            cantonGovernanceLockUnlockParams: unlockParams({
              vestingStartTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 60 * 1000).toISOString(),
            }),
          })
        ),
      /vestingStartTime.*no more than 24 hours/
    );
  });

  it('rejects a missing or malformed vesting start', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(
          coin,
          params({ cantonGovernanceLockUnlockParams: unlockParams({ vestingStartTime: undefined }) })
        ),
      /invalid cantonGovernanceLockUnlock intent/
    );
    assert.throws(
      () =>
        mpcUtils.populateIntent(
          coin,
          params({ cantonGovernanceLockUnlockParams: unlockParams({ vestingStartTime: 'not-a-timestamp' }) })
        ),
      /invalid cantonGovernanceLockUnlock intent/
    );
  });

  it('rejects a zero or negative unlock amount', function () {
    for (const unlockAmount of ['0', '0.0', '-1']) {
      assert.throws(
        () =>
          mpcUtils.populateIntent(coin, params({ cantonGovernanceLockUnlockParams: unlockParams({ unlockAmount }) })),
        /invalid cantonGovernanceLockUnlock intent/,
        unlockAmount
      );
    }
  });

  it('rejects the provisional lock kind', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(
          coin,
          params({
            cantonGovernanceLockUnlockParams: unlockParams({
              lockKind: 'provisional-fa-lock',
            } as unknown as Partial<CantonGovernanceLockUnlockParams>),
          })
        ),
      /invalid cantonGovernanceLockUnlock intent/
    );
  });

  it('requires cantonGovernanceLockUnlockParams', function () {
    assert.throws(
      () => mpcUtils.populateIntent(coin, { reqId, intentType: 'cantonGovernanceLockUnlock' }),
      /cantonGovernanceLockUnlockParams.*required/
    );
  });

  it('rejects the intent for non-Canton coins', function () {
    const nonCantonCoin = { ...coin, getFamily: () => 'eth' } as unknown as IBaseCoin;
    assert.throws(() => mpcUtils.populateIntent(nonCantonCoin, params()), /only supported for the canton coin family/);
  });
});

describe('populateIntent cantonGovernanceLockProvisionalUnlock', function () {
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
        if (params.cantonGovernanceLockProvisionalUnlockParams) {
          intent.lockKind = params.cantonGovernanceLockProvisionalUnlockParams.lockKind;
          intent.lockSubject = params.cantonGovernanceLockProvisionalUnlockParams.lockSubject;
          intent.unlockAmount = params.cantonGovernanceLockProvisionalUnlockParams.unlockAmount;
        }
      },
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, coin);
  });

  const provisionalParams = (
    overrides: Partial<CantonGovernanceLockProvisionalUnlockParams> = {}
  ): CantonGovernanceLockProvisionalUnlockParams => ({
    lockKind: 'provisional-fa-lock',
    lockSubject: FA_SUBJECT,
    unlockAmount: '50000000000',
    ...overrides,
  });

  const params = (
    overrides: Partial<PrebuildTransactionWithIntentOptions> = {}
  ): PrebuildTransactionWithIntentOptions => ({
    reqId,
    intentType: 'cantonGovernanceLockProvisionalUnlock',
    cantonGovernanceLockProvisionalUnlockParams: provisionalParams(),
    sequenceId: 'client-seq-1',
    ...overrides,
  });

  it('populates the provisional unlock fields without a vesting start', function () {
    const intent = mpcUtils.populateIntent(coin, params());
    assert.strictEqual(intent.intentType, 'cantonGovernanceLockProvisionalUnlock');
    assert.strictEqual(intent.lockKind, 'provisional-fa-lock');
    assert.strictEqual(intent.unlockAmount, '50000000000');
    assert.strictEqual(intent.vestingStartTime, undefined);
    assert.strictEqual(intent.recipients, undefined);
  });

  it('rejects a vesting start', function () {
    const input: Record<string, unknown> = { ...provisionalParams(), vestingStartTime: new Date().toISOString() };
    void input;
    assert.throws(
      () =>
        mpcUtils.populateIntent(coin, {
          ...params(),
          cantonGovernanceLockProvisionalUnlockParams: input as unknown as CantonGovernanceLockProvisionalUnlockParams,
        }),
      /vestingStartTime.*is not valid/
    );
  });

  it('rejects sv-lock and fa-lock kinds', function () {
    for (const lockKind of ['sv-lock', 'fa-lock']) {
      assert.throws(
        () =>
          mpcUtils.populateIntent(
            coin,
            params({
              cantonGovernanceLockProvisionalUnlockParams: provisionalParams({
                lockKind,
              } as Partial<CantonGovernanceLockProvisionalUnlockParams>),
            })
          ),
        /invalid cantonGovernanceLockProvisionalUnlock intent/,
        lockKind
      );
    }
  });

  it('rejects a zero unlock amount', function () {
    assert.throws(
      () =>
        mpcUtils.populateIntent(
          coin,
          params({ cantonGovernanceLockProvisionalUnlockParams: provisionalParams({ unlockAmount: '0' }) })
        ),
      /invalid cantonGovernanceLockProvisionalUnlock intent/
    );
  });

  it('requires cantonGovernanceLockProvisionalUnlockParams', function () {
    assert.throws(
      () => mpcUtils.populateIntent(coin, { reqId, intentType: 'cantonGovernanceLockProvisionalUnlock' }),
      /cantonGovernanceLockProvisionalUnlockParams.*required/
    );
  });

  it('rejects the intent for non-Canton coins', function () {
    const nonCantonCoin = { ...coin, getFamily: () => 'eth' } as unknown as IBaseCoin;
    assert.throws(() => mpcUtils.populateIntent(nonCantonCoin, params()), /only supported for the canton coin family/);
  });
});

describe('populateIntent cantonParticipantAllowListAdd / cantonParticipantAllowListRemove', function () {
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
        if (params.endInvestorPartyIds) {
          intent.endInvestorPartyIds = params.endInvestorPartyIds;
        }
        if (params.participantPartyId) {
          intent.participantPartyId = params.participantPartyId;
        }
        if (params.participantServiceCid) {
          intent.participantServiceCid = params.participantServiceCid;
        }
        if (params.allowListCid) {
          intent.allowListCid = params.allowListCid;
        }
        if (params.credentialCids) {
          intent.credentialCids = params.credentialCids;
        }
      },
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, coin);
  });

  for (const intentType of ['cantonParticipantAllowListAdd', 'cantonParticipantAllowListRemove'] as const) {
    it(`populates ${intentType} without recipients`, function () {
      const intent = mpcUtils.populateIntent(coin, {
        reqId,
        intentType,
        endInvestorPartyIds: ['investor-1::1220aaaa', 'investor-2::1220bbbb'],
        participantPartyId: 'participant::1220cccc',
        participantServiceCid: '00servicecid',
        allowListCid: '00allowlistcid',
        credentialCids: ['00cred1', '00cred2'],
      });

      assert.strictEqual(intent.intentType, intentType);
      assert.deepStrictEqual(intent.endInvestorPartyIds, ['investor-1::1220aaaa', 'investor-2::1220bbbb']);
      assert.strictEqual(intent.participantPartyId, 'participant::1220cccc');
      assert.strictEqual(intent.participantServiceCid, '00servicecid');
      assert.strictEqual(intent.allowListCid, '00allowlistcid');
      assert.deepStrictEqual(intent.credentialCids, ['00cred1', '00cred2']);
      assert.strictEqual(intent.recipients, undefined);
    });

    it(`rejects empty, blank, or duplicate endInvestorPartyIds for ${intentType}`, function () {
      for (const bad of [undefined, [], [''], ['   '], ['investor-1::1220aaaa', 'investor-1::1220aaaa']] as Array<
        string[] | undefined
      >) {
        assert.throws(
          () =>
            mpcUtils.populateIntent(coin, {
              reqId,
              intentType,
              endInvestorPartyIds: bad,
            }),
          /endInvestorPartyIds.*non-empty array of unique non-blank strings/
        );
      }
    });

    it(`rejects blank or duplicate credentialCids hints for ${intentType}`, function () {
      for (const bad of [[''], ['   '], ['00cred1', '00cred1']]) {
        assert.throws(
          () =>
            mpcUtils.populateIntent(coin, {
              reqId,
              intentType,
              endInvestorPartyIds: ['investor-1::1220aaaa'],
              credentialCids: bad,
            }),
          /credentialCids.*array of unique non-blank strings/
        );
      }
    });

    it(`rejects ${intentType} for non-Canton coins`, function () {
      const nonCantonCoin = { ...coin, getFamily: () => 'eth' } as unknown as IBaseCoin;
      assert.throws(
        () =>
          mpcUtils.populateIntent(nonCantonCoin, {
            reqId,
            intentType,
            endInvestorPartyIds: ['investor-1::1220aaaa'],
          }),
        /only supported for the canton coin family/
      );
    });
  }
});
