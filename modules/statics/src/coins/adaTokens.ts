import { tadaToken, adaToken } from '../account';
import { CoinFeature, UnderlyingAsset } from '../base';
import { ADA_TOKEN_FEATURES, ADA_TOKEN_FEATURES_EXCLUDE_SINGAPORE } from '../coinFeatures';

export const adaTokens = [
  tadaToken(
    'a7678172-84b3-4c7e-ac46-9875d23a1cb7',
    'tada:water',
    'Test ADA Token',
    0,
    '2533cca6eb42076e144e9f2772c390dece9fce173bc38c72294b39245741544552',
    'WATER',
    'asset1n69xf60d0760xvn8v2ffd5frvsm0cl2r8hfjf6',
    UnderlyingAsset['tada:water'],
    ADA_TOKEN_FEATURES
  ),
  tadaToken(
    'e5b9f0a3-2ef1-4649-bcf8-b4dd012f908a',
    'tada:tusda',
    'Testnet USDA',
    6,
    '5ec37726eebe67f1db9f84e739b24e9e4dbb4c632a36a50ce74bfc86',
    'USDA',
    'asset1hc9l4ggxu7pgavfgndtn00cwr9uxesrf7ajqq7',
    UnderlyingAsset['tada:tusda'],
    ADA_TOKEN_FEATURES_EXCLUDE_SINGAPORE
  ),
  // CECHO-1969 batch 0818 tokens
  tadaToken(
    '4409cdea-b1c2-4a3d-ab4c-e8583e043916',
    'tada:usdr',
    'Testnet RealFi USDrf',
    6,
    '0684f582b8abeb4236b20688744eca788a61cd9881422a7113637f6b',
    'USDr',
    'asset1phc5mnwh5p5tsqqxuf2mtvcvpsm6f6vjf8ue08',
    UnderlyingAsset['tada:usdr'],
    [...ADA_TOKEN_FEATURES, CoinFeature.STABLECOIN, CoinFeature.STAKING]
  ),
  tadaToken(
    'a84eff6c-4f7e-48b1-a92f-f535dcccc28c',
    'tada:susdr',
    'Testnet RealFi sUSDrf',
    6,
    '0684f582b8abeb4236b20688744eca788a61cd9881422a7113637f6b',
    'sUSDr',
    'asset1vmllsc8gkach2vqh8tqlyj7sl4rk788htll9pq',
    UnderlyingAsset['tada:susdr'],
    [...ADA_TOKEN_FEATURES, CoinFeature.STABLECOIN]
  ),
  adaToken(
    '2d1f9c55-808d-4a6e-b494-62bdb54a16a4',
    'ada:min',
    'Minswap',
    6,
    '29d222ce763455e3d7a09a665ce554f00ac89d2e99a1a83d267170c64d494e',
    'MIN',
    'asset1d9v7aptfvpx7we2la8f25kwprkj2ma5rp6uwzv',
    UnderlyingAsset['ada:min'],
    ADA_TOKEN_FEATURES_EXCLUDE_SINGAPORE
  ),
  adaToken(
    '9b0edf33-71a8-49e3-86a9-1c8a4bc320ef',
    'ada:snek',
    'Snek',
    0,
    '279c909f348e533da5808898f87f9a14bb2c3dfbbacccd631d927a3f534e454b',
    'SNEK',
    'asset108xu02ckwrfc8qs9d97mgyh4kn8gdu9w8f5sxk',
    UnderlyingAsset['ada:snek'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    'a167d1c4-3a18-47fb-946a-02e1aa14079b',
    'ada:wmtx',
    'World Mobile Token X',
    6,
    'e5a42a1a1d3d1da71b0449663c32798725888d2eb0843c4dabeca05a576f726c644d6f62696c65546f6b656e58',
    'WMTX',
    'asset1l2xup5vr08s07lxg5c4kkj7ur624rv5ayzhyc7',
    UnderlyingAsset['ada:wmtx'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    '0ef40586-e63e-4d25-97b8-8a3f2e54c7d6',
    'ada:iag',
    'IAGON',
    6,
    '5d16cc1a177b5d9ba9cfa9793b07e60f1fb70fea1f8aef064415d114494147',
    'IAG',
    'asset1z62wksuv4sjkl24kjgr2sm8tfr4p0cf9p32rca',
    UnderlyingAsset['ada:iag'],
    ADA_TOKEN_FEATURES_EXCLUDE_SINGAPORE
  ),
  adaToken(
    'fc13d676-cf5f-49b4-bb6d-2b5fc95ea174',
    'ada:djed',
    'Djed USD',
    6,
    '8db269c3ec630e06ae29f74bc39edd1f87c819f1056206e879a1cd61446a65644d6963726f555344',
    'DJED',
    'asset15f3ymkjafxxeunv5gtdl54g5qs8ty9k84tq94x',
    UnderlyingAsset['ada:djed'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    '13d88151-de98-409b-ab37-9675234f1124',
    'ada:usda',
    'Anzens USDA Stablecoin',
    6,
    'fe7c786ab321f41c654ef6c1af7b3250a613c24e4213e0425a7ae456',
    'USDA',
    'asset16fq594uun90f2jajmecjcdt4jnsnq7r3jdqsw5',
    UnderlyingAsset['ada:usda'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    'f713e4d8-6b0e-4392-b6f2-828ed8e19b8c',
    'ada:night',
    'NIGHT Token',
    6,
    '0691b2fecca1ac4f53cb6dfb00b7013e561d1f34403b957cbb5af1fa',
    'NIGHT',
    'asset1wd3llgkhsw6etxf2yca6cgk9ssrpva3wf0pq9a',
    UnderlyingAsset['ada:night'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    'ada5c354-acd7-49a5-b739-c1350e91bbc7',
    'ada:usdcx',
    'USDCx',
    6,
    '1f3aec8bfe7ea4fe14c5f121e2a92e301afe414147860d557cac7e34',
    'USDCx',
    'asset1e7eewpjw8ua3f2gpfx7y34ww9vjl63hayn80kl',
    UnderlyingAsset['ada:usdcx'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    '81ba4af5-5a5d-45a3-9b8a-f9e48a5abbef',
    'ada:lcc',
    'Lazy Cat Coin',
    0,
    '03c2eb4f942703fa965df42ba8ac57e27c5e86802d058da63f4d888b4c4343',
    'LCC',
    'asset1pqp0lsp4q8rhx9vpfpw5khfj03v8puda266qrd',
    UnderlyingAsset['ada:lcc'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    'd06d31a3-f5c9-4e2f-96bb-9657e658f581',
    'ada:awlf',
    'AWLF',
    6,
    'a64ea329436e48925c5e41a95721304fda387bf1dd06efd66e47423141574c46',
    'AWLF',
    'asset18fnfgvwhwxasyamptac69t93cxvjfszsqvkamq',
    UnderlyingAsset['ada:awlf'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    '97360499-96fb-485d-a83a-cadd1509f311',
    'ada:asnek',
    'ASNEK',
    6,
    'fe38ef97888dfde0292b7d2ed103543ecf92a419a29634f513a1d71f41534e454b',
    'ASNEK',
    'asset19e9dq59euafqysqugza92jdvwfx882gt2hq5rm',
    UnderlyingAsset['ada:asnek'],
    ADA_TOKEN_FEATURES
  ),
  adaToken(
    '397a7ea8-0439-4f10-a73e-ba02b0d3fa56',
    'ada:usdr',
    'RealFi USDrf',
    6,
    '7d9e4a0ee1a3f5d5ff8159ea91a83310cf2795ee7a87170c7aea05ae',
    'USDr',
    'asset19k6sv4ry9cu7pd25lry27k0crt3x3hyc5zgv3g',
    UnderlyingAsset['ada:usdr'],
    [...ADA_TOKEN_FEATURES_EXCLUDE_SINGAPORE, CoinFeature.STABLECOIN, CoinFeature.STAKING]
  ),
  adaToken(
    'e9d2b3bb-a668-404d-a6bf-bf2dfefed4d2',
    'ada:susdr',
    'RealFi sUSDrf',
    6,
    '7d9e4a0ee1a3f5d5ff8159ea91a83310cf2795ee7a87170c7aea05ae',
    'sUSDr',
    'asset1n3yafcjhhu6dg9hgfs3s7vklz0avg4ygp8dt7z',
    UnderlyingAsset['ada:susdr'],
    [...ADA_TOKEN_FEATURES_EXCLUDE_SINGAPORE, CoinFeature.STABLECOIN]
  ),
];
