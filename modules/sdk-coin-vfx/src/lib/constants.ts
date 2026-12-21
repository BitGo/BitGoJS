/** Base58Check version byte of a mainnet address ("R…"). VerifiedX-Core `Globals.AddressPrefix`. */
export const ADDRESS_VERSION_MAINNET = 0x3c;
/** Base58Check version byte of a testnet address ("x…"). VerifiedX-Core `Config.cs`. */
export const ADDRESS_VERSION_TESTNET = 0x89;
/**
 * Reserve accounts have delayed, recallable sends and are never a BitGo wallet address. VerifiedX-Core
 * recognises them by this address prefix (`AddressValidateUtility`, `ReserveAccount.cs`).
 */
export const RESERVE_ADDRESS_PREFIX = 'xRBX';
/** Version byte + RIPEMD160 hash. */
export const ADDRESS_PAYLOAD_LENGTH = 21;

/** VFX has 8 decimal places. */
export const DECIMAL_PLACES = 8;

/** Fee per 1,024 characters of serialized transaction, in VFX. VerifiedX-Core `FeeCalcService`. */
export const FEE_PER_KB = '0.00002';
/** Minimum fee, in VFX. */
export const MIN_FEE = '0.000003';
/**
 * Fee sanity cap, in VFX. A native transfer costs about 0.000006 VFX; the node itself refuses
 * 1 VFX or more. A larger fee means the size template or inputs are wrong.
 */
export const MAX_FEE = '0.001';

/** The only transaction type supported at launch: a native VFX transfer. */
export const TX_TYPE_NAME = 'TX';
/** The node's integer value for `TX`. */
export const TX_TYPE_NUMBER = 0;
