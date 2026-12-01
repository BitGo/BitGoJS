import assert from 'assert';
import 'should';

import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { IWallet, TransactionType, TransactionParams } from '@bitgo/sdk-core';
import { coins } from '@bitgo/statics';

import { Canton, Tcanton, Transaction, TransactionBuilderFactory } from '../../../../src';
import { CantonTransactionParams } from '../../../../src/canton';
import { CIP_0127_LOCK_MANAGER_PARTY } from '../../../../src/lib/governanceLock';
import { GovernanceLockCreateBuilder } from '../../../../src/lib/governanceLockCreateBuilder';
import { PreparedTransaction } from '../../../../resources/proto/preparedTransaction';
import { PreparedTransactionWithMemo } from '../../../resources';

const SENDER = '1220b::1220bab6ef3eec37b1b3816099befe72b43bf6c1380077d6349254c41ffb7f7753bb';
const FA_SUBJECT = 'fa-provider::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158';
const SV_SUBJECT = 'Example-SV-1';
const TOKEN_ADMIN =
  'DigitalAsset-UtilityOperator::12202679f2bbe57d8cba9ef3cee847ac8239df0877105ab1f01a77d47477fdce1204';
const COMMAND_ID = '9d4fbb39-9bf0-4864-a209-66c53b429828';
const EXPIRY = 1770289758686;

/** Untrusted caller input: the builder and verifier decode it with the public-types codec. */
type LockIntentInput = Record<string, unknown> & { lockKind: string; lockSubject: string; amount: string };

const svIntent: LockIntentInput = {
  intentType: 'cantonGovernanceLockCreate',
  lockKind: 'sv-lock',
  lockSubject: SV_SUBJECT,
  amount: '10000',
  sequenceId: 'client-seq-1',
};

function newBuilder(options?: { allowProvisionalFaLock?: boolean }): GovernanceLockCreateBuilder {
  return new TransactionBuilderFactory(coins.get('tcanton')).getGovernanceLockCreateBuilder(
    new Transaction(coins.get('tcanton')),
    options
  );
}

function requestFor(intent: LockIntentInput, options?: { allowProvisionalFaLock?: boolean }) {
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
      assert.strictEqual(request.amount, '10000');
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
      const intent: LockIntentInput = {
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

    it('builds a top-up with the same memo as the initial create and a fractional amount', function () {
      const create = requestFor(svIntent);
      const topUp = requestFor({ ...svIntent, amount: '0.5000000001' });
      assert.strictEqual(topUp.memoId, create.memoId);
      assert.strictEqual(topUp.amount, '0.5000000001');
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
      requestFor({ ...svIntent, ...overrides } as unknown as LockIntentInput);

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

    const memoFor = (intent: LockIntentInput) =>
      `cip-127/memo:request=create-lock&lock-kind=${intent.lockKind}&lock-subject=${intent.lockSubject}`;

    interface Overrides {
      sender?: string;
      receiver?: string;
      amount?: string;
      memo?: string;
      admin?: string;
      instrument?: string;
    }

    /** Rewrites the TransferFactory_Transfer fields of a real prepared transaction and wraps it as a txHex. */
    function txHexWith(overrides: Overrides): string {
      const decoded = PreparedTransaction.fromBinary(Buffer.from(PreparedTransactionWithMemo, 'base64'));
      for (const node of decoded.transaction?.nodes ?? []) {
        const versioned = node.versionedNode;
        if (versioned.oneofKind !== 'v1' || versioned.v1.nodeType.oneofKind !== 'exercise') continue;
        const exercise = versioned.v1.nodeType.exercise;
        if (exercise.choiceId !== 'TransferFactory_Transfer' || exercise.chosenValue?.sum.oneofKind !== 'record')
          continue;
        const transfer = exercise.chosenValue.sum.record.fields.find((f) => f.label === 'transfer')?.value?.sum;
        if (transfer?.oneofKind !== 'record') continue;
        const fields = transfer.record.fields;
        const set = (label: string, sum: NonNullable<(typeof fields)[number]['value']>['sum']) => {
          const field = fields.find((f) => f.label === label);
          if (!field?.value) throw new Error(`fixture has no ${label}`);
          field.value.sum = sum;
        };
        if (overrides.sender) set('sender', { oneofKind: 'party', party: overrides.sender });
        if (overrides.receiver) set('receiver', { oneofKind: 'party', party: overrides.receiver });
        if (overrides.amount) set('amount', { oneofKind: 'numeric', numeric: overrides.amount });
        if (overrides.memo !== undefined) {
          const meta = fields.find((f) => f.label === 'meta')?.value?.sum;
          if (meta?.oneofKind !== 'record') throw new Error('fixture has no meta');
          const values = meta.record.fields.find((f) => f.label === 'values')?.value?.sum;
          if (values?.oneofKind !== 'textMap') throw new Error('fixture has no meta values');
          values.textMap.entries[0].value = { sum: { oneofKind: 'text', text: overrides.memo } };
        }
        const instrument = fields.find((f) => f.label === 'instrumentId')?.value?.sum;
        if (instrument?.oneofKind === 'record') {
          if (overrides.admin) {
            const admin = instrument.record.fields.find((f) => f.label === 'admin');
            if (admin?.value) admin.value.sum = { oneofKind: 'party', party: overrides.admin };
          }
          if (overrides.instrument) {
            const id = instrument.record.fields.find((f) => f.label === 'id');
            if (id?.value) id.value.sum = { oneofKind: 'text', text: overrides.instrument };
          }
        }
      }
      const preparedTransaction = Buffer.from(PreparedTransaction.toBinary(decoded)).toString('base64');
      return Buffer.from(
        JSON.stringify({
          txType: 'Send',
          submissionId: COMMAND_ID,
          prepareCommandResponse: {
            preparedTransaction,
            preparedTransactionHash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
          },
        })
      ).toString('base64');
    }

    const verify = (txHex: string, intent: LockIntentInput | undefined, w: IWallet = wallet) =>
      coin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonGovernanceLockCreate',
          cantonGovernanceLockIntent: intent,
        } as unknown as TransactionParams & CantonTransactionParams,
        wallet: w,
        walletType: 'tss',
      });

    const valid = (intent: LockIntentInput, extra: Overrides = {}) =>
      txHexWith({
        sender: SENDER,
        receiver: CIP_0127_LOCK_MANAGER_PARTY,
        amount: intent.amount.includes('.') ? intent.amount : `${intent.amount}.0000000000`,
        memo: memoFor(intent),
        ...extra,
      });

    it('accepts a matching create-lock transaction', async function () {
      (await verify(valid(svIntent), svIntent)).should.equal(true);
    });

    it('accepts a matching fa-lock transaction with a full party subject', async function () {
      const intent: LockIntentInput = { ...svIntent, lockKind: 'fa-lock', lockSubject: FA_SUBJECT };
      (await verify(valid(intent), intent)).should.equal(true);
    });

    it('accepts a matching explicit merge', async function () {
      const intent: LockIntentInput = { ...svIntent, amount: '0', merge: true };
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
      await verify(valid(svIntent, { amount: '9999.0000000000' }), svIntent).should.be.rejectedWith(/amount mismatch/);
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
