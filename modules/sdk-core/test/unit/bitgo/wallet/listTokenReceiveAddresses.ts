import * as assert from 'assert';
import * as sinon from 'sinon';
import 'should';
import { Wallet } from '../../../../src';

describe('Wallet - listTokenReceiveAddresses', function () {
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
      base: {
        selection: { kind: 'base' },
        addressId: null,
        address: '0x1111111111111111111111111111111111111111',
        addressKind: 'base',
      },
      candidates: [],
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

  it('GETs the encoded token addresses route with limit and prevId', async function () {
    const response = await wallet.listTokenReceiveAddresses({
      token: 'hteth:erc3643',
      limit: 20,
      prevId: 'cursor-id',
    });
    sinon.assert.calledOnce(getStub);
    sinon.assert.calledWithExactly(getStub, '/api/v2/hteth/wallet/test-wallet-id/token/hteth%3Aerc3643/addresses');
    sinon.assert.calledOnce(queryStub);
    sinon.assert.calledWithExactly(queryStub, { limit: 20, prevId: 'cursor-id' });
    sinon.assert.calledOnce(resultStub);
    assert.equal(response.walletId, 'test-wallet-id');
    assert.equal(response.base.addressId, null);
    assert.deepEqual(response.candidates, []);
  });

  it('omits optional paging parameters', async function () {
    await wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643' });
    sinon.assert.calledOnce(queryStub);
    sinon.assert.calledWithExactly(queryStub, {});
  });

  it('validates token, limit bounds and prevId without sending a request', async function () {
    await assert.rejects(() => wallet.listTokenReceiveAddresses({ token: '' }), /token must be/);
    await assert.rejects(() => wallet.listTokenReceiveAddresses({ token: undefined as any }), /token must be/);
    await assert.rejects(() => wallet.listTokenReceiveAddresses({ token: 123 as any }), /token must be/);
    await assert.rejects(() => wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643', limit: 0 }), /limit must be/);
    await assert.rejects(
      () => wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643', limit: 51 }),
      /limit must be/
    );
    await assert.rejects(
      () => wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643', limit: 1.5 }),
      /limit must be/
    );
    await assert.rejects(
      () => wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643', limit: '20' as any }),
      /limit must be/
    );
    await assert.rejects(
      () => wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643', prevId: '' }),
      /prevId must be/
    );
    await assert.rejects(
      () => wallet.listTokenReceiveAddresses({ token: 'hteth:erc3643', prevId: 123 as any }),
      /prevId must be/
    );
    sinon.assert.notCalled(getStub);
  });
});
