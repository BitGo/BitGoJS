describe('BitGoJS in the browser', () => {
  it('Should work', () => {
    const BitGoJS = window['BitGoJS'];
    expect(BitGoJS).toBeTruthy();
  });
});

describe('Coins', () => {
  it('Should work for all coins', () => {
    const BitGoJS = window['BitGoJS'];
    const bitgo = new BitGoJS.BitGo({ env: 'test' });
    // these objects are defined in BitGoJS.Coin, but are not coins in the traditional sense
    // or if statics coins name ("thorchain:rune") doesn't match with class name (Rune)
    const excludedKeys = {
      AbstractUtxoCoin: 1,
      AbstractLightningCoin: 1,
      AdaToken: 1,
      Erc20Token: 1,
      Erc721Token: 1,
      Erc7984Token: 1,
      EthLikeCoin: 1,
      TethLikeCoin: 1,
      OfcToken: 1,
      StellarToken: 1,
      CeloToken: 1,
      EosToken: 1,
      AlgoToken: 1,
      AvaxCToken: 1,
      PolygonToken: 1,
      BscToken: 1,
      ArbethToken: 1,
      OpethToken: 1,
      ZkethToken: 1,
      SuiToken: 1,
      TaoToken: 1,
      PolyxToken: 1,
      BeraToken: 1,
      XrpMptToken: 1,
      XrpToken: 1,
      Rune: 1,
      Trune: 1,
      Tao: 1,
      Ttao: 1,
      AptToken: 1,
      Icp: 1,
      Ticp: 1,
      Iota: 1,
      Tiota: 1,
      Sip10Token: 1,
      SoneiumToken: 1,
      Polyx: 1,
      Tpolyx: 1,
      CoredaoToken: 1,
      EvmCoin: 1,
      Nep141Token: 1,
      WorldToken: 1,
      CosmosSharedCoin: 1,
      VetToken: 1,
      EthLikeErc20Token: 1,
      EthLikeErc721Token: 1,
      HashToken: 1,
      FlrToken: 1,
      MonToken: 1,
      XdcToken: 1,
      JettonToken: 1,
      Tip20Token: 1,
      Fiat: 1,
      allFiatCoins: 1,
      fiatCoins: 1,
      testnetFiatCoins: 1,
    };
    Object.keys(BitGoJS.Coin)
      .filter((coinName) => !excludedKeys[coinName])
      .forEach((coinName) => {
        const coinIdentifier = coinName.toLowerCase();
        const coin = bitgo.coin(coinIdentifier);
        expect(coin).toBeTruthy();
        expect(coin.type).toEqual(coinIdentifier);
      });
  });
});

/**
 * An unsigned testnet wallet PSBT with one p2wsh input and one p2tr (script path) input.
 * The keys are derived from fixed seeds and hold no funds. To regenerate, with `@bitgo/utxo-lib`:
 *
 *   const keys = utxolib.testutil.getDefaultWalletKeys();
 *   const psbt = utxolib.testutil.constructPsbt(
 *     [{ scriptType: 'p2wsh', value: BigInt(200000) }, { scriptType: 'p2tr', value: BigInt(300000) }],
 *     [{ scriptType: 'p2wsh', value: BigInt(450000) }],
 *     utxolib.networks.testnet, keys, 'unsigned', { addGlobalXPubs: true }
 *   );
 *
 * `psbtHex` is `psbt.toHex()`, `userXprv` is `keys.triple[0].toBase58()` and `pubs` are the three
 * `keys.triple[i].neutered().toBase58()`.
 */
const utxoPsbtFixture = {
  psbtHex:
    '70736274ff01008701000000023add2ff8eb0c4a27046fd333e228c1c6920b1fceecfec1bb22290993b5f73b930000000000' +
    'fffffffff609edbf9cce996b52ac7b62b8abe174b0ea278430d24ba5b3d90b05dd62b9720100000000ffffffff01d0dd0600' +
    '000000002200201415396345e9af670745f1e3c74ec853ce12e47f3fc972911a1e341c12596f8e000000004f010488b21e00' +
    '00000000000000003a922e29f0c8eb0db2a60484cbdcb631f6b107c9caae3ffdcf3e7d2ec1f6bcd00312148715f361dab685' +
    'a669d42431e5d6d3f973404dab9c9fd1b950b279ad763404cc18ae084f010488b21e0000000000000000006d1d656d3ddd91' +
    'c194c04565a3603702a21016ced14a265f38982d6275e67b6403d3bac2313a7c6b21cbb11b14b0d10341f922c0a403a8bd8c' +
    '87f0dc820f35af6e04f65cd8694f010488b21e000000000000000000cb04fd63ab34d90fe6466b880e2a02ccf8a863374312' +
    '991af8911b1aaab443340336ef228ffe9b8efffba052c32d334660dd1f8366cf8fe44ae5aa672b6b62909504f2ef03890001' +
    '012b400d0300000000002200204b1ab1ce9838362321329c5899a38f4c4bf83dd7386007bf9a45498d26cd307b0103040100' +
    '0000010569522103199dc3912467b37ff890cc1740c8ef4ac7a50bf3741d99590e905ca3a79c76702102396d5d0c79d779f9' +
    'cf019cea9e81d2576bad476ea87ed634416205605a55ce8f210286de50435e3680740715bfa3f7d41c9620d80d93b2c02672' +
    'f53efa0c6e68d18253ae220602396d5d0c79d779f9cf019cea9e81d2576bad476ea87ed634416205605a55ce8f14cc18ae08' +
    '0000000000000000150000000000000022060286de50435e3680740715bfa3f7d41c9620d80d93b2c02672f53efa0c6e68d1' +
    '8214f65cd86900000000000000001500000000000000220603199dc3912467b37ff890cc1740c8ef4ac7a50bf3741d99590e' +
    '905ca3a79c767014f2ef0389000000000000000015000000000000000001012be093040000000000225120ead76fc4d0167d' +
    '2f31150c1d0b676903b973e8ec091b7873654bb00a339e0275010304000000004215c16355ffcdc512fd8147040f76f91b0d' +
    '556da4eb1e2644f966d0332177e3ff205e2fe55ac689575e10ec0451034f3655a463b08ef17214b5826f955423ce695d8545' +
    '20357a768dec6162ad6816625a40b94a9bf457eab8074298f422b457e40d556ef6ad20cf17a7e31480d90aa4692c42f136cd' +
    '2d07b23243d554e48fddb7e6483aab1f62acc02116357a768dec6162ad6816625a40b94a9bf457eab8074298f422b457e40d' +
    '556ef635018aca2817875a90aa78db17096a9f20647c0b85c047503e0ccabdabe1b33d08aef2ef038900000000000000001f' +
    '000000010000002116cf17a7e31480d90aa4692c42f136cd2d07b23243d554e48fddb7e6483aab1f6235018aca2817875a90' +
    'aa78db17096a9f20647c0b85c047503e0ccabdabe1b33d08aef65cd86900000000000000001f000000010000000001016952' +
    '21025dce198e8965d93ee74eb44c918a26b5eda7678590b8747b7ad7b11a3ff2d0072102b4364d9ea0d5f8173b16f309051f' +
    'a2837a18ef57ee101a067c51427143eb4e382103e44cda2d09ae6d45957277c5b6ce4961118905b4ad031f49236f87854ecb' +
    '5d8a53ae2202025dce198e8965d93ee74eb44c918a26b5eda7678590b8747b7ad7b11a3ff2d00714f2ef0389000000000000' +
    '00001400000000000000220202b4364d9ea0d5f8173b16f309051fa2837a18ef57ee101a067c51427143eb4e3814cc18ae08' +
    '00000000000000001400000000000000220203e44cda2d09ae6d45957277c5b6ce4961118905b4ad031f49236f87854ecb5d' +
    '8a14f65cd8690000000000000000140000000000000000',
  userXprv:
    'xprv9s21ZrQH143K45bDYc9c3aEaGiTK9aPtjgtHg6wBdkryBjix1KKXRCszxPcFPejLT9tdLgNe8E8AuQXK2fy8KhNPeLAZsGoX8w9KS2PkacL',
  pubs: [
    'xpub661MyMwAqRbcGZfgedgcQiBJpkHoZ37k6uotUVLoC6Px4Y46Yrdmy1CUogcJMoAsosY381gPjhGe9jFx1uYAcxy2gTHh9YFP32tUWycqHnV',
    'xpub661MyMwAqRbcF8FoYWukS8eTn2gVEojzwf5DYETpB8uqC8t5sqDCEFnuJ39DaPjLRerBDK9QqSMvSYpT4WSugCVbUK5HEevSKAu1wUkVWsS',
    'xpub661MyMwAqRbcFdScyinA4JpCViqkKsd37MQ6fwuZQQ4shdaGRRX9a8bWvR9QC1AFqKongweJJfyrm7uCoWmCw7UixwGZkZnCT2mchFr7cQb',
  ],
};

describe('UTXO coins', () => {
  // The UTXO modules reach @bitgo/wasm-utxo through require(), which cannot load it in the browser.
  // These fail with "is not a function" if the bundle resolves that require() to the async module.
  it('Should validate addresses and generate keys once wasmReady has resolved', async () => {
    const BitGoJS = window['BitGoJS'];
    await BitGoJS.wasmReady;
    const coin = new BitGoJS.BitGo({ env: 'test' }).coin('tbtc');

    expect(coin.isValidAddress('tb1ptpk0rtsuwzhr7hzqzjzghm7q2w6flje3gj6mvplr7f3tpunkysvqzkfwdw')).toBe(true);
    expect(coin.isValidAddress('not an address')).toBe(false);
    expect(coin.isValidPub(coin.generateKeyPair().pub)).toBe(true);
  });

  it('Should explain and sign a PSBT once wasmReady has resolved', async () => {
    const BitGoJS = window['BitGoJS'];
    await BitGoJS.wasmReady;
    const coin = new BitGoJS.BitGo({ env: 'test' }).coin('tbtc');
    const { psbtHex, userXprv, pubs } = utxoPsbtFixture;

    const explained = await coin.explainTransaction({ txHex: psbtHex, pubs });
    expect(String(explained.fee)).toEqual('50000');

    const signed = await coin.signTransaction({ txPrebuild: { txHex: psbtHex }, prv: userXprv, pubs });
    expect(typeof signed.txHex).toEqual('string');
    expect(signed.txHex).not.toEqual(psbtHex);
  });
});

describe('Solana and Polkadot', () => {
  // Both reach their wasm package through require(), like the UTXO modules above.
  it('Should explain a Solana transaction once wasmReady has resolved', async () => {
    const BitGoJS = window['BitGoJS'];
    await BitGoJS.wasmReady;
    const coin = new BitGoJS.BitGo({ env: 'test' }).coin('tsol');

    // An unsigned transfer of 300000 lamports, from the sdk-coin-sol test resources.
    const explained = await coin.explainTransaction({
      txBase64:
        'AQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAEDReV5vPklPPaLR9/x+zo6XCwhusWyPAmuEqbgVWvwi0GpGBtS9+2Q6usNrUtxvrRTg2FnYTFxfpMJWBBft6OJ1QAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA4zLa+S+r7Oi2P/ekQAXl/f2a+hWHVrYcWpX5BLO40IEBAgIAAQwCAAAA4JMEAAAAAAA=',
      feeInfo: { fee: '5000' },
    });
    expect(String(explained.outputAmount)).toEqual('300000');
    expect(explained.outputs.length).toEqual(1);
  });

  it('Should verify a Polkadot transaction once wasmReady has resolved', async () => {
    const BitGoJS = window['BitGoJS'];
    await BitGoJS.wasmReady;
    const coin = new BitGoJS.BitGo({ env: 'test' }).coin('tdot');

    // An unsigned transferKeepAlive of 2000000000000 planck, from the sdk-coin-dot unit tests.
    const verified = await coin.verifyTransaction({
      txPrebuild: {
        txHex:
          '0xa80a0300161b969b6b53ef81225feea3882284c778cd4a406d23215fcf492e83f75d42960b00204aa9d101eb600400000065900f001000000067f9723393ef76214df0118c34bbbd3dbebc8ed46a10973a8c969d48fe7598c9a7b7420ee3e4fe2b88da0fc42b30897e18d56d8b56a1934211d9de730cf96de300',
      },
      txParams: {
        recipients: [{ amount: '2000000000000', address: '5CZh773vKGwKFCYUjGc31AwXCbf7TPkavdeuk2XoujJMjbBD' }],
      },
    });
    expect(verified).toBe(true);
  });
});
