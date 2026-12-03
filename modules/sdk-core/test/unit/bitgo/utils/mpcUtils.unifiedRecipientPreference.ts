import assert from 'assert';
import * as sinon from 'sinon';
import { IBaseCoin, KeychainsTriplet } from '../../../../src/bitgo/baseCoin';
import { BitGoBase } from '../../../../src/bitgo/bitgoBase';
import { RequestTracer } from '../../../../src';
import { MpcUtils } from '../../../../src/bitgo/utils/mpcUtils';
import { PopulatedIntent, PrebuildTransactionWithIntentOptions } from '../../../../src/bitgo/utils/tss/baseTypes';

class TestMpcUtils extends MpcUtils {
  createKeychains(): Promise<KeychainsTriplet> {
    return Promise.reject(new Error('unused'));
  }
}

/**
 * The glue neither the wallet-level test nor the Zec hook test can see on its own:
 * setCoinSpecificFieldsInIntent mutates the base intent (mpcUtils.ts:535), and the generic
 * non-EVM tail — both the feeOptions return (:538) and the plain return (:549) — must
 * spread-preserve the coin-set field onto the returned intent. If either tail is ever rebuilt
 * without ...baseIntent, unifiedRecipientPreference silently vanishes from the /txrequests
 * body and Wallet Platform rejects dual-receiver Unified Address sends.
 *
 * The coin hook mirrors Zec.setCoinSpecificFieldsInIntent: copy the caller's preference when
 * one was set, leave the intent untouched otherwise.
 */
describe('populateIntent unifiedRecipientPreference (coin-hook field survival)', function () {
  const reqId = new RequestTracer();
  let coin: IBaseCoin;
  let mpcUtils: TestMpcUtils;

  beforeEach(function () {
    const mockBitgo = { getEnv: sinon.stub().returns('test') } as unknown as BitGoBase;
    coin = {
      getChain: () => 'tzec',
      getFamily: () => 'utxo',
      isEVM: () => false,
      supportsTss: () => true,
      setCoinSpecificFieldsInIntent: (intent: PopulatedIntent, params: PrebuildTransactionWithIntentOptions) => {
        if (params.unifiedRecipientPreference !== undefined) {
          intent.unifiedRecipientPreference = params.unifiedRecipientPreference;
        }
      },
    } as unknown as IBaseCoin;
    mpcUtils = new TestMpcUtils(mockBitgo, coin);
  });

  const paymentParams = (
    overrides: Partial<PrebuildTransactionWithIntentOptions> = {}
  ): PrebuildTransactionWithIntentOptions => ({
    reqId,
    intentType: 'payment',
    recipients: [{ address: 'utest1dualreceiverua', amount: '50000000' }],
    ...overrides,
  });

  it('preserves the coin-hook field through the plain tail (no feeOptions)', function () {
    const intent = mpcUtils.populateIntent(coin, paymentParams({ unifiedRecipientPreference: 'shielded' }));

    assert.strictEqual(intent.intentType, 'payment');
    assert.strictEqual(intent.unifiedRecipientPreference, 'shielded');
  });

  it('preserves the coin-hook field through the feeOptions tail', function () {
    const feeOptions = { feeType: 'base', formula: 'feeRate' } as const;
    const intent = mpcUtils.populateIntent(
      coin,
      paymentParams({ unifiedRecipientPreference: 'transparent', feeOptions })
    );

    assert.strictEqual(intent.feeOptions, feeOptions);
    assert.strictEqual(intent.unifiedRecipientPreference, 'transparent');
  });

  it('does not emit the field when the coin hook leaves it unset', function () {
    const intent = mpcUtils.populateIntent(coin, paymentParams());

    assert.strictEqual('unifiedRecipientPreference' in intent, false);
  });
});
