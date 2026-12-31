import { coins } from '@bitgo/statics';
import { NoRecipientIntentSpec, TransactionParams } from '../../baseCoin';
import { InvalidTransactionError } from '../../errors';
import { PopulatedIntent, TxRequest } from './baseTypes';

/**
 * Transaction types that legitimately carry no explicit recipients.
 * These are the intentType strings as stored in TxRequest.intent.intentType by WP.
 * verifyTransaction handles no-recipient validation for these internally.
 * Mirrors the bypass list in abstractEthLikeNewCoins.ts verifyTssTransaction.
 *
 * ECDSA types: acceleration, fillNonce, transferToken, tokenApproval, consolidate,
 *              bridgeFunds, enableToken, customTx, wrapApprove, wrap, unwrap,
 *              finalizeUnwrap, contractCall
 * DeFi vault operations: defiApprove, defiDeposit, defiWithdraw (camelCase
 *              only — resolveEffectiveTxParams normalizes the kebab-case
 *              intentType WP persists)
 * CELO/ETH lock-based staking: stake, unstake, stakeWithCallData, unstakeWithCallData,
 *              transferStake, increaseStake, goUnstake
 * Claim rewards (BSC, CELO — TRX/SOL use EdDSA and are unaffected): claim, stakeClaimRewards
 */
export const NO_RECIPIENT_TX_TYPES = new Set([
  // ECDSA types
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
  // DeFi vault operations — recipients/calldata built server-side from defiParams.
  // Registered only in the camelCase txParams.type spelling: WP persists the
  // intentType kebab-case ('defi-approve' etc.), and resolveEffectiveTxParams
  // normalizes that persisted spelling to the camelCase type before any
  // consumer of this set sees it — so the no-txParams signing path
  // (pendingApproval.approve() → recreateTxRequest() → signTxRequest())
  // matches here AND reaches the coin verifier's dedicated DeFi calldata
  // checks, which also key on the camelCase type. The normalization is the
  // single bridge; do not rely on dual registration here.
  'defiApprove',
  'defiDeposit',
  'defiWithdraw',
  // Native wrap/unwrap (WETH9 deposit()/withdraw()) — calldata and the WETH9
  // address are resolved server-side from the vault binding, so no recipients.
  // Registered in BOTH spellings on purpose: this set is matched against
  // txParams.type, which is buildParams.type (camelCase, from wallet.sendMany),
  // AND against intent.intentType (kebab-case, as WP persists it). Signing paths
  // that carry no txParams — notably pendingApproval.approve() →
  // recreateTxRequest() → signTxRequest() with no txParams — only ever see the
  // kebab-case spelling.
  'wrapNative',
  'wrap-native',
  'unwrapNative',
  'unwrap-native',
  // ERC-7984 shield/unshield: approve/wrap/unwrap calldata is built server-side from the
  // intent, and finalizeUnwrap txnReqs are WP-created at READY_TO_FINALIZE (client signs
  // only) — none carry SDK-level recipients.
  'wrapApprove',
  'wrap',
  'unwrap',
  'finalizeUnwrap',
  // Solana confidential transfer: a shield and an unshield move the sender's own funds and carry no recipients.
  // Matched against txParams.type (buildParams.type, from wallet.sendMany) and against the persisted
  // intent.intentType, which is the same camelCase spelling, so the pendingApproval re-sign path matches too.
  'confidentialTransfer',
  // Smart contract invocations with no explicit SDK-level recipients
  'contractCall',

  // BSC/BNB delegation-based staking — intentType strings from TxRequest.intent.intentType.
  // Note: SOL solDelegateIntent also uses intentType "delegate".
  'delegate',
  'undelegate',
  'switchValidator',

  // CELO/ETH lock-based staking
  'stake',
  'unstake',
  'stakeWithCallData',
  'unstakeWithCallData',
  'transferStake',
  'increaseStake',
  'goUnstake',

  // Claim rewards — BSC and CELO (TRX/SOL/Cosmos use EdDSA, not affected by this guard)
  'claim',
  'stakeClaimRewards',

  'createAccount',
  // Canton operations with no SDK-level recipients. Canton.verifyTransaction validates these from the transaction itself.
  'transferAccept',
  'transferReject',
  'transferOfferWithdrawn',
  'cosignDelegationAccept',
  'allocationAllocate',
  'allocationOfferWithdrawn',
  // The reject is an IMS-prepared AllocationRequest_Reject command the user signs, and the intent's txRequestId is
  // what Canton.verifyTransaction binds. The dummy transferAcknowledge, cosignDelegationProposal and allocationRequest
  // requests stay out of this set: wallet platform marks them non-signable (listTxRequestAwaitingSignature.ts filters
  // them out of the awaiting-signature list) and their validators bind no transfer terms, so signing one is refused.
  'allocationReject',
  'cantonCommand',
  'cantonBroadridgeStandingDelegation',
  'cantonEndInvestorOnboardingOffer',
  'cantonEndInvestorOnboardingAccept',
  'cantonEndInvestorOnboardingReject',
  'cantonEndInvestorOnboardingCancel',
  'cantonEndInvestorOffboarding',
  'cantonParticipantOnboardingRequest',
  // CIP-0127 lock-manager requests: the lock-manager receiver is fixed and verified by Canton.verifyTransaction.
  'cantonGovernanceLockCreate',
  'cantonGovernanceLockUnlock',
  'cantonGovernanceLockProvisionalUnlock',

  'pledge',

  // Avalanche / Flare cross-chain atomic imports — recipients are not supplied
  // by the client because the import consumes UTXOs already owned by the
  // wallet; the destination address is the wallet itself. WP issues these
  // with intentType 'import' (P-chain) or 'importtoc' (C-chain).
  'import',
  'importtoc',

  // SOL: deactivate stake account — no on-chain transfer recipient.
  'deactivate',

  // SOL: authorize stake account — no transfer recipient.
  'authorize',
]);

/**
 * Canton intents whose persisted intent carries the fields Canton.verifyTransaction binds (the no-recipient
 * identifiers and the DAML command params); resolveEffectiveTxParams surfaces them so signing still checks them.
 */
const CANTON_NO_RECIPIENT_INTENT_TYPES = new Set([
  'transferAccept',
  'transferReject',
  'transferOfferWithdrawn',
  'transferAcknowledge',
  'cosignDelegationProposal',
  'cosignDelegationAccept',
  'allocationRequest',
  'allocationReject',
  'allocationAllocate',
  'allocationOfferWithdrawn',
  'cantonEndInvestorOnboardingOffer',
  'cantonEndInvestorOnboardingAccept',
  'cantonEndInvestorOnboardingReject',
  'cantonEndInvestorOnboardingCancel',
  'cantonEndInvestorOffboarding',
  'cantonParticipantOnboardingRequest',
  'cantonCommand',
]);

/** The DTCC party IDs a cantonParticipantOnboardingRequest intent carries (all required by the build path). */
const CANTON_PARTICIPANT_ONBOARDING_PARTY_FIELDS = [
  'operator',
  'provider',
  'compliance',
  'registrar',
  'clientOnboarder',
] as const;

/** Canton CIP-0127 lock-manager intents whose stored intent the Canton verifier checks at signing. */
const CANTON_GOVERNANCE_LOCK_INTENT_TYPES = new Set([
  'cantonGovernanceLockCreate',
  'cantonGovernanceLockUnlock',
  'cantonGovernanceLockProvisionalUnlock',
]);

/**
 * DeFi vault intents: the kebab-case intentType WP persists → the camelCase
 * txParams.type that the coin verifier's dedicated DeFi calldata checks key on
 * (abstractEthLikeNewCoins.verifyTssTransaction).
 */
const DEFI_INTENT_TYPE_TO_TX_TYPE: Record<string, 'defiApprove' | 'defiDeposit' | 'defiWithdraw'> = {
  'defi-approve': 'defiApprove',
  'defi-deposit': 'defiDeposit',
  'defi-withdraw': 'defiWithdraw',
};
/**
 * The SDK persists intent recipient addresses as `{ address }`, but txRequests created by other clients
 * (e.g. the retail UI's Canton split) store a plain string. Accept both.
 */
function getIntentRecipientAddress(address: string | { address: string } | undefined): string {
  return (typeof address === 'string' ? address : address?.address) as string;
}

/**
 * Resolves the effective txParams for TSS signing recipient verification.
 *
 * For smart contract interactions, recipients live in txRequest.intent.recipients
 * (native amount = 0, so buildParams is empty). Falls back to intent recipients
 * mapped to ITransactionRecipient shape when txParams.recipients is absent.
 *
 * tokenName is derived from tokenData.tokenName when present, otherwise from
 * amount.symbol when statics knows that symbol as a token (falling back to the
 * chainName comparison for symbols statics does not know). This fallback only
 * affects reconstructed recipients; a nonempty caller-supplied recipient list is
 * preserved unchanged.
 *
 * Staking intents (BSC delegate/undelegate, CELO stake/unstake, etc.) are
 * identified generically by the presence of `stakingRequestId` on the intent —
 * a required field on BaseStakeIntent in @bitgo/public-types. These intents
 * have no txParams recipients by design; validation is done at the coin layer.
 *
 * Throws InvalidTransactionError if no recipients can be resolved and the
 * transaction is not a known no-recipient type.
 *
 * @param txRequest - the transaction request containing the persisted intent
 * @param txParams - the caller-supplied transaction parameters (may be undefined)
 * @param chainName - the base chain name (e.g. 'sol', 'tsol') used to exclude
 *   native-coin transfers from tokenName for symbols statics does not know; pass baseCoin.getChain()
 */
export function resolveEffectiveTxParams(
  txRequest: TxRequest,
  txParams: TransactionParams | undefined,
  chainName?: string
): TransactionParams {
  const intentRecipients = (txRequest.intent as PopulatedIntent)?.recipients?.map((intentRecipient) => {
    // Prefer tokenData.tokenName; otherwise take amount.symbol when it names a token.
    // Statics decides when it knows the symbol, so token identity survives a wallet opened
    // through its token coin (a tsol:usdcv2 withdrawal loads the wallet as tsol:usdcv2, where
    // symbol === chain and a plain chain comparison would call the transfer native and
    // drop tokenName, breaking the coin layer's owner → token-account check).
    // Unknown symbols (unsupported tokens, named after their mint) keep the chain comparison.
    const { symbol } = intentRecipient.amount;
    const staticsSymbol = symbol ? coins.getOrUndefined(symbol) : undefined;
    const symbolIsToken = staticsSymbol
      ? staticsSymbol.isToken === true
      : chainName !== undefined && symbol !== chainName;
    const tokenName = intentRecipient.tokenData?.tokenName || (symbol && symbolIsToken ? symbol : undefined);
    return {
      address: getIntentRecipientAddress(intentRecipient.address),
      amount: intentRecipient.amount.value,
      data: intentRecipient.data,
      // Carry the structured token data (authoritative tokenQuantity / tokenType / contract) so the
      // coin verifier can bind the declared ERC-20 quantity and contract to the signed bytes.
      ...(intentRecipient.tokenData && { tokenData: intentRecipient.tokenData }),
      ...(tokenName && { tokenName }),
    };
  });

  const effectiveTxParams: TransactionParams = {
    ...txParams,
    recipients: txParams?.recipients?.length ? txParams.recipients : intentRecipients,
  };

  // DeFi vault intents: WP persists intentType kebab-case ('defi-approve',
  // 'defi-deposit', 'defi-withdraw') with the defiParams flattened onto the
  // intent by createIntent (vaultId/amount, shareTokenAmount for defi-withdraw).
  // Signing paths that carry no txParams — pendingApproval.approve() →
  // recreateTxRequest() → signTxRequest() — must still reach the coin
  // verifier's dedicated DeFi calldata checks, which key on the camelCase
  // txParams.type and read txParams.defiParams (abstractEthLikeNewCoins
  // verifyTssTransaction). Normalize the type and reconstruct defiParams from
  // the flattened intent, mirroring the wrapApprove wrapParams propagation
  // below. A malformed intent (non-string amount fields) reconstructs nothing
  // and the coin verifier then rejects the sign with 'missing required intent
  // parameters' — fail closed.
  const defiIntent = txRequest.intent as PopulatedIntent | undefined;
  const defiTxType = defiIntent ? DEFI_INTENT_TYPE_TO_TX_TYPE[defiIntent.intentType] : undefined;
  if (defiTxType && defiIntent) {
    if (!effectiveTxParams.type) {
      effectiveTxParams.type = defiTxType;
    }
    if (!effectiveTxParams.defiParams) {
      const amount = defiIntent.intentType === 'defi-withdraw' ? defiIntent.shareTokenAmount : defiIntent.amount;
      if (typeof defiIntent.vaultId === 'string' && typeof amount === 'string') {
        effectiveTxParams.defiParams = {
          vaultId: defiIntent.vaultId,
          amount,
          ...(typeof defiIntent.operationId === 'string' && { operationId: defiIntent.operationId }),
        };
      }
    }
  }

  // Fall back to intent.intentType when txParams.type is not explicitly set.
  // Staking wallets call signTransaction without txParams, so the type lives only in the intent.
  const txType = effectiveTxParams.type ?? (txRequest.intent as PopulatedIntent)?.intentType ?? '';

  // Propagate the resolved type so downstream callers
  if (!effectiveTxParams.type && txType) {
    effectiveTxParams.type = txType;
  }
  if (
    !effectiveTxParams.executorPartyId &&
    typeof (txRequest.intent as PopulatedIntent)?.executorPartyId === 'string'
  ) {
    effectiveTxParams.executorPartyId = (txRequest.intent as PopulatedIntent).executorPartyId;
  }

  // CIP-0127 lock requests are verified against the typed intent: Canton.verifyTransaction re-derives the memo,
  // receiver and amount from it. Signing paths that carry no txParams must still reach that verifier.
  if (
    effectiveTxParams.cantonGovernanceLockIntent === undefined &&
    CANTON_GOVERNANCE_LOCK_INTENT_TYPES.has((txRequest.intent as PopulatedIntent | undefined)?.intentType ?? '')
  ) {
    effectiveTxParams.cantonGovernanceLockIntent = txRequest.intent;
  }

  // Copy the Canton no-recipient intent fields onto txParams so the intent-sourced signing path still binds the
  // intent to the prepared transaction. A caller value wins; only non-empty strings propagate, so a malformed
  // stored intent surfaces nothing and the coin verifier rejects the sign (fail closed).
  const cantonIntent = txRequest.intent as PopulatedIntent | undefined;
  if (cantonIntent && CANTON_NO_RECIPIENT_INTENT_TYPES.has(cantonIntent.intentType ?? '')) {
    if (
      !effectiveTxParams.cantonCommandParams &&
      cantonIntent.cantonCommandParams !== undefined &&
      cantonIntent.cantonCommandParams !== null
    ) {
      effectiveTxParams.cantonCommandParams = cantonIntent.cantonCommandParams;
    }
    if (
      !effectiveTxParams.txRequestId &&
      typeof cantonIntent.txRequestId === 'string' &&
      cantonIntent.txRequestId !== ''
    ) {
      effectiveTxParams.txRequestId = cantonIntent.txRequestId;
    }
    if (
      !effectiveTxParams.transferOfferId &&
      typeof cantonIntent.transferOfferId === 'string' &&
      cantonIntent.transferOfferId !== ''
    ) {
      effectiveTxParams.transferOfferId = cantonIntent.transferOfferId;
    }
    if (
      !effectiveTxParams.endInvestorPartyId &&
      typeof cantonIntent.endInvestorPartyId === 'string' &&
      cantonIntent.endInvestorPartyId !== ''
    ) {
      effectiveTxParams.endInvestorPartyId = cantonIntent.endInvestorPartyId;
    }
    if (!effectiveTxParams.reason && typeof cantonIntent.reason === 'string' && cantonIntent.reason !== '') {
      effectiveTxParams.reason = cantonIntent.reason;
    }
    // An allocationAllocate's trade terms (the leg's parties and amount) live only on the persisted intent, so the
    // signer's verifier must see the whole intent to bind the decoded allocation to it. The internal allocationRequest
    // has no recipients and is not a no-recipient signing type, so it never reaches here.
    if (effectiveTxParams.cantonAllocationIntent === undefined && cantonIntent.intentType === 'allocationAllocate') {
      effectiveTxParams.cantonAllocationIntent = cantonIntent;
    }
    // The DTCC party IDs of a cantonParticipantOnboardingRequest intent: wallet platform forwards them verbatim to
    // IMS, so the signer's verifier must see the exact set the persisted intent was built from.
    for (const partyField of CANTON_PARTICIPANT_ONBOARDING_PARTY_FIELDS) {
      const intentParty = cantonIntent[partyField];
      if (!effectiveTxParams[partyField] && typeof intentParty === 'string' && intentParty !== '') {
        effectiveTxParams[partyField] = intentParty;
      }
    }
  }

  // Canton split (fanout) is verified against the intent's split count, which the prebuilt transaction alone cannot prove.
  const intentNumberOfSplits = (txRequest.intent as PopulatedIntent)?.numberOfSplits;
  if (effectiveTxParams.numberOfSplits === undefined && typeof intentNumberOfSplits === 'number') {
    effectiveTxParams.numberOfSplits = intentNumberOfSplits;
  }

  // Propagate stakingRequestId from intent into effectiveTxParams so verifyTssTransaction
  // overrides can bypass the no-recipient guard without needing access to txRequest directly.
  const intentStakingRequestId = (txRequest.intent as PopulatedIntent)?.stakingRequestId;
  if (intentStakingRequestId && !effectiveTxParams.stakingRequestId) {
    effectiveTxParams.stakingRequestId = intentStakingRequestId;
  }

  // Propagate SOL staking intent fields from the persisted intent so Sol.verifyTransaction can
  // bind every decoded Authorize / Delegate / Deactivate instruction to what the user requested
  // on signing paths that carry no caller txParams (e.g. pendingApproval / TSS signing).
  //
  // Caller-supplied values take precedence, matching the recipients handling above. The caller's txParams are
  // the signer's own local input, while the persisted intent is served by the same backend as the prebuild, so
  // under the malicious-prebuild threat it is not more trustworthy than the caller. A caller stakingAddress that
  // adds to the intent's stakingAddresses can only narrow what passes: Sol requires the tx to cover every
  // expected stake account.
  const solIntent = txRequest.intent as PopulatedIntent | undefined;
  if (
    !effectiveTxParams.newWithdrawPublicKey &&
    effectiveTxParams.type === 'authorize' &&
    solIntent?.intentType === 'authorize' &&
    typeof solIntent.newWithdrawPublicKey === 'string' &&
    solIntent.newWithdrawPublicKey !== ''
  ) {
    effectiveTxParams.newWithdrawPublicKey = solIntent.newWithdrawPublicKey;
  }
  if (
    !effectiveTxParams.stakeAccount &&
    effectiveTxParams.type === 'authorize' &&
    solIntent?.intentType === 'authorize' &&
    typeof solIntent.stakeAccount === 'string' &&
    solIntent.stakeAccount !== ''
  ) {
    effectiveTxParams.stakeAccount = solIntent.stakeAccount;
  }
  if (
    !effectiveTxParams.stakingAddress &&
    (effectiveTxParams.type === 'delegate' || effectiveTxParams.type === 'deactivate') &&
    solIntent?.intentType === effectiveTxParams.type &&
    typeof solIntent.stakingAddress === 'string' &&
    solIntent.stakingAddress !== ''
  ) {
    effectiveTxParams.stakingAddress = solIntent.stakingAddress;
  }
  if (
    !effectiveTxParams.stakingAddresses &&
    (effectiveTxParams.type === 'delegate' || effectiveTxParams.type === 'deactivate') &&
    solIntent?.intentType === effectiveTxParams.type &&
    Array.isArray(solIntent.stakingAddresses) &&
    solIntent.stakingAddresses.length > 0 &&
    solIntent.stakingAddresses.every((addr): addr is string => typeof addr === 'string' && addr !== '')
  ) {
    effectiveTxParams.stakingAddresses = solIntent.stakingAddresses;
  }
  if (
    !effectiveTxParams.validatorAddress &&
    effectiveTxParams.type === 'delegate' &&
    solIntent?.intentType === 'delegate' &&
    typeof solIntent.validatorAddress === 'string' &&
    solIntent.validatorAddress !== ''
  ) {
    effectiveTxParams.validatorAddress = solIntent.validatorAddress;
  }

  const intent = txRequest.intent as PopulatedIntent;

  // Propagate the persisted FLRP staking intent (CECHO-2904): staking-service-created txRequests
  // carry the delegation's parameters nested under intent.stakingOptions (nodeID/amount/durationSeconds,
  // rewardAddress optional — Wallet Platform accepts stake builds without one). Signing paths that
  // carry no caller txParams (the UI holds only a txRequestId) would otherwise reach
  // Flrp.verifyTransaction with no stakingOptions, leaving the validator nodeID, the stake amount and
  // the rewards owner unbound — only the wallet-anchored ownership checks could run. Gated on the
  // resolved 'stake' type so no other verifier inherits a stored staking intent, and propagated only
  // when the required fields are present and well-typed: a malformed or incomplete stored intent keeps
  // the no-intent behavior (the coin verifier's own fail-closed ownership checks) rather than
  // half-surfacing.
  const intentStakingOptions = intent?.stakingOptions;
  if (
    !effectiveTxParams.stakingOptions &&
    effectiveTxParams.type === 'stake' &&
    intent?.intentType === 'stake' &&
    intentStakingOptions &&
    typeof intentStakingOptions.nodeID === 'string' &&
    intentStakingOptions.nodeID !== '' &&
    (typeof intentStakingOptions.amount === 'string' || typeof intentStakingOptions.amount === 'number') &&
    (typeof intentStakingOptions.durationSeconds === 'string' ||
      typeof intentStakingOptions.durationSeconds === 'number')
  ) {
    effectiveTxParams.stakingOptions = {
      nodeID: intentStakingOptions.nodeID,
      amount: intentStakingOptions.amount,
      durationSeconds: intentStakingOptions.durationSeconds,
      ...(typeof intentStakingOptions.rewardAddress === 'string' &&
        intentStakingOptions.rewardAddress !== '' && { rewardAddress: intentStakingOptions.rewardAddress }),
    };
  }

  // Propagate the ERC-7984 shield params from the persisted intent. Signing paths that carry no
  // txParams (pendingApproval.approve() -> recreateTxRequest() -> signTxRequest()) would otherwise reach
  // the coin verifier without wrapParams, and the wrapApprove calldata check would reject valid bytes.
  // WP flattens wrapParams into intent.tokenName / intent.amount (see mpcUtils.createIntent).
  if (
    !effectiveTxParams.wrapParams &&
    (intent?.intentType === 'wrapApprove' || intent?.intentType === 'wrap') &&
    typeof intent.tokenName === 'string' &&
    typeof intent.amount === 'string'
  ) {
    effectiveTxParams.wrapParams = { tokenName: intent.tokenName, amount: intent.amount };
  }

  // Propagate the persisted top-level amount for `bridgeFunds` only: those intents carry no recipients,
  // and pendingApproval re-signing (MPCv1/MPCv2) passes no caller txParams, so the verifier would
  // otherwise have nothing to compare the bridge payload's scaled amount against.
  if (
    !effectiveTxParams.intentAmount &&
    effectiveTxParams.type === 'bridgeFunds' &&
    intent?.intentType === 'bridgeFunds' &&
    typeof intent.amount === 'object' &&
    intent.amount !== null &&
    typeof intent.amount.value === 'string' &&
    typeof intent.amount.symbol === 'string'
  ) {
    effectiveTxParams.intentAmount = { value: intent.amount.value, symbol: intent.amount.symbol };
  }

  // Propagate the persisted intent nonce for `fillNonce` only: it is the one intent whose verifier
  // requires an exact nonce, and pendingApproval re-signing (MPCv1/MPCv2) passes no caller txParams.
  // Gated on the resolved type like the `bridgeFunds` and `tokenApproval` propagations above, so no
  // other verifier can silently inherit a stored nonce.
  // Wallet Platform can persist numeric `0`, so handle finite non-negative integer numbers as well
  // as non-empty strings without truthiness checks.
  if (
    effectiveTxParams.nonce === undefined &&
    effectiveTxParams.type === 'fillNonce' &&
    intent?.intentType === 'fillNonce' &&
    intent.nonce !== undefined &&
    intent.nonce !== null
  ) {
    if (typeof intent.nonce === 'string' && intent.nonce !== '') {
      effectiveTxParams.nonce = intent.nonce;
    } else if (
      typeof intent.nonce === 'number' &&
      Number.isFinite(intent.nonce) &&
      Number.isInteger(intent.nonce) &&
      intent.nonce >= 0
    ) {
      effectiveTxParams.nonce = String(intent.nonce);
    }
  }

  // Propagate the persisted intent receiveAddress for `fillNonce` only: Wallet Platform sends the
  // 1 wei self-send to that address, and pendingApproval re-signing (MPCv1/MPCv2) passes no caller
  // txParams. Gated on the resolved type like the nonce above, so no other verifier can inherit a
  // stored receive address. An empty persisted value is not a declaration and is never propagated.
  if (
    !effectiveTxParams.receiveAddress &&
    effectiveTxParams.type === 'fillNonce' &&
    intent?.intentType === 'fillNonce' &&
    typeof intent.receiveAddress === 'string' &&
    intent.receiveAddress.trim() !== ''
  ) {
    effectiveTxParams.receiveAddress = intent.receiveAddress;
  }

  // Propagate the persisted top-level tokenName for `tokenApproval` only: those intents store tokenName
  // at the intent root with no recipients, and pendingApproval/stored-intent signing carries no caller
  // txParams. Any other type must not inherit it, or a caller's native payment would be verified as a
  // payment of the stored token.
  if (
    !effectiveTxParams.tokenName &&
    effectiveTxParams.type === 'tokenApproval' &&
    intent?.intentType === 'tokenApproval' &&
    typeof intent.tokenName === 'string' &&
    intent.tokenName !== ''
  ) {
    effectiveTxParams.tokenName = intent.tokenName;
  }

  if (
    !effectiveTxParams.rawTx &&
    effectiveTxParams.type === 'customTx' &&
    intent?.intentType === 'customTx' &&
    typeof intent.rawTx === 'string' &&
    intent.rawTx !== ''
  ) {
    effectiveTxParams.rawTx = intent.rawTx;
  }

  // Propagate the persisted tx-level memo from the intent. Signing paths that carry no txParams
  // (pendingApproval.approve() -> recreateTxRequest() -> signTxRequest()) would otherwise reach
  // the coin verifier with a memo-less txParams while the prebuilt transaction carries the memo
  // approved at send time — e.g. the retail UI sends a plain cosmos recipient address plus a
  // tx-level memo param, and populateIntent persists it as intent.memo (mpcUtils.ts).
  if (!effectiveTxParams.memo && typeof intent?.memo === 'string' && intent.memo !== '') {
    effectiveTxParams.memo = { value: intent.memo, type: 'text' };
  }

  // All staking intents (BSC delegate/undelegate, CELO stake/unstake, etc.) carry
  // stakingRequestId as a required field on BaseStakeIntent (@bitgo/public-types).
  // Use its presence as a generic staking signal — no need to enumerate every intentType.
  const isStakingIntent = !!(txRequest.intent as PopulatedIntent)?.stakingRequestId;

  // buildParams.type from the wallet UI is PascalCase ('Import'); intent.intentType from WP
  // is lowercase ('import'). Either may be the source of truth depending on the signing path.
  const intentType = (txRequest.intent as PopulatedIntent)?.intentType ?? '';

  if (
    !effectiveTxParams.recipients?.length &&
    !isStakingIntent &&
    !NO_RECIPIENT_TX_TYPES.has(txType) &&
    !NO_RECIPIENT_TX_TYPES.has(intentType)
  ) {
    throw new InvalidTransactionError(
      'Recipient details are required to verify this transaction before signing. Pass txParams with at least one recipient.'
    );
  }

  return effectiveTxParams;
}

/**
 * Verify a no-recipient transaction against a coin's declarative validator table.
 *
 * Fails closed:
 * - Throws `InvalidTransactionError` if `txParams.type` is missing or not registered in `validators`.
 * - Throws `InvalidTransactionError` if `decodedType` is missing or not in `spec.expectedDecodedTypes`.
 * - Runs `spec.verifyIntentFields(explainedTx, txParams)` when provided.
 */
export function verifyNoRecipientIntent<TExplained = unknown>(
  validators: Record<string, NoRecipientIntentSpec<TExplained>>,
  txParams: TransactionParams,
  explainedTx: TExplained,
  decodedType?: string
): void {
  const intentType = txParams.type;
  if (!intentType || !Object.prototype.hasOwnProperty.call(validators, intentType)) {
    throw new InvalidTransactionError(
      `Unsupported or unvalidated no-recipient intent type: ${intentType ?? '<missing>'}`
    );
  }
  const spec = validators[intentType];
  const explainedType =
    typeof explainedTx === 'object' &&
    explainedTx !== null &&
    'type' in explainedTx &&
    typeof explainedTx.type === 'string'
      ? explainedTx.type
      : '';
  const actualDecodedType = decodedType ?? explainedType;
  if (!actualDecodedType || !spec.expectedDecodedTypes.includes(actualDecodedType)) {
    throw new InvalidTransactionError(
      `Decoded transaction type '${
        actualDecodedType || '<missing>'
      }' does not match declared intent type '${intentType}' (expected one of: ${spec.expectedDecodedTypes.join(', ')})`
    );
  }
  spec.verifyIntentFields?.(explainedTx, txParams);
}
