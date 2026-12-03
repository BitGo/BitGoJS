import 'should';
import assert from 'assert/strict';
import { AccountCoin, CoinMap, coins, CoinFeature, Erc20Coin, KeyCurve, Networks, UnderlyingAsset } from '../../src';
import { getFormattedErc20Tokens, getFormattedEthLikeTokenConfig, TokenTypeEnum } from '../../src/tokenConfig';
import { EthLikeERC20Token } from '../../src/account';

/**
 * ERC-3643 (T-REX) capability marker tests (CECHO-2834).
 *
 * The marker mechanism is exercised through test-only coins constructed in-process — no shipped
 * statics token carries it. Production tokens produce unchanged config output, and the hbarevm
 * legacy tokens are intentionally left untouched (TDD: no silent tagging/migration).
 */

const FIXTURE_OPTIONS = {
  id: '00000000-0000-4000-8000-00000000e364',
  name: 'teth:cfixt1',
  fullName: 'ERC-3643 Test Fixture Token 1',
  network: Networks.test.hoodi,
  contractAddress: '0x5f2e3c34b8e18cbcd0c14e4e1f4a52f3db55a9c1',
  decimalPlaces: 18,
  baseUnit: 'FIXT1',
  isToken: true,
  asset: UnderlyingAsset.ETH,
  primaryKeyCurve: KeyCurve.Secp256k1,
} as const;

function fixtureOptions(features: CoinFeature[], overrides: Record<string, unknown> = {}) {
  return { ...FIXTURE_OPTIONS, ...overrides, features };
}

describe('ERC-3643 capability marker on statics coins (CECHO-2834)', function () {
  const fixtureCoin = new Erc20Coin(fixtureOptions([...AccountCoin.DEFAULT_FEATURES, CoinFeature.ERC3643]));
  const ordinaryCoin = new Erc20Coin(
    fixtureOptions([...AccountCoin.DEFAULT_FEATURES], {
      id: '00000000-0000-4000-8000-00000000e365',
      name: 'teth:xusdtest',
      fullName: 'Ordinary Test Token',
      contractAddress: '0x6a7d8c34b8e18cbcd0c14e4e1f4a52f3db55b2d4',
    })
  );
  const fixtureMap = CoinMap.fromCoins([fixtureCoin, ordinaryCoin]);

  it('declares the ERC3643 CoinFeature with the stable string value', function () {
    CoinFeature.ERC3643.should.equal('erc3643');
  });

  it('keeps the marker on the coin features when explicitly set', function () {
    fixtureCoin.features.should.containEql(CoinFeature.ERC3643);
  });

  it('does not tag ANY shipped token — the marker is only exercised via test-only coins', function () {
    // Loops over every coin in the shipped statics map: tagging a production asset in
    // allCoinsAndTokens.ts would fail here, not silently pass (CECHO-2834 review).
    // Future explicit fixture tokens land in this allowlist — currently empty.
    const allowlist = new Set<string>();
    coins.forEach((coin, name) => {
      if (allowlist.has(name)) return;
      coin.features.should.not.containEql(CoinFeature.ERC3643);
    });
  });

  it('projects erc3643: true into the ERC-20 token config of a marked token', function () {
    const formatted = getFormattedErc20Tokens(fixtureMap);
    const marked = formatted.find((token) => token.type === fixtureCoin.name);
    should.exist(marked);
    assert.strictEqual((marked as unknown as Record<string, unknown>).erc3643, true);
  });

  it('preserves ordinary token output — no erc3643 key when the marker is absent', function () {
    const formatted = getFormattedErc20Tokens(fixtureMap);
    const ordinary = formatted.find((token) => token.type === ordinaryCoin.name);
    should.exist(ordinary);
    assert.strictEqual((ordinary as unknown as Record<string, unknown>).erc3643, undefined);
  });

  it('projects the marker into the eth-like token config path as well', function () {
    // The eth-like getter filters by EthLikeERC20Token instances, so this path gets its own
    // test coins constructed as that class.
    const ethLikeMarked = new EthLikeERC20Token(fixtureOptions([...AccountCoin.DEFAULT_FEATURES, CoinFeature.ERC3643]));
    const ethLikeOrdinary = new EthLikeERC20Token(
      fixtureOptions([...AccountCoin.DEFAULT_FEATURES], {
        id: '00000000-0000-4000-8000-00000000e366',
        name: 'teth:xusdeth',
        fullName: 'Ordinary Eth-Like Token',
        contractAddress: '0x6a7d8c34b8e18cbcd0c14e4e1f4a52f3db55b2d4',
      })
    );
    const ethLikeMap = CoinMap.fromCoins([ethLikeMarked, ethLikeOrdinary]);

    const formatted = getFormattedEthLikeTokenConfig(ethLikeMap, TokenTypeEnum.ERC20);
    const marked = formatted.find((token) => token.type === ethLikeMarked.name);
    should.exist(marked);
    assert.strictEqual((marked as unknown as Record<string, unknown>).erc3643, true);

    const ordinary = formatted.find((token) => token.type === ethLikeOrdinary.name);
    should.exist(ordinary);
    assert.strictEqual((ordinary as unknown as Record<string, unknown>).erc3643, undefined);
  });
});
