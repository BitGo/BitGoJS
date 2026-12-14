import should from 'should';
import { Environments } from '../../../src';

describe('zkSync Era Environment Configuration', function () {
  it('should have evm config for mainnet zksyncera', function () {
    const mainnetEnv = Environments.prod;
    should.exist(mainnetEnv.evm);
    should.exist(mainnetEnv.evm?.zksyncera);
    mainnetEnv.evm?.zksyncera.baseUrl.should.equal('https://api.etherscan.io/v2');
  });

  it('should have evm config for testnet zksyncera', function () {
    const testnetEnv = Environments.test;
    should.exist(testnetEnv.evm);
    should.exist(testnetEnv.evm?.zksyncera);
    testnetEnv.evm?.zksyncera.baseUrl.should.equal('https://api.etherscan.io/v2');
  });
});

describe('CoinCover safe-root attestation keys', function () {
  const uatKey =
    '0419eacf7ff51956e655351baa9f6e981df73807794627c8539105b6385d1ab243546333d9242b6c8c73ee151289cf53a6a70e6ca3f0e6e10f6a103a5daf234f82';
  const prodKey =
    '045495c6c95c45ed4449d5e92bce266bb5aa7fa6443e47e95c8e8b7d4ff44b28f3ee439019afbcecebd5555ebf2f8392bf3f4ef918366b4edaec746d26a3cf5f43';

  it('should pin the UAT key in test and staging', function () {
    should.exist(Environments.test.coinCoverAttestationPublicKeys);
    should.exist(Environments.staging.coinCoverAttestationPublicKeys);
    Environments.test.coinCoverAttestationPublicKeys?.should.eql([uatKey]);
    Environments.staging.coinCoverAttestationPublicKeys?.should.eql([uatKey]);
  });

  it('should pin the production key in production', function () {
    should.exist(Environments.prod.coinCoverAttestationPublicKeys);
    Environments.prod.coinCoverAttestationPublicKeys?.should.eql([prodKey]);
  });
});

describe('HypeEvm Bridging Environment Configuration', function () {
  it('should have bridging config for mainnet Hypeevm', function () {
    const mainnetEnv = Environments.prod;
    should.exist(mainnetEnv.evm);
    should.exist(mainnetEnv.evm?.hypeevm);
    mainnetEnv.evm?.hypeevm.tokenId?.should.equal(150);
    mainnetEnv.evm?.hypeevm.systemAddr?.should.equal('0x2222222222222222222222222222222222222222');
  });

  it('should have bridging config for testnet Hypeevm', function () {
    const testnetEnv = Environments.test;
    should.exist(testnetEnv.evm);
    should.exist(testnetEnv.evm?.hypeevm);
    testnetEnv.evm?.hypeevm.tokenId?.should.equal(1105);
    testnetEnv.evm?.hypeevm.systemAddr?.should.equal('0x2222222222222222222222222222222222222222');
  });
});
