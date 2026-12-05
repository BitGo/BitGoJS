import { BaseCoin } from '@bitgo/statics';
import { getHashiConfig, HashiBitcoinNetwork, HashiConfig } from './config';

export interface WitnessProgram {
  version: number;
  program: Uint8Array;
}

/**
 * The parts of the Hashi object's Move fields, as returned by a Sui node, that determine deposit addresses.
 * Byte vectors are base64 strings.
 */
export interface HashiDepositKeyFields {
  committee_set: { mpc_public_key: string };
  config: {
    config: {
      contents: Array<{ key: string; value: { '@variant': string; pos0: unknown } }>;
    };
  };
}

/** The parts of the Hashi object's Move fields that identify which deployment the object belongs to. */
export interface HashiIdentityFields {
  id: string;
  versioning: { enabled_versions: { contents: string[] } };
}

export type HashiObjectFields = HashiIdentityFields & HashiDepositKeyFields;

export interface HbtcDepositKeys {
  /** SEC1 compressed secp256k1 committee key */
  mpcMasterCompressed: Uint8Array;
  /** x-only guardian key */
  guardianBtcXOnly: Uint8Array;
}

interface MystenHashiBitcoin {
  generateDepositAddress(inputs: {
    mpcMasterCompressed: Uint8Array;
    guardianBtcXOnly: Uint8Array;
    suiAddress: Uint8Array;
    network: HashiBitcoinNetwork;
  }): string;
  bitcoinAddressToWitnessProgram(address: string, network: HashiBitcoinNetwork): WitnessProgram;
  witnessProgramToAddress(program: Uint8Array, network: HashiBitcoinNetwork): string;
  arkworksToSec1Compressed(key: Uint8Array): Uint8Array;
}

const SUI_ADDRESS_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const ARKWORKS_COMPRESSED_KEY_LENGTH = 33;
const GUARDIAN_KEY_LENGTH = 32;
const GUARDIAN_KEY_CONFIG_NAME = 'guardian_btc_public_key';

// The package version the pinned deployment was published with, see `versioning::PACKAGE_VERSION` in Hashi.
const SUPPORTED_PACKAGE_VERSION = '1';

// @mysten/hashi is ESM-only, so it is loaded on first use (require of ESM needs Node >= 22.12)
// and a missing capability surfaces on these calls rather than when the SDK loads.
function loadMystenHashi(): MystenHashiBitcoin {
  try {
    return require('@mysten/hashi') as MystenHashiBitcoin;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ERR_REQUIRE_ESM') {
      throw new Error(
        `@mysten/hashi is ESM-only and needs Node >=22.12 (or --experimental-require-module on earlier 22.x); current version: ${process.version}`
      );
    }
    throw e;
  }
}

function base64ToBytes(value: unknown, what: string): Uint8Array {
  if (typeof value !== 'string') {
    throw new Error(`Invalid Hashi object: ${what} must be a base64 string`);
  }
  return new Uint8Array(Buffer.from(value, 'base64'));
}

function assertSameObjectId(actual: unknown, expected: string, what: string): void {
  if (typeof actual !== 'string' || actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(`Invalid Hashi object: ${what} is ${String(actual)}, expected ${expected}`);
  }
}

/**
 * Checks that the supplied fields belong to the Hashi deployment pinned in the SDK config, so a well-formed
 * object from another deployment cannot produce an address for a different committee.
 * Hashi calls abort unless the package version is in `versioning.enabled_versions`, so an upgrade that retires
 * version 1 makes the object fail this check until the SDK is updated for the new package version.
 */
export function assertHashiObjectIdentity(hashiObject: HashiIdentityFields, coinConfig: Readonly<BaseCoin>): void {
  const { hashiObject: pinned } = getHashiConfig(coinConfig.network.type);
  assertSameObjectId(hashiObject?.id, pinned.objectId, 'id');
  const enabledVersions = hashiObject?.versioning?.enabled_versions?.contents;
  if (!Array.isArray(enabledVersions)) {
    throw new Error('Invalid Hashi object: versioning.enabled_versions.contents is missing or not an array');
  }
  if (!enabledVersions.map(String).includes(SUPPORTED_PACKAGE_VERSION)) {
    throw new Error(
      `Invalid Hashi object: versioning.enabled_versions is ${JSON.stringify(
        enabledVersions
      )}, expected it to include package version ${SUPPORTED_PACKAGE_VERSION}`
    );
  }
}

/**
 * Reads the committee key and guardian key from the Hashi object. The committee key is stored on-chain in
 * arkworks encoding and is converted to SEC1 compressed here.
 */
export function extractHbtcDepositKeys(hashiObject: HashiDepositKeyFields): HbtcDepositKeys {
  const mpcArkworks = base64ToBytes(hashiObject?.committee_set?.mpc_public_key, 'committee_set.mpc_public_key');
  if (mpcArkworks.length !== ARKWORKS_COMPRESSED_KEY_LENGTH) {
    throw new Error(
      `Invalid Hashi object: committee_set.mpc_public_key must be ${ARKWORKS_COMPRESSED_KEY_LENGTH} bytes, got ${mpcArkworks.length}`
    );
  }

  const entry = hashiObject?.config?.config?.contents?.find((e) => e.key === GUARDIAN_KEY_CONFIG_NAME);
  if (!entry || entry.value?.['@variant'] !== 'Bytes') {
    throw new Error(`Invalid Hashi object: config ${GUARDIAN_KEY_CONFIG_NAME} is missing or not a Bytes value`);
  }
  const guardianBtcXOnly = base64ToBytes(entry.value.pos0, `config ${GUARDIAN_KEY_CONFIG_NAME}`);
  if (guardianBtcXOnly.length !== GUARDIAN_KEY_LENGTH) {
    throw new Error(
      `Invalid Hashi object: config ${GUARDIAN_KEY_CONFIG_NAME} must be ${GUARDIAN_KEY_LENGTH} bytes, got ${guardianBtcXOnly.length}`
    );
  }

  return {
    mpcMasterCompressed: loadMystenHashi().arkworksToSec1Compressed(mpcArkworks),
    guardianBtcXOnly,
  };
}

function assertPinnedDepositKeys(keys: HbtcDepositKeys, config: Readonly<HashiConfig>): void {
  const pinned = config.depositKeys;
  if (!pinned?.mpcMasterCompressed || !pinned?.guardianBtcXOnly) {
    throw new Error('Invalid Hashi config: pinned deposit keys are missing');
  }
  const toHex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex');
  if (toHex(keys.mpcMasterCompressed) !== pinned.mpcMasterCompressed.toLowerCase()) {
    throw new Error(
      'Hashi committee key does not match the pinned value; the committee may have rotated. ' +
        'Do not derive a deposit address until the pin is updated and security-reviewed'
    );
  }
  if (toHex(keys.guardianBtcXOnly) !== pinned.guardianBtcXOnly.toLowerCase()) {
    throw new Error(
      'Hashi guardian key does not match the pinned value. ' +
        'Do not derive a deposit address until the pin is updated and security-reviewed'
    );
  }
}

export function deriveHbtcDepositAddress(
  suiAddress: string,
  keys: HbtcDepositKeys,
  network: HashiBitcoinNetwork
): string {
  if (!SUI_ADDRESS_PATTERN.test(suiAddress)) {
    throw new Error(`Invalid Sui address: ${suiAddress}`);
  }
  return loadMystenHashi().generateDepositAddress({
    ...keys,
    suiAddress: new Uint8Array(Buffer.from(suiAddress.slice(2), 'hex')),
    network,
  });
}

/**
 * Bitcoin Taproot address that BTC must be sent to in order to mint hBTC to the given Sui address.
 * The Sui address must be the full 32-byte form (0x followed by 64 hex characters). The committee and guardian
 * keys are read from the supplied on-chain Hashi object.
 * The object's id must match the deployment pinned in the SDK config and package version 1 must be enabled.
 * The keys are verified against the values pinned per network in the SDK config. A mismatch is a hard error
 * that stays in place until the pin is updated and reviewed.
 */
export function getHbtcDepositAddress(
  suiAddress: string,
  hashiObject: HashiObjectFields,
  coinConfig: Readonly<BaseCoin>
): string {
  const config = getHashiConfig(coinConfig.network.type);
  assertHashiObjectIdentity(hashiObject, coinConfig);
  const keys = extractHbtcDepositKeys(hashiObject);
  assertPinnedDepositKeys(keys, config);
  return deriveHbtcDepositAddress(suiAddress, keys, config.bitcoinNetwork);
}

/**
 * Decodes a Bitcoin redeem destination, accepting only P2WPKH (v0, 20 bytes) and P2TR (v1, 32 bytes) on the
 * configured network. Throws for P2WSH, legacy, wrong-network and wrong-checksum encodings.
 */
export function hbtcRedeemAddressToWitnessProgram(address: string, coinConfig: Readonly<BaseCoin>): WitnessProgram {
  const { bitcoinNetwork } = getHashiConfig(coinConfig.network.type);
  return loadMystenHashi().bitcoinAddressToWitnessProgram(address, bitcoinNetwork);
}

/**
 * Bitcoin address for a redeem's witness program on the configured network: bech32 for 20 bytes (P2WPKH) and
 * bech32m for 32 bytes (P2TR). Inverse of `hbtcRedeemAddressToWitnessProgram`.
 */
export function witnessProgramToHbtcRedeemAddress(program: Uint8Array, coinConfig: Readonly<BaseCoin>): string {
  const { bitcoinNetwork } = getHashiConfig(coinConfig.network.type);
  return loadMystenHashi().witnessProgramToAddress(program, bitcoinNetwork);
}
