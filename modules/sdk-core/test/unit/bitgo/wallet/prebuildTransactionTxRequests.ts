import assert from 'assert';
import sinon from 'sinon';
import { BitGoBase, IBaseCoin, RequestTracer, Wallet } from '../../../../src';
import type { PrebuildTransactionWithIntentOptions } from '../../../../src/bitgo/utils/tss/baseTypes';

/**
 * prebuildTransaction on a TSS wallet routes to prebuildTransactionTxRequests, whose
 * case 'transfer' builds the /wallet/:id/txrequests payment intent from an explicit
 * field list. unifiedRecipientPreference (ZEC dual-receiver Unified Address
 * disambiguation) must survive that list into prebuildTxWithIntent's params — Wallet
 * Platform rejects a dual-receiver UA intent without it.
 */
describe('prebuildTransactionTxRequests transfer intent threading', function () {
  type BitGoHttpMock = {
    post: sinon.SinonStub;
    get: sinon.SinonStub;
    del: sinon.SinonStub;
    url: (path: string, version: number) => string;
    microservicesUrl: sinon.SinonStub;
    setRequestTracer: (reqId: unknown) => void;
  };

  let mockBitGo: BitGoHttpMock;

  function buildTssWallet(): Wallet {
    const mockBaseCoin = {
      getFamily: sinon.stub().returns('utxo'),
      getChain: sinon.stub().returns('zec'),
      // undefined lands the constructor's tssUtils switch on its default arm; each test
      // injects a prebuildTxWithIntent stub below.
      getMPCAlgorithm: sinon.stub().returns(undefined),
      supportsTss: sinon.stub().returns(true),
    };
    // Structural mocks: only the surfaces the prebuild path touches are real.
    return new Wallet(mockBitGo as unknown as BitGoBase, mockBaseCoin as unknown as IBaseCoin, {
      id: 'test-wallet-id',
      coin: 'zec',
      type: 'hot',
      keys: ['user-key', 'backup-key', 'bitgo-key'],
      enterprise: 'test-enterprise-id',
      multisigType: 'tss',
    });
  }

  /** Records the intent params wallet.ts hands to prebuildTxWithIntent. */
  function stubPrebuildTxWithIntent(wallet: Wallet): PrebuildTransactionWithIntentOptions[] {
    const calls: PrebuildTransactionWithIntentOptions[] = [];
    const prebuildTxWithIntent = async (
      params: PrebuildTransactionWithIntentOptions
    ): Promise<Record<string, unknown>> => {
      calls.push(params);
      return {
        apiVersion: 'lite',
        txRequestId: 'txr-1',
        unsignedTxs: [{ serializedTxHex: 'deadbeef', feeInfo: {} }],
      };
    };
    // Runtime injection through the private readonly field, matching the neighbor
    // test/unit/bitgo/utils/tss/baseTSSUtils.ts idiom: the constructor's algorithm
    // switch cannot build a Redpallas utils from a mock coin, and the unit under test
    // is the explicit intent field list in prebuildTransactionTxRequests.
    Object.defineProperty(wallet, 'tssUtils', { value: { prebuildTxWithIntent } });
    return calls;
  }

  beforeEach(function () {
    mockBitGo = {
      post: sinon.stub(),
      get: sinon.stub(),
      del: sinon.stub(),
      url: (path: string, version: number) => `https://bitgo.com/api/v${version}${path}`,
      microservicesUrl: sinon.stub(),
      setRequestTracer: sinon.stub(),
    };
  });

  afterEach(function () {
    sinon.restore();
  });

  it("threads the caller's unifiedRecipientPreference into the payment intent params", async function () {
    const wallet = buildTssWallet();
    const calls = stubPrebuildTxWithIntent(wallet);

    await wallet.prebuildTransaction({
      type: 'transfer',
      recipients: [{ address: 'utest1dualreceiverua', amount: '50000000' }],
      unifiedRecipientPreference: 'shielded',
    });

    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].intentType, 'payment');
    assert.strictEqual(calls[0].unifiedRecipientPreference, 'shielded');
  });

  it('passes an unset preference through as an explicit undefined key', async function () {
    const wallet = buildTssWallet();
    const calls = stubPrebuildTxWithIntent(wallet);
    const reqId = new RequestTracer();

    await wallet.prebuildTransaction({
      reqId,
      type: 'transfer',
      recipients: [{ address: 'utest1dualreceiverua', amount: '50000000' }],
    });

    // The exact object case 'transfer' hands to prebuildTxWithIntent. deepStrictEqual
    // distinguishes an explicit undefined key from a missing one, so this pins that the
    // threading cannot silently drop unifiedRecipientPreference from the field list.
    assert.deepStrictEqual(calls[0], {
      reqId,
      intentType: 'payment',
      sequenceId: undefined,
      comment: undefined,
      recipients: [{ address: 'utest1dualreceiverua', amount: '50000000' }],
      unifiedRecipientPreference: undefined,
      memo: undefined,
      nonce: undefined,
      feeOptions: undefined,
      feeToken: undefined,
      custodianTransactionId: undefined,
      version: undefined,
      unspents: undefined,
      senderAddress: undefined,
      isTestTransaction: undefined,
      isWalletConnectTx: undefined,
      videoApprovers: undefined,
    });
  });

  it("threads the caller's rawTx into the customTx intent params and whitelists it in buildParams", async function () {
    const wallet = buildTssWallet();
    const calls = stubPrebuildTxWithIntent(wallet);
    const rawTx = 'AAACAAgBAQ==';

    const prebuild = await wallet.prebuildTransaction({
      type: 'customTx',
      rawTx,
      sequenceId: 'hbtc:mint-notify:order-1',
      comment: 'Hashi mint',
    });

    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].intentType, 'customTx');
    assert.strictEqual(calls[0].rawTx, rawTx);
    assert.strictEqual(calls[0].sequenceId, 'hbtc:mint-notify:order-1');
    assert.ok(typeof prebuild === 'object' && prebuild !== null && 'buildParams' in prebuild);
    assert.strictEqual(prebuild.buildParams?.rawTx, rawTx);
  });

  for (const intentType of ['cantonParticipantAllowListAdd', 'cantonParticipantAllowListRemove'] as const) {
    it(`threads ${intentType} fields into prebuildTxWithIntent and preserves hints in buildParams`, async function () {
      const wallet = buildTssWallet();
      const calls = stubPrebuildTxWithIntent(wallet);
      const reqId = new RequestTracer();

      const prebuild = await wallet.prebuildTransaction({
        reqId,
        type: intentType,
        endInvestorPartyIds: ['investor-1::1220aaaa', 'investor-2::1220bbbb'],
        participantPartyId: 'participant::1220cccc',
        participantServiceCid: '00servicecid',
        allowListCid: '00allowlistcid',
        credentialCids: ['00cred1'],
        comment: 'allow-list update',
        sequenceId: 'seq-allow-list-1',
      });

      assert.strictEqual(calls.length, 1);
      assert.deepStrictEqual(calls[0], {
        reqId,
        intentType,
        endInvestorPartyIds: ['investor-1::1220aaaa', 'investor-2::1220bbbb'],
        participantPartyId: 'participant::1220cccc',
        participantServiceCid: '00servicecid',
        allowListCid: '00allowlistcid',
        credentialCids: ['00cred1'],
        comment: 'allow-list update',
        sequenceId: 'seq-allow-list-1',
      });
      assert.ok(typeof prebuild === 'object' && prebuild !== null && 'buildParams' in prebuild);
      assert.deepStrictEqual(prebuild.buildParams?.endInvestorPartyIds, [
        'investor-1::1220aaaa',
        'investor-2::1220bbbb',
      ]);
      assert.strictEqual(prebuild.buildParams?.participantServiceCid, '00servicecid');
      assert.strictEqual(prebuild.buildParams?.allowListCid, '00allowlistcid');
      assert.deepStrictEqual(prebuild.buildParams?.credentialCids, ['00cred1']);
    });

    it(`rejects ${intentType} when endInvestorPartyIds is missing or empty`, async function () {
      const wallet = buildTssWallet();
      stubPrebuildTxWithIntent(wallet);

      await assert.rejects(
        () => wallet.prebuildTransaction({ type: intentType }),
        new RegExp(`endInvestorPartyIds is required for ${intentType} intent`)
      );
      await assert.rejects(
        () => wallet.prebuildTransaction({ type: intentType, endInvestorPartyIds: [] }),
        new RegExp(`endInvestorPartyIds is required for ${intentType} intent`)
      );
    });
  }
});
