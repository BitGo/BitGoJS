import { coins, NetworkType, SuiCoin } from '@bitgo/statics';
import { SUI_CLOCK_OBJECT_ID } from '../mystenlab/framework';

export type HashiBitcoinNetwork = 'mainnet' | 'signet';

export interface HashiSharedObjectRef {
  objectId: string;
  initialSharedVersion: number;
  mutable: boolean;
}

export interface HashiDepositKeysPin {
  /** SEC1 compressed secp256k1 committee key, lowercase hex without 0x */
  mpcMasterCompressed: string;
  /** x-only guardian key, lowercase hex without 0x */
  guardianBtcXOnly: string;
}

export interface HashiConfig {
  hashiObject: HashiSharedObjectRef;
  originalPackageId: string;
  hbtcCoinType: string;
  hbtcTokenName: string;
  clockObject: HashiSharedObjectRef;
  bitcoinNetwork: HashiBitcoinNetwork;
  depositKeys: HashiDepositKeysPin;
}

const HBTC_TESTNET_TOKEN_NAME = 'tsui:hbtc';
const HBTC_MAINNET_TOKEN_NAME = 'sui:hbtc';

type HbtcTokenName = typeof HBTC_TESTNET_TOKEN_NAME | typeof HBTC_MAINNET_TOKEN_NAME;

const CLOCK_OBJECT: Readonly<HashiSharedObjectRef> = Object.freeze({
  objectId: SUI_CLOCK_OBJECT_ID,
  initialSharedVersion: 1,
  mutable: false,
});

function getHbtcToken(name: HbtcTokenName): SuiCoin {
  const token = coins.get(name);
  if (!(token instanceof SuiCoin)) {
    throw new Error(`${name} is not a Sui token in statics`);
  }
  return token;
}

function buildConfig(
  tokenName: HbtcTokenName,
  hashiObject: HashiSharedObjectRef,
  bitcoinNetwork: HashiBitcoinNetwork,
  depositKeys: HashiDepositKeysPin
): Readonly<HashiConfig> {
  const token = getHbtcToken(tokenName);
  return Object.freeze({
    hashiObject: Object.freeze(hashiObject),
    originalPackageId: token.packageId,
    hbtcCoinType: `${token.packageId}::${token.module}::${token.symbol}`,
    hbtcTokenName: token.name,
    clockObject: CLOCK_OBJECT,
    bitcoinNetwork,
    depositKeys: Object.freeze(depositKeys),
  });
}

let testnetConfig: Readonly<HashiConfig> | undefined;
let mainnetConfig: Readonly<HashiConfig> | undefined;

/** Looked up on first use so that loading the SDK does not depend on the statics version carrying `tsui:hbtc`. */
export function getHashiTestnetConfig(): Readonly<HashiConfig> {
  if (!testnetConfig) {
    testnetConfig = buildConfig(
      HBTC_TESTNET_TOKEN_NAME,
      {
        objectId: '0x342e908043db6090558ed7766df95bfc3609881b2eac7edb5343dd5bb3ddd1bb',
        initialSharedVersion: 1,
        mutable: true,
      },
      'signet',
      {
        mpcMasterCompressed: '02f8d7d783e41fa1d3008f1fa33499fb07171732b8f413ce4431154318efac7bcb',
        guardianBtcXOnly: '7a708f475562163946faaa1626e65c8907ee1007a1916e7415940fdc33fe7cd3',
      }
    );
  }
  return testnetConfig;
}

/** Looked up on first use so that loading the SDK does not depend on the statics version carrying `sui:hbtc`. */
export function getHashiMainnetConfig(): Readonly<HashiConfig> {
  if (!mainnetConfig) {
    mainnetConfig = buildConfig(
      HBTC_MAINNET_TOKEN_NAME,
      {
        objectId: '0x8d110642d9b5133bd661cda4873edf135ab6b91ff6918601015880874b950e5d',
        initialSharedVersion: 920727622,
        mutable: true,
      },
      'mainnet',
      {
        mpcMasterCompressed: '0296f87c7ed4ee4b0ada70e6c66df253fffdbb62e17bc5466306d0e34e6cb71f83',
        guardianBtcXOnly: '5c478afca04c09b5c7cfd12afee3ca43d6dba0d5767576779ceedef6e34d4d4a',
      }
    );
  }
  return mainnetConfig;
}

export function getHashiTestnetOriginalPackageId(): string {
  return getHashiTestnetConfig().originalPackageId;
}

export function getHashiMainnetOriginalPackageId(): string {
  return getHashiMainnetConfig().originalPackageId;
}

export function getHashiConfig(networkType: NetworkType): Readonly<HashiConfig> {
  switch (networkType) {
    case NetworkType.MAINNET:
      return getHashiMainnetConfig();
    case NetworkType.TESTNET:
      return getHashiTestnetConfig();
    default:
      throw new Error(`The SDK does not support Hashi on network type ${String(networkType)}`);
  }
}
