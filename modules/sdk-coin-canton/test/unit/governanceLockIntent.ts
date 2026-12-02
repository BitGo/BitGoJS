import assert from 'assert';
import 'should';

import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { PopulatedIntent, PrebuildTransactionWithIntentOptions, RequestTracer } from '@bitgo/sdk-core';

import { Canton, Tcanton } from '../../src';

describe('Canton CIP-0127 create-lock intent population', function () {
  let bitgo: TestBitGoAPI;
  let coin: Tcanton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    coin = bitgo.coin('tcanton') as Tcanton;
  });

  const populate = (cantonGovernanceLockParams: Record<string, unknown>): PopulatedIntent => {
    const intent: PopulatedIntent = { intentType: 'cantonGovernanceLockCreate' };
    coin.setCoinSpecificFieldsInIntent(intent, {
      reqId: new RequestTracer(),
      intentType: 'cantonGovernanceLockCreate',
      cantonGovernanceLockParams,
    } as unknown as PrebuildTransactionWithIntentOptions);
    return intent;
  };

  it('copies the lock kind, subject, amount, and merge onto the intent', function () {
    const intent = populate({ lockKind: 'sv-lock', lockSubject: 'Example-SV-1', amount: '0', merge: true });
    assert.strictEqual(intent.lockKind, 'sv-lock');
    assert.strictEqual(intent.lockSubject, 'Example-SV-1');
    assert.strictEqual(intent.amount, '0');
    assert.strictEqual(intent.merge, true);
  });

  it('omits merge when it is not set', function () {
    const intent = populate({ lockKind: 'fa-lock', lockSubject: 'fa::1220', amount: '100000000000' });
    assert.strictEqual('merge' in intent, false);
  });

  it('copies regular unlock fields onto the intent', function () {
    const intent: PopulatedIntent = { intentType: 'cantonGovernanceLockUnlock' };
    coin.setCoinSpecificFieldsInIntent(intent, {
      reqId: new RequestTracer(),
      intentType: 'cantonGovernanceLockUnlock',
      cantonGovernanceLockUnlockParams: {
        lockKind: 'sv-lock',
        lockSubject: 'Example-SV-1',
        unlockAmount: '50000000000',
        vestingStartTime: '2026-12-02T00:00:00.000Z',
      },
    } as unknown as PrebuildTransactionWithIntentOptions);
    assert.strictEqual(intent.lockKind, 'sv-lock');
    assert.strictEqual(intent.lockSubject, 'Example-SV-1');
    assert.strictEqual(intent.unlockAmount, '50000000000');
    assert.strictEqual(intent.vestingStartTime, '2026-12-02T00:00:00.000Z');
    assert.strictEqual('amount' in intent, false);
    assert.strictEqual('merge' in intent, false);
  });

  it('copies provisional unlock fields onto the intent without a vesting start', function () {
    const intent: PopulatedIntent = { intentType: 'cantonGovernanceLockProvisionalUnlock' };
    coin.setCoinSpecificFieldsInIntent(intent, {
      reqId: new RequestTracer(),
      intentType: 'cantonGovernanceLockProvisionalUnlock',
      cantonGovernanceLockProvisionalUnlockParams: {
        lockKind: 'provisional-fa-lock',
        lockSubject: 'fa::1220',
        unlockAmount: '50000000000',
      },
    } as unknown as PrebuildTransactionWithIntentOptions);
    assert.strictEqual(intent.lockKind, 'provisional-fa-lock');
    assert.strictEqual(intent.unlockAmount, '50000000000');
    assert.strictEqual('vestingStartTime' in intent, false);
    assert.strictEqual('amount' in intent, false);
  });

  it('does not add lock fields to other intents', function () {
    const intent: PopulatedIntent = { intentType: 'transferAccept' };
    coin.setCoinSpecificFieldsInIntent(intent, {
      reqId: new RequestTracer(),
      intentType: 'transferAccept',
      txRequestId: 'tx-1',
    } as unknown as PrebuildTransactionWithIntentOptions);
    assert.strictEqual('amount' in intent, false);
    assert.strictEqual('lockKind' in intent, false);
  });
});
