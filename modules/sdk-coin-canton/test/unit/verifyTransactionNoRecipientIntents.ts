import 'should';
import * as assert from 'assert';
import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import {
  CantonCommandParams,
  InvalidTransactionError,
  IWallet,
  resolveEffectiveTxParams,
  TransactionParams,
  TxRequest,
} from '@bitgo/sdk-core';

import { Canton, Tcanton } from '../../src';
import {
  CantonAllocationAllocatePrepareResponse,
  CantonAllocationRejectPrepareResponse,
  CantonAllocationWithdrawPrepareResponse,
  CantonExerciseCommandPrepareResponse,
  CantonTransferOfferWithdrawnPrepareResponse,
  CosignDelegationAcceptRawTransaction,
  TransferAcceptRawTransaction,
  TransferAcknowledgeRequest,
  TransferRawTxn,
  TransferRejectRawTransaction,
  WalletInitRawTransaction,
} from '../resources';

/**
 * No-recipient intent validation tests for Canton.getNoRecipientIntentValidators(): a matching intent passes, a
 * txHex declared under another registered intent type is rejected, and a transfer labeled with the intent is rejected.
 */

const CANTON_CMD_ACT_AS = 'RegRegistrar::1220508e54fb709dcb1a9b4096408ad415d2217d8881ad9034a9850752933ba88ad5';
const CANTON_CMD_TEMPLATE_ID =
  '7a75ef6e69f69395a4e60919e228528bb8f3881150ccfde3f31bcc73864b18ab:Utility.Registry.App.V0.Service.AllocationFactory:AllocationFactory';
const CANTON_CMD_CONTRACT_ID =
  '00f3afdce846a40c6f3f618c4b584b022a0197010057ecd59458200183ab27de0aca1212204aef7ede37a5f41b674a1d95446d42a404461c5558c4e6d1860b65560120ef18';
const CANTON_CMD_CHOICE = 'AllocationFactory_OfferMint';

const END_INVESTOR_PARTY_ID = 'end-investor::1220aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

/**
 * The DTCC party IDs a cantonParticipantOnboardingRequest intent carries. Wallet platform forwards them verbatim from
 * the intent to IMS and validates all five are present before building; it never persists cantonCommandParams.
 */
const PARTICIPANT_ONBOARDING_REQUEST_FIELDS = {
  operator: 'DTCC-operator::1220bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  provider: 'DTCC-provider::1220cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc',
  compliance: 'DTCC-compliance::1220dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd',
  registrar: 'DTCC-registrar::1220eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
  clientOnboarder: 'DTCC-client-onboarder::1220ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
};

/** The user's command for CantonExerciseCommandPrepareResponse, matching the prepared command exactly. */
const validCantonCommandParams: CantonCommandParams = {
  command: {
    ExerciseCommand: {
      templateId: CANTON_CMD_TEMPLATE_ID,
      contractId: CANTON_CMD_CONTRACT_ID,
      choice: CANTON_CMD_CHOICE,
      choiceArgument: {
        expectedAdmin: CANTON_CMD_ACT_AS,
        mint: {
          instrumentId: {
            admin: CANTON_CMD_ACT_AS,
            id: 'TESTTOKEN',
          },
          amount: '100',
          holder: 'RegIssuer::1220508e54fb709dcb1a9b4096408ad415d2217d8881ad9034a9850752933ba88ad5',
          reference: 'test-prepare-mint',
        },
      },
    },
  },
  actAs: [CANTON_CMD_ACT_AS],
  readAs: [],
};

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

/** Base64 tx payload carrying the internal (non-signable) data blocks, keyed by txType. */
function dataTx(txType: string, extra: Record<string, unknown>, commandId = 'cmd-1'): string {
  const data = {
    txType,
    submissionId: commandId,
    ...extra,
  };
  return Buffer.from(JSON.stringify(data)).toString('base64');
}

describe('Canton verifyTransaction: no-recipient intent validation', function () {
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

  const signingTxParams = (intent: Record<string, unknown>): TransactionParams =>
    resolveEffectiveTxParams({ intent } as unknown as TxRequest, undefined, basecoin.getChain());

  /** Declares transferAccept (registered, decodes only to TransferAccept) over another type's prebuild. */
  const MISMATCHED_DECLARED_TYPE: TransactionParams = {
    type: 'transferAccept',
    txRequestId: 'tx-request-mismatch',
  };

  const acceptTx = TransferAcceptRawTransaction;
  const rejectTx = TransferRejectRawTransaction;
  const offerWithdrawnTx = preparedTx('TransferOfferWithdrawn', CantonTransferOfferWithdrawnPrepareResponse);
  const allocationWithdrawnTx = preparedTx('AllocationAllocateWithdrawn', CantonAllocationWithdrawPrepareResponse);
  const acknowledgeTx = dataTx('TransferAcknowledge', { acknowledgeData: TransferAcknowledgeRequest });
  const cosignProposalTx = dataTx('CosignDelegationProposal', {
    cosignDelegationProposalData: {
      contractId: CANTON_CMD_CONTRACT_ID,
      operatorId: CANTON_CMD_ACT_AS,
      updateId: 'update-1',
    },
  });
  const cosignAcceptTx = CosignDelegationAcceptRawTransaction;
  const allocationRequestTx = dataTx('AllocationRequest', {
    allocationRequestData: {
      updateId: 'update-2',
      operatorId: CANTON_CMD_ACT_AS,
      tradeId: 'trade-1',
      transferLegId: 'leg-1',
      senderPartyId: CANTON_CMD_ACT_AS,
      receiverPartyId: END_INVESTOR_PARTY_ID,
      amount: '10',
      token: 'canton',
      allocateBefore: '2026-12-31T00:00:00.000Z',
      settleBefore: '2026-12-31T00:00:00.000Z',
    },
  });
  const allocateTx = preparedTx('AllocationAllocate', CantonAllocationAllocatePrepareResponse);
  const allocationRejectTx = preparedTx('AllocationReject', CantonAllocationRejectPrepareResponse);
  const onboardingOfferTx = dataTx('EndInvestorOnboardingOffer', {
    endInvestorOnboardingOfferData: {
      contractId: 'offer-contract-1',
      endInvestorPartyId: END_INVESTOR_PARTY_ID,
      participantPartyId: CANTON_CMD_ACT_AS,
    },
  });
  const walletInitTx = WalletInitRawTransaction;
  const cantonCommandTx = preparedTx('CantonCommand', CantonExerciseCommandPrepareResponse);

  const registeredFixture1: Array<{ name: string; txHex: string; txParams: TransactionParams }> = [
    { name: 'transferAccept', txHex: acceptTx, txParams: { type: 'transferAccept', txRequestId: 'txreq-accept' } },
    { name: 'transferReject', txHex: rejectTx, txParams: { type: 'transferReject', txRequestId: 'txreq-reject' } },
    {
      name: 'transferOfferWithdrawn',
      txHex: offerWithdrawnTx,
      txParams: { type: 'transferOfferWithdrawn', transferOfferId: 'offer-1' },
    },
    {
      name: 'allocationOfferWithdrawn',
      txHex: allocationWithdrawnTx,
      txParams: { type: 'allocationOfferWithdrawn', transferOfferId: 'offer-2' },
    },
    { name: 'transferAcknowledge', txHex: acknowledgeTx, txParams: { type: 'transferAcknowledge' } },
    { name: 'cosignDelegationProposal', txHex: cosignProposalTx, txParams: { type: 'cosignDelegationProposal' } },
    {
      name: 'cosignDelegationAccept',
      txHex: cosignAcceptTx,
      txParams: { type: 'cosignDelegationAccept', txRequestId: 'txreq-cosign' },
    },
    {
      // Wallet platform records the requested trade on the internal request, so the intent carries the trade terms.
      name: 'allocationRequest',
      txHex: allocationRequestTx,
      txParams: {
        type: 'allocationRequest',
        cantonAllocationIntent: {
          intentType: 'allocationRequest',
          updateId: 'update-2',
          operatorId: CANTON_CMD_ACT_AS,
          tradeId: 'trade-1',
          transferLegId: 'leg-1',
          senderPartyId: CANTON_CMD_ACT_AS,
          receiverPartyId: END_INVESTOR_PARTY_ID,
          amount: '10',
          token: 'canton',
        },
      },
    },
    {
      // Wallet platform assigns the leg's parties and amount onto the allocate intent before the IMS build.
      name: 'allocationAllocate',
      txHex: allocateTx,
      txParams: {
        type: 'allocationAllocate',
        txRequestId: 'txreq-allocate',
        cantonAllocationIntent: {
          intentType: 'allocationAllocate',
          txRequestId: 'txreq-allocate',
          senderPartyId: 'ravi-2-step-party::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2',
          receiverPartyId:
            'ravi-2-step-party-new::122092e7d33ac10c0f3d55976342f37555df05da5b742956d56a62ae2367769079d2',
          amount: '50000000000',
          interfaceVersion: 'v1',
        },
      },
    },
    {
      name: 'allocationReject',
      txHex: allocationRejectTx,
      txParams: { type: 'allocationReject', txRequestId: 'txreq-alloc-reject' },
    },
    {
      name: 'cantonEndInvestorOnboardingOffer (indexer flow)',
      txHex: onboardingOfferTx,
      txParams: { type: 'cantonEndInvestorOnboardingOffer', endInvestorPartyId: END_INVESTOR_PARTY_ID },
    },
    {
      // Participant API flow: wallet platform wraps the IMS-prepared command in the CantonCommandBuilder, so the
      // prebuild decodes as CantonCommand and the intent carries no cantonCommandParams.
      name: 'cantonEndInvestorOnboardingOffer (participant API flow)',
      txHex: cantonCommandTx,
      txParams: { type: 'cantonEndInvestorOnboardingOffer', endInvestorPartyId: END_INVESTOR_PARTY_ID },
    },
    {
      // Wallet platform forwards the five DTCC party IDs verbatim to IMS; the intent carries no command params.
      name: 'cantonParticipantOnboardingRequest',
      txHex: cantonCommandTx,
      txParams: { type: 'cantonParticipantOnboardingRequest', ...PARTICIPANT_ONBOARDING_REQUEST_FIELDS },
    },
    { name: 'createAccount', txHex: walletInitTx, txParams: { type: 'createAccount' } },
    {
      name: 'cantonCommand',
      txHex: cantonCommandTx,
      txParams: { type: 'cantonCommand', cantonCommandParams: validCantonCommandParams },
    },
    {
      name: 'cantonEndInvestorOnboardingAccept',
      txHex: cantonCommandTx,
      txParams: {
        type: 'cantonEndInvestorOnboardingAccept',
        txRequestId: 'txreq-onboarding',
        endInvestorPartyId: END_INVESTOR_PARTY_ID,
      },
    },
    {
      name: 'cantonEndInvestorOnboardingReject',
      txHex: cantonCommandTx,
      txParams: {
        type: 'cantonEndInvestorOnboardingReject',
        txRequestId: 'txreq-onboarding',
        reason: 'not our investor',
      },
    },
    {
      name: 'cantonEndInvestorOnboardingCancel',
      txHex: cantonCommandTx,
      txParams: {
        type: 'cantonEndInvestorOnboardingCancel',
        txRequestId: 'txreq-onboarding',
      },
    },
    {
      name: 'cantonEndInvestorOffboarding',
      txHex: cantonCommandTx,
      txParams: {
        type: 'cantonEndInvestorOffboarding',
        endInvestorPartyId: END_INVESTOR_PARTY_ID,
      },
    },
  ];

  describe('fixture 1: a valid txHex with its matching intent passes', function () {
    for (const { name, txHex, txParams } of registeredFixture1) {
      it(`passes for ${name}`, async function () {
        const result = await verify(txHex, txParams);
        result.should.equal(true);
      });
    }
  });

  describe('fixture 2: a valid txHex declared under a different registered intentType is rejected', function () {
    for (const { name, txHex, txParams } of registeredFixture1) {
      if (txParams.type === MISMATCHED_DECLARED_TYPE.type) {
        continue;
      }
      it(`rejects ${name} txHex declared as transferAccept`, async function () {
        await verify(txHex, MISMATCHED_DECLARED_TYPE).should.be.rejectedWith(
          /does not match declared intent type 'transferAccept'/
        );
      });
    }

    it('rejects an accept txHex declared as transferReject', async function () {
      await verify(acceptTx, { type: 'transferReject', txRequestId: 'txreq-x' }).should.be.rejectedWith(
        /does not match declared intent type 'transferReject'/
      );
    });
  });

  describe('fixture 3: an arbitrary transfer txHex labeled with the no-recipient intentType is rejected', function () {
    for (const { name, txParams } of registeredFixture1) {
      it(`rejects a transfer labeled ${name}`, async function () {
        await verify(TransferRawTxn, txParams).should.be.rejectedWith(InvalidTransactionError);
      });
    }
  });

  describe('fails closed on missing intent fields', function () {
    it('rejects an empty txParams over an accept prebuild (the fail-open defect)', async function () {
      await verify(acceptTx, {}).should.be.rejectedWith(/Unsupported or unvalidated no-recipient intent type/);
    });

    it('rejects transferAccept when txRequestId is missing from the intent', async function () {
      await verify(acceptTx, { type: 'transferAccept' }).should.be.rejectedWith(
        /Canton transferAccept intent is missing txRequestId/
      );
    });

    it('rejects transferAccept when the optional transferOfferId is present but empty', async function () {
      await verify(acceptTx, {
        type: 'transferAccept',
        txRequestId: 'txreq-1',
        transferOfferId: '',
      }).should.be.rejectedWith(/Canton transferAccept intent is missing transferOfferId/);
    });

    it('rejects transferOfferWithdrawn when transferOfferId is missing', async function () {
      await verify(offerWithdrawnTx, { type: 'transferOfferWithdrawn' }).should.be.rejectedWith(
        /Canton transferOfferWithdrawn intent is missing transferOfferId/
      );
    });

    it('rejects cantonEndInvestorOnboardingReject when reason is missing', async function () {
      await verify(cantonCommandTx, {
        type: 'cantonEndInvestorOnboardingReject',
        txRequestId: 'txreq-1',
      }).should.be.rejectedWith(/Canton cantonEndInvestorOnboardingReject intent is missing reason/);
    });

    it('rejects a participant API onboarding offer whose intent omits endInvestorPartyId', async function () {
      await verify(cantonCommandTx, {
        type: 'cantonEndInvestorOnboardingOffer',
      }).should.be.rejectedWith(/Canton cantonEndInvestorOnboardingOffer intent is missing endInvestorPartyId/);
    });

    it('rejects cantonEndInvestorOnboardingOffer when endInvestorPartyId does not match the recorded offer', async function () {
      await verify(onboardingOfferTx, {
        type: 'cantonEndInvestorOnboardingOffer',
        endInvestorPartyId: 'someone-else::1220bbbb',
      }).should.be.rejectedWith(/does not match the recorded offer party/);
    });

    it('rejects cantonCommand when cantonCommandParams are undefined (was fail-open)', async function () {
      await verify(cantonCommandTx, {}).should.be.rejectedWith(
        /CantonCommand verifyTransaction: missing cantonCommandParams/
      );
    });

    it('rejects a cantonParticipantOnboardingRequest intent that is missing a DTCC party ID', async function () {
      await verify(cantonCommandTx, {
        type: 'cantonParticipantOnboardingRequest',
        provider: PARTICIPANT_ONBOARDING_REQUEST_FIELDS.provider,
        compliance: PARTICIPANT_ONBOARDING_REQUEST_FIELDS.compliance,
        registrar: PARTICIPANT_ONBOARDING_REQUEST_FIELDS.registrar,
        clientOnboarder: PARTICIPANT_ONBOARDING_REQUEST_FIELDS.clientOnboarder,
      }).should.be.rejectedWith(/Canton cantonParticipantOnboardingRequest intent is missing operator/);
    });

    it('rejects a cantonParticipantOnboardingRequest intent whose clientOnboarder is not a string', async function () {
      await verify(cantonCommandTx, {
        type: 'cantonParticipantOnboardingRequest',
        ...PARTICIPANT_ONBOARDING_REQUEST_FIELDS,
        clientOnboarder: 42 as unknown as string,
      }).should.be.rejectedWith(/Canton cantonParticipantOnboardingRequest intent is missing clientOnboarder/);
    });
  });

  describe('no-recipient signing path (NO_RECIPIENT_TX_TYPES)', function () {
    it('surfaces an allocationReject intent so the stored reject command is verified', async function () {
      // The reject is an IMS-prepared AllocationRequest_Reject command the user signs. Wallet platform persists the
      // referenced allocationRequest txRequestId on the intent, which is exactly what the validator re-checks.
      const txParams = signingTxParams({ intentType: 'allocationReject', txRequestId: 'txreq-alloc-reject' });
      txParams.type!.should.equal('allocationReject');
      txParams.txRequestId!.should.equal('txreq-alloc-reject');
      (await verify(allocationRejectTx, txParams)).should.equal(true);
    });

    it('still rejects an allocationReject intent whose txRequestId is missing', async function () {
      const txParams = signingTxParams({ intentType: 'allocationReject' });
      await verify(allocationRejectTx, txParams).should.be.rejectedWith(
        /Canton allocationReject intent is missing txRequestId/
      );
    });

    it('refuses the dummy transferAcknowledge, cosignDelegationProposal and allocationRequest intents', function () {
      // Wallet platform treats these three as non-signable dummy requests that surface a user action
      // (accept/reject/allocate) and filters them out of the awaiting-signature list
      // (listTxRequestAwaitingSignature.ts: "they cannot be signed by Trust"). Their validators bind no transfer
      // terms (transferAcknowledge, cosignDelegationProposal) or need the request-side trade fields
      // (allocationRequest), so they stay out of NO_RECIPIENT_TX_TYPES and the recipients guard keeps refusing them.
      for (const intentType of ['transferAcknowledge', 'cosignDelegationProposal', 'allocationRequest']) {
        assert.throws(
          () => signingTxParams({ intentType }),
          /Recipient details are required to verify this transaction before signing/
        );
      }
    });
  });

  describe('intent-sourced signing path (resolveEffectiveTxParams propagation)', function () {
    it('propagates txRequestId and the declared type from a transferAccept intent', async function () {
      const txParams = signingTxParams({
        intentType: 'transferAccept',
        txRequestId: 'txreq-from-intent',
        recipients: [],
      });
      (await verify(acceptTx, txParams)).should.equal(true);
    });

    it('propagates transferOfferId from a transferOfferWithdrawn intent', async function () {
      const txParams = signingTxParams({
        intentType: 'transferOfferWithdrawn',
        transferOfferId: 'offer-from-intent',
        recipients: [],
      });
      (await verify(offerWithdrawnTx, txParams)).should.equal(true);
    });

    it('propagates cantonCommandParams from a cantonCommand intent', async function () {
      const txParams = signingTxParams({
        intentType: 'cantonCommand',
        cantonCommandParams: validCantonCommandParams,
        recipients: [],
      });
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex: cantonCommandTx },
        txParams,
        wallet,
      });
      result.should.equal(true);
    });

    it('propagates endInvestorPartyId from a cantonEndInvestorOnboardingOffer intent', async function () {
      const txParams = signingTxParams({
        intentType: 'cantonEndInvestorOnboardingOffer',
        endInvestorPartyId: END_INVESTOR_PARTY_ID,
        recipients: [],
      });
      (await verify(onboardingOfferTx, txParams)).should.equal(true);
    });

    it('propagates the DTCC party IDs from a cantonParticipantOnboardingRequest intent', async function () {
      const txParams = signingTxParams({
        intentType: 'cantonParticipantOnboardingRequest',
        ...PARTICIPANT_ONBOARDING_REQUEST_FIELDS,
        recipients: [],
      });
      (await verify(cantonCommandTx, txParams)).should.equal(true);
    });

    it('propagates txRequestId from a cantonEndInvestorOnboardingAccept intent (no command params)', async function () {
      const txParams = signingTxParams({
        intentType: 'cantonEndInvestorOnboardingAccept',
        txRequestId: 'txreq-accept-onboarding',
        endInvestorPartyId: END_INVESTOR_PARTY_ID,
        recipients: [],
      });
      (await verify(cantonCommandTx, txParams)).should.equal(true);
    });

    it('still rejects a transferOfferWithdrawn intent whose transferOfferId is missing', async function () {
      const txParams = signingTxParams({ intentType: 'transferOfferWithdrawn', recipients: [] });
      await verify(offerWithdrawnTx, txParams).should.be.rejectedWith(
        /Canton transferOfferWithdrawn intent is missing transferOfferId/
      );
    });
  });
});
