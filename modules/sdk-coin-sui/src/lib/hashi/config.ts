import { BaseCoin, coins, NetworkType, SuiCoin } from '@bitgo/statics';

export interface HashiSharedObjectRef {
  objectId: string;
  initialSharedVersion: number;
  mutable: boolean;
}

export interface HashiConfig {
  hashiObject: HashiSharedObjectRef;
  originalPackageId: string;
  hbtcCoinType: string;
  hbtcTokenName: string;
  clockObject: HashiSharedObjectRef;
  bitcoinNetwork: 'signet';
}

const HBTC_TESTNET_TOKEN_NAME = 'tsui:hbtc';

function getHbtcTestnetToken(): SuiCoin {
  const token = coins.get(HBTC_TESTNET_TOKEN_NAME);
  if (!(token instanceof SuiCoin)) {
    throw new Error(`${HBTC_TESTNET_TOKEN_NAME} is not a Sui token in statics`);
  }
  return token;
}

let testnetConfig: Readonly<HashiConfig> | undefined;

/** Looked up on first use so that loading the SDK does not depend on the statics version carrying `tsui:hbtc`. */
export function getHashiTestnetConfig(): Readonly<HashiConfig> {
  if (!testnetConfig) {
    const token = getHbtcTestnetToken();
    testnetConfig = Object.freeze({
      hashiObject: Object.freeze({
        objectId: '0x342e908043db6090558ed7766df95bfc3609881b2eac7edb5343dd5bb3ddd1bb',
        initialSharedVersion: 1,
        mutable: true,
      }),
      originalPackageId: token.packageId,
      hbtcCoinType: `${token.packageId}::${token.module}::${token.symbol}`,
      hbtcTokenName: token.name,
      clockObject: Object.freeze({
        objectId: '0x0000000000000000000000000000000000000000000000000000000000000006',
        initialSharedVersion: 1,
        mutable: false,
      }),
      bitcoinNetwork: 'signet',
    });
  }
  return testnetConfig;
}

export function getHashiTestnetOriginalPackageId(): string {
  return getHashiTestnetConfig().originalPackageId;
}

export function getHashiConfig(coinConfig: Readonly<BaseCoin>): Readonly<HashiConfig> {
  if (coinConfig.network.type !== NetworkType.TESTNET) {
    throw new Error('Hashi on Sui is only supported on testnet by the SDK');
  }
  return getHashiTestnetConfig();
}
