import 'should';
import { coins } from '@bitgo/statics';
import { BitGoBase, IWallet, resolveEffectiveTxParams, TransactionParams, TxRequest } from '@bitgo/sdk-core';

import { Sol } from '../../src';

/**
 * A Marinade unstake is one SOL transfer to a Marinade order address plus a PrepareForRevoke memo. The platform
 * explains it as a StakingDeactivate with no outputs, but its intent names the order address as the recipient, so the
 * signing step passes a one-element recipients list. The fixtures are real sponsored Marinade unstake requests (select
 * and native); txParams is produced by the real resolveEffectiveTxParams from their intents.
 */
describe('SOL verifyTransaction: Marinade unstake with the order address as recipient', function () {
  const basecoin = new Sol({ url: () => '' } as unknown as BitGoBase, coins.get('tsol'));

  const root = 'AiBA1tiM6mPh3dLJGqstj8TMKs4mP4TnJha2XAywK4GJ';
  const feeAddress = 'Hi4mwjkuCHKivY36Qh9LgWwgKq2VMpGwMu8h16XmCcpN';
  const selectOrder = 'opiNSvKm1aPkbuSjnZfY5vyJUmaVxuQyTJt6jnNTW1L';
  const nativeOrder = 'opNS8ENpEMWdXcJUgJCsJTDp7arTXayoBEeBUg6UezP';

  const wire = (messageHex: string): string => {
    const signatures = parseInt(messageHex.slice(0, 2), 16);
    return signatures.toString(16).padStart(2, '0') + '00'.repeat(64 * signatures) + messageHex;
  };

  const walletOf = (rootAddress: string, walletFeeAddress?: string): IWallet =>
    ({
      coinSpecific: () => ({ rootAddress }),
      toJSON: () => ({ ...(walletFeeAddress !== undefined && { feeAddress: walletFeeAddress }) }),
    } as unknown as IWallet);

  // Sponsored Marinade select unstake: nonce advance, transfer 2,300,000 lamports root -> select order address, memo.
  const selectUnstake =
    '02000307f8401280cd83b050cf455f6b5cb762eaa732264c1e6bad58eb520664bf8fcb1f90457a71cd6b0e0d39fa10a85b8700cd62b8e1ea26b747266acbf99ea0e6c4531e7269c2ff2b1093fdddf71c75f782cb0b84bafc1b0741360e53850abec1f9930bfeaab27dac8e33ee92cb42fe4acf32f6d5dfc1bb28211c7ca8a35f34ba64a70000000000000000000000000000000000000000000000000000000000000000054a535a992921064d24e87160da387c7c35b5ddbc92bb81e41fa8404105448d06a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea9400000a9944db54e83e78abd9a5733e5930828233e70457a744813da819ab0da1d15d40304030206000404000000040201030c0200000060182300000000000500627b2250726570617265466f725265766f6b65223a7b2275736572223a22416942413174694d366d506833644c4a477173746a38544d4b73346d5034546e4a686132584179774b34474a222c22616d6f756e74223a2231313030303030303030227d7d';
  const selectIntent = {
    stakingRequestId: 'b1e7eaad-c35b-490c-818c-c0e6b9e5359e',
    memo: '{"PrepareForRevoke":{"user":"AiBA1tiM6mPh3dLJGqstj8TMKs4mP4TnJha2XAywK4GJ","amount":"1100000000"}}',
    stakingAddress: 'STNi1NHDUi6Hvibvonawgze8fM83PFLeJhuGMEXyGps',
    amount: { value: '1100000000', symbol: 'tsol' },
    remainingStakingAmount: { value: '0', symbol: 'tsol' },
    stakingType: 'MARINADE',
    recipients: [{ address: { address: selectOrder }, amount: { value: '2300000', symbol: 'tsol' } }],
    source: 'MANUAL',
    intentType: 'unstake',
  };

  // Sponsored Marinade native unstake: same shape, transfer to the native order address.
  const nativeUnstake =
    '02000307f8401280cd83b050cf455f6b5cb762eaa732264c1e6bad58eb520664bf8fcb1f90457a71cd6b0e0d39fa10a85b8700cd62b8e1ea26b747266acbf99ea0e6c4530bfe473329a988f788cdb4b4ff051f6791f6bf3d1d8853a77ba9a115f15542dc0c2d0608bae94f2b580d54012df5e130b4fd2e6f7bc49095fb60479709d4633c0000000000000000000000000000000000000000000000000000000000000000054a535a992921064d24e87160da387c7c35b5ddbc92bb81e41fa8404105448d06a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea9400000a932c3f6f96b1a40c17c80000ea846ac9b6e3e6411add4a38102e0f7c69bf4b70304030306000404000000040201020c0200000060182300000000000500627b2250726570617265466f725265766f6b65223a7b2275736572223a22416942413174694d366d506833644c4a477173746a38544d4b73346d5034546e4a686132584179774b34474a222c22616d6f756e74223a2231313030303030303030227d7d';
  const nativeIntent = {
    ...selectIntent,
    stakingRequestId: '8f9017fa-aabb-4590-853c-efabd63851ed',
    stakingAddress: 'stWirqFCf2Uts1JBL1Jsd3r6VBWhgnpdPxCTe1MFjrq',
    recipients: [{ address: { address: nativeOrder }, amount: { value: '2300000', symbol: 'tsol' } }],
  };

  const signingTxParams = (intent: Record<string, unknown>): TransactionParams =>
    resolveEffectiveTxParams({ intent } as unknown as TxRequest, undefined, 'tsol');

  const verifyAsSigningStep = (messageHex: string, txParams: TransactionParams, wallet: IWallet) =>
    basecoin.verifyTransaction({
      txPrebuild: { txHex: wire(messageHex) },
      txParams,
      wallet,
      walletType: 'tss',
    } as never);

  it('reproduces the signing step: the intent yields the order address as the one recipient', function () {
    const params = signingTxParams(selectIntent);
    params.should.have.property('recipients').which.is.an.Array().with.length(1);
    params.recipients![0].should.containEql({ address: selectOrder, amount: '2300000' });
  });

  it('accepts a sponsored Marinade select unstake', async function () {
    (await verifyAsSigningStep(selectUnstake, signingTxParams(selectIntent), walletOf(root, feeAddress))).should.equal(
      true
    );
  });

  it('accepts a sponsored Marinade native unstake', async function () {
    (await verifyAsSigningStep(nativeUnstake, signingTxParams(nativeIntent), walletOf(root, feeAddress))).should.equal(
      true
    );
  });

  // The wallet-paid native full unstake from the same staging session: a StakingDeactivate with no transfer.
  const nativeFullUnstake =
    '02010408f8401280cd83b050cf455f6b5cb762eaa732264c1e6bad58eb520664bf8fcb1f90457a71cd6b0e0d39fa10a85b8700cd62b8e1ea26b747266acbf99ea0e6c453116e00f5e33bc5e4d1d414df667b7a2ffad2c8e1926edd4ef12c497b7d51993117b24e035d8fc1177b950a8bc4b2d2ed62afe9e46672f60d22cf508163ab8ca4000000000000000000000000000000000000000000000000000000000000000006a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc00000000006a7d51718c774c928566398691d5eb68b5eb8a39b4b6d5c73555b210000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea9400000f569021e305d9338a6a8b2a45048db0aaa3a94c490d242383e55bbbd4dc3928b020403030700040400000005030206010405000000';

  const withRecipients = (recipients: unknown[]): TransactionParams =>
    ({ ...signingTxParams(selectIntent), recipients } as unknown as TransactionParams);

  describe('rejects a recipients list that does not match the Marinade transfer', function () {
    const expectRejected = async (txParams: TransactionParams, message: RegExp, wallet = walletOf(root, feeAddress)) =>
      verifyAsSigningStep(selectUnstake, txParams, wallet).should.be.rejectedWith(message);

    it('a different destination', async function () {
      await expectRejected(
        withRecipients([{ address: nativeOrder, amount: '2300000' }]),
        /Marinade unstake recipient does not match the transaction transfer/
      );
    });

    it('a destination that is not an order address at all', async function () {
      await expectRejected(
        withRecipients([{ address: feeAddress, amount: '2300000' }]),
        /Marinade unstake recipient does not match the transaction transfer/
      );
    });

    it('a different amount', async function () {
      await expectRejected(
        withRecipients([{ address: selectOrder, amount: '2300001' }]),
        /Marinade unstake recipient amount does not match the transaction transfer/
      );
    });

    it('more than one recipient', async function () {
      await expectRejected(
        withRecipients([
          { address: selectOrder, amount: '2300000' },
          { address: feeAddress, amount: '1' },
        ]),
        /Marinade unstake must have exactly one recipient/
      );
    });

    it('a token recipient', async function () {
      await expectRejected(
        withRecipients([{ address: selectOrder, amount: '2300000', tokenName: 'tsol:usdc' }]),
        /Marinade unstake recipient must not be a token transfer/
      );
    });

    it('a token recipient identified only by its token address or program id', async function () {
      await expectRejected(
        withRecipients([{ address: selectOrder, amount: '2300000', tokenAddress: feeAddress }]),
        /Marinade unstake recipient must not be a token transfer/
      );
      await expectRejected(
        withRecipients([{ address: selectOrder, amount: '2300000', programId: feeAddress }]),
        /Marinade unstake recipient must not be a token transfer/
      );
    });

    it('an intent memo that differs from the transaction memo (user)', async function () {
      const memo = selectIntent.memo.replace('AiBA1tiM6mPh3dLJGqstj8TMKs4mP4TnJha2XAywK4GJ', feeAddress);
      await expectRejected(
        signingTxParams({ ...selectIntent, memo }),
        /Marinade unstake memo does not match the transaction memo/
      );
    });

    it('an intent memo that differs from the transaction memo (amount)', async function () {
      const memo = selectIntent.memo.replace('1100000000', '1100000001');
      await expectRejected(
        signingTxParams({ ...selectIntent, memo }),
        /Marinade unstake memo does not match the transaction memo/
      );
    });

    it('a transfer that is not sent from the wallet root', async function () {
      await expectRejected(
        signingTxParams(selectIntent),
        /Marinade unstake transfer must be sent from the wallet root address/,
        walletOf(feeAddress, feeAddress)
      );
    });
  });

  describe('keeps the existing behaviour for everything else', function () {
    it('an empty recipients list is still accepted for a Marinade unstake', async function () {
      (await verifyAsSigningStep(selectUnstake, withRecipients([]), walletOf(root, feeAddress))).should.equal(true);
    });

    it('a deactivation that is not a Marinade unstake still compares recipients strictly', async function () {
      await verifyAsSigningStep(
        nativeFullUnstake,
        withRecipients([{ address: selectOrder, amount: '2300000' }]),
        walletOf(root, feeAddress)
      ).should.be.rejectedWith(/Number of tx outputs does not match with number of txParams recipients/);
    });

    it('a native full unstake with no recipients is still accepted', async function () {
      (await verifyAsSigningStep(nativeFullUnstake, withRecipients([]), walletOf(root, feeAddress))).should.equal(true);
    });
  });
});
