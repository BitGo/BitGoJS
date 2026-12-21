import assert from 'assert';
import 'should';
import * as sinon from 'sinon';

import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { IWallet, PopulatedIntent, PrebuildTransactionWithIntentOptions, RequestTracer, Wallet } from '@bitgo/sdk-core';

import { Canton, CantonTransactionParams, Tcanton } from '../../src';
import { PreparedTransaction } from '../../resources/proto/preparedTransaction.js';
import { Value } from '../../src/lib/resourcesInterface';

const PARTICIPANT_PARTY = 'participant::1220bab6ef3eec37b1b3816099befe72b43bf6c1380077d6349254c41ffb7f7753bb';
const PARTICIPANT_SERVICE_CID = '00participantservicecid0001';
const ALLOW_LIST_CID = '00allowlistcid0001';
const CRED_CID_1 = '00credentialcid0001';
const CRED_CID_2 = '00credentialcid0002';
const CRED_CID_3 = '00credentialcid0003';
const PACKAGE_ID = '1111111111111111111111111111111111111111111111111111111111111111';
const ALLOW_LIST_MODULE = 'Dtc.Registry.App.V3.Service.Participant';
const ALLOW_LIST_ENTITY = 'ParticipantService';

interface AllowListFixtureOptions {
  kind?: 'exercise' | 'create';
  moduleName?: string;
  entityName?: string;
  choiceId?: string;
  contractId?: string;
  allowListCid?: string | null;
  credentialCids?: string[] | null;
}

function buildAllowListTxHex(options: AllowListFixtureOptions = {}): string {
  const {
    kind = 'exercise',
    moduleName = ALLOW_LIST_MODULE,
    entityName = ALLOW_LIST_ENTITY,
    choiceId = 'ParticipantService_AddWalletsToAllowList',
    contractId = PARTICIPANT_SERVICE_CID,
    allowListCid = ALLOW_LIST_CID,
    credentialCids = [CRED_CID_1],
  } = options;

  const fields: Array<{ label: string; value?: Value }> = [];
  if (allowListCid !== null) {
    fields.push({
      label: 'allowListCid',
      value: { sum: { oneofKind: 'contractId', contractId: allowListCid } },
    });
  }
  if (credentialCids !== null) {
    fields.push({
      label: 'credentialCids',
      value: {
        sum: {
          oneofKind: 'list',
          list: {
            elements: credentialCids.map((cid) => ({
              sum: { oneofKind: 'contractId' as const, contractId: cid },
            })),
          },
        },
      },
    });
  }

  const chosenValue: Value = {
    sum: {
      oneofKind: 'record',
      record: { fields },
    },
  };

  const templateId = { packageId: PACKAGE_ID, moduleName, entityName };
  const nodeType =
    kind === 'create'
      ? {
          oneofKind: 'create' as const,
          create: {
            lfVersion: '2.1',
            contractId,
            packageName: 'dtc-registry-app',
            templateId,
            argument: chosenValue,
            signatories: [PARTICIPANT_PARTY],
            stakeholders: [PARTICIPANT_PARTY],
          },
        }
      : {
          oneofKind: 'exercise' as const,
          exercise: {
            lfVersion: '2.1',
            contractId,
            packageName: 'dtc-registry-app',
            templateId,
            signatories: [PARTICIPANT_PARTY],
            stakeholders: [PARTICIPANT_PARTY],
            actingParties: [PARTICIPANT_PARTY],
            choiceId,
            chosenValue,
            consuming: false,
            children: [],
            choiceObservers: [],
            byKey: false,
          },
        };

  const prepared = PreparedTransaction.create({
    transaction: {
      version: '2.1',
      roots: ['0'],
      nodes: [
        {
          nodeId: '0',
          versionedNode: {
            oneofKind: 'v1',
            v1: { nodeType },
          },
        },
      ],
      nodeSeeds: [],
    },
    metadata: {
      submitterInfo: {
        actAs: [PARTICIPANT_PARTY],
        commandId: 'allow-list-cmd-1',
      },
      synchronizerId: 'sync::1220abcd',
      mediatorGroup: 0,
      transactionUuid: '00000000-0000-0000-0000-000000000001',
      preparationTime: BigInt(0),
      inputContracts: [],
      globalKeyMapping: [],
    },
  });

  const preparedTransaction = Buffer.from(PreparedTransaction.toBinary(prepared)).toString('base64');
  return Buffer.from(
    JSON.stringify({
      txType: 'CantonCommand',
      submissionId: 'allow-list-cmd-1',
      prepareCommandResponse: {
        preparedTransaction,
        preparedTransactionHash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        hashingSchemeVersion: 'HASHING_SCHEME_VERSION_V2',
      },
      partySignatures: { signatures: [] },
      deduplicationPeriod: { Empty: {} },
      hashingSchemeVersion: 'HASHING_SCHEME_VERSION_V2',
      minLedgerTime: { time: { Empty: {} } },
    })
  ).toString('base64');
}

describe('Canton participant allow-list intents:', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Canton;

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tcanton') as Canton;
  });

  describe('setCoinSpecificFieldsInIntent', function () {
    it('copies endInvestorPartyIds and optional allow-list hints onto the intent', function () {
      const intent: PopulatedIntent = { intentType: 'cantonParticipantAllowListAdd' };
      const params: PrebuildTransactionWithIntentOptions = {
        reqId: new RequestTracer(),
        intentType: 'cantonParticipantAllowListAdd',
        endInvestorPartyIds: ['investor-1::1220aaaa', 'investor-2::1220bbbb'],
        participantPartyId: PARTICIPANT_PARTY,
        participantServiceCid: PARTICIPANT_SERVICE_CID,
        allowListCid: ALLOW_LIST_CID,
        credentialCids: [CRED_CID_1, CRED_CID_2],
      };

      basecoin.setCoinSpecificFieldsInIntent(intent, params);

      assert.deepStrictEqual(intent.endInvestorPartyIds, ['investor-1::1220aaaa', 'investor-2::1220bbbb']);
      assert.strictEqual(intent.participantPartyId, PARTICIPANT_PARTY);
      assert.strictEqual(intent.participantServiceCid, PARTICIPANT_SERVICE_CID);
      assert.strictEqual(intent.allowListCid, ALLOW_LIST_CID);
      assert.deepStrictEqual(intent.credentialCids, [CRED_CID_1, CRED_CID_2]);
    });

    it('omits optional allow-list hints when not provided', function () {
      const intent: PopulatedIntent = { intentType: 'cantonParticipantAllowListRemove' };
      const params: PrebuildTransactionWithIntentOptions = {
        reqId: new RequestTracer(),
        intentType: 'cantonParticipantAllowListRemove',
        endInvestorPartyIds: ['investor-1::1220aaaa'],
      };

      basecoin.setCoinSpecificFieldsInIntent(intent, params);

      assert.deepStrictEqual(intent.endInvestorPartyIds, ['investor-1::1220aaaa']);
      assert.strictEqual('participantPartyId' in intent, false);
      assert.strictEqual('participantServiceCid' in intent, false);
      assert.strictEqual('allowListCid' in intent, false);
      assert.strictEqual('credentialCids' in intent, false);
    });
  });

  describe('verifyTransaction', function () {
    it('accepts a matching cantonParticipantAllowListAdd command without hints', async function () {
      const txHex = buildAllowListTxHex({ choiceId: 'ParticipantService_AddWalletsToAllowList' });
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonParticipantAllowListAdd',
          endInvestorPartyIds: ['investor-1::1220aaaa'],
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('accepts a matching cantonParticipantAllowListRemove command with matching hints', async function () {
      const txHex = buildAllowListTxHex({
        choiceId: 'ParticipantService_RemoveWalletsFromAllowList',
        credentialCids: [CRED_CID_1, CRED_CID_2],
      });
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonParticipantAllowListRemove',
          endInvestorPartyIds: ['investor-1::1220aaaa'],
          participantServiceCid: PARTICIPANT_SERVICE_CID,
          allowListCid: ALLOW_LIST_CID,
          credentialCids: [CRED_CID_1, CRED_CID_2],
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('accepts a prepared command whose credentialCids is a superset of caller hints', async function () {
      const txHex = buildAllowListTxHex({
        choiceId: 'ParticipantService_AddWalletsToAllowList',
        credentialCids: [CRED_CID_1, CRED_CID_2, CRED_CID_3],
      });
      const result = await basecoin.verifyTransaction({
        txPrebuild: { txHex },
        txParams: {
          type: 'cantonParticipantAllowListAdd',
          endInvestorPartyIds: ['investor-1::1220aaaa'],
          credentialCids: [CRED_CID_1, CRED_CID_3],
        } as CantonTransactionParams,
        wallet: {} as IWallet,
      });
      result.should.equal(true);
    });

    it('rejects a CreateCommand instead of ExerciseCommand', async function () {
      const txHex = buildAllowListTxHex({ kind: 'create' });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: { type: 'cantonParticipantAllowListAdd' } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/expected ExerciseCommand/);
    });

    it('rejects wrong template module or entity', async function () {
      const txHex = buildAllowListTxHex({
        moduleName: 'Dtc.Registry.App.V2.Service.Participant',
        entityName: 'ParticipantService',
      });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: { type: 'cantonParticipantAllowListAdd' } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/templateId mismatch/);
    });

    it('rejects wrong choice for the intent (remove choice on add intent and vice versa)', async function () {
      const removeTxHex = buildAllowListTxHex({ choiceId: 'ParticipantService_RemoveWalletsFromAllowList' });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex: removeTxHex },
          txParams: { type: 'cantonParticipantAllowListAdd' } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/choice mismatch/);

      const addTxHex = buildAllowListTxHex({ choiceId: 'ParticipantService_AddWalletsToAllowList' });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex: addTxHex },
          txParams: { type: 'cantonParticipantAllowListRemove' } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/choice mismatch/);
    });

    it('rejects missing or empty allowListCid in choiceArgument', async function () {
      for (const badAllowListCid of [null, '', '   ']) {
        const txHex = buildAllowListTxHex({ allowListCid: badAllowListCid });
        await basecoin
          .verifyTransaction({
            txPrebuild: { txHex },
            txParams: { type: 'cantonParticipantAllowListAdd' } as CantonTransactionParams,
            wallet: {} as IWallet,
          })
          .should.be.rejectedWith(/allowListCid must be a non-empty string/);
      }
    });

    it('rejects mismatched allowListCid hint', async function () {
      const txHex = buildAllowListTxHex({ allowListCid: '00tamperedallowlistcid' });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'cantonParticipantAllowListAdd',
            allowListCid: ALLOW_LIST_CID,
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/allowListCid mismatch/);
    });

    it('rejects mismatched participantServiceCid hint', async function () {
      const txHex = buildAllowListTxHex({
        choiceId: 'ParticipantService_RemoveWalletsFromAllowList',
        contractId: '00tamperedservicecid',
      });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'cantonParticipantAllowListRemove',
            participantServiceCid: PARTICIPANT_SERVICE_CID,
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/participantServiceCid mismatch/);
    });

    it('rejects empty, missing, blank, or duplicate credentialCids in choiceArgument', async function () {
      for (const badCredentialCids of [null, [], [''], ['   ']]) {
        const txHex = buildAllowListTxHex({ credentialCids: badCredentialCids });
        await basecoin
          .verifyTransaction({
            txPrebuild: { txHex },
            txParams: { type: 'cantonParticipantAllowListAdd' } as CantonTransactionParams,
            wallet: {} as IWallet,
          })
          .should.be.rejectedWith(/credentialCids must be a non-empty array/);
      }

      const dupTxHex = buildAllowListTxHex({ credentialCids: [CRED_CID_1, CRED_CID_1] });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex: dupTxHex },
          txParams: { type: 'cantonParticipantAllowListAdd' } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/credentialCids must contain unique strings/);
    });

    it('rejects when a caller-supplied credentialCid hint is missing from prepared credentialCids', async function () {
      const txHex = buildAllowListTxHex({
        choiceId: 'ParticipantService_RemoveWalletsFromAllowList',
        credentialCids: [CRED_CID_1],
      });
      await basecoin
        .verifyTransaction({
          txPrebuild: { txHex },
          txParams: {
            type: 'cantonParticipantAllowListRemove',
            credentialCids: [CRED_CID_1, CRED_CID_2],
          } as CantonTransactionParams,
          wallet: {} as IWallet,
        })
        .should.be.rejectedWith(/missing hinted credentialCid/);
    });
  });

  describe('Wallet.prebuildAndSignTransaction end-to-end verification', function () {
    const sandbox = sinon.createSandbox();
    let wallet: Wallet;
    let signTransaction: sinon.SinonStub;

    beforeEach(function () {
      wallet = new Wallet(bitgo, bitgo.coin('tcanton'), {
        id: 'wallet-id',
        coin: 'tcanton',
        coinSpecific: { rootAddress: PARTICIPANT_PARTY },
        keys: ['user-key', 'backup-key', 'bitgo-key'],
        multisigType: 'tss',
      });
      const walletPrototype = Wallet.prototype as unknown as { getKeychainsAndValidatePassphrase: () => unknown };
      sandbox
        .stub(walletPrototype, 'getKeychainsAndValidatePassphrase')
        .resolves([{ id: 'user-key' }, { id: 'backup-key' }, { id: 'bitgo-key' }]);
      const walletWithTss = wallet as unknown as { tssUtils: Record<string, unknown> };
      const tssUtils = walletWithTss.tssUtils;
      sandbox.stub(tssUtils, 'getTxRequest' as never).resolves({ state: 'pendingSignature' } as never);
      sandbox.stub(tssUtils, 'isPendingApprovalTxRequestFull' as never).returns(false as never);
      signTransaction = sandbox.stub(Wallet.prototype, 'signTransaction').resolves({ txRequestId: 'tx-request-id' });
    });

    afterEach(function () {
      sandbox.restore();
    });

    it('verifies a matching allow-list remove prebuild and proceeds to signing', async function () {
      await wallet.prebuildAndSignTransaction({
        type: 'cantonParticipantAllowListRemove',
        endInvestorPartyIds: ['investor-1::1220aaaa'],
        participantServiceCid: PARTICIPANT_SERVICE_CID,
        allowListCid: ALLOW_LIST_CID,
        credentialCids: [CRED_CID_1],
        walletPassphrase: 'passphrase',
        prebuildTx: {
          walletId: 'wallet-id',
          txRequestId: 'tx-request-id',
          txHex: buildAllowListTxHex({
            choiceId: 'ParticipantService_RemoveWalletsFromAllowList',
            credentialCids: [CRED_CID_1, CRED_CID_2],
          }),
        },
      } as never);
      sinon.assert.calledOnce(signTransaction);
    });

    it('blocks signing when the prebuilt allow-list choice is tampered', async function () {
      await wallet
        .prebuildAndSignTransaction({
          type: 'cantonParticipantAllowListRemove',
          endInvestorPartyIds: ['investor-1::1220aaaa'],
          walletPassphrase: 'passphrase',
          prebuildTx: {
            walletId: 'wallet-id',
            txRequestId: 'tx-request-id',
            txHex: buildAllowListTxHex({
              choiceId: 'ParticipantService_AddWalletsToAllowList',
            }),
          },
        } as never)
        .should.be.rejectedWith(/choice mismatch/);
      sinon.assert.notCalled(signTransaction);
    });
  });
});
