import assert from 'assert';
import * as sinon from 'sinon';
import { IBaseCoin, KeychainsTriplet } from '../../../../src/bitgo/baseCoin';
import { BitGoBase } from '../../../../src/bitgo/bitgoBase';
import { MpcUtils } from '../../../../src/bitgo/utils/mpcUtils';
import { PrebuildTransactionWithIntentOptions } from '../../../../src/bitgo/utils/tss/baseTypes';
import { RequestTracer } from '../../../../src';

class TestMpcUtils extends MpcUtils {
  createKeychains(): Promise<KeychainsTriplet> {
    return Promise.reject(new Error('unused'));
  }
}

describe('populateIntent customTx (sui)', function () {
  const reqId = new RequestTracer();
  let mpcUtils: TestMpcUtils;
  let suiCoin: IBaseCoin;
  let setCoinSpecificFieldsStub: sinon.SinonStub;

  beforeEach(function () {
    const mockBitgo = { getEnv: sinon.stub().returns('test') } as unknown as BitGoBase;
    setCoinSpecificFieldsStub = sinon.stub();
    suiCoin = {
      getChain: () => 'tsui',
      getFamily: () => 'sui',
      isEVM: () => false,
      supportsTss: () => true,
      setCoinSpecificFieldsInIntent: setCoinSpecificFieldsStub,
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, suiCoin);
  });

  afterEach(function () {
    sinon.restore();
  });

  it('accepts a Sui customTx intent with rawTx and passes rawTx to the coin', function () {
    const params: PrebuildTransactionWithIntentOptions = {
      reqId,
      intentType: 'customTx',
      rawTx: 'AAACAAgBAQ==',
      recipients: [],
    };
    assert.doesNotThrow(() => mpcUtils.populateIntent(suiCoin, params));
    assert.strictEqual(setCoinSpecificFieldsStub.firstCall.args[1].rawTx, 'AAACAAgBAQ==');
  });

  it('rejects a Sui customTx intent when rawTx is missing or empty', function () {
    for (const rawTx of [undefined, '']) {
      assert.throws(
        () =>
          mpcUtils.populateIntent(suiCoin, {
            reqId,
            intentType: 'customTx',
            rawTx,
            recipients: [],
          }),
        /'rawTx' is a required parameter for customTx intent/
      );
    }
  });
});
