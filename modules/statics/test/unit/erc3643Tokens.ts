import assert from 'assert/strict';
import { AccountCoin, CoinMap, coins, CoinFeature, Erc20Coin, KeyCurve, Networks, UnderlyingAsset } from '../../src';

describe('ERC-3643 capability marker on statics coins (CECHO-2834)', function () {
  const fixtureCoin = new Erc20Coin({
    id: '00000000-0000-4000-8000-00000000e364',
    name: 'teth:cfixt1',
    fullName: 'ERC-3643 Test Fixture',
    network: Networks.test.hoodi,
    contractAddress: '0x5f2e3c34b8e18cbcd0c14e4e1f4a52f3db55a9c1',
    decimalPlaces: 18,
    baseUnit: 'FIXT1',
    isToken: true,
    asset: UnderlyingAsset.ETH,
    primaryKeyCurve: KeyCurve.Secp256k1,
    features: [...AccountCoin.DEFAULT_FEATURES, CoinFeature.ERC3643],
  });

  it('declares the ERC3643 CoinFeature with the stable string value', function () {
    assert.strictEqual(CoinFeature.ERC3643, 'erc3643');
  });

  it('exposes the marker on a registered fixture coin', function () {
    const fixtureMap = CoinMap.fromCoins([fixtureCoin]);
    assert.ok(fixtureMap.get(fixtureCoin.name).features.includes(CoinFeature.ERC3643));
  });

  it('leaves all shipped assets unmarked', function () {
    coins.forEach((coin, name) => {
      assert.ok(!coin.features.includes(CoinFeature.ERC3643), `${name} must not carry the ERC-3643 marker`);
    });
  });
});
