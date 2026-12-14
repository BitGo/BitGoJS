import 'should';

import { BitGoAPI } from '@bitgo/sdk-api';
import { Wallet } from '@bitgo/sdk-core';
import { TestBitGo, TestBitGoAPI } from '@bitgo/sdk-test';
import { KeyPair, Transaction, Tsol, SolVerifyTransactionOptions } from '../../src';
import { getAssociatedTokenAccountAddress } from '../../src/lib/utils';
import * as testData from '../fixtures/sol';
import * as resources from '../resources/sol';
import { getBuilderFactory } from './getBuilderFactory';
describe('SOL: CT enablement token verification', function () {
  let bitgo: TestBitGoAPI;
  let basecoin: Tsol;

  const factory = getBuilderFactory('sol');
  const account = new KeyPair(resources.associatedTokenAccounts.accounts[0]).getKeys();
  const recentBlockHash = 'GHtXQBsoZHVnNFa9YevAzFr17DJjgHXk3ycTKD5xD3Zi';

  const mintAddress = resources.associatedTokenAccountsForSol2022.mintId;
  const authorityAddress = account.pub;
  const zeroBytes36 = '00'.repeat(36);
  const proofDataHex = '00'.repeat(320);

  const v1Config = {
    computeUnitLimit: 200_000,
    heapSize: 32_768,
    loadedAccountsDataSizeLimit: 65_536,
    priorityFee: 5_000,
  };

  before(function () {
    bitgo = TestBitGo.decorate(BitGoAPI, { env: 'mock' });
    bitgo.safeRegister('tsol', Tsol.createInstance);
    bitgo.initializeTestVars();
    basecoin = bitgo.coin('tsol') as Tsol;
  });

  async function buildCtEnablementTxBase64(
    signer: { pub: string; prv?: Uint8Array | string } = account,
    payerAddress: string = signer.pub
  ): Promise<string> {
    // ATA derived for the actual owner under the Token-2022 program, matching
    // what verifyTokenAddress recomputes from the intent.
    const tokenAddress = await getAssociatedTokenAccountAddress(mintAddress, signer.pub, true);
    const txBuilder = factory.getConfidentialTransferBuilder();
    txBuilder.nonce(recentBlockHash);
    txBuilder.sender(payerAddress);
    txBuilder.sign({ key: signer.prv as string });
    txBuilder
      .createAta({
        mintAddress,
        ataAddress: tokenAddress,
        ownerAddress: signer.pub,
        payerAddress,
        tokenName: 'tsol:ray',
        programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
      })
      .configureAccount({
        tokenAddress,
        mintAddress,
        authorityAddress: signer.pub,
        decryptableZeroBalance: zeroBytes36,
        maximumPendingBalanceCreditCounter: '18446744073709551615',
        proofInstructionOffset: 1,
      })
      .verifyPubkeyValidity({ proofData: proofDataHex });
    txBuilder.version(1).transactionConfig(v1Config);
    const tx = await txBuilder.build();
    return (tx as Transaction).toBroadcastFormat();
  }

  function makeWallet(): Wallet {
    const { walletData } = testData.enableTokenFixtures;
    const walletDataClone = JSON.parse(JSON.stringify(walletData));
    // root the wallet at our signer so the fee-payer === wallet-root check passes
    walletDataClone.coinSpecific.rootAddress = account.pub;
    return new Wallet(bitgo, basecoin, walletDataClone);
  }

  it('accepts a CT enablement (CreateATA + ConfigureAccount + VerifyPubkeyValidity) tx under type enabletoken', async function () {
    const wallet = makeWallet();
    const txBase64 = await buildCtEnablementTxBase64();

    const result = await basecoin.verifyTransaction({
      txParams: {
        type: 'enabletoken',
        enableTokens: [{ name: 'tsol:t22mint', address: authorityAddress }],
      },
      txPrebuild: {
        txBase64,
        txInfo: { feePayer: account.pub, nonce: recentBlockHash },
        coin: 'tsol',
      },
      wallet,
      verification: { verifyTokenEnablement: true },
    } as unknown as SolVerifyTransactionOptions);

    result.should.equal(true);
  });

  it('still rejects an enabletoken prebuild whose token name does not match the intent', async function () {
    const wallet = makeWallet();
    const txBase64 = await buildCtEnablementTxBase64();

    await basecoin
      .verifyTransaction({
        txParams: {
          type: 'enabletoken',
          enableTokens: [{ name: 'tsol:someothertoken', address: authorityAddress }],
        },
        txPrebuild: {
          txBase64,
          txInfo: { feePayer: account.pub, nonce: recentBlockHash },
          coin: 'tsol',
        },
        wallet,
        verification: { verifyTokenEnablement: true },
      } as unknown as SolVerifyTransactionOptions)
      .should.be.rejectedWith(/Invalid token name/);
  });

  describe('CT enablement of a receive (non-root) address', function () {
    const receive = new KeyPair(resources.associatedTokenAccounts.accounts[1]).getKeys();

    // makeWallet() roots the wallet at `account`, a different address from the receive address that owns and pays
    // for the token account.
    async function verify(
      txParams: Record<string, unknown>,
      txBase64: string,
      verification?: Record<string, unknown>
    ): Promise<boolean> {
      return basecoin.verifyTransaction({
        txParams,
        txPrebuild: { txBase64, txInfo: { feePayer: receive.pub, nonce: recentBlockHash }, coin: 'tsol' },
        wallet: makeWallet(),
        ...(verification && { verification }),
      } as unknown as SolVerifyTransactionOptions);
    }

    it('accepts a receive address that owns and pays for its own CT enablement (enabletoken + option)', async function () {
      const txBase64 = await buildCtEnablementTxBase64(receive);
      const result = await verify(
        { type: 'enabletoken', enableTokens: [{ name: 'tsol:t22mint', address: receive.pub }] },
        txBase64,
        { verifyTokenEnablement: true }
      );
      result.should.equal(true);
    });

    it('accepts the signing-step params: camelCase intent type and the intent recipient, no enableTokens', async function () {
      const txBase64 = await buildCtEnablementTxBase64(receive);
      const result = await verify(
        {
          type: 'enableToken',
          recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:t22mint' }],
        },
        txBase64
      );
      result.should.equal(true);
    });

    it('accepts the wallet root paying for a receive address CT enablement (root-funded setup)', async function () {
      // `account` is the wallet root: it pays, the receive address owns the token account and is the authority.
      const txBase64 = await buildCtEnablementTxBase64(receive, account.pub);
      const rootPaid = (txParams: Record<string, unknown>) =>
        basecoin.verifyTransaction({
          txParams,
          txPrebuild: { txBase64, txInfo: { feePayer: account.pub, nonce: recentBlockHash }, coin: 'tsol' },
          wallet: makeWallet(),
        } as unknown as SolVerifyTransactionOptions);

      const withOption = await rootPaid({
        type: 'enabletoken',
        enableTokens: [{ name: 'tsol:t22mint', address: receive.pub }],
      });
      withOption.should.equal(true);
      const atSigning = await rootPaid({
        type: 'enableToken',
        recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:t22mint' }],
      });
      atSigning.should.equal(true);
    });

    it('accepts the wallet enterprise fee address paying for a CT enablement (sponsored setup)', async function () {
      const feeAddress = resources.associatedTokenAccountsForSol2022.accounts[0].pub;
      const txBase64 = await buildCtEnablementTxBase64(receive, feeAddress);
      const { walletData } = testData.enableTokenFixtures;
      const walletDataClone = JSON.parse(JSON.stringify(walletData));
      walletDataClone.coinSpecific.rootAddress = account.pub;
      walletDataClone.feeAddress = feeAddress;
      const result = await basecoin.verifyTransaction({
        txParams: {
          type: 'enableToken',
          recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:t22mint' }],
        },
        txPrebuild: { txBase64, txInfo: { feePayer: feeAddress, nonce: recentBlockHash }, coin: 'tsol' },
        wallet: new Wallet(bitgo, basecoin, walletDataClone),
      } as unknown as SolVerifyTransactionOptions);
      result.should.equal(true);
    });

    it('rejects a fee payer that is not the owner, the wallet root or the wallet fee address', async function () {
      const thirdParty = resources.associatedTokenAccountsForSol2022.accounts[0].pub;
      const txBase64 = await buildCtEnablementTxBase64(receive, thirdParty);
      await verify(
        { type: 'enableToken', recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:t22mint' }] },
        txBase64
      ).should.be.rejectedWith('Number of tx outputs does not match with number of txParams recipients');
    });

    it('rejects when the fee payer is not the address named by the intent', async function () {
      const txBase64 = await buildCtEnablementTxBase64(receive);
      await verify(
        { type: 'enableToken', recipients: [{ address: authorityAddress, amount: '0', tokenName: 'tsol:t22mint' }] },
        txBase64
      ).should.be.rejectedWith('Number of tx outputs does not match with number of txParams recipients');
    });

    it('rejects when the intent names several different owners', async function () {
      const txBase64 = await buildCtEnablementTxBase64(receive);
      await verify(
        {
          type: 'enabletoken',
          enableTokens: [
            { name: 'tsol:t22mint', address: receive.pub },
            { name: 'tsol:t22mint', address: authorityAddress },
          ],
        },
        txBase64
      ).should.be.rejected();
    });

    it('rejects when the intent token name differs from the enabled token', async function () {
      const txBase64 = await buildCtEnablementTxBase64(receive);
      await verify(
        { type: 'enableToken', recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:other' }] },
        txBase64
      ).should.be.rejectedWith('Number of tx outputs does not match with number of txParams recipients');
    });

    it('still applies the strict recipients check to other intent types', async function () {
      const txBase64 = await buildCtEnablementTxBase64(receive);
      await verify(
        { type: 'send', recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:t22mint' }] },
        txBase64
      ).should.be.rejectedWith('Number of tx outputs does not match with number of txParams recipients');
    });

    describe('who may pay for the setup', function () {
      const thirdParty = resources.associatedTokenAccountsForSol2022.accounts[0].pub;
      const signingParams = {
        type: 'enableToken',
        recipients: [{ address: receive.pub, amount: '0', tokenName: 'tsol:t22mint' }],
      };

      function walletWithFeeAddress(feeAddress?: string): Wallet {
        const walletDataClone = JSON.parse(JSON.stringify(testData.enableTokenFixtures.walletData));
        walletDataClone.coinSpecific.rootAddress = account.pub;
        if (feeAddress) {
          walletDataClone.feeAddress = feeAddress;
        }
        return new Wallet(bitgo, basecoin, walletDataClone);
      }

      async function verifyPaidBy(
        payer: string,
        wallet: Wallet,
        txParams: Record<string, unknown> = signingParams,
        extra: Record<string, unknown> = {}
      ): Promise<boolean> {
        const txBase64 = await buildCtEnablementTxBase64(receive, payer);
        return basecoin.verifyTransaction({
          txParams,
          txPrebuild: { txBase64, txInfo: { feePayer: payer, nonce: recentBlockHash }, coin: 'tsol' },
          wallet,
          ...extra,
        } as unknown as SolVerifyTransactionOptions);
      }

      it('accepts a fee payer declared in txParams, even when it is not the owner, the root or the fee address', async function () {
        const result = await verifyPaidBy(thirdParty, walletWithFeeAddress(), {
          ...signingParams,
          feePayer: thirdParty,
        });
        result.should.equal(true);
      });

      it('accepts a fee payer declared in the verify options', async function () {
        const result = await verifyPaidBy(thirdParty, walletWithFeeAddress(), signingParams, { feePayer: thirdParty });
        result.should.equal(true);
      });

      it('accepts a declared fee payer that is also the wallet fee address', async function () {
        const result = await verifyPaidBy(thirdParty, walletWithFeeAddress(thirdParty), {
          ...signingParams,
          feePayer: thirdParty,
        });
        result.should.equal(true);
      });

      it('keeps the declared fee payer an exact match: another payer is rejected', async function () {
        // The transaction is paid by the owner, but wallet-platform declared the wallet fee address.
        await verifyPaidBy(receive.pub, walletWithFeeAddress(thirdParty), {
          ...signingParams,
          feePayer: thirdParty,
        }).should.be.rejectedWith(/does not match the declared sponsored fee payer/);
      });

      it('keeps the declared fee payer an exact match when the root pays', async function () {
        await verifyPaidBy(account.pub, walletWithFeeAddress(), {
          ...signingParams,
          feePayer: thirdParty,
        }).should.be.rejectedWith(/does not match the declared sponsored fee payer/);
      });

      it('treats an empty declared fee payer as undeclared', async function () {
        await verifyPaidBy(thirdParty, walletWithFeeAddress(), { ...signingParams, feePayer: '' }).should.be.rejected();
        const rootPaid = await verifyPaidBy(account.pub, walletWithFeeAddress(), { ...signingParams, feePayer: '' });
        rootPaid.should.equal(true);
      });

      it('rejects a fee address payer when the wallet has no fee address', async function () {
        await verifyPaidBy(thirdParty, walletWithFeeAddress()).should.be.rejected();
      });

      it('rejects a fee address payer when the wallet has a different fee address', async function () {
        await verifyPaidBy(thirdParty, walletWithFeeAddress(authorityAddress)).should.be.rejected();
      });

      it('accepts the wallet fee address for the enabletoken type with enableTokens', async function () {
        const result = await verifyPaidBy(
          thirdParty,
          walletWithFeeAddress(thirdParty),
          { type: 'enabletoken', enableTokens: [{ name: 'tsol:t22mint', address: receive.pub }] },
          { verification: { verifyTokenEnablement: true } }
        );
        result.should.equal(true);
      });

      it('keeps the strict recipients check for an unverified CT enablement, whoever pays', async function () {
        // The intent names another address than the one that owns the new token account.
        const otherOwner = {
          type: 'enableToken',
          recipients: [{ address: authorityAddress, amount: '0', tokenName: 'tsol:t22mint' }],
        };
        await verifyPaidBy(receive.pub, walletWithFeeAddress(), otherOwner).should.be.rejectedWith(
          'Number of tx outputs does not match with number of txParams recipients'
        );
        await verifyPaidBy(account.pub, walletWithFeeAddress(), otherOwner).should.be.rejectedWith(
          'Number of tx outputs does not match with number of txParams recipients'
        );
        await verifyPaidBy(thirdParty, walletWithFeeAddress(thirdParty), otherOwner).should.be.rejectedWith(
          'Number of tx outputs does not match with number of txParams recipients'
        );
      });

      it('rejects an enableToken intent without any recipient or token', async function () {
        await verifyPaidBy(receive.pub, walletWithFeeAddress(), {
          type: 'enableToken',
          recipients: [],
        }).should.be.rejected();
      });
    });
  });
});
