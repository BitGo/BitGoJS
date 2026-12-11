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
import { GovernanceLockCreateBuilder } from '../../../../src/lib/governanceLockCreateBuilder';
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

/** Ledger `Numeric` amounts are CC decimals, while intent amounts are Canton base units (1 CC = 10^10). */
const ccOf = (baseUnits: string): string => new BigNumber(baseUnits).shiftedBy(-10).toFixed();

/** Create-intent input; looser than the codec type so tests can pass invalid values. */
type CreateIntentInput = LockIntentInput & { lockKind: string; lockSubject: string; amount: string };

const svIntent: CreateIntentInput = {
  intentType: 'cantonGovernanceLockCreate',
  lockKind: 'sv-lock',
  lockSubject: SV_SUBJECT,
  amount: '100000000000000', // 10,000 CC
  sequenceId: 'client-seq-1',
};

function newBuilder(options?: { allowProvisionalFaLock?: boolean }): GovernanceLockCreateBuilder {
  return new TransactionBuilderFactory(coins.get('tcanton')).getGovernanceLockCreateBuilder(
    new Transaction(coins.get('tcanton')),
    options
  );
}

function requestFor(intent: CreateIntentInput, options?: { allowProvisionalFaLock?: boolean }) {
  return newBuilder(options)
    .commandId(COMMAND_ID)
    .senderId(SENDER)
    .expiryEpoch(EXPIRY)
    .intent(intent)
    .toRequestObject();
}

describe('CIP-0127 GovernanceLockCreateBuilder', function () {
  describe('request object', function () {
    it('builds an sv-lock create request with the canonical memo and lock manager receiver', function () {
      const request = requestFor(svIntent);
      assert.strictEqual(request.receiverPartyId, CIP_0127_LOCK_MANAGER_PARTY);
      assert.strictEqual(request.senderPartyId, SENDER);
      assert.strictEqual(request.amount, '100000000000000');
      assert.strictEqual(request.sendViaOneStep, false);
      assert.strictEqual(request.isGovernanceLock, true);
      assert.strictEqual(
        request.memoId,
        'cip-127/memo:request=create-lock&lock-kind=sv-lock&lock-subject=Example-SV-1'
      );
    });

    it('builds an fa-lock create request', function () {
      const request = requestFor({ ...svIntent, lockKind: 'fa-lock', lockSubject: FA_SUBJECT });
      assert.strictEqual(
        request.memoId,
        `cip-127/memo:request=create-lock&lock-kind=fa-lock&lock-subject=${FA_SUBJECT}`
      );
    });

    it('builds a provisional-fa-lock request only when the network enables it', function () {
      const intent: CreateIntentInput = {
        ...svIntent,
        lockKind: 'provisional-fa-lock',
        lockSubject: FA_SUBJECT,
      };
      assert.throws(() => requestFor(intent), /provisional FA locks are not enabled/);
      const request = requestFor(intent, { allowProvisionalFaLock: true });
      assert.strictEqual(
        request.memoId,
        `cip-127/memo:request=create-lock&lock-kind=provisional-fa-lock&lock-subject=${FA_SUBJECT}`
      );
    });

    it('builds a top-up with the same memo as the initial create and a fractional CC amount', function () {
      const create = requestFor(svIntent);
      const topUp = requestFor({ ...svIntent, amount: '50000000000001' }); // 5000.0000000001 CC
      assert.strictEqual(topUp.memoId, create.memoId);
      assert.strictEqual(topUp.amount, '50000000000001');
    });

    it('builds an explicit zero-value merge', function () {
      const request = requestFor({ ...svIntent, amount: '0', merge: true });
      assert.strictEqual(request.amount, '0');
    });

    it('preserves client request/idempotency correlation fields', function () {
      const request = requestFor(svIntent);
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
    const build = (overrides: Record<string, unknown>) =>
      requestFor({ ...svIntent, ...overrides } as unknown as CreateIntentInput);

    it('amount 0 without merge', function () {
      assert.throws(() => build({ amount: '0' }), /invalid governance lock intent.*amount/s);
      assert.throws(() => build({ amount: '0.0', merge: false }), /invalid governance lock intent.*amount/s);
    });

    it('merge with a positive amount', function () {
      assert.throws(() => build({ amount: '5', merge: true }), /invalid governance lock intent.*amount/s);
    });

    it('negative, non-numeric, empty, over-precise and thousands-separated amounts', function () {
      for (const amount of ['-1', 'abc', '', '1e3', '1,000', '1.12345678901', ' 5']) {
        assert.throws(() => build({ amount }), /invalid governance lock intent.*amount/s, `amount '${amount}'`);
      }
    });

    it('an unknown lock kind', function () {
      assert.throws(() => build({ lockKind: 'other-lock' }), /invalid governance lock intent.*lockKind/s);
    });

    it('malformed lock subjects', function () {
      // The public-types codec rejects empty subjects and whitespace, '&' and '='.
      assert.throws(() => build({ lockSubject: '' }), /invalid governance lock intent.*lockSubject/s);
      assert.throws(() => build({ lockSubject: 'sv one' }), /invalid governance lock intent.*lockSubject/s);
      assert.throws(
        () => build({ lockSubject: 'sv&lock-kind=fa-lock' }),
        /invalid governance lock intent.*lockSubject/s
      );
      // Subject shape per lock kind is checked by the builder on top of the codec.
      assert.throws(() => build({ lockSubject: 'sv::1220' }), /invalid lock subject/);
      assert.throws(() => build({ lockKind: 'fa-lock', lockSubject: 'fa-provider' }), /invalid lock subject/);
      assert.throws(() => build({ lockKind: 'fa-lock', lockSubject: 'fa::1220abcd' }), /invalid lock subject/);
    });

    it('a caller-supplied protocol memo', function () {
      assert.throws(() => build({ memo: 'cip-127/memo:request=create-lock' }), /invalid governance lock intent.*memo/s);
    });

    it('missing commandId, sender, or expiry', function () {
      assert.throws(
        () => newBuilder().senderId(SENDER).expiryEpoch(EXPIRY).intent(svIntent).toRequestObject(),
        /commandId is missing/
      );
      assert.throws(
        () => newBuilder().commandId(COMMAND_ID).expiryEpoch(EXPIRY).intent(svIntent).toRequestObject(),
        /senderId is missing/
      );
      assert.throws(
        () => newBuilder().commandId(COMMAND_ID).senderId(SENDER).intent(svIntent).toRequestObject(),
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

    const memoFor = (intent: CreateIntentInput) =>
      `cip-127/memo:request=create-lock&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`;

    const verify = (txHex: string, intent: CreateIntentInput | undefined, w: IWallet = wallet) =>
      coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonGovernanceLockCreate',
          cantonGovernanceLockIntent: intent,
        } as unknown as TransactionParams & CantonTransactionParams,
        wallet: w,
        walletType: 'tss',
      });

    const valid = (intent: CreateIntentInput, extra: TransferOverrides = {}) =>
      txHexWith({
        sender: SENDER,
        receiver: CIP_0127_LOCK_MANAGER_PARTY,
        amount: ccOf(intent.amount),
        memo: memoFor(intent),
        ...extra,
      });

    describe('verified against the caller params, with no persisted intent', function () {
      // Wallet.prebuildAndSignTransaction verifies right after the prebuild with { ...buildParams, ...params }:
      // the caller's own lock params and type, but not the txRequest intent.
      const verifyParams = (txHex: string, cantonGovernanceLockParams: unknown) =>
        coin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'cantonGovernanceLockCreate',
            cantonGovernanceLockParams,
          } as unknown as TransactionParams & CantonTransactionParams,
          wallet,
          walletType: 'tss',
        });
      const params = { lockKind: svIntent.lockKind, lockSubject: svIntent.lockSubject, amount: svIntent.amount };

      it('accepts a matching create-lock transaction', async function () {
        (await verifyParams(valid(svIntent), params)).should.equal(true);
      });

      it('accepts the { value } amount shape', async function () {
        const amount = { value: svIntent.amount, symbol: 'tcanton' };
        (await verifyParams(valid(svIntent), { ...params, amount })).should.equal(true);
      });

      it('accepts an explicit merge', async function () {
        const merge = { ...params, amount: '0', merge: true };
        (await verifyParams(valid({ ...svIntent, ...merge }, { amount: '0.0000000000' }), merge)).should.equal(true);
      });

      it('rejects a transaction that does not match the requested amount', async function () {
        await verifyParams(valid(svIntent, { amount: '9999' }), params).should.be.rejectedWith(/amount mismatch/);
      });

      it('rejects a transaction that does not match the requested lock subject', async function () {
        await verifyParams(valid(svIntent), { ...params, lockSubject: 'Other-SV' }).should.be.rejectedWith(
          /memo mismatch/
        );
      });

      it('fails closed when neither an intent nor lock params are present', async function () {
        await verifyParams(valid(svIntent), undefined).should.be.rejectedWith(/missing cantonGovernanceLockIntent/);
      });
    });

    it('accepts a matching create-lock transaction', async function () {
      (await verify(valid(svIntent), svIntent)).should.equal(true);
    });

    it('accepts a matching fa-lock transaction with a full party subject', async function () {
      const intent: CreateIntentInput = { ...svIntent, lockKind: 'fa-lock', lockSubject: FA_SUBJECT };
      (await verify(valid(intent), intent)).should.equal(true);
    });

    it('accepts a matching explicit merge', async function () {
      const intent: CreateIntentInput = { ...svIntent, amount: '0', merge: true };
      (await verify(valid(intent, { amount: '0.0000000000' }), intent)).should.equal(true);
    });

    it('rejects an incorrect receiver', async function () {
      await verify(
        valid(svIntent, { receiver: 'someone::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158' }),
        svIntent
      ).should.be.rejectedWith(/receiver mismatch/);
    });

    it('rejects an incorrect sender', async function () {
      await verify(
        valid(svIntent, { sender: 'other::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158' }),
        svIntent
      ).should.be.rejectedWith(/sender mismatch/);
    });

    it('rejects an incorrect amount', async function () {
      await verify(valid(svIntent, { amount: '9999' }), svIntent).should.be.rejectedWith(/amount mismatch/);
    });

    it('accepts the ledger numeric with trailing zeros that Daml prints for the same CC amount', async function () {
      (await verify(valid(svIntent, { amount: '10000.0000000000' }), svIntent)).should.equal(true);
    });

    it('validates the raw V3 create-lock prepare response hash in validateRawTransaction', async function () {
      const capture = loadGovernanceLockV3Captures()['create-lock'];
      const builder = newBuilder();
      builder.setTransaction({
        preparedTransaction: capture.preparedTransactionBase64,
        preparedTransactionHash: capture.preparedTransactionHashBase64,
        hashingSchemeVersion: capture.hashingSchemeVersion,
      });
      await builder.validateRawTransaction(capture.preparedTransactionBase64);
    });

    it('accepts the real V3 create-lock capture for a 10,000 CC fa-lock', async function () {
      const capture = loadGovernanceLockV3Captures()['create-lock'];
      const lockSubject = /lock-subject=(.+)$/.exec(capture.memo)?.[1] as string;
      const intent: CreateIntentInput = { ...svIntent, lockKind: 'fa-lock', lockSubject, amount: '100000000000000' };
      const txHex = Buffer.from(
        JSON.stringify({
          txType: 'Send',
          submissionId: COMMAND_ID,
          prepareCommandResponse: {
            preparedTransaction: capture.preparedTransactionBase64,
            preparedTransactionHash: capture.preparedTransactionHashBase64,
            hashingSchemeVersion: capture.hashingSchemeVersion,
          },
        })
      ).toString('base64');
      const captureWallet = {
        coinSpecific: () => ({ rootAddress: capture.owner }),
        multisigType: () => 'tss',
      } as unknown as IWallet;
      (await verify(txHex, intent, captureWallet)).should.equal(true);
    });

    it('rejects an intent that is read as CC instead of base units', async function () {
      const ccAmount = { ...svIntent, amount: ccOf(svIntent.amount) };
      await verify(valid(svIntent), ccAmount).should.be.rejectedWith(/amount mismatch/);
    });

    it('rejects a non-Amulet asset', async function () {
      await verify(valid(svIntent, { admin: TOKEN_ADMIN, instrument: 'TestCoin1' }), svIntent).should.be.rejectedWith(
        /asset mismatch/
      );
    });

    it('rejects a memo that differs from the canonical memo', async function () {
      for (const memo of [
        'cip-127/memo:request=create-lock&lock-kind=fa-lock&lock-subject=Example-SV-1',
        'cip-127/memo:request=create-lock&lock-kind=sv-lock&lock-subject=Other-SV',
        'cip-127/memo:request=create-lock&lock-subject=Example-SV-1&lock-kind=sv-lock',
        'cip-127/memo:request=unlock-and-start-vesting&unlock-amount=1&lock-kind=sv-lock&lock-subject=Example-SV-1',
        'plain memo',
      ]) {
        await verify(valid(svIntent, { memo }), svIntent).should.be.rejectedWith(/memo mismatch/);
      }
    });

    it('rejects when the typed intent is absent or invalid', async function () {
      await verify(valid(svIntent), undefined).should.be.rejectedWith(/missing cantonGovernanceLockIntent/);
      await verify(valid(svIntent), { ...svIntent, amount: '0' }).should.be.rejectedWith(
        /invalid governance lock intent.*amount/s
      );
    });

    it('rejects when the wallet root address is unavailable', async function () {
      const noRoot = { coinSpecific: () => ({}), multisigType: () => 'tss' } as unknown as IWallet;
      await verify(valid(svIntent), svIntent, noRoot).should.be.rejectedWith(/wallet root address is unavailable/);
    });
  });
});
