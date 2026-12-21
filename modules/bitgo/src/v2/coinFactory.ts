/**
 * @prettier
 */
import { AdaToken } from '@bitgo/sdk-coin-ada';
import { AlgoToken } from '@bitgo/sdk-coin-algo';
import { CantonToken } from '@bitgo/sdk-coin-canton';
import { Bcha, Tbcha } from '@bitgo/sdk-coin-bcha';
import { Pearl, Tpearl } from '@bitgo/sdk-coin-pearl';
import { HbarToken } from '@bitgo/sdk-coin-hbar';
import { Near, TNear, Nep141Token } from '@bitgo/sdk-coin-near';
import { SolToken } from '@bitgo/sdk-coin-sol';
import { TrxToken } from '@bitgo/sdk-coin-trx';
import { CoinFactory, CoinConstructor } from '@bitgo/sdk-core';
import { EthLikeErc20Token, EthLikeErc721Token } from '@bitgo/sdk-coin-evm';

import {
  CoinMap,
  coins,
  getFormattedTokens,
  getEvmTokensByFamily,
  TokenTypeEnum,
  NetworkType,
  TokenConfig,
  Erc20TokenConfig,
  StellarTokenConfig,
  OfcTokenConfig,
  CeloTokenConfig,
  EthLikeTokenConfig,
  EosTokenConfig,
  AvaxcTokenConfig,
  SolTokenConfig,
  HbarTokenConfig,
  AdaTokenConfig,
  AlgoTokenConfig,
  TrxTokenConfig,
  XrpMptTokenConfig,
  XrpTokenConfig,
  SuiTokenConfig,
  AptTokenConfig,
  Sip10TokenConfig,
  CoinFeature,
  Nep141TokenConfig,
  CosmosTokenConfig,
  VetTokenConfig,
  TaoTokenConfig,
  Tip20TokenConfig,
  PolyxTokenConfig,
  JettonTokenConfig,
  CantonTokenConfig,
  Erc7984TokenConfig,
  Erc7984Coin,
  EthLikeERC721Token,
  BaseCoin as StaticsBaseCoin,
} from '@bitgo/statics';
import {
  Ada,
  Algo,
  Apechain,
  Apt,
  AptToken,
  Arbeth,
  ArbethToken,
  Asi,
  Atom,
  AvaxC,
  AvaxCToken,
  AvaxP,
  Baby,
  Bch,
  Bera,
  BeraToken,
  Bld,
  Bsc,
  BscToken,
  Bsv,
  Btc,
  Btg,
  Canton,
  Celo,
  CeloToken,
  Coredao,
  CoredaoToken,
  CosmosSharedCoin,
  Coreum,
  Cronos,
  Cspr,
  Dash,
  Doge,
  Dot,
  Eos,
  EosToken,
  Erc20Token,
  Erc721Token,
  Erc7984Token,
  Etc,
  Eth,
  Ethw,
  EthLikeCoin,
  EvmCoin,
  Flr,
  Flrp,
  FlrToken,
  HashToken,
  MonToken,
  TethLikeCoin,
  Fiat,
  allFiatCoins,
  Gteth,
  Hash,
  Hbar,
  Hteth,
  Icp,
  Initia,
  Injective,
  Iota,
  Islm,
  JettonToken,
  Kaspa,
  Lnbtc,
  Ltc,
  Mon,
  Ofc,
  Oas,
  OfcToken,
  Opeth,
  OpethToken,
  Osmo,
  Polygon,
  PolygonToken,
  Polyx,
  PolyxToken,
  Rune,
  Rbtc,
  Sei,
  Sepeth,
  Sgb,
  Sip10Token,
  Sol,
  Soneium,
  SoneiumToken,
  Starknet,
  StellarToken,
  Stx,
  Sui,
  SuiToken,
  Susd,
  Tao,
  TaoToken,
  Tempo,
  Tip20Token,
  Ton,
  Tada,
  Talgo,
  Tapechain,
  Tapt,
  Tarbeth,
  Tasi,
  Tatom,
  TavaxC,
  TavaxP,
  Tbaby,
  Tbch,
  Tbera,
  Tbld,
  Tbsc,
  Tbsv,
  Tbtc,
  Tbtcsig,
  Tbtc4,
  Tbtcbgsig,
  Tbtcstx,
  Tbtcstxprivate1,
  Tbtcstxsignet,
  Tcanton,
  Tcelo,
  Tcoredao,
  Tcoreum,
  Tcronos,
  Tcspr,
  Tdash,
  Tdoge,
  Tdot,
  Teos,
  Tetc,
  Teth,
  Tflr,
  Tmon,
  Thash,
  Thbar,
  Tia,
  Ticp,
  Tinitia,
  Tinjective,
  Tislm,
  Tlnbtc,
  Tltc,
  Toas,
  Tosmo,
  Topeth,
  Tpolygon,
  Tpolyx,
  Trbtc,
  Trune,
  Trx,
  Tsgb,
  Tsei,
  Tsol,
  Tsoneium,
  Tstx,
  Tstxsignet,
  Tstt,
  Tsui,
  Tsusd,
  Twemix,
  Tworld,
  Ttao,
  Ttempo,
  Ttia,
  Tton,
  Ttrx,
  Tvet,
  Txlm,
  Txdc,
  Txrp,
  Txtz,
  Tzec,
  Tzeta,
  Tzketh,
  Vet,
  Vfx,
  Wemix,
  World,
  WorldToken,
  Xdc,
  XdcToken,
  Xlm,
  Xrp,
  XrpMptToken,
  XrpToken,
  Xtz,
  Zec,
  Zeta,
  Zketh,
  ZkethToken,
  VetToken,
} from './coins';

export function registerCoinConstructors(coinFactory: CoinFactory, coinMap: CoinMap = coins): void {
  coinFactory.register('ada', Ada.createInstance);
  coinFactory.register('algo', Algo.createInstance);
  coinFactory.register('apechain', Apechain.createInstance);
  coinFactory.register('apt', Apt.createInstance);
  coinFactory.register('arbeth', Arbeth.createInstance);
  coinFactory.register('asi', Asi.createInstance);
  coinFactory.register('atom', Atom.createInstance);
  coinFactory.register('avaxc', AvaxC.createInstance);
  coinFactory.register('avaxp', AvaxP.createInstance);
  coinFactory.register('baby', Baby.createInstance);
  coinFactory.register('bch', Bch.createInstance);
  coinFactory.register('bcha', Bcha.createInstance);
  coinFactory.register('bera', Bera.createInstance);
  coinFactory.register('bld', Bld.createInstance);
  coinFactory.register('bsc', Bsc.createInstance);
  coinFactory.register('bsv', Bsv.createInstance);
  coinFactory.register('btc', Btc.createInstance);
  coinFactory.register('btg', Btg.createInstance);
  coinFactory.register('canton', Canton.createInstance);
  coinFactory.register('celo', Celo.createInstance);
  coinFactory.register('coredao', Coredao.createInstance);
  coinFactory.register('coreum', Coreum.createInstance);
  coinFactory.register('cronos', Cronos.createInstance);
  coinFactory.register('cspr', Cspr.createInstance);
  coinFactory.register('dash', Dash.createInstance);
  coinFactory.register('doge', Doge.createInstance);
  coinFactory.register('dot', Dot.createInstance);
  coinFactory.register('eos', Eos.createInstance);
  coinFactory.register('etc', Etc.createInstance);
  coinFactory.register('eth', Eth.createInstance);
  coinFactory.register('ethw', Ethw.createInstance);
  coinFactory.register('baseeth', EthLikeCoin.createInstance);
  coinFactory.register('opbnb', EthLikeCoin.createInstance);
  coinFactory.register('fantom', EthLikeCoin.createInstance);
  coinFactory.register('cotieth', EthLikeCoin.createInstance);
  coinFactory.register('og', EthLikeCoin.createInstance);
  coinFactory.register('tog', EthLikeCoin.createInstance);
  coinFactory.register('topbnb', TethLikeCoin.createInstance);
  coinFactory.register('tfantom', TethLikeCoin.createInstance);
  coinFactory.register('tcotieth', TethLikeCoin.createInstance);
  coinFactory.register('tbaseeth', TethLikeCoin.createInstance);
  for (const fiatCoin of allFiatCoins) {
    coinFactory.register(fiatCoin.chain, Fiat.createConstructor(fiatCoin));
  }
  coinFactory.register('flr', Flr.createInstance);
  coinFactory.register('flrp', Flrp.createInstance);
  coinFactory.register('gteth', Gteth.createInstance);
  coinFactory.register('hash', Hash.createInstance);
  coinFactory.register('hbar', Hbar.createInstance);
  coinFactory.register('hteth', Hteth.createInstance);
  coinFactory.register('lnbtc', Lnbtc.createInstance);
  coinFactory.register('ltc', Ltc.createInstance);
  coinFactory.register('mon', Mon.createInstance);
  coinFactory.register('icp', Icp.createInstance);
  coinFactory.register('initia', Initia.createInstance);
  coinFactory.register('injective', Injective.createInstance);
  coinFactory.register('iota', Iota.createInstance);
  coinFactory.register('islm', Islm.createInstance);
  coinFactory.register('kaspa', Kaspa.createInstance);
  coinFactory.register('near', Near.createInstance);
  coinFactory.register('oas', Oas.createInstance);
  coinFactory.register('ofc', Ofc.createInstance);
  coinFactory.register('opeth', Opeth.createInstance);
  coinFactory.register('osmo', Osmo.createInstance);
  coinFactory.register('pearl', Pearl.createInstance);
  coinFactory.register('polygon', Polygon.createInstance);
  coinFactory.register('polyx', Polyx.createInstance);
  coinFactory.register('rbtc', Rbtc.createInstance);
  coinFactory.register('thorchain:rune', Rune.createInstance);
  coinFactory.register('sei', Sei.createInstance);
  coinFactory.register('sepeth', Sepeth.createInstance);
  coinFactory.register('sgb', Sgb.createInstance);
  coinFactory.register('sol', Sol.createInstance);
  coinFactory.register('soneium', Soneium.createInstance);
  coinFactory.register('starknet', Starknet.createInstance);
  coinFactory.register('stx', Stx.createInstance);
  coinFactory.register('sui', Sui.createInstance);
  coinFactory.register('susd', Susd.createInstance);
  coinFactory.register('tao', Tao.createInstance);
  coinFactory.register('tempo', Tempo.createInstance);
  coinFactory.register('tia', Tia.createInstance);
  coinFactory.register('ton', Ton.createInstance);
  coinFactory.register('talgo', Talgo.createInstance);
  coinFactory.register('tapechain', Tapechain.createInstance);
  coinFactory.register('tapt', Tapt.createInstance);
  coinFactory.register('tarbeth', Tarbeth.createInstance);
  coinFactory.register('tada', Tada.createInstance);
  coinFactory.register('tasi', Tasi.createInstance);
  coinFactory.register('tatom', Tatom.createInstance);
  coinFactory.register('tavaxc', TavaxC.createInstance);
  coinFactory.register('tavaxp', TavaxP.createInstance);
  coinFactory.register('tbaby', Tbaby.createInstance);
  coinFactory.register('tbch', Tbch.createInstance);
  coinFactory.register('tbcha', Tbcha.createInstance);
  coinFactory.register('tbera', Tbera.createInstance);
  coinFactory.register('tbld', Tbld.createInstance);
  coinFactory.register('tbsc', Tbsc.createInstance);
  coinFactory.register('tbsv', Tbsv.createInstance);
  coinFactory.register('tbtc', Tbtc.createInstance);
  coinFactory.register('tbtcsig', Tbtcsig.createInstance);
  coinFactory.register('tbtc4', Tbtc4.createInstance);
  coinFactory.register('tbtcbgsig', Tbtcbgsig.createInstance);
  coinFactory.register('tbtcstx', Tbtcstx.createInstance);
  coinFactory.register('tbtcstxprivate1', Tbtcstxprivate1.createInstance);
  coinFactory.register('tbtcstxsignet', Tbtcstxsignet.createInstance);
  coinFactory.register('tcanton', Tcanton.createInstance);
  coinFactory.register('tcelo', Tcelo.createInstance);
  coinFactory.register('tcoredao', Tcoredao.createInstance);
  coinFactory.register('tcoreum', Tcoreum.createInstance);
  coinFactory.register('tcronos', Tcronos.createInstance);
  coinFactory.register('tcspr', Tcspr.createInstance);
  coinFactory.register('tdash', Tdash.createInstance);
  coinFactory.register('tdoge', Tdoge.createInstance);
  coinFactory.register('tdot', Tdot.createInstance);
  coinFactory.register('teos', Teos.createInstance);
  coinFactory.register('tetc', Tetc.createInstance);
  coinFactory.register('teth', Teth.createInstance);
  coinFactory.register('tflr', Tflr.createInstance);
  coinFactory.register('tflrp', Flrp.createInstance);
  coinFactory.register('tmon', Tmon.createInstance);
  coinFactory.register('thash', Thash.createInstance);
  coinFactory.register('thbar', Thbar.createInstance);
  coinFactory.register('ticp', Ticp.createInstance);
  coinFactory.register('tinitia', Tinitia.createInstance);
  coinFactory.register('tinjective', Tinjective.createInstance);
  coinFactory.register('tiota', Iota.createInstance);
  coinFactory.register('tislm', Tislm.createInstance);
  coinFactory.register('tkaspa', Kaspa.createInstance);
  coinFactory.register('tlnbtc', Tlnbtc.createInstance);
  coinFactory.register('tltc', Tltc.createInstance);
  coinFactory.register('tnear', TNear.createInstance);
  coinFactory.register('toas', Toas.createInstance);
  coinFactory.register('topeth', Topeth.createInstance);
  coinFactory.register('tosmo', Tosmo.createInstance);
  coinFactory.register('tpearl', Tpearl.createInstance);
  coinFactory.register('tpolygon', Tpolygon.createInstance);
  coinFactory.register('tpolyx', Tpolyx.createInstance);
  coinFactory.register('trbtc', Trbtc.createInstance);
  coinFactory.register('tsgb', Tsgb.createInstance);
  coinFactory.register('tthorchain:rune', Trune.createInstance);
  coinFactory.register('trx', Trx.createInstance);
  coinFactory.register('tsei', Tsei.createInstance);
  coinFactory.register('tsol', Tsol.createInstance);
  coinFactory.register('tsoneium', Tsoneium.createInstance);
  coinFactory.register('tstarknet', Starknet.createInstance);
  coinFactory.register('tstx', Tstx.createInstance);
  coinFactory.register('tstxsignet', Tstxsignet.createInstance);
  coinFactory.register('tstt', Tstt.createInstance);
  coinFactory.register('tsui', Tsui.createInstance);
  coinFactory.register('tsusd', Tsusd.createInstance);
  coinFactory.register('ttao', Ttao.createInstance);
  coinFactory.register('ttempo', Ttempo.createInstance);
  coinFactory.register('ttia', Ttia.createInstance);
  coinFactory.register('tton', Tton.createInstance);
  coinFactory.register('ttrx', Ttrx.createInstance);
  coinFactory.register('tvet', Tvet.createInstance);
  coinFactory.register('tvfx', Vfx.createInstance);
  coinFactory.register('txdc', Txdc.createInstance);
  coinFactory.register('txlm', Txlm.createInstance);
  coinFactory.register('txrp', Txrp.createInstance);
  coinFactory.register('txtz', Txtz.createInstance);
  coinFactory.register('tzec', Tzec.createInstance);
  coinFactory.register('tzeta', Tzeta.createInstance);
  coinFactory.register('tzketh', Tzketh.createInstance);
  coinFactory.register('twemix', Twemix.createInstance);
  coinFactory.register('tworld', Tworld.createInstance);
  coinFactory.register('vet', Vet.createInstance);
  coinFactory.register('vfx', Vfx.createInstance);
  coinFactory.register('xdc', Xdc.createInstance);
  coinFactory.register('xlm', Xlm.createInstance);
  coinFactory.register('xrp', Xrp.createInstance);
  coinFactory.register('xtz', Xtz.createInstance);
  coinFactory.register('wemix', Wemix.createInstance);
  coinFactory.register('world', World.createInstance);
  coinFactory.register('zec', Zec.createInstance);
  coinFactory.register('zeta', Zeta.createInstance);
  coinFactory.register('zketh', Zketh.createInstance);

  coins
    .filter((coin) => coin.features.includes(CoinFeature.SHARED_EVM_SDK))
    .forEach((coin) => {
      coinFactory.register(coin.name, EvmCoin.createInstance);
    });

  coins
    .filter((coin) => coin.features.includes(CoinFeature.SHARED_COSMOS_SDK))
    .forEach((coin) => {
      coinFactory.register(coin.name, CosmosSharedCoin.createInstance);
    });

  const tokens = getFormattedTokens(coinMap);

  Erc20Token.createTokenConstructors([...tokens.bitcoin.eth.tokens, ...tokens.testnet.eth.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  Erc721Token.createTokenConstructors([...tokens.bitcoin.eth.nfts, ...tokens.testnet.eth.nfts]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  Erc7984Token.createTokenConstructors([
    ...tokens.bitcoin.eth.confidentialTokens,
    ...tokens.testnet.eth.confidentialTokens,
  ]).forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  StellarToken.createTokenConstructors([...tokens.bitcoin.xlm.tokens, ...tokens.testnet.xlm.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  for (const ofcToken of [...tokens.bitcoin.ofc.tokens, ...tokens.testnet.ofc.tokens]) {
    const tokenConstructor = OfcToken.createTokenConstructor(ofcToken);
    coinFactory.register(ofcToken.type, tokenConstructor);
  }

  CeloToken.createTokenConstructors([...tokens.bitcoin.celo.tokens, ...tokens.testnet.celo.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  BscToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  EosToken.createTokenConstructors([...tokens.bitcoin.eos.tokens, ...tokens.testnet.eos.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  AlgoToken.createTokenConstructors([...tokens.bitcoin.algo.tokens, ...tokens.testnet.algo.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  AvaxCToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  PolygonToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  SoneiumToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  ArbethToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  OpethToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  ZkethToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  BeraToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  CoredaoToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  WorldToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  SolToken.createTokenConstructors([...tokens.bitcoin.sol.tokens, ...tokens.testnet.sol.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  CantonToken.createTokenConstructors([...tokens.bitcoin.canton.tokens, ...tokens.testnet.canton.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  HbarToken.createTokenConstructors([...tokens.bitcoin.hbar.tokens, ...tokens.testnet.hbar.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  TrxToken.createTokenConstructors([...tokens.bitcoin.trx.tokens, ...tokens.testnet.trx.tokens]).forEach(
    ({ name, coinConstructor }) => {
      coinFactory.register(name, coinConstructor);
    }
  );

  AdaToken.createTokenConstructors([...tokens.bitcoin.ada.tokens, ...tokens.testnet.ada.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  SuiToken.createTokenConstructors([...tokens.bitcoin.sui.tokens, ...tokens.testnet.sui.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  TaoToken.createTokenConstructors([...tokens.bitcoin.tao.tokens, ...tokens.testnet.tao.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  Tip20Token.createTokenConstructors([...tokens.bitcoin.tempo.tokens, ...tokens.testnet.tempo.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  PolyxToken.createTokenConstructors([...tokens.bitcoin.polyx.tokens, ...tokens.testnet.polyx.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  XrpToken.createTokenConstructors([...tokens.bitcoin.xrp.tokens, ...tokens.testnet.xrp.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  XrpMptToken.createTokenConstructors([...tokens.bitcoin.xrp.mptTokens, ...tokens.testnet.xrp.mptTokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  AptToken.createTokenConstructors([...tokens.bitcoin.apt.tokens, ...tokens.testnet.apt.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  Sip10Token.createTokenConstructors([...tokens.bitcoin.stx.tokens, ...tokens.testnet.stx.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  Nep141Token.createTokenConstructors([...tokens.bitcoin.near.tokens, ...tokens.testnet.near.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  HashToken.createTokenConstructors([...tokens.bitcoin.cosmos.tokens, ...tokens.testnet.cosmos.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  JettonToken.createTokenConstructors([...tokens.bitcoin.ton.tokens, ...tokens.testnet.ton.tokens]).forEach(
    ({ name, coinConstructor }) => coinFactory.register(name, coinConstructor)
  );

  VetToken.createTokenConstructors().forEach(({ name, coinConstructor }) =>
    coinFactory.register(name, coinConstructor)
  );

  FlrToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  MonToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  XdcToken.createTokenConstructors().forEach(({ name, coinConstructor }) => {
    coinFactory.register(name, coinConstructor);
  });

  // Generic ERC20 token registration for coins with SUPPORTS_ERC20 feature.
  // Token configs come from the runtime coin map (statics + AMS), so AMS-only tokens on these
  // families resolve through the family-agnostic EthLikeErc20Token constructor.
  // Only mainnet base coins are iterated: their configs cover both networks, and iterating the
  // testnet siblings would re-register the same token names with testnet-derived coinNames.
  const evmErc20TokensByFamily = getEvmTokensByFamily(coinMap, TokenTypeEnum.ERC20);
  coins
    .filter(
      (coin) =>
        coin.features.includes(CoinFeature.SUPPORTS_ERC20) && !coin.isToken && coin.network.type === NetworkType.MAINNET
    )
    .forEach((coin) => {
      const coinNames = {
        Mainnet: `${coin.name}`,
        Testnet: `t${coin.name}`,
      };

      EthLikeErc20Token.createTokenConstructors(coinNames, evmErc20TokensByFamily[coin.family] ?? []).forEach(
        ({ name, coinConstructor }) => {
          coinFactory.register(name, coinConstructor);
        }
      );
    });

  // Generic ERC721 token registration for coins with SUPPORTS_ERC721 feature
  const evmErc721TokensByFamily = getEvmTokensByFamily(coinMap, TokenTypeEnum.ERC721);
  coins
    .filter(
      (coin) =>
        coin.features.includes(CoinFeature.SUPPORTS_ERC721) &&
        !coin.isToken &&
        coin.network.type === NetworkType.MAINNET
    )
    .forEach((coin) => {
      const coinNames = {
        Mainnet: `${coin.name}`,
        Testnet: `t${coin.name}`,
      };

      EthLikeErc721Token.createTokenConstructors(coinNames, evmErc721TokensByFamily[coin.family] ?? []).forEach(
        ({ name, coinConstructor }) => {
          coinFactory.register(name, coinConstructor);
        }
      );
    });

  // AMS-only tokens on EVM families whose base coin does not carry SUPPORTS_ERC20 (legacy
  // families with per-family token classes, e.g. bsc, polygon, arbeth, ...) are not covered by
  // the loop above. Register them through the family-agnostic EthLikeErc20Token /
  // EthLikeErc721Token constructors, skipping names that already have a constructor so bundled
  // statics tokens keep their family-specific class.
  const registerDynamicEvmTokens = (
    evmTokensByFamily: { [family: string]: EthLikeTokenConfig[] },
    TokenClass: typeof EthLikeErc20Token | typeof EthLikeErc721Token
  ): void => {
    for (const [family, familyTokens] of Object.entries(evmTokensByFamily)) {
      const baseCoin = coins.getOrUndefined(family);
      // The generic token classes resolve their statics base coin by name, so skip families
      // without a statics base coin (dynamically onboarded chains are out of scope here).
      if (!baseCoin || baseCoin.isToken || baseCoin.features.includes(CoinFeature.SUPPORTS_ERC20)) {
        continue;
      }
      const coinNames = { Mainnet: family, Testnet: `t${family}` };
      for (const tokenConfig of familyTokens) {
        if (coinFactory.hasCoinConstructor(tokenConfig.type)) {
          continue;
        }
        const tokenConstructor = TokenClass.createTokenConstructor(tokenConfig, coinNames);
        coinFactory.register(tokenConfig.type, tokenConstructor);
        coinFactory.register(tokenConfig.tokenContractAddress, tokenConstructor);
      }
    }
  };
  registerDynamicEvmTokens(evmErc20TokensByFamily, EthLikeErc20Token);
  registerDynamicEvmTokens(evmErc721TokensByFamily, EthLikeErc721Token);
}

export function getCoinConstructor(coinName: string): CoinConstructor | undefined {
  const evmCoins = coins.filter((coin) => coin.features.includes(CoinFeature.SHARED_EVM_SDK));
  const cosmosSharedCoins = coins.filter((coin) => coin.features.includes(CoinFeature.SHARED_COSMOS_SDK));
  if (evmCoins.has(coinName)) {
    return EvmCoin.createInstance;
  }
  if (cosmosSharedCoins.has(coinName)) {
    return CosmosSharedCoin.createInstance;
  }
  switch (coinName) {
    case 'ada':
      return Ada.createInstance;
    case 'algo':
      return Algo.createInstance;
    case 'apechain':
      return Apechain.createInstance;
    case 'apt':
      return Apt.createInstance;
    case 'arbeth':
      return Arbeth.createInstance;
    case 'asi':
      return Asi.createInstance;
    case 'atom':
      return Atom.createInstance;
    case 'avaxc':
      return AvaxC.createInstance;
    case 'avaxp':
      return AvaxP.createInstance;
    case 'baby':
      return Baby.createInstance;
    case 'bch':
      return Bch.createInstance;
    case 'bcha':
      return Bcha.createInstance;
    case 'bera':
      return Bera.createInstance;
    case 'bld':
      return Bld.createInstance;
    case 'bsc':
      return Bsc.createInstance;
    case 'bsv':
      return Bsv.createInstance;
    case 'btc':
      return Btc.createInstance;
    case 'btg':
      return Btg.createInstance;
    case 'canton':
      return Canton.createInstance;
    case 'celo':
      return Celo.createInstance;
    case 'coredao':
      return Coredao.createInstance;
    case 'coreum':
      return Coreum.createInstance;
    case 'cronos':
      return Cronos.createInstance;
    case 'cspr':
      return Cspr.createInstance;
    case 'dash':
      return Dash.createInstance;
    case 'doge':
      return Doge.createInstance;
    case 'dot':
      return Dot.createInstance;
    case 'eos':
      return Eos.createInstance;
    case 'etc':
      return Etc.createInstance;
    case 'eth':
      return Eth.createInstance;
    case 'ethw':
      return Ethw.createInstance;
    case 'baseeth':
      return EthLikeCoin.createInstance;
    case 'opbnb':
      return EthLikeCoin.createInstance;
    case 'fantom':
      return EthLikeCoin.createInstance;
    case 'cotieth':
      return EthLikeCoin.createInstance;
    case 'tbaseeth':
      return TethLikeCoin.createInstance;
    case 'topbnb':
      return TethLikeCoin.createInstance;
    case 'tfantom':
      return TethLikeCoin.createInstance;
    case 'tcotieth':
      return TethLikeCoin.createInstance;
    case 'flr':
      return Flr.createInstance;
    case 'flrp':
      return Flrp.createInstance;
    case 'gteth':
      return Gteth.createInstance;
    case 'hash':
      return Hash.createInstance;
    case 'hbar':
      return Hbar.createInstance;
    case 'hteth':
      return Hteth.createInstance;
    case 'lnbtc':
      return Lnbtc.createInstance;
    case 'ltc':
      return Ltc.createInstance;
    case 'mon':
      return Mon.createInstance;
    case 'icp':
      return Icp.createInstance;
    case 'initia':
      return Initia.createInstance;
    case 'injective':
      return Injective.createInstance;
    case 'iota':
      return Iota.createInstance;
    case 'islm':
      return Islm.createInstance;
    case 'kaspa':
      return Kaspa.createInstance;
    case 'near':
      return Near.createInstance;
    case 'oas':
      return Oas.createInstance;
    case 'ofc':
      return Ofc.createInstance;
    case 'opeth':
      return Opeth.createInstance;
    case 'osmo':
      return Osmo.createInstance;
    case 'pearl':
      return Pearl.createInstance;
    case 'polygon':
      return Polygon.createInstance;
    case 'polyx':
      return Polyx.createInstance;
    case 'rbtc':
      return Rbtc.createInstance;
    case 'thorchain:rune':
      return Rune.createInstance;
    case 'sei':
      return Sei.createInstance;
    case 'sepeth':
      return Sepeth.createInstance;
    case 'sgb':
      return Sgb.createInstance;
    case 'sol':
      return Sol.createInstance;
    case 'soneium':
      return Soneium.createInstance;
    case 'starknet':
      return Starknet.createInstance;
    case 'stx':
      return Stx.createInstance;
    case 'sui':
      return Sui.createInstance;
    case 'susd':
      return Susd.createInstance;
    case 'tao':
      return Tao.createInstance;
    case 'tempo':
      return Tempo.createInstance;
    case 'tia':
      return Tia.createInstance;
    case 'ton':
      return Ton.createInstance;
    case 'talgo':
      return Talgo.createInstance;
    case 'tapechain':
      return Tapechain.createInstance;
    case 'tapt':
      return Tapt.createInstance;
    case 'tarbeth':
      return Tarbeth.createInstance;
    case 'tada':
      return Tada.createInstance;
    case 'tasi':
      return Tasi.createInstance;
    case 'tatom':
      return Tatom.createInstance;
    case 'tavaxc':
      return TavaxC.createInstance;
    case 'tavaxp':
      return TavaxP.createInstance;
    case 'tbaby':
      return Tbaby.createInstance;
    case 'tbch':
      return Tbch.createInstance;
    case 'tbcha':
      return Tbcha.createInstance;
    case 'tbera':
      return Tbera.createInstance;
    case 'tbld':
      return Tbld.createInstance;
    case 'tbsc':
      return Tbsc.createInstance;
    case 'tbsv':
      return Tbsv.createInstance;
    case 'tbtc':
      return Tbtc.createInstance;
    case 'tbtcsig':
      return Tbtcsig.createInstance;
    case 'tbtc4':
      return Tbtc4.createInstance;
    case 'tbtcbgsig':
      return Tbtcbgsig.createInstance;
    case 'tcanton':
      return Tcanton.createInstance;
    case 'tcelo':
      return Tcelo.createInstance;
    case 'tcoredao':
      return Tcoredao.createInstance;
    case 'tcoreum':
      return Tcoreum.createInstance;
    case 'tcronos':
      return Tcronos.createInstance;
    case 'tcspr':
      return Tcspr.createInstance;
    case 'tdash':
      return Tdash.createInstance;
    case 'tdoge':
      return Tdoge.createInstance;
    case 'tdot':
      return Tdot.createInstance;
    case 'teos':
      return Teos.createInstance;
    case 'tetc':
      return Tetc.createInstance;
    case 'teth':
      return Teth.createInstance;
    case 'tflr':
      return Tflr.createInstance;
    case 'tflrp':
      return Flrp.createInstance;
    case 'tmon':
      return Tmon.createInstance;
    case 'thash':
      return Thash.createInstance;
    case 'thbar':
      return Thbar.createInstance;
    case 'ticp':
      return Ticp.createInstance;
    case 'tinitia':
      return Tinitia.createInstance;
    case 'tinjective':
      return Tinjective.createInstance;
    case 'tiota':
      return Iota.createInstance;
    case 'tislm':
      return Tislm.createInstance;
    case 'tkaspa':
      return Kaspa.createInstance;
    case 'tlnbtc':
      return Tlnbtc.createInstance;
    case 'tltc':
      return Tltc.createInstance;
    case 'tnear':
      return TNear.createInstance;
    case 'toas':
      return Toas.createInstance;
    case 'topeth':
      return Topeth.createInstance;
    case 'tosmo':
      return Tosmo.createInstance;
    case 'tpearl':
      return Tpearl.createInstance;
    case 'tpolygon':
      return Tpolygon.createInstance;
    case 'tpolyx':
      return Tpolyx.createInstance;
    case 'trbtc':
      return Trbtc.createInstance;
    case 'tsgb':
      return Tsgb.createInstance;
    case 'tthorchain:rune':
      return Trune.createInstance;
    case 'trx':
      return Trx.createInstance;
    case 'tsei':
      return Tsei.createInstance;
    case 'tsol':
      return Tsol.createInstance;
    case 'tsoneium':
      return Tsoneium.createInstance;
    case 'tstarknet':
      return Starknet.createInstance;
    case 'tstx':
      return Tstx.createInstance;
    case 'tstxsignet':
      return Tstxsignet.createInstance;
    case 'tstt':
      return Tstt.createInstance;
    case 'tsui':
      return Tsui.createInstance;
    case 'tsusd':
      return Tsusd.createInstance;
    case 'ttao':
      return Ttao.createInstance;
    case 'ttempo':
      return Ttempo.createInstance;
    case 'ttia':
      return Ttia.createInstance;
    case 'tton':
      return Tton.createInstance;
    case 'ttrx':
      return Ttrx.createInstance;
    case 'tvet':
      return Tvet.createInstance;
    case 'tvfx':
      return Vfx.createInstance;
    case 'txdc':
      return Txdc.createInstance;
    case 'txlm':
      return Txlm.createInstance;
    case 'txrp':
      return Txrp.createInstance;
    case 'txtz':
      return Txtz.createInstance;
    case 'tzec':
      return Tzec.createInstance;
    case 'tzeta':
      return Tzeta.createInstance;
    case 'tzketh':
      return Tzketh.createInstance;
    case 'twemix':
      return Twemix.createInstance;
    case 'tworld':
      return Tworld.createInstance;
    case 'vet':
      return Vet.createInstance;
    case 'vfx':
      return Vfx.createInstance;
    case 'xdc':
      return Xdc.createInstance;
    case 'xlm':
      return Xlm.createInstance;
    case 'xrp':
      return Xrp.createInstance;
    case 'xtz':
      return Xtz.createInstance;
    case 'wemix':
      return Wemix.createInstance;
    case 'world':
      return World.createInstance;
    case 'zec':
      return Zec.createInstance;
    case 'zeta':
      return Zeta.createInstance;
    case 'zketh':
      return Zketh.createInstance;
    default: {
      const fiatConfig = allFiatCoins.find((c) => c.chain === coinName);
      if (fiatConfig) {
        return Fiat.createConstructor(fiatConfig);
      }
      return undefined;
    }
  }
}

export function getTokenConstructor(
  tokenConfig: TokenConfig,
  staticsCoin?: Readonly<StaticsBaseCoin>
): CoinConstructor | undefined {
  const coin = coins.getOrUndefined(tokenConfig.coin);
  const supportsErc20 = coin?.features.includes(CoinFeature.SUPPORTS_ERC20);
  const supportsErc721 = coin?.features.includes(CoinFeature.SUPPORTS_ERC721);
  // Preserve the token kind from the source statics coin: families supporting both ERC20 and
  // ERC721 (e.g. hbarevm) cannot be discriminated from the token config or feature flags alone.
  const isErc721Token = staticsCoin instanceof EthLikeERC721Token;
  const GenericTokenClass =
    isErc721Token || (supportsErc721 && !supportsErc20) ? EthLikeErc721Token : EthLikeErc20Token;

  if ('network' in tokenConfig && tokenConfig.network === 'Mainnet' && (supportsErc20 || isErc721Token)) {
    return GenericTokenClass.createTokenConstructor(tokenConfig as EthLikeTokenConfig, {
      Mainnet: tokenConfig.coin,
      Testnet: `t${tokenConfig.coin}`,
    });
  }

  if ('network' in tokenConfig && tokenConfig.network === 'Mainnet' && supportsErc721) {
    return GenericTokenClass.createTokenConstructor(tokenConfig as EthLikeTokenConfig, {
      Mainnet: tokenConfig.coin,
      Testnet: `t${tokenConfig.coin}`,
    });
  }

  switch (tokenConfig.coin) {
    case 'eth':
    case 'hteth': {
      const staticCoin = coins.getOrUndefined(tokenConfig.type);
      if (staticCoin instanceof Erc7984Coin) {
        return Erc7984Token.createTokenConstructor(tokenConfig as Erc7984TokenConfig);
      } else if (tokenConfig.type.includes('erc721')) {
        return Erc721Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
      } else {
        return Erc20Token.createTokenConstructor(tokenConfig as Erc20TokenConfig);
      }
    }
    case 'xlm':
    case 'txlm':
      return StellarToken.createTokenConstructor(tokenConfig as StellarTokenConfig);
    case 'ofc':
      return OfcToken.createTokenConstructor(tokenConfig as OfcTokenConfig);
    case 'celo':
    case 'tcelo':
      return CeloToken.createTokenConstructor(tokenConfig as CeloTokenConfig);
    case 'bsc':
    case 'tbsc':
      return BscToken.createTokenConstructor(tokenConfig as Erc20TokenConfig);
    case 'eos':
    case 'teos':
      return EosToken.createTokenConstructor(tokenConfig as EosTokenConfig);
    case 'algo':
    case 'talgo':
      return AlgoToken.createTokenConstructor(tokenConfig as AlgoTokenConfig);
    case 'avaxc':
    case 'tavaxc':
      return AvaxCToken.createTokenConstructor(tokenConfig as AvaxcTokenConfig);
    case 'polygon':
    case 'tpolygon':
      return PolygonToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'soneium':
    case 'tsoneium':
      return SoneiumToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'arbeth':
    case 'tarbeth':
      return ArbethToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'opeth':
    case 'topeth':
      return OpethToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'zketh':
    case 'tzketh':
      return ZkethToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'zksyncera':
    case 'tzksyncera': {
      const zksynceraCoinNames = { Mainnet: 'zksyncera', Testnet: 'tzksyncera' };
      return EthLikeErc20Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig, zksynceraCoinNames);
    }
    case 'bera':
    case 'tbera':
      return BeraToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'baseeth':
    case 'tbaseeth':
      const coinNames = { Mainnet: 'baseeth', Testnet: 'tbaseeth' };
      return EthLikeErc20Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig, coinNames);
    case 'opbnb':
    case 'topbnb':
      const opbnbCoinNames = { Mainnet: 'opbnb', Testnet: 'topbnb' };
      return EthLikeErc20Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig, opbnbCoinNames);
    case 'coredao':
    case 'tcoredao':
      return CoredaoToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'world':
    case 'tworld':
      return WorldToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'sol':
    case 'tsol':
      return SolToken.createTokenConstructor(tokenConfig as SolTokenConfig);
    case 'hbar':
    case 'thbar':
      return HbarToken.createTokenConstructor(tokenConfig as HbarTokenConfig);
    case 'trx':
    case 'ttrx':
      return TrxToken.createTokenConstructor(tokenConfig as TrxTokenConfig);
    case 'ada':
    case 'tada':
      return AdaToken.createTokenConstructor(tokenConfig as AdaTokenConfig);
    case 'sui':
    case 'tsui':
      return SuiToken.createTokenConstructor(tokenConfig as SuiTokenConfig);
    case 'tao':
    case 'ttao':
      return TaoToken.createTokenConstructor(tokenConfig as TaoTokenConfig);
    case 'tempo':
    case 'ttempo':
      return Tip20Token.createTokenConstructor(tokenConfig as Tip20TokenConfig);
    case 'polyx':
    case 'tpolyx':
      return PolyxToken.createTokenConstructor(tokenConfig as PolyxTokenConfig);
    case 'xrp':
    case 'txrp':
      if ('canTransfer' in tokenConfig) {
        return XrpMptToken.createTokenConstructor(tokenConfig as XrpMptTokenConfig);
      }
      return XrpToken.createTokenConstructor(tokenConfig as XrpTokenConfig);
    case 'apt':
    case 'tapt':
      return AptToken.createTokenConstructor(tokenConfig as AptTokenConfig);
    case 'flow':
    case 'tflow': {
      const coinNames = { Mainnet: 'flow', Testnet: 'tflow' };
      return EthLikeErc20Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig, coinNames);
    }
    case 'seievm':
    case 'tseievm': {
      const coinNames = { Mainnet: 'seievm', Testnet: 'tseievm' };
      return EthLikeErc20Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig, coinNames);
    }
    case 'lineaeth':
    case 'tlineaeth': {
      const coinNames = { Mainnet: 'lineaeth', Testnet: 'tlineaeth' };
      return EthLikeErc20Token.createTokenConstructor(tokenConfig as EthLikeTokenConfig, coinNames);
    }
    case 'stx':
    case 'tstx':
    case 'tstxsignet':
      return Sip10Token.createTokenConstructor(tokenConfig as Sip10TokenConfig);
    case 'near':
    case 'tnear':
      return Nep141Token.createTokenConstructor(tokenConfig as Nep141TokenConfig);
    case 'vet':
    case 'tvet':
      return VetToken.createTokenConstructor(tokenConfig as VetTokenConfig);
    case 'hash':
    case 'thash':
      return HashToken.createTokenConstructor(tokenConfig as CosmosTokenConfig);
    case 'flr':
    case 'tflr':
      return FlrToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'ton':
    case 'tton':
      return JettonToken.createTokenConstructor(tokenConfig as JettonTokenConfig);
    case 'mon':
    case 'tmon':
      return MonToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'xdc':
    case 'txdc':
      return XdcToken.createTokenConstructor(tokenConfig as EthLikeTokenConfig);
    case 'canton':
    case 'tcanton':
      return CantonToken.createTokenConstructor(tokenConfig as CantonTokenConfig);
    default: {
      // Generic EVM fallthrough: tokens on families whose base coin supports ERC20/ERC721 but
      // which have no case above (e.g. testnet tokens on newly added EVM families). Resolves
      const baseCoin = coins.getOrUndefined(tokenConfig.coin);
      // ERC20/ERC721 support is a family-level property; the testnet sibling of a mainnet base
      // coin does not always carry the feature flags itself, so resolve the mainnet family coin.
      const familyBaseCoin =
        baseCoin && baseCoin.network.type === NetworkType.MAINNET
          ? baseCoin
          : baseCoin && coins.getOrUndefined(baseCoin.family);
      const supportsErc20 = familyBaseCoin?.features.includes(CoinFeature.SUPPORTS_ERC20);
      const supportsErc721 = familyBaseCoin?.features.includes(CoinFeature.SUPPORTS_ERC721);
      if (familyBaseCoin && 'network' in tokenConfig && (supportsErc20 || supportsErc721 || isErc721Token)) {
        // Only the entry matching the token's own network is read by the token constructor;
        // derive the sibling name from the base coin so both entries are valid.
        const coinNames = { Mainnet: familyBaseCoin.name, Testnet: `t${familyBaseCoin.name}` };
        const TokenClass = isErc721Token || (supportsErc721 && !supportsErc20) ? EthLikeErc721Token : EthLikeErc20Token;
        return TokenClass.createTokenConstructor(tokenConfig as EthLikeTokenConfig, coinNames);
      }
      return undefined;
    }
  }
}

export const GlobalCoinFactory: CoinFactory = new CoinFactory();

registerCoinConstructors(GlobalCoinFactory);
