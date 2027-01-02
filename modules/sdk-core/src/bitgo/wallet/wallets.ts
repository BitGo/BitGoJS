/**
 * @prettier
 */
import assert from 'assert';
import { BigNumber } from 'bignumber.js';
import { bip32 } from '@bitgo/utxo-lib';
import * as _ from 'lodash';
import { CoinFeature } from '@bitgo/statics';

import { EncryptionVersion, HIGH_ENTROPY_ENCRYPTION_VERSION, IEncryptionSession, sanitizeLegacyPath } from '../../api';
import * as common from '../../common';
import { IBaseCoin, KeychainsTriplet, SupplementGenerateWalletOptions } from '../baseCoin';
import { BitGoBase } from '../bitgoBase';
import { getSharedSecret } from '../ecdh';
import { MissingEncryptedKeychainError } from '../errors';
import { AddKeychainOptions, Keychain, KeyIndices } from '../keychain';
import { decodeOrElse, ECDSAUtils, EDDSAUtils, promiseProps, RequestTracer } from '../utils';
import {
  AcceptShareOptions,
  AcceptShareOptionsRequest,
  AddWalletOptions,
  BulkAcceptShareOptions,
  BulkAcceptShareResponse,
  BulkUpdateWalletShareOptions,
  BulkUpdateWalletShareOptionsRequest,
  BulkUpdateWalletShareResponse,
  GenerateBaseMpcWalletOptions,
  GenerateGoAccountWalletOptions,
  GenerateGoAccountWalletOptionsCodec,
  GenerateLightningWalletOptions,
  GenerateLightningWalletOptionsCodec,
  GenerateMpcWalletOptions,
  GenerateSMCMpcWalletOptions,
  GenerateWalletOptions,
  GenerateWalletWithExternalSignerOptions,
  GetWalletByAddressOptions,
  GetWalletOptions,
  GoAccountWalletWithUserKeychain,
  IWallets,
  LightningWalletWithKeychains,
  ListWalletOptions,
  ReshareWalletOptions,
  ReshareWalletResult,
  UpdateShareOptions,
  WalletShares,
  WalletWithKeychains,
} from './iWallets';
import { DecryptedKeychainData, ShareWalletOptions, WalletShare } from './iWallet';
import { Wallet } from './wallet';
import { TssSettings } from '@bitgo/public-types';
import { createEvmKeyRingWallet, validateEvmKeyRingWalletParams } from '../evm/evmUtils';

/**
 * Check if a wallet is a WalletWithKeychains
 */
export function isWalletWithKeychains(
  wallet: WalletWithKeychains | LightningWalletWithKeychains | GoAccountWalletWithUserKeychain
): wallet is WalletWithKeychains {
  return wallet.responseType === 'WalletWithKeychains';
}

// Bound concurrent Argon2id WASM instances across bulk share flows. Each decrypt/encrypt call
// reserves ~2 GiB of virtual address space; running all shares concurrently OOMs the browser
// at scale (e.g. 96 wallets). 16 keeps enough parallelism without exhausting memory.
const BULK_SHARE_BATCH_SIZE = 16;

export class Wallets implements IWallets {
  private readonly bitgo: BitGoBase;
  private readonly baseCoin: IBaseCoin;

  constructor(bitgo: BitGoBase, baseCoin: IBaseCoin) {
    this.bitgo = bitgo;
    this.baseCoin = baseCoin;
  }

  /**
   * Get a wallet by ID (proxy for getWallet)
   * @param params
   */
  async get(params: GetWalletOptions = {}): Promise<Wallet> {
    return this.getWallet(params);
  }

  /**
   * List a user's wallets
   * @param params
   * @returns {*}
   */
  async list(params: ListWalletOptions & { enterprise?: string } = {}): Promise<{ wallets: Wallet[] }> {
    if (params.skip && params.prevId) {
      throw new Error('cannot specify both skip and prevId');
    }
    const body = (await this.bitgo.get(this.baseCoin.url('/wallet')).query(params).result()) as any;
    body.wallets = body.wallets.map((w) => new Wallet(this.bitgo, this.baseCoin, w));
    return body;
  }

  /**
   * add
   * Add a new wallet (advanced mode).
   * This allows you to manually submit the keys, type, m and n of the wallet
   * Parameters include:
   *    "label": label of the wallet to be shown in UI
   *    "m": number of keys required to unlock wallet (2)
   *    "n": number of keys available on the wallet (3)
   *    "keys": array of keychain ids
   */
  async add(params: AddWalletOptions): Promise<any> {
    params = params || {};

    common.validateParams(params, [], ['label', 'enterprise', 'type']);

    if (typeof params.label !== 'string') {
      throw new Error('missing required string parameter label');
    }

    validateEvmKeyRingWalletParams(params, this.baseCoin);

    if (!params.evmKeyRingReferenceWalletId && params.type !== 'custodial') {
      // no need to pass keys for (single) custodial wallets
      if (Array.isArray(params.keys) === false || !_.isNumber(params.m) || !_.isNumber(params.n)) {
        throw new Error('invalid argument');
      }

      // TODO: support more types of multisig
      if (!this.baseCoin.isValidMofNSetup(params)) {
        throw new Error('unsupported multi-sig type');
      }
    }

    if (params.gasPrice && !_.isNumber(params.gasPrice)) {
      throw new Error('invalid argument for gasPrice - number expected');
    }

    if (params.walletVersion) {
      if (!_.isNumber(params.walletVersion)) {
        throw new Error('invalid argument for walletVersion - number expected');
      }
      if (params.multisigType === 'tss' && this.baseCoin.getMPCAlgorithm() === 'ecdsa' && params.walletVersion === 3) {
        const tssSettings: TssSettings = await this.bitgo
          .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
          .query({ enterprise: params.enterprise })
          .result();
        const multisigTypeVersion =
          tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings?.multiSigTypeVersion;
        if (multisigTypeVersion === 'MPCv2') {
          params.walletVersion = 5;
        }
      }
    }

    if (params.tags && Array.isArray(params.tags) === false) {
      throw new Error('invalid argument for tags - array expected');
    }

    if (params.clientFlags && Array.isArray(params.clientFlags) === false) {
      throw new Error('invalid argument for clientFlags - array expected');
    }

    if (params.isCold && !_.isBoolean(params.isCold)) {
      throw new Error('invalid argument for isCold - boolean expected');
    }

    if (params.isCustodial && !_.isBoolean(params.isCustodial)) {
      throw new Error('invalid argument for isCustodial - boolean expected');
    }

    if (params.address && (!_.isString(params.address) || !this.baseCoin.isValidAddress(params.address))) {
      throw new Error('invalid argument for address - valid address string expected');
    }

    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(params).result();
    return {
      wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
    };
  }

  /**
   * Encrypt the wallet passphrase for recovery and Box D.
   *
   * Box D uses a fixed version independent of the caller's keychain encryption version.
   */
  private async encryptPassphraseForRecovery(passphrase: string, passcodeEncryptionCode: string): Promise<string> {
    return await this.bitgo.encrypt({
      input: passphrase,
      password: passcodeEncryptionCode,
      encryptionVersion: HIGH_ENTROPY_ENCRYPTION_VERSION,
    });
  }

  private async generateLightningWallet(params: GenerateLightningWalletOptions): Promise<LightningWalletWithKeychains> {
    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    const { label, passphrase, enterprise, passcodeEncryptionCode, subType, lightningProvider, encryptionVersion } =
      params;

    // TODO BTC-1899: only userAuth key is required for custodial lightning wallet. all 3 keys are required for self custodial lightning.
    // to avoid changing the platform for custodial flow, let us all 3 keys both wallet types.
    const keychainPromises = ([undefined, 'userAuth', 'nodeAuth'] as const).map((purpose) => {
      return async (): Promise<Keychain> => {
        const keychain = this.baseCoin.keychains().create();
        const keychainParams: AddKeychainOptions = {
          pub: keychain.pub,
          encryptedPrv: await this.bitgo.encrypt({
            password: passphrase,
            input: keychain.prv,
            encryptionVersion,
          }),
          originalPasscodeEncryptionCode: purpose === undefined ? passcodeEncryptionCode : undefined,
          coinSpecific: purpose === undefined ? undefined : { [this.baseCoin.getChain()]: { purpose } },
          keyType: 'independent',
          source: 'user',
        };
        return await this.baseCoin.keychains().add(keychainParams);
      };
    });

    const { userKeychain, userAuthKeychain, nodeAuthKeychain } = await promiseProps({
      userKeychain: keychainPromises[0](),
      userAuthKeychain: keychainPromises[1](),
      nodeAuthKeychain: keychainPromises[2](),
    });

    const walletParams: SupplementGenerateWalletOptions = {
      label,
      m: 1,
      n: 1,
      type: 'hot',
      subType,
      enterprise,
      keys: [userKeychain.id],
      coinSpecific: { [this.baseCoin.getChain()]: { keys: [userAuthKeychain.id, nodeAuthKeychain.id] } },
      lightningProvider,
    };

    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(walletParams).result();
    const wallet = new Wallet(this.bitgo, this.baseCoin, newWallet);
    return {
      wallet,
      userKeychain,
      userAuthKeychain,
      nodeAuthKeychain,
      responseType: 'LightningWalletWithKeychains',
    };
  }

  /**
   * Generate a Go Account wallet
   * @param params GenerateGoAccountWalletOptions
   * @returns Promise<GoAccountWalletWithUserKeychain>
   */
  private async generateGoAccountWallet(
    params: GenerateGoAccountWalletOptions
  ): Promise<GoAccountWalletWithUserKeychain> {
    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    const { label, passphrase, enterprise, passcodeEncryptionCode, encryptionVersion, userKeySigningRequired } = params;

    const keychain = this.baseCoin.keychains().create();

    const keychainParams: AddKeychainOptions = {
      pub: keychain.pub,
      keyType: 'independent',
      source: 'user',
    };

    if (passphrase !== undefined && passcodeEncryptionCode !== undefined) {
      keychainParams.encryptedPrv = await this.bitgo.encrypt({
        password: passphrase,
        input: keychain.prv,
        encryptionVersion,
      });
      keychainParams.originalPasscodeEncryptionCode = passcodeEncryptionCode;
    }

    const userKeychain = await this.baseCoin.keychains().add(keychainParams);

    const walletParams: SupplementGenerateWalletOptions = {
      label,
      m: 1,
      n: 1,
      type: 'trading',
      enterprise,
      keys: [userKeychain.id],
      ...(userKeySigningRequired !== undefined && {
        coinSpecific: { userKeySigningRequired },
      }),
    };

    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(walletParams).result();
    const wallet = new Wallet(this.bitgo, this.baseCoin, newWallet);

    const result: GoAccountWalletWithUserKeychain = {
      wallet,
      userKeychain,
      responseType: 'GoAccountWalletWithUserKeychain',
    };

    // Add warning if the user keychain has an encrypted private key
    if (!_.isUndefined(userKeychain.encryptedPrv)) {
      result.warning = 'Be sure to backup the user keychain -- it is not stored anywhere else!';
    }

    return result;
  }

  /**
   * Generate a new wallet
   * 1. Creates the user keychain locally on the client, and encrypts it with the provided passphrase
   * 2. If no pub was provided, creates the backup keychain locally on the client, and encrypts it with the provided passphrase
   * 3. Uploads the encrypted user and backup keychains to BitGo
   * 4. Creates the BitGo key on the service
   * 5. Creates the wallet on BitGo with the 3 public keys above
   * @param params
   * @param params.label Label for the wallet
   * @param params.passphrase Passphrase to be used to encrypt the user and backup keychains
   * @param params.userKey User xpub
   * @param params.backupXpub Backup xpub
   * @param params.backupXpubProvider
   * @param params.enterprise the enterpriseId
   * @param params.disableTransactionNotifications
   * @param params.passcodeEncryptionCode optional this is a recovery code that can be used to decrypt the original passphrase in a recovery case.
   *                                      The user must generate and keep the encrypted original passphrase safe while this code is stored on BitGo
   * @param params.coldDerivationSeed optional seed for SMC wallets
   * @param params.gasPrice
   * @param params.disableKRSEmail
   * @param params.walletVersion
   * @param params.multisigType optional multisig type, 'onchain' or 'tss' or 'blsdkg'; if absent, we will defer to the coin's default type
   * @param params.isDistributedCustody optional parameter for creating bitgo key. This is only necessary if you want to create
   *                                    a distributed custody wallet. If provided, you must have the enterprise license and pass in
   *                                    `params.enterprise` into `generateWallet` as well.
   * @param params.type optional wallet type, 'hot' or 'cold' or 'custodial'; if absent, we will defer to 'hot'
   * @param params.bitgoKeyId optional bitgo key id for SMC TSS wallets
   * @param params.commonKeychain optional common keychain for SMC TSS wallets
   *
   * @returns {*}
   */
  async generateWallet(
    params: GenerateWalletOptions = {}
  ): Promise<WalletWithKeychains | LightningWalletWithKeychains | GoAccountWalletWithUserKeychain> {
    // Assign the default multiSig type value based on the coin
    if (!params.multisigType) {
      params.multisigType = this.baseCoin.getDefaultMultisigType();
    }

    if (this.baseCoin.getFamily() === 'lnbtc') {
      const options = decodeOrElse(
        GenerateLightningWalletOptionsCodec.name,
        GenerateLightningWalletOptionsCodec,
        params,
        (errors) => {
          throw new Error(`error(s) parsing generate lightning wallet request params: ${errors}`);
        }
      );

      const walletData = await this.generateLightningWallet(options);
      walletData.encryptedWalletPassphrase = await this.encryptPassphraseForRecovery(
        options.passphrase,
        options.passcodeEncryptionCode
      );
      return walletData;
    }

    // Go Account wallet generation
    if (this.baseCoin.getFamily() === 'ofc' && params.type === 'trading') {
      const options = decodeOrElse(
        GenerateGoAccountWalletOptionsCodec.name,
        GenerateGoAccountWalletOptionsCodec,
        params,
        (errors) => {
          throw new Error(`error(s) parsing generate go account request params: ${errors}`);
        }
      );

      const walletData = await this.generateGoAccountWallet(options);
      if (options.passphrase !== undefined && options.passcodeEncryptionCode !== undefined) {
        walletData.encryptedWalletPassphrase = await this.encryptPassphraseForRecovery(
          options.passphrase,
          options.passcodeEncryptionCode
        );
      }
      return walletData;
    }

    common.validateParams(params, ['label'], ['passphrase', 'userKey', 'backupXpub']);
    if (typeof params.label !== 'string') {
      throw new Error('missing required string parameter label');
    }

    if (params.createKeychainCallback) {
      return this.generateWalletWithExternalSigner(params as GenerateWalletWithExternalSignerOptions);
    }

    const { type = 'hot', label, passphrase, enterprise, isDistributedCustody, evmKeyRingReferenceWalletId } = params;
    const isTss = params.multisigType === 'tss' && this.baseCoin.supportsTss();
    const canEncrypt = !!passphrase && typeof passphrase === 'string';

    if (validateEvmKeyRingWalletParams(params, this.baseCoin)) {
      return await createEvmKeyRingWallet({
        label,
        evmKeyRingReferenceWalletId: evmKeyRingReferenceWalletId!,
        bitgo: this.bitgo,
        baseCoin: this.baseCoin,
      });
    }

    const walletParams: SupplementGenerateWalletOptions = {
      label: label,
      m: 2,
      n: 3,
      keys: [],
      type: !!params.userKey && params.multisigType !== 'onchain' ? 'cold' : type,
    };

    if (!_.isUndefined(params.passcodeEncryptionCode)) {
      if (!_.isString(params.passcodeEncryptionCode)) {
        throw new Error('passcodeEncryptionCode must be a string');
      }
    }

    if (!_.isUndefined(enterprise)) {
      if (!_.isString(enterprise)) {
        throw new Error('invalid enterprise argument, expecting string');
      }
      walletParams.enterprise = enterprise;
    }

    // EVM TSS wallets must use wallet version 3, 5 and 6
    if (
      isTss &&
      this.baseCoin.isEVM() &&
      !evmKeyRingReferenceWalletId &&
      !(params.walletVersion === 3 || params.walletVersion === 5 || params.walletVersion === 6)
    ) {
      throw new Error('EVM TSS wallets are only supported for wallet version 3, 5 and 6');
    }

    // Transparent zcash wallets are multisig and isTSS is not set inherently.
    // Shielded zcash wallets are MPC
    if (params.isShielded) {
      assert(enterprise, 'enterprise is required for shielded wallet');
      if (type !== 'custodial') {
        throw new Error('shielded wallets can only be created as custodial wallets');
      }
      if (params.multisigType !== 'tss') {
        throw new Error('shielded wallets must set/use multisigType tss');
      }
      return this.generateCustodialMpcWallet({
        multisigType: 'tss',
        isShielded: true,
        label,
        enterprise,
        walletVersion: params.walletVersion,
      });
    }

    // RedPallas (Zcash Orchard) keys exist only for shielded wallets, which returned above. Without this
    // guard a non-shielded zec TSS request would fall through to the generic TSS paths below (e.g. an
    // ECDSA key ceremony for hot wallets, or a custodial wallet without coinSpecific.isShielded).
    if (isTss && this.baseCoin.getMPCAlgorithm() === 'redpallas') {
      throw new Error(`coin ${this.baseCoin.getChain()} only supports TSS for shielded wallets (set isShielded: true)`);
    }

    if (isTss) {
      if (!this.baseCoin.supportsTss()) {
        throw new Error(`coin ${this.baseCoin.getFamily()} does not support TSS at this time`);
      }
      if (
        (params.walletVersion === 5 || params.walletVersion === 6) &&
        !this.baseCoin.getConfig().features.includes(CoinFeature.MPCV2)
      ) {
        throw new Error(`coin ${this.baseCoin.getFamily()} does not support TSS MPCv2 at this time`);
      }
      assert(enterprise, 'enterprise is required for TSS wallet');

      if (type === 'cold') {
        // validate
        assert(params.bitgoKeyId, 'bitgoKeyId is required for SMC TSS wallet');
        assert(params.commonKeychain, 'commonKeychain is required for SMC TSS wallet');
        return this.generateSMCMpcWallet({
          multisigType: 'tss',
          label,
          enterprise,
          walletVersion: params.walletVersion,
          bitgoKeyId: params.bitgoKeyId,
          commonKeychain: params.commonKeychain,
          coldDerivationSeed: params.coldDerivationSeed,
        });
      }

      if (type === 'custodial') {
        return this.generateCustodialMpcWallet({
          multisigType: 'tss',
          label,
          enterprise,
          walletVersion: params.walletVersion,
        });
      }

      assert(passphrase, 'cannot generate TSS keys without passphrase');
      const walletData = await this.generateMpcWallet({
        multisigType: 'tss',
        label,
        passphrase,
        originalPasscodeEncryptionCode: params.passcodeEncryptionCode,
        enterprise,
        walletVersion: params.walletVersion,
        webauthnInfo: params.webauthnInfo,
        encryptionVersion: params.encryptionVersion,
      });
      if (params.passcodeEncryptionCode) {
        walletData.encryptedWalletPassphrase = await this.encryptPassphraseForRecovery(
          passphrase,
          params.passcodeEncryptionCode
        );
      }
      return walletData;
    }

    // Handle distributed custody
    if (isDistributedCustody) {
      if (!enterprise) {
        throw new Error('must provide enterprise when creating distributed custody wallet');
      }
      if (!type || type !== 'cold') {
        throw new Error('distributed custody wallets must be type: cold');
      }
    }

    const hasBackupXpub = !!params.backupXpub;
    const hasBackupXpubProvider = !!params.backupXpubProvider;
    if (hasBackupXpub && hasBackupXpubProvider) {
      throw new Error('Cannot provide more than one backupXpub or backupXpubProvider flag');
    }

    if (params.gasPrice && params.eip1559) {
      throw new Error('can not use both eip1559 and gasPrice values');
    }

    if (!_.isUndefined(params.disableTransactionNotifications)) {
      if (!_.isBoolean(params.disableTransactionNotifications)) {
        throw new Error('invalid disableTransactionNotifications argument, expecting boolean');
      }
      walletParams.disableTransactionNotifications = params.disableTransactionNotifications;
    }

    if (!_.isUndefined(params.gasPrice)) {
      const gasPriceBN = new BigNumber(params.gasPrice);
      if (gasPriceBN.isNaN()) {
        throw new Error('invalid gas price argument, expecting number or number as string');
      }
      walletParams.gasPrice = gasPriceBN.toString();
    }

    if (!_.isUndefined(params.eip1559) && !_.isEmpty(params.eip1559)) {
      const maxFeePerGasBN = new BigNumber(params.eip1559.maxFeePerGas);
      if (maxFeePerGasBN.isNaN()) {
        throw new Error('invalid max fee argument, expecting number or number as string');
      }
      const maxPriorityFeePerGasBN = new BigNumber(params.eip1559.maxPriorityFeePerGas);
      if (maxPriorityFeePerGasBN.isNaN()) {
        throw new Error('invalid priority fee argument, expecting number or number as string');
      }
      walletParams.eip1559 = {
        maxFeePerGas: maxFeePerGasBN.toString(),
        maxPriorityFeePerGas: maxPriorityFeePerGasBN.toString(),
      };
    }

    if (!_.isUndefined(params.disableKRSEmail)) {
      if (!_.isBoolean(params.disableKRSEmail)) {
        throw new Error('invalid disableKRSEmail argument, expecting boolean');
      }
      walletParams.disableKRSEmail = params.disableKRSEmail;
    }

    if (!_.isUndefined(params.walletVersion)) {
      if (!_.isNumber(params.walletVersion)) {
        throw new Error('invalid walletVersion provided, expecting number');
      }
      walletParams.walletVersion = params.walletVersion;
    }

    // Ensure each krsSpecific param is either a string, boolean, or number
    const { krsSpecific } = params;
    if (!_.isUndefined(krsSpecific)) {
      Object.keys(krsSpecific).forEach((key) => {
        const val = krsSpecific[key];
        if (!_.isBoolean(val) && !_.isString(val) && !_.isNumber(val)) {
          throw new Error('krsSpecific object contains illegal values. values must be strings, booleans, or numbers');
        }
      });
    }

    let derivationPath: string | undefined = undefined;

    const reqId = new RequestTracer();

    if (params.type === 'custodial' && (params.multisigType ?? 'onchain') === 'onchain') {
      // for custodial multisig, when the wallet is created on the platfor side, the keys are not needed
      walletParams.n = undefined;
      walletParams.m = undefined;
      walletParams.keys = undefined;
      walletParams.keySignatures = undefined;

      const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(walletParams).result(); // returns the ids

      const userKeychain = this.baseCoin.keychains().get({ id: newWallet.keys[KeyIndices.USER], reqId });
      const backupKeychain = this.baseCoin.keychains().get({ id: newWallet.keys[KeyIndices.BACKUP], reqId });
      const bitgoKeychain = this.baseCoin.keychains().get({ id: newWallet.keys[KeyIndices.BITGO], reqId });

      const [userKey, bitgoKey, backupKey] = await Promise.all([userKeychain, bitgoKeychain, backupKeychain]);

      const result: WalletWithKeychains = {
        wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
        userKeychain: userKey,
        backupKeychain: bitgoKey,
        bitgoKeychain: backupKey,
        responseType: 'WalletWithKeychains',
      };

      return result;
    } else {
      const userKeychainPromise = async (): Promise<Keychain> => {
        let userKeychainParams;
        let userKeychain;
        // User provided user key
        if (params.userKey) {
          userKeychain = { pub: params.userKey };
          userKeychainParams = userKeychain;
          if (params.coldDerivationSeed) {
            // the derivation only makes sense when a key already exists
            const derivation = this.baseCoin.deriveKeyWithSeed({
              key: params.userKey,
              seed: params.coldDerivationSeed,
            });
            derivationPath = derivation.derivationPath;
            userKeychain.pub = derivation.key;
            userKeychain.derivedFromParentWithSeed = params.coldDerivationSeed;
          }
        } else {
          if (!canEncrypt) {
            throw new Error('cannot generate user keypair without passphrase');
          }
          // Create the user key.
          userKeychain = this.baseCoin.keychains().create();
          userKeychain.encryptedPrv = await this.bitgo.encrypt({
            password: passphrase,
            input: userKeychain.prv,
            encryptionVersion: params.encryptionVersion,
          });
          userKeychainParams = {
            pub: userKeychain.pub,
            encryptedPrv: userKeychain.encryptedPrv,
            originalPasscodeEncryptionCode: params.passcodeEncryptionCode,
          };

          // If WebAuthn info is provided, store an additional copy of the private key encrypted
          // with the PRF-derived passphrase so the authenticator can later decrypt it.
          // Send it as `webauthnInfo` (single object, with enterpriseId) so the atomic
          // POST /key persists the passkey — the backend ignores the deprecated `webauthnDevices`.
          if (params.webauthnInfo && userKeychain.prv) {
            userKeychainParams.webauthnInfo = {
              otpDeviceId: params.webauthnInfo.otpDeviceId,
              prfSalt: params.webauthnInfo.prfSalt,
              enterpriseId: params.enterprise,
              encryptedPrv: await this.bitgo.encrypt({
                password: params.webauthnInfo.passphrase,
                input: userKeychain.prv,
                encryptionVersion: params.encryptionVersion,
                adata: params.enterprise,
              }),
            };
          }
        }

        userKeychainParams.reqId = reqId;
        const newUserKeychain = await this.baseCoin.keychains().add(userKeychainParams);
        return _.extend({}, newUserKeychain, userKeychain);
      };

      const backupKeychainPromise = async (): Promise<Keychain> => {
        if (params.backupXpubProvider) {
          // If requested, use a KRS or backup key provider
          return this.baseCoin.keychains().createBackup({
            provider: params.backupXpubProvider || 'defaultRMGBackupProvider',
            disableKRSEmail: params.disableKRSEmail,
            krsSpecific: params.krsSpecific,
            type: this.baseCoin.getChain(),
            passphrase: params.passphrase,
            encryptionVersion: params.encryptionVersion,
            reqId,
          });
        }

        // User provided backup xpub
        if (params.backupXpub) {
          // user provided backup ethereum address
          return this.baseCoin.keychains().add({
            pub: params.backupXpub,
            source: 'backup',
            reqId,
          });
        } else {
          if (!canEncrypt) {
            throw new Error('cannot generate backup keypair without passphrase');
          }
          // No provided backup xpub or address, so default to creating one here
          return this.baseCoin.keychains().createBackup({
            reqId,
            passphrase: params.passphrase,
            encryptionVersion: params.encryptionVersion,
          });
        }
      };
      const { userKeychain, backupKeychain, bitgoKeychain }: KeychainsTriplet = await promiseProps({
        userKeychain: userKeychainPromise(),
        backupKeychain: backupKeychainPromise(),
        bitgoKeychain: this.baseCoin
          .keychains()
          .createBitGo({ enterprise: params.enterprise, reqId, isDistributedCustody: params.isDistributedCustody }),
      });

      walletParams.keys = [userKeychain.id, backupKeychain.id, bitgoKeychain.id];

      const { prv } = userKeychain;
      if (_.isString(prv)) {
        assert(backupKeychain.pub);
        assert(bitgoKeychain.pub);
        walletParams.keySignatures = {
          backup: (await this.baseCoin.signMessage({ prv }, backupKeychain.pub)).toString('hex'),
          bitgo: (await this.baseCoin.signMessage({ prv }, bitgoKeychain.pub)).toString('hex'),
        };
      }

      const keychains = {
        userKeychain,
        backupKeychain,
        bitgoKeychain,
      };

      const finalWalletParams = await this.baseCoin.supplementGenerateWallet(walletParams, keychains);

      if (_.includes(['xrp', 'xlm', 'cspr'], this.baseCoin.getFamily()) && !_.isUndefined(params.rootPrivateKey)) {
        walletParams.rootPrivateKey = params.rootPrivateKey;
      }

      this.bitgo.setRequestTracer(reqId);
      const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(finalWalletParams).result();

      const result: WalletWithKeychains = {
        wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
        userKeychain: userKeychain,
        backupKeychain: backupKeychain,
        bitgoKeychain: bitgoKeychain,
        responseType: 'WalletWithKeychains',
      };

      if (!_.isUndefined(backupKeychain.prv)) {
        result.warning = 'Be sure to backup the backup keychain -- it is not stored anywhere else!';
      }

      if (!_.isUndefined(derivationPath)) {
        userKeychain.derivationPath = derivationPath;
      }

      if (canEncrypt && params.passcodeEncryptionCode) {
        result.encryptedWalletPassphrase = await this.encryptPassphraseForRecovery(
          passphrase,
          params.passcodeEncryptionCode
        );
      }

      return result;
    }
  }

  /**
   * Generate an onchain multisig wallet using an external signer for user and backup key creation.
   * 1. Calls createKeychainCallback for user and backup keys
   * 2. Uploads keychains via keychains().add()
   * 3. Creates the BitGo key on the service
   * 4. Creates the wallet on BitGo with the 3 public keys
   * @param params
   */
  async generateWalletWithExternalSigner(
    params: GenerateWalletWithExternalSignerOptions
  ): Promise<WalletWithKeychains> {
    const hasOnchainCallback = _.isFunction(params.createKeychainCallback);
    const hasMpcCallbacks = !!(params.ecdsaMPCv2Callbacks || params.eddsaCallbacks || params.eddsaMPCv2Callbacks);

    if (hasOnchainCallback && hasMpcCallbacks) {
      throw new Error('createKeychainCallback cannot be used together with MPC TSS key generation callbacks');
    }

    const multisigType =
      params.multisigType ?? (hasOnchainCallback ? 'onchain' : this.baseCoin.getDefaultMultisigType());

    if (multisigType === 'tss') {
      return this.generateMpcWalletWithExternalSigner(params);
    }

    if (multisigType !== 'onchain') {
      throw new Error('external signer wallet generation is only supported for onchain multisig wallets');
    }

    if (!_.isFunction(params.createKeychainCallback)) {
      throw new Error('missing required function parameter createKeychainCallback');
    }

    // these belong to the passphrase-based path and are incompatible with createKeychainCallback
    const passphrasePathParams = ['passphrase', 'userKey', 'backupXpub', 'backupXpubProvider'] as const;
    for (const key of passphrasePathParams) {
      if (!_.isUndefined(params[key])) {
        throw new Error(`createKeychainCallback cannot be used with ${key}`);
      }
    }

    const { label, createKeychainCallback, type = 'hot', enterprise, isDistributedCustody } = params;

    if (type === 'custodial') {
      throw new Error('external signer wallet generation is not supported for custodial onchain wallets');
    }

    if (!_.isUndefined(params.webauthnInfo)) {
      throw new Error('webauthnInfo is not supported for external signer wallet generation');
    }

    if (!_.isUndefined(params.passcodeEncryptionCode)) {
      throw new Error('passcodeEncryptionCode is not supported for external signer wallet generation');
    }

    if (isDistributedCustody) {
      if (!enterprise) {
        throw new Error('must provide enterprise when creating distributed custody wallet');
      }
      if (type !== 'cold') {
        throw new Error('distributed custody wallets must be type: cold');
      }
    }

    if (params.gasPrice && params.eip1559) {
      throw new Error('can not use both eip1559 and gasPrice values');
    }

    const walletParams: SupplementGenerateWalletOptions = {
      label,
      m: 2,
      n: 3,
      keys: [],
      type,
    };

    if (!_.isUndefined(enterprise)) {
      if (!_.isString(enterprise)) {
        throw new Error('invalid enterprise argument, expecting string');
      }
      walletParams.enterprise = enterprise;
    }

    if (!_.isUndefined(params.disableTransactionNotifications)) {
      if (!_.isBoolean(params.disableTransactionNotifications)) {
        throw new Error('invalid disableTransactionNotifications argument, expecting boolean');
      }
      walletParams.disableTransactionNotifications = params.disableTransactionNotifications;
    }

    if (!_.isUndefined(params.gasPrice)) {
      const gasPriceBN = new BigNumber(params.gasPrice);
      if (gasPriceBN.isNaN()) {
        throw new Error('invalid gas price argument, expecting number or number as string');
      }
      walletParams.gasPrice = gasPriceBN.toString();
    }

    if (!_.isUndefined(params.eip1559) && !_.isEmpty(params.eip1559)) {
      const maxFeePerGasBN = new BigNumber(params.eip1559.maxFeePerGas);
      if (maxFeePerGasBN.isNaN()) {
        throw new Error('invalid max fee argument, expecting number or number as string');
      }
      const maxPriorityFeePerGasBN = new BigNumber(params.eip1559.maxPriorityFeePerGas);
      if (maxPriorityFeePerGasBN.isNaN()) {
        throw new Error('invalid priority fee argument, expecting number or number as string');
      }
      walletParams.eip1559 = {
        maxFeePerGas: maxFeePerGasBN.toString(),
        maxPriorityFeePerGas: maxPriorityFeePerGasBN.toString(),
      };
    }

    if (!_.isUndefined(params.walletVersion)) {
      if (!_.isNumber(params.walletVersion)) {
        throw new Error('invalid walletVersion provided, expecting number');
      }
      walletParams.walletVersion = params.walletVersion;
    }

    const reqId = new RequestTracer();
    const coin = this.baseCoin.getChain();

    const createAndUploadKeychain = async (source: 'user' | 'backup'): Promise<Keychain> => {
      try {
        const keychainFromCallback = await createKeychainCallback({ source, coin });
        if (keychainFromCallback.source !== source) {
          throw new Error(`createKeychainCallback returned source ${keychainFromCallback.source}, expected ${source}`);
        }
        if (keychainFromCallback.type !== 'independent') {
          throw new Error(
            `createKeychainCallback returned invalid type ${keychainFromCallback.type}, expected 'independent' for onchain multisig`
          );
        }
        if (!this.baseCoin.isValidPub(keychainFromCallback.pub)) {
          throw new Error(`createKeychainCallback returned invalid pub for ${source} key on ${coin}`);
        }
        return this.baseCoin.keychains().add({
          pub: keychainFromCallback.pub,
          keyType: keychainFromCallback.type,
          source: keychainFromCallback.source,
          reqId,
        });
      } catch (error) {
        throw new Error(
          `Failed to create ${source} keychain: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    };

    const { userKeychain, backupKeychain, bitgoKeychain }: KeychainsTriplet = await promiseProps({
      userKeychain: createAndUploadKeychain('user'),
      backupKeychain: createAndUploadKeychain('backup'),
      bitgoKeychain: this.baseCoin
        .keychains()
        .createBitGo({ enterprise, reqId, isDistributedCustody: params.isDistributedCustody }),
    });

    walletParams.keys = [userKeychain.id, backupKeychain.id, bitgoKeychain.id];

    if (params.keySignatures) {
      walletParams.keySignatures = params.keySignatures;
    }

    const keychains = {
      userKeychain,
      backupKeychain,
      bitgoKeychain,
    };

    if (_.includes(['xrp', 'xlm', 'cspr'], this.baseCoin.getFamily()) && !_.isUndefined(params.rootPrivateKey)) {
      walletParams.rootPrivateKey = params.rootPrivateKey;
    }

    const finalWalletParams = await this.baseCoin.supplementGenerateWallet(walletParams, keychains);

    this.bitgo.setRequestTracer(reqId);
    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(finalWalletParams).result();

    return {
      wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      responseType: 'WalletWithKeychains',
    };
  }

  /**
   * List the user's wallet shares
   * @param params
   */
  async listShares(params: Record<string, unknown> = {}): Promise<any> {
    return await this.bitgo.get(this.baseCoin.url('/walletshare')).result();
  }

  /**
   * List the user's wallet shares v2
   * @returns {Promise<WalletShares>}
   */
  async listSharesV2(): Promise<WalletShares> {
    return await this.bitgo.get(this.bitgo.url('/walletshares', 2)).result();
  }

  /**
   * Gets a wallet share information, including the encrypted sharing keychain. requires unlock if keychain is present.
   * @param params
   * @param params.walletShareId - the wallet share to get information on
   */
  async getShare(params: { walletShareId?: string } = {}): Promise<any> {
    common.validateParams(params, ['walletShareId'], []);

    return await this.bitgo.get(this.baseCoin.url('/walletshare/' + params.walletShareId)).result();
  }

  /**
   * Update a wallet share
   * @param params.walletShareId - the wallet share to update
   * @param params.state - the new state of the wallet share
   * @param params
   */
  async updateShare(params: UpdateShareOptions = {}): Promise<any> {
    common.validateParams(params, ['walletShareId'], []);

    return await this.bitgo
      .post(this.baseCoin.url('/walletshare/' + params.walletShareId))
      .send(params)
      .result();
  }

  /**
   * Bulk accept wallet shares
   * @param params AcceptShareOptionsRequest[]
   * @returns {Promise<BulkAcceptShareResponse>}
   */
  async bulkAcceptShareRequest(params: AcceptShareOptionsRequest[]): Promise<BulkAcceptShareResponse> {
    return await this.bulkAcceptShareRequestWithRetry(params);
  }

  private async bulkAcceptShareRequestWithRetry(params: AcceptShareOptionsRequest[]): Promise<BulkAcceptShareResponse> {
    // Server has a limit of approximately 1MB for payload size
    let MAX_PAYLOAD_SIZE = 950000; // ~950KB to leave some buffer

    // Function to calculate the size of a payload
    const calculatePayloadSize = (items: AcceptShareOptionsRequest[]): number => {
      return Buffer.byteLength(JSON.stringify({ keysForWalletShares: items }), 'utf8');
    };

    const results: any[] = [];
    const remainingParams = [...params];

    while (remainingParams.length > 0) {
      // Build optimal batch by adding items until we reach size limit
      const batch: AcceptShareOptionsRequest[] = [];
      // Start with empty batch

      // Add items one by one while monitoring payload size
      while (remainingParams.length > 0) {
        // Test adding the next item
        const testBatch = [...batch, remainingParams[0]];
        const testSize = calculatePayloadSize(testBatch);

        // If adding this item would exceed the size limit, stop adding
        if (testSize > MAX_PAYLOAD_SIZE && batch.length > 0) {
          break;
        }

        // Otherwise, add the item to the batch
        batch.push(remainingParams.shift()!);
      }

      // Handle case where even a single item is too large
      if (batch.length === 0 && remainingParams.length > 0) {
        // Send just the first item even if it's oversized
        batch.push(remainingParams.shift()!);
      }

      const payloadObj = { keysForWalletShares: batch };

      try {
        const result = await this.bitgo.put(this.bitgo.url('/walletshares/accept', 2)).send(payloadObj).result();

        if (result.acceptedWalletShares && Array.isArray(result.acceptedWalletShares)) {
          results.push(...result.acceptedWalletShares);
        }
      } catch (error: any) {
        if (error.status === 413 && batch.length > 1) {
          // If we still get 413 with multiple items, put them back and try with half the batch size
          remainingParams.unshift(...batch);
          MAX_PAYLOAD_SIZE = Math.floor(MAX_PAYLOAD_SIZE / 2); // Reduce size limit for next attempt
          continue;
        }
        throw error;
      }
    }

    return {
      acceptedWalletShares: results,
    };
  }

  async bulkUpdateWalletShareRequest(
    params: BulkUpdateWalletShareOptionsRequest[]
  ): Promise<BulkUpdateWalletShareResponse> {
    return await this.bitgo
      .put(this.bitgo.url('/walletshares/update', 2))
      .send({
        shares: params,
      })
      .result();
  }

  /**
   * Resend a wallet share invitation email
   * @param params
   * @param params.walletShareId - the wallet share whose invitiation should be resent
   */
  async resendShareInvite(params: { walletShareId?: string } = {}): Promise<any> {
    common.validateParams(params, ['walletShareId'], []);

    const urlParts = params.walletShareId + '/resendemail';
    return this.bitgo.post(this.baseCoin.url('/walletshare/' + urlParts)).result();
  }

  /**
   * Cancel a wallet share
   * @param params
   * @param params.walletShareId - the wallet share to update
   */
  async cancelShare(params: { walletShareId?: string } = {}): Promise<any> {
    common.validateParams(params, ['walletShareId'], []);

    return await this.bitgo
      .del(this.baseCoin.url('/walletshare/' + params.walletShareId))
      .send()
      .result();
  }

  /**
   * Re-share wallet with existing spenders of the wallet.
   *
   * Failures for an individual recipient (for example an existing active or pending share to the same user)
   * are collected in `failed` and do not stop the remaining recipients. Setup errors (wallet or enterprise
   * lookup, decrypting the wallet key) still reject.
   *
   * @param walletId
   * @param userPassword
   * @param encryptionVersion
   * @param opts
   * @param opts.includeAdmins - also reshare to admins who can spend (default: admins are skipped)
   * @param opts.onlyNeedsRecovery - only reshare to users flagged `needsRecovery` on the wallet
   * @returns the users the wallet was reshared to and the users that could not be reshared
   */
  async reshareWalletWithSpenders(
    walletId: string,
    userPassword: string,
    encryptionVersion?: EncryptionVersion,
    opts?: ReshareWalletOptions
  ): Promise<ReshareWalletResult> {
    const wallet = await this.get({ id: walletId });
    if (!wallet?._wallet?.enterprise) {
      throw new Error('Enterprise not found for the wallet');
    }

    const enterpriseUsersResponse = await this.bitgo
      .get(this.bitgo.url(`/enterprise/${wallet?._wallet?.enterprise}/user`))
      .result();
    // create a map of users for easy lookup - we need the user email id to share the wallet
    const usersMap = new Map(
      [...enterpriseUsersResponse?.adminUsers, ...enterpriseUsersResponse?.nonAdminUsers].map((obj) => [obj.id, obj])
    );

    const result: ReshareWalletResult = { shared: [], failed: [] };

    const spenders = (wallet._wallet.users ?? []).filter(
      (user) =>
        user.permissions.includes('spend') &&
        (opts?.includeAdmins || !user.permissions.includes('admin')) &&
        (!opts?.onlyNeedsRecovery || user.needsRecovery === true)
    );

    // A selected spender who is not an enterprise user has no email to share with: report it instead of dropping it silently.
    const recipients: typeof spenders = [];
    for (const user of spenders) {
      if (usersMap.has(user.user)) {
        recipients.push(user);
      } else {
        result.failed.push({ userId: user.user, error: 'User is not a member of the wallet enterprise' });
      }
    }

    if (recipients.length === 0) {
      return result;
    }

    // Decrypt the wallet keychain once and thread the plaintext into each shareWallet call.
    // Without this, shareWallet would internally re-decrypt the same encryptedPrv under the same
    // walletPassphrase N times (one Argon2id per recipient). Per-recipient encrypt still uses a
    // unique ECDH-derived secret so no session amortization is possible on that side.
    let decryptedKeychain: DecryptedKeychainData | undefined;
    try {
      decryptedKeychain = await wallet.getDecryptedKeychainForSharing(userPassword);
    } catch (e) {
      if (!(e instanceof MissingEncryptedKeychainError)) {
        throw e;
      }
      // Cold wallet: no encrypted keychain to decrypt. Fall through and let shareWallet handle
      // it per-recipient (which will also throw MissingEncryptedKeychainError but at a point
      // where the caller expects it).
    }

    // Sequential loop to bound concurrent Argon2id WASM instances on the per-recipient ECDH
    // encrypt side (each recipient's secret is unique so Promise.all could OOM at scale).
    for (const user of recipients) {
      try {
        const userObject = usersMap.get(user.user);
        assert(userObject, `User ${user.user} not found in enterprise users map`);
        const shareOptions: ShareWalletOptions = {
          permissions: user.permissions.join(','),
          walletPassphrase: userPassword,
          email: userObject.email.email,
          reshare: true,
          skipKeychain: false,
          encryptionVersion,
          decryptedKeychain,
        };
        await wallet.shareWallet(shareOptions);
        result.shared.push(user.user);
      } catch (e) {
        result.failed.push({ userId: user.user, error: e instanceof Error ? e.message : String(e) });
      }
    }
    return result;
  }

  /**
   * Accepts a wallet share, adding the wallet to the user's list
   * Needs a user's password to decrypt the shared key
   *
   * @param params
   * @param params.walletShareId - the wallet share to accept
   * @param params.userPassword - (required if more a keychain was shared) user's password to decrypt the shared wallet
   * @param params.newWalletPassphrase - new wallet passphrase for saving the shared wallet prv.
   *                                     If left blank and a wallet with more than view permissions was shared,
   *                                     then the user's login password is used.
   * @param params.overrideEncryptedPrv - set only if the prv was received out-of-band.
   */
  async acceptShare(params: AcceptShareOptions = {}): Promise<any> {
    common.validateParams(params, ['walletShareId'], ['overrideEncryptedPrv', 'userPassword', 'newWalletPassphrase']);

    let encryptedPrv = params.overrideEncryptedPrv;
    const walletShare = await this.getShare({ walletShareId: params.walletShareId });

    // Multi-user-key case: requires user to provide their own public key in addition to the encrypted private key
    if (walletShare.userMultiKeyRotationRequired) {
      if (_.isUndefined(params.userPassword)) {
        throw new Error('userPassword param must be provided to generate user keychain');
      }

      const walletKeychain = this.baseCoin.keychains().create();
      const encryptedPrv = await this.bitgo.encrypt({
        password: params.newWalletPassphrase || params.userPassword,
        input: walletKeychain.prv,
        encryptionVersion: params.encryptionVersion,
      });

      const updateParams: UpdateShareOptions = {
        walletShareId: params.walletShareId,
        state: 'accepted',
        encryptedPrv: encryptedPrv,
        pub: walletKeychain.pub,
      };

      // Note: Unlike keychainOverrideRequired, we do NOT reshare the wallet with spenders
      // This is a key difference - multi-key-user-key wallets don't require reshare
      return this.updateShare(updateParams);
    }

    // Keychain override case: requires user keychain creation and signing
    if (
      walletShare.keychainOverrideRequired &&
      walletShare.permissions.indexOf('admin') !== -1 &&
      walletShare.permissions.indexOf('spend') !== -1
    ) {
      if (_.isUndefined(params.userPassword)) {
        throw new Error('userPassword param must be provided to decrypt shared key');
      }

      const walletKeychain = await this.baseCoin
        .keychains()
        .createUserKeychain(params.userPassword, params.encryptionVersion);
      if (_.isUndefined(walletKeychain.encryptedPrv)) {
        throw new Error('encryptedPrv was not found on wallet keychain');
      }

      const payload = {
        tradingAccountId: walletShare.wallet,
        pubkey: walletKeychain.pub,
        timestamp: new Date().toISOString(),
      };
      const payloadString = JSON.stringify(payload);

      const privateKey = await this.bitgo.decrypt({
        password: params.userPassword,
        input: walletKeychain.encryptedPrv,
      });
      const signature = await this.baseCoin.signMessage({ prv: privateKey }, payloadString);

      const response = await this.updateShare({
        walletShareId: params.walletShareId,
        state: 'accepted',
        keyId: walletKeychain.id,
        signature: signature.toString('hex'),
        payload: payloadString,
      });
      // If the wallet share was accepted successfully (changed=true), reshare the wallet with the spenders
      if (response.changed && response.state === 'accepted') {
        try {
          await this.reshareWalletWithSpenders(walletShare.wallet, params.userPassword, params.encryptionVersion);
        } catch (e) {
          // TODO: PX-3826
          // Do nothing
        }
      }
      return response;
    }

    // Return right away if there is no keychain to decrypt, or if explicit encryptedPrv was provided
    if (!walletShare.keychain || !walletShare.keychain.encryptedPrv || encryptedPrv) {
      return this.updateShare({
        walletShareId: params.walletShareId,
        state: 'accepted',
      });
    }

    // More than viewing was requested, so we need to process the wallet keys using the shared ecdh scheme
    if (_.isUndefined(params.userPassword)) {
      throw new Error('userPassword param must be provided to decrypt shared key');
    }

    const sharingKeychain = (await this.bitgo.getECDHKeychain()) as any;
    if (_.isUndefined(sharingKeychain.encryptedXprv)) {
      throw new Error('encryptedXprv was not found on sharing keychain');
    }

    // Now we have the sharing keychain, we can work out the secret used for sharing the wallet with us
    sharingKeychain.prv = await this.bitgo.decrypt({
      password: params.userPassword,
      input: sharingKeychain.encryptedXprv,
    });
    const secret = getSharedSecret(
      // Derive key by path (which is used between these 2 users only)
      bip32.fromBase58(sharingKeychain.prv).derivePath(sanitizeLegacyPath(walletShare.keychain.path)),
      Buffer.from(walletShare.keychain.fromPubKey, 'hex')
    ).toString('hex');

    // Yes! We got the secret successfully here, now decrypt the shared wallet prv
    const decryptedSharedWalletPrv = await this.bitgo.decrypt({
      password: secret,
      input: walletShare.keychain.encryptedPrv,
    });

    // We will now re-encrypt the wallet with our own password
    const newWalletPassphrase = params.newWalletPassphrase || params.userPassword;
    encryptedPrv = await this.bitgo.encrypt({
      password: newWalletPassphrase,
      input: decryptedSharedWalletPrv,
      encryptionVersion: params.encryptionVersion,
    });
    const updateParams: UpdateShareOptions = {
      walletShareId: params.walletShareId,
      state: 'accepted',
    };

    if (encryptedPrv) {
      updateParams.encryptedPrv = encryptedPrv;
    }
    return this.updateShare(updateParams);
  }

  /**
   * Bulk Accept wallet shares, adding the wallets to the user's list
   * Needs a user's password to decrypt the shared key
   *
   * @param params BulkAcceptShareOptions
   * @param params.walletShareId - array of the wallet shares to accept
   * @param params.userPassword - user's password to decrypt the shared wallet key
   * @param params.newWalletPassphrase - new wallet passphrase for saving the shared wallet prv.
   *                                     If left blank then the user's login password is used.
   *
   *@returns {Promise<BulkAcceptShareResponse>}
   */
  async bulkAcceptShare(params: BulkAcceptShareOptions): Promise<BulkAcceptShareResponse> {
    try {
      common.validateParams(params, ['userLoginPassword'], ['newWalletPassphrase']);
    } catch (e) {
      if ('newWalletPassphrase' in params) {
        throw new Error('Please provide a valid wallet passphrase');
      }
      throw new Error('Please provide a valid user login password');
    }

    assert(params.walletShareIds.length > 0, 'Please provide at least one wallet share to accept');

    const allWalletShares = await this.listSharesV2();
    const walletShareMap = allWalletShares.incoming.reduce(
      (map: { [key: string]: WalletShare }, share) => ({ ...map, [share.id]: share }),
      {}
    );

    const walletShares = params.walletShareIds
      .map((walletShareId) => walletShareMap[walletShareId])
      .filter((walletShare) => walletShare && (walletShare.keychain || walletShare.userMultiKeyRotationRequired));

    if (!walletShares.length) {
      throw new Error('No valid wallet shares found to accept');
    }

    const hasSharesRequiringDecryption = walletShares.some(
      (walletShare) => !walletShare.userMultiKeyRotationRequired && walletShare.keychain
    );
    const sharingKeychain = await this.bitgo.getECDHKeychain(undefined, {
      allowMissing: !hasSharesRequiringDecryption,
    });
    let sharingKeychainPrv: string | undefined;
    if (sharingKeychain) {
      if (_.isUndefined(sharingKeychain.encryptedXprv)) {
        throw new Error('encryptedXprv was not found on sharing keychain');
      }

      sharingKeychainPrv = await this.bitgo.decrypt({
        password: params.userLoginPassword,
        input: sharingKeychain.encryptedXprv,
      });
    }
    const newWalletPassphrase = params.newWalletPassphrase || params.userLoginPassword;
    const webauthnInfo = params.webauthnInfo;

    // One session over newWalletPassphrase (and one more for webauthnInfo.passphrase when
    // present). v2: one Argon2id derivation total, per-envelope AES keys via HKDF with fresh
    // salts (cross-envelope independence preserved). v1: shim runs SJCL per call so callers
    // pinning encryptionVersion=1 still get v1 envelopes without any branching here.
    const walletSession = await this.bitgo.createEncryptionSession(newWalletPassphrase, params.encryptionVersion);
    let webauthnSession: IEncryptionSession | undefined;
    try {
      webauthnSession = webauthnInfo
        ? await this.bitgo.createEncryptionSession(webauthnInfo.passphrase, params.encryptionVersion)
        : undefined;
    } catch (e) {
      // If the webauthn session fails to initialize (e.g. WASM OOM), destroy the wallet session
      // to avoid leaking its HKDF root. Preserves the invariant that no session outlives a
      // failure in this method.
      walletSession.destroy();
      throw e;
    }

    const processShare = async (walletShare: WalletShare): Promise<AcceptShareOptionsRequest[]> => {
      // Handle userMultiKeyRotationRequired case - these shares don't have keychains
      if (walletShare.userMultiKeyRotationRequired) {
        if (!params.userLoginPassword) {
          throw new Error('userLoginPassword param must be provided to generate user keychain');
        }
        const walletKeychain = this.baseCoin.keychains().create();
        const encryptedPrv = await walletSession.encrypt(walletKeychain.prv);
        return [
          {
            walletShareId: walletShare.id,
            encryptedPrv: encryptedPrv,
            pub: walletKeychain.pub,
          },
        ];
      }

      // Standard case: shares with keychains
      if (!walletShare.keychain) {
        return [];
      }
      assert(
        sharingKeychainPrv,
        'Unable to accept this wallet share because your sharing key could not be loaded. Please try again, or contact support@bitgo.com if the problem continues.'
      );
      const secret = getSharedSecret(
        bip32.fromBase58(sharingKeychainPrv).derivePath(sanitizeLegacyPath(walletShare.keychain.path)),
        Buffer.from(walletShare.keychain.fromPubKey, 'hex')
      ).toString('hex');

      const decryptedSharedWalletPrv = await this.bitgo.decrypt({
        password: secret,
        input: walletShare.keychain.encryptedPrv,
      });
      const newEncryptedPrv = await walletSession.encrypt(decryptedSharedWalletPrv);
      const entry: AcceptShareOptionsRequest = {
        walletShareId: walletShare.id,
        encryptedPrv: newEncryptedPrv,
      };
      if (webauthnInfo) {
        assert(webauthnSession, 'webauthnSession must exist when webauthnInfo is provided');
        entry.webauthnInfo = {
          otpDeviceId: webauthnInfo.otpDeviceId,
          prfSalt: webauthnInfo.prfSalt,
          encryptedPrv: await webauthnSession.encrypt(decryptedSharedWalletPrv, walletShare.enterprise),
        };
      }
      return [entry];
    };

    try {
      const keysForWalletShares: AcceptShareOptionsRequest[] = [];
      for (const batch of _.chunk(walletShares, BULK_SHARE_BATCH_SIZE)) {
        const batchResults = await Promise.all(batch.map((walletShare) => processShare(walletShare)));
        keysForWalletShares.push(...batchResults.flat());
      }

      return await this.bulkAcceptShareRequest(keysForWalletShares);
    } finally {
      walletSession.destroy();
      webauthnSession?.destroy();
    }
  }

  /**
   * Updates multiple wallet shares in bulk
   * This method allows users to accept or reject multiple wallet shares in a single operation.
   * It handles different types of wallet shares including those requiring special keychain overrides
   * and those with encrypted private keys that need to be decrypted and re-encrypted.
   * After processing, it also reshares accepted wallets with spenders for special override cases.
   *
   * @param params - Options for bulk updating wallet shares
   * @param params.shares - Array of wallet shares to update with their status (accept/reject)
   * @param params.userLoginPassword - User's login password for decryption operations
   * @param params.newWalletPassphrase - New wallet passphrase for re-encryption
   * @returns Array of responses for each wallet share update
   */
  async bulkUpdateWalletShare(params: BulkUpdateWalletShareOptions): Promise<BulkUpdateWalletShareResponse> {
    if (!params.shares) {
      throw new Error('Missing parameter: shares');
    }

    if (!Array.isArray(params.shares)) {
      throw new Error('Expecting parameter array: shares but found ' + typeof params.shares);
    }

    // Validate each share in the array
    for (const share of params.shares) {
      if (!share.walletShareId) {
        throw new Error('Missing walletShareId in share');
      }

      if (!share.status) {
        throw new Error('Missing status in share');
      }

      if (share.status !== 'accept' && share.status !== 'reject') {
        throw new Error('Invalid status in share: ' + share.status + '. Must be either "accept" or "reject"');
      }

      if (typeof share.walletShareId !== 'string') {
        throw new Error('Expecting walletShareId to be a string but found ' + typeof share.walletShareId);
      }
    }

    // Validate optional parameters if provided
    if (params.userLoginPassword !== undefined && typeof params.userLoginPassword !== 'string') {
      throw new Error('Expecting parameter string: userLoginPassword but found ' + typeof params.userLoginPassword);
    }

    if (params.newWalletPassphrase !== undefined && typeof params.newWalletPassphrase !== 'string') {
      throw new Error('Expecting parameter string: newWalletPassphrase but found ' + typeof params.newWalletPassphrase);
    }
    assert(params.shares.length > 0, 'no shares are passed');

    const { shares: inputShares, userLoginPassword, newWalletPassphrase, encryptionVersion } = params;

    const allWalletShares = await this.listSharesV2();

    // Only include shares that are in the input array for efficiency
    const shareIds = new Set(inputShares.map((share) => share.walletShareId));
    const walletShareMap = new Map();

    allWalletShares.incoming
      .filter((share) => shareIds.has(share.id))
      .forEach((share) => walletShareMap.set(share.id, share));

    allWalletShares.outgoing
      .filter((share) => shareIds.has(share.id))
      .forEach((share) => walletShareMap.set(share.id, share));

    const resolvedShares = inputShares.map((share) => {
      const walletShare = walletShareMap.get(share.walletShareId);
      if (!walletShare) {
        throw new Error(`invalid wallet share provided: ${share.walletShareId}`);
      }
      return { ...share, walletShare };
    });

    // Identify special override cases that need resharing after acceptance
    const specialOverrideCases = new Map();
    resolvedShares.forEach((share) => {
      if (
        share.status === 'accept' &&
        share.walletShare.keychainOverrideRequired &&
        share.walletShare.permissions.includes('admin') &&
        share.walletShare.permissions.includes('spend')
      ) {
        specialOverrideCases.set(share.walletShareId, share.walletShare.wallet);
      }
    });

    // Decrypt sharing keychain if needed (only once)
    let sharingKeychainPrv: string | undefined;

    // Only decrypt if there are shares to accept that might need it
    const hasSharesRequiringDecryption =
      specialOverrideCases.size > 0 ||
      resolvedShares.some((share) => share.status === 'accept' && share.walletShare.keychain?.encryptedPrv);

    if (userLoginPassword && hasSharesRequiringDecryption) {
      const sharingKeychain = await this.bitgo.getECDHKeychain();
      if (!sharingKeychain.encryptedXprv) {
        throw new Error('encryptedXprv was not found on sharing keychain');
      }
      sharingKeychainPrv = await this.bitgo.decrypt({
        password: userLoginPassword,
        input: sharingKeychain.encryptedXprv,
      });
    }

    // One session over the outer re-encrypt password. Covers all three accept paths in
    // processAcceptShare — specialOverrideCase (threaded through createUserKeychain),
    // userMultiKeyRotationRequired, and standard ECDH re-encrypt — since they all use the
    // same `newWalletPassphrase || userLoginPassword`. Skip session creation when there's
    // nothing to encrypt (reject-only bulks).
    const sessionPassword = newWalletPassphrase || userLoginPassword;
    const hasSharesToEncrypt = resolvedShares.some((share) => share.status === 'accept');
    const session =
      sessionPassword && hasSharesToEncrypt
        ? await this.bitgo.createEncryptionSession(sessionPassword, encryptionVersion)
        : undefined;

    let response: BulkUpdateWalletShareResponse;
    let failedUpdates: Array<{ walletShareId: string; reason: string }> = [];
    try {
      const settledUpdates: PromiseSettledResult<BulkUpdateWalletShareOptionsRequest[]>[] = [];
      for (const batch of _.chunk(resolvedShares, BULK_SHARE_BATCH_SIZE)) {
        const batchResults = await Promise.allSettled(
          batch.map(async (share) => {
            const { walletShareId, status, walletShare } = share;

            // Handle accept case
            if (status === 'accept') {
              return this.processAcceptShare(
                walletShareId,
                walletShare,
                userLoginPassword,
                newWalletPassphrase,
                sharingKeychainPrv,
                encryptionVersion,
                session
              );
            }

            // Handle reject case
            return [
              {
                walletShareId,
                status: 'reject' as const,
              },
            ];
          })
        );
        settledUpdates.push(...batchResults);
      }

      // Extract successful updates
      const successfulUpdates = settledUpdates.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));

      // Extract failed updates - only from rejected promises
      failedUpdates = settledUpdates.reduce<Array<{ walletShareId: string; reason: string }>>((acc, result, index) => {
        if (result.status === 'rejected') {
          const rejectedResult = result;
          acc.push({
            walletShareId: resolvedShares[index].walletShareId,
            reason: rejectedResult.reason?.message || String(rejectedResult.reason),
          });
        }
        return acc;
      }, []);

      // Send successful updates to the server
      response = await this.bulkUpdateWalletShareRequest(successfulUpdates);
    } finally {
      session?.destroy();
    }

    // Process accepted special override cases - reshare with spenders
    if (response.acceptedWalletShares && response.acceptedWalletShares.length > 0 && userLoginPassword) {
      // For each accepted wallet share that is a special override case, reshare with spenders
      for (const walletShareId of response.acceptedWalletShares) {
        if (specialOverrideCases.has(walletShareId)) {
          const walletId = specialOverrideCases.get(walletShareId);
          try {
            const reshareResult = await this.reshareWalletWithSpenders(walletId, userLoginPassword, encryptionVersion);
            // Recipient failures are returned, not thrown: keep logging them as before
            for (const { userId, error } of reshareResult.failed) {
              console.error(`Error resharing wallet ${walletId} with spender ${userId}: ${error}`);
            }
          } catch (e) {
            // Log error but continue processing other shares
            console.error(`Error resharing wallet ${walletId} with spenders: ${e?.message}`);
          }
        }
      }
    }

    // Add information about failed updates to the response
    if (failedUpdates.length > 0) {
      response.walletShareUpdateErrors.push(...failedUpdates);
    }

    return response;
  }

  /**
   * Process a wallet share that is being accepted
   * This method handles the different cases for accepting a wallet share:
   * 1. Special override case requiring user keychain and signing
   * 2. Simple case with no keychain to decrypt
   * 3. Standard case requiring decryption and re-encryption
   *
   * @param walletShareId - ID of the wallet share
   * @param walletShare - Wallet share object
   * @param userLoginPassword - User's login password
   * @param newWalletPassphrase - New wallet passphrase
   * @param sharingKeychainPrv - Decrypted sharing keychain private key
   * @returns Array of wallet share update requests
   */
  private async processAcceptShare(
    walletShareId: string,
    walletShare: WalletShare,
    userLoginPassword?: string,
    newWalletPassphrase?: string,
    sharingKeychainPrv?: string,
    encryptionVersion?: EncryptionVersion,
    session?: IEncryptionSession
  ): Promise<BulkUpdateWalletShareOptionsRequest[]> {
    // Special override case: requires user keychain and signing
    if (
      walletShare.keychainOverrideRequired &&
      walletShare.permissions.includes('admin') &&
      walletShare.permissions.includes('spend')
    ) {
      if (!userLoginPassword) {
        throw new Error('userLoginPassword param must be provided to decrypt shared key');
      }

      // Thread the outer session into createUserKeychain so its internal encrypt uses HKDF
      // instead of running another Argon2id under the same password.
      const walletKeychain = await this.baseCoin
        .keychains()
        .createUserKeychain(newWalletPassphrase || userLoginPassword, encryptionVersion, session);
      if (!walletKeychain.encryptedPrv) {
        throw new Error('encryptedPrv was not found on wallet keychain');
      }

      const payload = JSON.stringify({
        tradingAccountId: walletShare.wallet,
        pubkey: walletKeychain.pub,
        timestamp: new Date().toISOString(),
      });

      const prv = await this.bitgo.decrypt({
        password: userLoginPassword,
        input: walletKeychain.encryptedPrv,
      });

      const signature = await this.baseCoin.signMessage({ prv }, payload);

      return [
        {
          walletShareId,
          status: 'accept' as const,
          keyId: walletKeychain.id,
          signature: signature.toString('hex'),
          payload,
        },
      ];
    }

    // Multi-user-key case: requires user to provide their own public key
    if (walletShare.userMultiKeyRotationRequired) {
      const password = newWalletPassphrase || userLoginPassword;
      if (!password) {
        throw new Error('userLoginPassword param must be provided to generate user keychain');
      }

      const walletKeychain = this.baseCoin.keychains().create();
      const encryptedPrv = session
        ? await session.encrypt(walletKeychain.prv)
        : await this.bitgo.encrypt({ password, input: walletKeychain.prv, encryptionVersion });

      return [
        {
          walletShareId,
          status: 'accept' as const,
          encryptedPrv: encryptedPrv,
          pub: walletKeychain.pub,
        },
      ];
    }

    // Return right away if there is no keychain to decrypt
    if (!walletShare.keychain || !walletShare.keychain.encryptedPrv) {
      return [
        {
          walletShareId,
          status: 'accept' as const,
        },
      ];
    }

    // More than viewing was requested, so we need to process the wallet keys using the shared ecdh scheme
    if (!userLoginPassword) {
      throw new Error('userLoginPassword param must be provided to decrypt shared key');
    }
    if (!sharingKeychainPrv) {
      throw new Error('failed to retrieve and decrypt sharing keychain');
    }

    const derivedKey = bip32.fromBase58(sharingKeychainPrv).derivePath(sanitizeLegacyPath(walletShare.keychain.path));

    const sharedSecret = getSharedSecret(derivedKey, Buffer.from(walletShare.keychain.fromPubKey, 'hex')).toString(
      'hex'
    );

    const decryptedPrv = await this.bitgo.decrypt({
      password: sharedSecret,
      input: walletShare.keychain.encryptedPrv,
    });

    // Re-encrypt for the accepter. The per-recipient ECDH decrypt above still runs its own
    // Argon2 when the sender's keychain is v2 (unique password per share, no session possible).
    const encryptedPrv = session
      ? await session.encrypt(decryptedPrv)
      : await this.bitgo.encrypt({
          password: newWalletPassphrase || userLoginPassword,
          input: decryptedPrv,
          encryptionVersion,
        });

    return [
      {
        walletShareId,
        status: 'accept' as const,
        encryptedPrv,
      },
    ];
  }

  /**
   * Get a wallet by its ID
   * @param params
   * @param params.id wallet id
   * @returns {*}
   */
  async getWallet(params: GetWalletOptions = {}): Promise<Wallet> {
    common.validateParams(params, ['id'], []);

    const query: GetWalletOptions = {};
    if (params.allTokens) {
      if (!_.isBoolean(params.allTokens)) {
        throw new Error('invalid allTokens argument, expecting boolean');
      }
      query.allTokens = params.allTokens;
    }

    if (params.includeBalance !== undefined) {
      query.includeBalance = params.includeBalance;
    }

    this.bitgo.setRequestTracer(params.reqId || new RequestTracer());

    const wallet = await this.bitgo
      .get(this.baseCoin.url('/wallet/' + params.id))
      .query(query)
      .result();
    return new Wallet(this.bitgo, this.baseCoin, wallet);
  }

  /**
   * Get a wallet by its address
   * @param params
   * @param params.address wallet address
   * @returns {*}
   */
  async getWalletByAddress(params: GetWalletByAddressOptions = {}): Promise<Wallet> {
    common.validateParams(params, ['address'], []);

    this.bitgo.setRequestTracer(params.reqId || new RequestTracer());

    const wallet = await this.bitgo.get(this.baseCoin.url('/wallet/address/' + params.address)).result();
    return new Wallet(this.bitgo, this.baseCoin, wallet);
  }

  /**
   * For any given supported coin, get total balances for all wallets of that
   * coin type on the account.
   * @param params
   * @returns {*}
   */
  async getTotalBalances(params: Record<string, never> = {}): Promise<any> {
    return await this.bitgo.get(this.baseCoin.url('/wallet/balances')).result();
  }

  /**
   * Generates a TSS wallet using external signer callbacks for key generation.
   * @private
   */
  private async generateMpcWalletWithExternalSigner(
    params: GenerateWalletWithExternalSignerOptions
  ): Promise<WalletWithKeychains> {
    const { label, enterprise, type = 'hot' } = params;

    if (!this.baseCoin.supportsTss()) {
      throw new Error(`coin ${this.baseCoin.getFamily()} does not support TSS at this time`);
    }

    if (!enterprise) {
      throw new Error('enterprise is required for TSS wallet generation with external signer');
    }

    if (
      this.baseCoin.isEVM() &&
      params.walletVersion !== undefined &&
      !(params.walletVersion === 5 || params.walletVersion === 6)
    ) {
      throw new Error('EVM TSS wallets are only supported for wallet version 5 and 6');
    }

    if (type === 'custodial') {
      throw new Error('custodial TSS wallets are not supported for external signer wallet generation');
    }

    if (!_.isUndefined(params.passcodeEncryptionCode)) {
      throw new Error('passcodeEncryptionCode is not supported for TSS external signer wallet generation');
    }

    if (!_.isUndefined(params.webauthnInfo)) {
      throw new Error('webauthnInfo is not supported for TSS external signer wallet generation');
    }

    const passphrasePathParams = ['passphrase', 'userKey', 'backupXpub', 'backupXpubProvider'] as const;
    for (const key of passphrasePathParams) {
      if (!_.isUndefined(params[key])) {
        throw new Error(`${key} cannot be used with TSS external signer wallet generation`);
      }
    }

    const mpcAlgorithm = this.baseCoin.getMPCAlgorithm();
    let walletVersion: number | undefined = params.walletVersion;
    let keychains: KeychainsTriplet | undefined;

    if (mpcAlgorithm === 'ecdsa') {
      if (!params.ecdsaMPCv2Callbacks) {
        throw new Error('ecdsaMPCv2Callbacks is required for ECDSA TSS wallet generation with external signer');
      }
      const tssSettings: TssSettings = await this.bitgo
        .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
        .query({ enterprise })
        .result();
      const multisigTypeVersion =
        tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings?.multiSigTypeVersion;
      walletVersion = this.determineEcdsaMpcWalletVersion(walletVersion, multisigTypeVersion);

      if (walletVersion === 3) {
        throw new Error('ECDSA MPCv1 (wallet version 3) is not supported for external signer wallet generation');
      }

      if (
        (walletVersion === 5 || walletVersion === 6) &&
        !this.baseCoin.getConfig().features.includes(CoinFeature.MPCV2)
      ) {
        throw new Error(`coin ${this.baseCoin.getFamily()} does not support TSS MPCv2 at this time`);
      }

      keychains = await new ECDSAUtils.EcdsaMPCv2Utils(this.bitgo, this.baseCoin).createKeychainsWithExternalSigner({
        enterprise,
        callbacks: params.ecdsaMPCv2Callbacks,
      });
    }

    if (mpcAlgorithm === 'eddsa') {
      if (params.eddsaMPCv2Callbacks && params.eddsaCallbacks) {
        throw new Error(
          'eddsaMPCv2Callbacks and eddsaCallbacks cannot both be provided; use eddsaMPCv2Callbacks for EdDSA MPCv2'
        );
      }
      if (!params.eddsaMPCv2Callbacks && !params.eddsaCallbacks) {
        throw new Error(
          'eddsaCallbacks or eddsaMPCv2Callbacks is required for EdDSA TSS wallet generation with external signer'
        );
      }
      if (params.eddsaMPCv2Callbacks) {
        if (type === 'trading') {
          throw new Error('trading (warm) wallets are not supported for EdDSA MPCv2 external signer wallet generation');
        }
        const tssSettings: TssSettings = await this.bitgo
          .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
          .query({ enterprise })
          .result();
        const walletCreationSettings = tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings;
        const multisigTypeVersion =
          type === 'cold'
            ? walletCreationSettings?.coldMultiSigTypeVersion
            : walletCreationSettings?.multiSigTypeVersion;
        if (multisigTypeVersion !== 'MPCv2') {
          throw new Error(
            `EdDSA MPCv2 external signer wallet generation requires enterprise TSS settings to select MPCv2 for ${this.baseCoin.getFamily()} ${type} wallets`
          );
        }
        keychains = await new EDDSAUtils.EddsaMPCv2Utils(this.bitgo, this.baseCoin).createKeychainsWithExternalSigner({
          enterprise,
          callbacks: params.eddsaMPCv2Callbacks,
        });
      } else if (params.eddsaCallbacks) {
        keychains = await new EDDSAUtils.default(this.bitgo, this.baseCoin).createKeychainsWithExternalSigner({
          enterprise,
          callbacks: params.eddsaCallbacks,
        });
      }
    }

    if (!keychains) {
      throw new Error(`MPC algorithm ${mpcAlgorithm} is not supported for external signer wallet generation`);
    }

    const { userKeychain, backupKeychain, bitgoKeychain } = keychains;
    const walletParams: SupplementGenerateWalletOptions = {
      label,
      m: 2,
      n: 3,
      keys: [userKeychain.id, backupKeychain.id, bitgoKeychain.id],
      type,
      multisigType: 'tss',
      enterprise,
      walletVersion,
    };

    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    const finalWalletParams = await this.baseCoin.supplementGenerateWallet(walletParams, keychains);
    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(finalWalletParams).result();

    return {
      wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      responseType: 'WalletWithKeychains',
    };
  }

  /**
   * Generates a TSS or BLS-DKG Wallet.
   * @param params
   * @private
   */
  private async generateMpcWallet({
    passphrase,
    label,
    multisigType,
    enterprise,
    walletVersion,
    originalPasscodeEncryptionCode,
    webauthnInfo,
    encryptionVersion,
  }: GenerateMpcWalletOptions): Promise<WalletWithKeychains> {
    if (multisigType === 'tss' && this.baseCoin.getMPCAlgorithm() === 'ecdsa') {
      const tssSettings: TssSettings = await this.bitgo
        .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
        .query({ enterprise })
        .result();
      const multisigTypeVersion =
        tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings?.multiSigTypeVersion;
      walletVersion = this.determineEcdsaMpcWalletVersion(walletVersion, multisigTypeVersion);
    }

    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    // Create MPC Keychains
    const keychains = await this.baseCoin.keychains().createMpc({
      multisigType,
      passphrase,
      enterprise,
      originalPasscodeEncryptionCode,
      webauthnInfo,
      encryptionVersion,
    });

    // Create Wallet
    const { userKeychain, backupKeychain, bitgoKeychain } = keychains;
    const walletParams: SupplementGenerateWalletOptions = {
      label,
      m: 2,
      n: 3,
      keys: [userKeychain.id, backupKeychain.id, bitgoKeychain.id],
      type: 'hot',
      multisigType,
      enterprise,
      walletVersion,
    };
    const finalWalletParams = await this.baseCoin.supplementGenerateWallet(walletParams, keychains);
    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(finalWalletParams).result();

    const result: WalletWithKeychains = {
      wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      responseType: 'WalletWithKeychains',
    };

    if (!_.isUndefined(backupKeychain.prv)) {
      result.warning = 'Be sure to backup the backup keychain -- it is not stored anywhere else!';
    }

    return result;
  }

  /**
   * Generates a Self-Managed Cold TSS Wallet.
   * @param params
   * @private
   */
  private async generateSMCMpcWallet({
    label,
    multisigType,
    enterprise,
    walletVersion,
    bitgoKeyId,
    commonKeychain,
    coldDerivationSeed,
  }: GenerateSMCMpcWalletOptions): Promise<WalletWithKeychains> {
    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    let multisigTypeVersion: 'MPCv2' | undefined;
    if (multisigType === 'tss' && this.baseCoin.getMPCAlgorithm() === 'ecdsa') {
      const tssSettings: TssSettings = await this.bitgo
        .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
        .query({ enterprise })
        .result();
      multisigTypeVersion =
        tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings?.coldMultiSigTypeVersion;
      walletVersion = this.determineEcdsaMpcWalletVersion(walletVersion, multisigTypeVersion);
    }

    // Create MPC Keychains
    const bitgoKeychain = await this.baseCoin.keychains().get({ id: bitgoKeyId });

    if (!bitgoKeychain || !bitgoKeychain.commonKeychain) {
      throw new Error('BitGo keychain not found');
    }

    if (bitgoKeychain.source !== 'bitgo') {
      throw new Error('The provided bitgoKeyId is not a BitGo keychain');
    }

    if (bitgoKeychain.commonKeychain !== commonKeychain) {
      throw new Error('The provided Common keychain mismatch with the provided Bitgo key');
    }

    if (!coldDerivationSeed) {
      throw new Error('derivedFromParentWithSeed is required');
    }

    const userKeychainParams: AddKeychainOptions = {
      source: 'user',
      keyType: 'tss',
      commonKeychain: commonKeychain,
      derivedFromParentWithSeed: coldDerivationSeed,
      isMPCv2: multisigTypeVersion === 'MPCv2' ? true : undefined,
    };
    const userKeychain = await this.baseCoin.keychains().add(userKeychainParams);

    const backupKeyChainParams: AddKeychainOptions = {
      source: 'backup',
      keyType: 'tss',
      commonKeychain: commonKeychain,
      derivedFromParentWithSeed: coldDerivationSeed,
      isMPCv2: multisigTypeVersion === 'MPCv2' ? true : undefined,
    };

    const backupKeychain = await this.baseCoin.keychains().add(backupKeyChainParams);

    // Create Wallet
    const keychains = { userKeychain, backupKeychain, bitgoKeychain };
    const walletParams: SupplementGenerateWalletOptions = {
      label,
      m: 2,
      n: 3,
      keys: [userKeychain.id, backupKeychain.id, bitgoKeychain.id],
      type: 'cold',
      multisigType,
      enterprise,
      walletVersion,
    };

    const finalWalletParams = await this.baseCoin.supplementGenerateWallet(walletParams, keychains);
    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(finalWalletParams).result();

    const result: WalletWithKeychains = {
      wallet: new Wallet(this.bitgo, this.baseCoin, newWallet),
      userKeychain,
      backupKeychain,
      bitgoKeychain,
      responseType: 'WalletWithKeychains',
    };

    return result;
  }

  /**
   * Generates a Custodial TSS Wallet.
   * @param params
   * @private
   */
  private async generateCustodialMpcWallet({
    label,
    multisigType,
    isShielded,
    enterprise,
    walletVersion,
  }: GenerateBaseMpcWalletOptions): Promise<WalletWithKeychains> {
    const reqId = new RequestTracer();
    this.bitgo.setRequestTracer(reqId);

    if (multisigType === 'tss' && this.baseCoin.getMPCAlgorithm() === 'ecdsa') {
      const tssSettings: TssSettings = await this.bitgo
        .get(this.bitgo.microservicesUrl('/api/v2/tss/settings'))
        .query({ enterprise })
        .result();
      const multisigTypeVersion =
        tssSettings.coinSettings[this.baseCoin.getFamily()]?.walletCreationSettings?.custodialMultiSigTypeVersion;
      walletVersion = this.determineEcdsaMpcWalletVersion(walletVersion, multisigTypeVersion);
    }

    const finalWalletParams = {
      label,
      multisigType,
      enterprise,
      walletVersion,
      type: 'custodial',
      ...(isShielded && { coinSpecific: { isShielded: true } }),
    };

    // Create Wallet
    const newWallet = await this.bitgo.post(this.baseCoin.url('/wallet/add')).send(finalWalletParams).result();
    const wallet = new Wallet(this.bitgo, this.baseCoin, newWallet);
    const keychains = wallet.keyIds();
    const result: WalletWithKeychains = {
      wallet,
      userKeychain: { id: keychains[0], type: multisigType, source: 'user' },
      backupKeychain: { id: keychains[1], type: multisigType, source: 'backup' },
      bitgoKeychain: { id: keychains[2], type: multisigType, source: 'bitgo' },
      responseType: 'WalletWithKeychains',
    };

    return result;
  }

  private determineEcdsaMpcWalletVersion(walletVersion?: number, multisigTypeVersion?: string): number | undefined {
    if (this.baseCoin.isEVM() && multisigTypeVersion === 'MPCv2') {
      if (!walletVersion || (walletVersion !== 5 && walletVersion !== 6)) {
        return 5;
      }
    }
    return walletVersion;
  }
}
