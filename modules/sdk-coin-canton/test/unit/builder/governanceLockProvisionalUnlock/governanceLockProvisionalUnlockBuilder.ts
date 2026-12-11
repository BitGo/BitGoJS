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
import { GovernanceLockProvisionalUnlockBuilder } from '../../../../src/lib/governanceLockProvisionalUnlockBuilder';
import {
  COMMAND_ID,
  EXPIRY,
  FA_SUBJECT,
  LockIntentInput,
  SENDER,
  SV_SUBJECT,
  TOKEN_ADMIN,
  TransferOverrides,
  txHexWith,
} from '../governanceLockTestUtils';

/** The memo carries CC decimals, while intent amounts are Canton base units (1 CC = 10^10). */
const ccOf = (baseUnits: string): string => new BigNumber(baseUnits).shiftedBy(-10).toFixed();

type ProvisionalUnlockIntentInput = LockIntentInput & {
  lockKind: string;
  lockSubject: string;
  unlockAmount: string;
};

const provisionalIntent: ProvisionalUnlockIntentInput = {
  intentType: 'cantonGovernanceLockProvisionalUnlock',
  lockKind: 'provisional-fa-lock',
  lockSubject: FA_SUBJECT,
  unlockAmount: '50000000000000', // 5000 CC
  sequenceId: 'client-seq-1',
};

function newBuilder(): GovernanceLockProvisionalUnlockBuilder {
  return new TransactionBuilderFactory(coins.get('tcanton')).getGovernanceLockProvisionalUnlockBuilder(
    new Transaction(coins.get('tcanton'))
  );
}

function requestFor(intent: LockIntentInput) {
  return newBuilder().commandId(COMMAND_ID).senderId(SENDER).expiryEpoch(EXPIRY).intent(intent).toRequestObject();
}

describe('CIP-0127 GovernanceLockProvisionalUnlockBuilder', function () {
  describe('request object', function () {
    it('builds a zero-value provisional unlock with no vesting-start-time in the memo', function () {
      const request = requestFor(provisionalIntent);
      assert.strictEqual(request.receiverPartyId, CIP_0127_LOCK_MANAGER_PARTY);
      assert.strictEqual(request.senderPartyId, SENDER);
      assert.strictEqual(request.amount, '0');
      assert.strictEqual(request.sendViaOneStep, false);
      assert.strictEqual(request.isGovernanceLock, true);
      assert.strictEqual(request.commandId, COMMAND_ID);
      assert.strictEqual(request.sequenceId, 'client-seq-1');
      assert.strictEqual(
        request.memoId,
        `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=5000&lock-kind=provisional-fa-lock&lock-subject=${FA_SUBJECT}`
      );
      assert.ok(!request.memoId.includes('vesting-start-time'));
    });

    it('carries a base-unit unlock amount only in the memo, converted to CC; the transfer stays zero', function () {
      const request = requestFor({ ...provisionalIntent, unlockAmount: '1' });
      assert.strictEqual(request.amount, '0');
      assert.ok(request.memoId.includes('unlock-amount=0.0000000001&'));
    });

    it('emits a Send transaction so SendQueue TxType.Send is unchanged', function () {
      const builder = newBuilder();
      assert.strictEqual(builder.transactionType, TransactionType.Send);
      assert.strictEqual(builder.transaction.type, TransactionType.Send);
    });
  });

  describe('rejects invalid input', function () {
    const build = (overrides: Record<string, unknown>) => requestFor({ ...provisionalIntent, ...overrides });

    it('a vesting start time', function () {
      assert.throws(
        () => build({ vestingStartTime: '2026-12-02T00:00:00.000Z' }),
        /invalid governance lock intent.*vestingStartTime/s
      );
    });

    it('sv-lock and fa-lock kinds', function () {
      for (const lockKind of ['sv-lock', 'fa-lock']) {
        assert.throws(() => build({ lockKind }), /invalid governance lock intent.*lockKind/s, lockKind);
      }
    });

    it('a zero, negative, or non-numeric unlock amount', function () {
      for (const unlockAmount of ['0', '0.0', '-1', 'abc', '', '1.12345678901']) {
        assert.throws(() => build({ unlockAmount }), /invalid governance lock intent.*unlockAmount/s, unlockAmount);
      }
    });

    it('a fractional unlock amount, which is not a base-unit integer', function () {
      // The public-types codec requires a base-unit integer; the memo helper's own check is a second guard.
      assert.throws(() => build({ unlockAmount: '1.5' }), /invalid governance lock intent.*unlockAmount/s);
    });

    it('a subject that is not a full FA provider party id', function () {
      assert.throws(() => build({ lockSubject: SV_SUBJECT }), /invalid lock subject/);
      assert.throws(() => build({ lockSubject: 'fa-provider' }), /invalid lock subject/);
      assert.throws(() => build({ lockSubject: 'fa::1220abcd' }), /invalid lock subject/);
      assert.throws(() => build({ lockSubject: '' }), /invalid governance lock intent.*lockSubject/s);
      assert.throws(() => build({ lockSubject: 'fa one' }), /invalid governance lock intent.*lockSubject/s);
    });

    it('a caller-supplied protocol memo', function () {
      assert.throws(() => build({ memo: 'cip-127/memo:request=unlock' }), /invalid governance lock intent.*memo/s);
    });

    it('missing commandId, sender, or expiry', function () {
      assert.throws(
        () => newBuilder().senderId(SENDER).expiryEpoch(EXPIRY).intent(provisionalIntent).toRequestObject(),
        /commandId is missing/
      );
      assert.throws(
        () => newBuilder().commandId(COMMAND_ID).expiryEpoch(EXPIRY).intent(provisionalIntent).toRequestObject(),
        /senderId is missing/
      );
      assert.throws(
        () => newBuilder().commandId(COMMAND_ID).senderId(SENDER).intent(provisionalIntent).toRequestObject(),
        /expiryEpoch is missing/
      );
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

    const memoFor = (intent: ProvisionalUnlockIntentInput) =>
      `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=${ccOf(intent.unlockAmount)}&lock-kind=${
        intent.lockKind
      }&lock-subject=${intent.lockSubject}`;

    const verify = (txHex: string, intent: LockIntentInput | undefined, w: IWallet = wallet) =>
      coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonGovernanceLockProvisionalUnlock',
          cantonGovernanceLockIntent: intent,
        } as unknown as TransactionParams & CantonTransactionParams,
        wallet: w,
        walletType: 'tss',
      });

    const valid = (intent: ProvisionalUnlockIntentInput, extra: TransferOverrides = {}) =>
      txHexWith({
        sender: SENDER,
        receiver: CIP_0127_LOCK_MANAGER_PARTY,
        amount: '0.0000000000',
        memo: memoFor(intent),
        ...extra,
      });

    it('accepts a matching zero-value provisional unlock transaction', async function () {
      (await verify(valid(provisionalIntent), provisionalIntent)).should.equal(true);
    });

    it('verifies against the caller params when no intent is persisted', async function () {
      const { lockKind, lockSubject, unlockAmount } = provisionalIntent;
      const unlockParams = { lockKind, lockSubject, unlockAmount };
      const verifyParams = (cantonGovernanceLockProvisionalUnlockParams: unknown) =>
        coin.verifyTransaction({
          txPrebuild: { txHex: valid(provisionalIntent) },
          txParams: {
            type: 'cantonGovernanceLockProvisionalUnlock',
            cantonGovernanceLockProvisionalUnlockParams,
          } as unknown as TransactionParams & CantonTransactionParams,
          wallet,
          walletType: 'tss',
        });
      (await verifyParams(unlockParams)).should.equal(true);
      await verifyParams({ ...unlockParams, unlockAmount: '4999' }).should.be.rejectedWith(/memo mismatch/);
    });

    it('rejects a nonzero transfer amount', async function () {
      await verify(valid(provisionalIntent, { amount: '1.0000000000' }), provisionalIntent).should.be.rejectedWith(
        /amount mismatch/
      );
    });

    it('rejects an incorrect receiver', async function () {
      await verify(
        valid(provisionalIntent, {
          receiver: 'someone::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158',
        }),
        provisionalIntent
      ).should.be.rejectedWith(/receiver mismatch/);
    });

    it('rejects an incorrect sender', async function () {
      await verify(
        valid(provisionalIntent, {
          sender: 'other::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158',
        }),
        provisionalIntent
      ).should.be.rejectedWith(/sender mismatch/);
    });

    it('rejects a non-Amulet asset', async function () {
      await verify(
        valid(provisionalIntent, { admin: TOKEN_ADMIN, instrument: 'TestCoin1' }),
        provisionalIntent
      ).should.be.rejectedWith(/asset mismatch/);
    });

    it('rejects a memo that differs from the canonical memo', async function () {
      const regularMemo = `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=5000&vesting-start-time=2026-12-02T00:00:00.000Z&lock-kind=provisional-fa-lock&lock-subject=${FA_SUBJECT}`;
      for (const memo of [
        regularMemo,
        `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=4999&lock-kind=provisional-fa-lock&lock-subject=${FA_SUBJECT}`,
        `cip-127/memo:request=unlock-and-start-vesting&unlock-amount=5000&lock-kind=fa-lock&lock-subject=${FA_SUBJECT}`,
        `cip-127/memo:request=create-lock&lock-kind=provisional-fa-lock&lock-subject=${FA_SUBJECT}`,
        'plain memo',
      ]) {
        await verify(valid(provisionalIntent, { memo }), provisionalIntent).should.be.rejectedWith(/memo mismatch/);
      }
    });

    it('rejects when the typed intent is absent or invalid', async function () {
      await verify(valid(provisionalIntent), undefined).should.be.rejectedWith(/missing cantonGovernanceLockIntent/);
      await verify(valid(provisionalIntent), { ...provisionalIntent, unlockAmount: '0' }).should.be.rejectedWith(
        /invalid governance lock intent.*unlockAmount/s
      );
      await verify(valid(provisionalIntent), {
        ...provisionalIntent,
        vestingStartTime: '2026-12-02T00:00:00.000Z',
      }).should.be.rejectedWith(/invalid governance lock intent.*vestingStartTime/s);
    });

    it('rejects when the wallet root address is unavailable', async function () {
      const noRoot = { coinSpecific: () => ({}), multisigType: () => 'tss' } as unknown as IWallet;
      await verify(valid(provisionalIntent), provisionalIntent, noRoot).should.be.rejectedWith(
        /wallet root address is unavailable/
      );
    });
  });
});
