import assert from 'node:assert/strict';

import { createEmptyWasmPsbt } from '../../../src/recovery/psbt';
import { getDefaultWasmWalletKeys } from '../util';

/**
 * The Zcash recovery default block heights track the latest network upgrade
 * (NU8, ZIP-280). At those heights version 4 transactions are invalid per
 * ZIP-2003, so `createEmptyWasmPsbt` without an explicit `blockHeight` must
 * fail closed — refusing the v4 build — rather than producing an
 * unbroadcastable transaction.
 */
describe('Zcash recovery default block heights', function () {
  const { walletKeys } = getDefaultWasmWalletKeys();

  it('rejects a default-height zec build because v4 is invalid at the NU8 default height', function () {
    assert.throws(() => createEmptyWasmPsbt('zec', walletKeys), /version 4 transactions are invalid under NU7/);
  });

  it('rejects a default-height tzec build because v4 is invalid at the NU8 default height', function () {
    assert.throws(() => createEmptyWasmPsbt('tzec', walletKeys), /version 4 transactions are invalid under NU7/);
  });
});
