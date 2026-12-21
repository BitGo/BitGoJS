/**
 * @prettier
 */
import assert from 'assert';
import { decrypt, readMessage, readPrivateKey, SerializedKeyPair } from 'openpgp';
import { IBaseCoin, KeychainsTriplet } from '../baseCoin';
import { BitGoBase } from '../bitgoBase';
import { AddKeychainOptions, Keychain, KeyType, WebauthnKeyEncryptionInfo } from '../keychain';
import { encryptText, getBitgoGpgPubKey } from './opengpgUtils';
import {
  CONFIDENTIAL_TRANSFER_OPERATIONS,
  CONFIDENTIAL_TRANSFER_WP_OPERATION,
  IntentRecipient,
  PopulatedIntent,
  PrebuildTransactionWithIntentOptions,
  TokenTransferRecipientParams,
} from './tss/baseTypes';
import { envRequiresBitgoPubGpgKeyConfig, isBitgoMpcPubKey } from '../tss/bitgoPubKeys';
import {
  CantonGovernanceLockCreateIntent,
  CantonGovernanceLockProvisionalUnlockIntent,
  CantonGovernanceLockUnlockIntent,
} from '@bitgo/public-types';
import { coins, NetworkType } from '@bitgo/statics';
import { decodeOrElse } from './decode';

export interface MpcKeyShare {
  publicShare: string;
  privateShare: string;
  privateShareProof?: string;
  vssProof?: string;
}

export abstract class MpcUtils {
  protected bitgo: BitGoBase;
  protected baseCoin: IBaseCoin;

  constructor(bitgo: BitGoBase, baseCoin: IBaseCoin) {
    this.bitgo = bitgo;
    this.baseCoin = baseCoin;
  }

  protected async decryptPrivateShare(privateShare: string, userGpgKey: SerializedKeyPair<string>): Promise<string> {
    const privateShareMessage = await readMessage({
      armoredMessage: privateShare,
    });
    const userGpgPrivateKey = await readPrivateKey({ armoredKey: userGpgKey.privateKey });

    const decryptedPrivateShare = (
      await decrypt({
        message: privateShareMessage,
        decryptionKeys: [userGpgPrivateKey],
        format: 'utf8',
      })
    ).data;

    return decryptedPrivateShare;
  }

  protected async createBitgoKeychainInWP(
    userGpgKey: SerializedKeyPair<string>,
    backupGpgKey: SerializedKeyPair<string>,
    userKeyShare: MpcKeyShare,
    backupKeyShare: MpcKeyShare,
    keyType: KeyType,
    enterprise?: string
  ): Promise<Keychain> {
    const bitgoKey = (await getBitgoGpgPubKey(this.bitgo)).mpcV1;
    if (envRequiresBitgoPubGpgKeyConfig(this.bitgo.getEnv())) {
      // Ensure the public key is one of the expected BitGo public keys when in test or prod.
      assert(isBitgoMpcPubKey(bitgoKey.armor(), 'mpcv1'), 'Invalid BitGo GPG public key');
    }
    const encUserToBitGoMessage = await encryptText(userKeyShare.privateShare, bitgoKey);
    const encBackupToBitGoMessage = await encryptText(backupKeyShare.privateShare, bitgoKey);

    const createBitGoMPCParams: AddKeychainOptions = {
      keyType,
      source: 'bitgo',
      keyShares: [
        {
          from: 'user',
          to: 'bitgo',
          publicShare: userKeyShare.publicShare,
          privateShare: encUserToBitGoMessage,
          privateShareProof: userKeyShare.privateShareProof,
          vssProof: userKeyShare.vssProof,
        },
        {
          from: 'backup',
          to: 'bitgo',
          publicShare: backupKeyShare.publicShare,
          privateShare: encBackupToBitGoMessage,
          privateShareProof: backupKeyShare.privateShareProof,
          vssProof: backupKeyShare.vssProof,
        },
      ],
      userGPGPublicKey: userGpgKey.publicKey,
      backupGPGPublicKey: backupGpgKey.publicKey,
      enterprise: enterprise,
    };

    return await this.baseCoin.keychains().add(createBitGoMPCParams);
  }

  /**
   * Creates User, Backup, and BitGo MPC Keychains.
   *
   * @param params.passphrase - passphrase used to encrypt signing materials created for User and Backup
   * @param params.enterprise - optional enterprise id that will be attached to the BitGo Keychain
   * @param params.originalPasscodeEncryptionCode - optional encryption code used to reset the user's password, if absent, password recovery will not work
   */
  abstract createKeychains(params: {
    passphrase: string;
    enterprise?: string;
    originalPasscodeEncryptionCode?: string;
    webauthnInfo?: WebauthnKeyEncryptionInfo;
  }): Promise<KeychainsTriplet>;

  /**
   * This function would be responsible for populating intents
   * based on the type of coin / sig scheme the coin uses
   * @param {IBaseCoin} baseCoin
   * @param {PrebuildTransactionWithIntentOptions} params
   * @returns {Record<string, unknown>}
   */
  populateIntent(baseCoin: IBaseCoin, params: PrebuildTransactionWithIntentOptions): PopulatedIntent {
    const chain = this.baseCoin.getChain();

    if (params.intentType === 'customTx' && baseCoin.getFamily() === 'sol') {
      const hasSolInstructions = params.solInstructions && params.solInstructions.length > 0;
      const hasVersionedData =
        params.solVersionedTransactionData &&
        params.solVersionedTransactionData.versionedInstructions &&
        params.solVersionedTransactionData.versionedInstructions.length > 0;

      assert(
        hasSolInstructions || hasVersionedData,
        `'solInstructions' or 'solVersionedTransactionData' is required for customTx intent`
      );
    }

    if (params.intentType === 'customTx' && baseCoin.getFamily() === 'apt') {
      assert(
        params.aptosCustomTransactionParams,
        `'aptosCustomTransactionParams' is a required parameter for customTx intent`
      );
    }

    if (params.intentType === 'customTx' && baseCoin.getFamily() === 'sui') {
      assert(
        typeof params.rawTx === 'string' && params.rawTx.length > 0,
        `'rawTx' is a required parameter for customTx intent`
      );
    }

    if (
      [
        'transferAccept',
        'transferReject',
        'cosignDelegationAccept',
        'allocationAllocate',
        'cantonEndInvestorOnboardingAccept',
        'cantonEndInvestorOnboardingReject',
        'cantonEndInvestorOnboardingCancel',
      ].includes(params.intentType) &&
      baseCoin.getFamily() === 'canton'
    ) {
      assert(params.txRequestId, `'txRequestId' is required parameter for ${params.intentType} intent`);
    }

    if (params.intentType === 'cantonEndInvestorOnboardingOffer') {
      assert(params.endInvestorPartyId, `'endInvestorPartyId' is required parameter for ${params.intentType} intent`);
    }

    if (params.intentType === 'cantonEndInvestorOffboarding') {
      assert(params.endInvestorPartyId, `'endInvestorPartyId' is required parameter for ${params.intentType} intent`);
    }

    if (params.intentType === 'cantonEndInvestorOnboardingReject') {
      assert(params.reason, `'reason' is required parameter for ${params.intentType} intent`);
    }

    if (params.intentType === 'cantonParticipantOnboardingRequest') {
      assert(params.operator, `'operator' is required parameter for ${params.intentType} intent`);
      assert(params.provider, `'provider' is required parameter for ${params.intentType} intent`);
      assert(params.compliance, `'compliance' is required parameter for ${params.intentType} intent`);
      assert(params.registrar, `'registrar' is required parameter for ${params.intentType} intent`);
      assert(params.clientOnboarder, `'clientOnboarder' is required parameter for ${params.intentType} intent`);
    }

    if (
      params.intentType === 'cantonParticipantAllowListAdd' ||
      params.intentType === 'cantonParticipantAllowListRemove'
    ) {
      assert(
        baseCoin.getFamily() === 'canton',
        `'${params.intentType}' intent is only supported for the canton coin family`
      );
      const { endInvestorPartyIds, credentialCids } = params;
      assert(
        Array.isArray(endInvestorPartyIds) &&
          endInvestorPartyIds.length > 0 &&
          endInvestorPartyIds.every((id) => typeof id === 'string' && id.trim().length > 0) &&
          new Set(endInvestorPartyIds).size === endInvestorPartyIds.length,
        `'endInvestorPartyIds' must be a non-empty array of unique non-blank strings for ${params.intentType} intent`
      );
      if (credentialCids !== undefined) {
        assert(
          Array.isArray(credentialCids) &&
            credentialCids.every((cid) => typeof cid === 'string' && cid.trim().length > 0) &&
            new Set(credentialCids).size === credentialCids.length,
          `'credentialCids' must be an array of unique non-blank strings for ${params.intentType} intent`
        );
      }
    }
    if (params.intentType === 'cantonBroadridgeStandingDelegation') {
      assert(
        baseCoin.getFamily() === 'canton',
        `'cantonBroadridgeStandingDelegation' intent is only supported for the canton coin family`
      );
      assert(params.executorPartyId, `'executorPartyId' is required parameter for ${params.intentType} intent`);
    }

    if (
      ['transferOfferWithdrawn', 'allocationOfferWithdrawn'].includes(params.intentType) &&
      baseCoin.getFamily() === 'canton'
    ) {
      assert(params.transferOfferId, `'transferOfferId' is required parameter for ${params.intentType} intent`);
    }

    if (params.intentType === 'cantonCommand') {
      assert(baseCoin.getFamily() === 'canton', `'cantonCommand' intent is only supported for the canton coin family`);

      const { cantonCommandParams } = params;
      assert(cantonCommandParams, `'cantonCommandParams' is required for ${params.intentType} intent`);

      const isPlainObject = (v: unknown): boolean =>
        v !== null && v !== undefined && typeof v === 'object' && !Array.isArray(v);

      const { command, actAs } = cantonCommandParams;
      assert(isPlainObject(command), `'cantonCommandParams.command' must be a non-null plain object`);

      const hasCreate = 'CreateCommand' in command && isPlainObject(command['CreateCommand']);
      const hasExercise = 'ExerciseCommand' in command && isPlainObject(command['ExerciseCommand']);
      assert(
        hasCreate !== hasExercise,
        `'cantonCommandParams.command' must contain exactly one of CreateCommand or ExerciseCommand as a non-null plain object`
      );

      assert(
        Array.isArray(actAs) && actAs.length > 0 && actAs.every((p) => typeof p === 'string' && p.trim() !== ''),
        `'cantonCommandParams.actAs' must be a non-empty array of non-empty strings for ${params.intentType} intent`
      );
    }

    if (params.intentType === 'cantonGovernanceLockCreate') {
      assert(
        baseCoin.getFamily() === 'canton',
        `'cantonGovernanceLockCreate' intent is only supported for the canton coin family`
      );
      // The backend builds the protocol memo and selects input holdings; the client sends only the lock
      // parameters. Decoding with the public-types codec rejects an invalid combination (for example a
      // zero amount without merge) and any caller-supplied memo before a txRequest is created.
      assert(
        params.cantonGovernanceLockParams,
        `'cantonGovernanceLockParams' is required for ${params.intentType} intent`
      );
      const { lockKind, lockSubject, amount, merge } = params.cantonGovernanceLockParams;
      decodeOrElse(
        'CantonGovernanceLockCreateIntent',
        CantonGovernanceLockCreateIntent,
        {
          intentType: params.intentType,
          lockKind,
          lockSubject,
          amount,
          merge,
          sequenceId: params.sequenceId,
          comment: params.comment,
        },
        (errors) => {
          throw new Error(`invalid cantonGovernanceLockCreate intent: ${errors}`);
        }
      );
    }

    // A regular unlock must start vesting in the future, but no more than 24 hours ahead. The codec
    // validates the timestamp format; this window is checked here so the client fails before a txRequest
    // is created. The network re-checks it when the request is processed.
    const MAX_VESTING_START_AHEAD_MS = 24 * 60 * 60 * 1000;
    if (params.intentType === 'cantonGovernanceLockUnlock') {
      assert(
        baseCoin.getFamily() === 'canton',
        `'cantonGovernanceLockUnlock' intent is only supported for the canton coin family`
      );
      assert(
        params.cantonGovernanceLockUnlockParams,
        `'cantonGovernanceLockUnlockParams' is required for ${params.intentType} intent`
      );
      const { lockKind, lockSubject, unlockAmount, vestingStartTime } = params.cantonGovernanceLockUnlockParams;
      decodeOrElse(
        'CantonGovernanceLockUnlockIntent',
        CantonGovernanceLockUnlockIntent,
        {
          intentType: params.intentType,
          lockKind,
          lockSubject,
          unlockAmount,
          vestingStartTime,
          sequenceId: params.sequenceId,
          comment: params.comment,
        },
        (errors) => {
          throw new Error(`invalid cantonGovernanceLockUnlock intent: ${errors}`);
        }
      );
      const vestingStartMs = new Date(vestingStartTime).getTime();
      if (vestingStartMs <= Date.now()) {
        throw new Error(`'vestingStartTime' must be in the future for ${params.intentType} intent`);
      }
      if (vestingStartMs > Date.now() + MAX_VESTING_START_AHEAD_MS) {
        throw new Error(
          `'vestingStartTime' must be no more than 24 hours in the future for ${params.intentType} intent`
        );
      }
    }

    if (params.intentType === 'cantonGovernanceLockProvisionalUnlock') {
      assert(
        baseCoin.getFamily() === 'canton',
        `'cantonGovernanceLockProvisionalUnlock' intent is only supported for the canton coin family`
      );
      assert(
        params.cantonGovernanceLockProvisionalUnlockParams,
        `'cantonGovernanceLockProvisionalUnlockParams' is required for ${params.intentType} intent`
      );
      if (
        'vestingStartTime' in params.cantonGovernanceLockProvisionalUnlockParams &&
        (params.cantonGovernanceLockProvisionalUnlockParams as { vestingStartTime?: unknown }).vestingStartTime !==
          undefined
      ) {
        // The provisional codec would silently drop an unknown field, so reject it here instead.
        throw new Error(`'vestingStartTime' is not valid for ${params.intentType} intent`);
      }
      const { lockKind, lockSubject, unlockAmount } = params.cantonGovernanceLockProvisionalUnlockParams;
      decodeOrElse(
        'CantonGovernanceLockProvisionalUnlockIntent',
        CantonGovernanceLockProvisionalUnlockIntent,
        {
          intentType: params.intentType,
          lockKind,
          lockSubject,
          unlockAmount,
          sequenceId: params.sequenceId,
          comment: params.comment,
        },
        (errors) => {
          throw new Error(`invalid cantonGovernanceLockProvisionalUnlock intent: ${errors}`);
        }
      );
    }

    if (params.intentType === 'confidentialTransfer') {
      assert(baseCoin.getFamily() === 'sol', `'confidentialTransfer' intent is only supported for the sol coin family`);
      const { operation } = params;
      assert(
        operation !== undefined && CONFIDENTIAL_TRANSFER_OPERATIONS.includes(operation),
        `'operation' must be one of ${CONFIDENTIAL_TRANSFER_OPERATIONS.join(', ')} for ${params.intentType} intent`
      );
      // Wallet Platform builds one confidential operation per request. A transfer is the usual sendMany body with
      // exactly one recipient (the destination, the amount and the token). A shield and an unshield move the
      // sender's own balance and have no destination, so they take no recipients: the token and the amount are
      // top-level.
      const [recipient] = params.recipients ?? [];
      if (operation === 'transfer') {
        assert(
          params.recipients?.length === 1,
          `exactly one recipient is required for a ${operation} operation of ${params.intentType} intent, got ${
            params.recipients?.length ?? 0
          }`
        );
        assert(
          typeof recipient.address === 'string' && recipient.address.length > 0,
          `the recipient 'address' is required for a ${operation} operation of ${params.intentType} intent`
        );
      } else {
        assert(
          recipient === undefined,
          `recipients are not allowed for a ${operation} operation of ${params.intentType} intent`
        );
      }
      const tokenName = recipient?.tokenName ?? params.tokenName;
      const amount = recipient?.amount ?? params.amount;
      assert(
        typeof tokenName === 'string' && tokenName.length > 0,
        `the 'tokenName' is required for a ${operation} operation of ${params.intentType} intent`
      );
      assert(
        typeof amount === 'string' && /^[1-9]\d*$/.test(amount),
        `the 'amount' must be a positive integer string for a ${operation} operation of ${params.intentType} intent`
      );
      // The proofs are built server-side. The shape is the one Wallet Platform accepts at
      // POST /api/v2/wallet/{id}/txrequests, which names the operations transfer, deposit and withdraw.
      return {
        intentType: params.intentType,
        sequenceId: params.sequenceId,
        comment: params.comment,
        token: tokenName,
        operation: CONFIDENTIAL_TRANSFER_WP_OPERATION[operation],
        amount,
        ...(operation === 'transfer' && { recipientAddress: recipient.address }),
        version: 1,
      };
    }

    if (params.intentType === 'finalizeUnwrap') {
      // WP auto-creates finalizeUnwrap at READY_TO_FINALIZE (CHALO-1139); the client
      // only signs the WP-created txnRequest — there is no client-side create path.
      throw new Error('finalizeUnwrap intents are created by Wallet Platform; sign the WP-created txnRequest instead');
    }

    if (
      ![
        'acceleration',
        'fillNonce',
        'transferToken',
        'tokenApproval',
        'customTx',
        'transferAccept',
        'transferReject',
        'transferOfferWithdrawn',
        'cosignDelegationAccept',
        'allocationAllocate',
        'allocationOfferWithdrawn',
        'bridgeFunds',
        'cantonCommand',
        'cantonEndInvestorOnboardingOffer',
        'cantonBroadridgeStandingDelegation',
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
        'defi-approve',
        'defi-deposit',
        'defi-withdraw',
        'wrap-native',
        'unwrap-native',
        'wrapApprove',
        'wrap',
        'unwrap',
      ].includes(params.intentType)
    ) {
      assert(params.recipients, `'recipients' is a required parameter for ${params.intentType} intent`);
    }
    const intentRecipients = params.recipients?.map((recipient) => {
      const formattedRecipient: IntentRecipient = {
        address: { address: recipient.address },
        amount: { value: `${recipient.amount}`, symbol: recipient.tokenName ? recipient.tokenName : chain },
      };

      if (recipient.data) {
        formattedRecipient.data = recipient.data;
      }

      const { tokenData } = recipient;
      if (tokenData && (tokenData.tokenContractAddress || tokenData.tokenName)) {
        // token related recipient data gets validated in WP
        if (!(tokenData.tokenType && tokenData.tokenQuantity)) {
          throw new Error(
            'token type and quantity is required to request a transaction with intent to transfer a token'
          );
        }
        tokenData.tokenName = this.getTokenName(baseCoin, tokenData);
        if (tokenData.tokenName) {
          formattedRecipient.amount.symbol = tokenData.tokenName;
        }
        formattedRecipient.tokenData = tokenData;
      }
      return formattedRecipient;
    });

    const baseIntent: PopulatedIntent = {
      intentType: params.intentType,
      sequenceId: params.sequenceId,
      comment: params.comment,
      nonce: params.nonce,
      recipients: intentRecipients,
      tokenName: params.tokenName,
      isTestTransaction: params.isTestTransaction,
    };

    if (baseCoin.isEVM() && baseCoin.supportsTss()) {
      switch (params.intentType) {
        case 'payment':
        case 'transferToken':
        case 'fillNonce':
          return {
            ...baseIntent,
            selfSend: params.selfSend,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
            hopParams: params.hopParams,
            isTss: params.isTss,
            nonce: params.nonce,
            custodianTransactionId: params.custodianTransactionId,
            receiveAddress: params.receiveAddress,
            isWalletConnectTx: params.isWalletConnectTx,
          };
        case 'acceleration':
          return {
            ...baseIntent,
            txid: params.lowFeeTxid,
            receiveAddress: params.receiveAddress,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
          };
        case 'tokenApproval':
          return {
            ...baseIntent,
            tokenName: params.tokenName,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
          };
        case 'bridgeFunds':
          return {
            ...baseIntent,
            amount: params.amount,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
          };
        case 'export':
          return {
            ...baseIntent,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
            nonce: params.nonce,
          };
        case 'enableToken':
          return {
            ...baseIntent,
            enableTokens: params.enableTokens,
            configureAccount: params.configureAccount,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
          };
        case 'defi-approve':
        case 'defi-deposit': {
          assert(params.defiParams, `'defiParams' is required for ${params.intentType} intent`);
          return {
            ...baseIntent,
            vaultId: params.defiParams.vaultId,
            amount: params.defiParams.amount,
            ...(params.defiParams.operationId && { operationId: params.defiParams.operationId }),
          };
        }
        case 'defi-withdraw': {
          assert(params.defiParams, `'defiParams' is required for ${params.intentType} intent`);
          return {
            ...baseIntent,
            vaultId: params.defiParams.vaultId,
            // DefiWithdrawIntent uses shareTokenAmount (vault shares, base units)
            shareTokenAmount: params.defiParams.amount,
          };
        }
        case 'wrap-native':
        case 'unwrap-native': {
          assert(params.defiParams, `'defiParams' is required for ${params.intentType} intent`);
          // WrapNativeIntent / UnwrapNativeIntent carry a plain `amount` (base units
          // of the native coin when wrapping, of the wrapped token when unwrapping),
          // not the `shareTokenAmount` that defi-withdraw uses for vault shares.
          return {
            ...baseIntent,
            vaultId: params.defiParams.vaultId,
            amount: params.defiParams.amount,
          };
        }
        case 'wrapApprove':
        case 'wrap': {
          assert(params.wrapParams, `'wrapParams' is required for ${params.intentType} intent`);
          assert(
            typeof params.wrapParams.tokenName === 'string' && params.wrapParams.tokenName.length > 0,
            `'wrapParams.tokenName' is required for ${params.intentType} intent`
          );
          assert(
            typeof params.wrapParams.amount === 'string' && /^[1-9]\d*$/.test(params.wrapParams.amount),
            `'wrapParams.amount' must be a positive integer string for ${params.intentType} intent`
          );
          return {
            ...baseIntent,
            tokenName: params.wrapParams.tokenName,
            amount: params.wrapParams.amount,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
          };
        }
        case 'unwrap': {
          assert(params.unwrapParams, `'unwrapParams' is required for ${params.intentType} intent`);
          assert(
            typeof params.unwrapParams.tokenName === 'string' && params.unwrapParams.tokenName.length > 0,
            `'unwrapParams.tokenName' is required for ${params.intentType} intent`
          );
          assert(
            typeof params.unwrapParams.amount === 'string' && /^[1-9]\d*$/.test(params.unwrapParams.amount),
            `'unwrapParams.amount' must be a positive integer string for ${params.intentType} intent`
          );
          return {
            ...baseIntent,
            tokenName: params.unwrapParams.tokenName,
            amount: params.unwrapParams.amount,
            feeOptions: params.feeOptions,
            feeToken: params.feeToken,
          };
        }
        default:
          throw new Error(`Unsupported intent type ${params.intentType}`);
      }
    }

    this.baseCoin.setCoinSpecificFieldsInIntent(baseIntent, params);

    if (params.feeOptions !== undefined) {
      return {
        ...baseIntent,
        memo: params.memo?.value,
        token: params.tokenName,
        enableTokens: params.enableTokens,
        configureAccount: params.configureAccount,
        feeOptions: params.feeOptions,
        feeToken: params.feeToken,
      };
    }

    return {
      ...baseIntent,
      memo: params.memo?.value,
      token: params.tokenName,
      enableTokens: params.enableTokens,
      // enableToken's configureAccount opt-in (Solana Token-2022 confidential transfers)
      // must survive the generic tail: the Solana enableToken prebuild supplies no
      // feeOptions, and gating the flag on that branch silently routed explicit
      // opt-ins to plain ATA-init. Scoped to enableToken so other intents gain no field.
      ...(params.intentType === 'enableToken' ? { configureAccount: params.configureAccount } : {}),
      feeToken: params.feeToken,
    };
  }

  getTokenName(baseCoin: IBaseCoin, tokenData: TokenTransferRecipientParams): string | undefined {
    if (tokenData.tokenName) {
      return tokenData.tokenName;
    }
    const networkPrefix = baseCoin.getConfig().network.type === NetworkType.TESTNET ? 't' : '';
    const tokenStaticsKey = `${networkPrefix}${baseCoin.getFamily()}:${tokenData.tokenContractAddress}`;
    if (coins.has(tokenStaticsKey)) {
      const tokenStatics = coins.get(tokenStaticsKey);
      tokenData.tokenName = tokenStatics.name;
    }
    return tokenData.tokenName;
  }
}
