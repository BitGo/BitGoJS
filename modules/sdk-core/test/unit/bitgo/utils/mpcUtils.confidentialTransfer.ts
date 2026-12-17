import assert from 'assert';
import * as sinon from 'sinon';
import { IBaseCoin, KeychainsTriplet } from '../../../../src/bitgo/baseCoin';
import { BitGoBase } from '../../../../src/bitgo/bitgoBase';
import { MpcUtils } from '../../../../src/bitgo/utils/mpcUtils';
import { RequestTracer } from '../../../../src';

class TestMpcUtils extends MpcUtils {
  createKeychains(): Promise<KeychainsTriplet> {
    return Promise.reject(new Error('unused'));
  }
}

/**
 * The Solana confidential-transfer intent takes an `operation`. A transfer is the usual sendMany shape: one
 * recipient carrying the token, the amount and the address. A shield and an unshield move the sender's own balance
 * and take no recipients: the token is `tokenName` and the amount is `amount`.
 * populateIntent turns that into the intent Wallet Platform accepts: the token, the operation, the amount and (for a
 * transfer only) the destination owner address at the top level, with no recipients. The client names three
 * operations; Wallet Platform names the same three differently:
 *  - transfer: confidential balance -> another owner's confidential balance (recipient is the destination)
 *  - shield:   own public balance -> own confidential balance (sent to Wallet Platform as deposit)
 *  - unshield: own confidential balance -> own public balance (sent to Wallet Platform as withdraw)
 * populateIntent must emit exactly that shape (the one accepted by POST /api/v2/wallet/{id}/txrequests on
 * staging) and reject anything it cannot express.
 */
describe('populateIntent confidentialTransfer', function () {
  const reqId = new RequestTracer();
  const recipient = {
    address: '5FHwkrdxntdK24hgQU8qgBjn35Y1zwhz1GZwCkP2UJnM',
    amount: '1500',
    tokenName: 'tsol:cttest',
  };
  let mpcUtils: TestMpcUtils;
  let solCoin: IBaseCoin;

  const coinOfFamily = (family: string): IBaseCoin =>
    ({
      getChain: () => 'tsol',
      getFamily: () => family,
      isEVM: () => false,
      supportsTss: () => true,
      setCoinSpecificFieldsInIntent: () => undefined,
    } as unknown as IBaseCoin);

  // A shield or an unshield names the token and the amount at the top level and has no recipients.
  const ownBalance = { recipients: undefined, tokenName: 'tsol:cttest', amount: '1500' };

  const populate = (overrides: Record<string, unknown> = {}, coin: IBaseCoin = solCoin) =>
    mpcUtils.populateIntent(coin, {
      reqId,
      intentType: 'confidentialTransfer',
      operation: 'transfer',
      recipients: [recipient],
      ...overrides,
    } as unknown as Parameters<TestMpcUtils['populateIntent']>[1]);

  beforeEach(function () {
    const mockBitgo = { getEnv: sinon.stub().returns('test') } as unknown as BitGoBase;
    solCoin = coinOfFamily('sol');
    mpcUtils = new TestMpcUtils(mockBitgo, solCoin);
  });

  afterEach(function () {
    sinon.restore();
  });

  it('emits a transfer with the token, operation, amount, destination and version at the top level', function () {
    assert.deepStrictEqual(JSON.parse(JSON.stringify(populate())), {
      intentType: 'confidentialTransfer',
      token: 'tsol:cttest',
      operation: 'transfer',
      amount: '1500',
      recipientAddress: recipient.address,
      version: 1,
    });
  });

  for (const [operation, walletPlatformOperation] of [
    ['shield', 'deposit'],
    ['unshield', 'withdraw'],
  ] as const) {
    it(`sends a ${operation} to Wallet Platform as a ${walletPlatformOperation}, with no destination`, function () {
      assert.deepStrictEqual(JSON.parse(JSON.stringify(populate({ operation, ...ownBalance }))), {
        intentType: 'confidentialTransfer',
        token: 'tsol:cttest',
        operation: walletPlatformOperation,
        amount: '1500',
        version: 1,
      });
    });

    it(`accepts a ${operation} with an empty recipients list`, function () {
      assert.strictEqual(populate({ operation, ...ownBalance, recipients: [] }).amount, '1500');
    });

    it(`rejects a ${operation} that names recipients`, function () {
      assert.throws(
        () => populate({ operation, ...ownBalance, recipients: [recipient] }),
        new RegExp(`recipients are not allowed for a ${operation} operation`)
      );
    });

    it(`requires the ${operation} tokenName`, function () {
      assert.throws(
        () => populate({ operation, ...ownBalance, tokenName: undefined }),
        /the 'tokenName' is required for a .* operation/
      );
    });

    for (const amount of [undefined, '', '0', '-5', '1.5', 1500]) {
      it(`rejects ${operation} amount = ${JSON.stringify(amount)}`, function () {
        assert.throws(
          () => populate({ operation, ...ownBalance, amount }),
          /the 'amount' must be a positive integer string/
        );
      });
    }
  }

  // Wallet Platform still names its operations deposit and withdraw, but clients use shield and unshield.
  for (const operation of ['deposit', 'withdraw', 'applyPendingBalance', 'TRANSFER', '', undefined, 5]) {
    it(`rejects operation = ${JSON.stringify(operation)}`, function () {
      assert.throws(
        () => populate({ operation }),
        /'operation' must be one of transfer, shield, unshield for confidentialTransfer intent/
      );
    });
  }

  it('carries sequenceId and comment when given', function () {
    const intent = populate({ sequenceId: 'seq-1', comment: 'pay invoice' });

    assert.strictEqual(intent.sequenceId, 'seq-1');
    assert.strictEqual(intent.comment, 'pay invoice');
  });

  it('takes the token from the top-level tokenName when the recipient has none', function () {
    const { tokenName, ...withoutToken } = recipient;
    assert.strictEqual(populate({ recipients: [withoutToken], tokenName }).token, 'tsol:cttest');
  });

  it('is only supported for the sol coin family', function () {
    assert.throws(
      () => populate({}, coinOfFamily('eth')),
      /'confidentialTransfer' intent is only supported for the sol coin family/
    );
  });

  it('requires exactly one recipient', function () {
    assert.throws(
      () => populate({ recipients: undefined }),
      /exactly one recipient is required for a transfer operation of confidentialTransfer intent, got 0/
    );
    assert.throws(
      () => populate({ recipients: [] }),
      /exactly one recipient is required for a transfer operation of confidentialTransfer intent, got 0/
    );
    assert.throws(
      () => populate({ recipients: [recipient, { ...recipient, address: 'another' }] }),
      /exactly one recipient is required for a transfer operation of confidentialTransfer intent, got 2/
    );
  });

  for (const [field, value, message] of [
    ['tokenName', '', /the 'tokenName' is required for a transfer operation/],
    ['tokenName', undefined, /the 'tokenName' is required for a transfer operation/],
    ['address', '', /the recipient 'address' is required/],
    ['amount', '0', /the 'amount' must be a positive integer string for a transfer operation/],
    ['amount', '-5', /the 'amount' must be a positive integer string for a transfer operation/],
    ['amount', '1.5', /the 'amount' must be a positive integer string for a transfer operation/],
    ['amount', '', /the 'amount' must be a positive integer string for a transfer operation/],
    ['amount', 1500, /the 'amount' must be a positive integer string for a transfer operation/],
  ] as const) {
    it(`rejects transfer recipient ${field} = ${JSON.stringify(value)}`, function () {
      assert.throws(() => populate({ recipients: [{ ...recipient, [field]: value }] }), message);
    });
  }
});
