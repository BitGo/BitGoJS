import * as should from 'should';
import { BitGoAPI } from '@bitgo/sdk-api';
import {
  MpcUtils,
  RequestTracer,
  type KeychainsTriplet,
  type PopulatedIntent,
  type PrebuildTransactionWithIntentOptions,
} from '@bitgo/sdk-core';
import { Tsol } from '../../src';

class TestMpcUtils extends MpcUtils {
  createKeychains(): Promise<KeychainsTriplet> {
    return Promise.reject(new Error('unused'));
  }
}

describe('Sol.setCoinSpecificFieldsInIntent — enableToken configureAccount', function () {
  const bitgo = new BitGoAPI({ env: 'test' });
  bitgo.register('tsol', Tsol.createInstance);
  const sol = bitgo.coin('tsol');

  const intentParams: PrebuildTransactionWithIntentOptions = {
    reqId: new RequestTracer(),
    intentType: 'enableToken',
  };

  it('forwards configureAccount: true onto the intent', function () {
    const intent: PopulatedIntent = { intentType: 'enableToken' };
    sol.setCoinSpecificFieldsInIntent(intent, { ...intentParams, configureAccount: true });
    should.equal(intent.configureAccount, true);
  });

  it('forwards configureAccount: false explicitly (opt-out stays selectable)', function () {
    const intent: PopulatedIntent = { intentType: 'enableToken' };
    sol.setCoinSpecificFieldsInIntent(intent, { ...intentParams, configureAccount: false });
    should.equal(intent.configureAccount, false);
  });

  it('leaves the intent without a configureAccount key when the option is absent', function () {
    const intent: PopulatedIntent = { intentType: 'enableToken' };
    sol.setCoinSpecificFieldsInIntent(intent, intentParams);
    should.equal('configureAccount' in intent, false);
  });

  it('does not forward configureAccount onto a non-enableToken intent', function () {
    const intent: PopulatedIntent = { intentType: 'payment' };
    sol.setCoinSpecificFieldsInIntent(intent, { ...intentParams, intentType: 'payment', configureAccount: true });
    should.equal('configureAccount' in intent, false);
  });
});

describe('enableToken configureAccount — populated intent (Sol + sdk-core)', function () {
  const bitgo = new BitGoAPI({ env: 'test' });
  bitgo.register('tsol', Tsol.createInstance);
  const sol = bitgo.coin('tsol');
  const mpcUtils = new TestMpcUtils(bitgo, sol);

  const enableTokenParams: PrebuildTransactionWithIntentOptions = {
    reqId: new RequestTracer(),
    intentType: 'enableToken',
    recipients: [],
    enableTokens: [{ name: 'tsol:t22mint' }],
  };

  it('carries configureAccount: true into the populated intent', function () {
    const intent = mpcUtils.populateIntent(sol, { ...enableTokenParams, configureAccount: true });
    should.equal(intent.configureAccount, true);
  });

  it('carries configureAccount: false into the populated intent', function () {
    const intent = mpcUtils.populateIntent(sol, { ...enableTokenParams, configureAccount: false });
    should.equal(intent.configureAccount, false);
  });

  it('leaves configureAccount unset when the option is omitted (legacy lane unchanged)', function () {
    const intent = mpcUtils.populateIntent(sol, enableTokenParams);
    should.equal(intent.configureAccount, undefined);
  });
});
