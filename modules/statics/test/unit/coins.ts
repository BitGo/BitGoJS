import 'should';
import {
  assertImmutableFieldsUnchanged,
  BaseCoin,
  BaseNetwork,
  BaseUnit,
  CoinClassMismatchError,
  CoinFamily,
  CoinFeature,
  CoinImmutableFieldsMismatchError,
  CoinMap,
  coins,
  createToken,
  createTokenMapUsingConfigDetails,
  createTokenMapUsingTrimmedConfigDetails,
  createTokenUsingTrimmedConfigDetails,
  DynamicCoin,
  EosCoin,
  Erc20Coin,
  EthereumNetwork,
  EVM_TOKEN_FEATURES,
  EVM_TOKEN_FEATURES_NON_EIP1559,
  getFormattedTokenConfigForCoin,
  getFormattedTokens,
  getNetworkFeatures,
  HederaToken,
  KeyCurve,
  Networks,
  NetworkType,
  registerNetwork,
  SolCoin,
  STATIC_NETWORK_FEATURE_FAMILIES,
  SuiCoin,
  tokens,
  TrimmedAmsTokenConfig,
  UnderlyingAsset,
  UtxoCoin,
  XrpCoin,
} from '../../src';
import { utxo } from '../../src/utxo';
import { expectedColdFeatures } from './fixtures/expectedColdFeatures';
import {
  amsTokenConfig,
  amsTokenConfigWithCustomToken,
  amsTokenWithUnsupportedNetwork,
  dynamicBaseChainFullConfig,
  dynamicTestNetwork,
  incorrectAmsTokenConfig,
  multipleTokensSameFamilyConfig,
  reducedAmsTokenConfig,
  reducedTokenConfigForAllChains,
  trimmedDynamicBaseChainConfig,
} from './resources/amsTokenConfig';
import { EthLikeErc20Token } from '../../../sdk-coin-evm/src';
import {
  AccountCoin,
  getUnsupportedSolTokenExtensions,
  ProgramID,
  solToken,
  SolTokenExtensionType,
  taptNFTCollection,
  terc20,
} from '../../src/account';
import { allCoinsAndTokens } from '../../src/allCoinsAndTokens';

// Global coin map isolation: fixtures spread real statics tokens (e.g.
// amsTokenConfigWithCustomToken carries hteth:gousd), and the AMS refresh paths
// legitimately replace known tokens in the global map. Restore any drifted entry
// after every test so each test sees pristine statics.
const pristineCoins = new Map<string, Readonly<BaseCoin>>();
beforeEach(function () {
  coins.forEach((coin, name) => pristineCoins.set(name, coin));
});
afterEach(function () {
  coins.forEach((coin, name) => {
    const original = pristineCoins.get(name);
    if (original !== undefined && original !== coin) {
      coins.replace(original);
    }
  });
  pristineCoins.clear();
});

function cloneCoinWithMutations(coin: Readonly<BaseCoin>, mutations: Record<string, unknown>): Readonly<BaseCoin> {
  // object spreads drop the prototype, which trips the class guard before the
  // field guards run — clone onto the same prototype to exercise one field alone
  const clone = Object.assign(Object.create(Object.getPrototypeOf(coin)), coin, mutations) as Readonly<BaseCoin>;
  return Object.freeze(clone);
}

const custodyFeatures: Record<string, { features: CoinFeature[] }> = {
  algo: {
    features: [
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  arbeth: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'arbeth:usdcv2': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  avaxc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.STAKING,
    ],
  },
  avaxp: {
    features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_KOREA],
  },
  btc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
    ],
  },
  bch: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.BULK_TRANSACTION,
      CoinFeature.CUSTODY_BULK_TRANSACTION,
    ],
  },
  btg: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cspr: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  coreum: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ada: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.BULK_TRANSACTION] },
  doge: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  dot: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  eos: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  eth: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_KOREA,
    ],
  },
  etc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
    ],
  },
  hbar: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ltc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  dash: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.BULK_TRANSACTION] },
  matic: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  near: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  weth: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  eigen: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'reth-rocket': { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  ach: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  bal: { features: [] },
  bico: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  btt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  bnt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  bond: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  borg: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cel: { features: [] },
  celr: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  clv: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cng: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cream: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cro: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cvc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cxt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  dent: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  egld: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  elf: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ftt: { features: [] },
  glm: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  gno: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  hot: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ht: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  keep: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  kin: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  leo: { features: [] },
  mdx: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  mir: { features: [] },
  nmr: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  nu: { features: [] },
  ocean: { features: [] },
  ogn: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  omni: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  oxt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  poly: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  qnt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  snt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tel: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  wld: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  yfii: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  yld: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  zil: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  sxp: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  bera: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  tbera: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'sol:tai': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:pengu': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'bera:bgt': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'bera:honey': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  injective: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  opeth: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'opeth:op': { features: [] },
  pearl: {
    features: [
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.BULK_TRANSACTION,
      CoinFeature.DISTRIBUTED_CUSTODY,
    ],
  },
  polygon: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  pol: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  xrp: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
    ],
  },
  rbtc: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  sei: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  sol: {
    features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.BULK_TRANSACTION],
  },
  stx: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  sui: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  ton: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  xlm: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  trx: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  usdt: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  usdc: {
    features: [
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  shib: {
    features: [
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  injv2: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND, CoinFeature.CUSTODY_BITGO_GERMANY] },
  zeta: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tzeta: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  moca: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  wbtc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tkx: { features: [] },
  mana: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ape: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  blur: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  boba: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  dai: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ens: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ena: { features: [] },
  floki: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  gods: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ldo: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  lmwr: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  mpl: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ondo: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  pepe: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  trac: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  truf: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  vega: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  wecan: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ctx: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  xchng: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  mog: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  rndr: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  skale: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  slp: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  smt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  strk: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  rad: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  dgld: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  eurcv: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  euroc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  mnt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  pyusd: { features: [] },
  'eth:spx': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'eth:morpho': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'eth:sky': { features: [CoinFeature.CUSTODY_BITGO_GERMANY] },
  'sol:pyth': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:bonk': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'sol:jup': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:wif': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:render': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'sol:wen': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:nos': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:spx': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'sol:trump': {
    features: [
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
    ],
  },
  'sol:melania': {
    features: [CoinFeature.CUSTODY_BITGO_SINGAPORE],
  },
  'sol:ustry': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY],
  },
  'sol:eurob': {
    features: [],
  },
  'sol:tesouro': {
    features: [],
  },
  'sol:cetes': {
    features: [],
  },
  'sol:gilts': {
    features: [],
  },
  'sol:muskit': {
    features: [
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
    ],
  },
  'xlm:ZUSD-GDF6VOEGRWLOZ64PQQGKD2IYWA22RLT37GJKS2EJXZHT2VLAGWLC5TOB': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT],
  },
  'xlm:VEUR-GDXLSLCOPPHTWOQXLLKSVN4VN3G67WD2ENU7UMVAROEYVJLSPSEWXIZN': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT],
  },
  'xlm:VCHF-GDXLSLCOPPHTWOQXLLKSVN4VN3G67WD2ENU7UMVAROEYVJLSPSEWXIZN': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT],
  },
  'xlm:GYEN-GDF6VOEGRWLOZ64PQQGKD2IYWA22RLT37GJKS2EJXZHT2VLAGWLC5TOB': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT],
  },
  'xlm:AUDD-GDC7X2MXTYSAKUUGAIQ7J7RPEIM7GXSAIWFYWWH4GLNFECQVJJLB2EEU': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT],
  },
  'arbeth:arb': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  'sol:usdc': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  'xlm:USDC-GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN': {
    features: [CoinFeature.CUSTODY_BITGO_FRANKFURT],
  },
  'polygon:usdc': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  // empty lists keep these USDT entries in the custody branch rather than rerouting to the
  // generic-token assertions, which would newly assert Switzerland custody is absent
  'sol:usdt': { features: [] },
  'polygon:usdt': { features: [] },
  'sol:goat': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  syrup: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  trufv2: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  vext: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  rly: { features: [] },
  atom: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  dfi: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  grt: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  link: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_KOREA] },
  sand: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  uni: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tia: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  bsc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.BULK_TRANSACTION] },
  '1inch': { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  aave: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  alpha: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  amp: { features: [] },
  ant: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  audio: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  axs: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  band: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  bat: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  chz: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  comp: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  crv: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ctsi: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  cvx: { features: [] },
  dydx: { features: [] },
  enj: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  fet: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ftm: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  gala: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  imx: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  imxv2: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_GERMANY] },
  inj: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  knc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  lrc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  mkr: { features: [] },
  nexo: { features: [] },
  perp: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  snx: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  storj: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  sushi: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  uma: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  yfi: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  zrx: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  omg: { features: [] },

  // Test Coins
  talgo: {
    features: [
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  tarbeth: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tavaxc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.STAKING,
    ],
  },
  tavaxp: {
    features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.CUSTODY_BITGO_KOREA],
  },
  tbtc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
    ],
  },
  tbtcsig: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
    ],
  },
  tbtc4: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.STAKING,
    ],
  },
  tbtcbgsig: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
    ],
  },
  tbch: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.BULK_TRANSACTION,
      CoinFeature.CUSTODY_BULK_TRANSACTION,
    ],
  },
  tbtg: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tcspr: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  tcoreum: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tada: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.BULK_TRANSACTION] },
  tdoge: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  tdot: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  teos: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  gteth: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
    ],
  },
  hteth: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_KOREA,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  tetc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  thbar: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tltc: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  tmatic: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  tnear: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tweth: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  tinjective: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND] },
  topeth: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tpearl: {
    features: [
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.BULK_TRANSACTION,
      CoinFeature.DISTRIBUTED_CUSTODY,
    ],
  },
  tpolygon: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_SWITZERLAND,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  txrp: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
    ],
  },
  trbtc: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tsei: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tsol: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
  tstx: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tsui: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  txlm: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  ttrx: { features: [CoinFeature.CUSTODY_BITGO_GERMANY, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  ttia: { features: [CoinFeature.CUSTODY_BITGO_SWITZERLAND, CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tatom: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tton: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT] },
  tbsc: { features: [CoinFeature.CUSTODY_BITGO_FRANKFURT, CoinFeature.BULK_TRANSACTION] },
  xtz: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_MENA_FZE,
    ],
  },
  txtz: {
    features: [
      CoinFeature.CUSTODY_BITGO_GERMANY,
      CoinFeature.CUSTODY_BITGO_NEW_YORK,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_MENA_FZE,
    ],
  },
};

// Coins intentionally not offered under BitGo India custody (CECHO-2954)
const coinsExcludedFromBitGoIndia = ['dash', 'tdash'];

const coinsWithExcludedFeatures: Record<string, { features: CoinFeature[] }> = {
  'eth:deuro': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  beam: {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY,
    ],
  },
  srm: {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY,
    ],
  },
  'eth:usdf': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  'eth:gaia': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  'eth:dragonx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  'avaxc:nxpc': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY_BITGO_SINGAPORE,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  'polygon:wrx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  'bsc:wrx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_EUROPE_APS,
      CoinFeature.CUSTODY_BITGO_FRANKFURT,
    ],
  },
  'bsc:multi': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.CUSTODY_BITGO_INDIA,
    ],
  },
  wtgxx: {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
    ],
  },
  'arbeth:wtgxx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
    ],
  },
  'opeth:wtgxx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
    ],
  },
  'sepeth:wtgxx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
    ],
  },
  'sol:wtgxx': {
    features: [
      CoinFeature.ACCOUNT_MODEL,
      CoinFeature.REQUIRES_BIG_NUMBER,
      CoinFeature.VALUELESS_TRANSFER,
      CoinFeature.TRANSACTION_DATA,
      CoinFeature.CUSTODY,
      CoinFeature.CUSTODY_BITGO_TRUST,
      CoinFeature.TSS,
      CoinFeature.TSS_COLD,
      CoinFeature.BULK_TRANSACTION,
    ],
  },
};

describe('CoinMap', function () {
  const btc = utxo(
    '5c1691c5-c9cc-49ed-abe0-c433dab2edaa',
    'btc',
    'Bitcoin',
    Networks.main.bitcoin,
    UnderlyingAsset.BTC,
    BaseUnit.BTC,
    [...UtxoCoin.DEFAULT_FEATURES]
  );

  it('should fail to map a coin with duplicated name', () => {
    (() => CoinMap.fromCoins([btc, btc])).should.throw(`coin '${btc.name}' is already defined`);
  });

  it('should fail to map a coin with duplicated id', () => {
    const btc2 = { ...btc, name: 'btc2' };
    (() => CoinMap.fromCoins([btc, btc2])).should.throw(`coin with id '${btc.id}' is already defined`);
  });

  it('should fail to map tokens with duplicated contract address for the same family', () => {
    const template = coins.get('tusdc') as Erc20Coin;
    const contractAddress = template.contractAddress.toString();
    const tokenA = terc20(
      '11111111-1111-4111-8111-111111111111',
      'token-a',
      'Token A',
      6,
      contractAddress,
      template.asset,
      template.features,
      template.prefix,
      template.suffix,
      template.network as EthereumNetwork
    );
    const tokenB = terc20(
      '22222222-2222-4222-8222-222222222222',
      'token-b',
      'Token B',
      18,
      contractAddress,
      template.asset,
      template.features,
      template.prefix,
      template.suffix,
      template.network as EthereumNetwork
    );
    const contractAddressKey = `${tokenA.family}:${contractAddress}`;
    (() => CoinMap.fromCoins([tokenA, tokenB])).should.throw(
      `token with contract address '${contractAddressKey}' is already defined as 'token-a'`
    );
  });

  it('should fail to map tokens with duplicated NFT collection id for the same family', () => {
    const template = coins.get('tapt:nftcollection1');
    const nftCollectionId = '0xbbc561fbfa5d105efd8dfb06ae3e7e5be46331165b99d518f094c701e40603b5';
    const tokenA = taptNFTCollection(
      '11111111-1111-4111-8111-111111111111',
      'tapt:nftcollection-a',
      'NFT Collection A',
      nftCollectionId,
      template.asset,
      template.features,
      template.prefix,
      template.suffix,
      template.network
    );
    const tokenB = taptNFTCollection(
      '22222222-2222-4222-8222-222222222222',
      'tapt:nftcollection-b',
      'NFT Collection B',
      nftCollectionId,
      template.asset,
      template.features,
      template.prefix,
      template.suffix,
      template.network
    );
    const nftCollectionKey = `${tokenA.prefix}${tokenA.family}:${nftCollectionId}`;
    (() => CoinMap.fromCoins([tokenA, tokenB])).should.throw(
      `token with NFT collection id '${nftCollectionKey}' is already defined as 'tapt:nftcollection-a'`
    );
  });

  it('should have iterator', function () {
    [...coins].length.should.be.greaterThan(100);
  });

  it('should report if it contains coin', () => {
    coins.forEach((coin) => {
      coins.has(coin.name).should.be.true();
    });
  });

  it('should report if it does not contain coin', () => {
    coins.has('zzzz:TBD:232332').should.be.false();
  });

  it('should fail if asset ids are not unique', () => {
    const assetIds = new Set();
    coins.forEach((coin) => {
      assetIds.has(coin.id).should.be.false();
      assetIds.add(coin.id);
    });
  });

  it('should get coin by id', () => {
    const btc = coins.get('btc');
    const btcById = coins.get(btc.id);
    btcById.should.deepEqual(btc);
  });

  it('getOrUndefined should return coin for known key', () => {
    const btc = coins.getOrUndefined('btc');
    should(btc).not.be.undefined();
    btc!.name.should.equal('btc');
  });

  it('getOrUndefined should return undefined for unknown key', () => {
    const result = coins.getOrUndefined('zzzz:TBD:no_such_coin');
    should(result).be.undefined();
  });

  it('getOrUndefined should return coin by id', () => {
    const btc = coins.get('btc');
    const btcById = coins.getOrUndefined(btc.id);
    should(btcById).not.be.undefined();
    btcById!.should.deepEqual(btc);
  });

  it('should get coin by address', () => {
    const weth = coins.get('weth');
    const wethByAddress = coins.get(`${weth.family}:${(weth as Erc20Coin).contractAddress}`);
    wethByAddress.should.deepEqual(weth);
    const tweth = coins.get('tweth');
    const twethByAddress = coins.get(`${tweth.family}:${(tweth as Erc20Coin).contractAddress}`);
    twethByAddress.should.deepEqual(tweth);
  });

  it('should find coin by id', () => {
    coins.has(btc.id).should.be.true();
  });

  it('should find coin by NFT collection ID', () => {
    const nftCollectionStatics = coins.get('tapt:0xbbc561fbfa5d105efd8dfb06ae3e7e5be46331165b99d518f094c701e40603b5');
    nftCollectionStatics.name.should.eql('tapt:nftcollection1');
  });

  it('should add single coin/token into the coin map', () => {
    const coinMap = CoinMap.fromCoins([]);
    const coin = coins.get('btc');
    const token = coins.get('usdc');
    coinMap.addCoin(coin);
    coinMap.has(coin.name).should.be.true();
    coinMap.addCoin(token);
    coinMap.has(token.name).should.be.true();
  });

  it('should replace a coin', () => {
    const coinMap = CoinMap.fromCoins([]);
    const coin = coins.get('btc');
    const newCoin = { ...coin, name: 'btc2' };
    coinMap.replace(newCoin);
    coinMap.has(coin.name).should.be.false();
    coinMap.has(newCoin.name).should.be.true();
  });

  describe('coinNameFromChainId', function () {
    it('should return coin name from legacy hardcoded mappings', () => {
      // Test backward compatibility with existing hardcoded mappings
      const ethCoinName = coins.coinNameFromChainId(1);
      should(ethCoinName).not.be.undefined();
      ethCoinName!.should.equal('eth');
      const polygonCoinName = coins.coinNameFromChainId(137);
      should(polygonCoinName).not.be.undefined();
      polygonCoinName!.should.equal('polygon');
      const arbethCoinName = coins.coinNameFromChainId(42161);
      should(arbethCoinName).not.be.undefined();
      arbethCoinName!.should.equal('arbeth');
      const baseethCoinName = coins.coinNameFromChainId(8453);
      should(baseethCoinName).not.be.undefined();
      baseethCoinName!.should.equal('baseeth');
    });

    it('should return coin name from dynamic lookup when not in legacy map', () => {
      // Test dynamic lookup for coins defined in networks.ts but not in legacy map
      // tdogeos is not present in legacy map but has chainId 6281971 in networks.ts
      const coinName = coins.coinNameFromChainId(6281971);
      should(coinName).not.be.undefined();
      coinName!.should.equal('tdogeos');

      // Verify the coin exists and has the correct chainId
      const coin = coins.get(coinName!);
      const network = coin.network as EthereumNetwork;
      network.chainId.should.equal(6281971);
    });

    it('should return undefined for non-existent chainId', () => {
      const result = coins.coinNameFromChainId(999999);
      should(result).be.undefined();
    });

    it('should prioritize legacy mappings over dynamic lookup', () => {
      const ethCoinName = coins.coinNameFromChainId(1);
      should(ethCoinName).not.be.undefined();
      ethCoinName!.should.equal('eth');
    });

    it('should map Avalanche C-Chain chain IDs to registered coin names', () => {
      const avaxcName = coins.coinNameFromChainId(43114);
      should(avaxcName).not.be.undefined();
      avaxcName!.should.equal('avaxc');
      should(() => coins.get(avaxcName!)).not.throw();

      const tavaxcName = coins.coinNameFromChainId(43113);
      should(tavaxcName).not.be.undefined();
      tavaxcName!.should.equal('tavaxc');
      should(() => coins.get(tavaxcName!)).not.throw();
    });

    it('should map Kava EVM chain IDs to registered coin names', () => {
      const kavaevmName = coins.coinNameFromChainId(2222);
      should(kavaevmName).not.be.undefined();
      kavaevmName!.should.equal('kavaevm');
      should(() => coins.get(kavaevmName!)).not.throw();

      const tkavaevmName = coins.coinNameFromChainId(2221);
      should(tkavaevmName).not.be.undefined();
      tkavaevmName!.should.equal('tkavaevm');
      should(() => coins.get(tkavaevmName!)).not.throw();
    });

    it('should map Prividium chain IDs to registered coin names', () => {
      const prividiumethName = coins.coinNameFromChainId(9999999);
      should(prividiumethName).not.be.undefined();
      prividiumethName!.should.equal('prividiumeth');
      should(() => coins.get(prividiumethName!)).not.throw();

      const tprividiumethName = coins.coinNameFromChainId(8022834);
      should(tprividiumethName).not.be.undefined();
      tprividiumethName!.should.equal('tprividiumeth');
      should(() => coins.get(tprividiumethName!)).not.throw();
    });
  });
});

coins.forEach((coin, coinName) => {
  describe(`Coin ${coinName}`, function () {
    const featureList = custodyFeatures[coin.name];

    it('has expected name', function () {
      coin.name.should.eql(coinName);
    });

    it('should have id', function () {
      coin.id.should.be.not.empty();
    });

    if (!coin.isToken && coin.family !== CoinFamily.FIAT) {
      if (coin.family !== CoinFamily.THOR) {
        it(`has expected network type`, function () {
          coin.network.type.should.eql(coin.name === coin.family ? NetworkType.MAINNET : NetworkType.TESTNET);
        });
      }
    }

    it('expect base unit', function () {
      coin.baseUnit.should.be.not.empty();
    });

    if (coinsWithExcludedFeatures.hasOwnProperty(coin.name)) {
      const features = coinsWithExcludedFeatures[coin.name].features;
      features.forEach((feature: CoinFeature) => {
        it(`should return true for ${feature} ${coin.family} coin feature`, () => {
          coin.features.includes(feature).should.eql(true);
        });
      });
    } else if (featureList) {
      featureList.features.forEach((feature: CoinFeature) => {
        it(`should return true for ${feature} ${coin.family} coin feature`, () => {
          coin.features.includes(feature).should.eql(true);
        });
      });

      it(`should return true for CUSTODY_BITGO_TRUST ${coin.family} coin feature`, () => {
        coin.features.includes(CoinFeature.CUSTODY_BITGO_TRUST).should.eql(true);
      });
      if (!coinsExcludedFromBitGoIndia.includes(coin.name)) {
        it(`should return true for CUSTODY_BITGO_INDIA ${coin.family} coin feature`, () => {
          coin.features.includes(CoinFeature.CUSTODY_BITGO_INDIA).should.eql(true);
        });
      }
    } else if (coin.family === CoinFamily.FLRP) {
      it('does not require custody', () => {
        coin.features.includes(CoinFeature.CUSTODY).should.eql(false);
      });
    } else if (coin.features.includes(CoinFeature.GENERIC_TOKEN)) {
      it(`should return false for all custody ${coin.family} coin feature`, () => {
        coin.features.includes(CoinFeature.CUSTODY).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_TRUST).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_INDIA).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_MENA_FZE).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_CUSTODY_MENA_FZE).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_NEW_YORK).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_GERMANY).should.eql(false);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_SWITZERLAND).should.eql(false);
      });
    } else {
      it('should return true for CUSTODY and CUSTODY_BITGO_TRUST coin feature', () => {
        const coinSupportsCustody =
          coin.family !== CoinFamily.CELO && coin.name !== 'ofccelo' && coin.name !== 'ofctcelo';
        coin.features.includes(CoinFeature.CUSTODY).should.eql(coinSupportsCustody);
        coin.features.includes(CoinFeature.CUSTODY_BITGO_TRUST).should.eql(coinSupportsCustody);
      });
    }
  });
});

describe('WTGXX Trust-only custody', () => {
  const nonTrustCustodyFeatures = [
    CoinFeature.CUSTODY_BITGO_MENA_FZE,
    CoinFeature.CUSTODY_BITGO_CUSTODY_MENA_FZE,
    CoinFeature.CUSTODY_BITGO_SINGAPORE,
    CoinFeature.CUSTODY_BITGO_EUROPE_APS,
    CoinFeature.CUSTODY_BITGO_FRANKFURT,
    CoinFeature.CUSTODY_BITGO_INDIA,
    CoinFeature.CUSTODY_BITGO_KOREA,
    CoinFeature.CUSTODY_BITGO_GERMANY,
    CoinFeature.CUSTODY_BITGO_SWITZERLAND,
    CoinFeature.CUSTODY_BITGO_NEW_YORK,
    CoinFeature.CUSTODY_BITGO_SISTER_TRUST_ONE,
  ];

  [
    'wtgxx',
    'arbeth:wtgxx',
    'opeth:wtgxx',
    'sepeth:wtgxx',
    'sol:wtgxx',
    'ofcwtgxx',
    'ofcxlm:SPXU-GDJBVX3QA5HJPBSAU5VIX2W6MC37NU4UFXPKEGK42SJCYN6AEQ4Z6COM',
    'ofcarbeth:wtgxx',
    'ofcopeth:wtgxx',
    'ofcsol:wtgxx',
    'ofcsepeth:wtgxx',
  ].forEach((name) => {
    it(`${name} is licensed only for BitGo Trust`, function () {
      const coin = coins.get(name);
      coin.features.includes(CoinFeature.CUSTODY_BITGO_TRUST).should.eql(true);
      nonTrustCustodyFeatures.forEach((feature) => {
        coin.features.includes(feature).should.eql(false);
      });
    });
  });
});

describe('June 18 batch BitGo Singapore gating', () => {
  [
    'hoodeth:spcx',
    'ofchoodeth:spcx',
    'tempo:syrupusdc',
    'ofctempo:syrupusdc',
    'tempo:stcusd',
    'ofctempo:stcusd',
  ].forEach((name) => {
    it(`${name} is not offered by BitGo Singapore but remains offered by BitGo Trust`, function () {
      const coin = coins.get(name);
      coin.features.includes(CoinFeature.CUSTODY_BITGO_SINGAPORE).should.eql(false);
      coin.features.includes(CoinFeature.CUSTODY_BITGO_TRUST).should.eql(true);
    });
  });
});

describe('CSHLD-2340 BitGo Singapore gating', () => {
  // Bot-managed tokens take their runtime features from AMS (gated by the CSHLD-2340
  // mongo query in the jobs repo), so this registry pins only the statics-defined
  // tokens. OFC variants resolve their features from the underlying coin and are
  // covered transitively by each entry here.
  [
    'ada:susdr',
    'ada:usdr',
    'arbeth:argt',
    'arbeth:bolt',
    'arbeth:chlt',
    'arbeth:colt',
    'arbeth:mext',
    'arbeth:opsbtc',
    'arbeth:pert',
    'arcusdc:usyc',
    'avaxc:mxnd',
    'baseeth:gldy',
    'baseeth:glx',
    'baseeth:gps',
    'baseeth:gro',
    'baseeth:jvhhusdc',
    'baseeth:sbp',
    'baseeth:svvv',
    'baseeth:synd',
    'baseeth:tel',
    'baseeth:vbtcb',
    'bsc:gdl',
    'bsc:godl',
    'bsc:hei',
    'bsc:hybond',
    'bsc:hygwon',
    'bsc:pieverse',
    'bsc:secuon',
    'bsc:sysbon',
    'bsc:usgd',
    'bsc:zktc',
    'canton:beth',
    'canton:exag',
    'canton:exau',
    'canton:usdm1',
    'canton:usty',
    'eth:ehybond1',
    'eth:lf',
    'eth:mxnd',
    'eth:scx',
    'eth:strusd',
    'eth:wbt',
    'eth:zsmb',
    'mim',
    'opeth:mre7',
    'polygon:gmc',
    'polygon:infra',
    'polygon:mxnd',
    'polygon:tel',
    'sol:bio',
    'sol:blsh',
    'sol:cash',
    'sol:jsol',
    'sol:pybobo',
    'sol:wylds',
    'sweat',
    'xlm:CRDT-GBWMQUGPPLSC62YPGD5CEHATOQRQMNLNAV2TMEXJ4ZYOTY4TJD6J2P45', // ticket row CRDT (XLM), CSHLD-2301; statics-defined, not bot-managed
    'xrp:fiuaxrp',
  ].forEach((name) => {
    it(`${name} is not offered by BitGo Singapore but remains offered by BitGo Trust`, function () {
      const coin = coins.get(name);
      coin.features.includes(CoinFeature.CUSTODY_BITGO_SINGAPORE).should.eql(false);
      coin.features.includes(CoinFeature.CUSTODY_BITGO_TRUST).should.eql(true);
    });
  });
});

describe('Tokens outside the CSHLD-2340 ticket keep BitGo Singapore', () => {
  // The CSHLD-2340 gating batch also swapped these statics tokens even though
  // the ticket does not list them; this pins the ticket's scope boundary.
  [
    'arbeth:spxux',
    'arbeth:susdai',
    'arbeth:wtsix',
    'avaxc:mim',
    'avaxc:spxux',
    'baseeth:argt',
    'baseeth:mext',
    'baseeth:susdai',
    'chiliz:avl',
    'eth:bio',
    'eth:prime',
    'eth:spxux',
    'eth:usdm1',
    'eth:vbill',
    'ogv',
    'opeth:spxux',
    'opeth:wtsix',
    'polygon:argt',
    'polygon:chlt',
    'sol:crdt',
    'sol:flttx',
    'sol:gospcx',
    'sol:spxux',
    'sol:usdm1',
    'sol:wtsix',
    'tel',
    'xlm:USDM1-GDM5QWWXCMDTQMZAKMYTCI52LA7FWBHAZMU5NJLMIFHDJISJRP2ZWPKC',
  ].forEach((name) => {
    it(`${name} remains offered by BitGo Singapore`, function () {
      const coin = coins.get(name);
      coin.features.includes(CoinFeature.CUSTODY_BITGO_SINGAPORE).should.eql(true);
    });
  });
});

describe('ERC20 Coins', () => {
  it('should have no duplicate contract addresses on the same chain', () => {
    // Mirrors the invariant enforced by `CoinMap.addCoin`: a token claims a
    // `family:contractAddress` key and two tokens may only share it when they live on networks of
    // a different type (mainnet vs testnet). Sharing a contract address across different chains
    // is legitimate (e.g. an xStock deployed at a deterministic address on both Ethereum and
    // OKB X Layer), so it must not be flagged as a duplicate.
    const seen = new Map<string, string>();
    coins
      .filter((coin) => coin instanceof Erc20Coin)
      .forEach((token) => {
        const address = (token as Readonly<Erc20Coin>).contractAddress.toString();
        const key = `${token.family}:${address}:${token.network.type}`;
        const duplicate = seen.get(key);
        if (duplicate) {
          throw new Error(
            `ERC20 tokens '${duplicate}' and '${token.name}' have identical contract address '${address}' on the same chain (${token.family})`
          );
        }
        seen.set(key, token.name);
      });
  });
});

describe('Token contract address field defaults', () => {
  describe('Sui tokens', function () {
    it('have `contractAddress` === `PackageId::Module::Symbol`', () => {
      coins
        .filter((coin) => coin.family === CoinFamily.SUI && coin instanceof SuiCoin)
        .forEach((coin) => {
          const suiToken = coin as SuiCoin;
          suiToken.contractAddress.should.eql(`${suiToken.packageId}::${suiToken.module}::${suiToken.symbol}`);
        });
    });
  });
  describe('Hedera tokens', function () {
    it('have `contractAddress` === `tokenId`', () => {
      coins
        .filter((coin) => coin.family === CoinFamily.HBAR && coin instanceof HederaToken)
        .forEach((coin) => {
          const hederaToken = coin as HederaToken;
          hederaToken.contractAddress.should.eql(hederaToken.tokenId);
        });
    });
  });
  describe('EOS tokens', function () {
    it('have `contractAddress` === `contractName`', () => {
      coins
        .filter((coin) => coin.family === CoinFamily.EOS && coin instanceof EosCoin)
        .forEach((coin) => {
          const eosToken = coin as EosCoin;
          eosToken.contractAddress.should.eql(eosToken.contractName);
        });
    });
  });
  describe('Sol tokens', function () {
    it('have `contractAddress` === `tokenAddress`', () => {
      coins
        .filter((coin) => coin.family === CoinFamily.SOL && coin instanceof SolCoin)
        .forEach((coin) => {
          const solToken = coin as SolCoin;
          solToken.contractAddress.should.eql(solToken.tokenAddress);
        });
    });

    it('have valid programId (SPL or Token-2022)', () => {
      const validProgramIds = [ProgramID.TokenProgramId, ProgramID.Token2022ProgramId];
      coins
        .filter((coin) => coin.family === CoinFamily.SOL && coin instanceof SolCoin)
        .forEach((coin) => {
          validProgramIds.should.containEql((coin as SolCoin).programId);
        });
    });

    it('flags extensions with no BitGo handling code (onboarding safety gate)', () => {
      getUnsupportedSolTokenExtensions(['TransferFeeConfig', 'MetadataPointer']).should.eql([]);
      getUnsupportedSolTokenExtensions(['ConfidentialTransferMint', 'TransferHook']).should.eql([
        'ConfidentialTransferMint',
      ]);
    });

    it('exposes detected extensions via SolCoin.hasExtension', () => {
      const token = solToken(
        'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
        'sol:testext',
        'Test Extension Token',
        6,
        'Ea5SjE2Y6yvCeW5dYTn7PYMuW5ikXkvbGdcmSnXeaLjS',
        'Ea5SjE2Y6yvCeW5dYTn7PYMuW5ikXkvbGdcmSnXeaLjS',
        UnderlyingAsset.SOL,
        [...AccountCoin.DEFAULT_FEATURES, CoinFeature.REQUIRES_RESERVE],
        ProgramID.Token2022ProgramId,
        '',
        'TESTEXT',
        Networks.main.sol,
        KeyCurve.Ed25519,
        { detected: [SolTokenExtensionType.ScaledUiAmount], scaledUiAmount: { initialMultiplier: '1' } }
      );
      token.hasExtension(SolTokenExtensionType.ScaledUiAmount).should.be.true();
      token.hasExtension(SolTokenExtensionType.TransferFee).should.be.false();
    });
  });
  describe('XRP tokens', function () {
    it('have `contractAddress` === `issuerAddress::currencyCode`', () => {
      coins
        .filter((coin) => coin.family === CoinFamily.XRP && coin instanceof XrpCoin)
        .forEach((coin) => {
          const xrpToken = coin as XrpCoin;
          xrpToken.contractAddress.should.eql(`${xrpToken.issuerAddress}::${xrpToken.currencyCode}`);
        });
    });
  });
  it('have issuerAddress and currencyCode formed from contractAddress', () => {
    coins
      .filter((coin) => coin.family === CoinFamily.XRP && coin instanceof XrpCoin)
      .forEach((coin) => {
        const xrpToken = coin as XrpCoin;
        xrpToken.contractAddress.split('::')[0].should.not.be.empty();
        xrpToken.contractAddress.split('::')[1].should.not.be.empty();
        xrpToken.issuerAddress.should.eql(xrpToken.contractAddress.split('::')[0]);
        xrpToken.currencyCode.should.eql(xrpToken.contractAddress.split('::')[1]);
      });
  });
});

describe('Testnet token underlying assets', function () {
  it('maps tsui:hbtc and ofctsui:hbtc to the mainnet sui:hbtc underlying asset', () => {
    coins.get('tsui:hbtc').asset.should.equal(UnderlyingAsset['sui:hbtc']);
    coins.get('ofctsui:hbtc').asset.should.equal(UnderlyingAsset['sui:hbtc']);
  });
});

describe('Cold Wallet Features', () => {
  it('Coins that support both multisig & tss cold should have expected flags', () => {
    const both = coins
      .filter(
        (coin) =>
          !coin.isToken &&
          coin.features.includes(CoinFeature.MULTISIG_COLD) &&
          coin.features.includes(CoinFeature.TSS_COLD)
      )
      .map((coin) => coin.name)
      .sort();
    both.should.deepEqual(expectedColdFeatures.both.sort());
  });
  it('Coins that support just multisig cold should have expected flags', () => {
    const justMultiSig = coins
      .filter(
        (coin) =>
          !coin.isToken &&
          coin.features.includes(CoinFeature.MULTISIG_COLD) &&
          !coin.features.includes(CoinFeature.TSS_COLD)
      )
      .map((coin) => coin.name)
      .sort();
    justMultiSig.should.deepEqual(expectedColdFeatures.justMultiSig.sort());
  });
  it('Coins that support just tss cold should have expected flags', () => {
    const justTSS = coins
      .filter(
        (coin) =>
          !coin.isToken &&
          !coin.features.includes(CoinFeature.MULTISIG_COLD) &&
          coin.features.includes(CoinFeature.TSS_COLD)
      )
      .map((coin) => coin.name)
      .sort();
    justTSS.should.deepEqual(expectedColdFeatures.justTSS.sort());
  });
  it('Coins that dont support cold wallets at all should not have either flag', () => {
    const neither = coins
      .filter(
        (coin) =>
          !coin.isToken &&
          !coin.features.includes(CoinFeature.MULTISIG_COLD) &&
          !coin.features.includes(CoinFeature.TSS_COLD)
      )
      .map((coin) => coin.name)
      .sort();
    neither.should.deepEqual(expectedColdFeatures.neither.sort());
  });
});

describe('ZEC RedPallas otherSupportedKeyCurves (shielded pool DKG)', () => {
  it('zec and tzec should keep secp256k1 as primary curve and expose Pallas as an other supported curve', () => {
    ['zec', 'tzec'].forEach((coinName) => {
      const coin = coins.get(coinName) as UtxoCoin;
      coin.should.be.instanceof(UtxoCoin);
      coin.asset.should.equal(UnderlyingAsset.ZEC);
      coin.baseUnit.should.equal(BaseUnit.ZEC);
      coin.primaryKeyCurve.should.equal(KeyCurve.Secp256k1);
      coin.otherSupportedKeyCurves.should.deepEqual([KeyCurve.Pallas]);
    });
  });

  it('zec and tzec should still support existing transparent multisig cold features unchanged', () => {
    ['zec', 'tzec'].forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.MULTISIG).should.eql(true);
      coin.features.includes(CoinFeature.MULTISIG_COLD).should.eql(true);
    });
  });

  it('zec and tzec should now also be TSS-eligible for shielded RedPallas DKG', () => {
    ['zec', 'tzec'].forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.TSS).should.eql(true);
      coin.features.includes(CoinFeature.TSS_COLD).should.eql(true);
      coin.features.includes(CoinFeature.MPCV2).should.eql(true);
    });
  });

  it('TSS should be gated for ZEC only', () => {
    coins.get('tzec').features.includes(CoinFeature.TSS_SUPPORT_GATED).should.eql(false);
    coins.get('zec').features.includes(CoinFeature.TSS_SUPPORT_GATED).should.eql(true);
  });

  it('privacy coins zec, dash and their testnets should not be available for BitGo India custody', () => {
    ['zec', 'tzec', 'dash', 'tdash', 'ofczec', 'ofcdash'].forEach((coinName) => {
      coins.get(coinName).features.includes(CoinFeature.CUSTODY_BITGO_INDIA).should.eql(false);
    });
  });

  it('sol:gobucks and ofcsol:gobucks should not be available for BitGo India custody', () => {
    ['sol:gobucks', 'ofcsol:gobucks'].forEach((coinName) => {
      coins.get(coinName).features.includes(CoinFeature.CUSTODY_BITGO_INDIA).should.eql(false);
    });
  });

  it('USD, TokenFi and generic NFT placeholders should not be available for BitGo India custody', () => {
    ['ofcusd', 'token', 'ofctoken', 'erc721:token', 'erc1155:token', 'erc1155:polygontoken'].forEach((coinName) => {
      coins.get(coinName).features.includes(CoinFeature.CUSTODY_BITGO_INDIA).should.eql(false, coinName);
    });
  });

  describe('RESTRICTED_BITGO_INDIA', () => {
    // Coins not offered under BitGo India (CECHO-2954 / CECHO-3239), including OFC variants that inherit the feature.
    const restrictedCoins = [
      'zec',
      'tzec',
      'dash',
      'tdash',
      'token',
      'sol:gobucks',
      'erc721:token',
      'erc1155:token',
      'erc1155:polygontoken',
      'terc721:token',
      'terc1155:token',
      'ofcusd',
      'ofczec',
      'ofcdash',
      'ofctzec',
      'ofctdash',
      'ofctoken',
      'ofcsol:gobucks',
    ];

    it('should mark the restricted coins with the BitGo India restriction', () => {
      restrictedCoins.forEach((coinName) => {
        coins.get(coinName).features.includes(CoinFeature.RESTRICTED_BITGO_INDIA).should.eql(true, coinName);
      });
    });

    it('should not carry the BitGo India custody feature on any restricted coin', () => {
      restrictedCoins.forEach((coinName) => {
        coins.get(coinName).features.includes(CoinFeature.CUSTODY_BITGO_INDIA).should.eql(false, coinName);
      });
    });

    it('should not mark unrelated coins, including other generic tokens and out-of-scope India coins', () => {
      ['btc', 'eth', 'sol', 'sol:usdc', 'usdc', 'nonstandard:token', 'bsc:token', 'ofctusd'].forEach((coinName) => {
        coins.get(coinName).features.includes(CoinFeature.RESTRICTED_BITGO_INDIA).should.eql(false, coinName);
      });
    });
  });

  it('coins without an explicit otherSupportedKeyCurves should leave it undefined', () => {
    const btc = coins.get('btc');
    (btc.otherSupportedKeyCurves === undefined).should.be.true();
  });
});

describe('Distributed Custody Features', () => {
  it('btc and tbtc should have distributed custody feature', () => {
    const targetCoins = ['tbtc', 'btc'];
    targetCoins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.DISTRIBUTED_CUSTODY).should.eql(true);
    });
  });

  it('pearl and tpearl should have distributed custody feature', () => {
    const targetCoins = ['pearl', 'tpearl'];
    targetCoins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.DISTRIBUTED_CUSTODY).should.eql(true);
    });
  });
});

describe('Bulk Transaction Features', () => {
  it('Tokens supports Bulk Withdrawal', () => {
    coins.forEach((coin) => {
      if (coin.name.startsWith('sol:')) {
        coin.features.includes(CoinFeature.BULK_TRANSACTION).should.eql(true);
      }
      if (coin.name.startsWith('polygon:')) {
        coin.features.includes(CoinFeature.BULK_TRANSACTION).should.eql(true);
      }
    });
  });
});

describe('ERC20 Bulk Transaction Feature', () => {
  it('should have ERC20_BULK_TRANSACTION feature for appropriate coins', () => {
    const erc20BulkTransactionCoins = [
      'eth',
      'hteth',
      'opeth',
      'topeth',
      'arbeth',
      'tarbeth',
      'polygon',
      'tpolygon',
      'coredao',
      'tcoredao',
      'sgb',
      'tsgb',
      'wemix',
      'twemix',
      'flr',
      'tflr',
      'xdc',
      'txdc',
      'bsc',
      'tbsc',
      'tavaxc',
      'bera',
      'tbera',
      'oas',
      'toas',
      'soneium',
      'tsoneium',
      'tapechain',
      'baseeth',
      'tbaseeth',
      'seievm',
      'tseievm',
      'zksyncera',
      'tzksyncera',
    ];
    erc20BulkTransactionCoins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.ERC20_BULK_TRANSACTION).should.eql(true);
    });
  });
});

describe('TSS Verify Use Serialized Tx Hex Feature', () => {
  it('should have TSS_VERIFY_USE_SERIALIZED_TX_HEX for coins whose signableHex is not parseable', () => {
    const coinsNeedingSerializedTxHexVerify = [
      'bsc',
      'tbsc',
      'xdc',
      'txdc',
      'icp',
      'ticp',
      'vfx',
      'tvfx',
      // non-EIP1559 EVM chains sign legacy type-0 envelopes
      'kavaevm',
      'tkavaevm',
      'prividiumeth',
      'tprividiumeth',
    ];
    coinsNeedingSerializedTxHexVerify.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.TSS_VERIFY_USE_SERIALIZED_TX_HEX).should.eql(true);
    });
  });

  it('should have TSS_VERIFY_USE_SERIALIZED_TX_HEX on BSC, XDC and non-EIP1559 EVM tokens', () => {
    coins.get('bsc:busd').features.includes(CoinFeature.TSS_VERIFY_USE_SERIALIZED_TX_HEX).should.eql(true);
    coins.get('xdc:usdc').features.includes(CoinFeature.TSS_VERIFY_USE_SERIALIZED_TX_HEX).should.eql(true);
    coins.get('txdc:tmt').features.includes(CoinFeature.TSS_VERIFY_USE_SERIALIZED_TX_HEX).should.eql(true);
    coins.get('tprividiumeth:tMMF').features.includes(CoinFeature.TSS_VERIFY_USE_SERIALIZED_TX_HEX).should.eql(true);
  });
});

describe('Supports Memo Feature', () => {
  it('should have SUPPORTS_MEMO for the memo base coins', () => {
    const memoCoins = [
      'xlm',
      'txlm',
      'xrp',
      'txrp',
      'cspr',
      'tcspr',
      'ton',
      'tton',
      'icp',
      'ticp',
      'canton',
      'tcanton',
      'polyx',
      'tpolyx',
      'hbar',
      'thbar',
      'atom',
      'tatom',
      'osmo',
      'tosmo',
      'tia',
      'ttia',
      'sei',
      'tsei',
      'zeta',
      'tzeta',
      'coreum',
      'tcoreum',
      'injective',
      'tinjective',
      'bld',
      'tbld',
      'hash',
      'thash',
      'baby',
      'tbaby',
      'dot',
      'tdot',
      'sol',
      'tsol',
      'stx',
      'tstx',
      'eos',
      'teos',
      'bera',
      'tbera',
      'islm',
      'tislm',
      'thorchain:rune',
      'tthorchain:rune',
      'cronos',
      'tcronos',
      'asi',
      'tasi',
      'initia',
      'tinitia',
      'dydxcosmos',
      'tdydxcosmos',
      'kavacosmos',
      'tkavacosmos',
      'mantra',
      'tmantra',
    ];
    memoCoins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.SUPPORTS_MEMO).should.eql(true);
    });
  });

  it('should have SUPPORTS_MEMO on every non-token cosmos-like coin', () => {
    coins.forEach((coin) => {
      if (!coin.isToken && coin.features.includes(CoinFeature.COSMOS_LIKE_COINS)) {
        coin.features.includes(CoinFeature.SUPPORTS_MEMO).should.eql(true);
      }
    });
  });

  it('should not have SUPPORTS_MEMO on non-memo coins', () => {
    const nonMemoCoins = ['btc', 'tbtc', 'eth', 'hteth', 'algo', 'tempo'];
    nonMemoCoins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.SUPPORTS_MEMO).should.eql(false);
    });
  });
});

describe('Custody Bulk Withdrawal Features', () => {
  it('should have CUSTODY_BULK_TRANSACTION feature for appropriate coins', () => {
    const custodyBulkWithdrawalCoins = [
      'sui',
      'tsui',
      'bera',
      'tbera',
      'baby',
      'tbaby',
      'eth',
      'hteth',
      'asi',
      'tasi',
      'cronos',
      'tcronos',
      'initia',
      'tinitia',
      'thash',
      'hash',
      'bch',
      'tbch',
    ];
    custodyBulkWithdrawalCoins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.CUSTODY_BULK_TRANSACTION).should.eql(true);
    });
  });
});

describe('Eip1559 coins', () => {
  const eip1559Coins = [
    'avaxc',
    'tavaxc',
    'eth',
    'teth',
    'gteth',
    'hteth',
    'hteth:bgerchv2',
    'celo',
    'tcelo',
    'arbeth',
    'tarbeth',
    'opeth',
    'topeth',
    'polygon',
    'tpolygon',
    'zketh',
    'tzketh',
    'bera',
    'tbera',
    'oas',
    'toas',
    'coredao',
    'tcoredao',
  ];
  it('should have EIP1559 feature', () => {
    eip1559Coins.forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.EIP1559).should.eql(true);
    });
  });
});

describe('Sui testnet USDC underlying asset', () => {
  it('maps tsui:usdc and ofctsui:usdc to the mainnet sui:usdc underlying asset', () => {
    coins.get('tsui:usdc').asset.should.equal(UnderlyingAsset['sui:usdc']);
    coins.get('ofctsui:usdc').asset.should.equal(UnderlyingAsset['sui:usdc']);
  });
});

describe('Liquid Staking Features', () => {
  it('should have LIQUID_STAKING feature for true LST assets', () => {
    [
      'reth-rocket',
      'ofcreth-rocket',
      'near:stnear',
      'tnear:stnear',
      'ofcnear:stnear',
      'ofctnear:stnear',
      'sol:jsol',
      'sol:stsol',
      'ofcsol:jsol',
    ].forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.LIQUID_STAKING).should.eql(true);
    });
  });
});

describe('ADA RealFi USDrf staking', () => {
  it('should have STAKING feature for stakeable USDr tokens', () => {
    ['ada:usdr', 'tada:usdr'].forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.STAKING).should.eql(true);
      coin.features.includes(CoinFeature.STABLECOIN).should.eql(true);
    });
  });

  it('should not mark sUSDr as stakeable', () => {
    ['ada:susdr', 'tada:susdr'].forEach((coinName) => {
      const coin = coins.get(coinName);
      coin.features.includes(CoinFeature.STAKING).should.eql(false);
    });
  });
});

describe('create token map using config details', () => {
  it('should create a valid token map from AmsTokenConfig', () => {
    const tokenMap = createTokenMapUsingConfigDetails(amsTokenConfig);
    Object.keys(amsTokenConfig).forEach((tokenName) => {
      const token = tokenMap.get(tokenName);
      const tokenFromStaticCoinMap = coins.get(tokenName);
      const { network: tokenNetwork, ...tokenRest } = token;
      const { network: staticNetwork, ...staticRest } = tokenFromStaticCoinMap;
      tokenRest.should.deepEqual(staticRest);
      JSON.stringify(tokenNetwork).should.eql(JSON.stringify(staticNetwork));
    });
  });

  it('should not refresh a known token whose non-whitelisted fields differ in the ams coin map', () => {
    // decimalPlaces and baseUnit are outside the whitelist, so the stale AMS record is
    // rejected and the statics coin survives in both the global and the returned map
    const tokenName = 'thbar:usdc';
    const staticCoin = coins.get(tokenName);
    const tokenMap = createTokenMapUsingConfigDetails(incorrectAmsTokenConfig);
    tokenMap.get(tokenName).should.equal(staticCoin);
    coins.get(tokenName).should.equal(staticCoin);
    staticCoin.decimalPlaces.should.not.eql(incorrectAmsTokenConfig[tokenName][0].decimalPlaces);
  });

  it('should create a coin map and get formatted tokens from it', () => {
    const coinMap = createTokenMapUsingConfigDetails(amsTokenConfigWithCustomToken);
    const formattedTokens = getFormattedTokens(coinMap);
    formattedTokens.bitcoin.should.deepEqual(tokens.bitcoin);
    formattedTokens.testnet.eth.should.not.deepEqual(tokens.testnet.eth);
    formattedTokens.testnet.eth.tokens.some((token) => token.type === 'hteth:faketoken').should.eql(true);
    formattedTokens.testnet.ofc.tokens.some((token) => token.type === 'ofcterc2').should.eql(true);
  });

  it('should not create an base coin object in coin map for token with unsupported network', () => {
    const tokenMap = createTokenMapUsingTrimmedConfigDetails(amsTokenWithUnsupportedNetwork);
    tokenMap.has('hteth:faketoken').should.eql(false);
  });

  it('should create a coin map using reduced token config details', () => {
    const coinMap1 = createTokenMapUsingTrimmedConfigDetails(reducedAmsTokenConfig);
    const amsToken1 = coinMap1.get('hteth:faketoken');
    const amsOfcToken1 = coinMap1.get('ofcterc2');
    const coinMap2 = createTokenMapUsingConfigDetails(amsTokenConfigWithCustomToken);
    const amsToken2 = coinMap2.get('hteth:faketoken');
    const amsOfcToken2 = coinMap2.get('ofcterc2');
    const { network: tokenNetwork1, ...tokenRest1 } = amsToken1;
    const { network: tokenNetwork2, ...tokenRest2 } = amsToken2;
    const { network: tokenNetwork3, ...tokenRest3 } = amsOfcToken1;
    const { network: tokenNetwork4, ...tokenRest4 } = amsOfcToken2;
    tokenRest1.should.deepEqual(tokenRest2);
    tokenRest3.should.deepEqual(tokenRest4);
    JSON.stringify(tokenNetwork1).should.eql(JSON.stringify(tokenNetwork2));
    JSON.stringify(tokenNetwork3).should.eql(JSON.stringify(tokenNetwork4));
  });

  it('should be able to add single ams token into coin map', () => {
    const coinMap = CoinMap.fromCoins([]);
    const staticsCoin = createToken(amsTokenConfigWithCustomToken['hteth:faketoken'][0]);
    if (staticsCoin) {
      coinMap.addCoin(staticsCoin);
    }
    coinMap.has('hteth:faketoken').should.be.true();
  });

  it('should be able to create token config of a single base coin', () => {
    const tokenName = 'hteth:faketoken';
    const coinMap = createTokenMapUsingTrimmedConfigDetails(reducedAmsTokenConfig);
    const amsTokenConfig = reducedAmsTokenConfig[tokenName][0];
    const amsToken = coinMap.get('hteth:faketoken');
    const tokenConfig = getFormattedTokenConfigForCoin(amsToken);
    tokenConfig?.should.not.be.undefined();
    tokenConfig?.should.deepEqual({
      type: tokenName,
      coin: 'hteth',
      network: 'Testnet',
      name: amsTokenConfig.fullName,
      decimalPlaces: amsTokenConfig.decimalPlaces,
      tokenContractAddress: amsTokenConfig.contractAddress.toLowerCase(),
    });
  });

  it('returns the existing coin untouched for a known record (createToken is pure)', () => {
    // refresh ownership moved to the map builders: createToken must never mutate
    // the global coin map for a record that is already known to statics
    const tokenName = 'thbar:usdc';
    const staticCoin = coins.get(tokenName);
    const returned = createToken(incorrectAmsTokenConfig[tokenName][0]);
    returned?.should.equal(staticCoin);
    coins.get(tokenName).should.equal(staticCoin);
    coins.get(tokenName).decimalPlaces.should.eql(staticCoin.decimalPlaces);
  });

  it('should be able to create base coin from trimmed token config', () => {
    const tokenName = 'hteth:faketoken';
    const reducedTokenConfig = reducedAmsTokenConfig[tokenName][0];
    const token = createTokenUsingTrimmedConfigDetails(reducedTokenConfig);
    token?.should.not.be.undefined();
    token?.name.should.eql(reducedTokenConfig.name);
    token?.decimalPlaces.should.eql(reducedTokenConfig.decimalPlaces);
    const bgerchToken = coins.get('bgerch');
    const bgerchNetwork = bgerchToken?.network;
    JSON.stringify(bgerchNetwork).should.eql(JSON.stringify(token?.network));
  });

  it('should create every token grouped under the same family key, not just the first', () => {
    const coinMap = createTokenMapUsingTrimmedConfigDetails(multipleTokensSameFamilyConfig);
    coinMap.has('hteth:faketoken').should.eql(true);
    coinMap.has('hteth:faketoken2').should.eql(true);
    coinMap.has('hteth:faketoken3').should.eql(true);
  });

  it('should form base coin for tokens of all the chains', () => {
    const coinMap = createTokenMapUsingTrimmedConfigDetails(reducedTokenConfigForAllChains);
    for (const tokenName of Object.keys(reducedTokenConfigForAllChains)) {
      const coinMapToken = coinMap.get(tokenName);
      const tokenConfig = reducedTokenConfigForAllChains[tokenName][0];
      const networkName = tokenConfig.network.name;
      const networkNameMap = new Map(
        Object.values(Networks).flatMap((networkType) =>
          Object.values(networkType).map((network) => [network.name, network])
        )
      );
      const network = networkNameMap.get(networkName);
      JSON.stringify(coinMapToken?.network).should.eql(JSON.stringify(network));
      for (const entries of Object.entries(tokenConfig)) {
        const [key, value] = entries;
        if (key === 'network' || key === 'additionalFeatures' || key === 'excludedFeatures') {
          continue;
        }
        coinMapToken?.[key].should.eql(value);
      }
    }
  });

  it('should create tokens for all EVM coins using createToken', () => {
    const evmCoinTokens = allCoinsAndTokens
      .filter((coin) => coin.isToken && coins.get(coin.family)?.features.includes(CoinFeature.SUPPORTS_ERC20))
      .map((coin) => coin);

    for (const coin of evmCoinTokens) {
      const token = createToken(coin);
      token?.should.not.be.undefined();
      token?.name.should.eql(coin.name);
      token?.family.should.eql(coin.family);
      token?.decimalPlaces.should.eql(coin.decimalPlaces);
      if (token instanceof EthLikeErc20Token) {
        const erc20Coin = coin as Erc20Coin;
        (token as EthLikeErc20Token).tokenContractAddress.should.eql(erc20Coin.contractAddress);
      }
    }
  });

  it('should create ERC721 tokens for all coins supporting ERC721 using createToken', () => {
    // Get all ERC721 token configs from allCoinsAndTokens that support ERC721
    const erc721TokenConfigs = allCoinsAndTokens
      .filter(
        (coin) =>
          coin.isToken &&
          coins.get(coin.family).features.includes(CoinFeature.SUPPORTS_ERC721) &&
          coin.asset === UnderlyingAsset.ERC721
      )
      .map((coin) => coin);

    for (const tokenConfig of erc721TokenConfigs) {
      const token = createToken(tokenConfig);
      token?.should.not.be.undefined();
      if (token) {
        token.name.should.eql(tokenConfig.name);
        token.family.should.eql(tokenConfig.family);
        token.decimalPlaces.should.eql(0); // ERC721 tokens are non-divisible
        token.asset.should.eql(UnderlyingAsset.ERC721);
        token.isToken.should.eql(true);

        // Verify contract address matches for ERC721 tokens
        if ('contractAddress' in token && 'contractAddress' in tokenConfig) {
          (token as unknown as { contractAddress: string }).contractAddress.should.eql(
            (tokenConfig as unknown as { contractAddress: string }).contractAddress
          );
        }
      }
    }
  });
  describe('zkSync Era Features', function () {
    it('should have ZKSYNCERA_FEATURES for zksyncera', function () {
      const coin = coins.get('zksyncera');
      coin.features.should.containDeep([
        CoinFeature.SHARED_EVM_SIGNING,
        CoinFeature.SHARED_EVM_SDK,
        CoinFeature.EVM_COMPATIBLE_IMS,
        CoinFeature.EVM_COMPATIBLE_UI,
        CoinFeature.EVM_COMPATIBLE_WP,
        CoinFeature.SUPPORTS_ERC20,
        CoinFeature.EVM_NON_BITGO_RECOVERY,
        CoinFeature.EVM_UNSIGNED_SWEEP_RECOVERY,
        CoinFeature.USES_NON_PACKED_ENCODING_FOR_TXDATA,
        CoinFeature.ETH_ROLLUP_CHAIN,
      ]);
    });

    it('should have TSS_COLD but not MULTISIG_COLD for zksyncera (tss cold only)', function () {
      const coin = coins.get('zksyncera');
      coin.features.includes(CoinFeature.MULTISIG_COLD).should.equal(false);
      coin.features.includes(CoinFeature.TSS_COLD).should.equal(true);
    });
  });

  describe('zkSync Era Coins', function () {
    it('should have zksyncera coin with correct properties', function () {
      const coin = coins.get('zksyncera');
      coin.should.not.be.undefined();
      coin.family.should.equal(CoinFamily.ZKSYNCERA);
      coin.network.should.deepEqual(Networks.main.zkSyncEra);
      coin.decimalPlaces.should.equal(18);
      coin.baseUnit.should.equal(BaseUnit.ETH);
      coin.asset.should.equal(UnderlyingAsset.ZKSYNCERA);
    });

    it('should have tzksyncera testnet coin with correct properties', function () {
      const coin = coins.get('tzksyncera');
      coin.should.not.be.undefined();
      coin.family.should.equal(CoinFamily.ZKSYNCERA);
      coin.network.should.deepEqual(Networks.test.zkSyncEra);
      coin.decimalPlaces.should.equal(18);
      coin.baseUnit.should.equal(BaseUnit.ETH);
      coin.asset.should.equal(UnderlyingAsset.ZKSYNCERA);
    });

    it('should return zksyncera from chainId 324', function () {
      const coinName = coins.coinNameFromChainId(324);
      should(coinName).equal('zksyncera');
    });

    it('should return tzksyncera from chainId 300', function () {
      const coinName = coins.coinNameFromChainId(300);
      should(coinName).equal('tzksyncera');
    });

    it('should associate zketh ERC20 tokens with the zksyncera network and family', function () {
      const mainnetToken = coins.get('zketh:link');
      mainnetToken.family.should.equal(CoinFamily.ZKSYNCERA);
      mainnetToken.network.should.deepEqual(Networks.main.zkSyncEra);
      mainnetToken.isToken.should.equal(true);

      const zkToken = coins.get('zketh:zk');
      zkToken.family.should.equal(CoinFamily.ZKSYNCERA);
      zkToken.network.should.deepEqual(Networks.main.zkSyncEra);

      const testnetToken = coins.get('tzketh:link');
      testnetToken.family.should.equal(CoinFamily.ZKSYNCERA);
      testnetToken.network.should.deepEqual(Networks.test.zkSyncEra);

      const tmtToken = coins.get('tzketh:tmt');
      tmtToken.family.should.equal(CoinFamily.ZKSYNCERA);
      tmtToken.network.should.deepEqual(Networks.test.zkSyncEra);
      tmtToken.fullName.should.equal('Test Mintable Token');
      tmtToken.isToken.should.equal(true);
    });
  });
});

describe('getNetworkFeatures EVM fallback (drift guard)', () => {
  it('should statically include every mainnet SUPPORTS_ERC20 family in networkFeatureMapForTokens before registerErc20Families runs', () => {
    const erc20Coins = allCoinsAndTokens.filter(
      (coin) =>
        !coin.isToken && coin.network.type === NetworkType.MAINNET && coin.features.includes(CoinFeature.SUPPORTS_ERC20)
    );

    erc20Coins.forEach((coin) => {
      Boolean(STATIC_NETWORK_FEATURE_FAMILIES[coin.family]).should.eql(
        true,
        `Expected ${coin.family} (CoinFeature.SUPPORTS_ERC20) to be statically listed in networkFeatureMapForTokens so botTokens.ts can resolve getTokenFeatures('${coin.family}') at module load`
      );
      const features = getNetworkFeatures(coin.family);
      features?.should.not.be.undefined();
      const expected = coin.features.includes(CoinFeature.EIP1559)
        ? EVM_TOKEN_FEATURES
        : EVM_TOKEN_FEATURES_NON_EIP1559;
      features?.should.deepEqual(expected);
    });

    getNetworkFeatures('baseeth')?.should.deepEqual(EVM_TOKEN_FEATURES);
    getNetworkFeatures('chiliz')?.should.deepEqual(EVM_TOKEN_FEATURES);
    getNetworkFeatures('prividiumeth')?.should.deepEqual(EVM_TOKEN_FEATURES_NON_EIP1559);
    // Monad tokens are AccountCoin-derived and need account-model, which EVM_TOKEN_FEATURES lacks.
    const monFeatures = getNetworkFeatures('mon');
    should.exist(monFeatures, 'expected mon to be listed in networkFeatureMapForTokens');
    monFeatures?.should.deepEqual([...AccountCoin.DEFAULT_FEATURES, CoinFeature.EIP1559]);
  });
});

describe('AMS token feature composition for EVM fallback families (drift guard)', () => {
  function trimmedConfigFor(family: string, networkName: string): TrimmedAmsTokenConfig {
    return {
      id: 'f1a6f7d2-5c1e-4b9a-8f0d-1e2a3b4c5d6f',
      fullName: `${family} Faketoken`,
      name: `t${family}:faketoken`,
      prefix: '',
      suffix: `T${family.toUpperCase()}:FAKETOKEN`,
      baseUnit: 'wei',
      kind: 'crypto',
      family,
      isToken: true,
      decimalPlaces: 18,
      asset: `t${family}:faketoken`,
      primaryKeyCurve: 'secp256k1',
      contractAddress: '0x1234567890abcdef1234567890abcdef12345678',
      network: { name: networkName },
      additionalFeatures: [CoinFeature.STAKING],
      excludedFeatures: [CoinFeature.SHARED_EVM_SDK],
    };
  }

  it('should compose EVM_TOKEN_FEATURES + additionalFeatures - excludedFeatures for baseeth (EIP1559-supporting fallback family)', () => {
    const token = createTokenUsingTrimmedConfigDetails(trimmedConfigFor('baseeth', 'BaseChainTestnet'));
    token?.should.not.be.undefined();

    const expectedFeatures = new Set(EVM_TOKEN_FEATURES);
    expectedFeatures.add(CoinFeature.STAKING);
    expectedFeatures.delete(CoinFeature.SHARED_EVM_SDK);

    token?.features.should.have.length(expectedFeatures.size);
    expectedFeatures.forEach((feature) => token?.features.should.containEql(feature));
    token?.features.should.not.containEql(CoinFeature.SHARED_EVM_SDK);
  });

  it('should compose EVM_TOKEN_FEATURES_NON_EIP1559 + additionalFeatures - excludedFeatures for prividiumeth (non-EIP1559 fallback family)', () => {
    const token = createTokenUsingTrimmedConfigDetails(trimmedConfigFor('prividiumeth', 'Prividium Ethereum Testnet'));
    token?.should.not.be.undefined();

    const expectedFeatures = new Set(EVM_TOKEN_FEATURES_NON_EIP1559);
    expectedFeatures.add(CoinFeature.STAKING);
    expectedFeatures.delete(CoinFeature.SHARED_EVM_SDK);

    token?.features.should.have.length(expectedFeatures.size);
    expectedFeatures.forEach((feature) => token?.features.should.containEql(feature));
    token?.features.should.not.containEql(CoinFeature.EIP1559);
    token?.features.should.not.containEql(CoinFeature.SHARED_EVM_SDK);
  });

  it('should build a dynamically onboarded mon token with the account-model default (CECHO-2793)', () => {
    // Before the mon entry existed, getNetworkFeatures('mon') was undefined, so this call
    // silently returned undefined and any consumer deriving features from statics produced a
    // token without account-model (MissingRequiredCoinFeatureError at injection time).
    const token = createTokenUsingTrimmedConfigDetails(trimmedConfigFor('mon', 'MonadTestnet'));
    should.exist(token, 'expected createTokenUsingTrimmedConfigDetails to build a mon token');

    const features = token ? token.features : [];
    token?.family.should.equal('mon');
    features.should.containEql(CoinFeature.ACCOUNT_MODEL);
    features.should.containEql(CoinFeature.EIP1559);
    features.should.containEql(CoinFeature.STAKING);
    features.should.not.containEql(CoinFeature.SHARED_EVM_SDK);
  });
});

describe('create token map contract address de-duplication', () => {
  function firstStaticErc20(): Readonly<Erc20Coin> {
    for (const [, coin] of coins) {
      if (coin instanceof Erc20Coin) {
        return coin as Readonly<Erc20Coin>;
      }
    }
    throw new Error('expected at least one static ERC20 token in the coin map');
  }

  function collidingAmsConfig(
    staticToken: Readonly<Erc20Coin>,
    name: string,
    id: string
  ): Parameters<typeof createTokenMapUsingConfigDetails>[0] {
    return {
      [name]: [
        {
          id,
          fullName: 'Colliding AMS Token',
          name,
          prefix: '',
          suffix: name.toUpperCase(),
          baseUnit: 'wei',
          kind: 'crypto',
          family: staticToken.family,
          isToken: true,
          features: [...staticToken.features],
          decimalPlaces: staticToken.decimalPlaces,
          asset: name,
          network: staticToken.network,
          primaryKeyCurve: 'secp256k1',
          contractAddress: staticToken.contractAddress,
        },
      ],
    } as unknown as Parameters<typeof createTokenMapUsingConfigDetails>[0];
  }

  const collidingName = 'eth:cshld976colliding';
  const collidingId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

  it('uses a name and id not already in the static coin map', () => {
    coins.has(collidingName).should.eql(false);
    coins.has(collidingId).should.eql(false);
  });

  it('skips an AMS token that reuses an existing static contract address under a different name', () => {
    const staticToken = firstStaticErc20();
    const config = collidingAmsConfig(staticToken, collidingName, collidingId);

    let tokenMap: CoinMap | undefined;
    (() => {
      tokenMap = createTokenMapUsingConfigDetails(config);
    }).should.not.throw();

    (tokenMap as CoinMap).has(collidingName).should.eql(false);
    (tokenMap as CoinMap).has(staticToken.name).should.eql(true);
  });

  it('skips second AMS token that reuses a contract address already claimed by a first AMS token', () => {
    const staticToken = firstStaticErc20();
    const sharedContractAddress = '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef';
    const amsNameA = 'eth:ams-only-a-976';
    const amsIdA = 'cccccccc-dddd-4eee-8fff-000000000001';
    const amsNameB = 'eth:ams-only-b-976';
    const amsIdB = 'cccccccc-dddd-4eee-8fff-000000000002';

    const makeConfig = (name: string, id: string): Parameters<typeof createTokenMapUsingConfigDetails>[0] =>
      ({
        [name]: [
          {
            id,
            fullName: 'AMS-only Token',
            name,
            prefix: '',
            suffix: name.toUpperCase(),
            baseUnit: 'wei',
            kind: 'crypto',
            family: staticToken.family,
            isToken: true,
            features: [...staticToken.features],
            decimalPlaces: staticToken.decimalPlaces,
            asset: name,
            network: staticToken.network,
            primaryKeyCurve: 'secp256k1',
            contractAddress: sharedContractAddress,
          },
        ],
      } as unknown as Parameters<typeof createTokenMapUsingConfigDetails>[0]);

    const config = { ...makeConfig(amsNameA, amsIdA), ...makeConfig(amsNameB, amsIdB) };

    let tokenMap: CoinMap | undefined;
    (() => {
      tokenMap = createTokenMapUsingConfigDetails(config);
    }).should.not.throw();

    const map = tokenMap as CoinMap;
    const hasA = map.has(amsNameA);
    const hasB = map.has(amsNameB);
    // Exactly one of the two AMS tokens wins; the second with the same address is skipped.
    (hasA || hasB).should.eql(true, 'first AMS token should be accepted');
    (hasA && hasB).should.eql(false, 'second AMS token with duplicate address should be skipped');
  });
});

describe('DynamicCoin and dynamic base chain support', function () {
  describe('createToken with dynamic base chain', function () {
    it('should return a DynamicCoin when isToken is false with a BaseNetwork instance', function () {
      const config = dynamicBaseChainFullConfig['mydynchain'][0];
      const coin = createToken(config);
      coin.should.not.be.undefined();
      coin.should.be.instanceOf(DynamicCoin);
      coin.isToken.should.equal(false);
      coin.name.should.equal('mydynchain');
      coin.decimalPlaces.should.equal(18);
      coin.network.should.be.instanceOf(BaseNetwork);
      Object.isFrozen(coin).should.be.true();
    });

    it('should resolve network from a JSON string via getNetwork', function () {
      const config = {
        ...dynamicBaseChainFullConfig['mydynchain'][0],
        network: JSON.stringify({ name: 'AmsJsonNet', type: 'testnet', family: 'mydynfamily' }),
      };
      const coin = createToken(config);
      coin.should.not.be.undefined();
      coin.should.be.instanceOf(DynamicCoin);
      coin.network.name.should.equal('AmsJsonNet');
    });

    it('should return undefined when network cannot be resolved', function () {
      const config = {
        ...dynamicBaseChainFullConfig['mydynchain'][0],
        network: 'NonExistentNetwork',
      };
      const coin = createToken(config);
      should(coin).be.undefined();
    });
  });

  describe('createTokenMapUsingTrimmedConfigDetails with base chains', function () {
    before(function () {
      try {
        registerNetwork(dynamicTestNetwork);
      } catch {
        // already registered from a prior test run in the same process
      }
    });

    it('should include a dynamic base chain when its network is pre-registered', function () {
      const coinMap = createTokenMapUsingTrimmedConfigDetails(trimmedDynamicBaseChainConfig);
      coinMap.has('mydynchain').should.be.true();
      const coin = coinMap.get('mydynchain');
      coin.features.should.containDeep(['account-model']);
    });

    it('should skip a base chain whose network is not pre-registered', function () {
      const config = {
        mydynchain2: [
          {
            ...trimmedDynamicBaseChainConfig['mydynchain'][0],
            name: 'mydynchain2',
            network: { name: 'UnregisteredXYZ' },
          },
        ],
      };
      const coinMap = createTokenMapUsingTrimmedConfigDetails(config);
      coinMap.has('mydynchain2').should.be.false();
    });

    it('should return undefined when the coin already exists in the static coin map', function () {
      const config = {
        ...trimmedDynamicBaseChainConfig['mydynchain'][0],
        name: 'btc',
        id: 'btc',
        isToken: false,
      };
      const coin = createTokenUsingTrimmedConfigDetails(config);
      should(coin).be.undefined();
    });
  });

  describe('identity-guarded coin refresh (CSHLD-1957)', function () {
    // Fixture built from a captured AMS assetsList payload: EVERY base chain with
    // its exact details, plus one token per family, preferring a token that already
    // exists in statics so the replace path is exercised. If the baseChainParity
    // test below fails, statics base chains changed — regenerate the fixture from
    // a live /api/v1/assets/list/testnet response.
    const amsFixture = require('./fixtures/amsBaseChainsAndFamilyTokens.json') as Record<
      string,
      TrimmedAmsTokenConfig[]
    >;
    const fixtureBaseChainNames = Object.keys(amsFixture).filter((name) => amsFixture[name][0]?.isToken === false);
    const fixtureTokenNames = Object.keys(amsFixture).filter((name) => amsFixture[name][0]?.isToken === true);

    it('fixture base chains exactly match the statics testnet base chain set', function () {
      // canary: statics base chains are the poison vectors of the CSHLD-1957
      // regression, so the fixture must track them 1:1 (name and id)
      const staticsTestnetBaseChains = new Map<string, Readonly<BaseCoin>>();
      coins.forEach((coin, name) => {
        if (!coin.isToken && coin.network.type === NetworkType.TESTNET) {
          staticsTestnetBaseChains.set(name, coin);
        }
      });
      fixtureBaseChainNames.forEach((name) => {
        const staticsCoin = staticsTestnetBaseChains.get(name);
        should.exist(staticsCoin, `fixture base chain ${name} is not in statics`);
        staticsCoin.id.should.equal(amsFixture[name][0].id);
      });
      staticsTestnetBaseChains.forEach((coin, name) => {
        should.exist(amsFixture[name], `statics testnet base chain ${name} is missing from the fixture`);
      });
    });

    it('does not replace a known base chain matched by a valid AMS id', function () {
      // Regression: statics 2138 swapped tlnbtc's LightningCoin for a DynamicCoin
      // when the AMS record carried a valid UUID. The real staging AMS id is used.
      const before = coins.get('tlnbtc');
      const refreshed = createToken({
        id: '3cbabaa7-a063-4db3-b3a8-ea8cc38033e5',
        name: 'tlnbtc',
        fullName: 'Testnet Lightning Bitcoin',
        family: 'lnbtc',
        decimalPlaces: before.decimalPlaces,
        asset: before.asset,
        isToken: false,
        network: { name: before.network.name },
      });
      should.exist(refreshed);
      refreshed.should.equal(before);
      coins.get('tlnbtc').should.equal(before);
      coins.get('tlnbtc').constructor.should.equal(before.constructor);
    });

    it('refreshes a known token with an AMS name and preserves its class', function () {
      // name is whitelisted, so an AMS rename must replace the statics record under the
      // new name (matched by id) without leaving the old name registered
      const before = coins.get('tsol:usdc');
      const renamedTokenName = 'tsol:usdc-ams-renamed';
      try {
        const coinMap = createTokenMapUsingConfigDetails({
          'tsol:usdc': [
            {
              id: before.id,
              name: renamedTokenName,
              fullName: before.fullName,
              // suffix defaults to the upper-cased name when absent, which would change on rename
              prefix: before.prefix,
              suffix: before.suffix,
              family: before.family,
              decimalPlaces: before.decimalPlaces,
              asset: before.asset,
              isToken: true,
              network: before.network,
              tokenAddress: before.tokenAddress,
              contractAddress: before.contractAddress,
              features: before.features as string[],
            },
          ],
        });
        coins.get(renamedTokenName).should.not.equal(before);
        coins.get(renamedTokenName).constructor.should.equal(before.constructor);
        coins.has('tsol:usdc').should.equal(false);
        // the returned map mirrors the record the global map now holds
        coinMap.get(renamedTokenName).should.equal(coins.get(renamedTokenName));
        coinMap.has('tsol:usdc').should.equal(false);
      } finally {
        // restore the statics record so other tests see pristine data
        coins.replace(before);
      }
      coins.get('tsol:usdc').should.equal(before);
      coins.has(renamedTokenName).should.equal(false);
    });

    it('rejects a same-id replacement that changes the coin class', function () {
      const usdc = coins.get('tsol:usdc');
      // Unknown name/id, so createToken builds it without touching the map. The
      // spread clone carries usdc's id with a different prototype — exactly the
      // class-swapping replacement CoinMap.replace must refuse.
      const impostor = createToken({
        id: '00000000-0000-4000-8000-000000000001',
        name: 'sol:classmismatch',
        fullName: 'Class Mismatch Impostor',
        family: 'sol',
        decimalPlaces: 6,
        asset: 'sol:classmismatch' as unknown as UnderlyingAsset,
        isToken: true,
        network: Networks.main.sol,
        tokenAddress: 'GqivH1VnEGdbuGMPz6B4qZ4GeRyyX6JZciUW6CUnRM3C',
      });
      should.exist(impostor);
      const idThief = { ...impostor, id: usdc.id } as unknown as Readonly<BaseCoin>;
      (() => coins.replace(idThief)).should.throw(CoinClassMismatchError);
      // and with a genuine coin of another class claiming usdc's id — the exact
      // staging failure shape (a real DynamicCoin displacing a real LightningCoin)
      const talgoUsdc = coins.get('talgo:USDC-10458941');
      (() => coins.replace(cloneCoinWithMutations(talgoUsdc, { id: usdc.id }))).should.throw(CoinClassMismatchError);
      coins.get('tsol:usdc').should.equal(usdc);
      coins.get('talgo:USDC-10458941').should.equal(talgoUsdc);
    });

    it('does not refresh a known token whose identity fields differ', function () {
      // id, name and contract address are immutable: an AMS record that redefines
      // any of them is rejected by the guard and both maps keep the statics coin
      const before = coins.get('tsol:usdc');
      const coinMap = createTokenMapUsingConfigDetails({
        [before.name]: [
          {
            id: before.id,
            name: before.name,
            fullName: 'USDC Impostor Mint',
            family: before.family,
            decimalPlaces: before.decimalPlaces,
            asset: before.asset,
            isToken: true,
            network: before.network,
            tokenAddress: 'GqivH1VnEGdbuGMPz6B4qZ4GeRyyX6JZciUW6CUnRM3C',
          },
        ],
      });
      coins.get('tsol:usdc').should.equal(before);
      coinMap.get('tsol:usdc').should.equal(before);

      // same name but a re-issued id — matched via name, still refused
      const reidentifiedMap = createTokenMapUsingConfigDetails({
        [before.name]: [
          {
            id: '00000000-0000-4000-8000-000000000002',
            name: before.name,
            fullName: 'USDC Re-identified',
            family: before.family,
            decimalPlaces: before.decimalPlaces,
            asset: before.asset,
            isToken: true,
            network: before.network,
            tokenAddress: before.tokenAddress,
          },
        ],
      });
      coins.get('tsol:usdc').should.equal(before);
      reidentifiedMap.get('tsol:usdc').should.equal(before);
    });

    it('rejects replacements that change a field outside the whitelist', function () {
      // only name and features may change, so a replacement differing in any other
      // field must be refused with the map untouched
      const usdc = coins.get('tsol:usdc');
      // replace is keyed by id, so a changed id never reaches the field comparison
      // through replace — exercise the exported guard directly for that field
      (() =>
        assertImmutableFieldsUnchanged(
          usdc,
          cloneCoinWithMutations(usdc, { id: '00000000-0000-4000-8000-000000000003' })
        )).should.throw(CoinImmutableFieldsMismatchError);
      (() => coins.replace(cloneCoinWithMutations(usdc, { alias: 'tsol-usdc-migrated' }))).should.throw(
        CoinImmutableFieldsMismatchError
      );
      (() =>
        coins.replace(
          cloneCoinWithMutations(usdc, { contractAddress: 'GqivH1VnEGdbuGMPz6B4qZ4GeRyyX6JZciUW6CUnRM3C' })
        )).should.throw(CoinImmutableFieldsMismatchError);
      // solana addresses are base58, so a case-only difference is a different address
      (() =>
        coins.replace(
          cloneCoinWithMutations(usdc, { contractAddress: String(usdc.contractAddress).toLowerCase() })
        )).should.throw(CoinImmutableFieldsMismatchError);
      (() => coins.replace(cloneCoinWithMutations(usdc, { decimalPlaces: usdc.decimalPlaces + 1 }))).should.throw(
        CoinImmutableFieldsMismatchError
      );
      (() => coins.replace(cloneCoinWithMutations(usdc, { fullName: 'Renamed Full Name' }))).should.throw(
        CoinImmutableFieldsMismatchError
      );
      // both alias directions on a coin that carries an alias
      const talgoUsdc = coins.get('talgo:USDC-10458941');
      (() => coins.replace(cloneCoinWithMutations(talgoUsdc, { alias: 'talgo:10458941-renamed' }))).should.throw(
        CoinImmutableFieldsMismatchError
      );
      (() => coins.replace(cloneCoinWithMutations(talgoUsdc, { alias: undefined }))).should.throw(
        CoinImmutableFieldsMismatchError
      );
      coins.get('tsol:usdc').should.equal(usdc);
      coins.get('talgo:USDC-10458941').should.equal(talgoUsdc);
    });

    it('allows a replacement that changes only name and features', function () {
      // name and features are the whitelisted fields; the old name must stop resolving
      // once the coin is replaced, and restoring the original must bring it back
      const usdc = coins.get('tsol:usdc');
      const renamed = cloneCoinWithMutations(usdc, { name: 'tsol:usdc-renamed', features: [] });
      try {
        coins.replace(renamed);
        coins.get('tsol:usdc-renamed').should.equal(renamed);
        coins.has('tsol:usdc').should.equal(false);
      } finally {
        coins.replace(usdc);
      }
      coins.get('tsol:usdc').should.equal(usdc);
      coins.has('tsol:usdc-renamed').should.equal(false);
    });

    it('does not refresh a known token whose alias would be dropped', function () {
      // constructToken does not propagate alias, so an AMS refresh of an aliased
      // token builds a replacement without one — the guard must treat that as an
      // alias redefinition ('talgo:10458941' -> 'none') and keep the statics record
      const name = 'talgo:USDC-10458941';
      const before = coins.get(name);
      // address fields live on token subclasses, not BaseCoin — narrow at runtime
      const beforeTokenAddress =
        'tokenAddress' in before && typeof before.tokenAddress === 'string' ? before.tokenAddress : undefined;
      const beforeContractAddress =
        'contractAddress' in before && typeof before.contractAddress === 'string' ? before.contractAddress : undefined;
      const warnings: string[] = [];
      const originalWarn = console.warn;
      console.warn = (...args: unknown[]) => {
        warnings.push(args.map((arg) => String(arg)).join(' '));
      };
      let coinMap: CoinMap;
      try {
        coinMap = createTokenMapUsingConfigDetails({
          [name]: [
            {
              id: before.id,
              name: before.name,
              fullName: before.fullName,
              family: before.family,
              decimalPlaces: before.decimalPlaces,
              asset: before.asset,
              isToken: true,
              network: before.network,
              tokenAddress: beforeTokenAddress,
              contractAddress: beforeContractAddress,
              features: before.features as string[],
            },
          ],
        });
      } finally {
        console.warn = originalWarn;
      }
      coins.get(name).should.equal(before);
      coinMap.get(name).should.equal(before);
      warnings.join('\n').should.match(/alias/);
    });

    it('applies AMS feature updates while preserving identity', function () {
      // features are mutable metadata: the refresh must carry AMS feature updates
      // through while every identity field stays untouched
      const before = coins.get('tsol:usdc');
      const updatedFeatures = (before.features as string[]).slice(0, -1);
      const beforeContractAddress =
        'contractAddress' in before && typeof before.contractAddress === 'string' ? before.contractAddress : undefined;
      try {
        const coinMap = createTokenMapUsingConfigDetails({
          'tsol:usdc': [
            {
              id: before.id,
              name: before.name,
              fullName: before.fullName,
              family: before.family,
              decimalPlaces: before.decimalPlaces,
              asset: before.asset,
              isToken: true,
              network: before.network,
              tokenAddress: before.tokenAddress,
              contractAddress: beforeContractAddress,
              features: updatedFeatures,
            },
          ],
        });
        const after = coins.get('tsol:usdc');
        after.should.not.equal(before);
        after.constructor.should.equal(before.constructor);
        after.features.should.eql(updatedFeatures);
        after.id.should.equal(before.id);
        after.name.should.equal(before.name);
        const afterContractAddress =
          'contractAddress' in after && typeof after.contractAddress === 'string' ? after.contractAddress : undefined;
        afterContractAddress.should.equal(beforeContractAddress);
        coinMap.get('tsol:usdc').should.equal(after);
      } finally {
        coins.replace(before);
      }
      coins.get('tsol:usdc').should.equal(before);
    });

    it('keeps the registered features of a refreshed token and applies additional/excluded on top', function () {
      // the trimmed refresh used to rebuild features from the family defaults, dropping
      // per-token statics features; the base must be the registered coin's feature list
      const before = coins.get('tarbeth:link');
      const additionalFeature = CoinFeature.STABLECOIN; // absent from the statics record
      const excludedFeature = CoinFeature.CUSTODY; // present on the statics record
      const expectedFeatures = [...new Set([...before.features, additionalFeature])].filter(
        (feature) => feature !== excludedFeature
      );
      try {
        const coinMap = createTokenMapUsingTrimmedConfigDetails({
          'tarbeth:link': [
            {
              ...amsFixture['tarbeth:link'][0],
              additionalFeatures: [additionalFeature],
              excludedFeatures: [excludedFeature],
            },
          ],
        });
        const after = coins.get('tarbeth:link');
        after.should.not.equal(before); // the AMS record replaced the statics instance
        after.constructor.should.equal(before.constructor); // the per-chain class survives
        after.features.should.eql(expectedFeatures);
        after.id.should.equal(before.id);
        coinMap.get('tarbeth:link').should.equal(after);
      } finally {
        coins.replace(before);
      }
      coins.get('tarbeth:link').should.equal(before);
    });

    it('refreshes a legacy eth-family token without tripping the class guard', function () {
      // constructToken used to build EthLikeERC20Token for every eth-like family, so
      // refreshing a statics Erc20Coin (the hoodi family) threw CoinClassMismatchError
      // and the refresh silently no-oped; AMS reports the mainnet family ('eth').
      // Only features differ because every other field is outside the whitelist and
      // would be rejected before the class guard is exercised.
      const before = coins.get('hteth:gousd');
      const updatedFeatures = (before.features as string[]).slice(0, -1);
      const beforeContractAddress =
        'contractAddress' in before && typeof before.contractAddress === 'string' ? before.contractAddress : undefined;
      try {
        const coinMap = createTokenMapUsingConfigDetails({
          'hteth:gousd': [
            {
              id: before.id,
              name: before.name,
              fullName: before.fullName,
              family: 'eth',
              decimalPlaces: before.decimalPlaces,
              asset: before.asset,
              isToken: true,
              network: before.network,
              contractAddress: beforeContractAddress,
              features: updatedFeatures,
            },
          ],
        });
        const after = coins.get('hteth:gousd');
        after.should.not.equal(before); // the refresh replaced the statics instance
        after.constructor.should.equal(before.constructor); // Erc20Coin must survive the swap
        after.features.should.eql(updatedFeatures);
        coinMap.get('hteth:gousd').should.equal(after);
      } finally {
        coins.replace(before);
      }
      coins.get('hteth:gousd').should.equal(before);
    });

    it('replaces known family tokens from the fixture in the global map', function () {
      // Replace-behavior test: the fixture carries one token per family, each
      // already known to statics — refreshable families (initializer class matches
      // the statics class) must genuinely swap the global record. Families whose
      // initializer builds a different class are rejected by the guard and keep
      // their statics instance.
      const before = new Map<string, Readonly<BaseCoin>>();
      coins.forEach((coin, name) => before.set(name, coin));
      try {
        const coinMap = createTokenMapUsingTrimmedConfigDetails(amsFixture);
        let replacedCount = 0;
        fixtureTokenNames.forEach((name) => {
          const original = before.get(name);
          const after = coins.getOrUndefined(name);
          should.exist(original);
          should.exist(after);
          if (after === original) return; // guarded rejection — instance preserved
          replacedCount += 1;
          after.constructor.should.equal(original.constructor);
          after.id.should.equal(original.id);
          after.name.should.equal(original.name);
          // the returned map mirrors the record the global map now holds
          coinMap.get(name).should.equal(after);
        });
        replacedCount.should.be.above(0);
      } finally {
        before.forEach((coin, name) => {
          const current = coins.getOrUndefined(name);
          if (current !== coin) {
            coins.replace(coin);
          }
        });
      }
    });

    it('building the fixture map preserves every known base chain and coin class', function () {
      const before = new Map<string, Readonly<BaseCoin>>();
      coins.forEach((coin, name) => before.set(name, coin));
      try {
        const coinMap = createTokenMapUsingTrimmedConfigDetails(amsFixture);
        let baseChainCount = 0;
        before.forEach((coin, name) => {
          const after = coinMap.get(name);
          should.exist(after);
          if (!coin.isToken) {
            // the regression: base chains must keep their exact instance
            baseChainCount += 1;
            after.should.equal(coin);
          } else {
            after.constructor.should.equal(coin.constructor);
          }
          const globalAfter = coins.getOrUndefined(name);
          should.exist(globalAfter);
          if (!coin.isToken) {
            globalAfter.should.equal(coin);
          } else {
            globalAfter.constructor.should.equal(coin.constructor);
          }
        });
        baseChainCount.should.be.above(0);
        // tlnbtc specifically remains the lightning coin class it shipped as
        coinMap.get('tlnbtc').constructor.name.should.equal(before.get('tlnbtc').constructor.name);
      } finally {
        before.forEach((coin, name) => {
          const current = coins.getOrUndefined(name);
          if (current !== coin) {
            coins.replace(coin);
          }
        });
      }
    });
  });
});
