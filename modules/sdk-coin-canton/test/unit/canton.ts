import assert from 'assert';
import 'should';
import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { CantonCommand, IWallet, TransactionType } from '@bitgo/sdk-core';
import { coins } from '@bitgo/statics';

import { Canton, CantonTransactionParams, Tcanton, Transaction, TransactionBuilderFactory } from '../../src';
import { CantonPrepareCommandResponse } from '../../src/lib/iface';
import {
  AllocationRejection,
  CantonAllocationRejectPrepareResponse,
  CantonParkedRejectPrepareResponse,
  CantonParkedStandingAllocatePrepareResponse,
  CantonExerciseCommandPrepareResponse,
  CantonCreateCommandPrepareResponse,
  CantonStandingDelegationPrepareResponse,
  CantonTokenPreApprovalPrepareResponse,
  CancelParty,
  OneStepEnablement,
  OneStepPreApprovalPrepareResponse,
  TransferPreapprovalCancelPrepareResponse,
} from '../resources';

/**
 * Builds a base64-encoded raw transaction for a OneStepPreApproval (enable token flow).
 * For TSS wallets (which Canton always is), verifyTransaction receives txParams.enableTokens,
 * not txParams.recipients. The wallet SDK's buildTokenEnablements passes enableTokens through
 * unchanged for TSS wallets rather than converting them to recipients.
 */
function buildOneStepPreApprovalRawTx(
  prepareResponse: typeof OneStepPreApprovalPrepareResponse,
  commandId: string
): string {
  const data = {
    prepareCommandResponse: prepareResponse,
    txType: 'OneStepPreApproval',
    preparedTransaction: '',
    partySignatures: { signatures: [] },
    deduplicationPeriod: { Empty: {} },
    submissionId: commandId,
    hashingSchemeVersion: 'HASHING_SCHEME_VERSION_V2',
    minLedgerTime: { time: { Empty: {} } },
  };
  return Buffer.from(JSON.stringify(data)).toString('base64');
}

/** Returns a mock wallet whose coinSpecific().rootAddress matches the given party ID. */
function walletWithRootAddress(rootAddress: string): IWallet {
  return { coinSpecific: () => ({ rootAddress }) } as unknown as IWallet;
}

/** Builds a base64-encoded raw transaction for a non-OneStep txType (e.g. AllocationReject). */
function buildRawTx(txType: string, prepareResponse: unknown, commandId: string): string {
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

describe('Canton coin:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  describe('supportsMessageSigning', function () {
    it('should return true', function () {
      basecoin.supportsMessageSigning().should.equal(true);
    });
  });
});

describe('Canton custodial timing serialization:', function () {
  it('serializes and round-trips absolute minLedgerTime metadata', function () {
    const timing = {
      minLedgerTime: {
        time: { MinLedgerTimeAbs: { value: '2026-10-27T12:10:00.000Z' } },
      },
      broadcastNotBefore: '2026-10-27T12:09:00.000Z',
      broadcastTarget: '2026-10-27T12:09:30.000Z',
      broadcastExpiresAt: '2026-10-27T12:11:00.000Z',
    };
    const tx = new Transaction(coins.get('tcanton'));
    tx.id = 'custodial-accept-command';
    tx.transactionType = TransactionType.OneStepPreApproval;
    tx.prepareCommand = {
      ...OneStepPreApprovalPrepareResponse,
      custodialTiming: timing,
    };

    const serialized = tx.toBroadcastFormat();
    const payload = JSON.parse(Buffer.from(serialized, 'base64').toString('utf8'));
    assert.deepStrictEqual(payload.minLedgerTime, timing.minLedgerTime);
    assert.deepStrictEqual(payload.prepareCommandResponse.custodialTiming, timing);

    const parsed = new Transaction(coins.get('tcanton'));
    parsed.fromRawTransaction(serialized);
    assert.deepStrictEqual(parsed.prepareCommand.custodialTiming, timing);
    const roundTrip = JSON.parse(Buffer.from(parsed.toBroadcastFormat(), 'base64').toString('utf8'));
    assert.deepStrictEqual(roundTrip.minLedgerTime, timing.minLedgerTime);
  });
});

describe('Canton verifyTransaction:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  describe('OneStepPreApproval (enable token flow):', function () {
    it('should return true when txParams has no type (non-enabletoken flow)', async function () {
      const txHex = buildOneStepPreApprovalRawTx(OneStepPreApprovalPrepareResponse, OneStepEnablement.commandId);
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {},
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    it('should return true when enableTokens is absent', async function () {
      const txHex = buildOneStepPreApprovalRawTx(OneStepPreApprovalPrepareResponse, OneStepEnablement.commandId);
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { type: 'enabletoken' },
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    it('should return true when enableTokens is empty', async function () {
      const txHex = buildOneStepPreApprovalRawTx(OneStepPreApprovalPrepareResponse, OneStepEnablement.commandId);
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { type: 'enabletoken', enableTokens: [] },
        wallet: {} as any,
      });
      result.should.equal(true);
    });

    describe('coin pre-approval (TransferPreapprovalProposal):', function () {
      let txHex: string;
      let receiver: string;

      before(function () {
        txHex = buildOneStepPreApprovalRawTx(OneStepPreApprovalPrepareResponse, OneStepEnablement.commandId);
        // Dynamically derive receiver from parsed transaction to avoid hardcoding protobuf-decoded addresses
        const txBuilder = new TransactionBuilderFactory(coins.get('tcanton')).from(txHex);
        receiver = (txBuilder.transaction as any).toJson().receiver as string;
      });

      it('should return true when wallet has no coinSpecific (receiver check skipped)', async function () {
        // Typical case: wallet mock has no coinSpecific() method, and no address in enableTokens
        const result = await basecoin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'enabletoken',
            enableTokens: [{ name: 'canton' }],
          },
          wallet: {} as any,
        });
        result.should.equal(true);
      });

      it('should return true when wallet rootAddress matches receiver', async function () {
        // Typical UI flow: enableTokens has no address, receiver validated from wallet.coinSpecific().rootAddress
        const result = await basecoin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'enabletoken',
            enableTokens: [{ name: 'canton' }],
          },
          wallet: walletWithRootAddress(receiver),
        });
        result.should.equal(true);
      });

      it('should return true when enableToken.address matches receiver (explicit address)', async function () {
        const result = await basecoin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'enabletoken',
            enableTokens: [{ name: 'canton', address: receiver }],
          },
          wallet: {} as any,
        });
        result.should.equal(true);
      });

      it('should throw when wallet rootAddress does not match receiver', async function () {
        const wrongAddress = 'wrong-party::1220aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
        await basecoin
          .verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              type: 'enabletoken',
              enableTokens: [{ name: 'canton' }],
            },
            wallet: walletWithRootAddress(wrongAddress),
          })
          .should.be.rejectedWith(/OneStepPreApproval receiver mismatch/);
      });

      it('should throw when explicit enableToken.address does not match receiver', async function () {
        const wrongAddress = 'wrong-party::1220aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
        await basecoin
          .verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              type: 'enabletoken',
              enableTokens: [{ name: 'canton', address: wrongAddress }],
            },
            wallet: {} as any,
          })
          .should.be.rejectedWith(/OneStepPreApproval receiver mismatch/);
      });
    });

    describe('token pre-approval (TransferPreapproval):', function () {
      let txHex: string;
      let receiver: string;

      before(function () {
        const commandId = '7d99789d-2f22-49e1-85cb-79d2ce5a69c1';
        txHex = buildOneStepPreApprovalRawTx(CantonTokenPreApprovalPrepareResponse, commandId);
        const txBuilder = new TransactionBuilderFactory(coins.get('tcanton')).from(txHex);
        receiver = (txBuilder.transaction as any).toJson().receiver as string;
      });

      it('should return true when wallet rootAddress matches receiver', async function () {
        const result = await basecoin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'enabletoken',
            enableTokens: [{ name: 'tcanton:testcoin1' }],
          },
          wallet: walletWithRootAddress(receiver),
        });
        result.should.equal(true);
      });

      it('should return true when enableToken.address matches receiver (explicit address)', async function () {
        const result = await basecoin.verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'enabletoken',
            enableTokens: [{ name: 'tcanton:testcoin1', address: receiver }],
          },
          wallet: {} as any,
        });
        result.should.equal(true);
      });

      it('should throw when wallet rootAddress does not match receiver', async function () {
        const wrongAddress = 'wrong-party::1220bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
        await basecoin
          .verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              type: 'enabletoken',
              enableTokens: [{ name: 'tcanton:testcoin1' }],
            },
            wallet: walletWithRootAddress(wrongAddress),
          })
          .should.be.rejectedWith(/OneStepPreApproval receiver mismatch/);
      });

      it('should throw when explicit enableToken.address does not match receiver', async function () {
        const wrongAddress = 'wrong-party::1220bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
        await basecoin
          .verifyTransaction({
            txPrebuild: { txHex },
            txParams: {
              type: 'enabletoken',
              enableTokens: [{ name: 'tcanton:testcoin1', address: wrongAddress }],
            },
            wallet: {} as any,
          })
          .should.be.rejectedWith(/OneStepPreApproval receiver mismatch/);
      });
    });
  });

  describe('TransferPreapprovalCancel (disable token flow):', function () {
    // Real captured TransferPreapproval_Cancel exercise-node fixture: parsed sender === receiver
    // === CancelParty, matching the actual on-chain choice/actingParties shape.
    it('should return true when txParams has no type (non-disabletoken flow)', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {},
        wallet: {} as unknown as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true when enableTokens is absent', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { type: 'disabletoken' },
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true when enableTokens is empty', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: { type: 'disabletoken', enableTokens: [] },
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true when wallet has no coinSpecific and no explicit address (receiver check skipped)', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'disabletoken',
          enableTokens: [{ name: 'canton' }],
        },
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true when wallet rootAddress matches the parsed receiver', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'disabletoken',
          enableTokens: [{ name: 'canton' }],
        },
        wallet: walletWithRootAddress(CancelParty),
      });
      result.should.equal(true);
    });

    it('should return true when explicit enableToken.address matches the parsed receiver', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'disabletoken',
          enableTokens: [{ name: 'canton', address: CancelParty }],
        },
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should throw when wallet rootAddress does not match the parsed receiver', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const someAddress = 'some-party::1220aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'disabletoken',
            enableTokens: [{ name: 'canton' }],
          },
          wallet: walletWithRootAddress(someAddress),
        })
        .should.be.rejectedWith(/TransferPreapprovalCancel receiver mismatch/);
    });

    it('should throw when explicit enableToken.address does not match the parsed receiver', async function () {
      const txHex = buildRawTx(
        'TransferPreapprovalCancel',
        TransferPreapprovalCancelPrepareResponse,
        OneStepEnablement.commandId
      );
      const someAddress = 'some-party::1220aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'disabletoken',
            enableTokens: [{ name: 'canton', address: someAddress }],
          },
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/TransferPreapprovalCancel receiver mismatch/);
    });
  });
});

describe('Canton verifyTransaction - AllocationReject:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  it('should return true for an AllocationReject transaction (no recipient info to verify)', async function () {
    const txHex = buildRawTx('AllocationReject', CantonAllocationRejectPrepareResponse, AllocationRejection.commandId);
    const result = await basecoin.verifyTransaction({
      txPrebuild: { txHex },
      txParams: { type: 'allocationReject', txRequestId: 'txreq-allocation-reject' },
      wallet: {} as any,
    });
    result.should.equal(true);
  });

  it('should fail closed for an AllocationReject transaction with no declared intent', async function () {
    const txHex = buildRawTx('AllocationReject', CantonAllocationRejectPrepareResponse, AllocationRejection.commandId);
    await basecoin
      .verifyTransaction({
        txPrebuild: { txHex },
        txParams: {},
        wallet: {} as any,
      })
      .should.be.rejectedWith(/Unsupported or unvalidated no-recipient intent type/);
  });
});
describe('Canton verifyTransaction - Broadridge standing delegation:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;
  const executorPartyId = 'btgo-operator::1220eb693ade486ff8a112f999e6392fc0427bc14da42ee20e51998575a53efef0cd';

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  it('verifies the prepared standing delegation executor', async function () {
    const txHex = buildRawTx('CantonCommand', CantonStandingDelegationPrepareResponse, 'standing-delegation-001');
    const result = await basecoin.verifyTransaction({
      txPrebuild: { txHex },
      txParams: {
        type: 'cantonBroadridgeStandingDelegation',
        executorPartyId,
      } as CantonTransactionParams,
      wallet: {} as IWallet,
    });
    result.should.equal(true);
  });

  it('rejects a prepared standing delegation for another executor', async function () {
    const txHex = buildRawTx('CantonCommand', CantonStandingDelegationPrepareResponse, 'standing-delegation-002');
    await basecoin
      .verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonBroadridgeStandingDelegation',
          executorPartyId: 'other-executor::1220bbbb',
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      })
      .should.be.rejectedWith(/executor mismatch/);
  });
});

describe('Canton explainTransaction - AllocationReject:', function () {
  it('should return an empty explanation (no funds move on an AllocationRequest reject)', function () {
    // AllocationRequest_Reject fires before the actor has allocated their leg — no Holding
    // was ever locked for this trade, so nothing is returned. Unlike TransferReject (which
    // unwinds a real fund movement), this is a pure "decline to trade" signal with no
    // balance impact, so it intentionally falls through to the default (empty) explanation
    // rather than being reported as an input.
    const tx = new Transaction(coins.get('tcanton'));
    tx.id = AllocationRejection.commandId;
    tx.transactionType = TransactionType.AllocationReject;
    tx.prepareCommand = CantonAllocationRejectPrepareResponse;

    const explanation = tx.explainTransaction();

    explanation.inputs!.length.should.equal(0);
    explanation.inputAmount!.should.equal('0');
    explanation.outputs!.length.should.equal(0);
    explanation.outputAmount!.should.equal('0');
  });
});

describe('Canton parked allocation (StandingAllocationV2) transactions:', function () {
  const parkedRequestCid =
    '0017872159d461550aa3bbe2f2d1e44d5549c6e5d5f8bb44d87aee15b4e1e6d0e1ca121220f3065b83dbdf7bf109d2e7817920da7d8d58eb526de0bd2f4af2b3e0e4b508b0';
  const userParty = '12206::1220647c88a200186bf33cd76ceec96bd1f6db2b624955a0e802a97cbde399afcd7d';

  it('reports a standing allocate as a locked-funding input with no outputs', function () {
    const tx = new Transaction(coins.get('tcanton'));
    tx.id = 'parked-standing-allocate';
    tx.transactionType = TransactionType.AllocationAllocate;
    tx.prepareCommand = CantonParkedStandingAllocatePrepareResponse;

    const txData = tx.toJson();
    assert.equal(txData.sender, userParty);
    assert.equal(txData.receiver, '');
    assert.equal(txData.amount, '1000000000');
    assert.equal(txData.token, 'tcanton:tt');

    const explanation = tx.explainTransaction();
    // The allocation locks the funding but sends nothing: no outputs, the funding shows as an input.
    explanation.outputs!.length.should.equal(0);
    explanation.outputAmount!.should.equal('0');
    explanation.inputs!.length.should.equal(1);
    explanation.inputs![0].address.should.equal(userParty);
    explanation.inputs![0].amount.should.equal('1000000000');
    explanation.inputAmount!.should.equal('1000000000');
  });

  it('classifies a parked request rejection in toJson and explainTransaction', function () {
    const tx = new Transaction(coins.get('tcanton'));
    tx.id = 'parked-reject';
    tx.transactionType = TransactionType.AllocationReject;
    tx.prepareCommand = CantonParkedRejectPrepareResponse;

    const txData = tx.toJson();
    assert.equal(txData.sender, userParty);
    assert.equal(txData.receiver, '');
    assert.equal(txData.amount, '0');
    assert.equal(txData.allocationRequestCid, parkedRequestCid);
    assert.deepStrictEqual(txData.parkedAllocationRequestData, {
      requestCid: parkedRequestCid,
      actors: [userParty],
      status: 'rejected',
    });

    // A rejection moves no funds, so the explanation stays empty but carries the request identity.
    const explanation = tx.explainTransaction();
    explanation.inputs!.length.should.equal(0);
    explanation.inputAmount!.should.equal('0');
    explanation.outputs!.length.should.equal(0);
    explanation.outputAmount!.should.equal('0');
    assert.equal(explanation.allocationRequestCid, parkedRequestCid);
    assert.equal(explanation.parkedAllocationRequestData?.status, 'rejected');
  });
});

// --------------- ExerciseCommand verification tests ---------------

const CANTON_CMD_ACT_AS = 'RegRegistrar::1220508e54fb709dcb1a9b4096408ad415d2217d8881ad9034a9850752933ba88ad5';
const CANTON_CMD_TEMPLATE_ID =
  '7a75ef6e69f69395a4e60919e228528bb8f3881150ccfde3f31bcc73864b18ab:Utility.Registry.App.V0.Service.AllocationFactory:AllocationFactory';
const CANTON_CMD_CONTRACT_ID =
  '00f3afdce846a40c6f3f618c4b584b022a0197010057ecd59458200183ab27de0aca1212204aef7ede37a5f41b674a1d95446d42a404461c5558c4e6d1860b65560120ef18';
const CANTON_CMD_CHOICE = 'AllocationFactory_OfferMint';

function buildCantonCommandRawTx(prepareResponse: Partial<CantonPrepareCommandResponse>, commandId: string): string {
  const data = {
    prepareCommandResponse: prepareResponse,
    txType: 'CantonCommand',
    preparedTransaction: '',
    partySignatures: { signatures: [] },
    deduplicationPeriod: { Empty: {} },
    submissionId: commandId,
    hashingSchemeVersion: 'HASHING_SCHEME_VERSION_V2',
    minLedgerTime: { time: { Empty: {} } },
  };
  return Buffer.from(JSON.stringify(data)).toString('base64');
}

describe('Canton verifyTransaction - CantonCommand:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  describe('Happy path tests:', function () {
    let txHex: string;

    before(function () {
      txHex = buildCantonCommandRawTx(CantonExerciseCommandPrepareResponse, 'test-canton-cmd-001');
    });

    it('should fail closed when cantonCommandParams is undefined (nothing to verify the command against)', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {},
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/CantonCommand verifyTransaction: missing cantonCommandParams/);
    });

    it('should return true for matching ExerciseCommand (templateId, choice, contractId, actAs, argument)', async function () {
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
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
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true when contractId is omitted (IMS-resolved)', async function () {
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
            command: {
              ExerciseCommand: {
                templateId: CANTON_CMD_TEMPLATE_ID,
                choice: CANTON_CMD_CHOICE,
                choiceArgument: {},
              },
            },
            actAs: [CANTON_CMD_ACT_AS],
            readAs: [],
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true with resolveContracts injectAs skipping contractId (empty contractId)', async function () {
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
            command: {
              ExerciseCommand: {
                templateId: CANTON_CMD_TEMPLATE_ID,
                contractId: '',
                choice: CANTON_CMD_CHOICE,
                choiceArgument: {},
              },
            },
            actAs: [CANTON_CMD_ACT_AS],
            readAs: [],
            resolveContracts: [
              {
                templateId: CANTON_CMD_TEMPLATE_ID,
                actAs: [CANTON_CMD_ACT_AS],
                injectAs: 'command.ExerciseCommand.contractId',
              },
            ],
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true with resolveContracts injectAs skipping non-empty contractId mismatch', async function () {
      // User supplies a placeholder contractId that doesn't match what's on-chain;
      // resolveContracts marks it as IMS-injected, so the mismatch must be ignored.
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
            command: {
              ExerciseCommand: {
                templateId: CANTON_CMD_TEMPLATE_ID,
                contractId: '00placeholder_contract_id_not_on_chain',
                choice: CANTON_CMD_CHOICE,
                choiceArgument: {},
              },
            },
            actAs: [CANTON_CMD_ACT_AS],
            readAs: [],
            resolveContracts: [
              {
                templateId: CANTON_CMD_TEMPLATE_ID,
                actAs: [CANTON_CMD_ACT_AS],
                injectAs: 'command.ExerciseCommand.contractId',
              },
            ],
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });
  });

  describe('Error cases:', function () {
    let txHex: string;

    before(function () {
      txHex = buildCantonCommandRawTx(CantonExerciseCommandPrepareResponse, 'test-canton-cmd-002');
    });

    it('should throw when preparedTransaction is missing on tx prebuild', async function () {
      const emptyPrepare = { ...CantonExerciseCommandPrepareResponse, preparedTransaction: undefined };
      const badTx = buildCantonCommandRawTx(emptyPrepare, 'cmd-bad');
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex: badTx },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: { templateId: CANTON_CMD_TEMPLATE_ID, choice: CANTON_CMD_CHOICE, choiceArgument: {} },
              },
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/missing preparedTransaction/);
    });

    it('should throw when user command has neither CreateCommand nor ExerciseCommand', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: { UnknownCommand: {} } as unknown as CantonCommand,
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/must contain a CreateCommand or ExerciseCommand/);
    });

    it('should throw when user command contains both CreateCommand and ExerciseCommand', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                CreateCommand: { templateId: CANTON_CMD_TEMPLATE_ID, createArguments: {} },
                ExerciseCommand: { templateId: CANTON_CMD_TEMPLATE_ID, choice: CANTON_CMD_CHOICE, choiceArgument: {} },
              } as unknown as CantonCommand,
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/exactly one of CreateCommand or ExerciseCommand/);
    });

    it('should throw on invalid user templateId format', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: {
                  templateId: 'InvalidFormat',
                  choice: CANTON_CMD_CHOICE,
                  choiceArgument: {},
                },
              },
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/invalid user templateId/);
    });

    it('should throw on templateId module/entity mismatch', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: {
                  templateId: 'SomePkg:Wrong.Module:WrongEntity',
                  choice: CANTON_CMD_CHOICE,
                  choiceArgument: {},
                },
              },
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/templateId mismatch/);
    });

    it('should throw on submitterInfo.actAs mismatch', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: {
                  templateId: CANTON_CMD_TEMPLATE_ID,
                  choice: CANTON_CMD_CHOICE,
                  choiceArgument: {},
                },
              },
              actAs: ['WrongParty::1220aaaa'],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/submitterInfo.actAs.*does not match user actAs/);
    });

    it('should throw on choice mismatch for ExerciseCommand', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: {
                  templateId: CANTON_CMD_TEMPLATE_ID,
                  choice: 'WrongChoice',
                  choiceArgument: {},
                },
              },
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/choice mismatch/);
    });

    it('should throw on contractId mismatch when user provides explicit contractId', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: {
                  templateId: CANTON_CMD_TEMPLATE_ID,
                  contractId: '00wrongcontractid',
                  choice: CANTON_CMD_CHOICE,
                  choiceArgument: {},
                },
              },
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/contractId mismatch/);
    });

    it('should throw on argument deep mismatch', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                ExerciseCommand: {
                  templateId: CANTON_CMD_TEMPLATE_ID,
                  choice: CANTON_CMD_CHOICE,
                  choiceArgument: {
                    expectedAdmin: 'WrongParty::totally-different',
                  },
                },
              },
              actAs: [CANTON_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/mismatch/);
    });
  });
});

// --------------- CreateCommand verification tests ---------------

const CREATE_CMD_ACT_AS = 'RegProvider::1220508e54fb709dcb1a9b4096408ad415d2217d8881ad9034a9850752933ba88ad5';
const CREATE_CMD_TEMPLATE_ID =
  '7a75ef6e69f69395a4e60919e228528bb8f3881150ccfde3f31bcc73864b18ab:Utility.Registry.App.V0.Service.Provider:ProviderServiceRequest';
const CREATE_CMD_OPERATOR = 'RegOperator::1220508e54fb709dcb1a9b4096408ad415d2217d8881ad9034a9850752933ba88ad5';

describe('Canton verifyTransaction - CreateCommand:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  describe('Happy path tests:', function () {
    let txHex: string;

    before(function () {
      txHex = buildCantonCommandRawTx(CantonCreateCommandPrepareResponse, 'test-create-cmd-001');
    });

    it('should return true for matching CreateCommand (templateId, createArguments, actAs)', async function () {
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
            command: {
              CreateCommand: {
                templateId: CREATE_CMD_TEMPLATE_ID,
                createArguments: {
                  operator: CREATE_CMD_OPERATOR,
                  provider: CREATE_CMD_ACT_AS,
                },
              },
            },
            actAs: [CREATE_CMD_ACT_AS],
            readAs: [],
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true when createArguments is empty (no deep-compare)', async function () {
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
            command: {
              CreateCommand: {
                templateId: CREATE_CMD_TEMPLATE_ID,
                createArguments: {},
              },
            },
            actAs: [CREATE_CMD_ACT_AS],
            readAs: [],
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('should return true with resolveContracts injectAs skipping createArguments field', async function () {
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          cantonCommandParams: {
            command: {
              CreateCommand: {
                templateId: CREATE_CMD_TEMPLATE_ID,
                createArguments: {
                  operator: 'placeholder-operator-id',
                  provider: CREATE_CMD_ACT_AS,
                },
              },
            },
            actAs: [CREATE_CMD_ACT_AS],
            readAs: [],
            resolveContracts: [
              {
                templateId: 'some-template',
                actAs: [CREATE_CMD_ACT_AS],
                injectAs: 'command.CreateCommand.createArguments.operator',
              },
            ],
          },
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });
  });

  describe('Error cases:', function () {
    let txHex: string;

    before(function () {
      txHex = buildCantonCommandRawTx(CantonCreateCommandPrepareResponse, 'test-create-cmd-err');
    });

    it('should throw on templateId mismatch for CreateCommand', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                CreateCommand: {
                  templateId: 'WrongPkg:Wrong.Module:WrongEntity',
                  createArguments: {},
                },
              },
              actAs: [CREATE_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/templateId mismatch/);
    });

    it('should throw on createArguments deep mismatch', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                CreateCommand: {
                  templateId: CREATE_CMD_TEMPLATE_ID,
                  createArguments: {
                    operator: 'WrongOperator::totally-different',
                    provider: CREATE_CMD_ACT_AS,
                  },
                },
              },
              actAs: [CREATE_CMD_ACT_AS],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/mismatch/);
    });

    it('should throw on actAs mismatch for CreateCommand', async function () {
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            cantonCommandParams: {
              command: {
                CreateCommand: {
                  templateId: CREATE_CMD_TEMPLATE_ID,
                  createArguments: {},
                },
              },
              actAs: ['WrongParty::1220aaaa'],
            },
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/submitterInfo.actAs.*does not match user actAs/);
    });
  });
});
