import assert from 'assert';
import 'should';

import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { IWallet, TransactionType, TransactionParams } from '@bitgo/sdk-core';
import BigNumber from 'bignumber.js';
import { coins } from '@bitgo/statics';

import { Canton, Tcanton, Transaction, TransactionBuilderFactory } from '../../../../src';
import { CantonTransactionParams } from '../../../../src/canton';
import { CIP_0127_LOCK_MANAGER_PARTY } from '../../../../src/lib/governanceLock';
import { GovernanceLockUnlockBuilder } from '../../../../src/lib/governanceLockUnlockBuilder';
import {
  COMMAND_ID,
  EXPIRY,
  FA_SUBJECT,
  LockIntentInput,
  SENDER,
  SV_SUBJECT,
  TOKEN_ADMIN,
  TransferOverrides,
  loadGovernanceLockV3Captures,
  txHexWith,
} from '../governanceLockTestUtils';

/** The memo carries CC decimals, while intent amounts are Canton base units (1 CC = 10^10). */
const ccOf = (baseUnits: string): string => new BigNumber(baseUnits).shiftedBy(-10).toFixed();

/** Vesting-start timestamps around the 24-hour window, computed from the test run's clock. */
const vestingStart = (offsetMs: number): string => new Date(Date.now() + offsetMs).toISOString();

type UnlockIntentInput = LockIntentInput & {
  lockKind: string;
  lockSubject: string;
  unlockAmount: string;
  vestingStartTime: string;
};

const svUnlockIntent: UnlockIntentInput = {
  intentType: 'cantonGovernanceLockUnlock',
  lockKind: 'sv-lock',
  lockSubject: SV_SUBJECT,
  unlockAmount: '50000000000000', // 5000 CC
  vestingStartTime: vestingStart(60 * 60 * 1000),
  sequenceId: 'client-seq-1',
};

function newBuilder(): GovernanceLockUnlockBuilder {
  return new TransactionBuilderFactory(coins.get('tcanton')).getGovernanceLockUnlockBuilder(
    new Transaction(coins.get('tcanton'))
  );
}

function requestFor(intent: LockIntentInput) {
  return newBuilder().commandId(COMMAND_ID).senderId(SENDER).expiryEpoch(EXPIRY).intent(intent).toRequestObject();
}

describe('CIP-0127 GovernanceLockUnlockBuilder', function () {
  describe('request object', function () {
    it('builds a zero-value sv-lock unlock request with the canonical memo', function () {
      const request = requestFor(svUnlockIntent);
      assert.strictEqual(request.receiverPartyId, CIP_0127_LOCK_MANAGER_PARTY);
      assert.strictEqual(request.senderPartyId, SENDER);
      assert.strictEqual(request.amount, '0');
      assert.strictEqual(request.sendViaOneStep, false);
      assert.strictEqual(request.isGovernanceLock, true);
      assert.strictEqual(request.commandId, COMMAND_ID);
      assert.strictEqual(request.sequenceId, 'client-seq-1');
      assert.strictEqual(
        request.memoId,
        `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=5000&vesting-start-time=${svUnlockIntent.vestingStartTime}&lock-kind=sv-lock&lock-subject=${SV_SUBJECT}`
      );
    });

    it('builds an fa-lock unlock request', function () {
      const request = requestFor({ ...svUnlockIntent, lockKind: 'fa-lock', lockSubject: FA_SUBJECT });
      assert.strictEqual(request.amount, '0');
      assert.strictEqual(
        request.memoId,
        `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=5000&vesting-start-time=${svUnlockIntent.vestingStartTime}&lock-kind=fa-lock&lock-subject=${FA_SUBJECT}`
      );
    });

    it('carries a partial unlock amount only in the memo, converted to CC; the transfer stays zero', function () {
      const request = requestFor({ ...svUnlockIntent, unlockAmount: '1' });
      assert.strictEqual(request.amount, '0');
      assert.ok(request.memoId.includes('unlock-amount=0.0000000001&'));
    });

    it('converts base units to a plain CC decimal in the memo', function () {
      for (const [baseUnits, cc] of [
        ['10000000000', '1'],
        ['100005000000000', '10000.5'],
        ['12345678901', '1.2345678901'],
      ]) {
        const request = requestFor({ ...svUnlockIntent, unlockAmount: baseUnits });
        assert.ok(request.memoId.includes(`unlock-amount=${cc}&`), `${baseUnits} -> ${cc}`);
      }
    });

    it('preserves client request/idempotency correlation fields', function () {
      const request = requestFor(svUnlockIntent);
      assert.strictEqual(request.commandId, COMMAND_ID);
      assert.strictEqual(request.sequenceId, 'client-seq-1');
    });

    it('emits a Send transaction so SendQueue TxType.Send is unchanged', function () {
      const builder = newBuilder();
      assert.strictEqual(builder.transactionType, TransactionType.Send);
      assert.strictEqual(builder.transaction.type, TransactionType.Send);
    });
  });

  describe('rejects invalid input', function () {
    const build = (overrides: Record<string, unknown>) => requestFor({ ...svUnlockIntent, ...overrides });

    it('a vesting start in the past', function () {
      assert.throws(() => build({ vestingStartTime: vestingStart(-60 * 1000) }), /must be in the future/);
    });

    it('a vesting start more than 24 hours ahead', function () {
      assert.throws(
        () => build({ vestingStartTime: vestingStart(24 * 60 * 60 * 1000 + 60 * 1000) }),
        /no more than 24 hours in the future/
      );
    });

    it('accepts a vesting start within the 24-hour window', function () {
      assert.doesNotThrow(() => build({ vestingStartTime: vestingStart(23 * 60 * 60 * 1000) }));
    });

    it('a malformed vesting start', function () {
      for (const vestingStartTime of ['', 'not-a-timestamp', '2026-13-01T00:00:00Z']) {
        assert.throws(() => build({ vestingStartTime }), /invalid governance lock intent/, vestingStartTime);
      }
    });

    it('a missing vesting start', function () {
      const rest: Record<string, unknown> = { ...svUnlockIntent };
      delete rest.vestingStartTime;
      assert.throws(() => requestFor(rest), /invalid governance lock intent.*vestingStartTime/s);
    });

    it('a zero or negative unlock amount', function () {
      for (const unlockAmount of ['0', '-1', '0.0']) {
        assert.throws(() => build({ unlockAmount }), /invalid governance lock intent.*unlockAmount/s, unlockAmount);
      }
    });

    it('a non-numeric unlock amount', function () {
      assert.throws(() => build({ unlockAmount: 'abc' }), /invalid governance lock intent.*unlockAmount/s);
    });

    it('a fractional unlock amount, which is not a base-unit integer', function () {
      // The public-types codec requires a base-unit integer; the memo helper's own check is a second guard.
      assert.throws(() => build({ unlockAmount: '1.5' }), /invalid governance lock intent.*unlockAmount/s);
    });

    it('a provisional FA lock kind', function () {
      assert.throws(
        () => build({ lockKind: 'provisional-fa-lock' }),
        /provisional FA locks unlock through the provisional unlock intent/
      );
    });

    it('malformed lock subjects', function () {
      assert.throws(() => build({ lockSubject: '' }), /invalid governance lock intent.*lockSubject/s);
      assert.throws(() => build({ lockSubject: 'sv one' }), /invalid governance lock intent.*lockSubject/s);
      assert.throws(() => build({ lockSubject: 'sv::1220' }), /invalid lock subject/);
      assert.throws(() => build({ lockKind: 'fa-lock', lockSubject: 'fa-provider' }), /invalid lock subject/);
      assert.throws(() => build({ lockKind: 'fa-lock', lockSubject: 'fa::1220abcd' }), /invalid lock subject/);
    });

    it('a caller-supplied protocol memo', function () {
      assert.throws(() => build({ memo: 'cip-127/memo:request=unlock' }), /invalid governance lock intent.*memo/s);
    });

    it('missing commandId, sender, or expiry', function () {
      assert.throws(
        () => newBuilder().senderId(SENDER).expiryEpoch(EXPIRY).intent(svUnlockIntent).toRequestObject(),
        /commandId is missing/
      );
      assert.throws(
        () => newBuilder().commandId(COMMAND_ID).expiryEpoch(EXPIRY).intent(svUnlockIntent).toRequestObject(),
        /senderId is missing/
      );
      assert.throws(
        () => newBuilder().commandId(COMMAND_ID).senderId(SENDER).intent(svUnlockIntent).toRequestObject(),
        /expiryEpoch is missing/
      );
    });

    it('an invalid sender party', function () {
      assert.throws(() => newBuilder().senderId('not-a-party'), /valid Canton party id/);
    });
  });

  describe('prepared-transaction verification', function () {
    let bitgo: TestBitGoAPI;
    let coin: Tcanton;
    const wallet = {
      coinSpecific: () => ({ rootAddress: SENDER }),
      multisigType: () => 'tss',
    } as unknown as IWallet;

    before(function () {
      bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
      bitgo.safeRegister('canton', Canton.createInstance);
      bitgo.safeRegister('tcanton', Tcanton.createInstance);
      bitgo.initializeTestVars();
      coin = bitgo.coin('tcanton') as Tcanton;
    });

    const memoFor = (intent: UnlockIntentInput) =>
      `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=${ccOf(intent.unlockAmount)}&vesting-start-time=${
        intent.vestingStartTime
      }&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`;

    const verify = (txHex: string, intent: LockIntentInput | undefined, w: IWallet = wallet) =>
      coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonGovernanceLockUnlock',
          cantonGovernanceLockIntent: intent,
        } as unknown as TransactionParams & CantonTransactionParams,
        wallet: w,
        walletType: 'tss',
      });

    const valid = (intent: UnlockIntentInput, extra: TransferOverrides = {}) =>
      txHexWith({
        sender: SENDER,
        receiver: CIP_0127_LOCK_MANAGER_PARTY,
        amount: '0.0000000000',
        memo: memoFor(intent),
        ...extra,
      });

    it('accepts a matching zero-value unlock transaction', async function () {
      (await verify(valid(svUnlockIntent), svUnlockIntent)).should.equal(true);
    });

    it('accepts a matching fa-lock unlock', async function () {
      const intent: UnlockIntentInput = { ...svUnlockIntent, lockKind: 'fa-lock', lockSubject: FA_SUBJECT };
      (await verify(valid(intent), intent)).should.equal(true);
    });

    it('validates the raw V3 unlock prepare response hash in validateRawTransaction', async function () {
      const capture = loadGovernanceLockV3Captures().unlock;
      const builder = newBuilder();
      builder.setTransaction({
        preparedTransaction: capture.preparedTransactionBase64,
        preparedTransactionHash: capture.preparedTransactionHashBase64,
        hashingSchemeVersion: capture.hashingSchemeVersion,
      });
      await builder.validateRawTransaction(capture.preparedTransactionBase64);
    });

    it('verifies against the caller params when no intent is persisted', async function () {
      const { lockKind, lockSubject, unlockAmount, vestingStartTime } = svUnlockIntent;
      const unlockParams = { lockKind, lockSubject, unlockAmount, vestingStartTime };
      const verifyParams = (cantonGovernanceLockUnlockParams: unknown) =>
        coin.verifyTransaction({
          txPrebuild: { txHex: valid(svUnlockIntent) },
          txParams: {
            type: 'cantonGovernanceLockUnlock',
            cantonGovernanceLockUnlockParams,
          } as unknown as TransactionParams & CantonTransactionParams,
          wallet,
          walletType: 'tss',
        });
      (await verifyParams(unlockParams)).should.equal(true);
      await verifyParams({ ...unlockParams, unlockAmount: '4999' }).should.be.rejectedWith(/memo mismatch/);
    });

    it('rejects a nonzero transfer amount', async function () {
      await verify(valid(svUnlockIntent, { amount: '1.0000000000' }), svUnlockIntent).should.be.rejectedWith(
        /amount mismatch/
      );
    });

    it('rejects an incorrect receiver', async function () {
      await verify(
        valid(svUnlockIntent, {
          receiver: 'someone::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158',
        }),
        svUnlockIntent
      ).should.be.rejectedWith(/receiver mismatch/);
    });

    it('rejects an incorrect sender', async function () {
      await verify(
        valid(svUnlockIntent, {
          sender: 'other::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158',
        }),
        svUnlockIntent
      ).should.be.rejectedWith(/sender mismatch/);
    });

    it('rejects a non-Amulet asset', async function () {
      await verify(
        valid(svUnlockIntent, { admin: TOKEN_ADMIN, instrument: 'TestCoin1' }),
        svUnlockIntent
      ).should.be.rejectedWith(/asset mismatch/);
    });

    it('rejects a memo that differs from the canonical memo', async function () {
      for (const memo of [
        'cip-127/memo:request=unlock-and-start-vesting&unlock-amount=5000&lock-kind=sv-lock&lock-subject=Example-SV-1',
        'cip-127/memo:request=unlock-and-start-vesting&unlock-amount=4999&vesting-start-time=2026-12-01T00:00:00.000Z&lock-kind=sv-lock&lock-subject=Example-SV-1',
        `cip-127/memo:request=create-lock&lock-kind=sv-lock&lock-subject=${SV_SUBJECT}`,
        'plain memo',
      ]) {
        await verify(valid(svUnlockIntent, { memo }), svUnlockIntent).should.be.rejectedWith(/memo mismatch/);
      }
    });

    it('rejects when the typed intent is absent or invalid', async function () {
      await verify(valid(svUnlockIntent), undefined).should.be.rejectedWith(/missing cantonGovernanceLockIntent/);
      await verify(valid(svUnlockIntent), { ...svUnlockIntent, unlockAmount: '0' }).should.be.rejectedWith(
        /invalid governance lock intent.*unlockAmount/s
      );
    });

    it('rejects a provisional unlock intent on the regular unlock path', async function () {
      const intent = { ...svUnlockIntent, lockKind: 'provisional-fa-lock' };
      await verify(valid(svUnlockIntent), intent).should.be.rejectedWith(/provisional unlock intent/);
    });

    it('rejects when the wallet root address is unavailable', async function () {
      const noRoot = { coinSpecific: () => ({}), multisigType: () => 'tss' } as unknown as IWallet;
      await verify(valid(svUnlockIntent), svUnlockIntent, noRoot).should.be.rejectedWith(
        /wallet root address is unavailable/
      );
    });
  });
});
