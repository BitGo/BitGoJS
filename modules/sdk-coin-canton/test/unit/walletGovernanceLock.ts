import 'should';
import * as sinon from 'sinon';

import { BitGoAPI } from '@bitgo/sdk-api';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { Wallet } from '@bitgo/sdk-core';

import { Canton, Tcanton } from '../../src';
import { CIP_0127_LOCK_MANAGER_PARTY } from '../../src/lib/governanceLock';
import { SENDER, SV_SUBJECT, txHexWith } from './builder/governanceLockTestUtils';

/**
 * Drives the real Wallet.prebuildAndSignTransaction: the local verification right after the prebuild receives the
 * caller's params (type and lock params) but not the persisted txRequest intent.
 */
describe('CIP-0127 Wallet.prebuildAndSignTransaction', function () {
  let bitgo: TestBitGoAPI;
  let wallet: Wallet;
  let signTransaction: sinon.SinonStub;
  const sandbox = sinon.createSandbox();

  // The intent amount is Canton base units (10,000 CC); the prebuilt ledger transfer carries the CC decimal.
  const lockParams = { lockKind: 'sv-lock', lockSubject: SV_SUBJECT, amount: '100000000000000' };
  const prebuildTx = (amountCc = '10000') => ({
    walletId: 'wallet-id',
    txRequestId: 'tx-request-id',
    txHex: txHexWith({
      sender: SENDER,
      receiver: CIP_0127_LOCK_MANAGER_PARTY,
      amount: amountCc,
      memo: `cip-127/memo:request=create-lock&lock-kind=sv-lock&lock-subject=${SV_SUBJECT}`,
    }),
  });

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('canton', Canton.createInstance);
    bitgo.safeRegister('tcanton', Tcanton.createInstance);
    bitgo.initializeTestVars();
  });

  beforeEach(function () {
    wallet = new Wallet(bitgo, bitgo.coin('tcanton'), {
      id: 'wallet-id',
      coin: 'tcanton',
      coinSpecific: { rootAddress: SENDER },
      keys: ['user-key', 'backup-key', 'bitgo-key'],
      multisigType: 'tss',
    });
    sandbox
      .stub(
        Wallet.prototype as unknown as { getKeychainsAndValidatePassphrase: () => unknown },
        'getKeychainsAndValidatePassphrase'
      )
      .resolves([{ id: 'user-key' }, { id: 'backup-key' }, { id: 'bitgo-key' }]);
    const tssUtils = (wallet as unknown as { tssUtils: Record<string, unknown> }).tssUtils;
    sandbox.stub(tssUtils, 'getTxRequest' as never).resolves({ state: 'pendingSignature' } as never);
    sandbox.stub(tssUtils, 'isPendingApprovalTxRequestFull' as never).returns(false as never);
    signTransaction = sandbox.stub(Wallet.prototype, 'signTransaction').resolves({ txRequestId: 'tx-request-id' });
  });

  afterEach(function () {
    sandbox.restore();
  });

  it('verifies a create-lock against the caller params and proceeds to signing', async function () {
    await wallet.prebuildAndSignTransaction({
      type: 'cantonGovernanceLockCreate',
      cantonGovernanceLockParams: lockParams,
      walletPassphrase: 'passphrase',
      prebuildTx: prebuildTx(),
    } as never);
    sinon.assert.calledOnce(signTransaction);
  });

  it('does not sign a prebuilt transaction that differs from the requested lock', async function () {
    await wallet
      .prebuildAndSignTransaction({
        type: 'cantonGovernanceLockCreate',
        cantonGovernanceLockParams: lockParams,
        walletPassphrase: 'passphrase',
        prebuildTx: prebuildTx('9999'),
      } as never)
      .should.be.rejectedWith(/amount mismatch/);
    sinon.assert.notCalled(signTransaction);
  });
});
