import 'should';
import * as assert from 'assert';
import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { IWallet, resolveEffectiveTxParams, TransactionParams, TxRequest } from '@bitgo/sdk-core';

import { Canton, Tcanton } from '../../src';
import {
  CantonAllocationAllocatePrepareResponse,
  CantonAllocationAllocateTokenV2ReceiveOnlyPreparedResponse,
  CantonAllocationAllocateV2PreparedResponse,
  CantonParkedStandingAllocatePrepareResponse,
} from '../resources';

/**
 * Wallet-platform-shaped allocation intent binding tests: the allocationRequest and allocationAllocate intents are
 * bound to the decoded allocation instead of only checking txRequestId presence, so a prebuild that moves the
 * allocation to another party or for another amount cannot be signed under those labels.
 *
 * The intent fields below mirror what wallet platform persists (CantonAllocationRequestIntent /
 * CantonAllocationAllocateIntent, plus the trade fields CantonAllocationAllocate assigns onto the allocate intent
 * before the IMS build).
 */

/** Allocation_ExecuteTransfer (V1 DvpLegAllocation): the wallet allocates its leg to the settlement counterparty. */
const V1_LEG_SENDER = 'ravi-2-step-party::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2';
const V1_LEG_RECEIVER = 'ravi-2-step-party-new::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2';
const V1_LEG_AMOUNT = '50000000000';

/** Allocation_ExecuteTransfer (V2 AllocationV2, sender side). */
const V2_SENDER = '12206::1220647c88a200186bf33cd76ceec96bd1f6db2b624955a0e802a97cbde399afcd7d';
const V2_RECEIVER = '12204::1220478f91bb23635c4e6bb4d8d21620f59ca2f2de699174358e183bcdb6fa4f6fca';
const V2_AMOUNT = '20000000000';

/**
 * Allocation_ExecuteTransfer (V2 receive-only): the wallet receives, so it allocates nothing (zero intent amount) while
 * the decoded leg reports the 5000000000 base units that arrive.
 */
const RECEIVE_ONLY_COUNTERPARTY =
  'ravi-2-step-party-new::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2';
const RECEIVE_ONLY_WALLET = 'ravi-2-step-party::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2';

const ATTACKER_PARTY = 'attacker::1220aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const OPERATOR_PARTY = 'operator::1220bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const SETTLEMENT_CID =
  '00f3afdce846a40c6f3f618c4b584b022a0197010057ecd59458200183ab27de0aca1212204aef7ede37a5f41b674a1d95446d42a404461c5558c4e6d1860b65560120ef18';

/** Base64 tx payload carrying a prepared command response, as the wallet platform serializes it. */
function preparedTx(txType: string, prepareResponse: unknown, commandId = 'cmd-1'): string {
  const data = {
    prepareCommandResponse: prepareResponse,
    txType,
    preparedTransaction: '',
    partySignatures: { signatures: [] },
    deduplicationPeriod: { Empty: {} },
    submissionId: commandId,
    hashingSchemeVersion: 'HASHING_SCHEME_VERSION_V2',
    minLedgerTime: { time: { Empty: {} } },
  };
  return Buffer.from(JSON.stringify(data)).toString('base64');
}

/** Base64 tx payload carrying the internal (non-signable) allocation request data. */
function dataTx(txType: string, extra: Record<string, unknown>, commandId = 'cmd-1'): string {
  return Buffer.from(JSON.stringify({ txType, submissionId: commandId, ...extra })).toString('base64');
}

describe('Canton verifyTransaction: allocation intent binding', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  const wallet = {} as IWallet;

  const verify = (txHex: string, txParams: TransactionParams) =>
    basecoin.verifyTransaction({
      txPrebuild: { txHex },
      txParams,
      wallet,
    });

  /** txParams wallet platform's signing path resolves from the persisted intent. */
  const signingTxParams = (intent: Record<string, unknown>): TransactionParams =>
    resolveEffectiveTxParams({ intent } as unknown as TxRequest, undefined, basecoin.getChain());

  const allocateV1Tx = preparedTx('Allocation_ExecuteTransfer', CantonAllocationAllocatePrepareResponse);
  const allocateV2Tx = preparedTx('Allocation_ExecuteTransfer', CantonAllocationAllocateV2PreparedResponse);
  const allocateReceiveOnlyTx = preparedTx(
    'Allocation_ExecuteTransfer',
    CantonAllocationAllocateTokenV2ReceiveOnlyPreparedResponse
  );

  /** The trade-leg allocationRequest wallet platform records for the allocating party (dummy, non-signable). */
  const allocationRequestLegTx = dataTx('AllocationRequest', {
    allocationRequestData: {
      updateId: 'update-2',
      operatorId: OPERATOR_PARTY,
      contractId: SETTLEMENT_CID,
      tradeId: 'trade-1',
      transferLegId: 'trade-1-security-leg',
      senderPartyId: V1_LEG_SENDER,
      receiverPartyId: V1_LEG_RECEIVER,
      amount: V1_LEG_AMOUNT,
      token: 'tcanton:testtoken',
      allocateBefore: '2026-12-31T00:00:00.000Z',
      settleBefore: '2026-12-31T00:00:00.000Z',
    },
  });

  /** The standing (Temple parked) allocation request: a funding map with no counterparty and no leg. */
  const allocationRequestStandingTx = dataTx('AllocationRequest', {
    allocationRequestData: {
      updateId: 'update-3',
      operatorId: OPERATOR_PARTY,
      contractId: SETTLEMENT_CID,
      tradeId: 'trade-2',
      allocationShape: 'receiverOnly',
      nextIterationFunding: [{ instrumentId: 'TESTTOKEN', amount: '100' }],
      senderPartyId: V1_LEG_SENDER,
    },
  });

  describe('allocationAllocate: the decoded receiver and amount are bound to the intent', function () {
    /** The allocate intent wallet platform persists: the trade fields it assigns before the IMS build. */
    const allocateIntentV1 = {
      intentType: 'allocationAllocate',
      txRequestId: 'txreq-allocate',
      senderPartyId: V1_LEG_SENDER,
      receiverPartyId: V1_LEG_RECEIVER,
      amount: V1_LEG_AMOUNT,
      token: 'tcanton:testtoken',
      interfaceVersion: 'v1',
    };

    it('passes when the intent matches the decoded allocation', async function () {
      const result = await verify(allocateV1Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        cantonAllocationIntent: allocateIntentV1,
      });
      result.should.equal(true);
    });

    it('rejects an allocation that pays a different receiver than the intent names', async function () {
      await verify(allocateV1Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        cantonAllocationIntent: { ...allocateIntentV1, receiverPartyId: ATTACKER_PARTY },
      }).should.be.rejectedWith(
        new RegExp(
          `Canton allocationAllocate intent receiverPartyId '${ATTACKER_PARTY}' does not match the decoded allocation receiverPartyId '${V1_LEG_RECEIVER}'`
        )
      );
    });

    it('rejects an allocation that allocates a different amount than the intent names', async function () {
      await verify(allocateV1Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        cantonAllocationIntent: { ...allocateIntentV1, amount: '99999999999' },
      }).should.be.rejectedWith(
        new RegExp(
          `Canton allocationAllocate intent amount '99999999999' does not match the decoded allocation amount '${V1_LEG_AMOUNT}'`
        )
      );
    });

    it('passes a standing (parked request) allocation, which locks funding and pays no counterparty', async function () {
      const standingAllocateTx = preparedTx('Allocation_ExecuteTransfer', CantonParkedStandingAllocatePrepareResponse);
      const result = await verify(standingAllocateTx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate-standing',
        cantonAllocationIntent: {
          intentType: 'allocationAllocate',
          senderPartyId: V2_SENDER,
          amount: '1000000000',
        },
      });
      result.should.equal(true);
    });

    it('rejects an intent that omits the receiver the decoded allocation carries', async function () {
      await verify(allocateV1Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        cantonAllocationIntent: {
          intentType: allocateIntentV1.intentType,
          txRequestId: allocateIntentV1.txRequestId,
          senderPartyId: allocateIntentV1.senderPartyId,
          amount: allocateIntentV1.amount,
          token: allocateIntentV1.token,
          interfaceVersion: allocateIntentV1.interfaceVersion,
        },
      }).should.be.rejectedWith(/Canton allocationAllocate intent is missing receiverPartyId/);
    });

    it('rejects a sign that carries no allocation intent fields at all', async function () {
      await verify(allocateV1Tx, { type: 'allocationAllocate', txRequestId: 'txreq-allocate' }).should.be.rejectedWith(
        /Canton allocationAllocate intent is missing the allocation trade fields/
      );
    });

    it('still requires txRequestId', async function () {
      await verify(allocateV1Tx, {
        type: 'allocationAllocate',
        cantonAllocationIntent: allocateIntentV1,
      }).should.be.rejectedWith(/Canton allocationAllocate intent is missing txRequestId/);
    });

    it('passes a V2 receive-only allocation, which allocates nothing from the wallet (zero intent amount)', async function () {
      const result = await verify(allocateReceiveOnlyTx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate-receive',
        cantonAllocationIntent: {
          intentType: 'allocationAllocate',
          senderPartyId: RECEIVE_ONLY_COUNTERPARTY,
          receiverPartyId: RECEIVE_ONLY_WALLET,
          amount: '0',
          interfaceVersion: 'v2',
          v2: { allocationV2: {} },
        },
      });
      result.should.equal(true);
    });

    it('passes a V2 allocation whose decoded command reports one leg of the intent total', async function () {
      // A V2 allocation can fund several transfer legs in one command; the decoded transaction exposes the first leg
      // (exactly what explainTransaction shows) while the intent authorises their sum.
      const result = await verify(allocateV2Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate-v2',
        cantonAllocationIntent: {
          intentType: 'allocationAllocate',
          senderPartyId: V2_SENDER,
          receiverPartyId: V2_RECEIVER,
          amount: '40000000000',
          interfaceVersion: 'v2',
          v2: { allocationV2: {} },
        },
      });
      result.should.equal(true);
    });

    it('rejects a V2 allocation that exceeds the intent total', async function () {
      await verify(allocateV2Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate-v2',
        cantonAllocationIntent: {
          intentType: 'allocationAllocate',
          senderPartyId: V2_SENDER,
          receiverPartyId: V2_RECEIVER,
          amount: '10000000000',
          interfaceVersion: 'v2',
          v2: { allocationV2: {} },
        },
      }).should.be.rejectedWith(
        new RegExp(
          `Canton allocationAllocate intent amount '10000000000' does not match the decoded allocation amount '${V2_AMOUNT}'`
        )
      );
    });

    it('requires the exact amount for a V1 allocation (no V2 leg aggregation)', async function () {
      await verify(allocateV1Tx, {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        cantonAllocationIntent: { ...allocateIntentV1, amount: '60000000000' },
      }).should.be.rejectedWith(/does not match the decoded allocation amount/);
    });
  });

  describe('allocationRequest: the recorded request is bound to the intent', function () {
    const allocationRequestIntent = {
      intentType: 'allocationRequest',
      updateId: 'update-2',
      operatorId: OPERATOR_PARTY,
      contractId: SETTLEMENT_CID,
      tradeId: 'trade-1',
      transferLegId: 'trade-1-security-leg',
      senderPartyId: V1_LEG_SENDER,
      receiverPartyId: V1_LEG_RECEIVER,
      amount: V1_LEG_AMOUNT,
      token: 'tcanton:testtoken',
    };

    it('passes when the intent matches the recorded request', async function () {
      const result = await verify(allocationRequestLegTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: allocationRequestIntent,
      });
      result.should.equal(true);
    });

    it('rejects a request that allocates to a different receiver than the intent names', async function () {
      await verify(allocationRequestLegTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: { ...allocationRequestIntent, receiverPartyId: ATTACKER_PARTY },
      }).should.be.rejectedWith(
        new RegExp(
          `Canton allocationRequest intent receiverPartyId '${ATTACKER_PARTY}' does not match the decoded allocation receiverPartyId '${V1_LEG_RECEIVER}'`
        )
      );
    });

    it('rejects a request for a different amount than the intent names', async function () {
      await verify(allocationRequestLegTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: { ...allocationRequestIntent, amount: '1' },
      }).should.be.rejectedWith(
        new RegExp(
          `Canton allocationRequest intent amount '1' does not match the decoded allocation amount '${V1_LEG_AMOUNT}'`
        )
      );
    });

    it('rejects a request whose trade leg the intent does not name', async function () {
      await verify(allocationRequestLegTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: {
          intentType: allocationRequestIntent.intentType,
          updateId: allocationRequestIntent.updateId,
          operatorId: allocationRequestIntent.operatorId,
          contractId: allocationRequestIntent.contractId,
          tradeId: allocationRequestIntent.tradeId,
          senderPartyId: allocationRequestIntent.senderPartyId,
          receiverPartyId: allocationRequestIntent.receiverPartyId,
          amount: allocationRequestIntent.amount,
          token: allocationRequestIntent.token,
        },
      }).should.be.rejectedWith(/Canton allocationRequest intent is missing transferLegId/);
    });

    it('rejects a request from another settlement batch than the intent names', async function () {
      await verify(allocationRequestLegTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: { ...allocationRequestIntent, contractId: `${SETTLEMENT_CID}ff` },
      }).should.be.rejectedWith(/Canton allocationRequest intent contractId '.*' does not match/);
    });

    it('rejects a sign that carries no allocation intent fields at all', async function () {
      await verify(allocationRequestLegTx, { type: 'allocationRequest' }).should.be.rejectedWith(
        /Canton allocationRequest intent is missing the allocation trade fields/
      );
    });

    it('passes a standing request, which records no counterparty or leg to bind', async function () {
      const result = await verify(allocationRequestStandingTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: {
          intentType: 'allocationRequest',
          updateId: 'update-3',
          contractId: SETTLEMENT_CID,
          tradeId: 'trade-2',
          senderPartyId: V1_LEG_SENDER,
          allocationShape: 'receiverOnly',
          nextIterationFunding: [{ instrumentId: 'TESTTOKEN', amount: '100' }],
        },
      });
      result.should.equal(true);
    });

    it('rejects a standing request whose update the intent does not name', async function () {
      await verify(allocationRequestStandingTx, {
        type: 'allocationRequest',
        cantonAllocationIntent: { intentType: 'allocationRequest', updateId: 'another-update', tradeId: 'trade-2' },
      }).should.be.rejectedWith(/Canton allocationRequest intent updateId 'another-update' does not match/);
    });
  });

  describe('intent-sourced signing path (resolveEffectiveTxParams propagation)', function () {
    it('propagates the persisted allocation intent so the decoded receiver is bound at signing', function () {
      const intent = {
        intentType: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        senderPartyId: V1_LEG_SENDER,
        receiverPartyId: V1_LEG_RECEIVER,
        amount: V1_LEG_AMOUNT,
      };
      const txParams = signingTxParams(intent);
      assert.strictEqual(txParams.cantonAllocationIntent, intent);
    });

    it('does not surface an allocationRequest intent to the signing path (wallet platform never signs the request)', function () {
      // The internal request has no recipients and allocationRequest is not a no-recipient signing type, so its binding
      // only applies to the verifier's caller-supplied path.
      assert.throws(
        () =>
          signingTxParams({
            intentType: 'allocationRequest',
            updateId: 'update-2',
            tradeId: 'trade-1',
            receiverPartyId: V1_LEG_RECEIVER,
            amount: V1_LEG_AMOUNT,
          }),
        /Recipient details are required to verify this transaction before signing/
      );
    });

    it('rejects a signing path whose intent names a different receiver than the prebuilt allocation', async function () {
      // The replay of the original finding: wallet platform builds the intent for the settlement counterparty and the
      // server hands back an allocation that pays the attacker. Before the binding this signed.
      const txParams = signingTxParams({
        intentType: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        senderPartyId: V1_LEG_SENDER,
        receiverPartyId: ATTACKER_PARTY,
        amount: V1_LEG_AMOUNT,
      });
      await verify(allocateV1Tx, txParams).should.be.rejectedWith(
        /Canton allocationAllocate intent receiverPartyId 'attacker::1220.*' does not match the decoded allocation receiverPartyId/
      );
    });
  });
});
