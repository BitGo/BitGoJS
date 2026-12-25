import {
  ofc,
  tofc,
  ofcsolToken,
  tofcsolToken,
  tofcTronToken,
  ofcTronToken,
  ofcXrpToken,
  tofcXrpToken,
  ofcStxToken,
  ofcStellarToken,
  tofcStellarToken,
  ofcBscToken,
  tofcBscToken,
  ofcAvaxErc20,
  tofcAvaxErc20,
  ofcArbethErc20,
  tofcArbethErc20,
  ofcOpethErc20,
  ofcPolygonErc20,
  tofcPolygonErc20,
  ofcAlgoToken,
  tofcAlgoToken,
  ofcHederaToken,
  tofcHederaToken,
  ofcaptToken,
  tofcStxToken,
  ofcnep141Token,
  tofcnep141Token,
  ofcWorldErc20,
  tofcWorldErc20,
  ofcCoredaoErc20,
  tofcCoredaoErc20,
  ofcVetToken,
  tofcVetToken,
  ofcHashToken,
  tofcHashToken,
  tofcaptToken,
  ofcTonToken,
  tofcTonToken,
  ofcSuiToken,
  tofcSuiToken,
  ofcTempoToken,
  tofcTempoToken,
  ofcAdaToken,
  tofcAdaToken,
  ofcCantonToken,
  tofcCantonToken,
  OfcCoin,
} from '../ofc';
import { UnderlyingAsset, CoinKind, CoinFeature } from '../base';

import {
  SOL_TOKEN_FEATURES,
  SOL_OFC_TOKEN_FEATURES,
  APT_OFC_TOKEN_FEATURES,
  ACCOUNT_COIN_DEFAULT_FEATURES,
  ACCOUNT_COIN_DEFAULT_FEATURES_TRUST_ONLY,
} from '../coinFeatures';

export const ofcCoins = [
  ofc('837f0cab-cad1-4510-a8e4-f2c60e1a8760', 'ofcusd', 'USD', 2, UnderlyingAsset.USD, CoinKind.FIAT, [
    ...OfcCoin.DEFAULT_FEATURES.filter((feature) => feature !== CoinFeature.CUSTODY_BITGO_INDIA),
    CoinFeature.RESTRICTED_BITGO_INDIA,
  ]),
  ofc('798f2a7c-23fd-4e16-9fe5-6bf47ca438a0', 'ofceur', 'Euro', 2, UnderlyingAsset.EUR, CoinKind.FIAT),
  ofc('f37bbb72-adfe-4d06-90dc-afd0aa34aadd', 'ofcgbp', 'Pound Sterling', 2, UnderlyingAsset.GBP, CoinKind.FIAT),
  ofc('5d6ec3ce-b06f-4233-ad8c-27860e2d3cf9', 'ofcinr', 'Indian Rupee', 2, UnderlyingAsset.INR, CoinKind.FIAT),
  ofc('60778b32-3497-4e45-895a-3f0bd3a2f475', 'ofcsgd', 'Singapore Dollar', 2, UnderlyingAsset.SGD, CoinKind.FIAT),
  ofc(
    'fe742061-8838-4b32-ab64-d328ca587feb',
    'ofcaed',
    'United Arab Emirates Dirham',
    2,
    UnderlyingAsset.AED,
    CoinKind.FIAT
  ),
  ofc('9b4735da-870e-4e44-b7fa-3cc497fadd54', 'ofccad', 'Canadian Dollar', 2, UnderlyingAsset.CAD, CoinKind.FIAT),
  ofc('29a4cd8c-c494-4e9b-888e-9e931222b77a', 'ofcaud', 'Australian Dollar', 2, UnderlyingAsset.AUD, CoinKind.FIAT),
  ofc('f9d13abf-dc53-4f02-852e-a5b443795378', 'ofchkd', 'Hong Kong Dollar', 2, UnderlyingAsset.HKD, CoinKind.FIAT),
  ofc('afae9933-921b-4461-8d79-146f69def709', 'ofcchf', 'Swiss Franc', 2, UnderlyingAsset.CHF, CoinKind.FIAT),
  ofc('a25d6967-75d8-4e28-8e9c-fcb58a145aea', 'ofcsek', 'Swedish Krona', 2, UnderlyingAsset.SEK, CoinKind.FIAT),
  ofc('6968423c-befb-42a1-9dbb-629be705fad4', 'ofcnok', 'Norwegian Krone', 2, UnderlyingAsset.NOK, CoinKind.FIAT),
  ofc('f4f2c3b2-f9b3-4f4b-9e34-dd4a31e66d36', 'ofcjpy', 'Japanese Yen', 0, UnderlyingAsset.JPY, CoinKind.FIAT),
  ofc('f6cbeb79-9483-4d29-b1b1-98e4d09f3e70', 'ofccny', 'Chinese Yuan', 2, UnderlyingAsset.CNY, CoinKind.FIAT),
  ofc('7eff0f3d-417c-458a-aba4-71df7bf1bee1', 'ofcnzd', 'New Zealand Dollar', 2, UnderlyingAsset.NZD, CoinKind.FIAT),
  ofc('9aa35674-3576-4e4e-ae17-34c656c66306', 'ofcidr', 'Indonesian Rupiah', 2, UnderlyingAsset.IDR, CoinKind.FIAT),
  ofc('e3d9cbfc-ec00-4b92-8566-85b9cd3a5194', 'ofckrw', 'South Korean Won', 0, UnderlyingAsset.KRW, CoinKind.FIAT),
  ofc('0bdf4c58-dd2e-4f6a-8808-0e38c117eabc', 'ofczar', 'South African Rand', 2, UnderlyingAsset.ZAR, CoinKind.FIAT),
  ofc(
    '71c2203c-59ba-45ba-9280-ec94b9c4e44f',
    'ofcavaxc',
    'Avalanche C-Chain',
    18,
    UnderlyingAsset.AVAXC,
    CoinKind.CRYPTO
  ),
  ofc('b16e03eb-c5e9-4814-bf30-bb9c33aa5a86', 'ofccspr', 'Casper', 9, UnderlyingAsset.CSPR, CoinKind.CRYPTO),
  ofc('cbcaf7c2-9426-4448-a8ef-88ef32c8b855', 'ofcnear', 'Near', 24, UnderlyingAsset.NEAR, CoinKind.CRYPTO),
  ofc('167e2bce-a7a8-4d0e-aa14-e9fe1a63a854', 'ofcbtc', 'Bitcoin', 8, UnderlyingAsset.BTC, CoinKind.CRYPTO),
  ofc('138e7dca-2fb9-41c3-97e9-14a3fcbeb252', 'ofceth', 'Ether', 18, UnderlyingAsset.ETH, CoinKind.CRYPTO),
  ofc('044db0b9-9d8f-4b72-ad20-bdb1a4157ccd', 'ofcltc', 'Litecoin', 8, UnderlyingAsset.LTC, CoinKind.CRYPTO),
  ofc('a36fd909-3dcb-464d-bc9c-de59e4f5f9e9', 'ofcdash', 'Dash', 8, UnderlyingAsset.DASH, CoinKind.CRYPTO),
  ofc('1d4b178b-31d6-4bf2-9f70-43d16a62a1b7', 'ofczec', 'ZCash', 8, UnderlyingAsset.ZEC, CoinKind.CRYPTO),
  ofc('ab52081f-ab09-4eb5-b9a9-ebfaee92caaa', 'ofcxrp', 'Ripple', 6, UnderlyingAsset.XRP, CoinKind.CRYPTO),
  ofc('c214bc45-7540-4270-8d89-e55d541448dd', 'ofcxlm', 'Stellar', 7, UnderlyingAsset.XLM, CoinKind.CRYPTO),
  ofc('64de501c-5cac-47a7-b0e4-ec2cf6fca483', 'ofcbch', 'Bitcoin Cash', 8, UnderlyingAsset.BCH, CoinKind.CRYPTO),
  ofc('ca88f60c-1f43-466e-b529-362d8f1c3089', 'ofcalgo', 'Algorand', 6, UnderlyingAsset.ALGO, CoinKind.CRYPTO),
  ofc('5036883f-67aa-4d61-8cff-931392c4d43d', 'ofcbtg', 'Bitcoin Gold', 8, UnderlyingAsset.BTG, CoinKind.CRYPTO),
  ofc('afa494f3-a56d-4b81-991d-066b4aae181c', 'ofcbsv', 'Bitcoin SV', 8, UnderlyingAsset.BSV, CoinKind.CRYPTO),
  ofc('5b206383-7b8c-4199-8456-71e7a84527d5', 'ofcdot', 'Polkadot', 10, UnderlyingAsset.DOT, CoinKind.CRYPTO),
  ofc('f1ed2667-fed1-4db8-87f5-061282d6147b', 'ofceos', 'Eos', 4, UnderlyingAsset.EOS, CoinKind.CRYPTO),
  ofc('6933eef0-7d11-498e-b810-5884b6efae2a', 'ofcsbet', 'SportBet SBET', 4, UnderlyingAsset.EOS_SBET, CoinKind.CRYPTO),
  ofc('6c0714f3-fb74-4bb7-b17d-e34e48821890', 'ofcetc', 'Ethereum Classic', 18, UnderlyingAsset.ETC, CoinKind.CRYPTO),
  ofc('49bc92d3-3085-4124-bdb3-df86385dd9b5', 'ofcstx', 'Stacks', 6, UnderlyingAsset.STX, CoinKind.CRYPTO),
  ofc('181974a6-b042-460e-acec-46733f8af941', 'ofchbar', 'Hedera', 8, UnderlyingAsset.HBAR, CoinKind.CRYPTO),
  ofc('140ac16e-e39a-49d0-ae69-60019ff35727', 'ofcbld', 'Agoric', 6, UnderlyingAsset.BLD, CoinKind.CRYPTO),
  ofc('8b4f4051-b447-479b-bc3e-88e30a496599', 'ofcbaby', 'Babylon', 6, UnderlyingAsset.BABY, CoinKind.CRYPTO),
  ofc('74cc3b48-25be-4477-8782-cbb1ea070eab', 'ofccronos', 'Cronos POS', 8, UnderlyingAsset.CRONOS, CoinKind.CRYPTO),
  ofc('273f9166-b72d-420f-bc10-61a36e27b909', 'ofcinitia', 'Initia', 6, UnderlyingAsset.INITIA, CoinKind.CRYPTO),
  ofc('c4f6ac74-dc03-47bd-bb47-f2008b414ea2', 'ofcasi', 'Fetch Native', 18, UnderlyingAsset.ASI, CoinKind.CRYPTO),
  ofc('94b17da0-9c6f-40d9-a39b-432f562f4c03', 'ofcmantra', 'Mantra', 6, UnderlyingAsset.MANTRA, CoinKind.CRYPTO),
  ofc('220b2568-e996-40d1-af2c-fc4f79019069', 'ofctia', 'Celestia', 6, UnderlyingAsset.TIA, CoinKind.CRYPTO),
  ofc('3ad9a2e0-a8f4-4673-9177-35e855929eb6', 'ofcatom', 'Cosmos Hub ATOM', 6, UnderlyingAsset.ATOM, CoinKind.CRYPTO),
  ofc(
    'd7cced3c-285a-4a2c-8212-cf959fd15db3',
    'ofcinjective',
    'Injective',
    18,
    UnderlyingAsset.INJECTIVE,
    CoinKind.CRYPTO
  ),
  ofc('3977b3bd-abf2-476b-9d2a-4666d3b0aa10', 'ofcosmo', 'Osmosis', 6, UnderlyingAsset.OSMO, CoinKind.CRYPTO),
  ofc(
    'd99c0388-f72c-4673-b2ec-e063df412a0b',
    'ofckavacosmos',
    'Kava Cosmos',
    6,
    UnderlyingAsset.KAVACOSMOS,
    CoinKind.CRYPTO
  ),
  ofc(
    '67d3bade-7a8d-486d-8148-4d03ce7d72fa',
    'ofcdydxcosmos',
    'dYdX Cosmos',
    18,
    UnderlyingAsset.DYDXCOSMOS,
    CoinKind.CRYPTO
  ),
  ofc('5958e6e9-c6d7-4372-8d1d-c681f595c481', 'ofchash', 'Provenance', 9, UnderlyingAsset.HASH, CoinKind.CRYPTO),
  ofc('4616eb4e-9244-449c-a503-02cb2d715b2c', 'ofcsei', 'Sei', 6, UnderlyingAsset.SEI, CoinKind.CRYPTO),
  ofc('50a00889-47d2-44b5-8dc8-1fb3b4f47b86', 'ofczeta', 'Zeta', 18, UnderlyingAsset.ZETA, CoinKind.CRYPTO),
  ofc('03df4c0c-12be-4b24-b3c3-c59be198711b', 'ofcbsc', 'Native BNB', 18, UnderlyingAsset.BSC, CoinKind.CRYPTO),
  ofc('7b79bc25-5497-4350-b961-4bbed2bea994', 'ofcsui', 'Sui', 9, UnderlyingAsset.SUI, CoinKind.CRYPTO),
  ofc('31bae66e-a135-42f9-b9d3-1623ab9c7ecc', 'ofctrx', 'Tron', 6, UnderlyingAsset.TRX, CoinKind.CRYPTO),
  ofc('dbbceebe-9096-4d7b-ae9e-31eb8a3dc5ca', 'ofcsol', 'Solana', 9, UnderlyingAsset.SOL, CoinKind.CRYPTO),
  ofc('07301a34-7e47-417e-a2cb-00ef609d59a1', 'ofcdoge', 'Dogecoin', 8, UnderlyingAsset.DOGE, CoinKind.CRYPTO),
  ofc('50bdb846-4f05-4267-ab59-31764e82fea7', 'ofcpearl', 'Pearl', 8, UnderlyingAsset.PEARL, CoinKind.CRYPTO),
  tofc('2e091453-74ea-4de6-8970-920fb148f848', 'ofctpearl', 'Test Pearl', 8, UnderlyingAsset.PEARL, CoinKind.CRYPTO),
  ofc('db4105d2-fc08-444a-920e-74e79dfdad73', 'ofcstarknet', 'Starknet', 18, UnderlyingAsset.STARKNET, CoinKind.CRYPTO),
  tofc(
    'b4485cab-9347-4a89-b6f2-8fd859a589bc',
    'ofctstarknet',
    'Testnet Starknet',
    18,
    UnderlyingAsset.STARKNET,
    CoinKind.CRYPTO
  ),
  ofc('5beca519-4479-4878-8e8a-a910226438c0', 'ofcada', 'Cardano', 6, UnderlyingAsset.ADA, CoinKind.CRYPTO),
  ofc(
    'e9b7ae6f-f893-44e6-87db-1bbb1469a3d6',
    'ofcpolygon',
    'Polygon (MATIC native)',
    18,
    UnderlyingAsset.POLYGON,
    CoinKind.CRYPTO
  ),
  ofc(
    'd3c07741-d4cd-4013-9884-653f437bbfd7',
    'ofcarbeth',
    'Arbitrum Ethereum (L2 Chain)',
    18,
    UnderlyingAsset.ARBETH,
    CoinKind.CRYPTO
  ),
  ofc('8b93e788-52fa-4fd6-b499-40f13fe194fc', 'ofccoreum', 'TX', 6, UnderlyingAsset.COREUM, CoinKind.CRYPTO),
  ofc('a88adc55-c1c8-4a4e-8436-df3868a50daa', 'ofccelo', 'Celo Gold', 18, UnderlyingAsset.CELO, CoinKind.CRYPTO),
  ofc('17cf28b5-f958-46c3-be88-53cc42bf0c76', 'ofcchiliz', 'Chiliz', 18, UnderlyingAsset.CHILIZ, CoinKind.CRYPTO),
  tofc(
    '365ea5b1-71a8-4c57-82ba-a0effb9aae47',
    'ofctchiliz',
    'Testnet Chiliz',
    18,
    UnderlyingAsset.CHILIZ,
    CoinKind.CRYPTO
  ),
  ofc(
    'de86d783-852b-4d92-b991-20e7f028cc54',
    'ofccodexeth',
    'Codex Ethereum',
    18,
    UnderlyingAsset.CODEXETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'dd58bac9-b4be-48cd-9113-55ab924d0c7c',
    'ofctcodexeth',
    'Codex Ethereum Testnet',
    18,
    UnderlyingAsset.CODEXETH,
    CoinKind.CRYPTO
  ),
  ofc('9e2da785-8349-4153-8276-941319575833', 'ofcxtz', 'Tezos', 6, UnderlyingAsset.XTZ, CoinKind.CRYPTO),
  ofc(
    '283b93b5-741b-4c85-a201-097267d65097',
    'ofcopeth',
    'Optimism Ethereum (L2 Chain)',
    18,
    UnderlyingAsset.OPETH,
    CoinKind.CRYPTO
  ),
  ofc('07083ea6-74ba-4da7-8cf3-031126a130a4', 'ofcton', 'Gram', 9, UnderlyingAsset.TON, CoinKind.CRYPTO),
  ofc(
    '055691ec-f750-4349-b505-92954ca08257',
    'ofccoredao',
    'coredaochain',
    18,
    UnderlyingAsset.COREDAO,
    CoinKind.CRYPTO
  ),
  ofc('1c21ee76-2285-4bd6-855b-9fa5698ab78c', 'ofcxdc', 'XDC', 18, UnderlyingAsset.XDC, CoinKind.CRYPTO),
  tofc('a4b3776d-aea6-4c07-968e-0e698c9aea91', 'ofctxdc', 'Testnet XDC', 18, UnderlyingAsset.XDC, CoinKind.CRYPTO),
  ofc('3c85e27d-ee16-468a-bab3-f44ef1642a8b', 'ofcwemix', 'Wemix', 18, UnderlyingAsset.WEMIX, CoinKind.CRYPTO),
  tofc(
    '80f8c9ac-0855-4dd6-894f-99e45e607504',
    'ofctwemix',
    'Testnet wemix',
    18,
    UnderlyingAsset.WEMIX,
    CoinKind.CRYPTO
  ),
  ofc('5405ad60-40c2-4789-b6b3-79265f167669', 'ofckaia', 'Kaia', 18, UnderlyingAsset.KAIA, CoinKind.CRYPTO),
  tofc('1d41e93a-7de8-4e2e-a8bd-adc22cbe83e6', 'ofctkaia', 'Kaia Testnet', 18, UnderlyingAsset.KAIA, CoinKind.CRYPTO),
  ofc('499c7ae0-b21e-4b6d-8486-00980bb180d5', 'ofcsonic', 'Sonic', 18, UnderlyingAsset.SONIC, CoinKind.CRYPTO),
  tofc(
    '274e9430-daac-4bfa-b75a-ba4c5ec82f9d',
    'ofctsonic',
    'Sonic Testnet',
    18,
    UnderlyingAsset.SONIC,
    CoinKind.CRYPTO
  ),
  ofc('13151b0b-3734-452d-8ad9-21af03a08bfe', 'ofcusdt0', 'StableEVM', 18, UnderlyingAsset.USDT0, CoinKind.CRYPTO),
  tofc(
    '39a4dd77-b824-47b9-baff-b45398012511',
    'ofctusdt0',
    'StableEVM Testnet',
    18,
    UnderlyingAsset.USDT0,
    CoinKind.CRYPTO
  ),
  ofc(
    'ec31b18d-f034-4e84-837e-2c7d2908bbae',
    'ofchypeevm',
    'Hyperliquid EVM',
    18,
    UnderlyingAsset.HYPEEVM,
    CoinKind.CRYPTO
  ),
  ofc('dc825481-0a15-44ab-84e6-6f182b13eb87', 'ofcxtzevm', 'Etherlink', 18, UnderlyingAsset.XTZEVM, CoinKind.CRYPTO),
  tofc(
    '0e42884b-c01e-461b-b108-1ed0d0fbbd7b',
    'ofctxtzevm',
    'Etherlink Testnet',
    18,
    UnderlyingAsset.XTZEVM,
    CoinKind.CRYPTO
  ),
  tofc(
    '3eb80dc2-98bc-40ee-a27c-b4572e0d7270',
    'ofcthypeevm',
    'Hyperliquid EVM Testnet',
    18,
    UnderlyingAsset.HYPEEVM,
    CoinKind.CRYPTO
  ),
  ofc(
    '10ca4011-4409-42af-a275-bb531ae717b7',
    'ofchyperliquid',
    'Hyperliquid',
    8,
    UnderlyingAsset.HYPERLIQUID,
    CoinKind.CRYPTO
  ),
  tofc(
    'a76394f3-7c14-4d27-bfa8-8920a3ea30d0',
    'ofcthyperliquid',
    'Testnet Hyperliquid',
    8,
    UnderlyingAsset.HYPERLIQUID,
    CoinKind.CRYPTO
  ),
  ofc('c7350490-f1c0-4f76-8db4-832dc18a2efe', 'ofcseievm', 'Sei EVM', 18, UnderlyingAsset.SEIEVM, CoinKind.CRYPTO),
  tofc(
    '12d3f26a-dede-429b-8ba6-126293a8e02a',
    'ofctseievm',
    'Sei EVM Testnet',
    18,
    UnderlyingAsset.SEIEVM,
    CoinKind.CRYPTO
  ),
  ofc(
    '8daf44a2-1615-4938-8ce7-66b0e47c38a3',
    'ofcabstracteth',
    'Abstract Ethereum',
    18,
    UnderlyingAsset.ABSTRACTETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '0220e727-49b9-402c-96b7-4b5c0fc055c0',
    'ofctabstracteth',
    'Abstract Ethereum Testnet',
    18,
    UnderlyingAsset.ABSTRACTETH,
    CoinKind.CRYPTO
  ),
  ofc(
    '7e4fc86c-7caf-4cd3-b801-a650b0bfcf64',
    'ofcapechain',
    'Ape Chain',
    18,
    UnderlyingAsset.APECHAIN,
    CoinKind.CRYPTO
  ),
  tofc(
    '19dce006-56a3-4603-a0c8-2b1de20352a0',
    'ofctapechain',
    'Testnet Ape Chain',
    18,
    UnderlyingAsset.APECHAIN,
    CoinKind.CRYPTO
  ),
  ofc('300c6ba0-2d15-44a1-859d-76d48192e202', 'ofcsomi', 'Somnia', 18, UnderlyingAsset.SOMI, CoinKind.CRYPTO),
  tofc('06eee147-1299-435d-843f-9eea958e2b2f', 'ofctstt', 'Somnia Testnet', 18, UnderlyingAsset.STT, CoinKind.CRYPTO),
  ofc('aa8a01a7-ee09-41ad-be26-4b00342e3ae9', 'ofcctc', 'Creditcoin', 18, UnderlyingAsset.CTC, CoinKind.CRYPTO),
  tofc(
    'd67dbc97-5c8a-4935-a42c-7bee2fb1f631',
    'ofctctc',
    'Creditcoin Testnet',
    18,
    UnderlyingAsset.CTC,
    CoinKind.CRYPTO
  ),
  ofc('a2d09aaa-0aad-4d70-812a-347eb9d290ef', 'ofcphrs', 'Pharos', 18, UnderlyingAsset.PHRS, CoinKind.CRYPTO),
  tofc('2bdd4010-cc54-4794-ad64-b90e3bde7719', 'ofctphrs', 'Pharos Testnet', 18, UnderlyingAsset.PHRS, CoinKind.CRYPTO),
  ofc('6cb1c08b-ad84-4912-98fd-4cfe17c4438c', 'ofcirys', 'Irys', 18, UnderlyingAsset.IRYS, CoinKind.CRYPTO),
  tofc('5422a6f0-a3f9-41b1-937f-4d6171efed1f', 'ofctirys', 'Irys Testnet', 18, UnderlyingAsset.IRYS, CoinKind.CRYPTO),
  ofc('a7365ab8-913f-489e-9756-fe29cb2ea723', 'ofcog', 'Zero Gravity', 18, UnderlyingAsset.OG, CoinKind.CRYPTO),
  tofc(
    'b841c838-ffae-437f-9ad7-66dde05f7aba',
    'ofctog',
    'Zero Gravity Testnet',
    18,
    UnderlyingAsset.OG,
    CoinKind.CRYPTO
  ),
  ofc('b5f4efbd-d212-4547-a132-321aa39973f3', 'ofcbaseeth', 'Base Chain', 18, UnderlyingAsset.BASEETH, CoinKind.CRYPTO),
  tofc(
    'a4c8b07d-a4a5-4271-9640-01b2bb9795f8',
    'ofctbaseeth',
    'Base Sepolia Chain',
    18,
    UnderlyingAsset.BASEETH,
    CoinKind.CRYPTO
  ),
  ofc(
    'f6a05e7a-ef80-4cb4-87a0-92b3eb4025a8',
    'ofclineaeth',
    'Linea Ethereum',
    18,
    UnderlyingAsset.LINEAETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'd4699953-20c9-4b3e-91ec-506a4c3efbfb',
    'ofctlineaeth',
    'Linea Ethereum Testnet',
    18,
    UnderlyingAsset.LINEAETH,
    CoinKind.CRYPTO
  ),
  ofc('84fdd183-ee79-478f-af9a-06ff420e654b', 'ofckatanaeth', 'Katana', 18, UnderlyingAsset.KATANAETH, CoinKind.CRYPTO),
  tofc(
    '4a912718-0ae2-4fbc-ae46-f3561e4b3a2a',
    'ofctkatanaeth',
    'Testnet Katana',
    18,
    UnderlyingAsset.KATANAETH,
    CoinKind.CRYPTO
  ),
  ofc('b68e22ea-c6b6-458b-87d1-b6b5f79d9648', 'ofcinketh', 'INK', 18, UnderlyingAsset.INKETH, CoinKind.CRYPTO),
  tofc(
    '4d79941f-58ea-4fca-a784-93cf7acdf508',
    'ofctinketh',
    'INK Testnet',
    18,
    UnderlyingAsset.INKETH,
    CoinKind.CRYPTO
  ),
  ofc('76298685-14db-4dad-a7fd-ebaff74ce334', 'ofcgasevm', 'Neo X', 18, UnderlyingAsset.GASEVM, CoinKind.CRYPTO),
  tofc(
    '7c21f2f6-1d38-474c-bf25-290440a916c4',
    'ofctgasevm',
    'Testnet Neo X',
    18,
    UnderlyingAsset.GASEVM,
    CoinKind.CRYPTO
  ),
  ofc('f58a94a1-9f67-423a-bfd0-298f1b2411d8', 'ofcscrolleth', 'Scroll', 18, UnderlyingAsset.SCROLLETH, CoinKind.CRYPTO),
  tofc(
    '2995fd87-c9b8-4541-a112-17b0f9f74bfc',
    'ofctscrolleth',
    'Scroll Sepolia Testnet',
    18,
    UnderlyingAsset.SCROLLETH,
    CoinKind.CRYPTO
  ),
  ofc(
    'bdab1ab0-215d-4d59-b698-7cc624e5027a',
    'ofchemieth',
    'Hemi Ethereum',
    18,
    UnderlyingAsset.HEMIETH,
    CoinKind.CRYPTO
  ),
  ofc(
    '7a3c5dee-ea51-4b1a-8871-b7283d1dc516',
    'ofcprividiumeth',
    'Prividium Ethereum',
    18,
    UnderlyingAsset.PRIVIDIUMETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'bc005b8a-dfb5-42db-92ad-92db5cb5b7d2',
    'ofcthemieth',
    'Hemi Ethereum Testnet',
    18,
    UnderlyingAsset.HEMIETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '7d18cdc5-a7da-4c76-8ce0-f80c391f80b3',
    'ofctprividiumeth',
    'Prividium Ethereum Testnet',
    18,
    UnderlyingAsset.PRIVIDIUMETH,
    CoinKind.CRYPTO
  ),
  ofc(
    'f43afacc-0db3-4a8a-a987-ff9d93e08cb4',
    'ofcjovayeth',
    'Jovay Ethereum',
    18,
    UnderlyingAsset.JOVAYETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'be7ba188-78f1-47df-9a72-37572a835ff0',
    'ofctjovayeth',
    'Jovay Ethereum Testnet',
    18,
    UnderlyingAsset.JOVAYETH,
    CoinKind.CRYPTO
  ),
  ofc('b88981e3-e265-4c52-9184-29ee88f4c362', 'ofcmegaeth', 'MegaETH', 18, UnderlyingAsset.MEGAETH, CoinKind.CRYPTO),
  tofc(
    '613bb8b7-2df8-4908-ae27-55eaca9fd860',
    'ofctmegaeth',
    'MegaETH Testnet',
    18,
    UnderlyingAsset.MEGAETH,
    CoinKind.CRYPTO
  ),
  ofc('23b2e642-8ede-4c6e-a4e3-5355580d062f', 'ofcdogeos', 'DogeOS', 18, UnderlyingAsset.DOGEOS, CoinKind.CRYPTO),
  tofc(
    '87d11da0-1a78-4942-a5d6-e6f6568f0867',
    'ofctdogeos',
    'DogeOS Testnet',
    18,
    UnderlyingAsset.DOGEOS,
    CoinKind.CRYPTO
  ),
  ofc('a8f87aeb-2a87-40c6-bd04-93101f1de515', 'ofcmorph', 'Morph', 18, UnderlyingAsset.DOGEOS, CoinKind.CRYPTO),
  tofc(
    'dfaa5fc9-c40b-4215-804a-7f536fa29133',
    'ofctmorph',
    'Morph Testnet',
    18,
    UnderlyingAsset.MORPH,
    CoinKind.CRYPTO
  ),
  ofc(
    'cdf3487e-a365-4319-83ff-ff06f02810a6',
    'ofcmorpheth',
    'Morph Ethereum',
    18,
    UnderlyingAsset.MORPHETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '4113e0ae-41c5-4293-8b7a-5829cbc3ee92',
    'ofctmorpheth',
    'Morph Ethereum Testnet',
    18,
    UnderlyingAsset.MORPHETH,
    CoinKind.CRYPTO
  ),
  ofc(
    'dc733b2f-92bf-49d3-9f5d-9774e1637f0f',
    'ofcokbxlayer',
    'OKB (X layer)',
    18,
    UnderlyingAsset.OKBXLAYER,
    CoinKind.CRYPTO
  ),
  tofc(
    '98460a7d-0677-4dbd-934e-fbb0e9c5f8cc',
    'ofctokbxlayer',
    'Testnet OKB (X layer)',
    18,
    UnderlyingAsset.OKBXLAYER,
    CoinKind.CRYPTO
  ),
  ofc(
    '357901a6-9f4f-444c-abfd-c2f32638f0cb',
    'ofcmantle',
    'Mantle Native',
    18,
    UnderlyingAsset.MANTLE,
    CoinKind.CRYPTO
  ),
  tofc(
    'b2fb2db0-e442-4d13-b596-90293c63567a',
    'ofctmantle',
    'Testnet Mantle Native',
    18,
    UnderlyingAsset.MANTLE,
    CoinKind.CRYPTO
  ),
  ofc(
    '8182b31e-fe27-4aed-81c1-660aa8ecbcb7',
    'ofcfluenteth',
    'Fluent Ethereum',
    18,
    UnderlyingAsset.FLUENTETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'b967f127-cf76-4de1-b6e0-bb40a04f8682',
    'ofctfluenteth',
    'Testnet Fluent Ethereum',
    18,
    UnderlyingAsset.FLUENTETH,
    CoinKind.CRYPTO
  ),
  ofc('aa7e956f-2d59-4bf6-aba6-2d51bd298150', 'ofcip', 'Data Network', 18, UnderlyingAsset.IP, CoinKind.CRYPTO),
  tofc(
    '773b02f6-32ea-493a-bca5-13d93cb0afff',
    'ofctip',
    'Data Network Testnet',
    18,
    UnderlyingAsset.IP,
    CoinKind.CRYPTO
  ),
  ofc(
    '9fd3e1b0-2e67-46c6-ab3b-a9942533b9d6',
    'ofcbobaeth',
    'Boba Network',
    18,
    UnderlyingAsset.BOBAETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '14c7407a-0daa-4c3d-b438-8a9d2e60cc29',
    'ofctbobaeth',
    'Boba Network Testnet',
    18,
    UnderlyingAsset.BOBAETH,
    CoinKind.CRYPTO
  ),
  ofc(
    '8b50bd47-54d4-456d-a141-09f8e90df850',
    'ofczksyncera',
    'ZKSyncEra',
    18,
    UnderlyingAsset.ZKSYNCERA,
    CoinKind.CRYPTO
  ),
  tofc(
    'fef4f726-0b9c-42c6-a06a-f76a33020326',
    'ofctzksyncera',
    'ZKSyncEra Testnet',
    18,
    UnderlyingAsset.ZKSYNCERA,
    CoinKind.CRYPTO
  ),
  ofc('c5015165-6ae4-4925-bd3f-4b767feba2f9', 'ofcplume', 'Plume', 18, UnderlyingAsset.PLUME, CoinKind.CRYPTO),
  tofc(
    '7b81e4fb-0ca7-4626-8f0f-0ab36239a35f',
    'ofctplume',
    'Testnet Plume',
    18,
    UnderlyingAsset.PLUME,
    CoinKind.CRYPTO
  ),
  ofc('a2b12493-d00d-4d0d-a109-55308f668e1f', 'ofckavaevm', 'Kava EVM', 18, UnderlyingAsset.KAVAEVM, CoinKind.CRYPTO),
  tofc(
    '8445d703-a302-49c3-9a43-a8ef06f3346f',
    'ofctkavaevm',
    'Testnet Kava EVM',
    18,
    UnderlyingAsset.KAVAEVM,
    CoinKind.CRYPTO
  ),
  ofc('06f28a2c-8a52-41d8-a404-e8e82e81bea5', 'ofcflow', 'Flow', 18, UnderlyingAsset.FLOW, CoinKind.CRYPTO),
  tofc('3c964b1b-4ace-4730-a307-4a9d90d98f6d', 'ofctflow', 'Testnet Flow', 18, UnderlyingAsset.FLOW, CoinKind.CRYPTO),
  ofc('b8295034-e9a3-4890-ba92-9646e877ce02', 'ofchbarevm', 'Hedera EVM', 18, UnderlyingAsset.HBAREVM, CoinKind.CRYPTO),
  tofc(
    '9b7f4183-5508-47f3-852c-e29e9b30eb64',
    'ofcthbarevm',
    'Testnet Hedera EVM',
    18,
    UnderlyingAsset.HBAREVM,
    CoinKind.CRYPTO
  ),
  ofc('32b87bea-ba5f-4cab-9516-647b1fba9ea2', 'ofcxpl', 'Plasma', 18, UnderlyingAsset.XPL, CoinKind.CRYPTO),
  tofc('7783b655-1d01-4c99-b35f-1525d9a1d191', 'ofctxpl', 'Plasma Testnet', 18, UnderlyingAsset.XPL, CoinKind.CRYPTO),
  ofc('1876cf96-a0b7-4b7b-9024-6bd89df9814b', 'ofcflr', 'Flare', 18, UnderlyingAsset.FLR, CoinKind.CRYPTO),
  tofc('312ff039-2473-4a11-837f-4ec896a0483d', 'ofctflr', 'Testnet flare', 18, UnderlyingAsset.FLR, CoinKind.CRYPTO),
  ofc('dd3f3d9a-8eae-4a7a-8178-88611687674d', 'ofcsgb', 'Songbird', 18, UnderlyingAsset.SGB, CoinKind.CRYPTO),
  tofc('30e8f8d8-17e7-4af0-91cf-069724e05e65', 'ofctsgb', 'Testnet songbird', 18, UnderlyingAsset.SGB, CoinKind.CRYPTO),
  ofc('4bc9d629-cff8-4f1b-bb43-5424f7ed9a19', 'ofcmon', 'Monad', 18, UnderlyingAsset.MON, CoinKind.CRYPTO),
  tofc('24f7dd79-7d03-4ce5-ac90-0572153f28f2', 'ofctmon', 'Testnet Monad', 18, UnderlyingAsset.MON, CoinKind.CRYPTO),
  ofc(
    'bf513cc9-7b75-42d2-a585-1a7c91801605',
    'ofcworld',
    'Worldchain Ethereum',
    18,
    UnderlyingAsset.WORLD,
    CoinKind.CRYPTO
  ),
  tofc(
    'ca1f3c70-8f80-4feb-9be7-f2b716409027',
    'ofctworld',
    'Testnet world',
    18,
    UnderlyingAsset.WORLD,
    CoinKind.CRYPTO
  ),
  ofc(
    'cdc62abc-4748-48f4-8926-6ed42f6c86c9',
    'ofcsoneium',
    'Soneium Ethereum',
    18,
    UnderlyingAsset.SONEIUM,
    CoinKind.CRYPTO
  ),
  tofc(
    '3df259c9-3b18-4611-a359-cf977c535a5f',
    'ofctsoneium',
    'Testnet soneium',
    18,
    UnderlyingAsset.SONEIUM,
    CoinKind.CRYPTO
  ),
  ofc('092cb24a-238d-4faa-bfc9-328ebb9cbcba', 'ofcicp', 'ICP', 8, UnderlyingAsset.ICP, CoinKind.CRYPTO),
  tofc('f6877057-8ac9-4325-bfa9-b6a4fab7c3ee', 'ofcticp', 'Testnet ICP', 8, UnderlyingAsset.ICP, CoinKind.CRYPTO),
  ofc('6f1f9d82-dc02-4448-b289-84e246a921f8', 'ofcbera', 'Bera', 18, UnderlyingAsset.BERA, CoinKind.CRYPTO),
  ofc('ecc046f9-eb9c-479d-943f-9fe0633ea212', 'ofcoas', 'oaschain', 18, UnderlyingAsset.OAS, CoinKind.CRYPTO),
  ofc('24c3b525-b5d3-45c0-9280-599db27c0fab', 'ofctao', 'Bittensor', 9, UnderlyingAsset.TAO, CoinKind.CRYPTO),
  ofc('deb7cd02-7c4c-4f97-bc85-40aa5405e4db', 'ofcpolyx', 'Polymesh', 6, UnderlyingAsset.POLYX, CoinKind.CRYPTO),
  tofc(
    'a1f4bfa3-c493-4f9f-bb1b-06c5f526d5b2',
    'ofctpolyx',
    'Testnet Polymesh',
    6,
    UnderlyingAsset.POLYX,
    CoinKind.CRYPTO
  ),
  ofc(
    '77661a48-865f-48ea-bb73-875744729a69',
    'ofcbera:dolo',
    'Dolomite',
    18,
    UnderlyingAsset['bera:dolo'],
    CoinKind.CRYPTO
  ),
  ofc(
    'a8b9c0d1-2e3f-4a5b-86c7-ad0e1f2a3b4c',
    'ofcbera:ir',
    'Infrared',
    18,
    UnderlyingAsset['bera:ir'],
    CoinKind.CRYPTO
  ),
  ofc('411fd61a-3571-41f4-b632-6058a30a66a2', 'ofcapt', 'Aptos', 8, UnderlyingAsset.APT, CoinKind.CRYPTO),
  ofc('2fee34a2-cfb8-4882-953a-ac02f2c1577d', 'ofcvet', 'VeChain', 18, UnderlyingAsset.VET, CoinKind.CRYPTO),
  ofc('195cfca5-2a3e-4581-b47c-5582fe9bcf25', 'ofccanton', 'Canton Coin', 10, UnderlyingAsset.CANTON, CoinKind.CRYPTO),
  tofc('49ee4baa-a5a7-47f1-b660-7031be7ef310', 'ofctvet', 'Testnet VeChain', 18, UnderlyingAsset.VET, CoinKind.CRYPTO),
  tofc(
    'd820be2d-971b-4fb9-8978-707814d97889',
    'ofctcanton',
    'Testnet Canton Coin',
    10,
    UnderlyingAsset.CANTON,
    CoinKind.CRYPTO
  ),
  tofc('6677edac-c597-43ca-b8ff-6cdfa4e094a3', 'ofctapt', 'Testnet Aptos', 8, UnderlyingAsset.APT, CoinKind.CRYPTO),
  tofc('81bd0c13-6531-42b9-a58a-b1e65d239f6f', 'ofctoas', 'Testnet oaschain', 18, UnderlyingAsset.OAS, CoinKind.CRYPTO),
  tofc(
    '6d2fcabc-5c58-4964-a4c9-d9d5c338a88a',
    'ofctbera',
    'Testnet Berachain',
    18,
    UnderlyingAsset.BERA,
    CoinKind.CRYPTO
  ),
  tofc(
    'f17727ec-5d0b-4c5d-bbbc-cd93da537f40',
    'ofctcoredao',
    'Testnet coredao chain',
    18,
    UnderlyingAsset.COREDAO,
    CoinKind.CRYPTO
  ),
  tofc('e85d3b60-b6c8-4e29-b6db-38966125cfeb', 'ofctusd', 'Test USD', 2, UnderlyingAsset.USD, CoinKind.FIAT),
  tofc('dbac74bb-5dbc-4cdd-ad66-f71315b53a3f', 'ofcteur', 'Test Euro', 2, UnderlyingAsset.EUR, CoinKind.FIAT),
  tofc(
    'c916c733-2a4e-4b09-ab8d-38e891194016',
    'ofctsgd',
    'Testnet Singapore Dollar',
    2,
    UnderlyingAsset.SGD,
    CoinKind.FIAT
  ),
  tofc(
    'e1608f5b-6471-45a6-9987-73a131d354f4',
    'ofctaed',
    'Testnet United Arab Emirates Dirham',
    2,
    UnderlyingAsset.AED,
    CoinKind.FIAT
  ),
  tofc(
    'd98b94c0-222f-4efe-ae88-917722ac45b4',
    'ofctgbp',
    'Test British Pound Sterling',
    2,
    UnderlyingAsset.GBP,
    CoinKind.FIAT
  ),
  tofc('874e72f2-dab0-4d99-825c-f94c94cece65', 'ofctinr', 'Test Indian Rupee', 2, UnderlyingAsset.INR, CoinKind.FIAT),
  // CAD, AUD, HKD use ofct:{code} naming because ofctcad/ofctaud/ofcthkd
  // collide with existing ERC20 tokens (TrueCAD, TrueAUD, TrueHKD)
  tofc(
    '803bc9a5-02e0-4ab1-9fc8-2d392de06c33',
    'ofct:cad',
    'Test Canadian Dollar',
    2,
    UnderlyingAsset.CAD,
    CoinKind.FIAT
  ),
  tofc(
    '76e0d3ab-3584-4a80-a531-9f54c49a11e8',
    'ofct:aud',
    'Test Australian Dollar',
    2,
    UnderlyingAsset.AUD,
    CoinKind.FIAT
  ),
  tofc(
    '99e784a5-375b-44c2-be8f-7005be74b6d7',
    'ofct:hkd',
    'Test Hong Kong Dollar',
    2,
    UnderlyingAsset.HKD,
    CoinKind.FIAT
  ),
  tofc('9fa02b74-f030-4bc4-bc4b-6ebd491ff09a', 'ofctchf', 'Test Swiss Franc', 2, UnderlyingAsset.CHF, CoinKind.FIAT),
  tofc('3a2e71c3-c9fa-4562-b865-e7c9d6cc2358', 'ofctsek', 'Test Swedish Krona', 2, UnderlyingAsset.SEK, CoinKind.FIAT),
  tofc(
    '21ec70e5-94a3-4d39-9d6f-793a340ae238',
    'ofctnok',
    'Test Norwegian Krone',
    2,
    UnderlyingAsset.NOK,
    CoinKind.FIAT
  ),
  tofc('a2bc64e2-6e4d-49da-88a1-762437c43aaa', 'ofctjpy', 'Test Japanese Yen', 0, UnderlyingAsset.JPY, CoinKind.FIAT),
  tofc('d6b890a1-8ca6-409a-8c17-0ebef0a20487', 'ofctcny', 'Test Chinese Yuan', 2, UnderlyingAsset.CNY, CoinKind.FIAT),
  tofc(
    'c530a695-5815-44d6-8614-c3810fc91a83',
    'ofctnzd',
    'Test New Zealand Dollar',
    2,
    UnderlyingAsset.NZD,
    CoinKind.FIAT
  ),
  tofc(
    '45080307-fd0d-43ac-bb74-5453c304e37c',
    'ofctidr',
    'Test Indonesian Rupiah',
    2,
    UnderlyingAsset.IDR,
    CoinKind.FIAT
  ),
  tofc(
    '6c63c80a-889d-4b6b-b6ca-d1e87d18978d',
    'ofctkrw',
    'Test South Korean Won',
    0,
    UnderlyingAsset.KRW,
    CoinKind.FIAT
  ),
  tofc(
    '53b7e168-01b9-4439-8c46-c82267efd494',
    'ofctzar',
    'Test South African Rand',
    2,
    UnderlyingAsset.ZAR,
    CoinKind.FIAT
  ),
  tofc('e5e9dedb-4d72-4a44-a84c-32f46d275bdc', 'ofctcspr', 'Test Casper', 9, UnderlyingAsset.CSPR, CoinKind.CRYPTO),
  tofc('b84e3f27-e521-4093-9616-fc92ba352cd9', 'ofctnear', 'Test Near', 24, UnderlyingAsset.NEAR, CoinKind.CRYPTO),
  tofc('457d1c4e-5bf7-442a-90c9-dfd590f30925', 'ofctbtc', 'Test Bitcoin', 8, UnderlyingAsset.BTC, CoinKind.CRYPTO),
  tofc('b4a75a39-3fd2-4866-aaed-75b969df1d98', 'ofctbtc4', 'Testnet4 Bitcoin', 8, UnderlyingAsset.BTC, CoinKind.CRYPTO),
  tofc(
    '93a718ba-a73b-4af9-ab6a-d6ace34d822c',
    'ofctbtcsig',
    'Test Public Signet Bitcoin',
    8,
    UnderlyingAsset.BTC,
    CoinKind.CRYPTO
  ),
  tofc('4bf9d3a3-04f7-4c48-9a26-12b36bbecfb7', 'ofctdot', 'Test Polkadot', 12, UnderlyingAsset.DOT, CoinKind.CRYPTO),
  tofc('e916ff23-7521-4046-9bea-b92788acc23b', 'ofcteth', 'Test Ether', 18, UnderlyingAsset.ETH, CoinKind.CRYPTO),
  tofc(
    'a90ab5b8-e156-4d40-9cd7-b170416ba7de',
    'ofcgteth',
    'Test Goerli Ether',
    18,
    UnderlyingAsset.ETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'dd7fd2c8-df50-4f8b-96ac-ff5f874c80ca',
    'ofchteth',
    'Test Holesky Ether',
    18,
    UnderlyingAsset.ETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '97f83379-a536-4977-a5e8-5a4dae5a3db7',
    'ofchooditeth',
    'Test Hoodi Ether',
    18,
    UnderlyingAsset.ETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '74d6f141-31c0-4562-bb64-1564bd7b5792',
    'ofcsepeth',
    'Test Sepolia Ether',
    18,
    UnderlyingAsset.SEPETH,
    CoinKind.CRYPTO
  ),
  tofc(
    'f43d0558-8c07-4927-af7f-33947fd310c9',
    'ofctavaxc',
    'Test Avalanche C-Chain',
    18,
    UnderlyingAsset.AVAXC,
    CoinKind.CRYPTO
  ),
  tofc('96c298cb-7aaa-4beb-8edb-0f18b35fda89', 'ofctltc', 'Test Litecoin', 8, UnderlyingAsset.LTC, CoinKind.CRYPTO),
  tofc('d76b04d1-baef-4bd7-ac49-b5900f8f0b67', 'ofctdash', 'Test Dash', 8, UnderlyingAsset.DASH, CoinKind.CRYPTO),
  tofc('446a1812-d02c-47d5-b3d5-830e420fa274', 'ofctzec', 'Test ZCash', 8, UnderlyingAsset.ZEC, CoinKind.CRYPTO),
  tofc('adfc43d8-e702-465d-af01-f1583fa00a5e', 'ofctxrp', 'Test Ripple', 6, UnderlyingAsset.XRP, CoinKind.CRYPTO),
  tofc('3fb98e15-4e7d-4ab4-88cc-4a55746e6ffe', 'ofctxlm', 'Test Stellar', 7, UnderlyingAsset.XLM, CoinKind.CRYPTO),
  tofc('7c42feed-31e2-4a77-a211-ab3f24c9af90', 'ofctbch', 'Test Bitcoin Cash', 8, UnderlyingAsset.BCH, CoinKind.CRYPTO),
  tofc('4580a066-4a4b-4b6b-975f-b229170d72ba', 'ofctalgo', 'Test Algorand', 6, UnderlyingAsset.ALGO, CoinKind.CRYPTO),
  tofc('2095d445-a298-4d64-a2fb-49765a648159', 'ofctbtg', 'Test Bitcoin Gold', 8, UnderlyingAsset.BTG, CoinKind.CRYPTO),
  tofc('6162908d-9d98-4c73-a31d-d4387817e055', 'ofctbsv', 'Test Bitcoin SV', 8, UnderlyingAsset.BSV, CoinKind.CRYPTO),
  tofc('bbf5aef3-f60a-40cf-b82d-972aa8b6860a', 'ofcteos', 'Test Eos', 4, UnderlyingAsset.EOS, CoinKind.CRYPTO),
  tofc(
    '90d83653-a4b3-4b78-9a87-97f908702aa6',
    'ofctetc',
    'Test Ethereum Classic',
    18,
    UnderlyingAsset.ETC,
    CoinKind.CRYPTO
  ),
  tofc(
    'c027ff83-c74d-451a-bc1c-ac3d85a70034',
    'ofcthbar',
    'Testnet Hedera HBAR',
    8,
    UnderlyingAsset.HBAR,
    CoinKind.CRYPTO
  ),
  tofc('c2161656-219d-439a-be96-01fc67ed22a8', 'ofctstx', 'Test Stacks', 6, UnderlyingAsset.STX, CoinKind.CRYPTO),
  tofc('916488ca-3607-4c3f-96b4-e5a97edc8767', 'ofctbld', 'Testnet Agoric', 6, UnderlyingAsset.BLD, CoinKind.CRYPTO),
  tofc('ccf34023-f025-433a-8014-bda198907a3a', 'ofcttia', 'Testnet Celestia', 6, UnderlyingAsset.TIA, CoinKind.CRYPTO),
  tofc(
    'f6c23fad-16b6-4bf9-99ae-199ae8ac849d',
    'ofctatom',
    'Testnet Cosmos Hub ATOM',
    6,
    UnderlyingAsset.ATOM,
    CoinKind.CRYPTO
  ),
  tofc('db429b06-c128-461e-9401-0e9d96fe500f', 'ofctbaby', 'Testnet Babylon', 6, UnderlyingAsset.BABY, CoinKind.CRYPTO),
  tofc(
    'c1c90357-1026-4fc1-b465-05abe0232036',
    'ofctcronos',
    'Testnet Cronos POS',
    8,
    UnderlyingAsset.CRONOS,
    CoinKind.CRYPTO
  ),
  tofc(
    '42806be8-d72b-4264-a2de-58f11ecd4d55',
    'ofctinitia',
    'Testnet Initia',
    6,
    UnderlyingAsset.INITIA,
    CoinKind.CRYPTO
  ),
  tofc(
    'f5ebd705-596d-4218-8c74-1a0d7058f111',
    'ofctasi',
    'Testnet Fetch Native',
    18,
    UnderlyingAsset.ASI,
    CoinKind.CRYPTO
  ),
  tofc(
    '9c00ffaf-6c79-4e2d-b648-d50d53ca84b3',
    'ofctmantra',
    'Testnet Mantra',
    6,
    UnderlyingAsset.MANTRA,
    CoinKind.CRYPTO
  ),
  tofc(
    '3b0f5716-94c3-4c5b-be70-cfd08b2f1fdf',
    'ofctinjective',
    'Testnet Injective',
    18,
    UnderlyingAsset.INJECTIVE,
    CoinKind.CRYPTO
  ),
  tofc('1573da4d-15a8-4dae-9368-84ec0507e251', 'ofctosmo', 'Testnet Osmosis', 6, UnderlyingAsset.OSMO, CoinKind.CRYPTO),
  tofc(
    '0bf91684-4e28-4472-84d2-309973e3a2e8',
    'ofctkavacosmos',
    'Testnet Kava Cosmos',
    6,
    UnderlyingAsset.KAVACOSMOS,
    CoinKind.CRYPTO
  ),
  tofc(
    'a08b329b-65b6-47d8-9c65-877850f784b8',
    'ofctdydxcosmos',
    'Testnet dYdX Cosmos',
    18,
    UnderlyingAsset.DYDXCOSMOS,
    CoinKind.CRYPTO
  ),
  tofc(
    '4bbb64d1-6bd2-4c53-8be0-f99229362c3d',
    'ofcthash',
    'Testnet Provenance',
    9,
    UnderlyingAsset.HASH,
    CoinKind.CRYPTO
  ),
  tofc('a7770053-4fe7-432e-a554-5d3ecc1cc4ad', 'ofctsei', 'Testnet Sei', 6, UnderlyingAsset.SEI, CoinKind.CRYPTO),
  tofc('801c0437-d4fd-4e5a-8656-a6bb596f0640', 'ofctzeta', 'Testnet Zeta', 18, UnderlyingAsset.ZETA, CoinKind.CRYPTO),
  tofc(
    '52e600bb-b006-452b-9f82-f81c20d0168d',
    'ofctbsc',
    'Testnet Native BNB',
    18,
    UnderlyingAsset.BSC,
    CoinKind.CRYPTO
  ),
  tofc('89bfad1a-97f8-46f8-bec6-3faf145f3a74', 'ofctsui', 'Testnet Sui', 9, UnderlyingAsset.SUI, CoinKind.CRYPTO),
  tofc('ac5b8544-6e98-4b74-9a60-9173ba226979', 'ofcttrx', 'Testnet Tron', 6, UnderlyingAsset.TRX, CoinKind.CRYPTO),
  tofc('bc10ac8c-7786-4ba8-b2a5-009b478d7046', 'ofctsol', 'Test Solana', 9, UnderlyingAsset.SOL, CoinKind.CRYPTO),
  tofc('b7dfb8c8-83e4-4b41-8782-49de832f9acf', 'ofctdoge', 'Test Dogecoin', 8, UnderlyingAsset.DOGE, CoinKind.CRYPTO),
  tofc('22299e37-402d-4d4d-9cf8-2146b915eac3', 'ofctada', 'Test Cardano', 6, UnderlyingAsset.ADA, CoinKind.CRYPTO),
  tofc(
    'b103d14f-1bad-49a3-afbe-418567680f02',
    'ofctpolygon',
    'Test Polygon (MATIC native)',
    18,
    UnderlyingAsset.POLYGON,
    CoinKind.CRYPTO
  ),
  tofc(
    'd4e13852-6b90-4e4c-a664-67d73137faa3',
    'ofctarbeth',
    'Testnet Arbitrum Ethereum (L2 Chain)',
    18,
    UnderlyingAsset.ARBETH,
    CoinKind.CRYPTO
  ),
  tofc('3091d79a-7737-4493-b3e6-6765998b9486', 'ofctcoreum', 'Testnet TX', 6, UnderlyingAsset.COREUM, CoinKind.CRYPTO),
  tofc(
    '90ac199d-4061-4c5f-9d48-4439c7ec2033',
    'ofctcelo',
    'Testnet Celo Gold',
    18,
    UnderlyingAsset.CELO,
    CoinKind.CRYPTO
  ),
  tofc('f5ad87e8-7c86-406b-9776-b7f6910b5e3b', 'ofctxtz', 'Testnet Tezos', 6, UnderlyingAsset.XTZ, CoinKind.CRYPTO),
  tofc(
    '3a8b240e-c8f9-48f4-9b6f-3f2ba64db07e',
    'ofctopeth',
    'Testnet Optimism Ethereum (L2 Chain)',
    18,
    UnderlyingAsset.OPETH,
    CoinKind.CRYPTO
  ),
  tofc('b364799a-e6d1-4d84-afc9-588594e850f7', 'ofctton', 'Test Gram', 9, UnderlyingAsset.TON, CoinKind.CRYPTO),
  tofc('d7ec69dc-619d-4c10-b269-75c2327bd69d', 'ofcttao', 'Testnet Bittensor', 9, UnderlyingAsset.TAO, CoinKind.CRYPTO),
  ofc('8d329a6a-7b7a-4663-b3a4-a027fc3386d8', 'ofciota', 'Iota', 9, UnderlyingAsset.IOTA, CoinKind.CRYPTO),
  tofc('35d5b5eb-f61d-428d-8908-2f161507511f', 'ofctiota', 'Testnet Iota', 9, UnderlyingAsset.IOTA, CoinKind.CRYPTO),
  ofcsolToken(
    '7d1b17b3-d606-4ba7-82dc-3e3a0eede46a',
    'ofcsol:wsol',
    'Wrapped SOL',
    9,
    UnderlyingAsset['sol:wsol'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '522d80ff-9588-4e56-8bb5-c2d3dce69e77',
    'ofcsol:tbill',
    'OpenEden T-Bills',
    6,
    UnderlyingAsset['sol:tbill'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'ca2feee8-425b-4690-9294-a81911cbab42',
    'ofcsol:pnut',
    'Peanut the Squirrel',
    6,
    UnderlyingAsset['sol:pnut']
  ),
  ofcsolToken('e5b0c9d4-6f1a-4e8b-97f3-8d4c0a5e9b1f', 'ofcsol:fight', 'FIGHT', 9, UnderlyingAsset['sol:fight']),
  ofcsolToken('f6c1d0e5-7a2b-4f9c-88a4-9e5d1b6f0c2a', 'ofcsol:wet', 'Humidifi', 6, UnderlyingAsset['sol:wet']),
  ofcsolToken('6a39eba5-442b-4b10-82e4-de29192ac75c', 'ofcsol:arx', 'Arcium', 9, UnderlyingAsset['sol:arx']),
  ofcsolToken(
    'deaadf12-fcaf-49af-8e00-ca28b162dd6e',
    'ofcsol:zaru',
    'ZAR Universal Network',
    9,
    UnderlyingAsset['sol:zaru']
  ),
  ofcsolToken(
    '89dec885-1969-4405-8fa3-91e7023b35ea',
    'ofcsol:frnt',
    'Frontier Stable Token',
    6,
    UnderlyingAsset['sol:frnt'],
    [...SOL_OFC_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  ofcsolToken(
    '172ad4f9-8e3a-40a6-9d7c-5b0efb1e608a',
    'ofcsol:brs',
    'Brazilian Real Stablecoin',
    6,
    UnderlyingAsset['sol:brs'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'f9e4338f-971b-47d2-a12a-809ed2fa6522',
    'ofcsol:blsh',
    'Bullish Ordinary Shares',
    6,
    UnderlyingAsset['sol:blsh'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken('57b9f83c-8699-49af-a8a0-377ed9ea1066', 'ofcsol:usde', 'Ethena USDe', 9, UnderlyingAsset['sol:usde'], [
    ...SOL_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken(
    '749387d9-c5b0-4ed2-91ae-56c6bdef6eda',
    'ofcsol:stampy',
    'Stampede',
    6,
    UnderlyingAsset['sol:stampy'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken('e792c18a-05d1-4622-a8db-192f431b70a2', 'ofcsol:usdg', 'Global Dollar', 6, UnderlyingAsset['sol:usdg'], [
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('56b9f9c2-1a6a-4d79-aad2-2e418c3b52e0', 'ofcsol:ausd', 'Agora Dollar', 6, UnderlyingAsset['sol:ausd'], [
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken(
    '2ad7fab3-71f1-4201-8c6d-16ef57f012b7',
    'ofcsol:usdca',
    'USDC.a Bridged ART20',
    6,
    UnderlyingAsset['sol:usdca'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  ofcsolToken('eac1b075-0c6e-4655-8b86-4ebe0f1f9552', 'ofcsol:sonic', 'Sonic SVM', 9, UnderlyingAsset['sol:sonic']),

  ofcsolToken(
    '43e8e014-dcab-413f-8de3-e083ace7cbaf',
    'ofcsol:gobucks',
    'GoBucks Token',
    9,
    UnderlyingAsset['sol:gobucks']
  ),
  ofcsolToken(
    'f494ad39-de05-4296-a031-2fa24c530e62',
    'ofcsol:cbbtc',
    'Coinbase Wrapped BTC',
    8,
    UnderlyingAsset['sol:cbbtc']
  ),
  ofcsolToken('ed01ea0f-2640-4774-a527-665e7b525f97', 'ofcsol:tbtc', 'tBTC', 8, UnderlyingAsset['sol:tbtc']),
  ofcsolToken('a6b1c9d4-8e5f-4a0c-9b3d-7f9e0a4c6b8d', 'ofcsol:prime', 'HASTRA PRIME', 6, UnderlyingAsset['sol:prime']),
  ofcsolToken(
    'b7c2d0e5-9f6a-4b1d-9c4e-8a0f1b5d7c9e',
    'ofcsol:kwyld-usdc',
    'Kamino kWYLD-USDC',
    6,
    UnderlyingAsset['sol:kwyld-usdc']
  ),
  ofcsolToken(
    'c8d3e1f6-0a7b-4c2e-9d5f-9b1a2c6e8d0f',
    'ofcsol:kprme-cash',
    'Kamino kPRME-CASH',
    6,
    UnderlyingAsset['sol:kprme-cash']
  ),
  ofcsolToken(
    'd9e4f2a7-1b8c-4d3f-9e6a-0c2b3d7f9e1a',
    'ofcsol:kwyld-cash',
    'Kamino kWYLD-CASH',
    6,
    UnderlyingAsset['sol:kwyld-cash']
  ),
  ofcsolToken(
    'c382f3cc-c071-4ef5-89ac-bcb85d8d415f',
    'ofcsol:wec',
    'Whole Earth Coin',
    9,
    UnderlyingAsset['sol:wec'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken('fb3b730f-c2cc-4598-8165-ddd42de8cbdf', 'ofcsol:usdt', 'USD Tether', 6, UnderlyingAsset['sol:usdt'], [
    ...SOL_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('daf9636e-8c99-4d62-bfaf-3ec7a4a5c883', 'ofcsol:eusx', 'Solstice eUSX', 6, UnderlyingAsset['sol:eusx'], [
    ...SOL_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken(
    '74ca70b5-a98c-4486-a51b-f59165bdbed8',
    'ofcsol:myrc',
    'Malaysian Ringgit Coin',
    6,
    UnderlyingAsset['sol:myrc'],
    [...SOL_OFC_TOKEN_FEATURES]
  ),
  ofcsolToken('0d96e2db-d01e-4ea0-ac87-3b51d563ea91', 'ofcsol:usdc', 'USD Coin', 6, UnderlyingAsset['sol:usdc'], [
    ...SOL_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('7921023f-ee5c-4649-9445-d0847719da01', 'ofcsol:pyusd', 'PayPal USD', 6, UnderlyingAsset['sol:pyusd'], [
    ...SOL_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('2ef2ca5a-139b-4797-97e1-476b2a39e63e', 'ofcsol:usdm1', 'USDM1', 9, UnderlyingAsset['sol:usdm1'], [
    ...SOL_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken(
    'ebbe0d38-44cb-4464-999f-68c9765e37ef',
    'ofcsol:srm',
    'Serum',
    6,
    UnderlyingAsset['sol:srm'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '6bd37226-443b-41d3-9c5f-2f33279edffa',
    'ofcsol:slnd',
    'SOLEND',
    6,
    UnderlyingAsset['sol:slnd'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '9e8cf6cd-19bd-440d-a73d-bfda85876008',
    'ofcsol:ray',
    'Raydium',
    6,
    UnderlyingAsset['sol:ray'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '76bb31fc-62a6-4b45-9013-ca278a4bca3c',
    'ofcsol:qcad',
    'QCAD',
    2,
    UnderlyingAsset['sol:qcad'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '2e567f9f-6bd8-4f2d-8b6b-e8c1bb6f619b',
    'ofcsol:pyth',
    'Pyth',
    6,
    UnderlyingAsset['sol:pyth'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'd52d3d8b-a4c9-4f31-81a0-07fa1ca2e010',
    'ofcsol:orca',
    'ORCA',
    6,
    UnderlyingAsset['sol:orca'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '8c7a1521-aabb-4a3d-9239-2e9b89015ed8',
    'ofcsol:veur',
    'VNX Euro',
    9,
    UnderlyingAsset['sol:veur'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'f7c2a134-b706-4875-ac58-88132882ef64',
    'ofcsol:vchf',
    'VNX Swiss Franc',
    9,
    UnderlyingAsset['sol:vchf'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '84b18d96-b8c3-4315-a500-fe624e3b5dfe',
    'ofcsol:kin',
    'Kin',
    5,
    UnderlyingAsset['sol:kin'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'ee4bcc0d-7ffd-4854-b2be-21e7efe9e7c5',
    'ofcsol:jet',
    'Jet Protocol',
    9,
    UnderlyingAsset['sol:jet'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '0f7d1c02-2f2d-4b39-b1f7-892edf9ff21a',
    'ofcsol:gmt',
    'GMT',
    9,
    UnderlyingAsset['sol:gmt'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '8e4ec661-0ebc-46c8-afcd-1a1c4d9fdf5f',
    'ofcsol:gari',
    'GARI',
    9,
    UnderlyingAsset['sol:gari'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '9f4dcf91-fa4a-41a3-aab9-e309d86f30b3',
    'ofcsol:crown',
    'CROWN Token',
    9,
    UnderlyingAsset['sol:crown'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '65050658-411f-4e3c-be92-105b8c662cf6',
    'ofcsol:sbc',
    'Stable Coin',
    9,
    UnderlyingAsset['sol:sbc'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'dfe78bd9-c67c-455b-a731-0c9dadd8078e',
    'ofcsol:bonk',
    'Bonk',
    5,
    UnderlyingAsset['sol:bonk'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'de579e9d-c830-491e-8d5a-760c14a0be91',
    'ofcsol:honey',
    'HONEY',
    9,
    UnderlyingAsset['sol:honey'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '8a8309b4-8587-4a95-b4a8-4e46c6206b50',
    'ofcsol:mplx',
    'Metaplex Token',
    6,
    UnderlyingAsset['sol:mplx'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'cbc48e26-9eb9-47ea-b72f-9f8bad54ac3d',
    'ofcsol:hnt',
    'Helium Network Token',
    8,
    UnderlyingAsset['sol:hnt'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '05a51449-e2e5-4076-991f-1d480960a6fb',
    'ofcsol:render',
    'Render Token',
    8,
    UnderlyingAsset['sol:render'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '170b81f2-9378-44b6-8f25-4f4b7e3f4dfd',
    'ofcsol:natix',
    'NATIX Network ',
    6,
    UnderlyingAsset['sol:natix'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'abbdcf44-ac44-46be-b4e9-8a760d44b79a',
    'ofcsol:mobile',
    'Helium Mobile',
    6,
    UnderlyingAsset['sol:mobile'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '94e55bde-f57f-4817-9984-b461a5d6bcd0',
    'ofcsol:jup',
    'Jupiter',
    6,
    UnderlyingAsset['sol:jup'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '65d92f2d-8488-4005-8eec-b8b2bfe9a4a9',
    'ofcsol:pump',
    'Pump',
    6,
    UnderlyingAsset['sol:pump'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'c120968e-6ec2-4ddb-98f7-87c4480e461f',
    'ofcsol:pipe',
    'Pipe',
    9,
    UnderlyingAsset['sol:pipe'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '7d50630f-9bba-4a06-8665-4376ef1f128e',
    'ofcsol:drift',
    'Drift',
    6,
    UnderlyingAsset['sol:drift'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    '989eec31-a0d5-4cdc-b4de-6fca30cde366',
    'ofcsol:popcat',
    'POPCAT',
    9,
    UnderlyingAsset['sol:popcat'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'ca2a2bc9-ed79-426f-8378-96f9c9568526',
    'ofcsol:wif',
    'dogwifhat',
    6,
    UnderlyingAsset['sol:wif'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'ab833723-8b40-4fc4-8dd1-f5ea9a07c76c',
    'ofcsol:goat',
    'Goatseus Maximus',
    6,
    UnderlyingAsset['sol:goat'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'fe8e4d63-f2ed-4351-b9da-70a705444095',
    'ofcsol:mnde',
    'Marinade',
    9,
    UnderlyingAsset['sol:mnde'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'fc7ac820-4b48-4286-8881-9b418118198e',
    'ofcsol:jto',
    'Jito',
    9,
    UnderlyingAsset['sol:jto'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '9b6bd751-2057-4067-9e16-9a26df0e4127',
    'ofcsol:tnsr',
    'Tensor',
    9,
    UnderlyingAsset['sol:tnsr'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken('41230415-d199-44ff-b25d-fb8fc7e7d0f8', 'ofcsol:giga', 'Gigachad', 5, UnderlyingAsset['sol:giga']),
  ofcsolToken('895df245-0030-46f0-a113-21de232399ee', 'ofcsol:bome', 'Book Of Meme', 6, UnderlyingAsset['sol:bome']),
  ofcsolToken('9ff1f4ec-d06f-4657-806c-220fb0d598e5', 'ofcsol:io', 'IONET', 8, UnderlyingAsset['sol:io']),
  ofcsolToken(
    '8c8b6013-90d2-4a61-b978-c05f655ffeb4',
    'ofcsol:trump',
    'OFFICIAL TRUMP',
    6,
    UnderlyingAsset['sol:trump']
  ),
  ofcsolToken('c22873cf-c1be-419e-865e-510c42f2943c', 'ofcsol:ai16z', 'AI16Z', 9, UnderlyingAsset['sol:ai16z']),
  ofcsolToken(
    '250a1d56-2286-4aa1-b1dd-0eb99db194ae',
    'ofcsol:melania',
    'Melania Meme',
    6,
    UnderlyingAsset['sol:melania']
  ),
  ofcsolToken('ea60791b-6ab9-4c90-b691-b669e3815c1c', 'ofcsol:matrix', 'Matrix One', 9, UnderlyingAsset['sol:matrix']),
  ofcsolToken(
    '05e3371a-db83-4e9d-9e53-cbc557fc6de9',
    'ofcsol:eurcv',
    'EUR CoinVertible',
    2,
    UnderlyingAsset['sol:eurcv']
  ),
  ofcsolToken(
    '95fdc89e-e094-44d6-a6ee-3e71b067fa17',
    'ofcsol:layer',
    'Solayer',
    9,
    UnderlyingAsset['sol:layer'],
    SOL_OFC_TOKEN_FEATURES
  ),
  ofcsolToken(
    'da103839-dd2c-44db-bc26-40df2847304f',
    'ofcsol:rock',
    'Zenrock',
    6,
    UnderlyingAsset['sol:rock'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '78a9e2b8-40a5-4424-ae67-808248dc99cc',
    'ofcsol:dood',
    'Doodles',
    9,
    UnderlyingAsset['sol:dood'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'fb670b5e-1b5f-43d6-abfe-d1a19983f0aa',
    'ofcsol:sb',
    'Solbank',
    9,
    UnderlyingAsset['sol:sb'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'db1acb26-112e-44b2-a2d5-7df402916f2a',
    'ofcsol:dfdvsol',
    'DeFi Development Corp Staked SOL',
    9,
    UnderlyingAsset['sol:dfdvsol'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'b6980974-4d8e-403c-95f2-d56d1ea07269',
    'ofcsol:chillguy',
    'Just a chill guy',
    6,
    UnderlyingAsset['sol:chillguy'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '8ca042ad-dc79-4241-bdc6-0095627f2d68',
    'ofcsol:grph',
    'Soul Graph',
    6,
    UnderlyingAsset['sol:grph'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '75a572c8-a76e-4f27-a275-2ad1abe7a595',
    'ofcsol:moodeng',
    'Moo Deng',
    6,
    UnderlyingAsset['sol:moodeng'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'd14c520f-5b02-4f19-a48d-f1a158cdf066',
    'ofcsol:hsol',
    'Helius Staked SOL',
    9,
    UnderlyingAsset['sol:hsol'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '4074f374-2229-41f4-a79c-2cd9a3e8a56f',
    'ofcsol:superbonds',
    'SuperBonds',
    6,
    UnderlyingAsset['sol:superbonds'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '84304532-c319-4d24-977c-63ab57330cf7',
    'ofcsol:would',
    'Would',
    6,
    UnderlyingAsset['sol:would'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '486c6fd0-ea58-44c5-acee-7a523337faf2',
    'ofcsol:dog',
    'Dog (Bitcoin)',
    5,
    UnderlyingAsset['sol:dog'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '68cf253c-fea8-4255-922e-65ff53bd0c9d',
    'ofcsol:dont',
    'DisclaimerCoin',
    6,
    UnderlyingAsset['sol:dont'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '3d4bfe68-49cb-4d30-aef0-d143a9e9d9a7',
    'ofcsol:saros',
    'Saros',
    6,
    UnderlyingAsset['sol:saros'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '791dc370-17c2-4c15-80b0-649889dd5b0a',
    'ofcsol:babydoge',
    'Baby Doge',
    1,
    UnderlyingAsset['sol:babydoge'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '3e11dbb8-99e2-46b6-8dac-5810ef90ab26',
    'ofcsol:useless',
    'Useless Coin',
    6,
    UnderlyingAsset['sol:useless'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '4fed6bd6-884c-4ac2-8c18-ecc9cc9350cc',
    'ofcsol:gohome',
    'GOHOME',
    6,
    UnderlyingAsset['sol:gohome'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '27f505d7-c642-478a-adef-d93df942e87d',
    'ofcsol:aura',
    'Aura',
    6,
    UnderlyingAsset['sol:aura'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '242556a0-a792-48e0-9527-5ae6a5d9b4c1',
    'ofcsol:me',
    'Magic Eden',
    6,
    UnderlyingAsset['sol:me'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '95e2526f-3500-42cf-8207-dab2c52de9aa',
    'ofcsol:alch',
    'Alchemist AI',
    6,
    UnderlyingAsset['sol:alch'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'b291bc5e-374f-40b1-9f55-88f43c46079b',
    'ofcsol:launchcoin',
    'Launch Coin on Believe',
    9,
    UnderlyingAsset['sol:launchcoin'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '5b739473-b679-47ef-8312-c63e61e2e00c',
    'ofcsol:stik',
    'Staika',
    9,
    UnderlyingAsset['sol:stik'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '35196f56-2259-470b-9ff1-1d4271a518be',
    'ofcsol:chill',
    'Chillchat',
    9,
    UnderlyingAsset['sol:chill'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'e7bd47d4-caf1-4308-b939-ac1a8c301b22',
    'ofcsol:zbcn',
    'Zebec Network',
    6,
    UnderlyingAsset['sol:zbcn'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '3eb1b663-f67f-4237-8dcd-e1490d07e4ff',
    'ofcsol:benji',
    'BENJI',
    9,
    UnderlyingAsset['sol:benji'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken('deaf138b-b1f7-476d-8de6-a268d56b8b0b', 'ofcsol:usd1', 'USD1', 6, UnderlyingAsset['sol:usd1'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('4cde3d6b-1b58-49f2-a689-6242d819ed3d', 'ofcsol:gousd', 'goUSD', 6, UnderlyingAsset['sol:gousd'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('d398e9e1-1a3e-4307-9e31-e1dbc03aa0f0', 'ofcsol:sofid', 'SoFiUSD', 6, UnderlyingAsset['sol:sofid'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('b53025fd-20e7-4a61-8893-2f26ed2daa7b', 'ofcsol:gospcx', 'SpaceX', 9, UnderlyingAsset['sol:gospcx'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('6c0272a3-e333-4d78-9dd8-0745a0668f9b', 'ofcsol:goamzn', 'Amazon', 9, UnderlyingAsset['sol:goamzn'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('352824c8-bcfc-4f7e-9142-59db2cfeb85d', 'ofcsol:gobtgo', 'BitGo', 9, UnderlyingAsset['sol:gobtgo'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('b4f4081e-e348-4a59-9a94-e404839afc46', 'ofcsol:gogoogl', 'Alphabet', 9, UnderlyingAsset['sol:gogoogl'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('d18af603-8f9a-47b5-9e75-3f0f4cf08938', 'ofcsol:gometa', 'Meta', 9, UnderlyingAsset['sol:gometa'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('84480a34-3c35-4b46-a6f1-004b94df8c0c', 'ofcsol:gomsft', 'Microsoft', 9, UnderlyingAsset['sol:gomsft'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('7b1df915-0c88-4309-b644-c57555d0d0d9', 'ofcsol:gonvda', 'NVIDIA', 9, UnderlyingAsset['sol:gonvda'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken('08a32cc3-6396-4eec-9523-d232d1e885db', 'ofcsol:gotsla', 'Tesla', 9, UnderlyingAsset['sol:gotsla'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
    CoinFeature.TOKENIZED_EQUITY,
    CoinFeature.BITGO_TOKENIZED_EQUITY,
  ]),
  ofcsolToken(
    'e343b3c2-dcbb-4a9f-a60e-3dd79825c5fb',
    'ofcsol:rksol',
    'Starke Staked SOL',
    9,
    UnderlyingAsset['sol:rksol'],
    [...SOL_TOKEN_FEATURES]
  ),
  ofcsolToken('aac718d6-1cc1-411e-8a48-112d221e7c4d', 'ofcsol:usda1', 'ANDX USD', 9, UnderlyingAsset['sol:usda1'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('debe0717-f965-4461-9765-83a4d36798c2', 'ofcsol:ponke', 'PONKE', 9, UnderlyingAsset['sol:ponke'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken(
    '5ca28579-3426-4d86-87f9-91714d668905',
    'ofcsol:jellyjelly',
    'Jelly-My-Jelly',
    6,
    UnderlyingAsset['sol:jellyjelly'],
    [...SOL_TOKEN_FEATURES]
  ),
  ofcsolToken('1f2639f1-9e28-4019-962a-dca99881132f', 'ofcsol:yu', 'Yala Stablecoin', 6, UnderlyingAsset['sol:yu'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('7b69cfb7-963d-4c06-a877-5da6d5ace4c9', 'ofcsol:met', 'Meteora', 6, UnderlyingAsset['sol:met'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('11910d65-41cb-430b-a431-3bca840d6654', 'ofcsol:white', 'Whiterock', 8, UnderlyingAsset['sol:white'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('c1e66367-f6c9-4542-a645-303a1cdcc78d', 'ofcsol:yzy', 'YZY Money', 6, UnderlyingAsset['sol:yzy'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('74479eb1-2582-4ba9-bfb1-36eefb19769a', 'ofcsol:wild', 'Wilder World', 9, UnderlyingAsset['sol:wild'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken(
    '6e5bfd2d-ec0b-4db1-b4eb-bb145dae31c8',
    'ofcsol:npc',
    'Non-Playable Coin (Wormhole)',
    8,
    UnderlyingAsset['sol:npc'],
    [...SOL_TOKEN_FEATURES]
  ),
  ofcsolToken(
    '3d5e7a1c-7b99-4dfe-8e3d-f936767da963',
    'ofcsol:aix',
    'Aixbt by Virtuals',
    8,
    UnderlyingAsset['sol:aix'],
    [...SOL_TOKEN_FEATURES]
  ),
  ofcsolToken('def16c1f-6e24-436e-8f96-6bbdf029104e', 'ofcsol:troll', 'Troll', 6, UnderlyingAsset['sol:troll'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('dad36108-8b0b-45e5-8302-4a409d39d9dd', 'ofcsol:ban', 'Comedian', 6, UnderlyingAsset['sol:ban'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('9e24ffdf-51e9-420a-b1a2-2102cd67f074', 'ofcsol:dbr', 'deBridge', 6, UnderlyingAsset['sol:dbr'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('6c7f43d5-5c79-4aca-bee9-d3baca24d034', 'ofcsol:bless', 'Bless', 9, UnderlyingAsset['sol:bless'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('9ff08ec4-b971-4fb6-ab72-9e4fb28bebbe', 'ofcsol:cpool', 'Clearpool', 9, UnderlyingAsset['sol:cpool'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('eb7fee33-653e-4314-a4fd-c24b3b4641f4', 'ofcsol:home', 'Home', 9, UnderlyingAsset['sol:home'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('40d74e37-2a44-4ce9-9f26-7229f741168e', 'ofcsol:oob', 'Oobit', 6, UnderlyingAsset['sol:oob'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('a4db15b5-41db-4ad9-b69a-88306e8c5dfe', 'ofcsol:soon', 'Soon Token', 9, UnderlyingAsset['sol:soon'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken('0f9985a2-da91-4c0e-a683-8108750cc600', 'ofcsol:wylds', 'Hastra wYLDS', 6, UnderlyingAsset['sol:wylds'], [
    ...SOL_TOKEN_FEATURES,
  ]),
  ofcsolToken(
    'b08c09fd-73fb-4b7f-8377-72225cd8c256',
    'ofcsol:dupe',
    'Dupe',
    9,
    UnderlyingAsset['sol:dupe'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '2ffdb51c-0950-481a-b983-d8fc6f79e15d',
    'ofcsol:tank',
    'AgentTank',
    6,
    UnderlyingAsset['sol:tank'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'a5bf88db-3b47-4c7a-8faa-89d46f533614',
    'ofcsol:grift',
    'Orbit',
    6,
    UnderlyingAsset['sol:grift'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken('ceb01fe5-edc8-4c2b-a27a-d2d10bb5c12d', 'ofcsol:usdk', 'Kast USDK', 6, UnderlyingAsset['sol:usdk'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken('6ac3b85c-0561-4ff1-a8be-12d23409c49b', 'ofcsol:usdky', 'Kast USDKY', 6, UnderlyingAsset['sol:usdky'], [
    ...SOL_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcsolToken(
    '74c35273-927d-4ff2-8ca9-50481a1c7e43',
    'ofcsol:wave',
    'Waveform',
    6,
    UnderlyingAsset['sol:wave'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '37fcfc49-1579-429d-b82f-cf074e21f1f1',
    'ofcsol:usdcv',
    'USD CoinVertible',
    2,
    UnderlyingAsset['sol:usdcv'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  ofcsolToken(
    '696aa26f-332c-4a1e-a0bd-e3a80f4cac9b',
    'ofcsol:2z',
    'DoubleZero',
    8,
    UnderlyingAsset['sol:2z'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'fa0722c2-8acd-4266-95dd-ba0edc326367',
    'ofcsol:cloud',
    'Cloud',
    9,
    UnderlyingAsset['sol:cloud'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '6a46ca44-5d92-4b18-973c-9cef3d18bf5f',
    'ofcsol:eliza',
    'Eliza',
    9,
    UnderlyingAsset['sol:eliza'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '663123e0-8326-4d10-a362-8549f9d42321',
    'ofcsol:eurc',
    'EURC',
    6,
    UnderlyingAsset['sol:eurc'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '90c297d2-853b-4322-9050-809254c9cfc2',
    'ofcsol:dynosol',
    'dynoSOL',
    9,
    UnderlyingAsset['sol:dynosol'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '0c6e3dcc-9009-4f38-8895-09844dc9e81f',
    'ofcsol:cipher',
    'Cipher',
    9,
    UnderlyingAsset['sol:cipher'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '016a4786-73bc-44c3-8a5a-1d0abc835545',
    'ofcsol:bio',
    'Bio Protocol',
    9,
    UnderlyingAsset['sol:bio'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '7bd2ca03-7998-45f1-8b13-59574530316c',
    'ofcsol:rekt',
    'Rekt',
    4,
    UnderlyingAsset['sol:rekt'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'ce1e7789-6684-4a50-baf0-570c9c18120c',
    'ofcsol:xyo',
    'XY Oracle',
    8,
    UnderlyingAsset['sol:xyo'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '108f4e91-2046-46d0-9607-cd4f633ae93d',
    'ofcsol:zig',
    'ZIGChain',
    8,
    UnderlyingAsset['sol:zig'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '95aa4c0f-c1d9-41ab-8201-55a4bbab4609',
    'ofcsol:ford',
    'Forward Industries, Inc',
    6,
    UnderlyingAsset['sol:ford'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '2d314473-29f8-4f1d-aa6a-8f13e60ec2d1',
    'ofcsol:glxy',
    'Galaxy Digital Inc. Class A Common Stock',
    6,
    UnderlyingAsset['sol:glxy'],
    SOL_TOKEN_FEATURES
  ),

  ofcsolToken(
    '1f3e4b1c-2f0e-4d6a-8e2e-1c4f3e4b1c2f',
    'ofcsol:xsgd',
    'StraitsX SGD',
    6,
    UnderlyingAsset['sol:xsgd'],
    SOL_TOKEN_FEATURES
  ),

  ofcsolToken(
    'b4f8e1d2-3c4b-4a5d-9e6f-7a8b9c0d1e2f',
    'ofcsol:straitxusd',
    'StraitsX USD',
    6,
    UnderlyingAsset['sol:straitxusd'],
    SOL_TOKEN_FEATURES
  ),

  ofcsolToken(
    'd3c4b5a6-7e8f-4a0b-9c2d-3e4f5a6b7c8d',
    'ofcsol:usx',
    'USX',
    6,
    UnderlyingAsset['sol:usx'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    '565e0b5f-26d3-4d60-9f04-24a85d3298f7',
    'ofcsol:xnet',
    'XNET Mobile',
    6,
    UnderlyingAsset['sol:xnet'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken(
    'fa15fdb4-4134-45ee-8184-43fa7f77b648',
    'ofcsol:kmno',
    'Kamino',
    6,
    UnderlyingAsset['sol:kmno'],
    SOL_TOKEN_FEATURES
  ),

  tofcsolToken(
    '24d678cf-e0f0-4cde-a338-d754289c5b27',
    'ofctsol:slnd',
    'testnet SOLEND',
    9,
    UnderlyingAsset['tsol:slnd'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    'fccfb15d-e75e-41b6-8984-b240c94ac5aa',
    'ofctsol:wsol',
    'Testnet Wrapped Sol',
    9,
    UnderlyingAsset['tsol:wsol'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    '5610a965-d046-46e2-9077-40f496be3f18',
    'ofctsol:orca',
    'testnet ORCA',
    9,
    UnderlyingAsset['tsol:orca'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    '8a9b4003-c762-4217-a776-7f2d4c613aef',
    'ofctsol:ttkb',
    'testnet TokenBloq',
    6,
    UnderlyingAsset['tsol:ttkb'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    '6fd31137-ab29-441e-9136-8b4bad4f0477',
    'ofctsol:usdc',
    'testnet USD Coin',
    9,
    UnderlyingAsset['tsol:usdc'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    '431a593e-0396-4d68-9db6-901d312df47d',
    'ofctsol:ray',
    'testnet Raydium',
    9,
    UnderlyingAsset['tsol:ray'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    'ff1955c9-988d-4c9e-86e7-cf589bb3d66f',
    'ofctsol:gmt',
    'testnet GMT',
    9,
    UnderlyingAsset['tsol:gmt'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    '308d63c0-3a74-49c9-98d8-a4fe52e58226',
    'ofctsol:usdt',
    'testnet USD Tether',
    9,
    UnderlyingAsset['tsol:usdt'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    '73a332da-1abf-4c4b-b5b5-f03fe36738cb',
    'ofctsol:srm',
    'testnet Serum',
    9,
    UnderlyingAsset['tsol:srm'],
    SOL_TOKEN_FEATURES
  ),

  tofcsolToken(
    '20b20bc7-86b8-4f58-a8e9-a7cedbc2a507',
    'ofctsol:gari',
    'testnet Gari Token',
    9,
    UnderlyingAsset['tsol:gari'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    '3bca91fa-2c1a-4e7a-b1f1-b9c4402075a2',
    'ofctsol:hnt',
    'testnet Helium Network Token',
    8,
    UnderlyingAsset['sol:hnt'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    'fb69f06b-d5a1-4b97-b40f-736174ccb53f',
    'ofctsol:usd1',
    'Test USD1 Token',
    6,
    UnderlyingAsset['sol:usd1'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    '31e8b2fa-7867-4567-bb76-0a83a08854bf',
    'ofctsol:sofid',
    'Test SoFiUSD',
    6,
    UnderlyingAsset['tsol:sofid'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    '43b493f6-a3b6-4a0d-81f3-0d26d9c26508',
    'ofctsol:stgsofid',
    'Test SoFiUSD',
    6,
    UnderlyingAsset['tsol:stgsofid'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    '3441411c-d379-4f61-9630-1e8de117717a',
    'ofctsol:stggospcx',
    'Test SpaceX',
    9,
    UnderlyingAsset['tsol:stggospcx'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '84f901ed-5654-47a7-9d08-7ff7c27a8c16',
    'ofctsol:gospcx',
    'Test SpaceX',
    9,
    UnderlyingAsset['tsol:gospcx'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    'c5410a9e-3e95-4aba-97fd-78088513dc9c',
    'ofctsol:usdcv2',
    'Testnet USD Coin V2',
    6,
    UnderlyingAsset['tsol:usdc'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    'a42e9d17-540e-4a0d-9dd1-ce9d997517bb',
    'ofctsol:goamzn',
    'Test Amazon',
    9,
    UnderlyingAsset['tsol:goamzn'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    'effad595-0090-4a84-9544-4bff06bc092d',
    'ofctsol:stggoamzn',
    'Test Amazon',
    9,
    UnderlyingAsset['tsol:stggoamzn'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    'b2099aec-7f32-4eb9-b186-cdf9bf975b94',
    'ofctsol:gobtgo',
    'Test BitGo',
    9,
    UnderlyingAsset['tsol:gobtgo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '5203ca5e-bb04-4b4d-83ab-58199eb4d2e6',
    'ofctsol:stggobtgo',
    'Test BitGo',
    9,
    UnderlyingAsset['tsol:stggobtgo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '1d9f63e3-0566-4bb6-9c8d-47c4b2e8407f',
    'ofctsol:gogoogl',
    'Test Alphabet',
    9,
    UnderlyingAsset['tsol:gogoogl'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '1c12f9fe-9335-46b2-be74-4138fbf33dd8',
    'ofctsol:stggogoogl',
    'Test Alphabet',
    9,
    UnderlyingAsset['tsol:stggogoogl'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    'af204f6b-0119-4211-832a-8939717e0d73',
    'ofctsol:gometa',
    'Test Meta',
    9,
    UnderlyingAsset['tsol:gometa'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '1a3a65bd-636f-45c8-abae-c74c62ad897b',
    'ofctsol:stggometa',
    'Test Meta',
    9,
    UnderlyingAsset['tsol:stggometa'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '72ce0fb6-0abf-471b-9486-d204810749b8',
    'ofctsol:gomsft',
    'Test Microsoft',
    9,
    UnderlyingAsset['tsol:gomsft'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '113a4d06-c3f7-4682-ac6f-a8d5472c4632',
    'ofctsol:stggomsft',
    'Test Microsoft',
    9,
    UnderlyingAsset['tsol:stggomsft'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '36a98152-0068-4cc9-ac99-cc339bd88807',
    'ofctsol:gonvda',
    'Test NVIDIA',
    9,
    UnderlyingAsset['tsol:gonvda'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '21201768-d166-4503-96c4-5c3dc2e6d828',
    'ofctsol:stggonvda',
    'Test NVIDIA',
    9,
    UnderlyingAsset['tsol:stggonvda'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '164824db-1c7b-4540-873e-7be82de25203',
    'ofctsol:gotsla',
    'Test Tesla',
    9,
    UnderlyingAsset['tsol:gotsla'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '3737ab0f-d759-49e9-9dce-2e10372e1c16',
    'ofctsol:stggotsla',
    'Test Tesla',
    9,
    UnderlyingAsset['tsol:stggotsla'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '21567898-926b-45c5-aafa-7f61f6d4df16',
    'ofctsol:stgaaplgo',
    'Test Apple',
    9,
    UnderlyingAsset['tsol:stgaaplgo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '92263fa0-9218-477c-b1b9-2f827da72fcf',
    'ofctsol:stgamzngo',
    'Test Amazon',
    9,
    UnderlyingAsset['tsol:stgamzngo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '1caadf04-c4fa-4b3f-9170-da5b73fe8cc7',
    'ofctsol:stggooglgo',
    'Test Alphabet',
    9,
    UnderlyingAsset['tsol:stggooglgo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '25521e04-8390-42dc-a01c-f02189dc1795',
    'ofctsol:stgmetago',
    'Test Meta',
    9,
    UnderlyingAsset['tsol:stgmetago'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    'f4500eba-e625-4c83-88f9-1320f6601c1a',
    'ofctsol:stgmsftgo',
    'Test Microsoft',
    9,
    UnderlyingAsset['tsol:stgmsftgo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '3e89dc81-9666-4f8e-9c1f-2860057da534',
    'ofctsol:stgnvdago',
    'Test NVIDIA',
    9,
    UnderlyingAsset['tsol:stgnvdago'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '1e3e21f0-eec7-4c37-985b-15bbd27bc73f',
    'ofctsol:stgspcxgo',
    'Test SpaceX',
    9,
    UnderlyingAsset['tsol:stgspcxgo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '7e9326f8-0aeb-41d3-b71e-ff0253e97073',
    'ofctsol:stgspygo',
    'Test SPY',
    9,
    UnderlyingAsset['tsol:stgspygo'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '3cf698f5-b4cf-4586-b6f2-52467cc54bc1',
    'ofctsol:stgtslago',
    'Test Tesla',
    9,
    UnderlyingAsset['tsol:stgtslago'],
    [...SOL_TOKEN_FEATURES, CoinFeature.TOKENIZED_EQUITY, CoinFeature.BITGO_TOKENIZED_EQUITY]
  ),
  tofcsolToken(
    '750f0e40-c5b9-464f-874f-dc455cf1494b',
    'ofctsol:stgusd1',
    'Test USD1 Token',
    6,
    UnderlyingAsset['sol:usd1'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    'cc4c424f-d4e1-4674-8c5f-a1f6754ebde5',
    'ofctsol:gousd',
    'Testnet goUSD',
    6,
    UnderlyingAsset['tsol:gousd'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    '0ed96aeb-fdb5-4426-81b2-05791d4c21d8',
    'ofctsol:stggousd',
    'Testnet goUSD',
    6,
    UnderlyingAsset['tsol:stggousd'],
    [...SOL_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcsolToken(
    'c9ee21a5-d000-45b6-a045-cb307810434b',
    'ofctsol:trump',
    'Test OFFICIAL TRUMP',
    6,
    UnderlyingAsset['sol:trump'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    'ad6d7d4e-894b-4cf9-bb66-e4341717969a',
    'ofctsol:txsgd',
    'Test StraitsX SGD',
    6,
    UnderlyingAsset['tsol:txsgd'],
    SOL_TOKEN_FEATURES
  ),
  tofcsolToken(
    'ca0fb21b-d75d-40c2-b7fe-18a451b81bd5',
    'ofctsol:txusd',
    'Test StraitsX USD',
    6,
    UnderlyingAsset['tsol:txusd'],
    SOL_TOKEN_FEATURES
  ),

  tofcTronToken('937efe97-a17a-4d2a-aaf2-0ffdb529a943', 'ofcttrx:usdt', 'Tether USD', 6, UnderlyingAsset['ttrx:usdt']),
  tofcTronToken(
    '26d82f2c-47fd-474f-be79-246117214e0e',
    'ofcttrx:usd1',
    'Test USD1 Token',
    18,
    UnderlyingAsset['ttrx:usd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcTronToken(
    '8e2ca812-2dee-4264-b5da-20d52a9194c8',
    'ofcttrx:stgusd1',
    'Test USD1 Token',
    18,
    UnderlyingAsset['ttrx:stgusd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcTronToken(
    '3d2cbf78-560a-40a2-af64-470cc865dafb',
    'ofcttrx:tusdlt',
    'Test USDLT',
    6,
    UnderlyingAsset['ttrx:tusdlt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcTronToken(
    '94b00b66-68a4-45ed-b772-77e5bca1e34c',
    'ofctrx:usdt',
    'Tether USD',
    6,
    UnderlyingAsset['trx:usdt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcTronToken(
    '486dca06-5709-45ee-8b35-677e3d27509f',
    'ofctrx:usd1',
    'USD1 Token',
    18,
    UnderlyingAsset['trx:usd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcTronToken('d953a72b-b7b9-4c8d-97bd-f03394e30608', 'ofctrx:trxs', 'Staked TRX', 18, UnderlyingAsset['trx:trxs']),
  ofcTronToken('d1f624a6-8d53-4c59-abdb-65fc12204ea3', 'ofctrx:jst', 'Just', 18, UnderlyingAsset['trx:jst']),
  // CECHO-1941 batch tokens
  ofcTronToken('cb344940-e0ab-4ac6-845e-67850e9cb5a2', 'ofctrx:real', 'RealLink', 6, UnderlyingAsset['trx:real']),
  ofcXrpToken(
    '6a173023-5faf-4a0a-af38-b8be98abe94f',
    'ofcxrp:rlusd',
    'Ripple USD',
    15,
    UnderlyingAsset['xrp:rlusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcXrpToken(
    'bd406dab-3b55-4ab5-b0a5-74b9f94268a3',
    'ofctxrp:rlusd',
    'RLUSD',
    15,
    UnderlyingAsset['txrp:rlusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcXrpToken('da12fc69-9373-4437-ad3c-076df9207379', 'ofcxrp:usdc', 'USDC', 15, UnderlyingAsset['xrp:usdc']),
  tofcXrpToken(
    '1d5655d3-9e2a-4136-9749-50e5a9c93c16',
    'ofctxrp:usdc',
    'Test USDC',
    15,
    UnderlyingAsset['txrp:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcXrpToken(
    'c9da00b4-ee95-40c2-a96d-e73587bfd4ea',
    'ofcxrp:eurcv',
    'EUR CoinVertible',
    15,
    UnderlyingAsset['xrp:eurcv']
  ),
  ofcXrpToken('eb3c02de-7221-4fde-9235-5cc576eb7c8b', 'ofcxrp:xsgd', 'XSGD', 15, UnderlyingAsset['xrp:xsgd']),
  ofcXrpToken(
    '46c75216-5498-4417-b73c-a08c11d693ad',
    'ofcxrp:tbill',
    'OpenEden T-Bills',
    15,
    UnderlyingAsset['xrp:tbill']
  ),
  ofcXrpToken('48ee9d32-9a99-4fd2-8636-021b150e6580', 'ofcxrp:veur', 'VNX Euro', 15, UnderlyingAsset['xrp:veur']),
  ofcXrpToken(
    '5b175d47-b21a-4fdd-8b84-7a6cb53697bc',
    'ofcxrp:vchf',
    'VNX Swiss Frank',
    15,
    UnderlyingAsset['xrp:vchf']
  ),
  ofcXrpToken('54c3a5df-ad9f-42a9-82fc-ef8617ec6ebf', 'ofcxrp:vgbp', 'VNX Pound', 15, UnderlyingAsset['xrp:vgbp']),
  ofcXrpToken('1813238c-8cc5-4b79-9959-793c5c220b1d', 'ofcxrp:solo', 'Sologenic', 15, UnderlyingAsset['xrp:solo']),
  ofcXrpToken('4c875336-64dc-427b-bde7-eb25e2f20272', 'ofcxrp:aau', 'Archax', 15, UnderlyingAsset['xrp:aau']),
  ofcXrpToken('2744ab2a-f7e6-4606-aed1-11d7dffca18e', 'ofcxrp:fiuaxrp', 'FIUAXRP', 15, UnderlyingAsset['xrp:fiuaxrp']),
  ofcXrpToken('ab1f352f-4967-4c4f-bbf4-2f5e16a2e0c1', 'ofcxrp:zaru', 'ZAR Universal', 15, UnderlyingAsset['xrp:zaru']),
  ofcXrpToken(
    'cc4e5d2c-ee3b-4573-97d4-b6134345a58b',
    'ofcxrp:aus',
    'Aviva Investors US Dollar Liquidity Fund',
    0,
    UnderlyingAsset['xrp:aus']
  ), // CSHLD-2301
  ofcXrpToken(
    '07d84a39-b714-43a5-b8ee-e7520de4a376',
    'ofcxrp:agb',
    'Aviva Investors Sterling Liquidity Fund',
    0,
    UnderlyingAsset['xrp:agb']
  ), // CHALO-2401
  tofcXrpToken('0c22d8ef-4c27-4088-bd3d-eb76484d5edf', 'ofctxrp:xsgd', 'XSGB', 15, UnderlyingAsset['txrp:xsgd']),
  ofcArbethErc20(
    'df2296e6-366e-4707-bab0-bf16ce592601',
    'ofcarbeth:link',
    'Chainlink Token',
    18,
    UnderlyingAsset['arbeth:link']
  ),
  ofcArbethErc20(
    '7c49e631-1fbc-4e9e-aef5-fe04c5ebeb79',
    'ofcarbeth:spxux',
    'WisdomTree 500 Digital Fund (SPXUX)',
    18,
    UnderlyingAsset['arbeth:spxux']
  ),
  ofcArbethErc20('f4f0e2d4-9937-49a6-a6f2-80e1717a5d82', 'ofcarbeth:trn', 't3rn', 18, UnderlyingAsset['arbeth:trn']),
  ofcArbethErc20(
    '0cf9baf8-eca6-47b2-82e1-6ca0ee09f760',
    'ofcarbeth:xsgdv2',
    'XSGD (Bridged)',
    6,
    UnderlyingAsset['arbeth:xsgdv2']
  ),
  ofcArbethErc20(
    '59220e6e-d94b-40b7-8e10-2f7c691c2482',
    'ofcarbeth:usdcv2',
    'USD Coin (native)',
    6,
    UnderlyingAsset['arbeth:usdcv2'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcArbethErc20(
    'eed6696c-9c38-4897-9cae-de3aa3cb6297',
    'ofcarbeth:usdc',
    'USD Coin',
    6,
    UnderlyingAsset['arbeth:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcArbethErc20(
    'cb8b1d90-f1e4-45e2-b760-1d073c7edccc',
    'ofcarbeth:vchf',
    'VNX Franc',
    18,
    UnderlyingAsset['arbeth:vchf']
  ),
  ofcArbethErc20(
    '8087ff3d-3157-43b8-b6d1-a9e62a12b3ec',
    'ofcarbeth:veur',
    'VNX Euro',
    18,
    UnderlyingAsset['arbeth:veur']
  ),
  ofcArbethErc20(
    '4834e014-0282-4e27-ad9c-c4a4468ce732',
    'ofcarbeth:usdt',
    'Tether USD',
    6,
    UnderlyingAsset['arbeth:usdt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcArbethErc20(
    '92aaec83-0a93-4efe-bb4d-da9fa615c40a',
    'ofcarbeth:usdai',
    'USDai',
    18,
    UnderlyingAsset['arbeth:usdai'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcArbethErc20(
    '08ae246f-85fa-42dd-8d78-f14b07309874',
    'ofcarbeth:susdai',
    'Staked USDai',
    18,
    UnderlyingAsset['arbeth:susdai']
  ),
  ofcArbethErc20(
    'e91ce545-8ace-4f12-b6d4-8c5a3e84022f',
    'ofcarbeth:arb',
    'Arbitrum',
    18,
    UnderlyingAsset['arbeth:arb']
  ),
  ofcArbethErc20(
    '1ba44303-cdf1-4322-bb82-54adbbbbd7f0',
    'ofcarbeth:tbill',
    'OpenEden T-Bills',
    6,
    UnderlyingAsset['arbeth:tbill']
  ),
  ofcArbethErc20('5be753ec-179f-4bad-8552-b3190b723779', 'ofcarbeth:xai', 'Xai', 18, UnderlyingAsset['arbeth:xai']),
  ofcArbethErc20(
    '9b9aa1f5-d7fc-40c9-a87c-e740509dd1a1',
    'ofcarbeth:flttx',
    'WisdomTree Floating Rate Treasury Digital Fund',
    18,
    UnderlyingAsset['arbeth:flttx']
  ),
  ofcArbethErc20(
    '5eba6e27-131b-42fd-b71c-c9dfeb172c11',
    'ofcarbeth:wtsix',
    'WisdomTree Short-Duration Income Digital Fund',
    18,
    UnderlyingAsset['arbeth:wtsix']
  ),
  ofcArbethErc20(
    'c3f3dd69-bc25-4420-8380-f7feafd185c7',
    'ofcarbeth:modrx',
    'WisdomTree Siegel Moderate Digital Fund',
    18,
    UnderlyingAsset['arbeth:modrx']
  ),
  ofcArbethErc20(
    '11b7ceeb-15eb-4a49-af99-ef4e7f07dd5f',
    'ofcarbeth:techx',
    'WisdomTree Technology & Innovation 100 Digital Fund',
    18,
    UnderlyingAsset['arbeth:techx']
  ),
  ofcArbethErc20(
    'fae855e2-46e2-4e7e-9a93-2765daa95dfe',
    'ofcarbeth:wtsyx',
    'WisdomTree Short-Term Treasury Digital Fund',
    18,
    UnderlyingAsset['arbeth:wtsyx']
  ),
  ofcArbethErc20(
    'a873b787-009e-483d-bc52-958a3f302510',
    'ofcarbeth:wtlgx',
    'WisdomTree Long Term Treasury Digital Fund',
    18,
    UnderlyingAsset['arbeth:wtlgx']
  ),
  ofcArbethErc20(
    '84bcab0f-d063-40b9-bdcf-41f2d5f002e4',
    'ofcarbeth:wttsx',
    'WisdomTree 3-7 Year Treasury Digital Fund',
    18,
    UnderlyingAsset['arbeth:wttsx']
  ),
  ofcArbethErc20(
    'dd79a31a-6a3d-43dd-ab3b-b9051556cf0e',
    'ofcarbeth:tipsx',
    'WisdomTree TIPS Digital Fund',
    18,
    UnderlyingAsset['arbeth:tipsx']
  ),
  ofcArbethErc20(
    '41d0448d-8623-4605-9c9b-06ce9018b4fd',
    'ofcarbeth:wtstx',
    'WisdomTree 7-10 Year Treasury Digital Fund',
    18,
    UnderlyingAsset['arbeth:wtstx']
  ),
  ofcArbethErc20(
    'aecd4e53-b15f-4626-bd66-b0cb07125d6f',
    'ofcarbeth:wtgxx',
    'WisdomTree Government Money Market Digital Fund',
    18,
    UnderlyingAsset['arbeth:wtgxx']
  ),
  ofcArbethErc20(
    '74992d6a-9c06-4048-9197-edb2adbcb455',
    'ofcarbeth:lngvx',
    'WisdomTree Siegel Longevity Digital Fund',
    18,
    UnderlyingAsset['arbeth:lngvx']
  ),
  ofcArbethErc20(
    '72557b5e-ff71-4bba-bcfb-38d0261292bc',
    'ofcarbeth:eqtyx',
    'WisdomTree Siegel Global Equity Digital Fund',
    18,
    UnderlyingAsset['arbeth:eqtyx']
  ),
  ofcArbethErc20(
    'cc8afc16-5323-41d3-a8d3-6f5f73c53392',
    'ofcarbeth:anime',
    'Animecoin',
    18,
    UnderlyingAsset['arbeth:anime']
  ),
  ofcArbethErc20(
    '6929c56f-82c5-49d5-b920-28cb62f82aff',
    'ofcarbeth:benji',
    'Franklin OnChain U.S. Government Money Fund',
    18,
    UnderlyingAsset['arbeth:benji']
  ),
  ofcArbethErc20(
    '9e70657b-5970-4aed-bcb9-a67daef39a91',
    'ofcarbeth:chip',
    'USD.AI',
    18,
    UnderlyingAsset['arbeth:chip']
  ),
  ofcArbethErc20(
    '2cca89a3-788d-499b-bb41-a35ce2428d9e',
    'ofcarbeth:dolo',
    'Dolomite',
    18,
    UnderlyingAsset['arbeth:dolo']
  ),
  ofcArbethErc20(
    'f0b86f29-7b4c-4d16-abeb-12afdd2d6755',
    'ofcarbeth:rdnt',
    'Radiant Capital',
    18,
    UnderlyingAsset['arbeth:rdnt']
  ),

  ofcArbethErc20('f3e1e2e1-2d3b-4c4a-9e6f-7a8b9c0d1e2f', 'ofcarbeth:gmx', 'GMX', 18, UnderlyingAsset['arbeth:gmx']),

  ofcArbethErc20(
    'a1b2c3d4-e5f6-4890-abcd-ef1234567890',
    'ofcarbeth:pendle',
    'Pendle',
    18,
    UnderlyingAsset['arbeth:pendle']
  ),
  ofcArbethErc20(
    '870deb9f-5e40-4889-a2b9-4fadb69d5db1',
    'ofcarbeth:uxlink',
    'UXLINK Token',
    18,
    UnderlyingAsset['arbeth:uxlink']
  ),
  ofcArbethErc20(
    'b1fd241b-97a9-4074-a3ee-cbfd5b4ed431',
    'ofcarbeth:zro',
    'LayerZero',
    18,
    UnderlyingAsset['arbeth:zro']
  ),
  ofcArbethErc20(
    '1680b663-da25-4e0e-8661-2770f51fc348',
    'ofcarbeth:tt',
    'Test Token',
    18,
    UnderlyingAsset['arbeth:tt']
  ),
  ofcArbethErc20(
    '51d64734-29a7-4d95-ab81-4073d3071945',
    'ofcarbeth:testtsla',
    'Tesla (Test)',
    18,
    UnderlyingAsset['arbeth:testtsla']
  ),
  ofcArbethErc20(
    '98d1b16b-be68-4ea4-bc41-b19ad8f0eceb',
    'ofcarbeth:testamzn',
    'Amazon (Test)',
    18,
    UnderlyingAsset['arbeth:testamzn']
  ),
  ofcArbethErc20(
    '4eceb506-7e84-4108-9190-76cc4cfeb0e7',
    'ofcarbeth:testpltr',
    'Palantir (Test)',
    18,
    UnderlyingAsset['arbeth:testpltr']
  ),
  ofcArbethErc20(
    'bdd471d7-6561-4d92-93aa-51254dea517e',
    'ofcarbeth:testnflx',
    'Netflix (Test)',
    18,
    UnderlyingAsset['arbeth:testnflx']
  ),
  ofcArbethErc20(
    '1932ddde-e0a2-4868-a30f-2e798e163078',
    'ofcarbeth:ausd',
    'AUSD',
    6,
    UnderlyingAsset['arbeth:ausd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcArbethErc20(
    '13e0248b-0af0-4f7f-9ff1-1404d94d4049',
    'ofcarbeth:frnt',
    'Frontier Stable Token',
    6,
    UnderlyingAsset['arbeth:frnt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcArbethErc20(
    '088c42ee-cd8d-4984-a69e-f5cda577bf35',
    'ofcarbeth:opsbtc',
    'Enhanced BTC Long Short Momentum',
    18,
    UnderlyingAsset['arbeth:opsbtc']
  ),
  ofcArbethErc20(
    'e6c3c234-5bae-4c81-85b6-44ee76d391b8',
    'ofcarbeth:argt',
    'Argentine Peso token',
    18,
    UnderlyingAsset['arbeth:argt']
  ),
  ofcArbethErc20(
    '3b0588c7-4c88-4561-8004-40edc4dae30f',
    'ofcarbeth:brat',
    'Brazilian Real token',
    18,
    UnderlyingAsset['arbeth:brat']
  ),
  ofcArbethErc20(
    'b740ab2e-339a-4252-a6a6-bf3d1d7f211e',
    'ofcarbeth:colt',
    'Colombian Peso token',
    18,
    UnderlyingAsset['arbeth:colt']
  ),
  ofcArbethErc20(
    '973b2d0f-4117-47a5-ac20-8873e8788873',
    'ofcarbeth:mext',
    'Mexican Peso token',
    18,
    UnderlyingAsset['arbeth:mext']
  ),
  ofcArbethErc20(
    'da83022e-aecc-41b3-819f-13634635dd36',
    'ofcarbeth:chlt',
    'Chilean Peso token',
    18,
    UnderlyingAsset['arbeth:chlt']
  ),
  ofcArbethErc20(
    '537a23e6-1f3c-40ed-b89b-c8ab98a4d206',
    'ofcarbeth:bolt',
    'Bolivian Boliviano token',
    18,
    UnderlyingAsset['arbeth:bolt']
  ),
  ofcArbethErc20(
    '27e7407b-3ae2-4058-91d4-48755257488d',
    'ofcarbeth:pert',
    'Peruvian Sol Token',
    18,
    UnderlyingAsset['arbeth:pert']
  ),

  ofcAvaxErc20('2bd6201d-c46c-481e-b82d-7cf3601679cb', 'ofcavaxc:aave-e', 'Aave', 18, UnderlyingAsset['avaxc:aave']),
  ofcAvaxErc20(
    '515a5a74-54fe-4d73-bb12-8d1130f78692',
    'ofcavaxc:btc-b',
    'Bitcoin Avalanche Bridged',
    8,
    UnderlyingAsset['avaxc:btc']
  ),
  ofcAvaxErc20(
    'b8c9ea9d-4be3-4d3c-b1de-a1bb963fc03b',
    'ofcavaxc:cai',
    'Colony Avalanche Index',
    18,
    UnderlyingAsset['avaxc:cai']
  ),
  ofcAvaxErc20(
    'b004de04-767c-440a-8839-715644c81500',
    'ofcavaxc:arena',
    'The Arena',
    18,
    UnderlyingAsset['avaxc:arena']
  ),
  ofcAvaxErc20(
    '58d7ae4a-296c-4215-b133-01bf553f8500',
    'ofcavaxc:dai-e',
    'Dai Stablecoin',
    18,
    UnderlyingAsset['avaxc:dai']
  ),
  ofcAvaxErc20('ad7a51a1-81fb-483f-b338-9bb236ce9662', 'ofcavaxc:joe', 'Trader Joe', 18, UnderlyingAsset['avaxc:joe']),
  ofcAvaxErc20('18d60ded-bc60-48aa-a38a-6f85384ea6cc', 'ofcavaxc:klo', 'Kalao', 18, UnderlyingAsset['avaxc:klo']),
  ofcAvaxErc20('4ad0a18d-36b0-42db-ac94-938a0862ef0b', 'ofcavaxc:link', 'Chainlink', 18, UnderlyingAsset['avaxc:link']),
  ofcAvaxErc20('cf570f0c-8c17-4ba8-b658-69d38e4f37a9', 'ofcavaxc:png', 'Pangolin', 18, UnderlyingAsset['avaxc:png']),
  ofcAvaxErc20('6753faa0-7c76-4c97-ad78-667ff2416c62', 'ofcavaxc:qi', 'BenQi', 18, UnderlyingAsset['avaxc:qi']),
  ofcAvaxErc20('786e03a4-c156-48ea-8782-42ea3c63c5a3', 'ofcavaxc:sbc', 'Stable Coin', 18, UnderlyingAsset['avaxc:sbc']),
  ofcAvaxErc20(
    '300dbac5-76a3-4ed5-96fb-1d7898da4b4e',
    'ofcavaxc:usdc',
    'USD Coin',
    6,
    UnderlyingAsset['avaxc:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcAvaxErc20(
    '974e85e7-d6ad-4a5a-9aea-cae055842f36',
    'ofcavaxc:usdc-e',
    'USD Coin',
    6,
    UnderlyingAsset['avaxc:usdc-e'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcAvaxErc20(
    '861e2833-90be-45ec-8c8b-a41b1b86fac3',
    'ofcavaxc:usdt',
    'Tether USD',
    6,
    UnderlyingAsset['avaxc:usdt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcAvaxErc20(
    'e56e42a8-1566-4b5b-a2f3-5439278b1e8c',
    'ofcavaxc:usdt-e',
    'Tether USD',
    6,
    UnderlyingAsset['avaxc:usdt-e'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcAvaxErc20(
    '3986ecd8-dda6-4b30-8883-b6bf111e4624',
    'ofcavaxc:wbtc-e',
    'Wrapped BTC',
    8,
    UnderlyingAsset['avaxc:wbtc']
  ),
  ofcAvaxErc20(
    '26281e88-f83a-4b13-b69d-b8a7ce9f4598',
    'ofcavaxc:weth-e',
    'Wrapped ETH',
    18,
    UnderlyingAsset['avaxc:weth']
  ),
  ofcAvaxErc20('caeec903-4c42-4d03-8cee-91319ab708c9', 'ofcavaxc:xava', 'Avalaunch', 18, UnderlyingAsset['avaxc:xava']),
  ofcAvaxErc20('7ab1e706-8751-4e9a-b710-c56540a24c11', 'ofcavaxc:gunz', 'GUNZ', 18, UnderlyingAsset['avaxc:gunz']),
  tofcAvaxErc20(
    'e70417f4-61df-4622-a933-40a43f807923',
    'ofctavaxc:link',
    'Test Chainlink',
    18,
    UnderlyingAsset['avaxc:link']
  ),
  tofcAvaxErc20(
    'e88a14d9-e699-4212-8bdd-ac93929c4f7a',
    'ofctavaxc:aggy',
    'Test AGGY Avalanche ',
    18,
    UnderlyingAsset['tavaxc:aggy']
  ),
  tofcAvaxErc20(
    '75c2f266-e1a1-4ba0-b7b5-ca6d701d8b70',
    'ofctavaxc:tkula',
    'Test KULA',
    18,
    UnderlyingAsset['tavaxc:tkula']
  ),
  tofcAvaxErc20(
    '9ab4b461-a8fe-44dc-93ee-c750645d555b',
    'ofctavaxc:usdc',
    'Test USD Coin',
    6,
    UnderlyingAsset['tavaxc:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcAvaxErc20(
    '49608052-e4ea-4623-9732-595368ff053b',
    'ofcavaxc:shrap',
    'Shrapnel',
    18,
    UnderlyingAsset['avaxc:shrap']
  ),
  ofcAvaxErc20(
    'e348a290-b22b-40aa-b23f-91f2ffbdea24',
    'ofcavaxc:spxux',
    'WisdomTree 500 Digital Fund',
    18,
    UnderlyingAsset['avaxc:spxux']
  ),
  ofcAvaxErc20(
    '2147a7e1-0dd5-4ef4-b6bc-1d5c7270b050',
    'ofcavaxc:benji',
    'Franklin OnChain U.S. Government Money Fund',
    18,
    UnderlyingAsset['avaxc:benji']
  ),
  ofcAvaxErc20('bdfcfb36-ded1-495f-a1d4-37b645bdc091', 'ofcavaxc:emdx', 'EMDX', 18, UnderlyingAsset['avaxc:emdx']),
  ofcAvaxErc20(
    '7a52f3b4-ccdd-4362-b6bb-0d81b8e7c7c5',
    'ofcavaxc:eurc',
    'Circle: EURC',
    6,
    UnderlyingAsset['avaxc:eurc']
  ),
  ofcAvaxErc20('9f0a8419-c114-4809-96af-d083e2945c8d', 'ofcavaxc:ausd', 'AUSD', 6, UnderlyingAsset['avaxc:ausd']),
  ofcAvaxErc20(
    '3bb1172e-9834-4130-8276-27eaf95cea6b',
    'ofcavaxc:frnt',
    'Frontier Stable Token',
    6,
    UnderlyingAsset['avaxc:frnt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcAvaxErc20(
    '475bfba5-3fd2-4f3c-8f0c-bb740e722f4d',
    'ofcavaxc:mxnd',
    'Mexican Digital Peso',
    6,
    UnderlyingAsset['avaxc:mxnd']
  ),
  ofcAvaxErc20('9fb77e47-8916-4dcb-ac10-e11fa07172fb', 'ofcavaxc:nxpc', 'NEXPACE', 18, UnderlyingAsset['avaxc:nxpc']),
  ofcAvaxErc20('71577090-7bec-461e-b547-1b642a858488', 'ofcavaxc:ktc', 'Kitocoin', 18, UnderlyingAsset['avaxc:ktc']),
  ofcOpethErc20('10259b23-2e2e-4574-b146-b49f1119600f', 'ofcopeth:op', 'Optimism', 18, UnderlyingAsset['opeth:op']),
  ofcOpethErc20(
    '550edf0d-1617-404e-bdab-931e98f37326',
    'ofcopeth:perp',
    'Perpetual Protocol',
    18,
    UnderlyingAsset['opeth:perp']
  ),
  ofcOpethErc20(
    'a6087e85-6c4a-40c5-83f0-3ebeabd8e39b',
    'ofcopeth:spxux',
    'Optimism',
    18,
    UnderlyingAsset['opeth:spxux']
  ),
  ofcOpethErc20(
    'f5e5e260-d97b-462a-90b3-537b26f765dd',
    'ofcopeth:flttx',
    'WisdomTree Floating Rate Treasury Digital Fund',
    18,
    UnderlyingAsset['opeth:flttx']
  ),
  ofcOpethErc20(
    '4560eaf9-c40f-41ec-8903-092392e5cd74',
    'ofcopeth:wtsix',
    'WisdomTree Short-Duration Income Digital Fund',
    18,
    UnderlyingAsset['opeth:wtsix']
  ),
  ofcOpethErc20(
    '2a533174-f66a-455c-8d0f-952d69efc37b',
    'ofcopeth:modrx',
    'WisdomTree Siegel Moderate Digital Fund',
    18,
    UnderlyingAsset['opeth:modrx']
  ),
  ofcOpethErc20(
    '059ad416-681d-41c0-86b3-24e6d7025f8a',
    'ofcopeth:techx',
    'WisdomTree Technology & Innovation 100 Digital Fund',
    18,
    UnderlyingAsset['opeth:techx']
  ),
  ofcOpethErc20(
    '71121dfa-43cf-416d-ac41-6e3237445028',
    'ofcopeth:wtsyx',
    'WisdomTree Short-Term Treasury Digital Fund',
    18,
    UnderlyingAsset['opeth:wtsyx']
  ),
  ofcOpethErc20(
    'ea0cb88d-37d7-45e5-82dd-715b8b964b55',
    'ofcopeth:wtlgx',
    'WisdomTree Long Term Treasury Digital Fund',
    18,
    UnderlyingAsset['opeth:wtlgx']
  ),
  ofcOpethErc20(
    '3c303aea-c912-494e-93cc-23e25e99abc8',
    'ofcopeth:wttsx',
    'WisdomTree 3-7 Year Treasury Digital Fund',
    18,
    UnderlyingAsset['opeth:wttsx']
  ),
  ofcOpethErc20(
    'cf048832-0311-4341-bb78-80724fa1f222',
    'ofcopeth:tipsx',
    'WisdomTree TIPS Digital Fund',
    18,
    UnderlyingAsset['opeth:tipsx']
  ),
  ofcOpethErc20(
    '324af1d2-238e-493c-9a26-eae8297d55a1',
    'ofcopeth:wtstx',
    'WisdomTree 7-10 Year Treasury Digital Fund',
    18,
    UnderlyingAsset['opeth:wtstx']
  ),
  ofcOpethErc20(
    '578c50aa-5f5c-4d81-b141-6f11ab3d9a70',
    'ofcopeth:wtgxx',
    'WisdomTree Government Money Market Digital Fund',
    18,
    UnderlyingAsset['opeth:wtgxx']
  ),
  ofcOpethErc20(
    '7a1779b4-1811-4128-a470-d7cb43eb68e3',
    'ofcopeth:lngvx',
    'WisdomTree Siegel Longevity Digital Fund',
    18,
    UnderlyingAsset['opeth:lngvx']
  ),
  ofcOpethErc20(
    '46b0e5c9-b7ea-492a-a1f7-325993dee5a4',
    'ofcopeth:eqtyx',
    'WisdomTree Siegel Global Equity Digital Fund',
    18,
    UnderlyingAsset['opeth:eqtyx']
  ),
  ofcOpethErc20(
    'f3c008f8-6347-46de-8ab6-dd642952da93',
    'ofcopeth:velo',
    'Velodrome Finance',
    18,
    UnderlyingAsset['opeth:velo']
  ),
  ofcOpethErc20(
    'fcc23357-4fbd-4b86-a2f6-5e5d3563483e',
    'ofcopeth:mre7',
    'Midas Re7 Ethereum',
    18,
    UnderlyingAsset['opeth:mre7']
  ),
  ofcOpethErc20(
    '5c2362de-2122-4767-8248-7d7e972ddcf1',
    'ofcopeth:frnt',
    'Frontier Stable Token',
    6,
    UnderlyingAsset['opeth:frnt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcOpethErc20(
    'aaee8d4f-129d-496c-94e2-ca4ad98d5cef',
    'ofcopeth:usdt0',
    'USDT0',
    6,
    UnderlyingAsset['opeth:usdt0'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('a79933f5-a9d2-4a29-a948-79313a569988', 'ofcbsc:cfx', 'BSC Conflux', 18, UnderlyingAsset['bsc:cfx']),
  ofcBscToken('c6f5df09-5a21-468b-89cc-f626d02d74d0', 'ofcbsc:oort', 'OORT', 18, UnderlyingAsset['bsc:oort']),
  ofcBscToken('a0d5a2bc-75ab-4272-8b62-b513e88b6e5f', 'ofcbsc:soon', 'Soon Token', 18, UnderlyingAsset['bsc:soon']),
  ofcBscToken('0fd1ab89-3e66-4f16-b788-2450dfff232d', 'ofcbsc:bard', 'Lombard', 18, UnderlyingAsset['bsc:bard']),
  ofcBscToken(
    '7e8cb701-0f63-4105-be1d-8b20fd42b093',
    'ofcbsc:cake',
    'PancakeSwap Token',
    18,
    UnderlyingAsset['bsc:cake']
  ),
  ofcBscToken(
    'fae56463-dc06-42cd-ad8b-5b4f6bbabffc',
    'ofcbsc:usd1',
    'USD1',
    18,
    UnderlyingAsset['bsc:usd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken(
    '66583648-3200-4221-a677-930973dbcd72',
    'ofcbsc:twt',
    'Trust Wallet Token',
    18,
    UnderlyingAsset['bsc:twt']
  ),
  ofcBscToken('822d85d7-f42d-40de-a14c-220a375eda3f', 'ofcbsc:sfp', 'SafePal Token', 18, UnderlyingAsset['bsc:sfp']),
  ofcBscToken('f5a0b8c3-7d4e-4f9b-9a2c-6e8d9f3b5c7a', 'ofcbsc:btr', 'Bitlayer', 18, UnderlyingAsset['bsc:btr']),
  ofcBscToken('10226e82-2fac-49f4-8ee0-e0f7affeaeec', 'ofcbsc:mask', 'Mask Network', 18, UnderlyingAsset['bsc:mask']),
  // CECHO-1893 batch 0803 tokens
  ofcBscToken('13c89c60-5ffd-42c8-acbc-b7b5fa22a5bd', 'ofcbsc:u', 'United Stables', 18, UnderlyingAsset['bsc:u']),
  ofcBscToken(
    'a1380903-6d91-4555-b8ef-74b1bcd993d0',
    'ofcbsc:usdt',
    'USDT',
    18,
    UnderlyingAsset['bsc:usdt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('6a1e8b8c-4d7e-4f9a-9d8f-f6e72f8c7e65', 'ofcbsc:solv', 'SOLV Protocol', 18, UnderlyingAsset['bsc:solv']),
  ofcBscToken('6d96470a-3c8e-44de-a18e-9dd224d4bcc0', 'ofcbsc:stable', 'Stable', 18, UnderlyingAsset['bsc:stable']),
  ofcBscToken('f8c3d7b5-2d9e-4b3f-8a1e-7c6d9e3a2f4b', 'ofcbsc:brise', 'Bitrise Token', 9, UnderlyingAsset['bsc:brise']),
  ofcBscToken('2e9f4c6b-8a7d-4b2e-9d3f-7c6a5e8b1f2a', 'ofcbsc:bsw', 'Biswap', 18, UnderlyingAsset['bsc:bsw']),
  ofcBscToken('654fcfa2-fe12-4f53-ab42-60e303b9f6ac', 'ofcbsc:sqd', 'Subsquid', 18, UnderlyingAsset['bsc:sqd']),
  ofcBscToken(
    '47ef3a5b-1072-4f93-8ef0-956fcd162c1f',
    'ofcbsc:btcb',
    'Binance Bitcoin',
    18,
    UnderlyingAsset['bsc:btcb']
  ),
  ofcBscToken('f6c6ffed-f153-40ea-8fbe-768c4975c525', 'ofcbsc:dusk', 'Dusk Network', 18, UnderlyingAsset['bsc:dusk']),
  ofcBscToken('1421a7b9-cae3-4291-9211-68c9de1d0b5d', 'ofcbsc:hybond', 'HYBOND', 18, UnderlyingAsset['bsc:hybond']),
  ofcBscToken('a7383921-3475-4ce9-b8c6-6a1c420213c3', 'ofcbsc:zktc', 'Zakat Coin', 18, UnderlyingAsset['bsc:zktc']),
  ofcBscToken('a877ca78-c4df-45ab-ba16-d21cf2c2bed6', 'ofcbsc:skyai', 'SKYAI', 18, UnderlyingAsset['bsc:skyai']),
  ofcBscToken(
    '89dfd19c-d241-45e2-94b1-8a9bcdb9c09b',
    'ofcbsc:parti',
    'Particle Network',
    18,
    UnderlyingAsset['bsc:parti']
  ),
  ofcBscToken('8d250ad4-775f-4435-9c4c-cf0f77b26f7e', 'ofcbsc:form', 'Four', 18, UnderlyingAsset['bsc:form']),
  ofcBscToken('d4a9b8c3-5f0e-4d7a-96f2-7e3c9b4d0a8e', 'ofcbsc:ake', 'Akedo', 18, UnderlyingAsset['bsc:ake']),
  ofcBscToken('e5b0c9d4-6a1b-4e8c-a7d3-9f4e0a5f1b2c', 'ofcbsc:kgen', 'KGeN', 8, UnderlyingAsset['bsc:kgen']),
  ofcBscToken('f6c1d0e5-7b2c-4f9d-b8e4-ba5f1b6c2d3e', 'ofcbsc:myx', 'MYX Finance', 18, UnderlyingAsset['bsc:myx']),
  ofcBscToken(
    '7c3f2e8a-9d1f-4b6a-8e7b-1f9e4c5d2a6f',
    'ofcbsc:burger',
    'Burger Swap',
    18,
    UnderlyingAsset['bsc:burger']
  ),
  ofcBscToken('4b2e7c6a-9d8f-3f1e-8a2f-5c6d9e7b1a3f', 'ofcbsc:bnx', 'BinaryX', 18, UnderlyingAsset['bsc:bnx']),
  ofcBscToken('3f1e9d8f-7c6a-2e4b-8a5f-1b2e6c7a9d6f', 'ofcbsc:bake', 'BakeryToken', 18, UnderlyingAsset['bsc:bake']),
  ofcBscToken('1a586a4a-db62-4a2b-8a46-0af0c912ca00', 'ofcbsc:ln', 'LnfiOFT', 6, UnderlyingAsset['bsc:ln']),
  ofcBscToken(
    '8a7d9f6c-5e4b-1f2a-8f7c-9d6a8e2b1c5f',
    'ofcbsc:busd',
    'Binance USD Token',
    18,
    UnderlyingAsset['bsc:busd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('1f9d3f6a-7c4b-2a2e-9e5c-6b1e8f7a2c9d', 'ofcbsc:hook', 'Hook Token', 18, UnderlyingAsset['bsc:hook']),
  ofcBscToken(
    '5c6a9d8f-7b4e-3f2e-9a1f-2e7c1e6a9b3f',
    'ofcbsc:ksm',
    'Kusama (Binance Pegged)',
    5,
    UnderlyingAsset['bsc:ksm']
  ),
  ofcBscToken(
    '7c9a8f6a-5e4b-1f2e-af7b-9d6a1e8a2c5f',
    'ofcbsc:vet',
    'VeChain (Binance Pegged)',
    9,
    UnderlyingAsset['bsc:vet']
  ),
  ofcBscToken('9d8f6a7c-3f1e-4b2e-8a5f-1e6a9c7a2b3f', 'ofcbsc:litt', 'LitLabToken', 18, UnderlyingAsset['bsc:litt']),
  ofcBscToken('4b1e9f6c-7c3f-3a2e-9d5f-6b1a2e7c8a3f', 'ofcbsc:xvs', 'Venus', 18, UnderlyingAsset['bsc:xvs']),
  ofcBscToken('7c6a9d8f-1f2e-4b3f-8a5f-9e2b1e6a7c9d', 'ofcbsc:epx', 'Ellipsis X', 18, UnderlyingAsset['bsc:epx']),
  ofcBscToken(
    '8a1e9d6f-7c3f-4b2e-9d5f-6b7a2c8a1e3f',
    'ofcbsc:usdc',
    'USDC',
    18,
    UnderlyingAsset['bsc:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('5c7a9d8f-4b1e-3f2e-8a9f-6a1e7c9d2b3f', 'ofcbsc:dd', 'Diment Dollar', 6, UnderlyingAsset['bsc:dd']),
  ofcBscToken(
    '7c3f9d6a-1f2e-3a5f-8b2e-9e7a1c8a9b5f',
    'ofcbsc:ltc',
    'Binance-Peg Litecoin Token',
    18,
    UnderlyingAsset['bsc:ltc']
  ),
  ofcBscToken('4b1e9d6f-7c3f-1a2e-9d5f-6b1a2e7c8a9f', 'ofcbsc:matic', 'Matic Token', 18, UnderlyingAsset['bsc:matic']),
  ofcBscToken('7c9d8f6a-5e4b-1f2e-bf7b-9e6a1e8a2c5f', 'ofcbsc:mbox', 'Mobox', 18, UnderlyingAsset['bsc:mbox']),
  ofcBscToken(
    '8a1f9d6c-7c3f-4b2e-9d5f-6b7a2c8a1e3f',
    'ofcbsc:mdt',
    'Measurable Data Token',
    18,
    UnderlyingAsset['bsc:mdt']
  ),
  ofcBscToken('5c7a8f6a-4b1e-3f2e-9d9f-6a1e7c9d2b3f', 'ofcbsc:nuls', 'Nuls', 8, UnderlyingAsset['bsc:nuls']),
  ofcBscToken(
    '7c3f9d6a-1f2e-1a5f-bb2e-9e7a1c8a9b5f',
    'ofcbsc:ont',
    'Binance-Peg Ontology Token',
    18,
    UnderlyingAsset['bsc:ont']
  ),
  ofcBscToken('9e7b8f6a-3f1d-4b2e-8c9a-5f6c1e8a2b3f', 'ofcbsc:orn', 'Orion Protocol', 8, UnderlyingAsset['bsc:orn']),
  ofcBscToken(
    '5c6a9d8f-7b4e-3f2e-8a1f-2e7c1e6a9b3f',
    'ofcbsc:porto',
    'FC Porto Fan Token',
    8,
    UnderlyingAsset['bsc:porto']
  ),
  ofcBscToken('8a2e9d6f-7c3f-4b2e-9d5f-6b7a2c8a1e3f', 'ofcbsc:reef', 'Reef.finance', 18, UnderlyingAsset['bsc:reef']),
  ofcBscToken('4e2f9b6a-1c8d-4f7b-9d3e-7a5c6b8e2f1a', 'ofcbsc:renbtc', 'renBTC', 8, UnderlyingAsset['bsc:renbtc']),
  ofcBscToken(
    '3f1e7c8a-9d6f-5b2e-ab9d-6a7c9e2f1b5a',
    'ofcbsc:snx',
    'Binance-Peg Synthetix Network Token',
    18,
    UnderlyingAsset['bsc:snx']
  ),
  ofcBscToken('7c6a8f1e-3f9d-4b2e-9e5f-1a7c9b6f2e5a', 'ofcbsc:tking', 'Tiger King', 18, UnderlyingAsset['bsc:tking']),
  ofcBscToken(
    '9d3f6a8f-7c1e-4b2e-8f9e-2a7c9b6f8e1a',
    'ofcbsc:tlm',
    'Alien Worlds Trilium',
    4,
    UnderlyingAsset['bsc:tlm']
  ),
  ofcBscToken('5c6a7f8e-4b9d-3f2e-8a9f-7c1e9b6a2f3e', 'ofcbsc:ton', 'Wrapped TON Coin', 9, UnderlyingAsset['bsc:ton']),
  ofcBscToken('3f1e8f7c-6a9d-4b2e-9e5f-7a1c9b6f2e5a', 'ofcbsc:trx', 'TRON', 6, UnderlyingAsset['bsc:trx']),
  ofcBscToken('7c9e8f1e-3f6a-4b2e-8f9d-8a7c1b6f2e5a', 'ofcbsc:wbnb', 'Wrapped BNB', 18, UnderlyingAsset['bsc:wbnb']),
  ofcBscToken('9d7f6a1e-8c3f-4b2e-8f9e-7a8c9b6f2e1a', 'ofcbsc:win', 'WINk', 18, UnderlyingAsset['bsc:win']),
  ofcBscToken('5c7a8f9e-4b1e-3f2e-9d6f-1c8a1b6f2e5a', 'ofcbsc:wrx', 'WazirX New', 18, UnderlyingAsset['bsc:wrx']),
  ofcBscToken(
    '8a9f6a7c-1e3f-4b2e-9d5f-7c8a9b6f2e1a',
    'ofcbsc:yfii',
    'Binance-Peg YFII.finance Token',
    18,
    UnderlyingAsset['bsc:yfii']
  ),
  ofcBscToken('9d6f7a1e-3f8c-4b2e-af9e-8a7c9b6f2e5a', 'ofcbsc:zil', 'Zilliqa', 12, UnderlyingAsset['bsc:zil']),
  ofcBscToken('7c3f8f1e-9d6a-4b2e-8f9e-7a8c9b6f2e1a', 'ofcbsc:1inch', '1INCH Token', 18, UnderlyingAsset['bsc:1inch']),
  ofcBscToken(
    '5c9d7f6a-4b1e-3f2e-9d8f-7c1a8b6f2e5a',
    'ofcbsc:ada',
    'Binance-Peg Cardano Token',
    18,
    UnderlyingAsset['bsc:ada']
  ),
  ofcBscToken('9e8f6a1e-3f7c-4b2e-8f9d-8a7c9b6f2e5a', 'ofcbsc:alice', 'ALICE', 6, UnderlyingAsset['bsc:alice']),
  ofcBscToken('7c1e9f8a-3f6a-4b2e-8f9d-2a8c9b6f2e1a', 'ofcbsc:ankr', 'Ankr', 18, UnderlyingAsset['bsc:ankr']),
  ofcBscToken('9d5f6a1e-8c3f-4b2e-8f9e-8a7c9b6f2e1a', 'ofcbsc:beta', 'Beta Token', 18, UnderlyingAsset['bsc:beta']),
  ofcBscToken(
    '5c7a8f9e-4b1e-3f2e-9d9f-7c8a1b6f2e5a',
    'ofcbsc:avax',
    'Binance-Peg Avalanche Token',
    18,
    UnderlyingAsset['bsc:avax']
  ),
  ofcBscToken('8a9f7c3f-1e5f-4b2e-9d6a-7c8a9b6f2e5a', 'ofcbsc:btt', 'BitTorrent', 18, UnderlyingAsset['bsc:btt']),
  ofcBscToken(
    '9d6f8a7c-3f1e-4b2e-af9e-aa7c9b6f2e5a',
    'ofcbsc:celr',
    'Binance-Peg Celer Token',
    18,
    UnderlyingAsset['bsc:celr']
  ),
  ofcBscToken('7c1e9d8f-3f6a-4b2e-af9e-7a8c9b6f2e1a', 'ofcbsc:chr', 'Chroma', 6, UnderlyingAsset['bsc:chr']),
  ofcBscToken(
    '9e8f6a7c-3f1d-4b2e-af9e-8a721b6f2e5a',
    'ofcbsc:coti',
    'Binance-Peg COTI Token',
    18,
    UnderlyingAsset['bsc:coti']
  ),
  ofcBscToken('5c9d7f66-4b1e-3f2e-9d8f-7c1e8b6f2e5a', 'ofcbsc:cream', 'Cream', 18, UnderlyingAsset['bsc:cream']),
  ofcBscToken('7c8f9d6a-1e3f-4b2e-8f9e-7a9c1b6f2e5a', 'ofcbsc:dar', 'Dalarnia', 6, UnderlyingAsset['bsc:dar']),
  ofcBscToken(
    '9e5f1a1e-3f7c-4b2e-9d8f-8a7c9b6f2e1a',
    'ofcbsc:degov2',
    'dego.finance',
    18,
    UnderlyingAsset['bsc:degov2']
  ),
  ofcBscToken('7c3f8a1e-9d6f-4b2e-9f9e-7a8c9b6f2e5a', 'ofcbsc:dodo', 'DODO bird', 18, UnderlyingAsset['bsc:dodo']),
  ofcBscToken('5c7a9f8e-4b1e-3f2e-9d6f-7c8a1b6f2e5a', 'ofcbsc:elon', 'Dogelon Mars', 18, UnderlyingAsset['bsc:elon']),
  ofcBscToken(
    '8a9f7c6a-1e3f-4b2e-9f9d-7a8c9b6f2e5a',
    'ofcbsc:etc',
    'Binance-Peg Ethereum Classic',
    18,
    UnderlyingAsset['bsc:etc']
  ),
  ofcBscToken(
    '9d628a7c-3f1e-4b2e-af9e-1a8c9b6f2e5a',
    'ofcbsc:front',
    'Frontier Token',
    18,
    UnderlyingAsset['bsc:front']
  ),
  ofcBscToken('7c1e9f8a-3f6a-4b2e-af9d-7a8c9b6f2e1a', 'ofcbsc:hft', 'Hashflow', 18, UnderlyingAsset['bsc:hft']),
  ofcBscToken(
    '9e8f6a7c-3f1d-4b2e-bf9e-8a7c1b6f2e5a',
    'ofcbsc:high',
    'Highstreet Token',
    18,
    UnderlyingAsset['bsc:high']
  ),
  ofcBscToken('e6ab18e7-1a9a-4522-84bb-c49e9aaa0486', 'ofcbsc:hyper', 'Hyperlane', 18, UnderlyingAsset['bsc:hyper']),
  ofcBscToken(
    '5c977f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a',
    'ofcbsc:inj',
    'Injective Protocol',
    18,
    UnderlyingAsset['bsc:inj']
  ),
  ofcBscToken(
    '7c8f9d6a-1e3f-4b2e-bf9e-7a9c1b6f2e5a',
    'ofcbsc:iotx',
    'Binance-Peg IoTeX Network',
    18,
    UnderlyingAsset['bsc:iotx']
  ),
  ofcBscToken('9e5f6a1e-3f7c-4b2e-9d8f-2a7c9b6f2e1a', 'ofcbsc:auto', 'AUTOv2', 18, UnderlyingAsset['bsc:auto']),
  ofcBscToken('7c3f8a1e-9d6f-4b2e-8f9e-7a8c9b6f2e5a', 'ofcbsc:fet', 'Fetch', 18, UnderlyingAsset['bsc:fet']),
  ofcBscToken('1c7a9f8e-4b1e-3f2e-9d6f-7c8a1b6f2e5a', 'ofcbsc:kas', 'Kaspa', 18, UnderlyingAsset['bsc:kas']),
  ofcBscToken('8a1f7c6a-1e3f-4b2e-8f9d-7a8c9b6f2e5a', 'ofcbsc:lit', 'Litentry', 18, UnderlyingAsset['bsc:lit']),
  ofcBscToken('936f8a7c-3f1e-4b2e-af9e-1a8c9b6f2e5a', 'ofcbsc:mana', 'Decentraland', 18, UnderlyingAsset['bsc:mana']),
  ofcBscToken(
    '7c1e9f8a-3f6a-4b2e-bf9d-7a8c9b6f2e1a',
    'ofcbsc:shib',
    'Binance-Peg SHIBA INU Token',
    18,
    UnderlyingAsset['bsc:shib']
  ),
  ofcBscToken('9e8f6a7c-3f1d-4b2e-af9e-8a7c1b6f2e5a', 'ofcbsc:sxp', 'Swipe', 18, UnderlyingAsset['bsc:sxp']),
  ofcBscToken('5c9d7f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a', 'ofcbsc:nnn', 'Novem Gold Token', 18, UnderlyingAsset['bsc:nnn']),
  ofcBscToken('7c8f9d6a-1e3f-4b2e-af9e-7a1c1b6f2e5a', 'ofcbsc:nvm', 'Novem Pro Token', 18, UnderlyingAsset['bsc:nvm']),
  ofcBscToken('9e5f6a1e-3f7c-4b2e-9d8f-8a7c9b3f2e1a', 'ofcbsc:jasmy', 'Jasmy Coin', 18, UnderlyingAsset['bsc:jasmy']),
  ofcBscToken('7c3f811e-9d6f-4b2e-af9e-7a8c9b6f2e5a', 'ofcbsc:near', 'NEAR Token', 18, UnderlyingAsset['bsc:near']),
  ofcBscToken(
    '5c7a9f2e-4b1e-3f2e-9d6f-7c8a1b6f2e5a',
    'ofcbsc:ocean',
    'Ocean Protocol',
    18,
    UnderlyingAsset['bsc:ocean']
  ),
  ofcBscToken('8a9f7c6a-1e3f-4b2e-8f9d-7a8c9b6f1e5a', 'ofcbsc:sand', 'The Sandbox', 18, UnderlyingAsset['bsc:sand']),
  ofcBscToken(
    '9d6f8a4c-3f1e-4b2e-af9e-1a8c9b6f2e5a',
    'ofcbsc:tusd',
    'TrueUSD',
    18,
    UnderlyingAsset['bsc:tusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('7c1e9f8a-3f6a-4b2e-bf9d-7a8c9b1f2e1a', 'ofcbsc:wrose', 'Wrapped ROSE', 18, UnderlyingAsset['bsc:wrose']),
  ofcBscToken(
    '7c8f9d6a-1e3f-4b2e-af9e-7a9c126f2e5a',
    'ofcbsc:edu',
    'Open Campus EDU Coin',
    18,
    UnderlyingAsset['bsc:edu']
  ),
  ofcBscToken('9e5f6a1e-3f7c-4b2e-9d8f-8a7c9b4f2e1a', 'ofcbsc:mrs', 'Metars Genesis', 18, UnderlyingAsset['bsc:mrs']),
  ofcBscToken(
    '7c3f821e-9d6f-4b2e-af9e-7a8c9b6f2e5a',
    'ofcbsc:ong',
    'Ontology Gas Token',
    9,
    UnderlyingAsset['bsc:ong']
  ),
  ofcBscToken(
    '5c7a9f3e-4b1e-3f2e-9d6f-7c8a1b6f2e5a',
    'ofcbsc:ctk',
    'Shentu CertiK Token',
    6,
    UnderlyingAsset['bsc:ctk']
  ),
  ofcBscToken(
    '1a9f7c6a-1e3f-4b2e-af9d-7a8c9b6f2e5a',
    'ofcbsc:rdnt',
    'Radiant Capital',
    18,
    UnderlyingAsset['bsc:rdnt']
  ),
  ofcBscToken('9d6f8a7c-3f1e-4b2e-9f9e-1a8c9b6f2e5a', 'ofcbsc:mbx', 'MARBLEX', 18, UnderlyingAsset['bsc:mbx']),
  ofcBscToken('1c1e9f8a-3f6a-4b2e-af9d-7a8c9b6f2e1a', 'ofcbsc:mav', 'Maverick Token', 18, UnderlyingAsset['bsc:mav']),
  ofcBscToken('9e8f6a7c-311d-4b2e-8f9e-8a7c1b6f2e5a', 'ofcbsc:mct', 'MetaCraftToken', 18, UnderlyingAsset['bsc:mct']),
  ofcBscToken(
    '519d7f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a',
    'ofcbsc:thunder',
    'BSC-Peg Thunder Token',
    18,
    UnderlyingAsset['bsc:thunder']
  ),
  ofcBscToken('7c8f9d6a-1e3f-4b2e-af9e-7a9c1b3f2e5a', 'ofcbsc:atlas', 'Star Atlas', 8, UnderlyingAsset['bsc:atlas']),
  ofcBscToken('9e556a1e-3f7c-4b2e-9d8f-8a7c9b6f2e1a', 'ofcbsc:vidt', 'VIDT DAO', 18, UnderlyingAsset['bsc:vidt']),
  ofcBscToken(
    '7c3f8a1e-9d6f-4b2e-bf9e-7a8c9b6f2e5a',
    'ofcbsc:pax',
    'Binance-Peg Paxos Standard',
    18,
    UnderlyingAsset['bsc:pax']
  ),
  ofcBscToken(
    '5c7a9f84-4b1e-3f2e-9d6f-7c8a1b6f2e5a',
    'ofcbsc:unfi',
    'Unifi Protocol DAO',
    18,
    UnderlyingAsset['bsc:unfi']
  ),
  ofcBscToken('8a9f7c62-1e3f-4b2e-af9d-7a8c9b6f2e5a', 'ofcbsc:chess', 'Tranchess', 18, UnderlyingAsset['bsc:chess']),
  ofcBscToken(
    '9d6f8a7c-311e-4b2e-8f9e-1a8c9b6f2e5a',
    'ofcbsc:pols',
    'PolkastarterToken',
    18,
    UnderlyingAsset['bsc:pols']
  ),
  ofcBscToken(
    '7c119f8a-3f6a-4b2e-bf9d-7a8c9b6f2e1a',
    'ofcbsc:uft',
    'UniLend Finance Token',
    18,
    UnderlyingAsset['bsc:uft']
  ),
  ofcBscToken('9e8f6a7c-3f1d-4b2e-9f9e-8a7c1b6f2e5a', 'ofcbsc:wing', 'Wing Finance', 9, UnderlyingAsset['bsc:wing']),
  ofcBscToken(
    '529d7f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a',
    'ofcbsc:santos',
    'FC Santos Fan Token',
    8,
    UnderlyingAsset['bsc:santos']
  ),
  ofcBscToken(
    '7c8f916a-1e3f-4b2e-8f9e-7a9c1b6f2e5a',
    'ofcbsc:lazio',
    'FC Lazio Fan Token',
    8,
    UnderlyingAsset['bsc:lazio']
  ),
  ofcBscToken(
    '9e5f6a16-3f7c-4b2e-9d8f-8a7c9b6f2e1a',
    'ofcbsc:swap',
    'TrustSwap Token',
    18,
    UnderlyingAsset['bsc:swap']
  ),
  ofcBscToken('7c3f3a1e-9d6f-4b2e-af9e-7a8c9b6f2e5a', 'ofcbsc:troy', 'TROY', 18, UnderlyingAsset['bsc:troy']),
  ofcBscToken('5c7a8f9e-4b1e-3f2e-9d6f-2c8a1b6f2e5a', 'ofcbsc:volt', 'Volt Inu', 9, UnderlyingAsset['bsc:volt']),
  ofcBscToken(
    '8a9f7c63-1e3f-4b2e-af9d-7a8c9b6f2e5a',
    'ofcbsc:city',
    'Manchester City Fan Token',
    2,
    UnderlyingAsset['bsc:city']
  ),
  ofcBscToken('9d6f8a7c-3f1e-4b2e-8f9e-1a8c9b6f2e5a', 'ofcbsc:gft', 'Gifto', 18, UnderlyingAsset['bsc:gft']),
  ofcBscToken('7c1e9f8a-3f6a-4b2e-8f9d-7a8c9b6f2e1a', 'ofcbsc:glmr', 'Moonbeam', 18, UnderlyingAsset['bsc:glmr']),
  ofcBscToken(
    '9e8f6a7c-3f1d-4b2e-af9e-817c1b6f2e5a',
    'ofcbsc:gmt',
    'Green Metaverse Token',
    8,
    UnderlyingAsset['bsc:gmt']
  ),
  ofcBscToken('539d7f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a', 'ofcbsc:h2o', 'H2O DAO', 18, UnderlyingAsset['bsc:h2o']),
  ofcBscToken('7c8f9d6a-1e3f-4b2e-af9e-7a9c1b642e5a', 'ofcbsc:flux', 'Flux', 8, UnderlyingAsset['bsc:flux']),
  ofcBscToken('9e5f6a7e-3f7c-4b2e-9d8f-8a7c9b6f2e1a', 'ofcbsc:lto', 'LTO Network', 18, UnderlyingAsset['bsc:lto']),
  ofcBscToken('7c3f8a1e-9d6f-4b2e-af9e-7a8c4b6f2e5a', 'ofcbsc:kmd', 'Komodo', 18, UnderlyingAsset['bsc:kmd']),
  ofcBscToken(
    '5c7a8f9e-4b1e-3f2e-9d6f-3c8a1b6f2e5a',
    'ofcbsc:farm',
    'Harvest Finance',
    18,
    UnderlyingAsset['bsc:farm']
  ),
  ofcBscToken('8a9f4c6a-1e3f-4b2e-af9d-7a8c9b6f2e5a', 'ofcbsc:lina', 'Linear Finance', 18, UnderlyingAsset['bsc:lina']),
  ofcBscToken('721e9f8a-3f6a-4b2e-af9d-7a8c9b6f2e1a', 'ofcbsc:firo', 'Firo', 8, UnderlyingAsset['bsc:firo']),
  ofcBscToken(
    '9e8f6a7c-3f1d-4b2e-8f9e-8a7c1b6f2e5a',
    'ofcbsc:fdusd',
    'First Digital USD',
    18,
    UnderlyingAsset['bsc:fdusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('549d7f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a', 'ofcbsc:floki', 'FLOKI', 9, UnderlyingAsset['bsc:floki']),
  ofcBscToken('7c8f9d6a-1e3f-4b2e-8f9e-7a9c126f2e5a', 'ofcbsc:ldo', 'LIDO DAO', 18, UnderlyingAsset['bsc:ldo']),
  ofcBscToken('9e8f6a1e-3f7c-4b2e-9d8f-8a7c9b6f2e1a', 'ofcbsc:eos', 'EOS', 18, UnderlyingAsset['bsc:eos']),
  ofcBscToken('7c3f8a1e-9d1f-4b2e-bf9e-7a8c9b6f2e5a', 'ofcbsc:om', 'MANTRA DAO', 18, UnderlyingAsset['bsc:om']),
  ofcBscToken(
    '5c7a8f9e-4b1e-3f2e-9d6f-7c8a1b6f2e5a',
    'ofcbsc:usdd',
    'USDD',
    18,
    UnderlyingAsset['bsc:usdd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken(
    '8a9f7c6a-1e3f-4b2e-bf9d-7a8c9b6f2e5a',
    'ofcbsc:alpaca',
    'Alpaca Finance',
    18,
    UnderlyingAsset['bsc:alpaca']
  ),
  ofcBscToken(
    '9d6f817c-3f1e-4b2e-af9e-1a8c9b6f2e5a',
    'ofcbsc:alpine',
    'Alpine F1 Team Fan Token',
    8,
    UnderlyingAsset['bsc:alpine']
  ),
  ofcBscToken('7c1e9f8a-3f6a-4b2e-8f9d-1a8c9b6f2e1a', 'ofcbsc:tko', 'Toko Token', 18, UnderlyingAsset['bsc:tko']),
  ofcBscToken('9e8f6a71-3f1d-4b2e-9f9e-8a7c1b6f2e5a', 'ofcbsc:vite', 'VITE', 18, UnderlyingAsset['bsc:vite']),
  ofcBscToken('5c9d5f6a-4b1e-3f2e-9d8f-7c1e8b6f2e5a', 'ofcbsc:mdx', 'Mdex', 18, UnderlyingAsset['bsc:mdx']),
  ofcBscToken('7c8f5d6a-1e3f-4b2e-af9e-7a9c1b6f2e5a', 'ofcbsc:multi', 'Multichain', 18, UnderlyingAsset['bsc:multi']),
  ofcBscToken(
    '7c3f8a1e-9d6f-4b2e-af9e-7a8c9b6f5e5a',
    'ofcbsc:psg',
    'Paris Saint-Germain Fan Token',
    2,
    UnderlyingAsset['bsc:psg']
  ),
  ofcBscToken('5c7a8f9e-4b1e-1f2e-9d6f-7c8a1b6f2e5a', 'ofcbsc:telos', 'Telos', 18, UnderlyingAsset['bsc:telos']),
  ofcBscToken('9ab9cf5e-71a5-407f-8233-8495a79e45dc', 'ofcbsc:fil', 'Filecoin', 18, UnderlyingAsset['bsc:fil']),
  ofcBscToken('1b227f23-8729-4b49-8c98-ed1470b6c82c', 'ofcbsc:ftm', 'Fantom', 18, UnderlyingAsset['bsc:ftm']),
  ofcBscToken('0c37610d-29b2-484e-b29a-7c744fa36d79', 'ofcbsc:comp', 'Compound', 18, UnderlyingAsset['bsc:comp']),
  ofcBscToken('ec88372f-33c1-4553-842c-0ccbc7cd2358', 'ofcbsc:uni', 'Uniswap', 18, UnderlyingAsset['bsc:uni']),
  ofcBscToken('1076917e-06d3-4c28-b26b-8f351ba74f2e', 'ofcbsc:yfi', 'yearn.finance', 18, UnderlyingAsset['bsc:yfi']),
  ofcBscToken('7982c847-0e57-4215-808e-8ea488b24515', 'ofcbsc:link', 'Chainlink', 18, UnderlyingAsset['bsc:link']),
  ofcBscToken(
    '5af23514-1f09-45cc-9a2d-305dd8de7c30',
    'ofcbsc:aitech',
    'Solidus Ai Tech',
    18,
    UnderlyingAsset['bsc:aitech']
  ),
  ofcBscToken('16b3a242-d500-4930-884a-183aa9038609', 'ofcbsc:sol', 'Solana', 18, UnderlyingAsset['bsc:sol']),
  ofcBscToken(
    '5a8a03a2-2013-4096-92f7-80ab7a6b430d',
    'ofcbsc:cusdo',
    'Compounding Open Dollar',
    18,
    UnderlyingAsset['bsc:cusdo']
  ),
  ofcBscToken('a7ac1127-84c8-4634-89ed-8d985b707e18', 'ofcbsc:unx', 'Unchain X', 18, UnderlyingAsset['bsc:unx']),
  ofcBscToken(
    '1db5b688-ff72-4835-8a7a-8071ee9e0fe5',
    'ofcbsc:usdo',
    'OpenEden Open Dollar',
    18,
    UnderlyingAsset['bsc:usdo']
  ),
  ofcBscToken('eb9280a5-2781-450b-945f-7fe13d170433', 'ofcbsc:slay', 'SatLayer', 6, UnderlyingAsset['bsc:slay']),
  ofcBscToken('91442391-12ed-4361-947f-eed60000329f', 'ofcbsc:prove', 'Succinct', 18, UnderlyingAsset['bsc:prove']),
  ofcBscToken('bca017c3-4326-48f8-809b-bd6df7538286', 'ofcbsc:rekt', 'Rekt', 18, UnderlyingAsset['bsc:rekt']),
  ofcBscToken('54b0e2a2-f50c-4233-845f-ec5fa28dcdaa', 'ofcbsc:pln', 'Plearn', 18, UnderlyingAsset['bsc:pln']),
  ofcBscToken('e3145994-c670-40b2-86c5-d02085854d39', 'ofcbsc:ff', 'Falcon Finance', 18, UnderlyingAsset['bsc:ff']),
  ofcBscToken('6f00c269-ee23-4efb-bc4f-146cef74e338', 'ofcbsc:c98', 'Coin98', 18, UnderlyingAsset['bsc:c98']),
  tofcBscToken(
    'bf8a52e5-f416-46ea-95c2-a920dc204233',
    'ofctbsc:usd1',
    'Test USD1 Token',
    18,
    UnderlyingAsset['tbsc:usd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcBscToken('21da2589-8494-4f2e-ad95-431f86fa85ff', 'ofcbsc:zig', 'ZIGChain', 18, UnderlyingAsset['bsc:zig']),
  ofcBscToken('0c23da3a-bbd5-4ff9-867a-62a71e8f2b75', 'ofcbsc:eden', 'OpenEden', 18, UnderlyingAsset['bsc:eden']),
  ofcBscToken('26a641a4-076a-4306-a325-6ce426c6932e', 'ofcbsc:m', 'MemeCore', 18, UnderlyingAsset['bsc:m']),
  ofcBscToken(
    'e2c46423-6bae-4a28-8df5-717535be86c5',
    'ofcbsc:cashplus',
    'CashPlus',
    18,
    UnderlyingAsset['bsc:cashplus']
  ),
  ofcBscToken('08974cb2-8081-4248-89d5-c74af0edf4bb', 'ofcbsc:aster', 'Aster', 18, UnderlyingAsset['bsc:aster']),
  ofcBscToken('d2b79bd4-3fa4-42db-9534-8def5e117c35', 'ofcbsc:home', 'Home', 18, UnderlyingAsset['bsc:home']),
  ofcBscToken('ebc957fa-50ed-42c1-993d-b752c247ada9', 'ofcbsc:zbt', 'ZEROBASE', 18, UnderlyingAsset['bsc:zbt']),
  ofcBscToken('d6570d4a-03fa-4af8-9cd1-03b0777fca92', 'ofcbsc:iost', 'IOSToken', 18, UnderlyingAsset['bsc:iost']),

  tofcBscToken(
    'e9174338-0d26-4f49-b111-3487b60c9912',
    'ofctbsc:stgusd1',
    'Test USD1 Token',
    18,
    UnderlyingAsset['tbsc:stgusd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcBscToken(
    'b94eff50-b8aa-4503-9b56-c6f7fb32bcde',
    'ofctbsc:stgscaasacme',
    'Testnet Acme USD',
    6,
    UnderlyingAsset['tbsc:stgscaasacme'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcBscToken(
    '6e4c653e-a614-4a68-8a6b-eba76fb37515',
    'ofctbsc:scaasacme',
    'Testnet Acme USD',
    6,
    UnderlyingAsset['tbsc:scaasacme'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    '547ce68f-cb4c-4618-bef3-9a0ebe9facd2',
    'ofcpolygon:sbc',
    'Stable Coin',
    18,
    UnderlyingAsset['polygon:sbc']
  ),
  ofcPolygonErc20(
    '413cd9b9-503a-452d-b257-95a1c82ec5e4',
    'ofcpolygon:link',
    'ChainLink Token',
    18,
    UnderlyingAsset['polygon:link']
  ),
  ofcPolygonErc20(
    '2b983228-e362-40e0-9aa9-2b0fdf21cd03',
    'ofcpolygon:linkv2',
    'ChainLink Token (Polygon Bridged)',
    18,
    UnderlyingAsset['polygon:linkv2']
  ),
  ofcPolygonErc20(
    '42ec9712-e47b-43c2-bec3-18cbc18fd944',
    'ofcpolygon:usdcv2',
    'USD Coin (native)',
    6,
    UnderlyingAsset['polygon:usdcv2'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'b4381484-7f8d-4d20-aa19-5c99e9d230d6',
    'ofcpolygon:cnkt',
    'Coinnekt',
    18,
    UnderlyingAsset['polygon:cnkt']
  ),
  ofcPolygonErc20(
    'b35bbebf-a200-4bc8-8a46-c8feb9e08aba',
    'ofcpolygon:cnktplus',
    'Coinnekt+',
    18,
    UnderlyingAsset['polygon:cnktplus']
  ),
  ofcPolygonErc20(
    '54077a8d-f71c-428c-b775-1a4b3dc4b6d9',
    'ofcpolygon:land1',
    'LAND1',
    6,
    UnderlyingAsset['polygon:land1']
  ),
  ofcPolygonErc20(
    'a63bf18b-3462-403c-93f5-ff1b608622c2',
    'ofcpolygon:usdc',
    'USD Coin',
    6,
    UnderlyingAsset['polygon:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    '659e66ef-2265-48d4-a73c-f98e479944d1',
    'ofcpolygon:tusd',
    'TrueUSD',
    18,
    UnderlyingAsset['polygon:tusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    '115e52f9-91bc-4e40-b1cb-046167bb4b09',
    'ofcpolygon:usdt',
    'Tether USD',
    6,
    UnderlyingAsset['polygon:usdt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'c2e7a6d3-77bd-4a47-9cd5-cfa681a5bc95',
    'ofcpolygon:1inch-wormhole',
    '1INCH (Wormhole)',
    18,
    UnderlyingAsset['polygon:1inch']
  ),
  ofcPolygonErc20(
    '7957de12-d928-42ca-ad0b-624057e87065',
    'ofcpolygon:aave',
    'Aave',
    18,
    UnderlyingAsset['polygon:aave']
  ),
  ofcPolygonErc20(
    '7cdf8f51-1ade-434a-905f-882d8a8fc678',
    'ofcpolygon:sand',
    'SAND',
    18,
    UnderlyingAsset['polygon:sand']
  ),
  ofcPolygonErc20(
    'a6b29d29-412c-4dc9-9a26-edcc1339818a',
    'ofcpolygon:sol-wormhole',
    'Wrapped SOL (Wormhole)',
    9,
    UnderlyingAsset['polygon:sol']
  ),
  ofcPolygonErc20(
    '7a7e983f-44be-4692-8a94-b0c14574f96a',
    'ofcpolygon:wbtc',
    'Wrapped BTC',
    8,
    UnderlyingAsset['polygon:wbtc']
  ),
  ofcPolygonErc20(
    '6fb5df7d-95a1-47a8-b733-3bc99a82ce22',
    'ofcpolygon:mv',
    'GensoKishi Metaverse',
    18,
    UnderlyingAsset['polygon:mv']
  ),
  ofcPolygonErc20(
    '24fbf402-9446-4eee-ace1-94fef6983bfb',
    'ofcpolygon:bid',
    'BidNow',
    18,
    UnderlyingAsset['polygon:bid']
  ),
  ofcPolygonErc20(
    '6d951280-8086-41fe-bf48-7985b425dead',
    'ofcpolygon:tcs',
    'TCS Token',
    18,
    UnderlyingAsset['polygon:tcs']
  ),
  ofcPolygonErc20(
    'bde9aea4-027d-48c3-95c7-e1a74bc5aa06',
    'ofcpolygon:buidl',
    'BlackRock USD Institutional Digital Liquidity Fund',
    6,
    UnderlyingAsset['polygon:buidl']
  ),
  ofcPolygonErc20(
    '8bec43b8-62e2-4695-96ac-cd60751e0539',
    'ofcpolygon:benji',
    'Franklin OnChain U.S. Government Money Fund',
    18,
    UnderlyingAsset['polygon:benji']
  ),
  ofcPolygonErc20(
    '82855675-ecfa-4acb-a489-8d7b826d2783',
    'ofcpolygon:weth',
    'Wrapped Ether',
    18,
    UnderlyingAsset['polygon:weth']
  ),
  ofcPolygonErc20(
    'ea7f06d0-32b4-4f8d-b0ab-22e447e141fa',
    'ofcpolygon:dimo',
    'Dimo',
    18,
    UnderlyingAsset['polygon:dimo']
  ),
  ofcPolygonErc20(
    '16c4bfe4-5253-4491-8d7e-6d586f133443',
    'ofcpolygon:xsgd',
    'XSGD',
    6,
    UnderlyingAsset['polygon:xsgd']
  ),
  ofcPolygonErc20(
    '76d1f5d9-b848-4a06-b541-bbb4c86dcfad',
    'ofcpolygon:mxnd',
    'Mexican Digital Peso',
    6,
    UnderlyingAsset['polygon:mxnd']
  ),
  ofcPolygonErc20(
    '26eda2a9-0559-4f18-9bb7-547c2682b742',
    'ofcpolygon:treta',
    'Treta',
    18,
    UnderlyingAsset['polygon:treta']
  ),
  ofcPolygonErc20(
    'fb5952ae-514f-4b1b-a172-bf62d9c4dbf8',
    'ofcpolygon:vcnt',
    'ViciCoin',
    18,
    UnderlyingAsset['polygon:vcnt']
  ),
  ofcPolygonErc20(
    '7874696a-e285-450e-917d-369d524e2938',
    'ofcpolygon:vext',
    'Veloce',
    18,
    UnderlyingAsset['polygon:vext']
  ),
  ofcPolygonErc20(
    '62262f53-4859-427d-bcdf-62354bd1e641',
    'ofcpolygon:zed',
    'ZED RUN',
    18,
    UnderlyingAsset['polygon:zed']
  ),
  ofcPolygonErc20(
    '85b4ad95-1761-482a-8a57-ab7fdd845fb1',
    'ofcpolygon:ape',
    'ApeCoin',
    18,
    UnderlyingAsset['polygon:ape']
  ),
  ofcPolygonErc20(
    'd1ff60e6-cf15-4ef0-bf0b-a65313b3ac70',
    'ofcpolygon:cel',
    'Celsius',
    4,
    UnderlyingAsset['polygon:cel']
  ),
  ofcPolygonErc20(
    '78cdcaea-7668-41f3-bdd8-6ce7b44ea56b',
    'ofcpolygon:comp-wormhole',
    'Compound (Wormhole)',
    18,
    UnderlyingAsset['polygon:comp']
  ),
  ofcPolygonErc20('b1868a45-d1ab-43fd-8d15-55c86ba34428', 'ofcpolygon:crv', 'CRV', 18, UnderlyingAsset['polygon:crv']),
  ofcPolygonErc20(
    '4d7c8e4c-9ba8-420c-8982-29e0eb88d1e3',
    'ofcpolygon:dai',
    'Dai Stablecoin',
    18,
    UnderlyingAsset['polygon:dai']
  ),
  ofcPolygonErc20(
    'b44eba68-8c58-4323-80f0-ff699c209f3f',
    'ofcpolygon:fcd',
    'FreshCut Diamond',
    18,
    UnderlyingAsset['polygon:fcd']
  ),
  ofcPolygonErc20(
    '2cbc1c1b-dd57-4efe-94f8-cc5ca3fc4acf',
    'ofcpolygon:fly',
    'Flycoin',
    18,
    UnderlyingAsset['polygon:fly']
  ),
  ofcPolygonErc20(
    'b020d880-99a1-42bf-b471-ccbfd3a64b9d',
    'ofcpolygon:frax',
    'Frax',
    18,
    UnderlyingAsset['polygon:frax']
  ),
  ofcPolygonErc20(
    '325e9513-6d6f-44e8-89de-dadee2181c63',
    'ofcpolygon:frnt',
    'Frontier Stable Token',
    6,
    UnderlyingAsset['polygon:frnt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'c7d91dc9-c1c4-4a8d-883d-e9ab70c0b8b5',
    'ofcpolygon:gfc',
    'Gcoin',
    18,
    UnderlyingAsset['polygon:gfc']
  ),
  ofcPolygonErc20(
    '9d6be533-96a7-4d02-a757-4eaf38eba215',
    'ofcpolygon:rbw',
    'Rainbow Token',
    18,
    UnderlyingAsset['polygon:rbw']
  ),
  ofcPolygonErc20('b05a3d54-34ad-4dbd-aa9f-712da4bf0344', 'ofcpolygon:srm', 'Serum', 6, UnderlyingAsset['polygon:srm']),
  ofcPolygonErc20(
    '4e1f2154-cfba-4ffa-929c-aab96b9c15b6',
    'ofcpolygon:sushi',
    'Sushi',
    18,
    UnderlyingAsset['polygon:sushi']
  ),
  ofcPolygonErc20(
    '7b0679e0-7f0d-4c32-858c-e67398ad1e72',
    'ofcpolygon:wavax-wormhole',
    'Wrapped AVAX (wormhole)',
    18,
    UnderlyingAsset['polygon:wavax']
  ),
  ofcPolygonErc20(
    '43ae6089-cfd8-456e-9d22-56fde17bd22c',
    'ofcpolygon:wbnb-wormhole',
    'Wrapped BNB (Wormhole)',
    18,
    UnderlyingAsset['polygon:wbnb']
  ),
  ofcPolygonErc20(
    '7d6bb17c-2e0d-4fd3-af16-8e7d48b82c46',
    'ofcpolygon:wftm-wormhole',
    'Wrapped FTM (Wormhole)',
    18,
    UnderlyingAsset['polygon:wftm']
  ),
  ofcPolygonErc20(
    '3e68132e-ee5e-4c61-bad8-516e6a7a9d35',
    'ofcpolygon:wmatic',
    'Wrapped Matic',
    18,
    UnderlyingAsset['polygon:wmatic']
  ),
  ofcPolygonErc20(
    'd20e0df0-540c-4630-9cc1-c73705ef9df6',
    'ofcpolygon:woo',
    'Wootrade Network',
    18,
    UnderlyingAsset['polygon:woo']
  ),
  ofcPolygonErc20(
    '408a12d5-64ac-4bc1-8711-1c6546b8e2a7',
    'ofcpolygon:yfi-wormhole',
    'Wrapped YFI (Wormhole)',
    18,
    UnderlyingAsset['polygon:yfi']
  ),
  ofcPolygonErc20(
    '13d0ed50-0d6e-45cf-a90a-542103ad39d0',
    'ofcpolygon:moca',
    'Moca',
    18,
    UnderlyingAsset['polygon:moca']
  ),
  ofcPolygonErc20(
    'f534b522-2a14-43b2-95b1-a7da595a018e',
    'ofcpolygon:geod',
    'GEODNET',
    18,
    UnderlyingAsset['polygon:geod']
  ),
  ofcPolygonErc20(
    '9016007d-f142-49bc-a07d-c1351c784945',
    'ofcpolygon:copm',
    'COP Minteo',
    18,
    UnderlyingAsset['polygon:copm']
  ),
  ofcPolygonErc20(
    'd5594f85-bba4-49da-8ca6-7989007dcaae',
    'ofcpolygon:copr',
    'COP Clyratech',
    18,
    UnderlyingAsset['polygon:copr']
  ),
  ofcPolygonErc20(
    'e5812e67-f82d-4f9f-9018-9ed20ba2f871',
    'ofcpolygon:mask',
    'Mask Network',
    18,
    UnderlyingAsset['polygon:mask']
  ),
  ofcPolygonErc20(
    'b910d91a-da77-4602-91f4-a9be4d20e7aa',
    'ofcpolygon:agix',
    'SingularityNET Token',
    18,
    UnderlyingAsset['polygon:agix']
  ),
  ofcPolygonErc20(
    '81d6d44e-53b0-45ad-b62e-3f8b8c529784',
    'ofcpolygon:ali',
    'Artificial Liquid Intelligence Token',
    18,
    UnderlyingAsset['polygon:ali']
  ),
  ofcPolygonErc20(
    '049fc94e-1c7e-443f-a0de-444fd21af4e7',
    'ofcpolygon:avax',
    'Avalanche Token',
    18,
    UnderlyingAsset['polygon:avax']
  ),
  ofcPolygonErc20(
    'a917ef65-8856-45f2-bfb2-e1174eff95cb',
    'ofcpolygon:bal',
    'Balancer',
    18,
    UnderlyingAsset['polygon:bal']
  ),
  ofcPolygonErc20(
    '4806a71e-a6d0-4e5d-91d5-feec51f7a6ae',
    'ofcpolygon:band',
    'BandToken',
    18,
    UnderlyingAsset['polygon:band']
  ),
  ofcPolygonErc20(
    '4be0804d-ec11-41a7-8873-0f24d0122254',
    'ofcpolygon:bcut',
    'bitsCrunch Token',
    18,
    UnderlyingAsset['polygon:bcut']
  ),
  ofcPolygonErc20(
    '674c9a89-abb4-48a3-a88c-0c9bce518c7b',
    'ofcpolygon:blz',
    'Bluzelle',
    18,
    UnderlyingAsset['polygon:blz']
  ),
  ofcPolygonErc20('2ab92e0a-5012-4f76-ae9b-a34a2b8adb71', 'ofcpolygon:bnb', 'BNB', 18, UnderlyingAsset['polygon:bnb']),
  ofcPolygonErc20(
    'e6da6d36-4914-407d-9c3b-7dd7a4d66af8',
    'ofcpolygon:bnt',
    'Bancor',
    18,
    UnderlyingAsset['polygon:bnt']
  ),
  ofcPolygonErc20(
    'fa08f0a2-ef30-4b40-939e-43459910f66f',
    'ofcpolygon:busd',
    'BUSD Token',
    18,
    UnderlyingAsset['polygon:busd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'b12a9d51-3067-47d2-945e-65b3cd414532',
    'ofcpolygon:chz',
    'chiliZ',
    18,
    UnderlyingAsset['polygon:chz']
  ),
  ofcPolygonErc20(
    '257a2ea2-3487-465b-b417-5a80d1a38341',
    'ofcpolygon:dipe',
    'DIPE',
    6,
    UnderlyingAsset['polygon:dipe']
  ),
  ofcPolygonErc20(
    '72192c10-d060-4b23-a722-374c6ff14be1',
    'ofcpolygon:elon',
    'Dogelon',
    18,
    UnderlyingAsset['polygon:elon']
  ),
  ofcPolygonErc20(
    '631b954f-9a45-41e3-8841-d2fe49484151',
    'ofcpolygon:enj',
    'EnjinCoin',
    18,
    UnderlyingAsset['polygon:enj']
  ),
  ofcPolygonErc20(
    '173ecd0d-c73b-4322-aee2-50d0dc791e23',
    'ofcpolygon:euroe',
    'EUROe Stablecoin',
    6,
    UnderlyingAsset['polygon:euroe']
  ),
  ofcPolygonErc20(
    '0ea61c1a-7588-4ea0-9ca5-6b8be1c46366',
    'ofcpolygon:fet',
    'Fetch',
    18,
    UnderlyingAsset['polygon:fet']
  ),
  ofcPolygonErc20(
    '15f301e0-431c-4410-972d-6e45c3937492',
    'ofcpolygon:forth',
    'Ampleforth Governance',
    18,
    UnderlyingAsset['polygon:forth']
  ),
  ofcPolygonErc20(
    '430d99c2-2baa-425e-8ea9-c7c8f92a6fe9',
    'ofcpolygon:glm',
    'Golem Network Token',
    18,
    UnderlyingAsset['polygon:glm']
  ),
  ofcPolygonErc20('9b748e49-e91d-4297-8f35-e6000187276b', 'ofcpolygon:gmt', 'GMT', 8, UnderlyingAsset['polygon:gmt']),
  ofcPolygonErc20(
    '39ea8a85-a0b8-4c44-bc68-fa6cda29c6c4',
    'ofcpolygon:gno',
    'Gnosis',
    18,
    UnderlyingAsset['polygon:gno']
  ),
  ofcPolygonErc20(
    '95457f51-01ed-47ba-9110-627bfaa6eb04',
    'ofcpolygon:gohm',
    'Governance OHM',
    18,
    UnderlyingAsset['polygon:gohm']
  ),
  ofcPolygonErc20(
    'b4ccb201-c80f-4295-8cc6-596d4f4be0f4',
    'ofcpolygon:grt',
    'Graph',
    18,
    UnderlyingAsset['polygon:grt']
  ),
  ofcPolygonErc20(
    'cc3e949c-720b-46b9-bde2-d7306e393b60',
    'ofcpolygon:gtc',
    'Gitcoin (PoS)',
    18,
    UnderlyingAsset['polygon:gtc']
  ),
  ofcPolygonErc20(
    '485022f8-1930-453b-909e-1aa5f406e824',
    'ofcpolygon:gusd',
    'Gemini dollar',
    2,
    UnderlyingAsset['polygon:gusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'a6eb179c-c5e5-429d-8cfe-6d01ddf3c9cb',
    'ofcpolygon:heth',
    'ETH Hop Token',
    18,
    UnderlyingAsset['polygon:heth']
  ),
  ofcPolygonErc20('5a6976af-0546-48ee-b451-7c8abb93e892', 'ofcpolygon:hex', 'HEX', 8, UnderlyingAsset['polygon:hex']),
  ofcPolygonErc20(
    '5d428183-398c-42de-ae71-a42f1b4f941f',
    'ofcpolygon:hot',
    'HoloToken',
    18,
    UnderlyingAsset['polygon:hot']
  ),
  ofcPolygonErc20(
    'adceecd9-0e84-4abb-b6fd-dadf2f1f4a4a',
    'ofcpolygon:inj',
    'Injective Token',
    18,
    UnderlyingAsset['polygon:inj']
  ),
  ofcPolygonErc20(
    '9c3d5127-72a6-4b44-8932-ffcc733532e9',
    'ofcpolygon:iotx',
    'IoTeX Network',
    18,
    UnderlyingAsset['polygon:iotx']
  ),
  ofcPolygonErc20(
    '62ece06c-e202-4bcf-8a08-7d321ab9e634',
    'ofcpolygon:l3usd',
    'L3USD',
    18,
    UnderlyingAsset['polygon:l3usd']
  ),
  ofcPolygonErc20(
    '1774f7fb-e6e6-436a-850f-a824bc6d5e72',
    'ofcpolygon:lif3',
    'LIF3',
    18,
    UnderlyingAsset['polygon:lif3']
  ),
  ofcPolygonErc20(
    '0303974a-c9cb-4dee-bb55-3f1e3da41893',
    'ofcpolygon:lit',
    'Litentry',
    18,
    UnderlyingAsset['polygon:lit']
  ),
  ofcPolygonErc20(
    '0dbdb1ad-f959-42a8-97de-d96a8f1be944',
    'ofcpolygon:lrc',
    'LoopringCoin V2',
    18,
    UnderlyingAsset['polygon:lrc']
  ),
  ofcPolygonErc20(
    '33cea60a-3106-4b02-b718-0eef8afda6be',
    'ofcpolygon:mana',
    'Decentraland',
    18,
    UnderlyingAsset['polygon:mana']
  ),
  ofcPolygonErc20(
    'cf8f2170-1b96-411c-831b-7ea0c065064f',
    'ofcpolygon:mkr',
    'Maker',
    18,
    UnderlyingAsset['polygon:mkr']
  ),
  ofcPolygonErc20(
    '92ddee49-4409-4aab-b7dc-f8b9bb956cd1',
    'ofcpolygon:nexo',
    'Nexo',
    18,
    UnderlyingAsset['polygon:nexo']
  ),
  ofcPolygonErc20(
    '858ddcbc-2bfd-4183-8271-d95c12e27bd7',
    'ofcpolygon:npt',
    'NEOPIN Token',
    18,
    UnderlyingAsset['polygon:npt']
  ),
  ofcPolygonErc20(
    'b03c1ff4-4fb1-4e94-9c6b-f9c50717203c',
    'ofcpolygon:om',
    'MANTRA DAO',
    18,
    UnderlyingAsset['polygon:om']
  ),
  ofcPolygonErc20(
    'e48b7abf-f409-4709-b5bb-0f97d917cf6f',
    'ofcpolygon:ont',
    'Poly-Peg Ontology Token',
    9,
    UnderlyingAsset['polygon:ont']
  ),
  ofcPolygonErc20(
    '734a0b5f-f6ee-4073-a480-e1f15e225767',
    'ofcpolygon:ooki',
    'Ooki Protocol',
    18,
    UnderlyingAsset['polygon:ooki']
  ),
  ofcPolygonErc20(
    'bf17ae96-72ee-49d5-9c31-758bc102dad1',
    'ofcpolygon:orb',
    'OrbCity (ORB)',
    18,
    UnderlyingAsset['polygon:orb']
  ),
  ofcPolygonErc20(
    '5c217564-07d9-47e8-87af-1ca0ebf30d26',
    'ofcpolygon:oxt',
    'Orchid',
    18,
    UnderlyingAsset['polygon:oxt']
  ),
  ofcPolygonErc20(
    'e4d5929c-4c52-430a-a4d6-aca61997b833',
    'ofcpolygon:pax',
    'Paxos Standard',
    18,
    UnderlyingAsset['polygon:pax']
  ),
  ofcPolygonErc20(
    '07998da1-b196-4b52-948a-85a086f9e08f',
    'ofcpolygon:paxg',
    'Paxos Gold',
    18,
    UnderlyingAsset['polygon:paxg']
  ),
  ofcPolygonErc20('8a74539f-471e-4cee-930a-fe238af01871', 'ofcpolygon:pme', 'PME', 0, UnderlyingAsset['polygon:pme']),
  ofcPolygonErc20(
    'e356c3c0-ba8b-4a66-8e4e-c3e5d203f435',
    'ofcpolygon:powr',
    'PowerLedger',
    18,
    UnderlyingAsset['polygon:powr']
  ),
  ofcPolygonErc20(
    'd21259f1-f7a6-44fc-b9b5-2333ba34cdcf',
    'ofcpolygon:pyr',
    'PYR Token',
    18,
    UnderlyingAsset['polygon:pyr']
  ),
  ofcPolygonErc20(
    'd094bef1-1773-406a-96dd-e8da0bd0dd71',
    'ofcpolygon:renbtc',
    'renBTC',
    8,
    UnderlyingAsset['polygon:renbtc']
  ),
  ofcPolygonErc20(
    '9f4010d5-50b7-4a63-8e72-c019b537acab',
    'ofcpolygon:req',
    'Request',
    18,
    UnderlyingAsset['polygon:req']
  ),
  ofcPolygonErc20(
    'f47fc78d-05d5-4df9-b9dc-fc9bee0b5da2',
    'ofcpolygon:rndr',
    'Render Token',
    18,
    UnderlyingAsset['polygon:rndr']
  ),
  ofcPolygonErc20(
    '5c17b285-4c8f-4a1e-a10f-98624956a719',
    'ofcpolygon:route',
    'Route (ROUTE)',
    18,
    UnderlyingAsset['polygon:route']
  ),
  ofcPolygonErc20(
    '9ee3afa7-d644-4a3d-8459-7679c0c5dbfd',
    'ofcpolygon:shib',
    'SHIBA INU (PoS)',
    18,
    UnderlyingAsset['polygon:shib']
  ),
  ofcPolygonErc20(
    '0e61469e-745b-4453-9da2-a384b636e634',
    'ofcpolygon:snx',
    'Synthetix Network Token (PoS)',
    18,
    UnderlyingAsset['polygon:snx']
  ),
  ofcPolygonErc20(
    '9c50b095-bde1-41cd-aafd-2c8d4c309a51',
    'ofcpolygon:super',
    'SuperFarm',
    18,
    UnderlyingAsset['polygon:super']
  ),
  ofcPolygonErc20(
    '9121803e-0473-42d3-b55d-f2ab92b0a159',
    'ofcpolygon:swap',
    'TrustSwap Token',
    18,
    UnderlyingAsset['polygon:swap']
  ),
  ofcPolygonErc20(
    '1b244d52-6b4c-4f5e-9b52-78d4ba29d75c',
    'ofcpolygon:sxp',
    'Swipe',
    18,
    UnderlyingAsset['polygon:sxp']
  ),
  ofcPolygonErc20(
    'd564f196-2a6d-4c25-88b9-7768b01dbd4a',
    'ofcpolygon:trb',
    'Tellor Tributes',
    18,
    UnderlyingAsset['polygon:trb']
  ),
  ofcPolygonErc20(
    '8b2904a0-4e6e-456e-beaa-ca0ee07decde',
    'ofcpolygon:uft',
    'UniLend Finance Token',
    18,
    UnderlyingAsset['polygon:uft']
  ),
  ofcPolygonErc20('3e4652c4-8122-448d-8cf6-1efea18cd963', 'ofcpolygon:uhu', 'Uhu', 18, UnderlyingAsset['polygon:uhu']),
  ofcPolygonErc20(
    '2e31da22-1824-4f3e-86f2-51f15971e4f0',
    'ofcpolygon:uma',
    'UMA Voting Token (v1)',
    18,
    UnderlyingAsset['polygon:uma']
  ),
  ofcPolygonErc20(
    'ad4a98a9-096a-4743-9881-2ac66eff214b',
    'ofcpolygon:uni',
    'Uniswap',
    18,
    UnderlyingAsset['polygon:uni']
  ),
  ofcPolygonErc20(
    'c6e1880d-eed5-4729-9128-5a71e47b2681',
    'ofcpolygon:vanry',
    'Vanar Chain Token',
    18,
    UnderlyingAsset['polygon:vanry']
  ),
  ofcPolygonErc20(
    '1d5f140f-bc72-47b6-a80e-332e54f3c8dc',
    'ofcpolygon:naka',
    'Nakamoto Games',
    18,
    UnderlyingAsset['polygon:naka']
  ),
  ofcPolygonErc20(
    '54c8d334-e87c-445d-abe1-9cf6741534ba',
    'ofcpolygon:volt',
    'Volt Inu',
    9,
    UnderlyingAsset['polygon:volt']
  ),
  ofcPolygonErc20(
    '37d33ab5-7a28-4823-bfbb-86cb616180d2',
    'ofcpolygon:voxel',
    'VOXEL Token',
    18,
    UnderlyingAsset['polygon:voxel']
  ),
  ofcPolygonErc20(
    '4b37fd1c-23c4-46fe-bbc1-bad036a9b6d0',
    'ofcpolygon:wrx',
    'Wazirx (PoS)',
    8,
    UnderlyingAsset['polygon:wrx']
  ),
  ofcPolygonErc20('c0556aae-6646-4160-b4cc-db361af3019c', 'ofcpolygon:zrx', 'ZRX', 18, UnderlyingAsset['polygon:zrx']),
  ofcPolygonErc20(
    'aad4471b-6949-432f-814a-d888e50bb957',
    'ofcpolygon:xusd',
    'StraitsX USD',
    6,
    UnderlyingAsset['polygon:xusd'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    '06a9c149-4834-4173-be46-1c78cd624140',
    'ofcpolygon:zig',
    'ZIGChain',
    18,
    UnderlyingAsset['polygon:zig']
  ),
  ofcPolygonErc20(
    'fa712beb-d08f-437d-a9dc-7afd5070ddb7',
    'ofcpolygon:brl1',
    'BRL1',
    18,
    UnderlyingAsset['polygon:brl1']
  ),
  ofcPolygonErc20(
    'bc339fee-6128-48b4-8d4a-e6701ad62555',
    'ofcpolygon:usdau',
    'AllUnity USD',
    6,
    UnderlyingAsset['polygon:usdau'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'bb845778-42b3-4277-a291-a0d703e5961e',
    'ofcpolygon:mmt54',
    'METWAVE MINE',
    15,
    UnderlyingAsset['polygon:mmt54']
  ),
  ofcPolygonErc20(
    '31ef4014-5df6-4e6b-ba25-a02da26bd184',
    'ofcpolygon:jpyc',
    'JPY Coin',
    18,
    UnderlyingAsset['polygon:jpyc']
  ),
  ofcPolygonErc20(
    'a1d6e5f0-2c7b-4a8e-93f9-4d0e6a1c7b8d',
    'ofcpolygon:argt',
    'ARG Token',
    18,
    UnderlyingAsset['polygon:argt']
  ),
  ofcPolygonErc20(
    'b2e7f6a1-3d8c-4b9f-84a0-5e1f7b2d8c9e',
    'ofcpolygon:brat',
    'BRA Token',
    18,
    UnderlyingAsset['polygon:brat']
  ),
  ofcPolygonErc20(
    'c3f8a7b2-4e9d-4c0a-a5b1-6f2a8c3e9d0f',
    'ofcpolygon:chlt',
    'Chilean Peso token',
    18,
    UnderlyingAsset['polygon:chlt']
  ),
  ofcPolygonErc20(
    'd4a9b8c3-5f0e-4d1b-a6c2-9a3b9d4e0f1a',
    'ofcpolygon:stg',
    'Stargate Finance',
    18,
    UnderlyingAsset['polygon:stg']
  ),
  ofcPolygonErc20(
    '1f601ba4-9458-4379-8e9c-791cec47fe5b',
    'ofcpolygon:19xx0',
    '19XX CRT',
    0,
    UnderlyingAsset['polygon:19xx0']
  ),
  ofcPolygonErc20(
    '03b85283-d5df-4e19-80cf-b030768d7a12',
    'ofcpolygon:cvt0',
    'ClearValue Tax CRT',
    0,
    UnderlyingAsset['polygon:cvt0']
  ),
  ofcPolygonErc20(
    'b6fd7c9c-4628-4343-a1bf-0eca1a8bac03',
    'ofcpolygon:dbh0',
    'Davidsbeenhere CRT',
    0,
    UnderlyingAsset['polygon:dbh0']
  ),
  ofcPolygonErc20(
    '4a38f028-f227-410a-8057-59fb8f3696fc',
    'ofcpolygon:dst0',
    'Daru Strong CRT',
    0,
    UnderlyingAsset['polygon:dst0']
  ),
  ofcPolygonErc20(
    '5c13fbba-1a8d-4016-9c19-eb996398ae34',
    'ofcpolygon:dto0',
    'Double Toasted CRT',
    0,
    UnderlyingAsset['polygon:dto0']
  ),
  ofcPolygonErc20(
    'ae03416d-b2e9-46dc-b592-f5f2e2f5f27a',
    'ofcpolygon:hle0',
    'Hubert Lee CRT',
    0,
    UnderlyingAsset['polygon:hle0']
  ),
  ofcPolygonErc20(
    '4a0d591b-f124-4176-b54e-ad20e030b1d9',
    'ofcpolygon:jmr0',
    "Jelle's Marble Runs CRT",
    0,
    UnderlyingAsset['polygon:jmr0']
  ),
  ofcPolygonErc20(
    '90466959-8a09-4c72-a741-9b0f13ad6a78',
    'ofcpolygon:jpe0',
    'James Pelton CRT',
    0,
    UnderlyingAsset['polygon:jpe0']
  ),
  ofcPolygonErc20(
    '656352c9-dcca-4bd5-b8ee-ee768741bf84',
    'ofcpolygon:lsrc0',
    'The Lighter Side of RC CRT',
    0,
    UnderlyingAsset['polygon:lsrc0']
  ),
  ofcPolygonErc20(
    '558ab8b0-827b-4bfd-9f7b-2f7730a62cb9',
    'ofcpolygon:ltm0',
    "Let's Talk Money CRT",
    0,
    UnderlyingAsset['polygon:ltm0']
  ),
  ofcPolygonErc20(
    '21ae4266-dca5-4a14-92d6-293962b087ca',
    'ofcpolygon:mox0',
    'Moxy Approved CRT',
    0,
    UnderlyingAsset['polygon:mox0']
  ),
  ofcPolygonErc20(
    '5ac08770-c84d-4272-9c94-8bff37f2eb6b',
    'ofcpolygon:mrhp0',
    'Mr. Hand Pay CRT',
    0,
    UnderlyingAsset['polygon:mrhp0']
  ),
  ofcPolygonErc20(
    '63d2afea-8fe1-42be-a5b7-3a6b68fee8aa',
    'ofcpolygon:nazk0',
    'Naziyah Kahliya CRT',
    0,
    UnderlyingAsset['polygon:nazk0']
  ),
  ofcPolygonErc20(
    '3c0e03b3-9fb7-45a3-abd4-db1c8a4cad64',
    'ofcpolygon:ofrn0',
    'Officially Ronny CRT',
    0,
    UnderlyingAsset['polygon:ofrn0']
  ),
  ofcPolygonErc20(
    '443e33ce-748c-43b2-a694-d012f2ab2d82',
    'ofcpolygon:qcv20',
    'Quick Cuts V2 CRT',
    0,
    UnderlyingAsset['polygon:qcv20']
  ),
  ofcPolygonErc20(
    'e7117153-346f-4dbb-a93b-27c87195d0f6',
    'ofcpolygon:rcdt0',
    'RCDriftTok CRT',
    0,
    UnderlyingAsset['polygon:rcdt0']
  ),
  ofcPolygonErc20(
    'c13bcb45-93cd-4e4f-beeb-b59b7ca99b18',
    'ofcpolygon:rky0',
    'Rickey CRT',
    0,
    UnderlyingAsset['polygon:rky0']
  ),
  ofcPolygonErc20(
    '8535805b-df73-4cb4-b182-89a65f7d2393',
    'ofcpolygon:ros0',
    'Rossinni & Co CRT',
    0,
    UnderlyingAsset['polygon:ros0']
  ),
  ofcPolygonErc20(
    '183923a7-6d77-4b5e-9972-a49ff43eb4de',
    'ofcpolygon:sav0',
    'Savvy Finance CRT',
    0,
    UnderlyingAsset['polygon:sav0']
  ),
  ofcPolygonErc20(
    'da9a2597-9432-4fc8-9f0a-33a8c25499eb',
    'ofcpolygon:sho0',
    'Steve Hofstetter CRT',
    0,
    UnderlyingAsset['polygon:sho0']
  ),
  ofcPolygonErc20(
    '0e587214-a92d-4f60-8054-21b3b8dd36cb',
    'ofcpolygon:stm0',
    'Stock Moe CRT',
    0,
    UnderlyingAsset['polygon:stm0']
  ),
  ofcPolygonErc20(
    '21adc484-afd2-479d-b7e6-8e78f29d1475',
    'ofcpolygon:tbp0',
    'TheBigPayback CRT',
    0,
    UnderlyingAsset['polygon:tbp0']
  ),
  ofcPolygonErc20(
    '0a8d44b3-edd4-459d-a65a-05f595ee8eda',
    'ofcpolygon:tga0',
    'Tony Gaskins CRT',
    0,
    UnderlyingAsset['polygon:tga0']
  ),
  ofcPolygonErc20(
    '2e913d00-81f8-4646-b1b4-7b37c37cc90a',
    'ofcpolygon:tgbs0',
    'The Gabriels CRT',
    0,
    UnderlyingAsset['polygon:tgbs0']
  ),
  ofcPolygonErc20(
    '8e4243f0-f48f-4c6d-8938-61c8351f286d',
    'ofcpolygon:tmdm0',
    'Thee Mademoiselle CRT',
    0,
    UnderlyingAsset['polygon:tmdm0']
  ),
  ofcPolygonErc20(
    'c09a43b2-7d72-47fa-9f24-dd4884877f0b',
    'ofcpolygon:tos0',
    'The Other Side NDE CRT',
    0,
    UnderlyingAsset['polygon:tos0']
  ),
  ofcPolygonErc20(
    'd2b0abe3-f978-487b-8dab-4c3737767845',
    'ofcpolygon:tsf0',
    'The Shluv Family CRT',
    0,
    UnderlyingAsset['polygon:tsf0']
  ),
  ofcPolygonErc20(
    'ebe109a5-8e0a-4047-b9d0-9a08d89fb5c8',
    'ofcpolygon:vio0',
    'Violetta Alexis CRT',
    0,
    UnderlyingAsset['polygon:vio0']
  ),
  ofcPolygonErc20(
    'f15166da-6410-45cd-adb3-f02b2db33ead',
    'ofcpolygon:wots0',
    'Word On The Street CRT',
    0,
    UnderlyingAsset['polygon:wots0']
  ),
  ofcPolygonErc20(
    '48b62c18-3063-4068-b994-1b7758359f3b',
    'ofcpolygon:mext',
    'Mexican Peso Token',
    18,
    UnderlyingAsset['polygon:mext']
  ),
  ofcPolygonErc20(
    '5a503436-2d91-41ea-af87-64c30b66d270',
    'ofcpolygon:pert',
    'Peruvian Sol Token',
    18,
    UnderlyingAsset['polygon:pert']
  ),
  ofcPolygonErc20(
    '8dae2723-1853-4454-9922-183b4a77a84e',
    'ofcpolygon:colt',
    'Colombian Peso Token',
    18,
    UnderlyingAsset['polygon:colt']
  ),
  ofcPolygonErc20(
    'a4b43107-8736-40a1-ad30-21d9f9b65505',
    'ofcpolygon:bolt',
    'Bolivian Boliviano Token',
    18,
    UnderlyingAsset['polygon:bolt']
  ),
  ofcPolygonErc20(
    'c1276d10-6247-4da1-a295-2bc3988883a6',
    'ofcpolygon:gmc',
    'GameChips',
    18,
    UnderlyingAsset['polygon:gmc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcPolygonErc20(
    'a8a7b8d6-8c38-4750-9f96-8b45f0611094',
    'ofcpolygon:wpay',
    'WPAY',
    18,
    UnderlyingAsset['polygon:wpay']
  ),
  ofcPolygonErc20(
    '941505f6-876c-4fa0-9a73-b38a6841bad2',
    'ofcpolygon:seag',
    'Seltene Erden AG',
    0,
    UnderlyingAsset['polygon:seag']
  ),
  ofcPolygonErc20(
    '2fc2db43-5e57-48f3-9ac6-e90963ebd23e',
    'ofcpolygon:infra',
    'INFRACOINN',
    18,
    UnderlyingAsset['polygon:infra']
  ),
  ofcPolygonErc20(
    '5ef81cb6-da18-4227-accd-e4322354db62',
    'ofcpolygon:sofid',
    'SoFiUSD',
    6,
    UnderlyingAsset['polygon:sofid']
  ),
  // CECHO-1941 batch tokens
  ofcPolygonErc20(
    'b284f83e-54fa-4161-be35-1d1daa9d716c',
    'ofcpolygon:apepe',
    'Ape and Pepe',
    18,
    UnderlyingAsset['polygon:apepe']
  ),
  ofcPolygonErc20(
    '01f75a16-b736-4869-8f6b-d2ac73b46cbe',
    'ofcpolygon:tel',
    'Telcoin',
    2,
    UnderlyingAsset['polygon:tel']
  ),

  tofcPolygonErc20(
    '62f4329d-11cd-4875-b91b-9ceae66c9439',
    'ofctpolygon:link',
    'Polygon Test LINK',
    18,
    UnderlyingAsset['tpolygon:link']
  ),
  tofcPolygonErc20(
    'e3135b8f-0eaf-46c7-b8b8-02fb85e3d42c',
    'ofctpolygon:abld',
    'Test ABLD Poly',
    18,
    UnderlyingAsset['tpolygon:abld']
  ),
  tofcPolygonErc20(
    '47f2a012-400b-48c1-bad8-e6abfd5da568',
    'ofctpolygon:usdc',
    'USD Coin',
    6,
    UnderlyingAsset['tpolygon:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcPolygonErc20(
    '2136098f-9949-43a9-90f2-d8e5f0855e5d',
    'ofctpolygon:usdt',
    'Tether USD',
    6,
    UnderlyingAsset['tpolygon:usdt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcPolygonErc20(
    '46100d09-4f3d-4b61-8f49-99d98b8f64c0',
    'ofctpolygon:xsgd',
    'XSGD',
    6,
    UnderlyingAsset['tpolygon:xsgd']
  ),
  tofcPolygonErc20(
    '6ea455da-2784-4717-a4f6-22b440465546',
    'ofctpolygon:testcopm',
    'TESTCOP Minteo',
    18,
    UnderlyingAsset['tpolygon:testcopm']
  ),
  tofcPolygonErc20(
    'af1a275c-cfa8-4137-ad9a-1e79c0e3a8f7',
    'ofctpolygon:txusd',
    'Test StraitsX USD',
    6,
    UnderlyingAsset['polygon:txusd']
  ),
  tofcPolygonErc20(
    'a3f4e3a3-332e-4634-ac56-715c96d29d07',
    'ofctpolygon:copr3',
    'Test COPR3',
    18,
    UnderlyingAsset['tpolygon:copr3']
  ),
  tofcPolygonErc20(
    '4db553e6-934a-471e-b99c-56637e38d27b',
    'ofctpolygon:tusdl',
    'Test USDL',
    6,
    UnderlyingAsset['tpolygon:tusdl'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcPolygonErc20(
    '59a13935-a373-4218-aff2-a10633371539',
    'ofctpolygon:tusdlt',
    'Test USDLT',
    6,
    UnderlyingAsset['tpolygon:tusdlt'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcPolygonErc20(
    'e4cc0881-3458-4fbb-ab94-d958269b054e',
    'ofctpolygon:sofid',
    'Test SoFiUSD',
    6,
    UnderlyingAsset['tpolygon:sofid'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcPolygonErc20(
    '488edbf0-a7fe-4792-bf71-7e7cd105dd76',
    'ofctpolygon:stgsofid',
    'Test SoFiUSD',
    6,
    UnderlyingAsset['tpolygon:stgsofid'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcPolygonErc20(
    'f5c13836-635e-404f-8174-bea3e1775e18',
    'ofctpolygon:activ',
    'Activ',
    18,
    UnderlyingAsset['tpolygon:activ']
  ),
  tofcPolygonErc20(
    '05f41f8e-5d80-41c9-9f41-8eae4cff13e6',
    'ofctpolygon:jpyc',
    'JPY Coin',
    18,
    UnderlyingAsset['tpolygon:jpyc']
  ),

  ofcAlgoToken(
    'fec37305-8fb8-4c23-b42c-b4696d579eb9',
    'ofcalgo:usdc',
    'Algorand USDC',
    6,
    UnderlyingAsset['algo:USDC-31566704'],
    undefined,
    [...ACCOUNT_COIN_DEFAULT_FEATURES, CoinFeature.STABLECOIN]
  ),

  tofcAlgoToken(
    'a4965de2-467b-45f6-9729-35f57fd6f035',
    'ofctalgo:usdc',
    'Test Algorand USDC',
    6,
    UnderlyingAsset['talgo:USDC-10458941'],
    undefined,
    [...ACCOUNT_COIN_DEFAULT_FEATURES, CoinFeature.STABLECOIN]
  ),

  ofcHederaToken(
    'a7eceae2-145c-4d35-a8d4-3c1149c2fe06',
    'ofchbar:usdc',
    'Mainnet Hedera USD Coin',
    6,
    UnderlyingAsset['hbar:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcHederaToken(
    'd59935a2-e435-4ffa-b519-443310c80830',
    'ofchbar:karate',
    'Karate Combat',
    8,
    UnderlyingAsset['hbar:karate']
  ),
  ofcHederaToken(
    '0e2b2946-3e4f-4fc1-a3a0-650850e37207',
    'ofchbar:co2e',
    'OrbexCO2-dAluminium',
    3,
    UnderlyingAsset['hbar:co2e']
  ),
  ofcHederaToken(
    'f15365a0-924f-47aa-8e41-02022079a368',
    'ofchbar:sauce',
    'SaucerSwap',
    6,
    UnderlyingAsset['hbar:sauce']
  ),
  ofcHederaToken('25496b3d-0358-4f40-8ef4-2b8330e2d00c', 'ofchbar:dovu', 'DOVU', 8, UnderlyingAsset['hbar:dovu']),
  ofcHederaToken('9db9ba12-13e2-438f-a964-a853de847084', 'ofchbar:pack', 'HashPack', 6, UnderlyingAsset['hbar:pack']),
  ofcHederaToken('4b801f44-ede2-46e9-97df-89d641c0136e', 'ofchbar:jam', 'Tune.Fm', 8, UnderlyingAsset['hbar:jam']),
  ofcHederaToken('368ae3e4-edc1-496e-956d-e346c336c917', 'ofchbar:berry', 'Berry', 6, UnderlyingAsset['hbar:berry']),
  ofcHederaToken(
    '7fef72fa-01bf-452e-952d-4d403475ca76',
    'ofchbar:bonzo',
    'Bonzo Finance',
    8,
    UnderlyingAsset['hbar:bonzo']
  ),
  ofcHederaToken(
    '3294e3f7-8996-4de8-8b56-fd0303080bbf',
    'ofchbar:hsuite',
    'HbarSuite',
    4,
    UnderlyingAsset['hbar:hsuite']
  ),

  tofcHederaToken(
    'e12614d8-21de-4303-91fa-f13a44c4902a',
    'ofcthbar:usdc',
    'Testnet Hedera USD Coin',
    6,
    UnderlyingAsset.USDC,
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcHederaToken(
    '2341e390-b6a2-4b04-a2ad-ca5d0bd1b10c', // CECHO-2732
    'ofcthbar:fly',
    'Fluency (Testnet)',
    18,
    UnderlyingAsset['thbar:fly']
  ),

  ofcStellarToken(
    'fd90a80b-d615-434e-9821-1ef179a06071',
    'ofcxlm:usdc',
    'Stellar USDC',
    7,
    UnderlyingAsset['xlm:USDC-GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'],
    undefined,
    [...ACCOUNT_COIN_DEFAULT_FEATURES, CoinFeature.STABLECOIN]
  ),

  ofcStellarToken(
    '14d6fddf-3a96-4495-a4d7-1afaf166c25e',
    'ofcxlm:usdm1',
    'USDM1',
    7,
    UnderlyingAsset['xlm:USDM1-GDM5QWWXCMDTQMZAKMYTCI52LA7FWBHAZMU5NJLMIFHDJISJRP2ZWPKC'],
    undefined,
    [...ACCOUNT_COIN_DEFAULT_FEATURES, CoinFeature.STABLECOIN]
  ),

  ofcStellarToken(
    '612c9f4e-3c0d-496b-97cb-b4035ded678d',
    'ofcxlm:benji',
    'Benji',
    7,
    UnderlyingAsset['xlm:BENJI-GBHNGLLIE3KWGKCHIKMHJ5HVZHYIK7WTBE4QF5PLAKL4CJGSEU7HZIW5']
  ),

  ofcStellarToken(
    '0b731a87-9ed2-4a5b-a7ac-59c3a6d37ea6',
    'ofcxlm:gbenji',
    'Gbenji',
    7,
    UnderlyingAsset['xlm:gBENJI-GD5J73EKK5IYL5XS3FBTHHX7CZIYRP7QXDL57XFWGC2WVYWT326OBXRP']
  ),
  ofcStellarToken(
    'fef22a7c-6599-4a9c-8283-a5bdae883023',
    'ofcxlm:shx',
    'Stronghold SHx',
    7,
    UnderlyingAsset['xlm:SHX-GDSTRSHXHGJ7ZIVRBXEYE5Q74XUVCUSEKEBR7UCHEUUEK72N7I7KJ6JH']
  ),
  ofcStellarToken(
    '8445ecc7-e28a-4523-90cc-07a30059ce90',
    'ofcxlm:ylds',
    'YLDS',
    7,
    UnderlyingAsset['xlm:YLDS-GAC7MOPTQLQUM3KC24AW4GHS3RLF72LPEZO54AH7EZ6TSMGRB5SOAVH3']
  ),

  ofcStellarToken(
    'bebecdfe-0a09-4e43-be91-62afdbe2ce49',
    'ofcxlm:btgo',
    'BTGO',
    7,
    UnderlyingAsset['xlm:BTGO-GAXTPUVP2XINTMEN57FPJ34DAPZXDMMGX7TB7ASIBWHWT6ARC3IOGA2W']
  ),
  ofcStellarToken(
    '8ad91a65-6cc9-443f-8e88-23afc0404b03', // CECHO-2732
    'ofcxlm:SPXU-GDJBVX3QA5HJPBSAU5VIX2W6MC37NU4UFXPKEGK42SJCYN6AEQ4Z6COM',
    'WisdomTree 500 Digital Fund',
    7,
    UnderlyingAsset['xlm:SPXU-GDJBVX3QA5HJPBSAU5VIX2W6MC37NU4UFXPKEGK42SJCYN6AEQ4Z6COM'],
    undefined,
    ACCOUNT_COIN_DEFAULT_FEATURES_TRUST_ONLY
  ),
  ofcStellarToken(
    '9ee233b0-b571-4d60-a5e0-f3358e1f9a12', // CSHLD-2301
    'ofcxlm:crdt',
    'WisdomTree Private Credit and Alternative Income Digital Fund',
    7,
    UnderlyingAsset['xlm:CRDT-GBWMQUGPPLSC62YPGD5CEHATOQRQMNLNAV2TMEXJ4ZYOTY4TJD6J2P45']
  ),
  ofcStellarToken(
    '66c55a71-3352-407b-945a-ceed3fdc7487',
    'ofcxlm:usdt0',
    'USDT0',
    7,
    UnderlyingAsset['xlm:USDT0-GATISXX6BZ6NC7IKQBY37CJD4SOZL3CYZJWXEDG6JVIY4WBS6KXJHN6Q']
  ),
  ofcStellarToken(
    '43eae9c6-d08d-4bc1-ad82-075f2a540382',
    'ofcxlm:wtgxx',
    'WisdomTree Government Money Market Digital Fund',
    7,
    UnderlyingAsset['xlm:WTGX-GDMBNMFJ3TRFLASJ6UGETFME3PJPNKPU24C7KFDBEBPQFG2CI6UC3JG6']
  ),
  ofcStellarToken(
    'e39f4d37-54d9-44df-8d49-74bf44bb46c5',
    'ofcxlm:flttx',
    'WisdomTree Floating Rate Treasury Digital Fund',
    7,
    UnderlyingAsset['xlm:FLTT-GBTZKH3RNKW46XEZNCGZEBAGJISKDZKQXKSQ2N5G5SFX36TLWKKR6QJ6']
  ),
  ofcStellarToken(
    '714742d0-ce52-4ada-9522-a36c270fa22d',
    'ofcxlm:wtsix',
    'WisdomTree Short-Duration Income Digital Fund',
    7,
    UnderlyingAsset['xlm:WTSI-GAD22PDBRFEMXAKPFDP4JGDFWKKD6VPXWUWEAXBS6ZYJYFFQDUN7HAFG']
  ),

  tofcStellarToken(
    '7b909f95-f4e5-44e5-aaca-1b254d87cc02',
    'ofctxlm:usdc',
    'Test Stellar USDC',
    7,
    UnderlyingAsset['txlm:USDC-GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'],
    undefined,
    [...ACCOUNT_COIN_DEFAULT_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcStellarToken(
    '4883a062-c38c-43d9-92c6-7cec9aaef995',
    'ofctxlm:tst',
    'Test Stellar BitGo Test Token',
    7,
    UnderlyingAsset['txlm:TST-GC26PEYGETD7L6PUW2VCU3PSC7LCLRRPOSUILSHD2RT23IQUEAN4TQBQ']
  ),
  tofcStellarToken(
    '87c55966-70ed-462c-9369-eab58c6d9a14',
    'ofctxlm:tusdtc',
    'Test USD Coin',
    7,
    UnderlyingAsset['txlm:TUSDTC-GC26PEYGETD7L6PUW2VCU3PSC7LCLRRPOSUILSHD2RT23IQUEAN4TQBQ']
  ),
  // CECHO-1893 batch 0803 tokens
  tofcStellarToken(
    '3415e5a2-8341-4fa1-bc6a-850bbffff69b',
    'ofctxlm:yghs',
    'yGHS',
    7,
    UnderlyingAsset['txlm:yGHS-GCF46XLX3R7OXIDAFZ3HH6DEY5VT3BJJRSTKSSOKPLGNH6H7QYV3A2OA']
  ),
  tofcStellarToken(
    '55eb96a6-da30-45d0-88a8-349b67589517',
    'ofctxlm:yghsv2',
    'yGHS v2',
    7,
    UnderlyingAsset['txlm:yGHS-GATV6YIQGWDOJM2C7WM4AXIV2NPLTNLSPGUET3HA4VLOLXOBNXALHB25']
  ),
  tofcStellarToken(
    '640aecc5-ebaa-4465-afca-0349202b74b6',
    'ofctxlm:usdl',
    'Test USDL',
    7,
    UnderlyingAsset['txlm:USDL-GDMJSPSI4IXMDDSJPJRIRCBFNMHOK4KKAD67WBDBZ4MYHHJRIPWQ5UQG']
  ),
  tofcArbethErc20(
    '2489c0e2-c13f-4287-bd1f-03dcd0a8562e',
    'ofctarbeth:link',
    'Arbitrum Test LINK',
    18,
    UnderlyingAsset['tarbeth:link']
  ),
  tofcArbethErc20(
    '52048169-4cb3-4a7c-9d7e-c0a1cabe2a47',
    'ofctarbeth:bull',
    'Test BULL',
    18,
    UnderlyingAsset['arbeth:bull']
  ),
  tofcArbethErc20(
    'afe072d6-16e7-482b-9873-1d36ba7a0061',
    'ofctarbeth:usdc',
    'Test USD Coin',
    6,
    UnderlyingAsset['tarbeth:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcaptToken('6d027643-3d96-4627-8312-1151a793d4f8', 'ofcapt:usdc', 'USD Coin', 6, UnderlyingAsset['apt:usdc'], [
    ...APT_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcaptToken(
    '5d781823-37b5-4e50-bc3b-d078420f2972',
    'ofcapt:benji',
    'Frk OnChain US Gov Mon Fd',
    9,
    UnderlyingAsset['apt:benji'],
    APT_OFC_TOKEN_FEATURES
  ),
  ofcaptToken(
    'f859a05e-8c4b-4e43-bc0c-f6444c44c8e3',
    'ofcapt:pact',
    'PACT',
    8,
    UnderlyingAsset['apt:pact'],
    APT_OFC_TOKEN_FEATURES
  ),
  ofcaptToken('8dbee739-3a5e-4113-b823-5d7cdc23471a', 'ofcapt:usd1', 'USD1', 6, UnderlyingAsset['apt:usd1'], [
    ...APT_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcaptToken('d15ec98e-1c8f-4c2d-9ede-e34edb3980b5', 'ofcapt:usdt', 'USD Tether', 6, UnderlyingAsset['apt:usdt'], [
    ...APT_OFC_TOKEN_FEATURES,
    CoinFeature.STABLECOIN,
  ]),
  ofcaptToken(
    '5ee043c0-d843-4ffa-920c-3099e9891f81',
    'ofcapt:lsd',
    'Pontem Liquidswap',
    8,
    UnderlyingAsset['apt:lsd'],
    APT_OFC_TOKEN_FEATURES
  ),
  ofcaptToken(
    'bf846ec7-5a8b-46aa-a3f8-23123fdc0b06',
    'ofcapt:kgen',
    'KGEN',
    8,
    UnderlyingAsset['apt:kgen'],
    APT_OFC_TOKEN_FEATURES
  ),
  ofcaptToken(
    '05c83c82-a0f7-47bc-a780-58f4cb3658d6',
    'ofcapt:scf1',
    'Colombia Facility 1 Senior',
    8,
    UnderlyingAsset['apt:scf1'],
    APT_OFC_TOKEN_FEATURES
  ),
  tofcaptToken(
    '3f49b498-f273-4237-9668-1987c420a258',
    'ofctapt:stgusd1',
    'Test USD1 Token',
    6,
    UnderlyingAsset['tapt:stgusd1'],
    [...APT_OFC_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcaptToken(
    '63a0addc-4c8c-45a6-9d68-e306c839b10c',
    'ofctapt:usd1',
    'Test USD1 Token',
    6,
    UnderlyingAsset['tapt:usd1'],
    [...APT_OFC_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  tofcaptToken(
    '4aeed279-3b43-46bb-a8d8-ea7ce65e99bd',
    'ofctapt:usdc',
    'Test USD Coin',
    6,
    UnderlyingAsset['tapt:usdc'],
    [...APT_OFC_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  ofcStxToken('2d2f9c7f-7d10-480e-a0ef-6893cf4d3493', 'ofcstx:sbtc', 'sBTC', 8, UnderlyingAsset['stx:sbtc']),
  ofcStxToken(
    'cc76810a-e19c-4123-ad0c-be39ce08550a',
    'ofcstx:susdh',
    'sUSDH',
    8,
    UnderlyingAsset['stx:susdh'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcStxToken('df131c24-8458-49ea-8f7d-7dcce6b13ad9', 'ofcstx:ststx', 'stSTX', 6, UnderlyingAsset['stx:ststx']),
  tofcStxToken('a7f63434-b424-4f8f-94d8-476f827e4d1b', 'ofctstx:tsbtc', 'Test sBTC', 8, UnderlyingAsset['tstx:tsbtc']),
  ofcStxToken('10210906-6701-4c25-a204-0fe7399bae83', 'ofcstx:alex', 'Alex Labs', 8, UnderlyingAsset['stx:alex']),
  ofcStxToken(
    '6eefa66f-3065-48db-b78f-3ae4e2172a41',
    'ofcstx:aeusdc',
    'Allbridge Bridged USDC',
    6,
    UnderlyingAsset['stx:aeusdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcStxToken(
    'b4ef967b-7aa3-4252-9366-bbcffffd1c4d',
    'ofcstx:usdh',
    'USDH',
    8,
    UnderlyingAsset['stx:usdh'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcStxToken('511fc482-d962-4c29-9921-4a7d99405e64', 'ofcstx:welsh', 'Welsh', 6, UnderlyingAsset['stx:welsh']),

  //Nep141
  ofcnep141Token('ae7413e9-147d-4f72-a180-e9d1ed4bb885', 'ofcnear:usdc', 'USD Coin', 6, UnderlyingAsset['near:usdc'], [
    CoinFeature.STABLECOIN,
  ]),
  ofcnep141Token(
    '8e2467c9-f261-4e2e-abc6-cf08655359f8',
    'ofcnear:usdt',
    'Tether USD',
    6,
    UnderlyingAsset['near:usdt'],
    [CoinFeature.STABLECOIN]
  ),
  ofcnep141Token(
    '711a31d8-0513-449d-9649-2f9b5b0eb141',
    'ofcnear:mpdao',
    'Meta Pool',
    6,
    UnderlyingAsset['near:mpdao']
  ),
  ofcnep141Token(
    '52a58949-967b-4762-baa8-62e46320582d',
    'ofcnear:aurora',
    'AURORA',
    18,
    UnderlyingAsset['near:aurora']
  ),
  ofcnep141Token(
    '125bd6cb-1927-408e-9045-dc55f2da7eed',
    'ofcnear:stnear',
    'stNEAR',
    24,
    UnderlyingAsset['near:stnear']
  ),
  tofcnep141Token(
    'a3a47204-c114-42d7-b673-0a5f60ca0d9e',
    'ofctnear:tnep24dp',
    'Test NEP141 Token 24 Decimals',
    24,
    UnderlyingAsset['tnear:tnep24dp']
  ),
  tofcnep141Token(
    '09ebe08e-8b56-4d28-bf51-7c328e903aff',
    'ofctnear:usdc',
    'USD Coin',
    6,
    UnderlyingAsset['tnear:usdc'],
    [CoinFeature.STABLECOIN]
  ),
  tofcnep141Token(
    '2b0827da-7abb-4ce2-a2f4-5129ace9dc5c',
    'ofctnear:stnear',
    'stNEAR',
    24,
    UnderlyingAsset['tnear:stnear']
  ),
  ofcWorldErc20('809418f2-d9e7-4604-bc17-e7dc881324c3', 'ofcworld:wld', 'Worldcoin', 18, UnderlyingAsset['world:wld']),
  ofcWorldErc20(
    'b37a7ce1-3be3-4df1-808d-8cc9065c7ed7',
    'ofcworld:usdc',
    'USDC',
    6,
    UnderlyingAsset['world:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcWorldErc20(
    'ed63bc0a-f979-4abb-953b-edb17cf9efd0',
    'ofctworld:wld',
    'Worldcoin Testnet',
    18,
    UnderlyingAsset['tworld:wld']
  ),
  tofcWorldErc20(
    'c377fb3f-06fb-41bb-b875-13f92fde8875',
    'ofctworld:usdc',
    'USDC Testnet',
    6,
    UnderlyingAsset['tworld:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcCoredaoErc20(
    '5bca7dee-35e6-46bc-8bb3-b53edd67c817',
    'ofccoredao:stcore',
    'stCore Token',
    18,
    UnderlyingAsset['coredao:stcore']
  ),
  tofcCoredaoErc20(
    'db4127bd-7c90-47c5-a9d8-7ca0d7ee1d2c',
    'ofctcoredao:stcore',
    'Testnet stCore token',
    18,
    UnderlyingAsset['tcoredao:stcore']
  ),
  ofcVetToken('6a41f407-c05c-4038-9175-67ffe7a26410', 'ofcvet:vtho', 'VeThor', 18, UnderlyingAsset['vet:vtho']),
  tofcVetToken(
    '60966c89-d54a-40fb-abf5-08b7b0b1bb79',
    'ofctvet:vtho',
    'Testnet VeThor',
    18,
    UnderlyingAsset['tvet:vtho']
  ),
  ofcHashToken('705402cb-b92f-4b32-8899-1f3f4dec1406', 'ofchash:ylds', 'YLDS Token', 6, UnderlyingAsset['hash:ylds']),
  tofcHashToken(
    'd2277bf2-0f95-4ede-9b38-aebac7ae9962',
    'ofcthash:ylds',
    'Testnet YLDS Token',
    6,
    UnderlyingAsset['thash:ylds']
  ),
  ofcHashToken('f5df8376-e06c-4c96-a9c3-f5dfd41525f1', 'ofchash:figr', 'Figure', 9, UnderlyingAsset['hash:figr']),
  tofcHashToken(
    '726c0865-2f8b-4409-8e93-a7c9a47a6c35',
    'ofcthash:tfigr',
    'Testnet Figure',
    9,
    UnderlyingAsset['thash:tfigr']
  ),
  ofcTonToken('c0e7396b-d21a-4b5a-b547-fdfe001cf3ba', 'ofcton:usdt', 'Ton USDT', 6, UnderlyingAsset['ton:usdt']),
  ofcTonToken('8977a6f0-0864-4250-a060-6ff385d304f9', 'ofcton:usde', 'Ethena USDe', 6, UnderlyingAsset['ton:usde']),
  ofcTonToken('827bf2c7-a741-406f-9ed4-fb0f3c33b01a', 'ofcton:not', 'Notcoin', 9, UnderlyingAsset['ton:not']),
  ofcTonToken('874a497e-61a8-45b5-abe1-1d9637f49264', 'ofcton:cati', 'Catizen', 9, UnderlyingAsset['ton:cati']),
  ofcTonToken('e548896b-5867-491e-8a9c-5261f7e3ba69', 'ofcton:ston', 'STON.fi', 9, UnderlyingAsset['ton:ston']),
  ofcTonToken('41ee59d6-2484-429c-aad1-5e79ae766c4b', 'ofcton:dogs', 'Dogs', 9, UnderlyingAsset['ton:dogs']),
  ofcTonToken('8f82214b-8425-4e1c-951f-75e0d977ddc5', 'ofcton:dropee', 'Dropee', 9, UnderlyingAsset['ton:dropee']),
  tofcTonToken(
    'e7d516c1-b975-4905-b5d0-8460f6ea7eb9',
    'ofctton:ukwny-us',
    'Test Unknown TokenY-US',
    9,
    UnderlyingAsset['tton:ukwny-us']
  ),
  ofcSuiToken('6313a162-0c48-4c0c-ae73-27cc3df9e000', 'ofcsui:deep', 'Deepbook', 6, UnderlyingAsset['sui:deep']),
  ofcSuiToken(
    '51efbb9d-0cf9-48aa-a96f-7a7317807a3e',
    'ofcsui:suiusde',
    'eSui Dollar',
    6,
    UnderlyingAsset['sui:suiusde']
  ),
  tofcSuiToken(
    'b6e53ed9-5a86-4994-8b69-ca59c243cac6',
    'ofctsui:deep',
    'Testnet Deepbook',
    6,
    UnderlyingAsset['tsui:deep']
  ),
  tofcSuiToken('ece96015-0a66-4f59-a8a9-36317304a936', 'ofctsui:wal', 'Testnet Walrus', 9, UnderlyingAsset['tsui:wal']),
  tofcSuiToken(
    '3bbae052-9e38-4370-a59c-68eef065bff3',
    'ofctsui:tmerog',
    'Testnet MeroG',
    9,
    UnderlyingAsset['tsui:tmerog']
  ),
  tofcSuiToken(
    '30ff76e9-11a4-48f3-9a2c-dd680a0c85a9',
    'ofctsui:hbtc',
    'Testnet Hashi BTC',
    8,
    UnderlyingAsset['tsui:hbtc']
  ),
  ofc('d45636f8-f120-4374-b717-70fe999baa43', 'ofcarcusdc', 'USDC (ARC)', 18, UnderlyingAsset.ARCUSDC, CoinKind.CRYPTO),
  tofc(
    'bc57e64d-045e-4421-aa92-64db0c51e1d7',
    'ofctarcusdc',
    'USDC (ARC) Testnet',
    18,
    UnderlyingAsset.ARCUSDC,
    CoinKind.CRYPTO
  ),
  ofcsolToken(
    '43920b10-fd29-4761-a09a-b15af17a01e7',
    'ofcsol:shvon',
    'SHVon (SHVon)',
    9,
    UnderlyingAsset['sol:shvon'],
    SOL_OFC_TOKEN_FEATURES
  ),
  // Ondo Test Tokens OFC (SOL Mainnet Gated) - hyphen-free symbols
  ofcsolToken(
    '5202d559-af16-42f8-9608-aefbbb2ca82d',
    'ofcsol:tshvontesting',
    'SHVon (t-SHVon)',
    9,
    UnderlyingAsset['sol:tshvontesting'],
    SOL_OFC_TOKEN_FEATURES
  ),
  // New BSC OFC token
  ofcBscToken('b4200c85-f550-44d6-a6cb-a590f19773b0', 'ofcbsc:sto', 'StakeStone', 18, UnderlyingAsset['bsc:sto']),
  ofcBscToken('167c65f6-c097-462f-99ec-18ab234a935b', 'ofcbsc:mito', 'Mitosis', 18, UnderlyingAsset['bsc:mito']),
  ofcBscToken('b1ac3a84-4fa7-4947-8e41-d31a15ee7d97', 'ofcbsc:shell', 'MyShell', 18, UnderlyingAsset['bsc:shell']),
  ofcBscToken('5c0d0323-65eb-4924-b27f-2eece61564c6', 'ofcbsc:hemi', 'Hemi', 18, UnderlyingAsset['bsc:hemi']),
  ofcBscToken('0b596f43-f29e-48a1-a3ac-ea91b2236038', 'ofcbsc:cookie', 'Cookie DAO', 18, UnderlyingAsset['bsc:cookie']),
  ofcBscToken(
    '8b4c66ba-1ebd-42f6-ab06-7dd62cd625c8',
    'ofcbsc:esports',
    'Yooldo Games',
    18,
    UnderlyingAsset['bsc:esports']
  ),
  ofcBscToken('d08948fa-0378-4736-a5ab-0b4ec9182b8a', 'ofcbsc:xter', 'Xterio', 18, UnderlyingAsset['bsc:xter']),
  ofcBscToken('b73d634a-a60d-4e2d-835b-3d8a527979b1', 'ofcbsc:usdau', 'USD GOLD', 18, UnderlyingAsset['bsc:usdau']),
  // CECHO-1941 batch tokens
  ofcBscToken('ab82c723-c87a-4a3f-90ab-6a75b4c10651', 'ofcbsc:beat', 'Beat Token', 18, UnderlyingAsset['bsc:beat']),
  ofcBscToken('1071e926-051f-4d60-9dcc-e1d28166663d', 'ofcbsc:velvet', 'Velvet', 18, UnderlyingAsset['bsc:velvet']),
  ofcBscToken('d74ac55f-e823-485a-ab1d-544b4106586b', 'ofcbsc:genius', 'Genius', 18, UnderlyingAsset['bsc:genius']),
  ofcBscToken('1e0efee5-fd0e-47bd-a085-e9bdef854259', 'ofcbsc:tag', 'Tagger', 18, UnderlyingAsset['bsc:tag']),
  ofcBscToken('c74eba5b-42d3-4905-b0fb-06c0023c9234', 'ofcbsc:ab', 'AB', 18, UnderlyingAsset['bsc:ab']),
  ofcBscToken(
    'fe2cfa3d-2c8a-4cb4-955b-b79f0fad79e1',
    'ofcbsc:cheems',
    'Cheems (cheems.pet)',
    18,
    UnderlyingAsset['bsc:cheems']
  ),
  ofcBscToken(
    '5c9764f5-39ef-4938-be5a-33549139815c',
    'ofcbsc:bank',
    'Lorenzo Protocol',
    18,
    UnderlyingAsset['bsc:bank']
  ),
  ofcBscToken('7a6c31ef-37c6-4927-a79a-2f68b7a8aeb6', 'ofcbsc:wfi', 'WeFi', 18, UnderlyingAsset['bsc:wfi']),
  ofcBscToken('1bbd7386-7ac8-44d0-bd85-efa62bf4c764', 'ofcbsc:uai', 'UnifAI', 18, UnderlyingAsset['bsc:uai']),
  ofcBscToken('81a8f1cd-812f-47fc-a6be-d72a9e8988c6', 'ofcbsc:nila', 'MindWave', 18, UnderlyingAsset['bsc:nila']),
  ofcBscToken('fc5ac0a8-c1e7-45f4-9080-87b807d994d8', 'ofcbsc:xpin', 'XPIN Token', 18, UnderlyingAsset['bsc:xpin']),
  ofcBscToken('44df840e-a01e-478b-83b7-21adad4003f7', 'ofcbsc:gps', 'GoPlus Security', 18, UnderlyingAsset['bsc:gps']),
  ofcBscToken('cc71e087-4790-4f1d-b3d8-ecf92a1b02b2', 'ofcbsc:lab', 'LAB', 18, UnderlyingAsset['bsc:lab']),
  ofcBscToken('68f91158-d384-4ea3-adf8-0d7ab77ba203', 'ofcbsc:bdca', 'BitDCA', 18, UnderlyingAsset['bsc:bdca']),
  ofcBscToken('7826c6b7-5601-4868-b3cb-e4cb4dcfb4b7', 'ofcbsc:glidr', 'Glidr', 18, UnderlyingAsset['bsc:glidr']),
  ofcBscToken('3dc6978f-dbdc-4f41-9013-f2a0c91c425a', 'ofcbsc:cross', 'Cross', 18, UnderlyingAsset['bsc:cross']),
  ofcBscToken('47ea2dfd-f578-4f5f-a78a-608f0b65a920', 'ofcbsc:pm', 'PumpMeme', 18, UnderlyingAsset['bsc:pm']),
  ofcBscToken('4ca94ab4-46a7-4db4-ab83-e88a87e2057a', 'ofcbsc:bsb', 'Block Street', 18, UnderlyingAsset['bsc:bsb']),
  ofcBscToken('54b2b1b7-0121-4c27-9b17-919b1dec95a8', 'ofcbsc:lusd', 'Liquity USD', 18, UnderlyingAsset['bsc:lusd']),
  ofcBscToken('ecf737d7-3145-4410-971f-0c07d234e95d', 'ofcbsc:wkc', 'Wiki Cat', 18, UnderlyingAsset['bsc:wkc']),
  ofcBscToken('8370d021-71fd-4826-b906-10ea36eccd27', 'ofcbsc:aio', 'OLAXBT', 18, UnderlyingAsset['bsc:aio']),
  ofcBscToken(
    '041a99f2-fab2-4f6e-a1e2-11c31731dba9',
    'ofcbsc:collect',
    'Collect on Fanable',
    18,
    UnderlyingAsset['bsc:collect']
  ),
  ofcBscToken('f28034d9-42e5-4d84-a9ad-53ce9e38094d', 'ofcbsc:ain', 'Infinity Ground', 18, UnderlyingAsset['bsc:ain']),
  ofcBscToken('af9f32ac-fcc5-439c-80d8-a72983a8cbde', 'ofcbsc:b2', 'BSquared Network', 18, UnderlyingAsset['bsc:b2']),
  ofcBscToken(
    '05522e48-2d44-4340-b5ae-8a3846ca4d93',
    'ofcbsc:giggle',
    'Giggle Fund',
    18,
    UnderlyingAsset['bsc:giggle']
  ),
  ofcBscToken('4af433ba-d683-418c-9f12-b11d7d1e0eb7', 'ofcbsc:aleo', 'Aleo', 6, UnderlyingAsset['bsc:aleo']),
  ofcBscToken('a47f494d-154e-40cb-a186-b137e374b8f5', 'ofcbsc:lista', 'Lista DAO', 18, UnderlyingAsset['bsc:lista']),
  ofcBscToken('68f8eb46-9631-4403-afa8-f705d5f77a1c', 'ofcbsc:tpt', 'Token Pocket', 4, UnderlyingAsset['bsc:tpt']),
  ofcBscToken(
    'a460e874-f87f-4113-a1c4-15313782d9b7',
    'ofcbsc:gcb',
    'Global Commercial Business',
    18,
    UnderlyingAsset['bsc:gcb']
  ),
  ofcBscToken('eb41e9c2-0f3a-4f61-9367-0de6b41113d3', 'ofcbsc:xny', 'Codatta', 18, UnderlyingAsset['bsc:xny']),
  ofcBscToken('f662f91e-1878-43f6-8ef6-c642fe415c8a', 'ofcbsc:tac', 'TAC', 18, UnderlyingAsset['bsc:tac']),
  ofcBscToken('6c523408-88bc-4fbf-a6b5-3832c5f51750', 'ofcbsc:idol', 'MEET48 Token', 18, UnderlyingAsset['bsc:idol']),
  ofcBscToken('552288ad-cc0b-4201-8242-4f19dd209647', 'ofcbsc:bluai', 'Bluwhale AI', 18, UnderlyingAsset['bsc:bluai']),
  ofcBscToken('1fa7a800-c90d-431d-b483-55c636d1d5bf', 'ofcbsc:clo', 'Yei Finance', 18, UnderlyingAsset['bsc:clo']),
  ofcBscToken('5cc2a68e-e1ff-4dcd-9693-9765c82bbcae', 'ofcbsc:hajimi', '哈基米', 18, UnderlyingAsset['bsc:hajimi']),
  ofcBscToken('2f207694-49fe-4fd3-869d-a519d33b0c69', 'ofcbsc:bdx', 'Beldex', 9, UnderlyingAsset['bsc:bdx']),
  ofcBscToken(
    '39d49763-dba9-4bb8-a2e7-d3dbdfd2de03',
    'ofcbsc:spcxb',
    'SpaceX (Tokenized bStocks)',
    18,
    UnderlyingAsset['bsc:spcxb']
  ),
  ofcBscToken(
    '8a1f734d-63c2-45ee-a245-24f069870406',
    'ofcbsc:sndkb',
    'SanDisk (Tokenized bStocks)',
    18,
    UnderlyingAsset['bsc:sndkb']
  ),
  ofcBscToken(
    '4f979150-68b5-45f1-990f-10860976389d',
    'ofcbsc:bananas31',
    'Banana For Scale',
    18,
    UnderlyingAsset['bsc:bananas31']
  ),
  ofcBscToken('5edc712c-6d22-47c2-9f67-d46d41bcc311', 'ofcbsc:coai', 'ChainOpera AI', 18, UnderlyingAsset['bsc:coai']),
  ofcBscToken('b50fba92-d362-47d1-9a4f-c656b21c778d', 'ofcbsc:nes', 'Nesa', 18, UnderlyingAsset['bsc:nes']),
  ofcBscToken('2d43e6e0-997c-4f2b-bc9a-5f503abe3bc3', 'ofcbsc:mgo', 'Mango Network', 9, UnderlyingAsset['bsc:mgo']),
  ofcBscToken('04f00c0d-23d9-4a45-9805-e2b12ea8fa2a', 'ofcbsc:real', 'RealLink', 6, UnderlyingAsset['bsc:real']),
  // Ondo Tokens OFC (BSC Mainnet Ungated)
  ofcBscToken(
    'cf2b0030-bd09-427f-b645-e3c0e8ebf42d',
    'ofcbsc:baion',
    'iShares A.I. Innovation and Tech Active ETF',
    18,
    UnderlyingAsset['bsc:baion']
  ),
  ofcBscToken(
    '54d22918-4dd9-4f9d-9291-cf5907057270',
    'ofcbsc:bincon',
    'iShares Flexible Income Active ETF',
    18,
    UnderlyingAsset['bsc:bincon']
  ),
  ofcBscToken(
    '3caadb3e-f22d-4387-a236-359f80c54d67',
    'ofcbsc:blcron',
    'iShares Large Cap Core Active ETF',
    18,
    UnderlyingAsset['bsc:blcron']
  ),
  ofcBscToken(
    '3646da7b-e41e-4a3d-9f4f-e3b6e567e6ba',
    'ofcbsc:brlnon',
    'iShares Floating Rate Loan Active ETF',
    18,
    UnderlyingAsset['bsc:brlnon']
  ),
  ofcBscToken(
    '29e11915-508d-4fc9-8613-e4ffde0d2800',
    'ofcbsc:brtron',
    'iShares Total Return Active ETF',
    18,
    UnderlyingAsset['bsc:brtron']
  ),
  ofcBscToken(
    'b0e074f9-ce6d-4f91-8c64-05c3b8d3b372',
    'ofcbsc:cloaon',
    'iShares AAA CLO Active ETF',
    18,
    UnderlyingAsset['bsc:cloaon']
  ),
  ofcBscToken(
    '75619ef0-cd6b-4673-8a6c-63ba35b8fe94',
    'ofcbsc:coroon',
    'iShares International Country Rotation Active ETF',
    18,
    UnderlyingAsset['bsc:coroon']
  ),
  ofcBscToken(
    '4d840a61-e12f-4406-9830-7586d6b18cdb',
    'ofcbsc:dynfon',
    'iShares US Equity Factor Rotation Active ETF',
    18,
    UnderlyingAsset['bsc:dynfon']
  ),
  ofcBscToken(
    'd3d797f5-18bd-4453-8b7e-6d29a7e5da7c',
    'ofcbsc:euhyon',
    'iShares Euro High Yield Corporate Bond USD Hedged ETF',
    18,
    UnderlyingAsset['bsc:euhyon']
  ),
  ofcBscToken(
    'c5bdcd44-d440-4c2c-a6c6-aaa52170d39f',
    'ofcbsc:ggovon',
    'iShares Global Government Bond USD Hedged Active ETF',
    18,
    UnderlyingAsset['bsc:ggovon']
  ),
  ofcBscToken(
    '72030990-eb41-4d17-8d6b-27980b7d56e5',
    'ofcbsc:iauon',
    'iShares Gold Trust',
    18,
    UnderlyingAsset['bsc:iauon']
  ),
  ofcBscToken(
    'a0e2fa24-4576-4f44-a886-561c4b8ef4af',
    'ofcbsc:ibiton',
    'iShares Bitcoin Trust',
    18,
    UnderlyingAsset['bsc:ibiton']
  ),
  ofcBscToken(
    '81af8731-1317-487e-885d-6395ce8452dc',
    'ofcbsc:iefon',
    'iShares 7-10 Year Treasury Bond ETF',
    18,
    UnderlyingAsset['bsc:iefon']
  ),
  ofcBscToken('30108623-e9eb-48d7-ab69-3a4eabf6d658', 'ofcbsc:aaplon', 'Apple', 18, UnderlyingAsset['bsc:aaplon']),
  ofcBscToken('77e88cde-a5c7-4601-afc9-94c65967e15b', 'ofcbsc:amznon', 'Amazon', 18, UnderlyingAsset['bsc:amznon']),
  ofcBscToken(
    '6421c0b2-cb3f-409d-94c8-20a7e537f539',
    'ofcbsc:ethaon',
    'iShares Ethereum Trust',
    18,
    UnderlyingAsset['bsc:ethaon']
  ),
  ofcBscToken(
    '3cd40f04-6a21-4dae-a076-3bef2361310f',
    'ofcbsc:googlon',
    'Alphabet Class A',
    18,
    UnderlyingAsset['bsc:googlon']
  ),
  ofcBscToken(
    '03801ced-64a8-40e4-8f11-086754568aca',
    'ofcbsc:metaon',
    'Meta Platforms',
    18,
    UnderlyingAsset['bsc:metaon']
  ),
  ofcBscToken('257971c7-da8e-43e6-bdcb-27b9ac1b2aa2', 'ofcbsc:msfton', 'Microsoft', 18, UnderlyingAsset['bsc:msfton']),
  ofcBscToken('59dfa84a-f44d-4a59-a887-11d42e4e39af', 'ofcbsc:nvdaon', 'NVIDIA', 18, UnderlyingAsset['bsc:nvdaon']),
  ofcBscToken('b0accf23-1d75-4e9e-a8bc-a2a1b65acdd9', 'ofcbsc:tslaon', 'Tesla', 18, UnderlyingAsset['bsc:tslaon']),
  ofcBscToken(
    'bec187e2-6ba6-47e2-8e50-9a332263f8ac',
    'ofcbsc:aggon',
    'iShares Core US Aggregate Bond ETF',
    18,
    UnderlyingAsset['bsc:aggon']
  ),
  ofcBscToken(
    '3cd3a0ce-21ad-4fc5-9923-fc019c8dadde',
    'ofcbsc:alabon',
    'Astera Labs',
    18,
    UnderlyingAsset['bsc:alabon']
  ),
  ofcBscToken(
    'df03d9eb-ef66-4d19-afa9-3138412c45eb',
    'ofcbsc:amaton',
    'Applied Materials',
    18,
    UnderlyingAsset['bsc:amaton']
  ),
  ofcBscToken('236b7a54-725d-4fe6-9102-d7434248e535', 'ofcbsc:amdon', 'AMD', 18, UnderlyingAsset['bsc:amdon']),
  ofcBscToken(
    '997e77d1-dff6-493f-ac21-eb6d0fa6da47',
    'ofcbsc:aneton',
    'Arista Networks',
    18,
    UnderlyingAsset['bsc:aneton']
  ),
  ofcBscToken(
    'd22103c9-b03a-492d-b61f-e8ddf30dcb94',
    'ofcbsc:armon',
    'Arm Holdings plc',
    18,
    UnderlyingAsset['bsc:armon']
  ),
  ofcBscToken(
    'adf14936-a864-411a-a8b0-a801f322740a',
    'ofcbsc:asmlon',
    'ASML Holding NV',
    18,
    UnderlyingAsset['bsc:asmlon']
  ),
  ofcBscToken('ecd8330c-5731-4059-ae71-1f3a9cb63373', 'ofcbsc:avgoon', 'Broadcom', 18, UnderlyingAsset['bsc:avgoon']),
  ofcBscToken('f59b23ee-3b79-46a1-a029-1f1cd7a304b5', 'ofcbsc:beon', 'Bloom Energy', 18, UnderlyingAsset['bsc:beon']),
  ofcBscToken(
    '0615313d-0ab6-4a6c-8960-c59126c11fb5',
    'ofcbsc:botzon',
    'Global X Robotics & Artificial Intelligence ETF',
    18,
    UnderlyingAsset['bsc:botzon']
  ),
  ofcBscToken(
    'f3a9b164-d9e9-43d3-8683-5c5e6426b30c',
    'ofcbsc:brhyon',
    'iShares High Yield Active ETF',
    18,
    UnderlyingAsset['bsc:brhyon']
  ),
  ofcBscToken(
    '579c10a5-c8b0-4b54-9562-7736588929e1',
    'ofcbsc:cegon',
    'Constellation Energy',
    18,
    UnderlyingAsset['bsc:cegon']
  ),
  ofcBscToken('e67d4f05-6362-4adc-9232-21fb260eb92b', 'ofcbsc:cienon', 'Ciena', 18, UnderlyingAsset['bsc:cienon']),
  ofcBscToken(
    '9726bdaf-8021-4c8f-9542-54f11c2e792e',
    'ofcbsc:cifron',
    'Cipher Mining',
    18,
    UnderlyingAsset['bsc:cifron']
  ),
  ofcBscToken('a4a2141c-8ce5-4f9b-8572-0209c32c8089', 'ofcbsc:cohron', 'Coherent', 18, UnderlyingAsset['bsc:cohron']),
  ofcBscToken(
    'bc1830fa-4805-4e25-b506-e9a04397e0e6',
    'ofcbsc:crdoon',
    'Credo Technology Group Holding',
    18,
    UnderlyingAsset['bsc:crdoon']
  ),
  ofcBscToken('65defc6a-c85b-496f-98f1-80ba0568e283', 'ofcbsc:crwvon', 'CoreWeave', 18, UnderlyingAsset['bsc:crwvon']),
  ofcBscToken(
    '7b0100aa-1857-43b3-b321-860b797efe15',
    'ofcbsc:dellon',
    'Dell Technologies',
    18,
    UnderlyingAsset['bsc:dellon']
  ),
  ofcBscToken(
    '048fe558-afa5-4d71-b318-ff57c8de336f',
    'ofcbsc:dramon',
    'Roundhill Memory ETF',
    18,
    UnderlyingAsset['bsc:dramon']
  ),
  ofcBscToken(
    '5fdff5bf-3f0e-4948-92dc-a1d733f6cf28',
    'ofcbsc:dtcron',
    'Global X Data Center & Digital Infrastructure ETF',
    18,
    UnderlyingAsset['bsc:dtcron']
  ),
  ofcBscToken('63b22f77-3d10-4fd6-9b7f-58f32ef916e3', 'ofcbsc:etnon', 'Eaton', 18, UnderlyingAsset['bsc:etnon']),
  ofcBscToken('313f4f2f-c2ec-4b09-a5e3-aed9170b3278', 'ofcbsc:fnon', 'Fabrinet', 18, UnderlyingAsset['bsc:fnon']),
  ofcBscToken('a983293d-58f4-4791-9b7b-ab67c5cda1fa', 'ofcbsc:gevon', 'GE Vernova', 18, UnderlyingAsset['bsc:gevon']),
  ofcBscToken('e6ebf551-8bc1-4579-ba95-82d2c9261d39', 'ofcbsc:glwon', 'Corning', 18, UnderlyingAsset['bsc:glwon']),
  ofcBscToken(
    '2a91df02-e5ab-489a-a22b-2bed6d51e768',
    'ofcbsc:hygon',
    'iBoxx $ High Yield Corporate Bond ETF',
    18,
    UnderlyingAsset['bsc:hygon']
  ),
  ofcBscToken(
    'a38ade30-de2e-48d0-bc2b-8b0bb1f9d000',
    'ofcbsc:ialton',
    'iShares Systematic Alternatives Active ETF',
    18,
    UnderlyingAsset['bsc:ialton']
  ),
  ofcBscToken(
    '7afdb362-d5ef-41b7-8e87-f8243ed83610',
    'ofcbsc:igebon',
    'iShares Investment Grade Systematic Bond ETF',
    18,
    UnderlyingAsset['bsc:igebon']
  ),
  ofcBscToken(
    '554bff09-a777-4261-be8d-f9f2cef41c69',
    'ofcbsc:igvon',
    'iShares Expanded Tech-Software ETF',
    18,
    UnderlyingAsset['bsc:igvon']
  ),
  ofcBscToken(
    '8f0428dd-c377-42c5-92aa-b49fc628de34',
    'ofcbsc:inroon',
    'iShares US Industry Rotation Active ETF',
    18,
    UnderlyingAsset['bsc:inroon']
  ),
  ofcBscToken('fa5f7547-f0a9-474e-9b2d-7e44dda5eaee', 'ofcbsc:irenon', 'IREN', 18, UnderlyingAsset['bsc:irenon']),
  ofcBscToken('de1338d4-43f5-4e71-acd4-a5fcf0de19bb', 'ofcbsc:klacon', 'KLA', 18, UnderlyingAsset['bsc:klacon']),
  ofcBscToken(
    'dbd235c7-c041-4126-a6de-d760823531e8',
    'ofcbsc:lembon',
    'iShares J.P. Morgan EM Local Currency Bond ETF',
    18,
    UnderlyingAsset['bsc:lembon']
  ),
  ofcBscToken(
    'cebc1258-7c1c-4b22-a3e0-5c19971ce3d4',
    'ofcbsc:liteon',
    'Lumentum Holdings',
    18,
    UnderlyingAsset['bsc:liteon']
  ),
  ofcBscToken(
    '0ec77831-92eb-4b3c-bf8b-f83751d65ef2',
    'ofcbsc:lrcxon',
    'Lam Research',
    18,
    UnderlyingAsset['bsc:lrcxon']
  ),
  ofcBscToken(
    'f75ec1f0-5f25-4515-80a5-a17abdc05d64',
    'ofcbsc:mrvlon',
    'Marvell Technology',
    18,
    UnderlyingAsset['bsc:mrvlon']
  ),
  ofcBscToken(
    'cda4d762-db83-47e8-aa1b-a670e4fc1005',
    'ofcbsc:muon',
    'Micron Technology',
    18,
    UnderlyingAsset['bsc:muon']
  ),
  ofcBscToken(
    '17e56a11-08e0-448a-8641-436e49eafb30',
    'ofcbsc:nbison',
    'Nebius Group',
    18,
    UnderlyingAsset['bsc:nbison']
  ),
  ofcBscToken(
    'b70dd281-48d2-4c73-83b1-f5b009f07105',
    'ofcbsc:qltaon',
    'iShares Aaa - A Rated Corporate Bond ETF',
    18,
    UnderlyingAsset['bsc:qltaon']
  ),
  ofcBscToken(
    'cb192fb9-5903-4a56-bf30-ae7a738a1fb0',
    'ofcbsc:sataon',
    'Strive Preferred',
    18,
    UnderlyingAsset['bsc:sataon']
  ),
  ofcBscToken(
    '2ffa274a-63f4-41a2-8027-9c38b3bc3a9a',
    'ofcbsc:sgovon',
    'iShares 0-3 Month Treasury Bond ETF',
    18,
    UnderlyingAsset['bsc:sgovon']
  ),
  ofcBscToken(
    '051964b5-fa9f-4f8a-926f-c9cc4af8e277',
    'ofcbsc:smcion',
    'Super Micro Computer',
    18,
    UnderlyingAsset['bsc:smcion']
  ),
  ofcBscToken(
    'f4bc6fac-d3d7-41f7-873b-813d02f5d1d4',
    'ofcbsc:strcon',
    'Strategy Stretch Preferred',
    18,
    UnderlyingAsset['bsc:strcon']
  ),
  ofcBscToken(
    '23620d4c-ad46-498a-9cdc-1ce05bd55000',
    'ofcbsc:tsmon',
    'Taiwan Semiconductor Manufacturing',
    18,
    UnderlyingAsset['bsc:tsmon']
  ),
  ofcBscToken(
    '1ce989f2-ddeb-4366-bf66-b014d7995883',
    'ofcbsc:vnqon',
    'Vanguard Real Estate ETF',
    18,
    UnderlyingAsset['bsc:vnqon']
  ),
  ofcBscToken('1c036092-1927-492b-9f13-211d275e8e70', 'ofcbsc:vrton', 'Vertiv', 18, UnderlyingAsset['bsc:vrton']),
  ofcBscToken('184b544e-0705-493f-b96d-5a10ab5687d9', 'ofcbsc:vston', 'Vistra', 18, UnderlyingAsset['bsc:vston']),
  ofcBscToken(
    'a5aaa26a-5cae-468f-a4e1-c905728b3991',
    'ofcbsc:qyldon',
    'Global X NASDAQ 100 Covered Call ETF',
    18,
    UnderlyingAsset['bsc:qyldon']
  ),
  ofcBscToken(
    '9999e42d-4867-4576-9620-f2629a0e7356',
    'ofcbsc:xyldon',
    'Global X S&P 500 Covered Call ETF',
    18,
    UnderlyingAsset['bsc:xyldon']
  ),
  ofcBscToken(
    '0b4e0aed-5b8f-4013-aa83-ea444b602e19',
    'ofcbsc:jaaaon',
    'Janus Henderson AAA CLO ETF',
    18,
    UnderlyingAsset['bsc:jaaaon']
  ),
  // Ondo Test Tokens OFC (BSC Mainnet Gated) - hyphen-free symbols
  ofcBscToken(
    '9024c381-0fbf-44d8-8f99-cb1e14a2257a',
    'ofcbsc:tbaiontesting',
    'iShares A.I. Innovation and Tech Active ETF',
    18,
    UnderlyingAsset['bsc:tbaiontesting']
  ),
  ofcBscToken(
    '54cf5577-0f07-4795-bc6f-22b55990c7f4',
    'ofcbsc:tblcrontesting',
    'iShares Large Cap Core Active ETF',
    18,
    UnderlyingAsset['bsc:tblcrontesting']
  ),
  ofcBscToken(
    'd2cf7301-7578-41d3-ab02-61608c000569',
    'ofcbsc:tbrlnontesting',
    'iShares Floating Rate Loan Active ETF',
    18,
    UnderlyingAsset['bsc:tbrlnontesting']
  ),
  ofcBscToken(
    'ca9a0439-142d-48de-ba28-b6d1210bc06a',
    'ofcbsc:tbrtrontesting',
    'iShares Total Return Active ETF',
    18,
    UnderlyingAsset['bsc:tbrtrontesting']
  ),
  ofcBscToken(
    '4c5b3253-e8ce-4898-89b1-a0768a9bf342',
    'ofcbsc:tcloaontesting',
    'iShares AAA CLO Active ETF',
    18,
    UnderlyingAsset['bsc:tcloaontesting']
  ),
  ofcBscToken(
    '115ee1ce-55a5-43c7-8777-0efd14c806ba',
    'ofcbsc:tcoroontesting',
    'iShares International Country Rotation Active ETF',
    18,
    UnderlyingAsset['bsc:tcoroontesting']
  ),
  ofcBscToken(
    '48f47f1a-15c2-47d0-b89d-e9ff4242e2c0',
    'ofcbsc:tdynfontesting',
    'iShares US Equity Factor Rotation Active ETF',
    18,
    UnderlyingAsset['bsc:tdynfontesting']
  ),
  ofcBscToken(
    '1c999c32-1335-4350-a212-3377ee96c877',
    'ofcbsc:teuhyontesting',
    'iShares Euro High Yield Corporate Bond USD Hedged ETF',
    18,
    UnderlyingAsset['bsc:teuhyontesting']
  ),
  ofcBscToken(
    'c65a64d0-b28a-4a55-9336-004fb731b3a2',
    'ofcbsc:tggovontesting',
    'iShares Global Government Bond USD Hedged Active ETF',
    18,
    UnderlyingAsset['bsc:tggovontesting']
  ),
  ofcBscToken(
    '3c1b0c15-c802-4a41-a8f8-3285f1dec679',
    'ofcbsc:tiefontesting',
    'iShares 7-10 Year Treasury Bond ETF',
    18,
    UnderlyingAsset['bsc:tiefontesting']
  ),
  ofcBscToken(
    '17b359fe-ee35-4cf3-b875-c64c93090e72',
    'ofcbsc:taaplontesting',
    'Apple',
    18,
    UnderlyingAsset['bsc:taaplontesting']
  ),
  ofcBscToken(
    'b79afddd-dfa7-45e7-92ea-3b0078cececc',
    'ofcbsc:tamznontesting',
    'Amazon',
    18,
    UnderlyingAsset['bsc:tamznontesting']
  ),
  ofcBscToken(
    '0fccce2d-61c4-4e55-bf3f-de8eaad7bb9f',
    'ofcbsc:tethaontesting',
    'iShares Ethereum Trust',
    18,
    UnderlyingAsset['bsc:tethaontesting']
  ),
  ofcBscToken(
    'feac8a3d-da8c-4329-9160-cc2d7edb8ce1',
    'ofcbsc:tgooglontesting',
    'Alphabet Class A',
    18,
    UnderlyingAsset['bsc:tgooglontesting']
  ),
  ofcBscToken(
    '246ec86c-312e-4c91-830b-89868bb6eee0',
    'ofcbsc:tmetaontesting',
    'Meta Platforms',
    18,
    UnderlyingAsset['bsc:tmetaontesting']
  ),
  ofcBscToken(
    '9a57aaca-b279-42ed-b8ff-94c8833a28d1',
    'ofcbsc:tmsftontesting',
    'Microsoft',
    18,
    UnderlyingAsset['bsc:tmsftontesting']
  ),
  ofcBscToken(
    'eea32193-9f15-4d05-b008-bfe75b6268c7',
    'ofcbsc:tnvdaontesting',
    'NVIDIA',
    18,
    UnderlyingAsset['bsc:tnvdaontesting']
  ),
  ofcBscToken(
    'f2d86759-510b-409b-ae22-9cffb47328d6',
    'ofcbsc:ttslaontesting',
    'Tesla',
    18,
    UnderlyingAsset['bsc:ttslaontesting']
  ),
  ofcBscToken(
    '13dee16d-0ae4-48d5-bbee-c8413af569a2',
    'ofcbsc:taggontesting',
    'iShares Core US Aggregate Bond ETF',
    18,
    UnderlyingAsset['bsc:taggontesting']
  ),
  ofcBscToken(
    'c02c7ff2-2c31-4496-9668-8d642357d567',
    'ofcbsc:talabontesting',
    'Astera Labs',
    18,
    UnderlyingAsset['bsc:talabontesting']
  ),
  ofcBscToken(
    '96eaa6e2-6183-4904-9f13-de20c5bb6d4e',
    'ofcbsc:tamatontesting',
    'Applied Materials',
    18,
    UnderlyingAsset['bsc:tamatontesting']
  ),
  ofcBscToken(
    'e3731a02-b5d5-46f9-9c36-f0d7d16e4a2d',
    'ofcbsc:tamdontesting',
    'AMD',
    18,
    UnderlyingAsset['bsc:tamdontesting']
  ),
  ofcBscToken(
    '91f9c64c-06e8-4cfb-882e-53f980426b92',
    'ofcbsc:tanetontesting',
    'Arista Networks',
    18,
    UnderlyingAsset['bsc:tanetontesting']
  ),
  ofcBscToken(
    'c44cc50d-9abf-4a52-86a5-7984cb1820b9',
    'ofcbsc:tarmontesting',
    'Arm Holdings plc',
    18,
    UnderlyingAsset['bsc:tarmontesting']
  ),
  ofcBscToken(
    '2b393bcb-0f45-47ad-9555-d27b6447fbe9',
    'ofcbsc:tasmlontesting',
    'ASML Holding NV',
    18,
    UnderlyingAsset['bsc:tasmlontesting']
  ),
  ofcBscToken(
    '4f0141dc-ec80-4bfc-bf21-d8d6aa24ac1e',
    'ofcbsc:tavgoontesting',
    'Broadcom',
    18,
    UnderlyingAsset['bsc:tavgoontesting']
  ),
  ofcBscToken(
    'b38210aa-4b11-47ae-aa32-232821c19df1',
    'ofcbsc:tbeontesting',
    'Bloom Energy',
    18,
    UnderlyingAsset['bsc:tbeontesting']
  ),
  ofcBscToken(
    '2a3cb91c-69ea-4685-a9d8-7c58ae060615',
    'ofcbsc:tbotzontesting',
    'Global X Robotics & Artificial Intelligence ETF',
    18,
    UnderlyingAsset['bsc:tbotzontesting']
  ),
  ofcBscToken(
    'a8cb6505-536a-4a9b-85d9-4cb313514913',
    'ofcbsc:tbrhyontesting',
    'iShares High Yield Active ETF',
    18,
    UnderlyingAsset['bsc:tbrhyontesting']
  ),
  ofcBscToken(
    '16fd8a43-9bd3-4c9d-8486-9cd01a06c3d1',
    'ofcbsc:tcegontesting',
    'Constellation Energy',
    18,
    UnderlyingAsset['bsc:tcegontesting']
  ),
  ofcBscToken(
    'e91310c9-6e3e-4098-a047-1e4d808179f1',
    'ofcbsc:tcienontesting',
    'Ciena',
    18,
    UnderlyingAsset['bsc:tcienontesting']
  ),
  ofcBscToken(
    'c917abca-a9df-484c-9be6-22e8286a8e6c',
    'ofcbsc:tcifrontesting',
    'Cipher Mining',
    18,
    UnderlyingAsset['bsc:tcifrontesting']
  ),
  ofcBscToken(
    '4965be7a-56a2-4e08-9f34-f748661f6bd9',
    'ofcbsc:tcohrontesting',
    'Coherent',
    18,
    UnderlyingAsset['bsc:tcohrontesting']
  ),
  ofcBscToken(
    '17c637f9-3b2b-4b3f-beca-f5ed94fcd6a8',
    'ofcbsc:tcrdoontesting',
    'Credo Technology Group Holding',
    18,
    UnderlyingAsset['bsc:tcrdoontesting']
  ),
  ofcBscToken(
    'd61e4791-c66a-4955-a415-70a9863f0902',
    'ofcbsc:tcrwvontesting',
    'CoreWeave',
    18,
    UnderlyingAsset['bsc:tcrwvontesting']
  ),
  ofcBscToken(
    '08b83d25-abb9-4eb1-95eb-2f415c50ea2b',
    'ofcbsc:tdellontesting',
    'Dell Technologies',
    18,
    UnderlyingAsset['bsc:tdellontesting']
  ),
  ofcBscToken(
    '0d8fdfb8-1922-444c-b415-58d16ef1cb07',
    'ofcbsc:tdramontesting',
    'Roundhill Memory ETF',
    18,
    UnderlyingAsset['bsc:tdramontesting']
  ),
  ofcBscToken(
    '1f2de85c-c174-43d6-9d4a-6533583d05b6',
    'ofcbsc:tdtcrontesting',
    'Global X Data Center & Digital Infrastructure ETF',
    18,
    UnderlyingAsset['bsc:tdtcrontesting']
  ),
  ofcBscToken(
    'bfb2ec1c-e0a1-49a9-9c05-28a8500d8f76',
    'ofcbsc:tetnontesting',
    'Eaton',
    18,
    UnderlyingAsset['bsc:tetnontesting']
  ),
  ofcBscToken(
    'd0cd473b-671e-49d3-b282-acaa946ca9bf',
    'ofcbsc:tfnontesting',
    'Fabrinet',
    18,
    UnderlyingAsset['bsc:tfnontesting']
  ),
  ofcBscToken(
    'faa60e29-837f-4f94-a633-546b79e8a01d',
    'ofcbsc:tgevontesting',
    'GE Vernova',
    18,
    UnderlyingAsset['bsc:tgevontesting']
  ),
  ofcBscToken(
    '8dbbdd35-a8bc-4382-9186-2d6bd2e1d53e',
    'ofcbsc:tglwontesting',
    'Corning',
    18,
    UnderlyingAsset['bsc:tglwontesting']
  ),
  ofcBscToken(
    '5ecaaaa8-df90-447a-8166-c36992de74fa',
    'ofcbsc:thygontesting',
    'iBoxx $ High Yield Corporate Bond ETF',
    18,
    UnderlyingAsset['bsc:thygontesting']
  ),
  ofcBscToken(
    'bdfdfee4-9b94-41e9-8d28-57830424d2da',
    'ofcbsc:tialtontesting',
    'iShares Systematic Alternatives Active ETF',
    18,
    UnderlyingAsset['bsc:tialtontesting']
  ),
  ofcBscToken(
    '086e1f34-3454-49ab-acca-fdf372754e80',
    'ofcbsc:tigebontesting',
    'iShares Investment Grade Systematic Bond ETF',
    18,
    UnderlyingAsset['bsc:tigebontesting']
  ),
  ofcBscToken(
    '3936cdd5-b556-4efd-8df3-24de80e82e03',
    'ofcbsc:tigvontesting',
    'iShares Expanded Tech-Software ETF',
    18,
    UnderlyingAsset['bsc:tigvontesting']
  ),
  ofcBscToken(
    'a00bd428-b539-4c7e-9bd4-edd1a4dad056',
    'ofcbsc:tinroontesting',
    'iShares US Industry Rotation Active ETF',
    18,
    UnderlyingAsset['bsc:tinroontesting']
  ),
  ofcBscToken(
    '960a91d1-7d58-4a3e-81e0-ba05c3a2b41b',
    'ofcbsc:tirenontesting',
    'IREN',
    18,
    UnderlyingAsset['bsc:tirenontesting']
  ),
  ofcBscToken(
    '2262c6e0-3357-402f-a9c6-ef68a8b77487',
    'ofcbsc:tklacontesting',
    'KLA',
    18,
    UnderlyingAsset['bsc:tklacontesting']
  ),
  ofcBscToken(
    'd52a07a9-04f7-4320-bdb4-b37fc69cc8d9',
    'ofcbsc:tlembontesting',
    'iShares J.P. Morgan EM Local Currency Bond ETF',
    18,
    UnderlyingAsset['bsc:tlembontesting']
  ),
  ofcBscToken(
    '8d78a830-117a-42ff-ba1c-9f086bc5ffec',
    'ofcbsc:tliteontesting',
    'Lumentum Holdings',
    18,
    UnderlyingAsset['bsc:tliteontesting']
  ),
  ofcBscToken(
    'e1aec8cf-946b-4e1a-906e-f46fedd79a61',
    'ofcbsc:tlrcxontesting',
    'Lam Research',
    18,
    UnderlyingAsset['bsc:tlrcxontesting']
  ),
  ofcBscToken(
    '925cf1d5-de3b-488c-87f6-993402c03214',
    'ofcbsc:tmrvlontesting',
    'Marvell Technology',
    18,
    UnderlyingAsset['bsc:tmrvlontesting']
  ),
  ofcBscToken(
    '55d75bc8-c8be-486d-ba38-58f7d3a9436c',
    'ofcbsc:tmuontesting',
    'Micron Technology',
    18,
    UnderlyingAsset['bsc:tmuontesting']
  ),
  ofcBscToken(
    'bc379e60-1611-47d6-b303-fff2f36415f5',
    'ofcbsc:tnbisontesting',
    'Nebius Group',
    18,
    UnderlyingAsset['bsc:tnbisontesting']
  ),
  ofcBscToken(
    '911c1d6c-8563-40f3-aaa6-a3a9109efbc5',
    'ofcbsc:tqltaontesting',
    'iShares Aaa - A Rated Corporate Bond ETF',
    18,
    UnderlyingAsset['bsc:tqltaontesting']
  ),
  ofcBscToken(
    '9fe16d73-400e-46aa-b00d-efadabda6422',
    'ofcbsc:tsataontesting',
    'Strive Preferred',
    18,
    UnderlyingAsset['bsc:tsataontesting']
  ),
  ofcBscToken(
    'f4dd50a6-26c2-4790-a0a4-b6c43675e97e',
    'ofcbsc:tsgovontesting',
    'iShares 0-3 Month Treasury Bond ETF',
    18,
    UnderlyingAsset['bsc:tsgovontesting']
  ),
  ofcBscToken(
    '1208b1dd-d671-4826-83d7-8a3ae023a3fa',
    'ofcbsc:tsmciontesting',
    'Super Micro Computer',
    18,
    UnderlyingAsset['bsc:tsmciontesting']
  ),
  ofcBscToken(
    '2e14ecc0-03c3-48ba-b588-75df01f39736',
    'ofcbsc:tstrcontesting',
    'Strategy Stretch Preferred',
    18,
    UnderlyingAsset['bsc:tstrcontesting']
  ),
  ofcBscToken(
    '787f7e8b-f202-440b-b579-c4fcf6fa0dde',
    'ofcbsc:ttsmontesting',
    'Taiwan Semiconductor Manufacturing',
    18,
    UnderlyingAsset['bsc:ttsmontesting']
  ),
  ofcBscToken(
    '1fb79c07-e772-4260-b86e-58683fccda57',
    'ofcbsc:tvnqontesting',
    'Vanguard Real Estate ETF',
    18,
    UnderlyingAsset['bsc:tvnqontesting']
  ),
  ofcBscToken(
    '5b6899c8-d214-42a2-b38e-9b890c9b5d13',
    'ofcbsc:tvrtontesting',
    'Vertiv',
    18,
    UnderlyingAsset['bsc:tvrtontesting']
  ),
  ofcBscToken(
    '28e1e26a-9bd7-4365-bbb2-71655db8abc1',
    'ofcbsc:tvstontesting',
    'Vistra',
    18,
    UnderlyingAsset['bsc:tvstontesting']
  ),
  ofcBscToken(
    '51c99219-cdbe-4a47-bde7-6b69af5443ea',
    'ofcbsc:tqyldontesting',
    'Global X NASDAQ 100 Covered Call ETF',
    18,
    UnderlyingAsset['bsc:tqyldontesting']
  ),
  ofcBscToken(
    '3a0967dc-a4ce-4cc0-b255-19a0ff1b2ab9',
    'ofcbsc:txyldontesting',
    'Global X S&P 500 Covered Call ETF',
    18,
    UnderlyingAsset['bsc:txyldontesting']
  ),
  ofcBscToken(
    '244eee40-ff71-4aa4-aa7b-e3460aacb73b',
    'ofcbsc:tjaaaontesting',
    'Janus Henderson AAA CLO ETF',
    18,
    UnderlyingAsset['bsc:tjaaaontesting']
  ),
  // Ondo Test Tokens OFC (BSC)
  ofcBscToken(
    '389e7bc3-fb66-4660-a2e9-ae2082ed42df',
    'ofcbsc:t-bincon',
    't-BINCon',
    18,
    UnderlyingAsset['bsc:t-bincon']
  ),
  ofcBscToken('02f28844-b269-41c7-a9b6-af4a50287f2a', 'ofcbsc:t-iauon', 't-IAUon', 18, UnderlyingAsset['bsc:t-iauon']),
  ofcBscToken(
    'dc4e019d-d836-47b9-ab1a-3d189da9dfca',
    'ofcbsc:t-iemgon',
    't-IEMGon',
    18,
    UnderlyingAsset['bsc:t-iemgon']
  ),
  ofcBscToken(
    'ee2e49ce-8655-46bd-857d-e2dc4922f368',
    'ofcbsc:t-ibiton',
    't-IBITon',
    18,
    UnderlyingAsset['bsc:t-ibiton']
  ),
  ofcBscToken('414e67d8-5449-477d-b3d4-df50ca543bf3', 'ofcbsc:t-ivvon', 't-IVVon', 18, UnderlyingAsset['bsc:t-ivvon']),
  // New Arbitrum OFC token
  ofcArbethErc20(
    'd58490c0-07d2-4642-8af7-efa2453392e9',
    'ofcarbeth:next',
    'Everclear',
    18,
    UnderlyingAsset['arbeth:next']
  ),
  ofcArbethErc20('fc837e28-5de8-4685-a04f-8eff25e956ff', 'ofcarbeth:mxnb', 'MXNB', 6, UnderlyingAsset['arbeth:mxnb']),
  ofcArbethErc20(
    'db174d8d-b074-4682-ad77-bb42d0a1f768',
    'ofcarbeth:week',
    'WEEK_DEFI',
    18,
    UnderlyingAsset['arbeth:week']
  ),
  ofcArbethErc20(
    '059358fd-2bc6-441f-a7a8-882eea02b587',
    'ofcarbeth:obt',
    'Orbiter Finance',
    18,
    UnderlyingAsset['arbeth:obt']
  ),
  ofcArbethErc20(
    '6181ebd7-e456-4b6c-94b9-5e3381fe36fe',
    'ofcarbeth:magic',
    'Treasure',
    18,
    UnderlyingAsset['arbeth:magic']
  ),
  // CECHO-1941 batch tokens
  ofcArbethErc20('5e6e4eb5-adb5-418a-b32d-8c66c47cf9cb', 'ofcarbeth:rain', 'Rain', 18, UnderlyingAsset['arbeth:rain']),
  ofcArbethErc20(
    'd9e3b2d5-1036-4d69-8cdd-7717e2823862',
    'ofcarbeth:mlk',
    'MiL.k Alliance',
    8,
    UnderlyingAsset['arbeth:mlk']
  ),
  ofcArbethErc20('efdcda4e-74aa-4bc6-9f62-4381449a6a43', 'ofcarbeth:usdg', 'USDG', 6, UnderlyingAsset['arbeth:usdg']),
  // New SOL OFC tokens
  ofcsolToken(
    '68a1c4e8-9a22-4177-9fae-d0356f245a85',
    'ofcsol:agri',
    'AgriDex',
    6,
    UnderlyingAsset['sol:agri'],
    SOL_TOKEN_FEATURES
  ),
  ofcsolToken('0ce490e5-fba4-4f50-b059-598c151482f0', 'ofcsol:prcl', 'Parcl', 6, UnderlyingAsset['sol:prcl']),
  ofcsolToken('ddba6928-8700-4435-8970-0e75acae7025', 'ofcsol:asp', 'Aspecta', 9, UnderlyingAsset['sol:asp']),
  ofcsolToken('a8792c55-b90c-427b-97c8-3793f538b35d', 'ofcsol:skr', 'Seeker', 6, UnderlyingAsset['sol:skr']),
  ofcsolToken(
    '2cb0b222-eeae-441b-9546-698a87c509e0',
    'ofcsol:pengu',
    'Pudgy Penguins',
    6,
    UnderlyingAsset['sol:pengu']
  ),
  ofcsolToken('c2d3e4f5-6a7b-4c8d-90e1-af3a4b5c6d7e', 'ofcsol:meta', 'MetaDAO', 6, UnderlyingAsset['sol:meta']),
  ofcsolToken('d3e4f5a6-7b8c-4d9e-81f2-3a4b5c6d7e8f', 'ofcsol:portals', 'Portals', 9, UnderlyingAsset['sol:portals']),
  ofcsolToken('b26ae13f-cc3b-43d9-8c04-a0a2b1fa63bc', 'ofcsol:bmt', 'Bubblemaps', 9, UnderlyingAsset['sol:bmt']),
  ofcsolToken('758f0872-89bf-4e11-a11f-155b408ca2bf', 'ofcsol:huma', 'Huma Finance', 6, UnderlyingAsset['sol:huma']),
  // New WisdomTree SOL OFC tokens
  ofcsolToken(
    '6e7085c2-d21f-4033-a088-3cd786ce8e3f',
    'ofcsol:crdt',
    'WisdomTree Private Credit and Alternative Income Digital Fund',
    9,
    UnderlyingAsset['sol:crdt']
  ),
  ofcsolToken(
    '9bc0a2e0-5b15-43d7-ae80-72e8827f4731',
    'ofcsol:epxc',
    'WisdomTree Equity Premium Income Digital Fund',
    9,
    UnderlyingAsset['sol:epxc']
  ),
  ofcsolToken(
    '900978ce-2da0-41a4-9ed3-367ffede1804',
    'ofcsol:eqtyx',
    'WisdomTree Siegel Global Equity Digital Fund',
    9,
    UnderlyingAsset['sol:eqtyx']
  ),
  ofcsolToken(
    '88613b29-129e-4976-8581-91298f0cf16d',
    'ofcsol:flttx',
    'WisdomTree Floating Rate Treasury Digital Fund',
    9,
    UnderlyingAsset['sol:flttx']
  ),
  ofcsolToken(
    'c96e2ba6-1bb7-4ab1-aafb-b1bd81cb169c',
    'ofcsol:lngvx',
    'WisdomTree Siegel Longevity Digital Fund',
    9,
    UnderlyingAsset['sol:lngvx']
  ),
  ofcsolToken(
    'f9704b9c-15b9-40a3-a60d-0c14457ed7f6',
    'ofcsol:modrx',
    'WisdomTree Siegel Moderate Digital Fund',
    9,
    UnderlyingAsset['sol:modrx']
  ),
  ofcsolToken(
    'ac5247ac-b9ad-4996-bcf5-2f22543f2638',
    'ofcsol:spxux',
    'WisdomTree 500 Digital Fund',
    9,
    UnderlyingAsset['sol:spxux']
  ),
  ofcsolToken(
    '01818239-50ac-4349-b7ff-ad010ee039cc',
    'ofcsol:techx',
    'WisdomTree Technology & Innovation 100 Digital Fund',
    9,
    UnderlyingAsset['sol:techx']
  ),
  ofcsolToken(
    '640fadb2-e5e5-477a-b51d-cb551a2738de',
    'ofcsol:tipsx',
    'WisdomTree TIPS Digital Fund',
    9,
    UnderlyingAsset['sol:tipsx']
  ),
  ofcsolToken(
    '0b4ae2c1-3ba6-47ce-92ee-bdfaa3c8d1ad',
    'ofcsol:wtgxx',
    'WisdomTree Government Money Market Digital Fund',
    9,
    UnderlyingAsset['sol:wtgxx']
  ),
  ofcsolToken(
    'cf2cfda1-4ff0-441e-87c5-1d0fb1fdcb20',
    'ofcsol:wtlgx',
    'WisdomTree Long Term Treasury Digital Fund',
    9,
    UnderlyingAsset['sol:wtlgx']
  ),
  ofcsolToken(
    'bc89ce03-0443-47b9-af9f-17b16ae1bfb3',
    'ofcsol:wtstx',
    'WisdomTree 7-10 Year Treasury Digital Fund',
    9,
    UnderlyingAsset['sol:wtstx']
  ),
  ofcsolToken(
    '4cc36901-5152-4909-ac41-033a867e07b5',
    'ofcsol:wttsx',
    'WisdomTree 3-7 Year Treasury Digital Fund',
    9,
    UnderlyingAsset['sol:wttsx']
  ),
  ofcsolToken(
    '01f235c4-e5ba-4936-83cc-067f1b21d490',
    'ofcsol:wtsix',
    'WisdomTree Short-Duration Income Digital Fund',
    9,
    UnderlyingAsset['sol:wtsix']
  ),
  ofcsolToken(
    '4c4fe20e-7072-4804-8e33-096b1f54eff4',
    'ofcsol:wtsyx',
    'WisdomTree Short-Term Treasury Digital Fund',
    9,
    UnderlyingAsset['sol:wtsyx']
  ),
  ofcsolToken('01ab937c-6b7e-49f3-b2c5-d261955cd561', 'ofcsol:msol', 'Marinade Staked SOL', 9, UnderlyingAsset.MSOL),
  ofcsolToken(
    '981118ae-c81a-4582-8f19-b0998bb1eec1',
    'ofcsol:tusdc',
    'Testing Ondo USDC',
    6,
    UnderlyingAsset['sol:tusdc']
  ),
  ofcsolToken('4c928099-4b07-457a-944e-58ed464418de', 'ofcsol:slx', 'Solstice', 6, UnderlyingAsset['sol:slx']),
  ofcsolToken('8ff32b48-1bab-4769-b239-d34afbb74a89', 'ofcsol:ab1', 'Animoca', 0, UnderlyingAsset['sol:ab1']),
  // CECHO-1893 batch 0803 tokens
  ofcsolToken(
    '0f1801dc-befd-46af-b57c-80437406c6d2',
    'ofcsol:bliquid',
    'BNY Dreyfus On-Chain Liquidity Fund',
    2,
    UnderlyingAsset['sol:bliquid']
  ),
  // CECHO-1969 batch 0818 tokens
  ofcsolToken(
    '79882838-b836-451a-b3f7-cb50dfb01cc2',
    'ofcsol:audm',
    'Macropod Stablecoin',
    6,
    UnderlyingAsset['sol:audm']
  ),
  // New Canton OFC tokens
  ofcCantonToken(
    '02ab6bd2-83e6-46fc-bfd7-93b8be125648',
    'ofccanton:usdcx',
    'USDCx (Canton)',
    10,
    UnderlyingAsset['canton:usdcx']
  ),
  ofcCantonToken(
    '9321cbcd-4bcd-41bf-b03f-402152ca755a',
    'ofccanton:cbtc',
    'CBTC (Canton)',
    10,
    UnderlyingAsset['canton:cbtc']
  ),
  ofcCantonToken(
    '6630d2c7-f691-4780-bc39-b6370143841b',
    'ofccanton:usdxlr',
    'USDXLR (Canton)',
    10,
    UnderlyingAsset['canton:usdxlr']
  ),
  ofcCantonToken(
    '8e27bc41-cf30-442a-94ab-bf8b626b9ac9',
    'ofccanton:sbc',
    'Stable Coin',
    10,
    UnderlyingAsset['canton:sbc']
  ),
  ofcCantonToken(
    '8259e506-32fe-4a72-b2c6-14a7ef47d7fa',
    'ofccanton:ibenji',
    'iBENJI',
    10,
    UnderlyingAsset['canton:ibenji']
  ),
  ofcCantonToken(
    '8b1dcf20-aa1f-4348-a4c0-e0df61e45b42', // CECHO-2732
    'ofccanton:beth',
    'BitSafe Ethereum',
    10,
    UnderlyingAsset['canton:beth']
  ),
  ofcCantonToken(
    'e01c1955-98ae-445e-9858-765dce7a6d20', // CECHO-2732
    'ofccanton:usty',
    'US Treasury Bill',
    10,
    UnderlyingAsset['canton:usty']
  ),
  ofcCantonToken(
    '4f1e118b-afc3-4c32-af2a-acc81be89442', // CECHO-2732
    'ofccanton:exau',
    'Ember Gold',
    10,
    UnderlyingAsset['canton:exau']
  ),
  ofcCantonToken(
    '154d2cca-4970-4445-aac7-58b995ff4f9e', // CECHO-2732
    'ofccanton:exag',
    'Ember Silver',
    10,
    UnderlyingAsset['canton:exag']
  ),
  ofcCantonToken(
    '784c76fb-59c6-4826-b72e-20e996a35739',
    'ofccanton:ceth',
    'Canton Ethereum',
    10,
    UnderlyingAsset['canton:ceth']
  ),
  ofcCantonToken(
    '092883f7-c65d-446d-8a92-ad25c39e6e93',
    'ofccanton:usd1',
    'USD1',
    10,
    UnderlyingAsset['canton:usd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcCantonToken(
    '83066d8d-7be7-4385-a969-0c79e5d24451',
    'ofccanton:sofid',
    'SoFiUSD',
    10,
    UnderlyingAsset['canton:sofid'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  // CECHO-1893 batch 0803 tokens
  ofcCantonToken(
    '010e9b79-ec36-406f-b933-e973d81cf3cf',
    'ofccanton:usdm1',
    'USDM1',
    10,
    UnderlyingAsset['canton:usdm1']
  ),
  tofcCantonToken(
    'd7297535-c1d4-429d-b3c5-d36351b110e5',
    'ofctcanton:testcoin1',
    'Test Coin 1',
    10,
    UnderlyingAsset['tcanton:testcoin1']
  ),
  tofcCantonToken(
    '991e1f7b-7efb-4d0c-83da-4ce3f5466a8b',
    'ofctcanton:testtoken',
    'Test Token',
    10,
    UnderlyingAsset['tcanton:testtoken']
  ),
  tofcCantonToken(
    '621027de-7161-41ec-a5cc-72fbf16cf275',
    'ofctcanton:stgusd1',
    'Test USD1 Token',
    10,
    UnderlyingAsset['tcanton:stgusd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcCantonToken(
    '9845adf4-b638-4a4e-be1d-b6d6c7a22fae',
    'ofctcanton:usd1',
    'Test USD1 Token',
    10,
    UnderlyingAsset['tcanton:usd1'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcCantonToken(
    '02fdcbf4-c1d9-4783-a0f6-b877bec8460a',
    'ofctcanton:stgsofid',
    'Test SoFiUSD',
    10,
    UnderlyingAsset['tcanton:stgsofid'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  tofcCantonToken(
    'e3211c0c-b576-4194-a3f3-0936cc835783',
    'ofctcanton:sofid',
    'Test SoFiUSD',
    10,
    UnderlyingAsset['tcanton:sofid'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  // New SUI OFC token
  ofcSuiToken('1e01eb3d-2573-4662-aa5e-4c390e4a9b38', 'ofcsui:dmc', 'DeLorean', 9, UnderlyingAsset['sui:dmc']),
  ofcSuiToken('e4f5a6b7-8c9d-4eaf-82a3-4b5c6d7e8f9a', 'ofcsui:mmt', 'Momentum', 9, UnderlyingAsset['sui:mmt']),
  ofcSuiToken('3feb51ae-9625-427a-badb-acd57d3d72f5', 'ofcsui:usdsui', 'Sui Dollar', 6, UnderlyingAsset['sui:usdsui']),
  ofcSuiToken('1d6bb15c-6f71-47e2-a42c-1bc138c3c3b4', 'ofcsui:blue', 'Bluefin', 9, UnderlyingAsset['sui:blue']),
  ofcSuiToken(
    'd9b1069e-3de7-44f0-822c-9c3dd116d26b',
    'ofcsui:haedal',
    'Haedal Protocol',
    9,
    UnderlyingAsset['sui:haedal']
  ),
  ofcSuiToken('b200b9c1-b8a6-4b91-adf6-14870e18bdca', 'ofcsui:suins', 'SuiNS', 6, UnderlyingAsset['sui:suins']),
  ofcSuiToken(
    'a60bdef5-3137-4e1e-9c15-573449984afb',
    'ofcsui:fdusd',
    'First Digital USD',
    6,
    UnderlyingAsset['sui:fdusd']
  ),
  ofcSuiToken('8095c9b6-d0d0-4817-9ec8-0592ee3417c7', 'ofcsui:usdc', 'USDC', 6, UnderlyingAsset['sui:usdc']),
  tofcSuiToken(
    '23ec86e0-c0b8-4d69-819b-8e29f9becdb9',
    'ofctsui:usdc',
    'Test USDC',
    6,
    UnderlyingAsset['tsui:usdc'],
    undefined,
    [CoinFeature.STABLECOIN]
  ),
  ofcSuiToken('924f76d4-783f-4dbe-9471-863ff3de45e2', 'ofcsui:wusdc', 'Wormhole USDC', 6, UnderlyingAsset['sui:wusdc']),
  ofcSuiToken('102bc501-37a0-4cd8-8e50-2ffc321a7ffd', 'ofcsui:afsui', 'afSUI', 9, UnderlyingAsset['sui:afsui']),
  ofcSuiToken('7937e0da-1ffc-4cf2-92d2-7a56c3426911', 'ofcsui:sca', 'Scallop', 9, UnderlyingAsset['sui:sca']),
  ofcSuiToken('93a35364-cbf2-4384-9043-1174a9d07086', 'ofcsui:times', 'Darktimes', 5, UnderlyingAsset['sui:times']),
  ofcSuiToken('f9713028-9098-4ae2-ba43-d446affe07ac', 'ofcsui:fud', 'Fud', 5, UnderlyingAsset['sui:fud']),
  ofcSuiToken('6eafdfb4-c04c-400c-9f40-2cb82ef07a2b', 'ofcsui:navx', 'navx', 9, UnderlyingAsset['sui:navx']),
  ofcSuiToken('386196e1-96e5-4a78-aa41-4527a4666141', 'ofcsui:send', 'Suilend', 6, UnderlyingAsset['sui:send']),
  ofcSuiToken('bde67316-0598-43ed-9cdd-09b9228878fd', 'ofcsui:cetus', 'Cetus', 9, UnderlyingAsset['sui:cetus']),
  ofcSuiToken('251e867d-e498-4df0-9593-287f2f1c4d7f', 'ofcsui:wal', 'Walrus', 9, UnderlyingAsset['sui:wal']),
  ofcSuiToken('e3682f3a-8ca6-4aad-b39b-908b2ad715f2', 'ofcsui:xmn', 'xMoney', 6, UnderlyingAsset['sui:xmn']),
  ofcSuiToken('20ccfd7a-00e6-4652-9f2c-2e2a1012db0b', 'ofcsui:xaum', 'Matrixdock Gold', 9, UnderlyingAsset['sui:xaum']),
  ofcSuiToken('046f2d3e-2863-4d7b-8d57-ef26c1dedd32', 'ofcsui:alkimi', 'Alkimi', 9, UnderlyingAsset['sui:alkimi']),
  ofcSuiToken('0b803715-e160-4cf0-922c-aa1f20d0b664', 'ofcsui:hbtc', 'Hashi BTC', 8, UnderlyingAsset['sui:hbtc']),
  ofc('e54716f3-3df2-4e34-8094-9989a2843979', 'ofctempo', 'Tempo', 6, UnderlyingAsset.TEMPO, CoinKind.CRYPTO),
  tofc('1e3bf3f1-0ab3-4cb8-b002-1557d871a7c0', 'ofcttempo', 'Testnet Tempo', 6, UnderlyingAsset.TEMPO, CoinKind.CRYPTO),
  // Tempo mainnet OFC tokens
  ofcTempoToken(
    '61cbeade-67a7-4f18-b60d-bca7bf66d97e',
    'ofctempo:pathusd',
    'pathUSD',
    6,
    UnderlyingAsset['tempo:pathusd']
  ),
  ofcTempoToken('c9a90ee0-6546-413c-9cbe-94fdc14985c5', 'ofctempo:usdc', 'USDC', 6, UnderlyingAsset['tempo:usdc']),
  ofcTempoToken('05ac1283-5e72-4cba-8b0f-38cbd23a25c6', 'ofctempo:usd1', 'USD1', 6, UnderlyingAsset['tempo:usd1']),
  ofcTempoToken('11894b40-38da-4c52-80c3-a824bb452e69', 'ofctempo:gousd', 'goUSD', 6, UnderlyingAsset['tempo:gousd']),
  ofcTempoToken('554f9084-4ac8-466a-8675-3de33ffd47d7', 'ofctempo:usdt0', 'USDT0', 6, UnderlyingAsset['tempo:usdt0']),
  ofcTempoToken(
    '4bc4f843-b9b0-41b5-a06b-9d5712d0a94f',
    'ofctempo:cbbtc',
    'Coinbase Wrapped BTC',
    6,
    UnderlyingAsset['tempo:cbbtc']
  ),
  ofcTempoToken(
    '58f3519d-1216-4190-a3c6-f8bff36323cd',
    'ofctempo:syrupusdc',
    'Syrup USDC',
    6,
    UnderlyingAsset['tempo:syrupusdc']
  ),
  ofcTempoToken('8e318174-31d2-41ec-bc6d-8652a6504a9c', 'ofctempo:cusd', 'Cap USD', 6, UnderlyingAsset['tempo:cusd']),
  ofcTempoToken(
    'df42beff-ea28-4e08-b881-a1b946aa5182',
    'ofctempo:stcusd',
    'Staked Cap USD',
    6,
    UnderlyingAsset['tempo:stcusd']
  ),
  ofcTempoToken('003c69c6-5a4a-4768-bea1-cb57718ea719', 'ofctempo:sofid', 'SoFiUSD', 6, UnderlyingAsset['tempo:sofid']),
  ofcTempoToken(
    '767e5bc3-2281-45e9-9eb0-38d2517c0e75',
    'ofctempo:usdau',
    'AllUnity USD',
    6,
    UnderlyingAsset['tempo:usdau']
  ),
  ofcTempoToken('d2741b2a-375b-4dae-98d4-0a5d5586ddb4', 'ofctempo:ousd', 'OpenUSD', 6, UnderlyingAsset['tempo:ousd']),
  // Tempo testnet OFC tokens
  tofcTempoToken(
    '7912e76e-5a5c-4f1b-86e9-1fc2a51f5a98',
    'ofcttempo:pathusd',
    'Testnet pathUSD',
    6,
    UnderlyingAsset['ttempo:pathusd']
  ),
  tofcTempoToken(
    '349f887a-e764-4640-9ba1-2e29e02d5d65',
    'ofcttempo:alphausd',
    'Testnet AlphaUSD',
    6,
    UnderlyingAsset['ttempo:alphausd']
  ),
  tofcTempoToken(
    'dc2b6c3d-b7a4-4940-bee3-32defbeff3bf',
    'ofcttempo:betausd',
    'Testnet BetaUSD',
    6,
    UnderlyingAsset['ttempo:betausd']
  ),
  tofcTempoToken(
    '490a65b6-e01f-4fae-9aa5-7528d1848075',
    'ofcttempo:thetausd',
    'Testnet ThetaUSD',
    6,
    UnderlyingAsset['ttempo:thetausd']
  ),
  tofcTempoToken(
    '9540a6ee-9c93-473f-a00d-3c7f5e3c21c6',
    'ofcttempo:usd1',
    'Test USD1 Token',
    6,
    UnderlyingAsset['ttempo:usd1']
  ),
  tofcTempoToken(
    'a0daa4de-04fa-4b7f-9572-5084754879c2',
    'ofcttempo:stgusd1',
    'Test USD1 Token',
    6,
    UnderlyingAsset['ttempo:stgusd1']
  ),
  tofcTempoToken(
    '7cbcd988-0cec-4d42-849c-d6a00591d862',
    'ofcttempo:gousd',
    'Testnet goUSD',
    6,
    UnderlyingAsset['ttempo:gousd']
  ),
  tofcTempoToken(
    '3c728a90-7dc9-4ae9-962f-e18417dffdc2',
    'ofcttempo:stggousd',
    'Testnet goUSD',
    6,
    UnderlyingAsset['ttempo:stggousd']
  ),
  tofcTempoToken(
    '8876a3e5-5b6d-4184-8c26-0520b5a4a89b',
    'ofcttempo:stgscaasacme',
    'Testnet Acme USD',
    6,
    UnderlyingAsset['ttempo:stgscaasacme']
  ),
  tofcTempoToken(
    '3407563d-4e99-46d5-8d87-16ef1adeb9b3',
    'ofcttempo:scaasacme',
    'Testnet Acme USD',
    6,
    UnderlyingAsset['ttempo:scaasacme']
  ),
  tofcTempoToken(
    '02c146be-1e54-4513-8d51-69b20ffacef1',
    'ofcttempo:sofid',
    'Test SoFiUSD',
    6,
    UnderlyingAsset['ttempo:sofid']
  ),
  tofcTempoToken(
    '517b41b2-8714-4193-8178-a57316567d1e',
    'ofcttempo:stgsofid',
    'Test SoFiUSD',
    6,
    UnderlyingAsset['ttempo:stgsofid']
  ),
  ofc('6f0246cf-b792-483a-b720-9755b158c614', 'ofcunieth', 'Unichain', 18, UnderlyingAsset.UNIETH, CoinKind.CRYPTO),
  tofc(
    '4efb1377-8439-410a-b460-2aeeff944fb2',
    'ofctunieth',
    'Testnet Unichain',
    18,
    UnderlyingAsset.UNIETH,
    CoinKind.CRYPTO
  ),
  ofc(
    '598218e6-8b8b-45a1-9f50-f114e1c43f0d',
    'ofchppeth',
    'House Party Protocol',
    18,
    UnderlyingAsset.HPPETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '4baee871-3e95-4a46-98cd-4854cffaea7c',
    'ofcthppeth',
    'Testnet House Party Protocol',
    18,
    UnderlyingAsset.HPPETH,
    CoinKind.CRYPTO
  ),
  ofc('b0360f56-3aaa-4171-a5d6-c0c6ba56a392', 'ofch', 'Humanity Protocol', 18, UnderlyingAsset.H, CoinKind.CRYPTO),
  tofc(
    '74d684f5-b5fd-4bcd-88cc-96f27ee133a1',
    'ofcth',
    'Testnet Humanity Protocol',
    18,
    UnderlyingAsset.H,
    CoinKind.CRYPTO
  ),
  ofc(
    'ce1af7ad-a694-4180-9a44-2bd9aa5b031e',
    'ofchoodeth',
    'Robinhood Chain',
    18,
    UnderlyingAsset.HOODETH,
    CoinKind.CRYPTO
  ),
  tofc(
    '85c5c0d5-a1b0-48b7-9c40-b1ab7162053e',
    'ofcthoodeth',
    'Testnet Robinhood Chain',
    18,
    UnderlyingAsset.HOODETH,
    CoinKind.CRYPTO
  ),
  // ADA OFC tokens
  ofcAdaToken('cd978b6f-6e77-403a-a8bd-a00a1f65bcce', 'ofcada:lcc', 'Lazy Cat Coin', 0, UnderlyingAsset['ada:lcc']),
  ofcAdaToken('bc4b5f94-83e2-4ba0-86c4-7ee83344992f', 'ofcada:awlf', 'AWLF', 6, UnderlyingAsset['ada:awlf']),
  ofcAdaToken('61034ec9-2f09-44a2-80d1-81c21235ea99', 'ofcada:asnek', 'ASNEK', 6, UnderlyingAsset['ada:asnek']),
  ofcAdaToken('227d98e7-6397-45a9-acbe-c3d48fca1a7b', 'ofcada:night', 'NIGHT Token', 6, UnderlyingAsset['ada:night']),
  ofcAdaToken('b002bfaa-43e8-41c8-9a3d-3d3fc64af866', 'ofcada:min', 'Minswap', 6, UnderlyingAsset['ada:min']),
  ofcAdaToken('145f9663-990c-4e07-9229-820155e12db7', 'ofcada:snek', 'Snek', 0, UnderlyingAsset['ada:snek']),
  ofcAdaToken('192b99ce-3dfb-46f9-a53c-94f54732c779', 'ofcada:iag', 'IAGON', 6, UnderlyingAsset['ada:iag']),
  ofcAdaToken('af90c0c1-d0ab-4480-8f3e-480eea0f1368', 'ofcada:djed', 'Djed USD', 6, UnderlyingAsset['ada:djed']),
  ofcAdaToken(
    '9a4635c0-96e1-4343-aac4-bcb8c0a589de',
    'ofcada:usda',
    'Anzens USDA Stablecoin',
    6,
    UnderlyingAsset['ada:usda']
  ),
  ofcAdaToken(
    '6bde5053-4681-4bd5-9e6c-defae2e26291',
    'ofcada:wmtx',
    'World Mobile Token X',
    6,
    UnderlyingAsset['ada:wmtx']
  ),
  ofcAdaToken('e8f2a1b3-4c5d-4e6f-8a0b-1c2d3e4f5a6b', 'ofcada:usdcx', 'USDCx', 6, UnderlyingAsset['ada:usdcx']),
  ofcAdaToken('ed2484fd-0dc1-4737-bd40-361a9ed091de', 'ofcada:usdr', 'RealFi USDrf', 6, UnderlyingAsset['ada:usdr']),
  ofcAdaToken('c2c5cac2-a642-4acf-926b-6923412105cb', 'ofcada:susdr', 'RealFi sUSDrf', 6, UnderlyingAsset['ada:susdr']),
  tofcAdaToken(
    '1f4e7747-f825-4107-a71f-766e847d557b',
    'ofctada:water',
    'Test ADA Water Token',
    0,
    UnderlyingAsset['tada:water']
  ),
  tofcAdaToken(
    '85249839-d15d-4306-bf6b-89e9503fadfa',
    'ofctada:tusda',
    'Testnet USDA',
    6,
    UnderlyingAsset['tada:tusda']
  ),
  // CECHO-1969 batch 0818 tokens
  tofcAdaToken(
    'c4a975a7-3cc0-4c52-b453-9aa6f48bccfd',
    'ofctada:usdr',
    'Testnet RealFi USDrf',
    6,
    UnderlyingAsset['tada:usdr']
  ),
  tofcAdaToken(
    'e1c44e27-ebea-4b31-a60f-05b9bfbe8726',
    'ofctada:susdr',
    'Testnet RealFi sUSDrf',
    6,
    UnderlyingAsset['tada:susdr']
  ),
  ofcsolToken(
    'b3bbf580-1cdf-418e-a3aa-bc7d573e6720',
    'ofcsol:jsol',
    'JPool Staked SOL',
    9,
    UnderlyingAsset['sol:jsol']
  ),
  ofcsolToken('a903ea3b-de91-4d57-9fc1-56fdf8b3b249', 'ofcsol:bils', 'BILS', 6, UnderlyingAsset['sol:bils']),
  ofcsolToken('adf5aa35-7d60-4e8b-8bc6-355fc4cf9d71', 'ofcsol:holo', 'Holoworld AI', 9, UnderlyingAsset['sol:holo']),
  ofcsolToken('49845484-6f3b-4b01-b5b2-a6f4f022e3cc', 'ofcsol:birb', 'Moonbirds', 6, UnderlyingAsset['sol:birb']),
  ofcsolToken('625f2874-a582-41ed-841b-3bee98837651', 'ofcsol:pybobo', 'Capybobo', 6, UnderlyingAsset['sol:pybobo']),
  ofcsolToken(
    'b89a5df2-060e-4f7f-bb86-18087ac2f56a',
    'ofcsol:usdpt',
    'U.S. Dollar Payment Token',
    6,
    UnderlyingAsset['sol:usdpt'],
    [...SOL_OFC_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  ofcsolToken('7826627c-7358-47ff-ac6f-03a2e9eff95c', 'ofcsol:jlp', 'Jupiter Perps LP', 6, UnderlyingAsset['sol:jlp']),
  ofcsolToken('00f31d2d-6946-43f6-bde1-7fda6887750d', 'ofcsol:grass', 'Grass', 9, UnderlyingAsset['sol:grass']),
  ofcsolToken(
    '99924682-e24d-4e94-8479-0d34ffbe4b90', // CECHO-2732
    'ofcsol:cash',
    'Cash',
    6,
    UnderlyingAsset.CASH,
    [...SOL_OFC_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  ofcBscToken('3a9daeda-7e08-494d-a47c-d2c89dd1c735', 'ofcbsc:godl', 'GODL', 18, UnderlyingAsset['bsc:godl']),
  ofcBscToken('93a459bc-c661-4001-be26-9175046c9a36', 'ofcbsc:gdl', 'GDL', 18, UnderlyingAsset['bsc:gdl']),
  ofcBscToken('9febc919-85af-48eb-9821-e9d18e4cd98e', 'ofcbsc:usgd', 'USGD', 18, UnderlyingAsset['bsc:usgd']),
  ofcBscToken('001a6c5d-b37d-4362-9061-5afe17eed852', 'ofcbsc:fhe', 'Mind Network', 18, UnderlyingAsset['bsc:fhe']),
  ofcBscToken(
    'e1fcbff4-46d7-4cd6-a99e-3e288f1f5582',
    'ofcbsc:babydoge',
    'Baby Doge Coin',
    9,
    UnderlyingAsset['bsc:babydoge']
  ),
  ofcBscToken(
    'b8f9ff56-0f36-4878-855e-3dd22c7826c8',
    'ofcbsc:pieverse',
    'Pieverse',
    18,
    UnderlyingAsset['bsc:pieverse']
  ),
  ofcBscToken('34de28f8-32de-451e-88d3-4407e9ad32c6', 'ofcbsc:br', 'Bedrock', 18, UnderlyingAsset['bsc:br']),
  ofcBscToken('8fc2e7d0-537c-43b4-8045-29d2c15eb9cd', 'ofcbsc:cgpt', 'ChainGPT', 18, UnderlyingAsset['bsc:cgpt']),
  ofcBscToken('bc9d830c-0d6f-46a7-a6e0-8f2b1e603252', 'ofcbsc:ta', 'Trusta.AI', 18, UnderlyingAsset['bsc:ta']),
  ofcBscToken('4b845a6b-4452-4f31-a0aa-4e79e7965126', 'ofcbsc:token', 'TokenFi', 9, UnderlyingAsset['bsc:token']),
  ofcBscToken(
    '9a36b327-a660-4b9f-9797-a0e83fa8cd47',
    'ofcbsc:hygwon',
    'iShares High Yield Corporate Bond BuyWrite Strategy ETF',
    18,
    UnderlyingAsset['bsc:hygwon']
  ),
  ofcBscToken(
    'cf4029dc-211c-4562-88c4-f0f966cd2d33',
    'ofcbsc:secuon',
    'iShares Securitized Income Active ETF',
    18,
    UnderlyingAsset['bsc:secuon']
  ),
  ofcBscToken(
    '3cdef39f-6708-4aab-af47-3e305ef1aac7',
    'ofcbsc:sysbon',
    'iShares Systematic Bond ETF',
    18,
    UnderlyingAsset['bsc:sysbon']
  ),
  ofcBscToken('fb9be7b0-cdde-4452-89a3-0f733db31411', 'ofcbsc:hei', 'Heima', 18, UnderlyingAsset['bsc:hei']),
];
