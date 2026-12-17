import * as assert from 'assert';
import {
  BuildParams,
  buildParamKeys,
  AttestationPayload,
  SbtcWithdrawParams,
} from '../../../../src/bitgo/wallet/BuildParams';

describe('BuildParams', function () {
  it('enforces codec', function () {
    assert.deepStrictEqual(
      BuildParams.encode({
        addressType: 'p2sh',
        txFormat: 'psbt',
        isReplaceableByFee: true,
        recipients: [
          {
            amount: '10000',
            address: '2N9Ego9KidiZR8tMP82g6RaggQtcbR9zNzH',
          },
        ],
      } as any),
      {
        addressType: 'p2sh',
        txFormat: 'psbt',
        isReplaceableByFee: true,
        recipients: [
          {
            amount: '10000',
            address: '2N9Ego9KidiZR8tMP82g6RaggQtcbR9zNzH',
          },
        ],
      }
    );

    assert.deepStrictEqual(
      BuildParams.encode({
        rbfTxIds: ['tx1'],
      } as any),
      {
        rbfTxIds: ['tx1'],
      }
    );
  });

  it('should whitelist bridgingParams', function () {
    const bridgingParams = {
      sbtc: {
        amount: 100000,
        stacksRecipient: 'SP2J6ZY48GV1EZ5V2V5RB9MP66SW86PYKKNRV9EJ7',
        maxFee: 5000,
        lockTime: 144,
      },
    };
    assert.deepStrictEqual(
      BuildParams.encode({
        type: 'bridging',
        txFormat: 'psbt',
        recipients: [],
        bridgingParams,
      } as any),
      {
        type: 'bridging',
        txFormat: 'psbt',
        recipients: [],
        bridgingParams,
      }
    );
  });

  it('should whitelist the confidential transfer operation alongside the recipients', function () {
    const recipients = [{ address: 'recipient', amount: '1000', tokenName: 'tsol:cttest' }];
    assert.deepStrictEqual(
      BuildParams.encode({ type: 'confidentialTransfer', operation: 'transfer', recipients, unknownField: 'x' } as any),
      { type: 'confidentialTransfer', operation: 'transfer', recipients }
    );
  });

  it('should strip a top-level amount, which wallet.send() keeps next to the recipients', function () {
    const recipients = [{ address: 'recipient', amount: '1000' }];
    assert.deepStrictEqual(BuildParams.encode({ recipients, amount: '1000' } as any), { recipients });
  });

  it('should strip unknown params while keeping bridgingParams', function () {
    assert.deepStrictEqual(
      BuildParams.encode({
        bridgingParams: { sbtc: { amount: 50000, stacksRecipient: 'SP123', maxFee: 1000, lockTime: 100 } },
        unknownField: 'should be stripped',
      } as any),
      {
        bridgingParams: { sbtc: { amount: 50000, stacksRecipient: 'SP123', maxFee: 1000, lockTime: 100 } },
      }
    );
  });

  it('should whitelist attestation (WCN-539) while stripping unrelated unknown params', function () {
    const attestation = {
      signature: 'sig',
      credentialId: 'cred-id',
      clientDataJSON: 'client-data',
      authenticatorData: 'auth-data',
    };
    assert.deepStrictEqual(
      BuildParams.encode({
        recipients: [{ amount: '10000', address: '2N9Ego9KidiZR8tMP82g6RaggQtcbR9zNzH' }],
        attestation,
        unknownField: 'should be stripped',
      } as any),
      {
        recipients: [{ amount: '10000', address: '2N9Ego9KidiZR8tMP82g6RaggQtcbR9zNzH' }],
        attestation,
      }
    );
    assert.ok(buildParamKeys.includes('attestation'), 'buildParamKeys must include attestation');
  });

  it('should whitelist wrapParams while stripping unknown params', function () {
    const wrapParams = { tokenName: 'hteth:cusdt', amount: '1000000' };
    assert.deepStrictEqual(
      BuildParams.encode({
        type: 'wrapApprove',
        wrapParams,
        unknownField: 'should be stripped',
      } as any),
      {
        type: 'wrapApprove',
        wrapParams,
      }
    );
    assert.ok(buildParamKeys.includes('wrapParams'), 'buildParamKeys must include wrapParams');
  });

  it('should whitelist unwrapParams while stripping unknown params', function () {
    const unwrapParams = { tokenName: 'hteth:cusdt', amount: '1000000' };
    // unknownField is intentionally excess — the codec must strip it
    assert.deepStrictEqual(
      BuildParams.encode({
        type: 'unwrap',
        unwrapParams,
        unknownField: 'should be stripped',
      } as unknown as Parameters<typeof BuildParams.encode>[0]),
      {
        type: 'unwrap',
        unwrapParams,
      }
    );
    assert.ok(buildParamKeys.includes('unwrapParams'), 'buildParamKeys must include unwrapParams');
  });

  it('should whitelist lowThreshold while stripping unknown params', function () {
    // XLM accountConfig builds carry lowThreshold on /tx/build; without this key the client-side
    // pick in preBuildTransaction strips it before the platform can pin it to exactly 2.
    assert.deepStrictEqual(
      BuildParams.encode({
        type: 'accountConfig',
        lowThreshold: 2,
        unknownField: 'should be stripped',
      } as unknown as Parameters<typeof BuildParams.encode>[0]),
      {
        type: 'accountConfig',
        lowThreshold: 2,
      }
    );
    assert.ok(buildParamKeys.includes('lowThreshold'), 'buildParamKeys must include lowThreshold');
  });

  it('AttestationPayload codec requires all four fields', function () {
    const valid = {
      signature: 'sig',
      credentialId: 'cred-id',
      clientDataJSON: 'client-data',
      authenticatorData: 'auth-data',
    };
    assert.strictEqual(AttestationPayload.is(valid), true);
    assert.strictEqual(AttestationPayload.is({ ...valid, signature: undefined }), false);
  });

  it('SbtcWithdrawParams codec accepts partial string fields', function () {
    assert.strictEqual(SbtcWithdrawParams.is({ amount: '100000', btcAddress: 'mtbtcaddr', maxFee: '5000' }), true);
    assert.strictEqual(SbtcWithdrawParams.is({}), true);
    assert.strictEqual(SbtcWithdrawParams.is({ amount: 100000 }), false); // must be string, not number
  });
});
