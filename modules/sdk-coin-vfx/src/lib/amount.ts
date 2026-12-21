import BigNumber from 'bignumber.js';
import { DECIMAL_PLACES } from './constants';

/**
 * Canonical decimal text (VerifiedX Core 9.2 `CanonicalInputHeight`): the shortest decimal with at
 * least one digit after the point, never an exponent. `1.0`, `0.0`, `1.5`, `0.000006` are canonical;
 * `1`, `1.00`, `0`, `1.50`, `0.00000600`, `6e-6` are not. The node refuses any other spelling, and the
 * hash preimage is built from this text, so it must be produced here and never by number-to-string.
 */
const CANONICAL_DECIMAL = /^-?(0|[1-9][0-9]*)\.([0-9]*[1-9]|0)$/;

/** True if `text` is the canonical spelling of a decimal. */
export function isCanonicalDecimalText(text: string): boolean {
  return CANONICAL_DECIMAL.test(text);
}

/**
 * Formats a non-negative integer amount of base units (1 VFX = 10^8) as canonical decimal text.
 */
export function toDecimalText(baseUnits: string | number | bigint): string {
  const value = new BigNumber(baseUnits.toString());
  if (!value.isInteger() || value.isNegative()) {
    throw new Error(`Invalid base-unit amount: ${baseUnits}`);
  }
  const text = value.shiftedBy(-DECIMAL_PLACES).toFixed();
  return text.includes('.') ? text : `${text}.0`;
}

/**
 * Parses canonical decimal text into an integer amount of base units. Throws on any non-canonical
 * spelling, a negative value, or more than 8 decimal places.
 */
export function fromDecimalText(text: string): string {
  if (!isCanonicalDecimalText(text)) {
    throw new Error(`Not canonical decimal text: ${text}`);
  }
  const value = new BigNumber(text);
  if (value.isNegative()) {
    throw new Error(`Negative amount: ${text}`);
  }
  if ((value.decimalPlaces() ?? 0) > DECIMAL_PLACES) {
    throw new Error(`More than ${DECIMAL_PLACES} decimal places: ${text}`);
  }
  return value.shiftedBy(DECIMAL_PLACES).toFixed();
}
