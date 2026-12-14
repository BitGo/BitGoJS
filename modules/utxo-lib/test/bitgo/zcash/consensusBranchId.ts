import * as assert from 'assert';
import { networks } from '../../../src';
import {
  ZcashTransaction,
  getDefaultConsensusBranchIdForVersion,
  getDefaultTransactionVersion,
  getDefaultVersionGroupIdForVersion,
} from '../../../src/bitgo';

// NU6.2 emergency hard fork re-enabling Orchard (mainnet block 3364600, testnet 4052000).
describe('Zcash consensus branch id (NU6.2)', function () {
  const NU6_1_BRANCH_ID = 0x4dec4df0;
  const NU6_2_BRANCH_ID = 0x5437f330;

  it('defaults mainnet transaction builds to NU6.2', function () {
    assert.strictEqual(getDefaultTransactionVersion(networks.zcash), ZcashTransaction.VERSION4_BRANCH_NU6_2);
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcash, ZcashTransaction.VERSION4_BRANCH_NU6_2),
      NU6_2_BRANCH_ID
    );
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcash, ZcashTransaction.VERSION5_BRANCH_NU6_2),
      NU6_2_BRANCH_ID
    );
    // Bare version 4/5 on mainnet resolve to the current upgrade (NU6.2).
    assert.strictEqual(getDefaultConsensusBranchIdForVersion(networks.zcash, 4), NU6_2_BRANCH_ID);
    assert.strictEqual(getDefaultConsensusBranchIdForVersion(networks.zcash, 5), NU6_2_BRANCH_ID);
  });

  it('keeps testnet on NU6.1 (NU6.2 not yet activated on testnet)', function () {
    assert.strictEqual(getDefaultTransactionVersion(networks.zcashTest), ZcashTransaction.VERSION4_BRANCH_NU6_1);
    assert.strictEqual(getDefaultConsensusBranchIdForVersion(networks.zcashTest, 4), NU6_1_BRANCH_ID);
    assert.strictEqual(getDefaultConsensusBranchIdForVersion(networks.zcashTest, 5), NU6_1_BRANCH_ID);
  });

  it('still resolves explicit NU6.1 versions to the NU6.1 branch id', function () {
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcash, ZcashTransaction.VERSION4_BRANCH_NU6_1),
      NU6_1_BRANCH_ID
    );
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcash, ZcashTransaction.VERSION5_BRANCH_NU6_1),
      NU6_1_BRANCH_ID
    );
  });
});

// https://zips.z.cash/zip-0259 — NU7 (testnet block 4465026, mainnet block 3543405).
describe('Zcash consensus branch id (NU7)', function () {
  const NU7_BRANCH_ID = 0x77190ad9;

  it('resolves the explicit NU7 v5 marker to the NU7 branch id on both networks', function () {
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcash, ZcashTransaction.VERSION5_BRANCH_NU7),
      NU7_BRANCH_ID
    );
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcashTest, ZcashTransaction.VERSION5_BRANCH_NU7),
      NU7_BRANCH_ID
    );
  });

  it('gives the NU7 v5 marker the ZIP-225 version group id', function () {
    // v5 (ZIP-225) remains a valid wire format under NU7; the marker must carry its group id.
    assert.strictEqual(getDefaultVersionGroupIdForVersion(ZcashTransaction.VERSION5_BRANCH_NU7), 0x26a7270a);
  });

  it('has no v4 NU7 marker: v4 is invalid from NU7 onward (ZIP-2003)', function () {
    assert.strictEqual((ZcashTransaction as unknown as Record<string, number>).VERSION4_BRANCH_NU7, undefined);
  });
});

// https://zips.z.cash/zip-0280 — NU8 (testnet block 4726000, mainnet block 3685000).
describe('Zcash consensus branch id (NU8)', function () {
  const NU8_BRANCH_ID = 0x42e13092;

  it('resolves the explicit NU8 v5 marker to the NU8 branch id on both networks', function () {
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcash, ZcashTransaction.VERSION5_BRANCH_NU8),
      NU8_BRANCH_ID
    );
    assert.strictEqual(
      getDefaultConsensusBranchIdForVersion(networks.zcashTest, ZcashTransaction.VERSION5_BRANCH_NU8),
      NU8_BRANCH_ID
    );
  });

  it('gives the NU8 v5 marker the ZIP-225 version group id', function () {
    // v5 (ZIP-225) remains a valid wire format under NU8; the marker must carry its group id.
    assert.strictEqual(getDefaultVersionGroupIdForVersion(ZcashTransaction.VERSION5_BRANCH_NU8), 0x26a7270a);
  });

  it('has no v4 NU8 marker: v4 is invalid from NU7 onward (ZIP-2003)', function () {
    assert.strictEqual((ZcashTransaction as unknown as Record<string, number>).VERSION4_BRANCH_NU8, undefined);
  });
});
