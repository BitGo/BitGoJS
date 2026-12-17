import 'should';

import { BitGoAPI } from '@bitgo/sdk-api';
import { Wallet } from '@bitgo/sdk-core';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { KeyPair, Transaction, Tsol, SolVerifyTransactionOptions } from '../../src';
import * as testData from '../fixtures/sol';
import * as resources from '../resources/sol';
import { getBuilderFactory } from './getBuilderFactory';

/**
 * A confidential-transfer spend (transfer, withdraw, deposit) explains with no outputs: the amount and destination are
 * in the proof, not in a plain transfer. sendMany now carries the usual recipient (token, amount, address), so
 * verifyTransaction must not compare that recipient with the explained outputs when the prebuild declares
 * confidentialTransfer, and must keep comparing it for any other declared type.
 */
describe('SOL: confidential transfer spend verification', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Tsol;

  const factory = getBuilderFactory('sol');
  const account = new KeyPair(resources.associatedTokenAccounts.accounts[0]).getKeys();
  const recentBlockHash = 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi';

  const mintAddress = resources.associatedTokenAccountsForSol2022.mintId;
  const tokenAddress = resources.associatedTokenAccountsForSol2022.accounts[0].ata;
  const destinationTokenAddress = 'ENn8a2tGMS9bR5XV7smGHJvNgzkyxJmnD2eUvQxY5jSP';
  const zeroBytes36 = '00'.repeat(36);
  const zeroBytes64 = '00'.repeat(64);
  const proofDataHex = '00'.repeat(320);

  const v1Config = {
    computeUnitLimit: 200_000,
    heapSize: 32_768,
    loadedAccountsDataSizeLimit: 65_536,
    priorityFee: 5_000,
  };

  const recipient = { address: account.pub, amount: '1000', tokenName: 'tsol:cttest' };

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('tsol', Tsol.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tsol') as Tsol;
  });

  async function buildCtTransferTxBase64(): Promise<string> {
    const builder = factory.getConfidentialTransferBuilder();
    builder.nonce(recentBlockHash);
    builder.sender(account.pub);
    builder.sign({ key: account.prv as string });
    builder
      .applyPendingBalance({
        tokenAddress,
        authorityAddress: account.pub,
        expectedPendingBalanceCreditCounter: '2',
        newDecryptableAvailableBalance: zeroBytes36,
      })
      .verifyEqualityProof({ proofData: proofDataHex })
      .verifyValidityProof({ proofData: proofDataHex })
      .verifyRangeProof({ proofData: '00'.repeat(1000) })
      .confidentialTransfer({
        sourceTokenAddress: tokenAddress,
        mintAddress,
        destinationTokenAddress,
        authorityAddress: account.pub,
        newSourceDecryptableAvailableBalance: zeroBytes36,
        transferAmountAuditorCiphertextLo: zeroBytes64,
        transferAmountAuditorCiphertextHi: zeroBytes64,
        equalityProofInstructionOffset: -3,
        ciphertextValidityProofInstructionOffset: -2,
        rangeProofInstructionOffset: -1,
      });
    builder.version(1).transactionConfig(v1Config);
    const tx = await builder.build();
    return (tx as Transaction).toBroadcastFormat();
  }

  function makeWallet(): Wallet {
    const { walletData } = testData.enableTokenFixtures;
    const walletDataClone = JSON.parse(JSON.stringify(walletData));
    // root the wallet at our signer so the fee-payer === wallet-root check passes
    walletDataClone.coinSpecific.rootAddress = account.pub;
    return new Wallet(bitgo, basecoin, walletDataClone);
  }

  const verify = async (txBase64: string, txParams: Record<string, unknown>): Promise<boolean> =>
    basecoin.verifyTransaction({
      txParams,
      txPrebuild: { txBase64, txInfo: { feePayer: account.pub, nonce: recentBlockHash }, coin: 'tsol' },
      wallet: makeWallet(),
      verification: {},
    } as unknown as SolVerifyTransactionOptions);

  it('accepts a CT transfer wire larger than the legacy packet limit with the sendMany recipient', async function () {
    const txBase64 = await buildCtTransferTxBase64();
    Buffer.from(txBase64, 'base64').length.should.be.greaterThan(1232);

    const result = await verify(txBase64, {
      type: 'confidentialTransfer',
      operation: 'transfer',
      recipients: [recipient],
    });

    result.should.equal(true);
  });

  it('accepts a CT spend declared without recipients, as a shield or an unshield is', async function () {
    const txBase64 = await buildCtTransferTxBase64();

    const result = await verify(txBase64, { type: 'confidentialTransfer', operation: 'unshield', amount: '1500' });

    result.should.equal(true);
  });

  it('refuses a declared confidentialTransfer whose transaction is not a CT spend, with or without recipients', async function () {
    const transferBuilder = factory.getTransferBuilder();
    transferBuilder.sender(account.pub);
    transferBuilder.nonce(recentBlockHash);
    transferBuilder.send({ address: destinationTokenAddress, amount: '1000' });
    const transferTxBase64 = (await transferBuilder.build()).toBroadcastFormat();

    for (const txParams of [
      { type: 'confidentialTransfer', operation: 'unshield', amount: '1500' },
      { type: 'confidentialTransfer', operation: 'transfer', recipients: [recipient] },
    ]) {
      await verify(transferTxBase64, txParams).should.be.rejectedWith(/not a confidential transfer spend/);
    }
  });

  it('keeps comparing the recipient with the explained outputs when the declared type is not confidentialTransfer', async function () {
    const txBase64 = await buildCtTransferTxBase64();

    await verify(txBase64, { type: 'transfer', recipients: [recipient] }).should.be.rejectedWith(
      /Number of tx outputs does not match with number of txParams recipients/
    );
  });
});
