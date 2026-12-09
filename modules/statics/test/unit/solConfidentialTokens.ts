import 'should';
import { CoinFeature, coins, SolCoin } from '../../src';
import { ProgramID } from '../../src/account';
import { SOL_CONFIDENTIAL_TOKEN_FEATURES, SOL_TOKEN_FEATURES } from '../../src/coinFeatures';

describe('Solana confidential-transfer token features', function () {
  it('SOL_CONFIDENTIAL_TOKEN_FEATURES is the SOL token features plus CONFIDENTIAL_TRANSFER', function () {
    SOL_CONFIDENTIAL_TOKEN_FEATURES.should.containEql(CoinFeature.CONFIDENTIAL_TRANSFER);
    for (const feature of SOL_TOKEN_FEATURES) {
      SOL_CONFIDENTIAL_TOKEN_FEATURES.should.containEql(feature);
    }
    SOL_CONFIDENTIAL_TOKEN_FEATURES.length.should.equal(SOL_TOKEN_FEATURES.length + 1);
  });

  it('does not add CONFIDENTIAL_TRANSFER to the shared SOL token features', function () {
    SOL_TOKEN_FEATURES.should.not.containEql(CoinFeature.CONFIDENTIAL_TRANSFER);
  });

  it('tsol:cttest supports confidential transfers and keeps the regular SOL token features', function () {
    const coin = coins.get('tsol:cttest');
    coin.features.should.containEql(CoinFeature.CONFIDENTIAL_TRANSFER);
    for (const feature of SOL_TOKEN_FEATURES) {
      coin.features.should.containEql(feature);
    }
  });

  it('only Token-2022 Solana tokens carry CONFIDENTIAL_TRANSFER', function () {
    const confidential: SolCoin[] = [];
    coins.forEach((coin) => {
      if (coin instanceof SolCoin && coin.features.includes(CoinFeature.CONFIDENTIAL_TRANSFER)) {
        confidential.push(coin);
      }
    });
    confidential.length.should.be.above(0);
    for (const coin of confidential) {
      coin.programId.should.equal(ProgramID.Token2022ProgramId);
    }
  });
});
