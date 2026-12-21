import * as assert from 'assert';
import * as sinon from 'sinon';
import { BitGoBase, IBaseCoin, Wallet } from '../../../../src';
import { ApiResponseError } from '../../../../src/bitgo/errors';
import BaseTssUtils from '../../../../src/bitgo/utils/tss/baseTSSUtils';
import type { PopulatedIntent, PrebuildTransactionWithIntentOptions } from '../../../../src/bitgo/utils/tss/baseTypes';

const ERC3643_CONTEXT = {
  version: 1,
  category: 'chain_restriction',
  reason: 'recipient_not_verified',
  retryable: false,
  token: 'hteth:erc3643',
  chain: 'hteth',
  sourceAddress: '0x1111111111111111111111111111111111111111',
  recipientIndices: [1],
  observation: {
    snapshot: 'available',
    checkedAt: '2026-12-18T00:00:00.000Z',
    chain: 'hteth',
    network: 'testnet',
    token: 'hteth:erc3643',
    block: { number: 123, hash: '0x' + 'ab'.repeat(32) },
  },
};

class TestBaseTssUtils extends BaseTssUtils<Buffer> {
  override populateIntent(_baseCoin: IBaseCoin, _params: PrebuildTransactionWithIntentOptions): PopulatedIntent {
    return { intentType: 'payment' };
  }
}

function resultContext(error: ApiResponseError): unknown {
  const result: unknown = error.result;
  if (result && typeof result === 'object' && 'context' in result) {
    return result.context;
  }
  return undefined;
}

function serverError(): ApiResponseError {
  const body = {
    name: 'Invalid',
    error: 'ERC-3643 recipient is not verified',
    context: { erc3643: ERC3643_CONTEXT },
  };
  return new ApiResponseError(body.error, 400, body, false, false, 'req-id');
}

function makePostChain(error: ApiResponseError): sinon.SinonStub {
  const result = sinon.stub().rejects(error);
  const send = sinon.stub().returns({ result });
  const query = sinon.stub().returns({ send });
  return sinon.stub().returns({ query, send });
}

function assertPreservesError(expected: ApiResponseError): (err: unknown) => boolean {
  return (err: unknown) => {
    assert.strictEqual(err, expected);
    assert.ok(err instanceof ApiResponseError);
    assert.deepStrictEqual(resultContext(err), { erc3643: ERC3643_CONTEXT });
    return true;
  };
}

describe('ERC-3643 prebuild error context pass-through', function () {
  afterEach(function () {
    sinon.restore();
  });

  it('preserves typed context on non-TSS wallet.prebuildTransaction HTTP errors', async function () {
    const error = serverError();
    const post = makePostChain(error);
    const mockBitGo = {
      post,
      setRequestTracer: sinon.stub(),
      url: (path: string, version: number) => `https://bitgo.test/api/v${version}${path}`,
    } as unknown as BitGoBase;
    const mockBaseCoin = {
      url: (path: string) => `/api/v2/eth${path}`,
      preprocessBuildParams: (params: unknown) => params,
      getExtraPrebuildParams: sinon.stub().resolves({}),
      getLatestBlockHeight: undefined,
      supportsTss: sinon.stub().returns(false),
    } as unknown as IBaseCoin;
    const wallet = new Wallet(mockBitGo, mockBaseCoin, {
      id: 'test-wallet-id',
      coin: 'eth',
      keys: ['user-key', 'backup-key', 'bitgo-key'],
    });

    await assert.rejects(
      () =>
        wallet.prebuildTransaction({
          type: 'transfer',
          recipients: [{ address: '0x1111111111111111111111111111111111111111', amount: '1' }],
        }),
      assertPreservesError(error)
    );
  });

  it('preserves typed context through TSS prebuildTxWithIntent HTTP .result() errors', async function () {
    const error = serverError();
    const post = makePostChain(error);
    const mockBitGo = {
      post,
      url: (path: string, version: number) => `https://bitgo.test/api/v${version}${path}`,
      setRequestTracer: sinon.stub(),
    } as unknown as BitGoBase;
    const mockBaseCoin = {} as IBaseCoin;
    const mockWallet = { id: () => 'test-wallet-id' };
    const utils = new TestBaseTssUtils(mockBitGo, mockBaseCoin, mockWallet as never);

    await assert.rejects(
      () =>
        utils.prebuildTxWithIntent(
          {
            reqId: 'req-id' as never,
            intentType: 'transfer',
            recipients: [
              { address: { address: '0x1111111111111111111111111111111111111111' }, amount: { value: '1' } },
            ],
          } as never,
          'lite'
        ),
      assertPreservesError(error)
    );
  });

  it('preserves typed context when prebuildTransaction routes TSS requests through tssUtils', async function () {
    const error = serverError();
    const mockBitGo = {
      post: sinon.stub(),
      get: sinon.stub(),
      del: sinon.stub(),
      url: (path: string, version: number) => `https://bitgo.test/api/v${version}${path}`,
      setRequestTracer: sinon.stub(),
    } as unknown as BitGoBase;
    const mockBaseCoin = {
      getFamily: sinon.stub().returns('utxo'),
      getChain: sinon.stub().returns('hteth'),
      getMPCAlgorithm: sinon.stub().returns(undefined),
      supportsTss: sinon.stub().returns(true),
    } as unknown as IBaseCoin;
    const wallet = new Wallet(mockBitGo, mockBaseCoin, {
      id: 'test-wallet-id',
      coin: 'hteth',
      type: 'hot',
      keys: ['user-key', 'backup-key', 'bitgo-key'],
      enterprise: 'test-enterprise-id',
      multisigType: 'tss',
    });
    const prebuildTxWithIntent = sinon.stub().rejects(error);
    Object.defineProperty(wallet, 'tssUtils', { value: { prebuildTxWithIntent } });

    await assert.rejects(
      () =>
        wallet.prebuildTransaction({
          type: 'transfer',
          recipients: [{ address: '0x1111111111111111111111111111111111111111', amount: '1' }],
        }),
      assertPreservesError(error)
    );
    sinon.assert.calledOnce(prebuildTxWithIntent);
  });

  const intentCases: Array<{ type: string; params: Record<string, unknown> }> = [
    { type: 'transfer', params: {} },
    { type: 'transfertoken', params: { recipients: [] } },
    { type: 'enabletoken', params: { recipients: [] } },
    {
      type: 'acceleration',
      params: { lowFeeTxid: '0xabc', receiveAddress: '0x1111111111111111111111111111111111111111' },
    },
    { type: 'fillNonce', params: { nonce: 1, receiveAddress: '0x1111111111111111111111111111111111111111' } },
    { type: 'tokenApproval', params: { tokenName: 'hteth:erc3643' } },
    { type: 'wrap', params: { wrapParams: { tokenName: 'hteth:erc3643', amount: '1' } } },
    { type: 'unwrap', params: { unwrapParams: { tokenName: 'hteth:erc3643', amount: '1' } } },
    { type: 'confidentialTransfer', params: { recipients: [], tokenName: 'hteth:erc3643' } },
    { type: 'createAccount', params: { recipients: [] } },
  ];

  for (const { type, params } of intentCases) {
    it(`preserves typed context for TSS prebuild ${type} intent errors`, async function () {
      const error = serverError();
      const mockBitGo = {
        post: sinon.stub(),
        get: sinon.stub(),
        del: sinon.stub(),
        url: (path: string, version: number) => `https://bitgo.test/api/v${version}${path}`,
        setRequestTracer: sinon.stub(),
      } as unknown as BitGoBase;
      const mockBaseCoin = {
        getFamily: sinon.stub().returns('utxo'),
        getChain: sinon.stub().returns('hteth'),
        getMPCAlgorithm: sinon.stub().returns(undefined),
        supportsTss: sinon.stub().returns(true),
      } as unknown as IBaseCoin;
      const wallet = new Wallet(mockBitGo, mockBaseCoin, {
        id: 'test-wallet-id',
        coin: 'hteth',
        type: 'hot',
        keys: ['user-key', 'backup-key', 'bitgo-key'],
        enterprise: 'test-enterprise-id',
        multisigType: 'tss',
      });
      const prebuildTxWithIntent = sinon.stub().rejects(error);
      Object.defineProperty(wallet, 'tssUtils', { value: { prebuildTxWithIntent } });

      await assert.rejects(() => wallet.prebuildTransaction({ type, ...params } as never), assertPreservesError(error));
      sinon.assert.calledOnce(prebuildTxWithIntent);
    });
  }
});
