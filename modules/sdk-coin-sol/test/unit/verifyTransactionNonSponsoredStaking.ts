import 'should';
import { coins } from '@bitgo/statics';
import { BitGoBase, IWallet, resolveEffectiveTxParams, TransactionParams, TxRequest } from '@bitgo/sdk-core';

import { Sol } from '../../src';

/**
 * Regression tests for Sol.verifyTransaction on real, non-sponsored (fee payer = wallet root) mainnet staking
 * requests: native unstake, Marinade unstake, claim (withdraw), native stake and Marinade stake. Each fixture is the
 * final unsigned message of a real transaction request; txParams is produced by the real resolveEffectiveTxParams
 * from the request's intent, as the TSS signing step does, and verifyTransaction is called with it.
 *
 * Native unstake, claim and both stakes were accepted before the Marinade unstake fix and must stay accepted. The
 * Marinade unstake was rejected with 'Number of tx outputs does not match with number of txParams recipients'.
 */
describe('SOL verifyTransaction: real non-sponsored staking requests', function () {
  const basecoin = new Sol({ url: () => '' } as unknown as BitGoBase, coins.get('sol'));

  const wire = (messageHex: string): string => {
    const signatures = parseInt(messageHex.slice(0, 2), 16);
    return signatures.toString(16).padStart(2, '0') + '00'.repeat(64 * signatures) + messageHex;
  };

  // Non-sponsored: the wallet has no fee address and its root address is the fee payer.
  const walletOf = (rootAddress: string): IWallet =>
    ({
      coinSpecific: () => ({ rootAddress }),
      toJSON: () => ({}),
    } as unknown as IWallet);

  const signingTxParams = (intent: Record<string, unknown>): TransactionParams =>
    resolveEffectiveTxParams({ intent } as unknown as TxRequest, undefined, 'sol');

  const verifyAsSigningStep = (messageHex: string, intent: Record<string, unknown>, rootAddress: string) =>
    basecoin.verifyTransaction({
      txPrebuild: { txHex: wire(messageHex) },
      txParams: signingTxParams(intent),
      wallet: walletOf(rootAddress),
      walletType: 'tss',
    } as never);

  // Native unstake (StakingDeactivate, no recipients).
  const nativeUnstakeRoot = 'G6znQJDjab8erhMNp8i2ozpSw9JgaEhWUteDf91Nq8h';
  const nativeUnstake =
    '0201040803de7dfbc98a6b749922989359871a9c1f2a8a3c43f97d36a1de3bb03dd81d466da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee5008f9b18adb5500ecb2f50cd0ce421048ce4d326739beca8c1d0a56be13f77c7dd5b8351c30b812c306d5bf4b4db5aaa4b15c0e43646d22b981be1254dbdc17000000000000000000000000000000000000000000000000000000000000000006a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc00000000006a7d51718c774c928566398691d5eb68b5eb8a39b4b6d5c73555b210000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea9400000995a154d74e0a10ae103bf3f8bc2b77eb5de08dc38ad7cb6717eb05469d66c76020403030701040400000005030206000405000000';
  const nativeUnstakeIntent = {
    stakingRequestId: 'fcfbff8e-4ca4-4fc9-850b-643fec288379',
    stakingAddress: '6PRZ7aWqakaA612Z5bPUZQLGUQXzNfJZNdT8X6VfC4Q3',
    amount: { value: '252921279422', symbol: 'sol' },
    remainingStakingAmount: { value: '-83840435', symbol: 'sol' },
    stakingType: 'NATIVE',
    recipients: [],
    provider: 'Galaxy',
    source: 'MANUAL',
    intentType: 'unstake',
  };

  // Marinade unstake (StakingDeactivate: one transfer to the Marinade native order address plus a PrepareForRevoke
  // memo); its intent names the order address and amount as the one recipient.
  const marinadeUnstakeRoot = '8dB29KEoAA6VheQQatbpbiv3LrjDqKwsLPjPvX8sVGtW';
  const marinadeUnstake =
    '0201030771460c040bf02eeed394947fbf418f37eb4d872df59316efd57891b54cf783a76da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee274b2a802bed6eadbf08ec919b60c2a18dfc9eba6fdbc5e1f33942a206523baa0bfe473329a988f788cdb4b4ff051f6791f6bf3d1d8853a77ba9a115f15542dc0000000000000000000000000000000000000000000000000000000000000000054a535a992921064d24e87160da387c7c35b5ddbc92bb81e41fa8404105448d06a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea9400000adf2c7e75c8ce075a1e260995ce6a928b6bd9abe4b9259bdac048ffcaf887e6a0304030206010404000000040200030c0200000060182300000000000500657b2250726570617265466f725265766f6b65223a7b2275736572223a2238644232394b456f414136566865515161746270626976334c726a44714b77734c506a507658387356477457222c22616d6f756e74223a2231313938383039323235333732227d7d';
  const marinadeUnstakeMemo =
    '{"PrepareForRevoke":{"user":"8dB29KEoAA6VheQQatbpbiv3LrjDqKwsLPjPvX8sVGtW","amount":"1198809225372"}}';
  const marinadeUnstakeIntent = {
    stakingRequestId: 'a381f8cf-64d6-4cd3-9249-26e4672b65df',
    memo: marinadeUnstakeMemo,
    stakingAddress: 'stWirqFCf2Uts1JBL1Jsd3r6VBWhgnpdPxCTe1MFjrq',
    amount: { value: '1198809225372', symbol: 'sol' },
    remainingStakingAmount: { value: '0', symbol: 'sol' },
    stakingType: 'MARINADE',
    recipients: [
      {
        address: { address: 'opNS8ENpEMWdXcJUgJCsJTDp7arTXayoBEeBUg6UezP' },
        amount: { value: '2300000', symbol: 'sol' },
      },
    ],
    source: 'MANUAL',
    intentType: 'unstake',
  };

  // Claim of unstaked SOL (StakingWithdraw, no recipients).
  const claimRoot = '8dB29KEoAA6VheQQatbpbiv3LrjDqKwsLPjPvX8sVGtW';
  const claim =
    '0201050971460c040bf02eeed394947fbf418f37eb4d872df59316efd57891b54cf783a76da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee31f4f5ddfc2d6d147128a83559a32aaeeb7d3276041690b74ec2f5710f296e36e47566009878a8dfa42929633440646a5f472d581d64901f3b0c96514c4e7c53000000000000000000000000000000000000000000000000000000000000000006a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc00000000006a7d51718c774c928566398691d5eb68b5eb8a39b4b6d5c73555b210000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000006a7d517193584d0feed9bb3431d13206be544281b57b8566cc5375ff4000000deaf393382a02db43ddcee819ba1024503943aa84ddbe0267847ad3feed061750204030207010404000000050503000608000c04000000a335290000000000';
  const claimIntent = {
    stakingRequestId: '77d66cf1-cf13-43c9-8b84-2d98d4cb874b',
    stakingAddress: 'GNonQaW1HTd7CShmFc4rMkygy3qDsU5T3KLiA9UivsAA',
    amount: { value: '2700707', symbol: 'sol' },
    provider: 'Figment',
    recipients: [],
    intentType: 'claim',
  };

  // Native stake (StakingActivate, no recipients).
  const nativeStakeRoot = 'F4ydi5NLMKEXVv5rM36E6mGT9yKfSpF2FmZau8nsNfLN';
  const nativeStake =
    '0301080cd10864f8b982bf6ffe4457b5c055119b2c3a692acaa7a73172d036997a22d603aad02963eea765d50433892f97e0fd08ed07e5b0c7041fd7a8a04f35ee6ebc536da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee11e27d99604672d7e2a1ee7ebda29c3fdf3f576988703fd0a8965208602d856d0000000000000000000000000000000000000000000000000000000000000000f86e20d143e66a390ee4c26181312b125ffd2ce24c9fd03efd13afd86746d26106a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc00000000006a1d817a502050b680791e6ce6db88e1e5b7150f61fc6790a4eb4d10000000006a7d51718c774c928566398691d5eb68b5eb8a39b4b6d5c73555b210000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000006a7d517192c5c51218cc94c3d4af17f58daee089ba1fd44e3dbd98a0000000006a7d517193584d0feed9bb3431d13206be544281b57b8566cc5375ff40000000fb1dad3e7e99365623eba2e9d62af599aef2e9909d856d608f4ce44d683d3010404030309020404000000040200013400000000b2368da124000000c80000000000000006a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc0000000000602010a7400000000d10864f8b982bf6ffe4457b5c055119b2c3a692acaa7a73172d036997a22d603d10864f8b982bf6ffe4457b5c055119b2c3a692acaa7a73172d036997a22d60300000000000000000000000000000000d10864f8b982bf6ffe4457b5c055119b2c3a692acaa7a73172d036997a22d60306060105080b07000402000000';
  const nativeStakeIntent = {
    stakingRequestId: '0d9a63ba-740a-4f65-a505-ff851ff8ef57',
    validatorAddress: 'HimWQUK61d9wxhw7EYu9jUje7xQiDs4jKexaTSvuCmXE',
    amount: { value: '157329209010', symbol: 'sol' },
    stakingType: 'NATIVE',
    provider: 'Go',
    source: 'MANUAL',
    recipients: [],
    intentType: 'stake',
  };

  // Marinade stake (StakingActivate with a referral-code memo, no recipients).
  const marinadeStakeRoot = '9Yu1CdZWEW1C2PtpwnNaDqQswQFYuRppU7Kojd6Ha7Mf';
  const marinadeStake =
    '030105097f094d0d99a2d34feb85cb3c827810625b898b1b5cf95c431ab5d177caceabced4c97ee9d90bdddb581160c3525929c6a99c585c03a38cbda0688b5ca388cf326da690bd558fd8634ac14f1645d8095afd0caea5953578c596e3c0dea38305ee759779c7af2eefb4d56186040a144f1e9dd2cfed1f94a5edbc3b8b3fe01462d20000000000000000000000000000000000000000000000000000000000000000054a535a992921064d24e87160da387c7c35b5ddbc92bb81e41fa8404105448d06a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc00000000006a7d517192c568ee08a845f73d29788cf035c3145b21ab344d8062ea940000006a7d517192c5c51218cc94c3d4af17f58daee089ba1fd44e3dbd98a000000003b4e24c5cc398da5f2d13c620b008f2e012c8ad067e7438c3c8edf6217bb10cf040403030702040400000004020001340000000000954f1f6d020000c80000000000000006a1d8179137542a983437bdfe2a7ab2557f535c8a78722b68a49dc0000000000602010874000000000d094927814c05f19af71e4cd29f157a45403061b2bc0f457f341ff93814e7e27f094d0d99a2d34feb85cb3c827810625b898b1b5cf95c431ab5d177caceabce000000000000000000000000000000007f094d0d99a2d34feb85cb3c827810625b898b1b5cf95c431ab5d177caceabce0500507b22636f6465223a2248696d5751554b363164397778687737455975396a556a65377851694473346a4b65786154537675436d5845222c22616d6f756e74223a2232363637373030303030303030227d';
  const marinadeStakeIntent = {
    stakingRequestId: 'a7c9aaac-c1e1-43f3-a5db-e89cd77a6f94',
    memo: '{"code":"HimWQUK61d9wxhw7EYu9jUje7xQiDs4jKexaTSvuCmXE","amount":"2667700000000"}',
    validatorAddress: 'stWirqFCf2Uts1JBL1Jsd3r6VBWhgnpdPxCTe1MFjrq',
    amount: { value: '2667700000000', symbol: 'sol' },
    stakingType: 'MARINADE',
    source: 'MANUAL',
    recipients: [],
    intentType: 'stake',
  };

  describe('accepts the real requests', function () {
    it('native unstake', async function () {
      (await verifyAsSigningStep(nativeUnstake, nativeUnstakeIntent, nativeUnstakeRoot)).should.equal(true);
    });

    it('Marinade unstake (rejected before the Marinade unstake fix)', async function () {
      (await verifyAsSigningStep(marinadeUnstake, marinadeUnstakeIntent, marinadeUnstakeRoot)).should.equal(true);
    });

    it('claim', async function () {
      (await verifyAsSigningStep(claim, claimIntent, claimRoot)).should.equal(true);
    });

    it('native stake', async function () {
      (await verifyAsSigningStep(nativeStake, nativeStakeIntent, nativeStakeRoot)).should.equal(true);
    });

    it('Marinade stake', async function () {
      (await verifyAsSigningStep(marinadeStake, marinadeStakeIntent, marinadeStakeRoot)).should.equal(true);
    });
  });

  describe('still rejects a tampered Marinade unstake', function () {
    it('an intent memo with a different user', async function () {
      const memo = marinadeUnstakeMemo.replace(marinadeUnstakeRoot, nativeUnstakeRoot);
      await verifyAsSigningStep(
        marinadeUnstake,
        { ...marinadeUnstakeIntent, memo },
        marinadeUnstakeRoot
      ).should.be.rejectedWith(/Marinade unstake memo does not match the transaction memo/);
    });

    it('an intent memo with a different amount', async function () {
      const memo = marinadeUnstakeMemo.replace('1198809225372', '1198809225373');
      await verifyAsSigningStep(
        marinadeUnstake,
        { ...marinadeUnstakeIntent, memo },
        marinadeUnstakeRoot
      ).should.be.rejectedWith(/Marinade unstake memo does not match the transaction memo/);
    });

    it('a recipient that is not the order address', async function () {
      const recipients = [{ address: { address: nativeUnstakeRoot }, amount: { value: '2300000', symbol: 'sol' } }];
      await verifyAsSigningStep(
        marinadeUnstake,
        { ...marinadeUnstakeIntent, recipients },
        marinadeUnstakeRoot
      ).should.be.rejectedWith(/Marinade unstake recipient does not match the transaction transfer/);
    });

    it('a transfer that is not sent from the wallet root', async function () {
      await verifyAsSigningStep(marinadeUnstake, marinadeUnstakeIntent, nativeUnstakeRoot).should.be.rejectedWith(
        /Marinade unstake transfer must be sent from the wallet root address/
      );
    });
  });
});
