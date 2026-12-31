import assert from 'assert';
import {
  NO_RECIPIENT_TX_TYPES,
  resolveEffectiveTxParams,
  verifyNoRecipientIntent,
} from '../../../../../src/bitgo/utils/tss/recipientUtils';
import { InvalidTransactionError } from '../../../../../src/bitgo/errors';
import { PopulatedIntent, TxRequest } from '../../../../../src/bitgo/utils/tss/baseTypes';

function makeTxRequest(overrides: Partial<TxRequest> = {}): TxRequest {
  return {
    txRequestId: 'test-tx-request-id',
    walletId: 'test-wallet-id',
    intent: undefined,
    ...overrides,
  } as unknown as TxRequest;
}

describe('recipientUtils', function () {
  describe('NO_RECIPIENT_TX_TYPES', function () {
    it('contains all expected types', function () {
      const expected = [
        // ECDSA EVM
        'acceleration',
        'fillNonce',
        'transferToken',
        'tokenApproval',
        'consolidate',
        'bridgeFunds',
        'enableToken',
        'enabletoken',
        'disableToken',
        'disabletoken',
        'customTx',
        'defiApprove',
        'defiDeposit',
        'defiWithdraw',
        // DeFi vault operations are registered in the camelCase spelling only:
        // resolveEffectiveTxParams normalizes the kebab-case intentType WP
        // persists, so the no-txParams PA path matches the camelCase entries.
        // The normalization tests below pin that contract.
        // Native wrap/unwrap — registered in both spellings on purpose
        'wrapNative',
        'wrap-native',
        'unwrapNative',
        'unwrap-native',
        'wrapApprove',
        'wrap',
        'unwrap',
        'finalizeUnwrap',
        // Solana confidential transfer (shield / unshield carry no recipients)
        'confidentialTransfer',
        'contractCall',
        // Staking — 'delegate' also covers SOL solDelegateIntent
        'delegate',
        'undelegate',
        'switchValidator',
        'stake',
        'unstake',
        'stakeWithCallData',
        'unstakeWithCallData',
        'transferStake',
        'increaseStake',
        'goUnstake',
        'claim',
        'stakeClaimRewards',
        'createAccount',
        // Canton operations with no SDK-level recipients.
        'transferAccept',
        'transferReject',
        'transferOfferWithdrawn',
        'cosignDelegationAccept',
        'allocationAllocate',
        'allocationOfferWithdrawn',
        'cantonCommand',
        'cantonBroadridgeStandingDelegation',
        'cantonEndInvestorOnboardingOffer',
        'cantonEndInvestorOnboardingAccept',
        'cantonEndInvestorOnboardingReject',
        'cantonEndInvestorOnboardingCancel',
        'cantonEndInvestorOffboarding',
        'cantonParticipantOnboardingRequest',
        'cantonParticipantAllowListAdd',
        'cantonParticipantAllowListRemove',
        'cantonGovernanceLockCreate',
        'cantonGovernanceLockUnlock',
        'cantonGovernanceLockProvisionalUnlock',
        'pledge',
        // Avalanche / Flare cross-chain atomic imports
        'import',
        'importtoc',
        // SOL: deactivate stake account (solDeactivateIntent)
        'deactivate',
        // SOL: authorize stake account (solAuthorizeIntent)
        'authorize',
      ];
      expected.forEach((t) => assert.ok(NO_RECIPIENT_TX_TYPES.has(t), `${t} should be in NO_RECIPIENT_TX_TYPES`));
      assert.strictEqual(NO_RECIPIENT_TX_TYPES.size, expected.length);
    });

    it('does not contain value-transfer types', function () {
      ['payment', 'fanout', 'vote', 'transfer'].forEach((t) => {
        assert.ok(!NO_RECIPIENT_TX_TYPES.has(t), `${t} must NOT be in NO_RECIPIENT_TX_TYPES`);
      });
    });
  });

  describe('resolveEffectiveTxParams', function () {
    it('propagates the persisted CIP-0127 create-lock intent when signing carries no txParams', function () {
      const intent = {
        intentType: 'cantonGovernanceLockCreate',
        lockKind: 'sv-lock',
        lockSubject: 'Example-SV-1',
        amount: '10000',
      };
      const result = resolveEffectiveTxParams(
        makeTxRequest({ intent: intent as unknown as PopulatedIntent }),
        undefined
      );
      assert.strictEqual(result.type, 'cantonGovernanceLockCreate');
      assert.deepStrictEqual(result.cantonGovernanceLockIntent, intent);
    });

    it('propagates the persisted CIP-0127 regular unlock intent', function () {
      const intent = {
        intentType: 'cantonGovernanceLockUnlock',
        lockKind: 'fa-lock',
        lockSubject: 'fa-provider::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158',
        unlockAmount: '5000',
        vestingStartTime: '2026-12-02T00:00:00.000Z',
      };
      const result = resolveEffectiveTxParams(
        makeTxRequest({ intent: intent as unknown as PopulatedIntent }),
        undefined
      );
      assert.strictEqual(result.type, 'cantonGovernanceLockUnlock');
      assert.deepStrictEqual(result.cantonGovernanceLockIntent, intent);
    });

    it('propagates the persisted CIP-0127 provisional unlock intent', function () {
      const intent = {
        intentType: 'cantonGovernanceLockProvisionalUnlock',
        lockKind: 'provisional-fa-lock',
        lockSubject: 'fa-provider::1220ade60300cf7d0b18ffaa2ffe4f492ad1ad601cfc162b20f77ec99d16c2c2f158',
        unlockAmount: '5000',
      };
      const result = resolveEffectiveTxParams(
        makeTxRequest({ intent: intent as unknown as PopulatedIntent }),
        undefined
      );
      assert.strictEqual(result.type, 'cantonGovernanceLockProvisionalUnlock');
      assert.deepStrictEqual(result.cantonGovernanceLockIntent, intent);
    });

    it('does not override a caller-supplied CIP-0127 intent', function () {
      const stored = { intentType: 'cantonGovernanceLockCreate', amount: '1' };
      const supplied = { intentType: 'cantonGovernanceLockCreate', amount: '2' };
      const result = resolveEffectiveTxParams(makeTxRequest({ intent: stored as unknown as PopulatedIntent }), {
        cantonGovernanceLockIntent: supplied,
      });
      assert.strictEqual(result.cantonGovernanceLockIntent, supplied);
    });

    it('passes through txParams.recipients when present', function () {
      const txRequest = makeTxRequest();
      const txParams = { recipients: [{ address: '0xabc', amount: '100' }] };
      const result = resolveEffectiveTxParams(txRequest, txParams);
      assert.deepStrictEqual(result.recipients, txParams.recipients);
    });

    it('falls back to intent.recipients when txParams has none', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'payment',
          recipients: [{ address: { address: '0xabc' }, amount: { value: '500', symbol: 'eth' } }],
        } as any,
      });
      const result = resolveEffectiveTxParams(txRequest, {});
      assert.strictEqual(result.recipients?.length, 1);
      assert.strictEqual(result.recipients?.[0].address, '0xabc');
      assert.strictEqual(result.recipients?.[0].amount, '500');
    });

    it('falls back to intent.recipients when the intent stores the address as a plain string', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'payment',
          recipients: [{ address: '0xabc', amount: { value: '500', symbol: 'eth' } }],
        } as any,
      });
      const result = resolveEffectiveTxParams(txRequest, {});
      assert.strictEqual(result.recipients?.[0].address, '0xabc');
    });

    describe('split count propagation (Canton fanout)', function () {
      const splitIntent = {
        intentType: 'payment',
        numberOfSplits: 2,
        recipients: [{ address: '0xabc', amount: { value: '500', symbol: 'eth' } }],
      } as any;

      it('derives numberOfSplits from the intent when txParams is undefined (signAndSendTxRequest path)', function () {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: splitIntent }), undefined);
        assert.strictEqual(result.numberOfSplits, 2);
      });

      it('does not overwrite numberOfSplits supplied by the caller', function () {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: splitIntent }), { numberOfSplits: 5 });
        assert.strictEqual(result.numberOfSplits, 5);
      });

      it('leaves numberOfSplits undefined when the intent has none or a non-numeric one', function () {
        const noSplits = { intentType: 'payment', recipients: splitIntent.recipients } as any;
        assert.strictEqual(resolveEffectiveTxParams(makeTxRequest({ intent: noSplits }), {}).numberOfSplits, undefined);
        const stringSplits = { ...splitIntent, numberOfSplits: '2' };
        assert.strictEqual(
          resolveEffectiveTxParams(makeTxRequest({ intent: stringSplits }), {}).numberOfSplits,
          undefined
        );
      });
    });

    it('resolves txType from intent.intentType when txParams.type is absent', function () {
      const txRequest = makeTxRequest({ intent: { intentType: 'consolidate' } as any });
      const result = resolveEffectiveTxParams(txRequest, {});
      assert.strictEqual(result.type, 'consolidate');
    });
    it('propagates the executor party from a Canton standing delegation intent', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'cantonBroadridgeStandingDelegation',
          executorPartyId: 'executor::1220bbbb',
        } as PopulatedIntent,
      });
      const result = resolveEffectiveTxParams(txRequest, undefined);
      assert.strictEqual(result.type, 'cantonBroadridgeStandingDelegation');
      assert.strictEqual(result.executorPartyId, 'executor::1220bbbb');
      assert.strictEqual(result.recipients, undefined);
    });

    describe('Canton participant allow-list intent propagation', function () {
      for (const intentType of ['cantonParticipantAllowListAdd', 'cantonParticipantAllowListRemove'] as const) {
        it(`propagates persisted fields for ${intentType} when signing carries no txParams`, function () {
          const txRequest = makeTxRequest({
            intent: {
              intentType,
              endInvestorPartyIds: ['investor-1::1220aaaa', 'investor-2::1220bbbb'],
              participantPartyId: 'participant::1220cccc',
              participantServiceCid: '00servicecid',
              allowListCid: '00allowlistcid',
              credentialCids: ['00cred1', '00cred2'],
            } as PopulatedIntent,
          });
          const result = resolveEffectiveTxParams(txRequest, undefined);
          assert.strictEqual(result.type, intentType);
          assert.deepStrictEqual(result.endInvestorPartyIds, ['investor-1::1220aaaa', 'investor-2::1220bbbb']);
          assert.strictEqual(result.participantPartyId, 'participant::1220cccc');
          assert.strictEqual(result.participantServiceCid, '00servicecid');
          assert.strictEqual(result.allowListCid, '00allowlistcid');
          assert.deepStrictEqual(result.credentialCids, ['00cred1', '00cred2']);
          assert.strictEqual(result.recipients, undefined);
        });
      }

      it('does not overwrite caller-supplied allow-list hints', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'cantonParticipantAllowListRemove',
            endInvestorPartyIds: ['investor-1::1220aaaa'],
            participantServiceCid: '00intent-service',
            allowListCid: '00intent-allowlist',
            credentialCids: ['00intent-cred'],
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, {
          type: 'cantonParticipantAllowListRemove',
          participantServiceCid: '00caller-service',
          allowListCid: '00caller-allowlist',
          credentialCids: ['00caller-cred'],
        });
        assert.strictEqual(result.participantServiceCid, '00caller-service');
        assert.strictEqual(result.allowListCid, '00caller-allowlist');
        assert.deepStrictEqual(result.credentialCids, ['00caller-cred']);
      });
    });

    describe('ERC-7984 shield wrapParams propagation', function () {
      const tokenName = 'hteth:cusdt';
      const amount = '1000000';

      it('derives wrapParams from a wrapApprove intent when txParams is undefined (pendingApproval re-sign path)', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'wrapApprove', tokenName, amount } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, undefined);
        assert.strictEqual(result.type, 'wrapApprove');
        assert.deepStrictEqual(result.wrapParams, { tokenName, amount });
      });

      it('derives wrapParams from a wrap intent', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'wrap', tokenName, amount } as PopulatedIntent });
        assert.deepStrictEqual(resolveEffectiveTxParams(txRequest, undefined).wrapParams, { tokenName, amount });
      });

      it('does not overwrite wrapParams supplied by the caller', function () {
        const callerWrapParams = { tokenName: 'hteth:ctest1', amount: '5' };
        const txRequest = makeTxRequest({
          intent: { intentType: 'wrapApprove', tokenName, amount } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, { type: 'wrapApprove', wrapParams: callerWrapParams });
        assert.deepStrictEqual(result.wrapParams, callerWrapParams);
      });

      it('does not derive wrapParams for other intent types or a non-string amount', function () {
        const other = makeTxRequest({ intent: { intentType: 'tokenApproval', tokenName, amount } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(other, undefined).wrapParams, undefined);

        const objectAmount = makeTxRequest({
          intent: {
            intentType: 'wrapApprove',
            tokenName,
            amount: { value: amount, symbol: tokenName },
          } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(objectAmount, undefined).wrapParams, undefined);
      });
    });

    describe('tokenName propagation (tokenApproval)', function () {
      const approvalTokenName = 'hteth:stgusd1';

      it('derives tokenName from the intent when txParams is undefined (pendingApproval re-sign path)', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'tokenApproval', tokenName: approvalTokenName } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, undefined);
        assert.strictEqual(result.tokenName, approvalTokenName);
        assert.strictEqual(result.type, 'tokenApproval');
        assert.strictEqual(result.recipients, undefined);
      });

      it('does not overwrite a caller-supplied tokenName', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'tokenApproval', tokenName: approvalTokenName } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { tokenName: 'hteth:usdc' }).tokenName, 'hteth:usdc');
      });

      it('does not attach a stored tokenName to a caller-declared payment', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'payment', tokenName: approvalTokenName, recipients: [] } as unknown as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(
          txRequest,
          { type: 'transfer', recipients: [{ address: '0xabc', amount: '1' }] },
          'hteth'
        );
        assert.strictEqual(result.tokenName, undefined);
      });

      it('does not attach a stored tokenApproval tokenName when the caller declared another type', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'tokenApproval', tokenName: approvalTokenName } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { type: 'transfer' }).tokenName, undefined);
      });
    });

    describe('stored bridgeFunds amount propagation (CECHO-2690)', function () {
      // Production stored-intent shape (45 rows): { intentType: 'bridgeFunds', amount: { symbol, value } }.
      const storedBridgeIntent = {
        intentType: 'bridgeFunds',
        amount: { symbol: 'hypeevm', value: '21000000000000000' },
      } as PopulatedIntent;

      it('derives intentAmount from the intent when txParams is undefined (pendingApproval re-sign path)', function () {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: storedBridgeIntent }), undefined, 'hypeevm');
        assert.strictEqual(result.type, 'bridgeFunds');
        assert.deepStrictEqual(result.intentAmount, { value: '21000000000000000', symbol: 'hypeevm' });
        assert.strictEqual(result.recipients, undefined);
      });

      it('does not overwrite a caller-supplied intentAmount', function () {
        const callerAmount = { value: '1', symbol: 'hypeevm' };
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: storedBridgeIntent }), {
          intentAmount: callerAmount,
        });
        assert.deepStrictEqual(result.intentAmount, callerAmount);
      });

      it('does not attach the stored amount to a caller-declared payment', function () {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: storedBridgeIntent }), {
          type: 'transfer',
          recipients: [{ address: '0xabc', amount: '1' }],
        });
        assert.strictEqual(result.intentAmount, undefined);
      });

      it('ignores a string amount and a non-bridgeFunds intent', function () {
        const stringAmount = makeTxRequest({
          intent: { intentType: 'bridgeFunds', amount: '21000000000000000' } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(stringAmount, {}).intentAmount, undefined);

        const otherIntent = makeTxRequest({
          intent: {
            intentType: 'payment',
            amount: { value: '21000000000000000', symbol: 'hypeevm' },
            recipients: [{ address: { address: '0xabc' }, amount: { value: '1', symbol: 'hypeevm' } }],
          } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(otherIntent, undefined).intentAmount, undefined);
      });
    });

    describe('stored transferToken tokenData preservation (CECHO-2690)', function () {
      // Production ETH/Arbitrum shape: amount.value is the '0' placeholder and tokenData carries the quantity.
      const storedTokenIntent = {
        intentType: 'transferToken',
        recipients: [
          {
            address: { address: '0x7e85bdc27c050e3905ebf4b8e634d9ad6edd0de6' },
            amount: { value: '0', symbol: 'usdt' },
            tokenData: { tokenName: 'usdt', tokenQuantity: '1000000', tokenType: 'ERC20' },
          },
        ],
      } as unknown as PopulatedIntent;

      it('carries tokenData onto the reconstructed recipient', function () {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: storedTokenIntent }), undefined, 'eth');
        assert.strictEqual(result.type, 'transferToken');
        assert.strictEqual(result.recipients?.[0].amount, '0');
        assert.deepStrictEqual(result.recipients?.[0].tokenData, {
          tokenName: 'usdt',
          tokenQuantity: '1000000',
          tokenType: 'ERC20',
        });
      });

      it('does not invent tokenData when the stored intent has none', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'transferToken',
            recipients: [{ address: { address: '0xabc' }, amount: { value: '1', symbol: 'eth' } }],
          } as unknown as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, {}).recipients?.[0].tokenData, undefined);
      });

      it('leaves caller-supplied recipients untouched', function () {
        const callerRecipients = [{ address: '0xabc', amount: '5' }];
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: storedTokenIntent }), {
          recipients: callerRecipients,
        });
        assert.strictEqual(result.recipients, callerRecipients);
      });
    });

    describe('intent nonce propagation (fillNonce only, CECHO-2690)', function () {
      it('derives nonce from the intent when txParams is undefined', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: '7' } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, undefined).nonce, '7');
      });

      it('does not overwrite a caller-supplied nonce', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: '7' } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { nonce: '9' }).nonce, '9');
      });

      it('preserves numeric stored nonce including 0', function () {
        const zeroNonceReq = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: 0 } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(zeroNonceReq, undefined).nonce, '0');

        const nonZeroNonceReq = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: 42 } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(nonZeroNonceReq, undefined).nonce, '42');
      });

      it('does not overwrite caller-supplied numeric nonce 0', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: '7' } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { nonce: 0 }).nonce, 0);
      });

      it('does not attach the stored nonce to a caller-declared payment', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: '7' } as PopulatedIntent });
        const result = resolveEffectiveTxParams(
          txRequest,
          { type: 'transfer', recipients: [{ address: '0xabc', amount: '1' }] },
          'hteth'
        );
        assert.strictEqual(result.type, 'transfer');
        assert.strictEqual(result.nonce, undefined);
      });

      it('does not attach a stored fillNonce nonce when the caller declared another type', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: '7' } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { type: 'acceleration' }).nonce, undefined);
      });

      it('does not attach a stored nonce when the intent is not a fillNonce intent', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'acceleration', nonce: '7' } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, undefined).nonce, undefined);
      });

      it('keeps the caller nonce when a fillNonce caller pairs with a non-fillNonce intent', function () {
        // Inverse of the stored-`fillNonce` case: the resolved type alone must not be enough to pull
        // the stored intent's nonce in, so the caller's own nonce stays authoritative.
        const txRequest = makeTxRequest({ intent: { intentType: 'acceleration', nonce: '7' } as PopulatedIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { type: 'fillNonce', nonce: '9' }).nonce, '9');

        // Same intent, caller declares `fillNonce` but supplies no nonce: nothing is inherited.
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { type: 'fillNonce' }).nonce, undefined);
      });

      it('ignores negative, non-integer, or non-finite numeric stored nonces', function () {
        for (const badNonce of [-1, 1.5, NaN, Infinity]) {
          const txRequest = makeTxRequest({ intent: { intentType: 'fillNonce', nonce: badNonce } as PopulatedIntent });
          assert.strictEqual(resolveEffectiveTxParams(txRequest, undefined).nonce, undefined);
        }
      });
    });

    describe('intent receiveAddress propagation (fillNonce only, CECHO-2690 review)', function () {
      const receiveAddress = '0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed';
      const fillNonceIntent = { intentType: 'fillNonce', receiveAddress } as PopulatedIntent;

      it('derives receiveAddress from the intent when txParams is undefined', function () {
        const txRequest = makeTxRequest({ intent: fillNonceIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, undefined).receiveAddress, receiveAddress);
      });

      it('does not overwrite a caller-supplied receiveAddress', function () {
        const txRequest = makeTxRequest({ intent: fillNonceIntent });
        const callerReceiveAddress = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359';
        assert.strictEqual(
          resolveEffectiveTxParams(txRequest, { receiveAddress: callerReceiveAddress }).receiveAddress,
          callerReceiveAddress
        );
      });

      it('does not propagate an empty or whitespace-only stored receiveAddress', function () {
        for (const empty of ['', '   ']) {
          const txRequest = makeTxRequest({
            intent: { intentType: 'fillNonce', receiveAddress: empty } as PopulatedIntent,
          });
          assert.strictEqual(resolveEffectiveTxParams(txRequest, undefined).receiveAddress, undefined);
        }
      });

      it('does not attach a stored fillNonce receiveAddress when the caller declared another type', function () {
        const txRequest = makeTxRequest({ intent: fillNonceIntent });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { type: 'acceleration' }).receiveAddress, undefined);
      });

      it('does not attach a stored receiveAddress when the intent is not a fillNonce intent', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'acceleration', receiveAddress } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, undefined).receiveAddress, undefined);
      });

      it('does not inherit a non-fillNonce intent receiveAddress for a fillNonce caller', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'acceleration', receiveAddress } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(txRequest, { type: 'fillNonce' }).receiveAddress, undefined);
      });
    });

    describe('tx-level memo propagation', function () {
      it('derives memo from the intent when txParams is undefined (pendingApproval re-sign path)', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [{ address: { address: 'cosmos1abc' }, amount: { value: '100', symbol: 'atom' } }],
            memo: '153',
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, undefined);
        assert.deepStrictEqual(result.memo, { value: '153', type: 'text' });
      });
      it('does not overwrite memo supplied by the caller', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [{ address: { address: 'cosmos1abc' }, amount: { value: '100', symbol: 'atom' } }],
            memo: '153',
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, { memo: { value: '999', type: 'id' } });
        assert.deepStrictEqual(result.memo, { value: '999', type: 'id' });
      });

      it('does not derive memo when the intent has none or an empty one', function () {
        const recipient = { address: { address: 'cosmos1abc' }, amount: { value: '100', symbol: 'atom' } };
        const noMemo = makeTxRequest({
          intent: { intentType: 'payment', recipients: [recipient] } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(noMemo, undefined).memo, undefined);

        const emptyMemo = makeTxRequest({
          intent: { intentType: 'payment', recipients: [recipient], memo: '' } as PopulatedIntent,
        });
        assert.strictEqual(resolveEffectiveTxParams(emptyMemo, undefined).memo, undefined);
      });
    });

    it('does not throw for exempt types', function () {
      for (const txType of [
        'acceleration',
        'consolidate',
        'contractCall',
        'delegate',
        'stake',
        'createAccount',
        'pledge',
        'import',
        'importtoc',
        'deactivate',
      ]) {
        const txRequest = makeTxRequest();
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, { type: txType }));
      }
    });

    it('does not require recipients for Canton intents resolved from the tx request', function () {
      const cantonIntentTypes = [
        'transferAccept',
        'transferReject',
        'transferOfferWithdrawn',
        'cosignDelegationAccept',
        'allocationAllocate',
        'allocationOfferWithdrawn',
        'cantonCommand',
        'cantonEndInvestorOnboardingOffer',
        'cantonEndInvestorOnboardingAccept',
        'cantonEndInvestorOnboardingReject',
        'cantonEndInvestorOnboardingCancel',
        'cantonEndInvestorOffboarding',
        'cantonParticipantOnboardingRequest',
        'cantonBroadridgeStandingDelegation',
        'cantonParticipantAllowListAdd',
        'cantonParticipantAllowListRemove',
      ];

      for (const intentType of cantonIntentTypes) {
        const intent: PopulatedIntent = { intentType };
        const txRequest = makeTxRequest({ intent });
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, undefined));
      }
    });

    it('does not require recipients for a Solana confidentialTransfer shield or unshield', function () {
      for (const operation of ['deposit', 'withdraw']) {
        const txRequest = makeTxRequest({
          intent: { intentType: 'confidentialTransfer', token: 'tsol:cttest', operation, amount: '1500' } as any,
        });
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, undefined));
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, { type: 'confidentialTransfer' }));
      }
    });

    it('does not require recipients for a wrapApprove intent', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'wrapApprove',
          tokenName: 'hteth:cusdt',
          amount: '1000000',
        } as any,
      });

      const result = resolveEffectiveTxParams(txRequest, {});

      assert.strictEqual(result.type, 'wrapApprove');
      assert.strictEqual(result.recipients, undefined);
    });

    it('does not require recipients for a wrap intent', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'wrap',
          tokenName: 'hteth:cusdt',
          amount: '1000000',
        } as any,
      });

      const result = resolveEffectiveTxParams(txRequest, {});

      assert.strictEqual(result.type, 'wrap');
      assert.strictEqual(result.recipients, undefined);
    });

    it('does not require recipients for an unwrap intent', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'unwrap',
          tokenName: 'hteth:cusdt',
          amount: '1000000',
        },
      });

      const result = resolveEffectiveTxParams(txRequest, {});

      assert.strictEqual(result.type, 'unwrap');
      assert.strictEqual(result.recipients, undefined);
    });

    it('does not require recipients for a WP-created finalizeUnwrap intent', function () {
      // WP creates the finalize txnReq at READY_TO_FINALIZE (CHALO-1139); the client
      // signs it — requestId/cleartextAmount/decryptionProof live in the calldata,
      // verification decodes them from txHex, and no SDK-level recipients exist.
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'finalizeUnwrap',
        },
      });

      const result = resolveEffectiveTxParams(txRequest, {});

      assert.strictEqual(result.type, 'finalizeUnwrap');
      assert.strictEqual(result.recipients, undefined);
    });

    it('does not throw for Avalanche cross-chain imports resolved from intent.intentType', function () {
      // P-chain and C-chain import intents legitimately carry no recipients —
      // the wallet imports its own UTXOs and the destination address is the
      // wallet itself. The intentType lives only on the intent (txParams.type
      // is unset on the MPC signing call) so the guard must read it from there.
      for (const intentType of ['import', 'importtoc']) {
        const txRequest = makeTxRequest({ intent: { intentType } as any });
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, {}));
      }
    });

    describe('native wrap/unwrap intents', function () {
      // Regression test for the camelCase/kebab-case asymmetry. This set is matched
      // against BOTH txParams.type (buildParams.type — camelCase, from wallet.sendMany)
      // and intent.intentType (kebab-case, as WP persists it). Signing paths that carry
      // no txParams — pendingApproval.approve() → recreateTxRequest() → signTxRequest()
      // — only ever see the kebab-case spelling, so both must be registered.
      it('does not throw when the type comes from buildParams.type (camelCase)', function () {
        for (const txType of ['wrapNative', 'unwrapNative']) {
          const txRequest = makeTxRequest();
          assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, { type: txType }));
        }
      });

      it('does not throw when the type comes only from intent.intentType (kebab-case)', function () {
        for (const intentType of ['wrap-native', 'unwrap-native']) {
          const txRequest = makeTxRequest({ intent: { intentType } as any });
          const result = resolveEffectiveTxParams(txRequest, {});
          assert.strictEqual(result.type, intentType);
          assert.strictEqual(result.recipients, undefined);
        }
      });

      it('does not throw when txParams is undefined entirely (pendingApproval re-sign path)', function () {
        for (const intentType of ['wrap-native', 'unwrap-native']) {
          const txRequest = makeTxRequest({ intent: { intentType, vaultId: 'vlt-weth-1', amount: '10' } as any });
          assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, undefined));
        }
      });
    });

    describe('DeFi vault intent propagation (kebab-case persisted intentTypes)', function () {
      // WP persists defi intentTypes kebab-case with the defiParams flattened onto the
      // intent by createIntent (vaultId/amount; shareTokenAmount for defi-withdraw —
      // see mpcUtils.createIntent). pendingApproval.approve() → recreateTxRequest() →
      // signTxRequest() carries no txParams, so the intent is the ONLY source of both
      // the type and the defiParams. The coin verifier's dedicated DeFi calldata checks
      // (abstractEthLikeNewCoins.verifyTssTransaction) key on the camelCase txParams.type
      // and read txParams.defiParams, so the type must be normalized and defiParams
      // reconstructed — otherwise the PA-approved leg skips DeFi verification entirely.
      const kebabToCamel: Record<string, string> = {
        'defi-approve': 'defiApprove',
        'defi-deposit': 'defiDeposit',
        'defi-withdraw': 'defiWithdraw',
      };

      it('does not throw for kebab-case DeFi intents signed without txParams (PA approve path)', function () {
        for (const intentType of Object.keys(kebabToCamel)) {
          const txRequest = makeTxRequest({ intent: { intentType } as PopulatedIntent });
          const result = resolveEffectiveTxParams(txRequest, undefined);
          assert.strictEqual(result.type, kebabToCamel[intentType]);
          assert.strictEqual(result.recipients, undefined);
        }
      });

      it('reconstructs defiParams from the flattened intent (vaultId/amount, shareTokenAmount for withdraw)', function () {
        for (const intentType of Object.keys(kebabToCamel)) {
          const txRequest = makeTxRequest({
            intent: {
              intentType,
              vaultId: 'vlt-galaxy-usdc',
              amount: '1000000',
              shareTokenAmount: '900000',
            } as PopulatedIntent,
          });
          const result = resolveEffectiveTxParams(txRequest, undefined);
          assert.strictEqual(result.type, kebabToCamel[intentType]);
          assert.deepStrictEqual(result.defiParams, {
            vaultId: 'vlt-galaxy-usdc',
            amount: intentType === 'defi-withdraw' ? '900000' : '1000000',
          });
        }
      });

      it('propagates operationId from the intent onto the reconstructed defiParams', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'defi-deposit',
            vaultId: 'vlt-galaxy-usdc',
            amount: '1000000',
            operationId: 'op-123',
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, undefined);
        assert.deepStrictEqual(result.defiParams, {
          vaultId: 'vlt-galaxy-usdc',
          amount: '1000000',
          operationId: 'op-123',
        });
      });

      it('does not overwrite defiParams supplied by the caller', function () {
        const callerDefiParams = { vaultId: 'vlt-caller', amount: '5' };
        const txRequest = makeTxRequest({
          intent: { intentType: 'defi-approve', vaultId: 'vlt-galaxy-usdc', amount: '1000000' } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, { type: 'defiApprove', defiParams: callerDefiParams });
        assert.deepStrictEqual(result.defiParams, callerDefiParams);
      });

      it('does not derive defiParams for non-defi intents', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'consolidate' } as PopulatedIntent });
        const result = resolveEffectiveTxParams(txRequest, undefined);
        assert.strictEqual(result.defiParams, undefined);
      });

      it('reconstructs nothing (fail closed) when the flattened intent fields are malformed', function () {
        // Non-string amount/shareTokenAmount or a missing/non-string vaultId ⇒ no
        // defiParams reach the coin verifier, which then rejects the sign with
        // 'missing required intent parameters' — fail closed (see the analogous
        // wrapParams non-string-amount test above).
        const malformedIntents: PopulatedIntent[] = [
          { intentType: 'defi-deposit', vaultId: 'vlt-galaxy-usdc', amount: { value: '1000000' } } as PopulatedIntent,
          // Deliberately malformed shapes — the double cast is the point of the test.
          {
            intentType: 'defi-withdraw',
            vaultId: 'vlt-galaxy-usdc',
            shareTokenAmount: 900000,
          } as unknown as PopulatedIntent,
          { intentType: 'defi-approve', amount: '1000000' } as PopulatedIntent,
        ];
        for (const intent of malformedIntents) {
          const txRequest = makeTxRequest({ intent });
          const result = resolveEffectiveTxParams(txRequest, undefined);
          // The type still normalizes so the verifier routes into its DeFi
          // calldata checks — but with no defiParams to check against.
          assert.strictEqual(result.type, kebabToCamel[intent.intentType]);
          assert.strictEqual(result.defiParams, undefined);
        }
      });
    });

    it('does not throw when buildParams.type is PascalCase but intent.intentType is lowercase', function () {
      // signTransactionTss passes txPrebuild.buildParams as txParams. Prebuild uses
      // type: 'Import' while WP stores intentType: 'import' on the txRequest.
      const txRequest = makeTxRequest({ intent: { intentType: 'import', recipients: [] } as any });
      assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, { type: 'Import', recipients: [] }));
    });

    it('throws InvalidTransactionError for unknown types with no recipients', function () {
      const txRequest = makeTxRequest();
      assert.throws(
        () => resolveEffectiveTxParams(txRequest, { type: 'payment' }),
        InvalidTransactionError,
        'should throw for payment type with no recipients'
      );
    });

    it('throws when txParams is undefined and no intent', function () {
      const txRequest = makeTxRequest();
      assert.throws(() => resolveEffectiveTxParams(txRequest, undefined), InvalidTransactionError);
    });

    it('does not throw when intent has stakingRequestId (staking bypass)', function () {
      const txRequest = makeTxRequest({
        intent: { intentType: 'delegate', stakingRequestId: 'staking-req-123' } as any,
      });
      assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, {}));
    });

    it('propagates stakingRequestId from intent into effectiveTxParams', function () {
      const txRequest = makeTxRequest({
        intent: { intentType: 'delegate', stakingRequestId: 'staking-req-456' } as any,
      });
      const result = resolveEffectiveTxParams(txRequest, {});
      assert.strictEqual(result.stakingRequestId, 'staking-req-456');
    });

    it('does not overwrite existing stakingRequestId in txParams', function () {
      const txRequest = makeTxRequest({
        intent: { intentType: 'delegate', stakingRequestId: 'from-intent' } as any,
      });
      const result = resolveEffectiveTxParams(txRequest, { stakingRequestId: 'from-caller' });
      assert.strictEqual(result.stakingRequestId, 'from-caller');
    });

    describe('stored FLRP stakingOptions propagation (CECHO-2904)', () => {
      // Production persisted-intent shape (Coston2 txRequest b5f89e8b): Wallet Platform
      // stores the staking-service stake intent verbatim, with the delegation parameters
      // nested under intent.stakingOptions. rewardAddress is optional on the intent.
      const stakingOptions = {
        nodeID: 'NodeID-AKt7WaK6ozEy5K8azKNacZXLzxZ9xFgC7',
        amount: '50000000000000',
        durationSeconds: 14 * 24 * 60 * 60,
        rewardAddress: 'P-costwo1yslkt77vs3vyjtsf6a5ncwtx5u6vpgc0ga7kx6',
      };
      const stakeIntent = {
        intentType: 'stake',
        stakingRequestId: 'staking-req-1',
        recipients: [],
        stakingOptions,
      } as unknown as PopulatedIntent;

      it('derives stakingOptions from a stake intent when txParams is undefined (MPC signing path)', () => {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: stakeIntent }), undefined, 'tflrp');
        assert.strictEqual(result.type, 'stake');
        assert.deepStrictEqual(result.stakingOptions, stakingOptions);
      });

      it('omits an absent or empty stored rewardAddress from the surfaced stakingOptions', () => {
        for (const rewardAddress of [undefined, '']) {
          const intent = {
            ...stakeIntent,
            stakingOptions: { ...stakingOptions, rewardAddress },
          } as unknown as PopulatedIntent;
          const result = resolveEffectiveTxParams(makeTxRequest({ intent }), undefined, 'tflrp');
          assert.deepStrictEqual(result.stakingOptions, {
            nodeID: stakingOptions.nodeID,
            amount: stakingOptions.amount,
            durationSeconds: stakingOptions.durationSeconds,
          });
        }
      });

      it('does not overwrite stakingOptions supplied by the caller', () => {
        const callerStakingOptions = {
          nodeID: 'NodeID-CallerNode1234567890abcdefghijklmnopq',
          amount: '1',
          durationSeconds: '60',
        };
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: stakeIntent }), {
          type: 'stake',
          stakingOptions: callerStakingOptions,
        });
        assert.deepStrictEqual(result.stakingOptions, callerStakingOptions);
      });

      it('does not attach stored stakingOptions to a caller-declared non-stake type', () => {
        const result = resolveEffectiveTxParams(makeTxRequest({ intent: stakeIntent }), {
          type: 'consolidate',
          recipients: [{ address: '0xabc', amount: '1' }],
        });
        assert.strictEqual(result.stakingOptions, undefined);
      });

      it('does not propagate stakingOptions when the intent is not a stake intent', () => {
        const intent = {
          ...stakeIntent,
          intentType: 'payment',
          recipients: [{ address: { address: '0xabc' }, amount: { value: '1', symbol: 'flr' } }],
        } as unknown as PopulatedIntent;
        const result = resolveEffectiveTxParams(makeTxRequest({ intent }), undefined, 'tflrp');
        assert.strictEqual(result.stakingOptions, undefined);
      });

      it('does not propagate malformed or incomplete stored stakingOptions', () => {
        // A malformed stored intent keeps the no-intent behavior (the coin verifier's
        // own fail-closed ownership checks) rather than surfacing partial data.
        const malformed = [
          { nodeID: '', amount: '1', durationSeconds: '60' },
          { amount: '1', durationSeconds: '60' },
          { nodeID: 'NodeID-AKt7WaK6ozEy5K8azKNacZXLzxZ9xFgC7', durationSeconds: '60' },
          { nodeID: 'NodeID-AKt7WaK6ozEy5K8azKNacZXLzxZ9xFgC7', amount: '1' },
          { nodeID: 'NodeID-AKt7WaK6ozEy5K8azKNacZXLzxZ9xFgC7', amount: { value: '1' }, durationSeconds: '60' },
          null,
        ];
        for (const bad of malformed) {
          const intent = { ...stakeIntent, stakingOptions: bad } as unknown as PopulatedIntent;
          const result = resolveEffectiveTxParams(makeTxRequest({ intent }), undefined, 'tflrp');
          assert.strictEqual(result.stakingOptions, undefined);
        }
      });
    });

    it('prefers txParams.recipients over intent.recipients', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'payment',
          recipients: [{ address: { address: '0xintent' }, amount: { value: '999', symbol: 'eth' } }],
        } as any,
      });
      const txParams = { recipients: [{ address: '0xcaller', amount: '100' }] };
      const result = resolveEffectiveTxParams(txRequest, txParams);
      assert.strictEqual(result.recipients?.[0].address, '0xcaller');
    });

    it('preserves data field from intent recipients', function () {
      const txRequest = makeTxRequest({
        intent: {
          intentType: 'payment',
          recipients: [{ address: { address: '0xabc' }, amount: { value: '100', symbol: 'eth' }, data: '0xdeadbeef' }],
        } as any,
      });
      const result = resolveEffectiveTxParams(txRequest, {});
      assert.strictEqual(result.recipients?.[0].data, '0xdeadbeef');
    });

    describe('tokenName preservation regression tests', function () {
      it('preserves tokenName from amount.symbol when it differs from chainName', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'UserWalletAddress111111111111111111111111111' },
                amount: { value: '1000000', symbol: 'tsol:usdc' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients?.length, 1);
        assert.strictEqual(result.recipients?.[0].tokenName, 'tsol:usdc');
      });

      it('does NOT set tokenName when symbol equals chainName (native SOL transfer)', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'RecipientAddress111111111111111111111111111' },
                amount: { value: '5000000000', symbol: 'tsol' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients?.[0].tokenName, undefined);
      });

      it('keeps tokenName when the chain passed is the token itself (wallet loaded via its token coin)', function () {
        // Regression: a tsol:usdcv2 withdrawal loads the wallet through the token coin, so the
        // signing caller passes 'tsol:usdcv2' as the chain name. A plain symbol-vs-chain comparison
        // saw them equal, treated the transfer as native, dropped tokenName, and the coin layer then
        // replayed the owner address against the token account: "Tx outputs does not match".
        const intent = {
          intentType: 'payment',
          recipients: [
            {
              address: { address: 'CHc8TiF9xoXoqoYEaQgVVwh2wXLjdAuHvD54SikuLZff' },
              amount: { value: '1000000', symbol: 'tsol:usdcv2' },
            },
          ],
        } as unknown as PopulatedIntent; // partial fixture: only the fields under test
        const txRequest = makeTxRequest({ intent });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol:usdcv2');
        assert.strictEqual(result.recipients?.[0].tokenName, 'tsol:usdcv2');
      });

      it('does NOT set tokenName for a native transfer signed from a token wallet', function () {
        const intent = {
          intentType: 'payment',
          recipients: [
            {
              address: { address: 'RecipientAddress111111111111111111111111111' },
              amount: { value: '5000000000', symbol: 'tsol' },
            },
          ],
        } as unknown as PopulatedIntent; // partial fixture: only the fields under test
        const txRequest = makeTxRequest({ intent });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol:usdcv2');
        assert.strictEqual(result.recipients?.[0].tokenName, undefined);
      });

      it('keeps the symbol for tokens statics does not know when the chain differs', function () {
        const intent = {
          intentType: 'payment',
          recipients: [
            {
              address: { address: 'RecipientAddress111111111111111111111111111' },
              amount: { value: '1', symbol: 'tsol:unknown-token' },
            },
          ],
        } as unknown as PopulatedIntent; // partial fixture: only the fields under test
        const txRequest = makeTxRequest({ intent });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients?.[0].tokenName, 'tsol:unknown-token');
      });

      it('prefers tokenData.tokenName over amount.symbol (uses distinct values to verify)', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'RecipientAddress111111111111111111111111111' },
                amount: { value: '500000', symbol: 'tsol:usdc-alt' },
                tokenData: { tokenType: 'fungible', tokenQuantity: '500000', tokenName: 'canonical-token-name' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients?.[0].tokenName, 'canonical-token-name');
      });

      it('falls back to amount.symbol when tokenData.tokenName is absent', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'RecipientAddress111111111111111111111111111' },
                amount: { value: '200000', symbol: 'sol:usdc' },
                tokenData: { tokenType: 'fungible', tokenQuantity: '200000' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'sol');
        assert.strictEqual(result.recipients?.[0].tokenName, 'sol:usdc');
      });

      it('falls back to amount.symbol when tokenData.tokenName is empty string', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'RecipientAddress111111111111111111111111111' },
                amount: { value: '100000', symbol: 'tsol:usdc' },
                tokenData: { tokenType: 'fungible', tokenQuantity: '100000', tokenName: '' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients?.[0].tokenName, 'tsol:usdc');
      });

      it('does NOT set tokenName when chainName is absent (legacy ECDSA callers, no tokenData)', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [{ address: { address: '0xabc' }, amount: { value: '100', symbol: 'eth' } }],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {});
        assert.strictEqual(result.recipients?.[0].tokenName, undefined);
        assert.strictEqual(result.recipients?.[0].address, '0xabc');
      });

      it('preserves tokenData.tokenName when chainName is absent (legacy ECDSA with tokenData)', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'transferToken',
            recipients: [
              {
                address: { address: '0xabc' },
                amount: { value: '1000', symbol: 'erc20:usdc' },
                tokenData: { tokenType: 'fungible', tokenQuantity: '1000', tokenName: 'eth:usdc' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {});
        assert.strictEqual(result.recipients?.[0].tokenName, 'eth:usdc');
      });

      it('sendMany tsol:usdc: does not throw and preserves tokenName in full round-trip', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'SolUserWallet1111111111111111111111111111111' },
                amount: { value: '2000000', symbol: 'tsol:usdc' },
              },
              {
                address: { address: 'SolUserWallet2222222222222222222222222222222' },
                amount: { value: '3000000', symbol: 'tsol:usdc' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients?.length, 2);
        result.recipients!.forEach((r) => assert.strictEqual(r.tokenName, 'tsol:usdc'));
        assert.strictEqual(result.recipients![0].amount, '2000000');
        assert.strictEqual(result.recipients![1].amount, '3000000');
      });

      it('handles mixed native + token recipients correctly', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [
              {
                address: { address: 'SolNative111111111111111111111111111111111' },
                amount: { value: '1000000000', symbol: 'tsol' },
              },
              {
                address: { address: 'SolToken111111111111111111111111111111111' },
                amount: { value: '500000', symbol: 'tsol:usdc' },
              },
            ],
          } as any,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'tsol');
        assert.strictEqual(result.recipients![0].tokenName, undefined);
        assert.strictEqual(result.recipients![1].tokenName, 'tsol:usdc');
      });
    });

    describe('SOL no-recipient intent types', function () {
      it('does not throw for "delegate" (solDelegateIntent)', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'delegate' } as any });
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, {}));
      });

      it('does not throw for "deactivate" (solDeactivateIntent)', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'deactivate' } as any });
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, {}));
      });

      it('does not throw for "authorize" (solAuthorizeIntent)', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'authorize' } as any });
        assert.doesNotThrow(() => resolveEffectiveTxParams(txRequest, {}));
      });

      it('throws for stakingAuthorize — must be validated at coin layer', function () {
        const txRequest = makeTxRequest({ intent: { intentType: 'stakingAuthorize' } as any });
        assert.throws(() => resolveEffectiveTxParams(txRequest, {}), InvalidTransactionError);
      });
      it('propagates newWithdrawPublicKey and stakeAccount from authorize intent', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'authorize',
            newWithdrawPublicKey: 'SomePubkey123',
            stakeAccount: 'StakeAcct456',
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, {});
        assert.strictEqual(result.newWithdrawPublicKey, 'SomePubkey123');
        assert.strictEqual(result.stakeAccount, 'StakeAcct456');
      });

      it('does not overwrite caller-supplied authorize fields', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'authorize',
            newWithdrawPublicKey: 'IntentKey',
            stakeAccount: 'IntentAcct',
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, {
          newWithdrawPublicKey: 'CallerKey',
          stakeAccount: 'CallerAcct',
        });
        assert.strictEqual(result.newWithdrawPublicKey, 'CallerKey');
        assert.strictEqual(result.stakeAccount, 'CallerAcct');
      });

      it('propagates validatorAddress, stakingAddress, and stakingAddresses from delegate intent', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'delegate',
            validatorAddress: 'ValidatorVote123',
            stakingAddress: 'StakeAcct1',
            stakingAddresses: ['StakeAcct1', 'StakeAcct2'],
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, {});
        assert.strictEqual(result.validatorAddress, 'ValidatorVote123');
        assert.strictEqual(result.stakingAddress, 'StakeAcct1');
        assert.deepStrictEqual(result.stakingAddresses, ['StakeAcct1', 'StakeAcct2']);
      });

      it('propagates stakingAddress and stakingAddresses from deactivate intent', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'deactivate',
            stakingAddress: 'StakeAcct1',
            stakingAddresses: ['StakeAcct1', 'StakeAcct2'],
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, {});
        assert.strictEqual(result.stakingAddress, 'StakeAcct1');
        assert.deepStrictEqual(result.stakingAddresses, ['StakeAcct1', 'StakeAcct2']);
      });

      it('does not leak SOL staking fields onto unrelated intent types', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            recipients: [{ address: { address: 'Dest' }, amount: { value: '1', symbol: 'sol' } }],
            newWithdrawPublicKey: 'SomeKey',
            stakeAccount: 'StakeAcct',
            validatorAddress: 'Validator',
            stakingAddress: 'StakeAcct',
          } as PopulatedIntent,
        });
        const result = resolveEffectiveTxParams(txRequest, {}, 'sol');
        assert.strictEqual(result.newWithdrawPublicKey, undefined);
        assert.strictEqual(result.stakeAccount, undefined);
        assert.strictEqual(result.validatorAddress, undefined);
        assert.strictEqual(result.stakingAddress, undefined);
      });
    });
  });

  describe('verifyNoRecipientIntent', function () {
    const validators = {
      delegate: {
        expectedDecodedTypes: ['StakingDelegate'],
        verifyIntentFields: (_explained: unknown, txParams: { validatorAddress?: string }) => {
          if (!txParams.validatorAddress) {
            throw new InvalidTransactionError('missing validatorAddress');
          }
        },
      },
    };

    it('passes when intentType, decodedType, and verifyIntentFields all match', function () {
      assert.doesNotThrow(() =>
        verifyNoRecipientIntent(validators, { type: 'delegate', validatorAddress: 'Val1' }, { type: 'StakingDelegate' })
      );
    });

    it('throws when intentType is missing or not in validators (fail closed)', function () {
      assert.throws(
        () => verifyNoRecipientIntent(validators, {}, { type: 'StakingDelegate' }),
        InvalidTransactionError
      );
      assert.throws(
        () => verifyNoRecipientIntent(validators, { type: 'unknown' }, { type: 'StakingDelegate' }),
        InvalidTransactionError
      );
      assert.throws(
        () => verifyNoRecipientIntent({}, { type: 'delegate' }, { type: 'StakingDelegate' }),
        InvalidTransactionError
      );
    });

    it('throws when decodedType does not match expectedDecodedTypes', function () {
      assert.throws(
        () => verifyNoRecipientIntent(validators, { type: 'delegate', validatorAddress: 'Val1' }, { type: 'Send' }),
        InvalidTransactionError
      );
    });

    it('propagates errors from verifyIntentFields', function () {
      assert.throws(
        () => verifyNoRecipientIntent(validators, { type: 'delegate' }, { type: 'StakingDelegate' }),
        /missing validatorAddress/
      );
    });

    describe('customTx rawTx propagation', function () {
      it('propagates persisted intent.rawTx for customTx when txParams has no rawTx', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'customTx', rawTx: 'AAACAAgBAQ==' } as unknown as TxRequest['intent'],
        });
        const result = resolveEffectiveTxParams(txRequest, undefined, 'tsui');
        assert.strictEqual(result.type, 'customTx');
        assert.strictEqual(result.rawTx, 'AAACAAgBAQ==');
      });

      it('does not overwrite caller-supplied rawTx with persisted intent.rawTx', function () {
        const txRequest = makeTxRequest({
          intent: { intentType: 'customTx', rawTx: 'intent-raw-tx' } as unknown as TxRequest['intent'],
        });
        const result = resolveEffectiveTxParams(txRequest, { type: 'customTx', rawTx: 'caller-raw-tx' }, 'tsui');
        assert.strictEqual(result.rawTx, 'caller-raw-tx');
      });

      it('does not propagate intent.rawTx for non-customTx intents', function () {
        const txRequest = makeTxRequest({
          intent: {
            intentType: 'payment',
            rawTx: 'AAACAAgBAQ==',
            recipients: [{ address: { address: '0x1' }, amount: { value: '100', symbol: 'tsui' } }],
          } as unknown as TxRequest['intent'],
        });
        const result = resolveEffectiveTxParams(txRequest, undefined, 'tsui');
        assert.strictEqual(result.rawTx, undefined);
      });
    });
  });
});
