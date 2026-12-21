import assert from 'assert';

import * as sinon from 'sinon';
import nock = require('nock');
import { coins } from '@bitgo/statics';
import { BIP32, fixedScriptWallet } from '@bitgo/wasm-utxo';
import { RecoveryProviderError, Triple } from '@bitgo/sdk-core';
import { ApiRequestError, BlockchairApi } from '@bitgo/blockapis';

import {
  backupKeyRecovery,
  BackupKeyRecoveryTransansaction,
  CoingeckoApi,
  FormattedOfflineVaultTxInfo,
  forCoin,
} from '../../../src';
import type { Unspent } from '../../../src/unspent';
import {
  createWasmWalletKeys,
  defaultBitGo,
  encryptKeychain,
  getDefaultWasmWalletKeys,
  getMinUtxoCoins,
  getWalletAddress,
  keychainsBase58,
  toUnspentWithPrevTx,
  WalletUnspentWithPrevTx,
} from '../util';

import { MockRecoveryProvider } from './mock';

type ScriptType2Of3 = 'p2sh' | 'p2shP2wsh' | 'p2wsh' | 'p2tr' | 'p2trMusig2';

nock.disableNetConnect();

const walletPassphrase = 'lol';

type NamedKeys = {
  userKey: string;
  backupKey: string;
  bitgoKey: string;
};

// Get default wasm wallet keys (xpubs, xprivs, and walletKeys)
const { walletKeys: wasmWalletKeys, xpubs, xprivs } = getDefaultWasmWalletKeys();

async function getNamedKeys(keys: Triple<BIP32>, password: string): Promise<NamedKeys> {
  async function encode(k: BIP32): Promise<string> {
    const base58 = k.toBase58();
    // Check if it's a public key
    const pubKeyMatch = keychainsBase58.find((kc) => kc.pub === base58);
    if (pubKeyMatch) {
      return base58;
    }
    // It's a private key - find and encrypt it
    const keyBase58 = keychainsBase58.find((kc) => kc.prv === base58);
    if (!keyBase58) {
      throw new Error('Key not found in keychainsBase58');
    }
    return encryptKeychain(password, keyBase58);
  }
  return {
    userKey: await encode(keys[0]),
    backupKey: await encode(keys[1]),
    bitgoKey: await encode(keys[2]),
  };
}

function getKeysForFullSignedRecovery(password: string): Promise<NamedKeys> {
  return getNamedKeys([xprivs[0], xprivs[1], xpubs[2]], password);
}

let keysFullSignedRecovery: NamedKeys;

/**
 * Tests for unspent gathering via backupKeyRecovery with MockRecoveryProvider.
 * This validates the address scanning and unspent collection logic separately
 * from the transaction building logic tested in backupKeyRecovery.ts.
 */
describe('Backup Key Recovery - Unspent Gathering', function () {
  const defaultFeeRateSatB = 100;

  before(async function () {
    keysFullSignedRecovery = await getKeysForFullSignedRecovery(walletPassphrase);
  });

  getMinUtxoCoins().forEach((coin) => {
    describe(`Unspent Gathering [${coin.getChain()}]`, function () {
      const { walletKeys: externalWallet } = createWasmWalletKeys('external');
      const recoveryDestination = getWalletAddress(coin.name, externalWallet);

      before('mock', function () {
        sinon.stub(CoingeckoApi.prototype, 'getUSDPrice').resolves(69_420);
      });

      after(function () {
        sinon.restore();
      });

      it('gathers unspents from recovery provider and builds transaction', async function () {
        this.timeout(10_000);
        // Use p2sh for all coins (universal support)
        const scriptTypes: ScriptType2Of3[] = ['p2sh'];

        // Create test unspents with prevTx using wasm-utxo only (no utxolib dependency)
        const testUnspents: WalletUnspentWithPrevTx<bigint>[] = scriptTypes.flatMap((scriptType, index) => [
          toUnspentWithPrevTx({ scriptType, value: BigInt(1e8) }, index, coin.name, wasmWalletKeys),
          toUnspentWithPrevTx({ scriptType, value: BigInt(2e8) }, index, coin.name, wasmWalletKeys),
        ]);

        // Convert to API format for BCH/BCHA if needed
        const mockedApiUnspents: Unspent<bigint>[] =
          coin.getChain() === 'bch' || coin.getChain() === 'bcha'
            ? testUnspents.map((u) => ({
                ...u,
                address: coin.canonicalAddress(u.address, 'cashaddr').split(':')[1],
              }))
            : testUnspents;

        const mockProvider = new MockRecoveryProvider(mockedApiUnspents);

        // Verify mock provider works correctly
        const fetchedUnspents = await mockProvider.getUnspentsForAddresses(mockedApiUnspents.map((u) => u.address));
        assert.strictEqual(fetchedUnspents.length, mockedApiUnspents.length);

        // Call backupKeyRecovery which should gather unspents via the mock provider
        const recovery = await backupKeyRecovery(coin, defaultBitGo, {
          walletPassphrase,
          recoveryDestination,
          scan: 5,
          ignoreAddressTypes: [],
          ...keysFullSignedRecovery,
          recoveryProvider: mockProvider,
          feeRate: defaultFeeRateSatB,
          // Zcash: exercise v4 recovery mechanics at a historical pre-NU7 height
          // (ignored by non-Zcash coins). The production default is the NU7
          // activation height, at which a v4 build is rejected per ZIP-2003.
          blockHeight: 3146400,
        });

        // Verify recovery succeeded (transaction hex indicates unspents were gathered)
        const txHex =
          (recovery as BackupKeyRecoveryTransansaction).transactionHex ??
          (recovery as FormattedOfflineVaultTxInfo).txHex;
        assert.ok(txHex, 'should have transaction hex from gathered unspents');
      });

      it('handles empty unspents from recovery provider', async function () {
        this.timeout(10_000);

        const mockProvider = new MockRecoveryProvider([]);

        await assert.rejects(async () => {
          await backupKeyRecovery(coin, defaultBitGo, {
            walletPassphrase,
            recoveryDestination,
            scan: 2,
            ignoreAddressTypes: [],
            ...keysFullSignedRecovery,
            recoveryProvider: mockProvider,
            feeRate: defaultFeeRateSatB,
          });
        }, /No input to recover/);
      });

      it('finds unspents in the bip44 subtree from the three keys alone', async function () {
        this.timeout(10_000);
        const coinType = coins.get(coin.name).bip44CoinType;
        assert.notStrictEqual(coinType, undefined);
        const bip44Prefix = fixedScriptWallet.deriveWalletPrefix(wasmWalletKeys, coinType!);
        const bip44WalletKeys = fixedScriptWallet.RootWalletKeys.from({
          triple: [wasmWalletKeys.userKey(), wasmWalletKeys.backupKey(), wasmWalletKeys.bitgoKey()],
          derivationPrefixes: [bip44Prefix, bip44Prefix, bip44Prefix],
        });
        const bip44Unspent = {
          ...toUnspentWithPrevTx({ scriptType: 'p2sh', value: BigInt(1e8) }, 0, coin.name, bip44WalletKeys),
          derivationPrefix: bip44Prefix,
        };
        const mockProvider = new MockRecoveryProvider(
          coin.getChain() === 'bch' || coin.getChain() === 'bcha'
            ? [{ ...bip44Unspent, address: coin.canonicalAddress(bip44Unspent.address, 'cashaddr').split(':')[1] }]
            : [bip44Unspent]
        );

        const recovery = await backupKeyRecovery(coin, defaultBitGo, {
          walletPassphrase,
          recoveryDestination,
          scan: 5,
          ignoreAddressTypes: [],
          ...keysFullSignedRecovery,
          recoveryProvider: mockProvider,
          feeRate: defaultFeeRateSatB,
          blockHeight: coin.getChain() === 'zec' ? 3146400 : undefined,
        });
        const txHex =
          (recovery as BackupKeyRecoveryTransansaction).transactionHex ??
          (recovery as FormattedOfflineVaultTxInfo).txHex;
        assert.ok(txHex, 'should have transaction hex from the bip44 unspent');
      });
    });
  });

  it('finds an unspent at index 19 and does not find one at index 20 after 20 empty addresses (both schemes)', async function () {
    this.timeout(30_000);
    const coin = getMinUtxoCoins()[0];
    const { walletKeys: externalWallet } = createWasmWalletKeys('external');
    const recoveryDestination = getWalletAddress(coin.name, externalWallet);
    const coinType = coins.get(coin.name).bip44CoinType!;
    const bip44Prefix = fixedScriptWallet.deriveWalletPrefix(wasmWalletKeys, coinType);
    const bip44WalletKeys = fixedScriptWallet.RootWalletKeys.from({
      triple: [wasmWalletKeys.userKey(), wasmWalletKeys.backupKey(), wasmWalletKeys.bitgoKey()],
      derivationPrefixes: [bip44Prefix, bip44Prefix, bip44Prefix],
    });

    for (const [scheme, walletKeys, derivationPrefix] of [
      ['legacy', wasmWalletKeys, undefined],
      ['bip44', bip44WalletKeys, bip44Prefix],
    ] as const) {
      for (const [index, shouldFind] of [
        [19, true],
        [20, false],
      ] as const) {
        const unspent = {
          ...toUnspentWithPrevTx({ scriptType: 'p2sh', value: BigInt(1e8) }, index, coin.name, walletKeys),
          ...(derivationPrefix === undefined ? {} : { derivationPrefix }),
        };
        const mockProvider = new MockRecoveryProvider([unspent]);
        const run = backupKeyRecovery(coin, defaultBitGo, {
          walletPassphrase,
          recoveryDestination,
          ignoreAddressTypes: [],
          ...keysFullSignedRecovery,
          recoveryProvider: mockProvider,
          feeRate: defaultFeeRateSatB,
        });
        if (shouldFind) {
          const recovery = await run;
          const txHex =
            (recovery as BackupKeyRecoveryTransansaction).transactionHex ??
            (recovery as FormattedOfflineVaultTxInfo).txHex;
          assert.ok(txHex, `${scheme} index ${index} should be found`);
        } else {
          await assert.rejects(run, /No input to recover/, `${scheme} index ${index} should not be found`);
        }
      }
    }
  });

  it('fails clearly when the coin has no BIP44 coin type', async function () {
    const coin = getMinUtxoCoins()[0];
    const { walletKeys: externalWallet } = createWasmWalletKeys('external');
    const recoveryDestination = getWalletAddress(coin.name, externalWallet);
    const stub = sinon.stub(coins, 'getOrUndefined').returns(undefined);
    try {
      await assert.rejects(
        () =>
          backupKeyRecovery(coin, defaultBitGo, {
            walletPassphrase,
            recoveryDestination,
            scan: 1,
            ignoreAddressTypes: [],
            ...keysFullSignedRecovery,
            recoveryProvider: new MockRecoveryProvider([]),
            feeRate: defaultFeeRateSatB,
          }),
        /coin has no BIP44 coin type/
      );
    } finally {
      stub.restore();
    }
  });

  describe('RecoveryProvider', function () {
    afterEach(function () {
      nock.cleanAll();
    });

    it('maps a blockchair indexer failure to RecoveryProviderError', async function () {
      const failingProvider = {
        getAddressInfo: () => Promise.reject(new ApiRequestError('https://api.blockchair.com', 'status code 503')),
        getUnspentsForAddresses: () => Promise.reject(new Error('unused')),
        getTransactionHex: () => Promise.reject(new Error('unused')),
        getTransactionIO: () => Promise.reject(new Error('unused')),
      };
      const stub = sinon.stub(BlockchairApi, 'forCoin').returns(failingProvider as any);
      try {
        const provider = forCoin('btc');
        await assert.rejects(() => provider.getAddressInfo('addr'), RecoveryProviderError);
      } finally {
        stub.restore();
      }
    });

    it('maps a real blockchair 503 to RecoveryProviderError', async function () {
      const address = '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
      nock('https://api.blockchair.com')
        .get('/bitcoin/dashboards/address/' + address)
        .reply(503);

      const provider = forCoin('btc');
      await assert.rejects(() => provider.getAddressInfo(address), RecoveryProviderError);
    });

    it('maps a blockchair rate-limit body (data:null) to RecoveryProviderError', async function () {
      const address = '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa';
      nock('https://api.blockchair.com')
        .get('/bitcoin/dashboards/address/' + address)
        .reply(200, {
          data: null,
          context: {
            code: 430,
            error: 'Your IP address is temporary blacklisted due to exceeding usage of API resources.',
          },
          api: {},
        });

      const provider = forCoin('btc');
      await assert.rejects(() => provider.getAddressInfo(address), RecoveryProviderError);
    });
  });
});
