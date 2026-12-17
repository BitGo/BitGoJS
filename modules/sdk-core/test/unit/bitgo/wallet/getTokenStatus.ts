import * as assert from 'assert';
import * as sinon from 'sinon';
import 'should';
import { Wallet } from '../../../../src';
import { ApiResponseError } from '../../../../src/bitgo/errors';

describe('Wallet - getTokenStatus', function () {
  let wallet: Wallet;
  let mockBitGo: any;
  let mockBaseCoin: any;
  let queryStub: sinon.SinonStub;
  let resultStub: sinon.SinonStub;
  let getStub: sinon.SinonStub;

  beforeEach(function () {
    resultStub = sinon.stub().resolves({
      walletId: 'test-wallet-id',
      chain: 'hteth',
      network: 'testnet',
      token: 'hteth:erc3643',
      contractAddress: '0x2222222222222222222222222222222222222222',
      baseAddress: '0x1111111111111111111111111111111111111111',
      selectedAddress: { id: null, address: '0x1111111111111111111111111111111111111111', kind: 'base' },
      mode: 'live',
      verification: { status: 'verified' },
      restrictions: {
        paused: { status: 'available', value: false },
        frozen: { status: 'available', value: false },
        balance: { status: 'available', value: '90071992547409931' },
        frozenTokens: { status: 'available', value: '0' },
        freeBalance: { status: 'available', value: '90071992547409931' },
      },
      observation: {
        snapshot: 'available',
        checkedAt: '2026-11-29T00:00:00.000Z',
        chain: 'hteth',
        network: 'testnet',
        token: 'hteth:erc3643',
        block: { number: 123, hash: `0x${'ab'.repeat(32)}` },
      },
    });
    queryStub = sinon.stub().returns({ result: resultStub });
    getStub = sinon.stub().returns({ query: queryStub });
    mockBitGo = { get: getStub };
    mockBaseCoin = {
      url: sinon.stub().callsFake((suffix: string) => `/api/v2/hteth${suffix}`),
      supportsTss: sinon.stub().returns(false),
    };
    wallet = new Wallet(mockBitGo, mockBaseCoin, {
      id: 'test-wallet-id',
      keys: ['user-key', 'backup-key', 'bitgo-key'],
    } as any);
  });

  afterEach(function () {
    sinon.restore();
  });

  it('encodes the token path and optional query parameters', async function () {
    const response = await wallet.getTokenStatus({
      token: 'hteth:erc3643',
      addressId: 'addr-id',
      includeFlush: true,
      mode: 'operational',
    });
    response.should.have.property('mode');
    sinon.assert.calledOnce(getStub);
    sinon.assert.calledWithExactly(getStub, '/api/v2/hteth/wallet/test-wallet-id/token/hteth%3Aerc3643/status');
    sinon.assert.calledOnce(queryStub);
    sinon.assert.calledWithExactly(queryStub, {
      addressId: 'addr-id',
      includeFlush: true,
      mode: 'operational',
    });
    sinon.assert.calledOnce(resultStub);
  });

  it('sends includeFlush false explicitly and omits mode when not supplied', async function () {
    await wallet.getTokenStatus({ token: 'hteth:erc3643', includeFlush: false });
    sinon.assert.calledOnce(queryStub);
    sinon.assert.calledWithExactly(queryStub, { includeFlush: false });
    sinon.assert.calledOnce(resultStub);
  });

  it('omits absent optional parameters and defaults to no query keys', async function () {
    await wallet.getTokenStatus({ token: 'hteth:erc3643' });
    sinon.assert.calledOnce(queryStub);
    sinon.assert.calledWithExactly(queryStub, {});
  });

  it('preserves exact decimal strings returned by WP', async function () {
    const response = await wallet.getTokenStatus({ token: 'hteth:erc3643' });
    if (response.mode !== 'live') {
      throw new Error('expected live mode');
    }
    response.restrictions.balance.status.should.equal('available');
    if (response.restrictions.balance.status === 'available') {
      response.restrictions.balance.value.should.equal('90071992547409931');
    }
  });

  it('validates token, addressId, includeFlush and mode without sending a request', async function () {
    await assert.rejects(() => wallet.getTokenStatus({ token: '' }), /token must be/);
    await assert.rejects(() => wallet.getTokenStatus({ token: undefined as any }), /token must be/);
    await assert.rejects(() => wallet.getTokenStatus({ token: 123 as any }), /token must be/);
    await assert.rejects(() => wallet.getTokenStatus({ token: 'hteth:erc3643', addressId: '' }), /addressId must be/);
    await assert.rejects(
      () => wallet.getTokenStatus({ token: 'hteth:erc3643', addressId: 123 as any }),
      /addressId must be/
    );
    await assert.rejects(
      () => wallet.getTokenStatus({ token: 'hteth:erc3643', includeFlush: 'yes' as any }),
      /includeFlush must be/
    );
    await assert.rejects(
      () => wallet.getTokenStatus({ token: 'hteth:erc3643', mode: 'preview' as any }),
      /mode must be/
    );
    sinon.assert.notCalled(getStub);
  });

  it('preserves typed API error context on failure', async function () {
    const errorBody = {
      error: 'ERC-3643 operation is not enabled',
      requestId: 'req-id',
      name: 'ApiError',
      context: {
        erc3643: {
          version: 1,
          category: 'admission',
          reason: 'feature_disabled',
          retryable: false,
          token: 'hteth:erc3643',
          chain: 'hteth',
        },
      },
    };
    resultStub.rejects(new ApiResponseError(errorBody.error, 400, errorBody, false, false, 'req-id'));
    await assert.rejects(
      () => wallet.getTokenStatus({ token: 'hteth:erc3643' }),
      (err: unknown) => {
        assert.ok(err instanceof ApiResponseError);
        assert.equal((err.result as typeof errorBody).context.erc3643.reason, 'feature_disabled');
        return true;
      }
    );
  });
});
