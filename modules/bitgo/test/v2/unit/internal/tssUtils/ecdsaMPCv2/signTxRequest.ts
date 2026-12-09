import * as assert from 'assert';
import * as sinon from 'sinon';
import { Hash } from 'crypto';
import {
  BaseCoin,
  BitgoGPGPublicKey,
  common,
  ECDSAUtils,
  RequestTracer,
  SignatureShareRecord,
  SignatureShareType,
  TssTxRecipientSource,
  TxRequest,
  Wallet,
} from '@bitgo/sdk-core';
import { DklsDsg, DklsTypes, DklsComms } from '@bitgo/sdk-lib-mpc';
import * as fs from 'fs';
import { getRoute } from '../common';
import {
  MPCv2SignatureShareRound1Output,
  MPCv2SignatureShareRound1Input,
  MPCv2SignatureShareRound2Input,
  MPCv2SignatureShareRound2Output,
  MPCv2SignatureShareRound3Input,
  MPCv2PartyFromStringOrNumber,
} from '@bitgo/public-types';
import * as openpgp from 'openpgp';
import nock = require('nock');
import { TestableBG, TestBitGo } from '@bitgo/sdk-test';
import { BitGo } from '../../../../../../src';
const createKeccakHash = require('keccak');

interface SignatureShareApiBody {
  signatureShares: SignatureShareRecord[];
  signerGpgPublicKey: string;
  attestation?: unknown;
}

describe('signTxRequest:', function () {
  let tssUtils: ECDSAUtils.EcdsaMPCv2Utils;
  let wallet: Wallet;
  let bitgo: TestableBG & BitGo;
  let baseCoin: BaseCoin;
  let bitgoGpgKey: openpgp.SerializedKeyPair<string>;
  const coinName = 'hteth';

  const attestation = {
    signature: 'test-signature',
    credentialId: 'test-credential',
    clientDataJSON: 'test-client-data',
    authenticatorData: 'test-authenticator-data',
  };
  const reqId = new RequestTracer();
  const txRequestId = 'randomTxReqId';
  const signableHex = 'e27aecaea559fbedc9ae8a22b0ab6654c2d686403c2aeb434b302545c94eed3b';
  const txRequest: TxRequest = {
    txRequestId,
    enterpriseId: '4517abfb-f567-4b7a-9f91-407509d29403',
    transactions: [
      {
        unsignedTx: {
          serializedTxHex: 'TOO MANY SECRETS',
          signableHex,
          derivationPath: 'm/0', // Needs this when key derivation is supported
        },
        state: 'pendingSignature',
        signatureShares: [],
      },
    ],
    unsignedTxs: [],
    date: new Date().toISOString(),
    intent: {
      intentType: 'payment',
    },
    latest: true,
    state: 'pendingUserSignature',
    walletType: 'hot',
    walletId: 'walletId',
    policiesChecked: true,
    version: 1,
    userId: 'userId',
    apiVersion: 'full',
  };

  const txRequestForMessageSigning: TxRequest = {
    txRequestId,
    enterpriseId: '4517abfb-f567-4b7a-9f91-407509d29403',
    messages: [
      {
        messageRaw: 'TOO MANY SECRETS',
        derivationPath: 'm/0',
        state: 'pendingSignature',
        signatureShares: [],
      },
    ],
    unsignedTxs: [],
    date: new Date().toISOString(),
    intent: {
      intentType: 'payment',
    },
    latest: true,
    state: 'pendingUserSignature',
    walletType: 'hot',
    walletId: 'walletId',
    policiesChecked: true,
    version: 1,
    userId: 'userId',
    apiVersion: 'full',
  };

  const vector = {
    party1: 0,
    party2: 2,
    party3: 1,
  };
  // To generate the fixtures, run DKG as in the dklsDkg.ts tests and save the resulting party.getKeyShare in a file by doing fs.writeSync(party.getKeyShare()).
  const shareFiles = [
    `${__dirname}/fixtures/userShare`,
    `${__dirname}/fixtures/backupShare`,
    `${__dirname}/fixtures/bitgoShare`,
  ];

  let bitgoParty: DklsDsg.Dsg;

  before(async () => {
    bitgo = TestBitGo.decorate(BitGo, { env: 'mock' });
    bitgo.initializeTestVars();
    const bgUrl = common.Environments[bitgo.getEnv()].uri;
    bitgoGpgKey = await openpgp.generateKey({
      userIDs: [
        {
          name: 'bitgo',
        },
      ],
      curve: 'secp256k1',
      config: {
        rejectCurves: new Set(),
      },
    });
    const constants = {
      mpc: {
        bitgoPublicKey: bitgoGpgKey.publicKey,
        bitgoMPCv2PublicKey: bitgoGpgKey.publicKey,
      },
    };
    nock(bgUrl).get('/api/v1/client/constants').times(20).reply(200, { ttl: 3600, constants });

    baseCoin = bitgo.coin(coinName);

    let hashFn: Hash;
    try {
      hashFn = baseCoin.getHashFunction();
    } catch (err) {
      hashFn = createKeccakHash('keccak256') as Hash;
    }
    const hashBuffer = hashFn.update(Buffer.from(signableHex, 'hex')).digest();

    // Nock out both the user and bitgo side responses to create valid signatures
    bitgoParty = new DklsDsg.Dsg(
      fs.readFileSync(shareFiles[vector.party2]),
      vector.party2,
      txRequest.transactions![0].unsignedTx.derivationPath,
      hashBuffer
    );
    // // Round 1 ////
    const walletData = {
      id: txRequest.walletId,
      enterprise: txRequest.enterpriseId,
      coin: coinName,
      coinSpecific: {},
      multisigType: 'tss',
      multisigTypeVersion: 'MPCv2',
    };
    wallet = new Wallet(bitgo, baseCoin, walletData);
    tssUtils = new ECDSAUtils.EcdsaMPCv2Utils(bitgo, baseCoin, wallet);
  });

  beforeEach(async function () {
    await nockGetBitgoPublicKeyBasedOnFeatureFlags(coinName, txRequest.enterpriseId!, bitgoGpgKey);
  });

  after(function () {
    nock.cleanAll();
  });

  afterEach(function () {
    bitgoParty.endSession();
    nock.cleanAll();
    sinon.restore();
  });

  it('successfully signs a txRequest with user key for a dkls hot wallet with WP', async function () {
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundThree(txRequest),
      await nockSendTxRequest(txRequest),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    const userPrvBase64 = Buffer.from(userShare).toString('base64');
    await tssUtils.signTxRequest({
      txRequest,
      prv: userPrvBase64,
      reqId,
    });
    nockPromises[0].isDone().should.be.true();
    nockPromises[1].isDone().should.be.true();
    nockPromises[2].isDone().should.be.true();
  });

  describe('invalid prv', function () {
    beforeEach(function () {
      sinon.stub(baseCoin, 'verifyTransaction').resolves(true);
    });

    it('rejects a reduced key card share with an actionable error', async function () {
      const prv = DklsTypes.reduceDklsKeyShare(fs.readFileSync(shareFiles[vector.party1])).toString('base64');
      await tssUtils.signTxRequest({ txRequest, prv, reqId }).should.be.rejectedWith(/reduced MPCv2 key card share/);
    });

    it('rejects an encrypted key envelope with an actionable error', async function () {
      const userPrvBase64 = fs.readFileSync(shareFiles[vector.party1]).toString('base64');
      const prv = await bitgo.encrypt({ input: userPrvBase64, password: 'test-passphrase', encryptionVersion: 2 });
      await tssUtils.signTxRequest({ txRequest, prv, reqId }).should.be.rejectedWith(/encrypted key envelope/);
    });

    it('keeps the party-index error for a backup share used as user', async function () {
      const prv = fs.readFileSync(shareFiles[vector.party3]).toString('base64');
      await tssUtils
        .signTxRequest({ txRequest, prv, reqId })
        .should.be.rejectedWith(/Party index: 0 does not match key share partyId: 1/);
    });

    it('keeps the original error for undecodable prv', async function () {
      const prv = Buffer.from('not a key share').toString('base64');
      await tssUtils.signTxRequest({ txRequest, prv, reqId }).should.be.rejectedWith(/CBOR decode/);
    });

    it('rejects a reduced key card share in createOfflineRound1Share', async function () {
      const prv = DklsTypes.reduceDklsKeyShare(fs.readFileSync(shareFiles[vector.party1])).toString('base64');
      await tssUtils
        .createOfflineRound1Share({ txRequest, prv, walletPassphrase: 'test' })
        .should.be.rejectedWith(/reduced MPCv2 key card share/);
    });
  });

  it('sends attestation only with the first MPCv2 signature submission', async function () {
    sinon.stub(baseCoin, 'verifyTransaction').resolves(true);
    const requestBodies: Record<string, unknown>[] = [];
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey, 0, requestBodies),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey, 0, 0, requestBodies),
      await nockTxRequestResponseSignatureShareRoundThree(txRequest, requestBodies),
      await nockSendTxRequest(txRequest),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    await tssUtils.signTxRequest({
      txRequest,
      prv: Buffer.from(userShare).toString('base64'),
      reqId,
      recipientSource: TssTxRecipientSource.Explicit,
      txParams: { recipients: [{ address: '0x0000000000000000000000000000000000000001', amount: '1' }] },
      attestation,
    });
    requestBodies.should.have.length(3);
    assert.deepStrictEqual(requestBodies[0].attestation, attestation);
    requestBodies.slice(1).forEach((body) => body.should.not.have.property('attestation'));
  });

  it('omits attestation from every MPCv2 signature submission when absent', async function () {
    sinon.stub(baseCoin, 'verifyTransaction').resolves(true);
    const requestBodies: Record<string, unknown>[] = [];
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey, 0, requestBodies),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey, 0, 0, requestBodies),
      await nockTxRequestResponseSignatureShareRoundThree(txRequest, requestBodies),
      await nockSendTxRequest(txRequest),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    await tssUtils.signTxRequest({
      txRequest,
      prv: Buffer.from(userShare).toString('base64'),
      reqId,
      recipientSource: TssTxRecipientSource.Explicit,
      txParams: { recipients: [{ address: '0x0000000000000000000000000000000000000001', amount: '1' }] },
    });

    requestBodies.should.have.length(3);
    requestBodies.forEach((body) => body.should.not.have.property('attestation'));
  });

  it('successfully signs when recipientSource is explicit and txParams.recipients is non-empty', async function () {
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundThree(txRequest),
      await nockSendTxRequest(txRequest),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    const userPrvBase64 = Buffer.from(userShare).toString('base64');
    await tssUtils.signTxRequest({
      txRequest,
      prv: userPrvBase64,
      reqId,
      recipientSource: TssTxRecipientSource.Explicit,
      txParams: {
        recipients: [{ address: '0x0000000000000000000000000000000000000001', amount: '1' }],
      },
    });
    nockPromises[0].isDone().should.be.true();
    nockPromises[1].isDone().should.be.true();
    nockPromises[2].isDone().should.be.true();
  });

  it('rejects when recipientSource is explicit and txParams.recipients is empty', async function () {
    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    const userPrvBase64 = Buffer.from(userShare).toString('base64');
    // Cast bypasses the compile-time non-empty recipients constraint to exercise the runtime guard.
    await tssUtils
      .signTxRequest({
        txRequest,
        prv: userPrvBase64,
        reqId,
        recipientSource: TssTxRecipientSource.Explicit,
        txParams: { recipients: [] },
      } as any)
      .should.be.rejectedWith('recipientSource "explicit" requires txParams.recipients with at least one recipient.');
  });

  it('successfully signs a txRequest with backup key for a dkls hot wallet with WP', async function () {
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey, 1),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey, 1),
      await nockTxRequestResponseSignatureShareRoundThree(txRequest),
      await nockSendTxRequest(txRequest),
    ];
    await Promise.all(nockPromises);

    const backupShare = fs.readFileSync(shareFiles[vector.party3]);
    const backupPrvBase64 = Buffer.from(backupShare).toString('base64');
    await tssUtils.signTxRequest({
      txRequest,
      prv: backupPrvBase64,
      mpcv2PartyId: 1,
      reqId,
    });
    nockPromises[0].isDone().should.be.true();
    nockPromises[1].isDone().should.be.true();
    nockPromises[2].isDone().should.be.true();
  });

  it('successfully signs a txRequest with a message for a dkls hot wallet with WP', async function () {
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequestForMessageSigning, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequestForMessageSigning, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundThree(txRequestForMessageSigning),
      await nockSendTxRequest(txRequestForMessageSigning),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    const userPrvBase64 = Buffer.from(userShare).toString('base64');
    await tssUtils.signTxRequest({
      txRequest,
      prv: userPrvBase64,
      reqId,
    });
    nockPromises[0].isDone().should.be.true();
    nockPromises[1].isDone().should.be.true();
    nockPromises[2].isDone().should.be.true();
  });

  it('successfully signs a txRequest for a dkls hot wallet after receiving multiple 429 errors', async function () {
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey, 0, 3),
      await nockTxRequestResponseSignatureShareRoundThree(txRequest),
      await nockSendTxRequest(txRequest),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    const userPrvBase64 = Buffer.from(userShare).toString('base64');
    await tssUtils.signTxRequest({
      txRequest,
      prv: userPrvBase64,
      reqId,
    });
    nockPromises[0].isDone().should.be.true();
    nockPromises[1].isDone().should.be.true();
    nockPromises[2].isDone().should.be.true();
  });

  describe('v2 encryption (offline rounds with adata)', function () {
    it('e2e: 3-round offline signing with v2 encrypted keys preserves adata context binding', async function () {
      const walletPassphrase = 'testpassphrase';
      const userShare = fs.readFileSync(shareFiles[vector.party1]);
      const userPrvBase64 = Buffer.from(userShare).toString('base64');

      const encryptedPrv = await bitgo.encrypt({
        input: userPrvBase64,
        password: walletPassphrase,
        encryptionVersion: 2,
      });
      JSON.parse(encryptedPrv).v.should.equal(2);

      const round1Result = await tssUtils.createOfflineRound1Share({
        txRequest,
        prv: userPrvBase64,
        walletPassphrase,
        encryptedPrv,
      });

      const r1SessionEnvelope = JSON.parse(round1Result.encryptedRound1Session);
      r1SessionEnvelope.v.should.equal(2);
      r1SessionEnvelope.should.have.property('adata');
      r1SessionEnvelope.should.have.property('hkdfSalt');
      r1SessionEnvelope.adata.should.containEql('DKLS23_SIGNING_ROUND1_STATE');

      const r1GpgEnvelope = JSON.parse(round1Result.encryptedUserGpgPrvKey);
      r1GpgEnvelope.v.should.equal(2);
      r1GpgEnvelope.should.have.property('adata');
      r1GpgEnvelope.adata.should.containEql('DKLS23_SIGNING_USER_GPG_KEY');

      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey);
      const transactions = getRoute('ecdsa');
      const round1TxRequestResponse = await bitgo
        .post(bitgo.url(`/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/sign`, 2))
        .send({
          signatureShares: [round1Result.signatureShareRound1],
          signerGpgPublicKey: round1Result.userGpgPubKey,
        })
        .result();

      const round1TxReq: TxRequest = {
        ...txRequest,
        transactions: [
          {
            ...txRequest.transactions![0],
            signatureShares: round1TxRequestResponse.transactions[0].signatureShares,
          },
        ],
      };

      const round2Result = await tssUtils.createOfflineRound2Share({
        txRequest: round1TxReq,
        prv: userPrvBase64,
        walletPassphrase,
        bitgoPublicGpgKey: bitgoGpgKey.publicKey,
        encryptedUserGpgPrvKey: round1Result.encryptedUserGpgPrvKey,
        encryptedRound1Session: round1Result.encryptedRound1Session,
      });

      const r2Envelope = JSON.parse(round2Result.encryptedRound2Session);
      r2Envelope.v.should.equal(2);
      r2Envelope.should.have.property('adata');
      r2Envelope.adata.should.containEql('DKLS23_SIGNING_ROUND2_STATE');

      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey);
      const round2TxRequestResponse = await bitgo
        .post(bitgo.url(`/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/sign`, 2))
        .send({
          signatureShares: [round2Result.signatureShareRound2],
          signerGpgPublicKey: round1Result.userGpgPubKey,
        })
        .result();

      const round2TxReq: TxRequest = {
        ...txRequest,
        transactions: [
          {
            ...txRequest.transactions![0],
            signatureShares: round2TxRequestResponse.transactions[0].signatureShares,
          },
        ],
      };

      const round3Result = await tssUtils.createOfflineRound3Share({
        txRequest: round2TxReq,
        prv: userPrvBase64,
        walletPassphrase,
        bitgoPublicGpgKey: bitgoGpgKey.publicKey,
        encryptedUserGpgPrvKey: round1Result.encryptedUserGpgPrvKey,
        encryptedRound2Session: round2Result.encryptedRound2Session,
      });

      round3Result.should.have.property('signatureShareRound3');
    });

    it('validateAdata accepts v2 envelopes with matching adata and domain separator', async function () {
      const adata = 'txhash:m/0/1';
      const domainSep = 'DKLS23_SIGNING_ROUND1_STATE';
      const ct = await bitgo.encrypt({
        input: 'test-data',
        password: 'testpass',
        encryptionVersion: 2,
        adata: `${domainSep}:${adata}`,
      });

      (tssUtils as any).validateAdata(adata, ct, domainSep);
    });

    it('validateAdata rejects v2 envelopes with mismatched adata', async function () {
      const domainSep = 'DKLS23_SIGNING_ROUND1_STATE';
      const ct = await bitgo.encrypt({
        input: 'test-data',
        password: 'testpass',
        encryptionVersion: 2,
        adata: `${domainSep}:context-A`,
      });

      (() => (tssUtils as any).validateAdata('context-B', ct, domainSep)).should.throw(/Adata does not match/);
    });
  });

  it('fails to signs a txRequest for a dkls hot wallet after receiving over 3 429 errors', async function () {
    const nockPromises = [
      await nockTxRequestResponseSignatureShareRoundOne(bitgoParty, txRequest, bitgoGpgKey),
      await nockTxRequestResponseSignatureShareRoundTwo(bitgoParty, txRequest, bitgoGpgKey, 0, 4),
    ];
    await Promise.all(nockPromises);

    const userShare = fs.readFileSync(shareFiles[vector.party1]);
    const userPrvBase64 = Buffer.from(userShare).toString('base64');
    await tssUtils
      .signTxRequest({
        txRequest,
        prv: userPrvBase64,
        reqId,
      })
      .should.be.rejectedWith('Too many requests, slow down!');
    nockPromises[0].isDone().should.be.true();
    nockPromises[1].isDone().should.be.false();
  });
});

export function getBitGoPartyGpgKeyPrv(key: openpgp.SerializedKeyPair<string>): DklsTypes.PartyGpgKey {
  return {
    partyId: 2,
    gpgKey: key.privateKey,
  };
}

export function getUserPartyGpgKeyPublic(userPubKey: string, partyId: 0 | 1 = 0): DklsTypes.PartyGpgKey {
  return {
    partyId: partyId,
    gpgKey: userPubKey,
  };
}

async function nockTxRequestResponseSignatureShareRoundOne(
  bitgoSession: DklsDsg.Dsg,
  txRequest: TxRequest,
  bitgoGpgKey: openpgp.SerializedKeyPair<string>,
  partyId: 0 | 1 = 0,
  requestBodies?: Record<string, unknown>[]
): Promise<nock.Scope> {
  const transactions = getRoute('ecdsa');
  return nock('https://bitgo.fakeurl')
    .persist(true)
    .post(
      `/api/v2/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/sign`,
      (body) => (JSON.parse(body.signatureShares[0].share) as MPCv2SignatureShareRound1Input).type === 'round1Input'
    )
    .times(1)
    .reply(200, async (uri, body: SignatureShareApiBody) => {
      requestBodies?.push(body as unknown as Record<string, unknown>);
      // Do the actual signing on BitGo's side based on User's messages
      const signatureShare = JSON.parse(body.signatureShares[0].share) as MPCv2SignatureShareRound1Input;
      const deserializedMessages = DklsTypes.deserializeMessages({
        p2pMessages: [],
        broadcastMessages: [
          {
            from: signatureShare.data.msg1.from,
            payload: signatureShare.data.msg1.message,
          },
        ],
      });
      if (signatureShare.type === 'round1Input') {
        const bitgoToUserRound1BroadcastMsg = await bitgoSession.init();

        const bitgoToUserRound2Msg = bitgoSession.handleIncomingMessages({
          p2pMessages: [],
          broadcastMessages: deserializedMessages.broadcastMessages,
        });
        const serializedBitGoToUserRound1And2Msgs = DklsTypes.serializeMessages({
          p2pMessages: bitgoToUserRound2Msg.p2pMessages,
          broadcastMessages: [bitgoToUserRound1BroadcastMsg],
        });

        const authEncMessages = await DklsComms.encryptAndAuthOutgoingMessages(
          serializedBitGoToUserRound1And2Msgs,
          [getUserPartyGpgKeyPublic(body.signerGpgPublicKey, partyId)],
          [getBitGoPartyGpgKeyPrv(bitgoGpgKey)]
        );

        const bitgoToUserSignatureShare: MPCv2SignatureShareRound1Output = {
          type: 'round1Output',
          data: {
            msg1: {
              from: authEncMessages.broadcastMessages[0].from as MPCv2PartyFromStringOrNumber,
              signature: authEncMessages.broadcastMessages[0].payload.signature,
              message: authEncMessages.broadcastMessages[0].payload.message,
            },
            msg2: {
              from: authEncMessages.p2pMessages[0].from as MPCv2PartyFromStringOrNumber,
              to: authEncMessages.p2pMessages[0].to as MPCv2PartyFromStringOrNumber,
              encryptedMessage: authEncMessages.p2pMessages[0].payload.encryptedMessage,
              signature: authEncMessages.p2pMessages[0].payload.signature,
            },
          },
        };
        return {
          txRequestId: txRequest.txRequestId,
          transactions: [
            {
              signatureShares: [
                {
                  from: SignatureShareType.BITGO,
                  to: partyId === 0 ? SignatureShareType.USER : SignatureShareType.BACKUP,
                  share: JSON.stringify(bitgoToUserSignatureShare),
                },
              ],
            },
          ],
        };
      }
    });
}

async function nockTxRequestResponseSignatureShareRoundTwo(
  bitgoSession: DklsDsg.Dsg,
  txRequest: TxRequest,
  bitgoGpgKey: openpgp.SerializedKeyPair<string>,
  partyId: 0 | 1 = 0,
  rateLimitErrorCount = 0,
  requestBodies?: Record<string, unknown>[]
): Promise<nock.Scope> {
  const transactions = getRoute('ecdsa');
  const scope = nock('https://bitgo.fakeurl');

  if (rateLimitErrorCount > 0) {
    scope
      .post(
        `/api/v2/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/sign`,
        (body) => (JSON.parse(body.signatureShares[0].share) as MPCv2SignatureShareRound2Input).type === 'round2Input'
      )
      .times(rateLimitErrorCount)
      .reply(429, {
        error: 'Too many requests, slow down!',
        name: 'TooManyRequests',
        requestId: 'cm5qx01lh0013b2ek2sxl4w00',
        context: {},
      });
  }
  return scope
    .post(
      `/api/v2/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/sign`,
      (body) => (JSON.parse(body.signatureShares[0].share) as MPCv2SignatureShareRound2Input).type === 'round2Input'
    )
    .times(1)
    .reply(200, async (uri, body: SignatureShareApiBody) => {
      requestBodies?.push(body as unknown as Record<string, unknown>);
      // Do the actual signing on BitGo's side based on User's messages
      const parsedSignatureShare = JSON.parse(body.signatureShares[0].share) as MPCv2SignatureShareRound2Input;
      const serializedMessages = await DklsComms.decryptAndVerifyIncomingMessages(
        {
          p2pMessages: [
            {
              from: parsedSignatureShare.data.msg2.from,
              to: parsedSignatureShare.data.msg2.to,
              payload: {
                encryptedMessage: parsedSignatureShare.data.msg2.encryptedMessage,
                signature: parsedSignatureShare.data.msg2.signature,
              },
            },
            {
              from: parsedSignatureShare.data.msg3.from,
              to: parsedSignatureShare.data.msg3.to,
              payload: {
                encryptedMessage: parsedSignatureShare.data.msg3.encryptedMessage,
                signature: parsedSignatureShare.data.msg3.signature,
              },
            },
          ],
          broadcastMessages: [],
        },
        [getUserPartyGpgKeyPublic(body.signerGpgPublicKey, partyId)],
        [getBitGoPartyGpgKeyPrv(bitgoGpgKey)]
      );
      const deserializedMessages = DklsTypes.deserializeMessages({
        p2pMessages: [serializedMessages.p2pMessages[0]],
        broadcastMessages: [],
      });
      if (parsedSignatureShare.type === 'round2Input') {
        const bitgoToUserRound3Msg = bitgoSession.handleIncomingMessages(deserializedMessages);
        const serializedBitGoToUserRound3Msgs = DklsTypes.serializeMessages(bitgoToUserRound3Msg);

        const authEncMessages = await DklsComms.encryptAndAuthOutgoingMessages(
          serializedBitGoToUserRound3Msgs,
          [getUserPartyGpgKeyPublic(body.signerGpgPublicKey, partyId)],
          [getBitGoPartyGpgKeyPrv(bitgoGpgKey)]
        );

        const bitgoToUserSignatureShare: MPCv2SignatureShareRound2Output = {
          type: 'round2Output',
          data: {
            msg3: {
              from: authEncMessages.p2pMessages[0].from as MPCv2PartyFromStringOrNumber,
              to: authEncMessages.p2pMessages[0].to as MPCv2PartyFromStringOrNumber,
              encryptedMessage: authEncMessages.p2pMessages[0].payload.encryptedMessage,
              signature: authEncMessages.p2pMessages[0].payload.signature,
            },
          },
        };
        return {
          txRequestId: txRequest.txRequestId,
          transactions: [
            {
              signatureShares: [
                {
                  from: partyId === 0 ? SignatureShareType.USER : SignatureShareType.BACKUP,
                  to: SignatureShareType.BITGO,
                  share: 'some old share we dont care about',
                },
                {
                  from: SignatureShareType.BITGO,
                  to: partyId === 0 ? SignatureShareType.USER : SignatureShareType.BACKUP,
                  share: JSON.stringify(bitgoToUserSignatureShare),
                },
              ],
            },
          ],
        };
      }
    });
}

async function nockTxRequestResponseSignatureShareRoundThree(
  txRequest: TxRequest,
  requestBodies?: Record<string, unknown>[]
): Promise<nock.Scope> {
  const transactions = getRoute('ecdsa');
  return nock('https://bitgo.fakeurl')
    .post(
      `/api/v2/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/sign`,
      (body: SignatureShareApiBody) =>
        (JSON.parse(body.signatureShares[0].share) as MPCv2SignatureShareRound3Input).type === 'round3Input'
    )
    .times(1)
    .reply(200, async (_uri, body: SignatureShareApiBody) => {
      requestBodies?.push(body as unknown as Record<string, unknown>);
      return {
        txRequestId: txRequest.txRequestId,
      };
    });
}

async function nockSendTxRequest(txRequest: TxRequest): Promise<nock.Scope> {
  const transactions = getRoute('ecdsa');
  return nock('https://bitgo.fakeurl')
    .post(`/api/v2/wallet/${txRequest.walletId}/txrequests/${txRequest.txRequestId + transactions}/send`)
    .times(1)
    .reply(200, {
      txRequestId: txRequest.txRequestId,
    });
}

async function nockGetBitgoPublicKeyBasedOnFeatureFlags(
  coin: string,
  enterpriseId: string,
  bitgoGpgKeyPair: openpgp.SerializedKeyPair<string>
): Promise<BitgoGPGPublicKey> {
  const bitgoGPGPublicKeyResponse: BitgoGPGPublicKey = {
    name: 'irrelevant',
    publicKey: bitgoGpgKeyPair.publicKey,
    mpcv2PublicKey: bitgoGpgKeyPair.publicKey,
    enterpriseId,
  };
  nock('https://bitgo.fakeurl')
    .get(`/api/v2/${coin}/tss/pubkey`)
    .times(4)
    .query({ enterpriseId })
    .reply(200, bitgoGPGPublicKeyResponse);
  return bitgoGPGPublicKeyResponse;
}
