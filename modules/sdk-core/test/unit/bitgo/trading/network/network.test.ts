/**
 * @prettier
 */
import assert from 'assert';
import sinon from 'sinon';
import { TradingNetwork } from '../../../../../src';

describe('TradingNetwork', function () {
  const enterpriseId = 'enterprise-id';
  const walletId = 'wallet-id';
  const signature = 'signature';
  let mockBitGo: any;
  let mockWallet: any;
  let requestCalls: Array<{
    method: string;
    url: string;
    headers: Record<string, string>;
    query?: unknown;
    body: unknown;
  }>;
  let tradingNetwork: TradingNetwork;
  let tradingAccount: { signPayload: sinon.SinonStub };

  beforeEach(function () {
    requestCalls = [];
    tradingAccount = { signPayload: sinon.stub().resolves(signature) };
    mockWallet = {
      id: sinon.stub().returns(walletId),
      toTradingAccount: sinon.stub().returns(tradingAccount),
    };

    mockBitGo = {
      microservicesUrl: sinon.stub().callsFake((path: string) => `https://microservices.example${path}`),
    };

    for (const method of ['get', 'post', 'put']) {
      mockBitGo[method] = sinon.stub().callsFake((url: string) => {
        const call: (typeof requestCalls)[number] = {
          method,
          url,
          headers: {},
          body: undefined,
        };
        requestCalls.push(call);
        const request = {
          set: sinon.stub().callsFake((name: string, value: string) => {
            call.headers[name] = value;
            return request;
          }),
          query: sinon.stub().callsFake((query: unknown) => {
            call.query = query;
            return request;
          }),
          send: sinon.stub().callsFake((body: unknown) => {
            call.body = body;
            return request;
          }),
          result: sinon.stub().resolves({ ok: true }),
        };
        return request;
      });
    }

    tradingNetwork = new TradingNetwork(enterpriseId, mockWallet, mockBitGo);
  });

  it('uses enterprise-scoped URLs and headers for network reads', async function () {
    await tradingNetwork.getBalances({ pageNumber: 2 });
    await tradingNetwork.getSettlementById({ settlementId: 'settlement-id', currencies: ['btc'] });

    assert.deepStrictEqual(requestCalls, [
      {
        method: 'get',
        url: 'https://microservices.example/api/network/v1/enterprises/enterprise-id/clients/balances',
        headers: { 'enterprise-id': enterpriseId },
        query: { pageNumber: 2 },
        body: undefined,
      },
      {
        method: 'get',
        url: 'https://microservices.example/api/network/v1/enterprises/enterprise-id/clients/settlements/settlement-id',
        headers: { 'enterprise-id': enterpriseId },
        query: { currencies: ['btc'] },
        body: undefined,
      },
    ]);
  });

  it('sends network filters as query parameters and leaves GET bodies empty', async function () {
    await tradingNetwork.getPartners({ active: false });
    await tradingNetwork.getSupportedCurrencies({ partnerIds: ['a', 'b'] });
    await tradingNetwork.getConnections({ names: 'A & B' });
    await tradingNetwork.getConnectionById({ connectionId: 'connection-id' });
    await tradingNetwork.getAllocations({ pageSize: 10 });
    await tradingNetwork.getAllocationById({ allocationId: 'allocation-id' });
    await tradingNetwork.getSettlements({ pageNumber: 3 });
    await tradingNetwork.getSettlementTransfers({ currencies: ['btc', 'eth'] });
    await tradingNetwork.getBalances();

    assert.deepStrictEqual(
      requestCalls.map((call) => call.query),
      [
        { active: false },
        { partnerIds: ['a', 'b'] },
        { names: 'A & B' },
        undefined,
        { pageSize: 10 },
        undefined,
        { pageNumber: 3 },
        { currencies: ['btc', 'eth'] },
        {},
      ]
    );
    for (const call of requestCalls) {
      assert.strictEqual(call.method, 'get');
      assert.strictEqual(call.body, undefined);
    }
  });

  it('prepares a signed allocation with generated identifiers', async function () {
    const prepared = await tradingNetwork.prepareAllocation({
      connectionId: 'connection-id',
      amount: { currency: 'tbtc' as string, quantity: '100' },
      notes: 'test',
    });

    assert.strictEqual(prepared.connectionId, 'connection-id');
    assert.strictEqual(prepared.signature, signature);
    assert.match(prepared.clientExternalId, /^[0-9a-f-]{36}$/);
    assert.match(prepared.nonce, /^[0-9a-f]{64}$/);
    assert.strictEqual(
      prepared.payload,
      JSON.stringify({
        connectionId: 'connection-id',
        amount: { currency: 'tbtc', quantity: '100' },
        notes: 'test',
        clientExternalId: prepared.clientExternalId,
        nonce: prepared.nonce,
      })
    );
    tradingAccount.signPayload.calledOnce.should.be.true();
    tradingAccount.signPayload.firstCall.args[0].should.deepEqual({
      payload: prepared.payload,
      walletPassphrase: undefined,
    });
  });

  it('submits allocation and deallocation payloads to connection-scoped endpoints', async function () {
    const params = {
      connectionId: 'connection-id',
      payload: '{}',
      signature,
      amount: { currency: 'tbtc', quantity: '100' },
      clientExternalId: 'external-id',
      nonce: 'nonce',
    };

    await tradingNetwork.createAllocation(params);
    await tradingNetwork.createDeallocation(params);

    assert.deepStrictEqual(requestCalls, [
      {
        method: 'post',
        url: 'https://microservices.example/api/network/v1/enterprises/enterprise-id/clients/connections/connection-id/allocations',
        headers: { 'enterprise-id': enterpriseId },
        body: {
          payload: params.payload,
          signature: params.signature,
          amount: params.amount,
          clientExternalId: params.clientExternalId,
          nonce: params.nonce,
        },
      },
      {
        method: 'post',
        url: 'https://microservices.example/api/network/v1/enterprises/enterprise-id/clients/connections/connection-id/deallocations',
        headers: { 'enterprise-id': enterpriseId },
        body: {
          payload: params.payload,
          signature: params.signature,
          amount: params.amount,
          clientExternalId: params.clientExternalId,
          nonce: params.nonce,
        },
      },
    ]);
  });
});
