import assert from 'assert';

import { cantonBaseUnitsToCcString } from '../../src/lib/governanceLock';

describe('cantonBaseUnitsToCcString', function () {
  it('converts base units (1 CC = 10^10) to a plain CC decimal', function () {
    const cases: [string, string][] = [
      ['0', '0'],
      ['1', '0.0000000001'],
      ['10000000000', '1'],
      ['12345678901', '1.2345678901'],
      ['100005000000000', '10000.5'],
      ['100000000000000', '10000'],
    ];
    for (const [baseUnits, cc] of cases) {
      assert.strictEqual(cantonBaseUnitsToCcString(baseUnits), cc, `${baseUnits} base units`);
    }
  });

  it('never uses exponential notation, even for the smallest and very large amounts', function () {
    assert.ok(!/e/i.test(cantonBaseUnitsToCcString('1')));
    assert.ok(!/e/i.test(cantonBaseUnitsToCcString('9'.repeat(30))));
  });

  // The public-types codec rejects these first on the intent path; the helper is the last guard before an
  // authoritative lock-manager memo, so it must not rely on the codec having run.
  it('rejects anything that is not a non-negative integer string', function () {
    for (const value of ['1.5', '0.0', '-1', '+1', '1e3', '', ' 1', '1 ', 'abc', '1,000']) {
      assert.throws(() => cantonBaseUnitsToCcString(value), /invalid governance lock amount/, `'${value}'`);
    }
  });
});
