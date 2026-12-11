import BigNumber from 'bignumber.js';
import { DECIMAL_PLACES, FEE_PER_KB, MAX_FEE, MIN_FEE, TX_TYPE_NUMBER } from './constants';

export interface FeeParams {
  from: string;
  to: string;
  /** Canonical decimal text of the amount. */
  amountText: string;
  nonce: number;
  timestamp: number;
}

/**
 * The node's JSON serialization of an unsigned native transfer with fee 0 and no hash or signature.
 * Its character count is the size the fee is charged on (VerifiedX-Core `FeeCalcService.CalculateTXFee`).
 */
export function feeSizeTemplate({ from, to, amountText, nonce, timestamp }: FeeParams): string {
  return (
    `{"Id":null,"Hash":null,"ToAddress":"${to}","FromAddress":"${from}","Amount":${amountText},` +
    `"Nonce":${nonce},"Fee":0.0,"Timestamp":${timestamp},"Data":null,"UnlockTime":null,"Signature":null,` +
    `"Height":0,"TransactionType":${TX_TYPE_NUMBER},"TransactionRating":null,"TransactionStatus":null}`
  );
}

/**
 * Fee in base units: size / 1024 × 0.00002 VFX, rounded up at 8 places, at least 0.000003 VFX.
 * The fee is exact: the same inputs always give the same fee.
 */
export function computeFee(params: FeeParams): string {
  const size = feeSizeTemplate(params).length;
  const fee = BigNumber.max(
    MIN_FEE,
    new BigNumber(size).div(1024).times(FEE_PER_KB).decimalPlaces(DECIMAL_PLACES, BigNumber.ROUND_UP)
  );
  return fee.shiftedBy(DECIMAL_PLACES).toFixed();
}

/** Maximum fee in base units. */
export const MAX_FEE_BASE_UNITS = new BigNumber(MAX_FEE).shiftedBy(DECIMAL_PLACES).toFixed();
