/* eslint no-redeclare: off */

import * as t from 'io-ts';
import { unifiedAddressPreference } from '@bitgo/public-types';
import { getCodecProperties } from '../utils/codecProps';

// ERC-7984 intent tx types (ETH family): calldata is derived server-side from the intent, so
// callers never supply recipients - an empty array is the server-derived build shape.
export const ERC7984_INTENT_TX_TYPES: Record<string, true> = {
  wrapApprove: true,
  wrap: true,
  unwrap: true,
  finalizeUnwrap: true,
};

export const Bip322Message = t.type({
  message: t.string,
  address: t.string,
});

export const BuildParamsUTXO = t.partial({
  /* deprecated. the change address type */
  addressType: t.unknown,
  /* the change address type */
  changeAddressType: t.unknown,
  /* a fixed change address */
  changeAddress: t.unknown,
  allowExternalChangeAddress: t.boolean,
  cpfpFeeRate: t.unknown,
  cpfpTxIds: t.unknown,
  unspents: t.unknown,
  minValue: t.unknown,
  minConfirms: t.unknown,
  maxValue: t.unknown,
  targetWalletUnspents: t.unknown,
  /* unspent selection strategy */
  strategy: t.unknown,
  strategyAllowFallback: t.unknown,
  noSplitChange: t.unknown,
  smallestChangeSplitSize: t.unknown,
  enforceMinConfirmsForChange: t.unknown,
  /* legacy or psbt */
  txFormat: t.unknown,
  /* restrict which input script types WP may select (e.g. for legacy format compatibility) */
  allowedInputScriptTypes: t.unknown,
  maxChangeOutputs: t.unknown,
  /* rbf */
  rbfTxIds: t.array(t.string),
  isReplaceableByFee: t.boolean,
  messages: t.array(Bip322Message),
  qr: t.boolean,
  /**
   * how to resolve a Unified Address recipient for zec.
   */
  unifiedRecipientPreference: unifiedAddressPreference,
});

export const BuildParamsStacks = t.partial({
  contractName: t.unknown,
  functionName: t.unknown,
  functionArgs: t.unknown,
});

export const SbtcWithdrawParams = t.partial({
  amount: t.string,
  btcAddress: t.string,
  maxFee: t.string,
});

export const BuildParamsSbtc = t.partial({
  sbtcWithdrawParams: SbtcWithdrawParams,
  sbtcDepositParams: t.unknown,
});

export const BuildParamsOffchain = t.partial({
  idfSignedTimestamp: t.unknown,
  idfVersion: t.unknown,
  idfUserId: t.unknown,
});

/**
 * WebAuthn attestation proving a passkey user signed off on this withdrawal intent.
 * Pure pass-through — the SDK does not validate or interpret this payload.
 *
 * @bitgo/public-types' TxSendBody now declares this field natively, so /tx/send and
 * /tx/initiate no longer need a local copy. This one remains for BuildParams (custodial
 * /tx/build), which has no upstream equivalent yet.
 *
 * Message and typed-data MPC request pass-through remains out of scope.
 * MPC withdrawal txrequest/signature-share pass-through is implemented here; pending approvals use their own path.
 */
export const AttestationPayload = t.type({
  signature: t.string,
  credentialId: t.string,
  clientDataJSON: t.string,
  authenticatorData: t.string,
});

export type AttestationPayload = t.TypeOf<typeof AttestationPayload>;

export const BuildParams = t.exact(
  t.intersection([
    BuildParamsUTXO,
    BuildParamsStacks,
    BuildParamsSbtc,
    BuildParamsOffchain,
    t.partial({
      apiVersion: t.unknown,
      consolidateAddresses: t.unknown,
      consolidateId: t.unknown,
      comment: t.string,
      delayMs: t.unknown,
      fee: t.unknown,
      feeRate: t.unknown,
      feeMultiplier: t.unknown,
      enableTokens: t.unknown,
      configureAccount: t.unknown,
      gasLimit: t.unknown,
      gasPrice: t.unknown,
      hopParams: t.unknown,
      instant: t.unknown,
      lastLedgerSequence: t.unknown,
      ledgerSequenceDelta: t.unknown,
      maxFee: t.unknown,
      maxFeeRate: t.unknown,
      memo: t.unknown,
      transferId: t.unknown,
      message: t.unknown,
      numBlocks: t.unknown,
      nonce: t.unknown,
      pendingApprovalId: t.unknown,
      preview: t.unknown,
      previewPendingTxs: t.unknown,
      senderAddress: t.unknown,
      receiveAddress: t.unknown,
      recipients: t.unknown,
      reservation: t.unknown,
      refundOptions: t.unknown,
      sequenceId: t.unknown,
      sourceChain: t.unknown,
      destinationChain: t.unknown,
      trustlines: t.unknown,
      flags: t.unknown,
      clearFlags: t.unknown,
      // XLM accountConfig (setOptions): the platform's /tx/build validates lowThreshold via the
      // coin-scoped whitelist, but without this key preBuildTransaction's client-side
      // _.pick(buildParamKeys) strips it before the request ever leaves the SDK.
      lowThreshold: t.unknown,
      trustlineAuths: t.unknown,
      clawbacks: t.unknown,
      type: t.unknown,
      limit: t.unknown,
      timeBounds: t.unknown,
      startTime: t.unknown,
      stateProofKey: t.unknown,
      nonParticipation: t.unknown,
      validFromBlock: t.unknown,
      validToBlock: t.unknown,
      messageKey: t.unknown,
      stakingParams: t.unknown,
      // PoX-5 (UTXO) unstaking, e.g. { pox5: { branch: 'early-exit', principalPreimage } }
      unstakingParams: t.unknown,
      stakingOptions: t.unknown,
      unstakingOptions: t.unknown,
      eip1559: t.unknown,
      keyregTxBase64: t.unknown,
      closeRemainderTo: t.unknown,
      tokenName: t.unknown,
      prebuildTx: t.unknown,
      // param to set emergency flag on a custodial transaction.
      // This transaction should be performed in less than 1 hour or it will fail.
      emergency: t.unknown,
      // Solana custom instructions for transaction building
      solInstructions: t.unknown,
      // Solana versioned transaction data for transaction building
      solVersionedTransactionData: t.unknown,
      // Aptos custom transaction parameters for smart contract calls
      aptosCustomTransactionParams: t.unknown,
      // Base64-encoded serialized transaction for Sui customTx intent
      rawTx: t.unknown,
      isTestTransaction: t.unknown,
      feeToken: t.unknown,
      // Bridging parameters for cross-chain operations (e.g., BTC to sBTC)
      bridgingParams: t.unknown,
      defiParams: t.unknown,
      // ERC-7984 wrap / wrapApprove: { tokenName, amount } passthrough to WP
      wrapParams: t.unknown,
      // ERC-7984 unwrap (unshield): { tokenName, amount } passthrough to WP
      unwrapParams: t.unknown,
      // Solana confidential transfer: 'transfer' | 'shield' | 'unshield'. A transfer takes one recipient; a shield and an
      // unshield take no recipients, so the token is tokenName and the amount is the top-level amount string. That
      // amount is deliberately NOT whitelisted: whitelisting it would forward the top-level amount of every
      // wallet.send() to the /tx/build request of every other coin. The TSS prebuild keeps it in buildParams for
      // this type only (see prebuildTransactionTxRequests).
      operation: t.unknown,
      // Top-level { value, symbol } amount for recipient-less intents (e.g. bridgeFunds). Without this
      // key the exact BuildParams codec rejects the intent's declared amount before signing.
      intentAmount: t.unknown,
      // WebAuthn attestation for the withdrawal intent — pass-through only.
      attestation: AttestationPayload,
    }),
  ])
);

export type BuildParams = t.TypeOf<typeof BuildParams>;
export const buildParamKeys = getCodecProperties(BuildParams);
