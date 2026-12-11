import assert from 'assert';
import { fromDecimalText, isCanonicalDecimalText, toDecimalText } from '../../src/lib/amount';
import { canonical } from '../resources/vfx';

describe('VFX canonical decimal text', function () {
  it('accepts exactly the spellings VerifiedX-Core accepts', function () {
    canonical.accepted.forEach((text) => assert.strictEqual(isCanonicalDecimalText(text), true, text));
    canonical.refused.forEach((text) => assert.strictEqual(isCanonicalDecimalText(text), false, text));
  });

  it('formats base units as canonical text', function () {
    assert.strictEqual(toDecimalText('100000000'), '1.0');
    assert.strictEqual(toDecimalText('0'), '0.0');
    assert.strictEqual(toDecimalText('150000000'), '1.5');
    assert.strictEqual(toDecimalText('600'), '0.000006');
    assert.strictEqual(toDecimalText('1'), '0.00000001');
    assert.strictEqual(toDecimalText('1234567891'), '12.34567891');
    assert.strictEqual(toDecimalText('12345678900000000'), '123456789.0');
  });

  it('never writes an exponent', function () {
    ['1', '6', '60', '600', '1000000000000000000000'].forEach((units) =>
      assert.doesNotMatch(toDecimalText(units), /e/i)
    );
  });

  it('round-trips text and base units', function () {
    ['1.0', '0.0', '0.5', '0.00000602', '12.34567891'].forEach((text) =>
      assert.strictEqual(toDecimalText(fromDecimalText(text)), text)
    );
  });

  it('refuses non-integer or negative base units', function () {
    assert.throws(() => toDecimalText('1.5'));
    assert.throws(() => toDecimalText('-1'));
  });

  it('refuses non-canonical text, more than 8 decimals and negatives', function () {
    assert.throws(() => fromDecimalText('1'), /Not canonical/);
    assert.throws(() => fromDecimalText('0.00000600'), /Not canonical/);
    assert.throws(() => fromDecimalText('0.000000001'), /8 decimal places/);
    assert.throws(() => fromDecimalText('-1.0'), /Negative/);
  });
});
