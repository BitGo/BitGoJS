/**
 * @prettier
 *
 * @experimental The safe client surface is experimental and may change (including breaking
 * changes) before the public release.
 */
import * as t from 'io-ts';
import { bip32 } from '@bitgo/utxo-lib';
import { FreezeSafeBody, SafeData, SafeShareData, SafeShareState, type RootKeyType } from '@bitgo/public-types';
import { IBaseCoin } from '../baseCoin';
import { BitGoBase } from '../bitgoBase';
import { ApiResponseError, IncorrectPasswordError } from '../errors';
import { Environments } from '../environments';
import { decryptKeychainPrivateKey, type IKeychains, type Keychain } from '../keychain';
import { ECDSAUtils, parseSafeMpcKeyEnvelopes, EDDSAUtils } from '../utils';
import { boundedInt, decodeWithCodec } from '../utils/codecs';
import { postWithCodec } from '../utils/postWithCodec';
import { Wallet } from '../wallet';
import { InvalidRootKeychainSourceError } from '../wallet/safeKeychain';
import { base64UrlToBuffer, deriveEnterpriseSalt, derivePassword, toBase64Url } from '../webauthn';
import {
  AcceptSafeShareOptions,
  AddSafeMemberOptions,
  AddSafeWalletMemberOptions,
  CreateSafeWalletOptions,
  ISafe,
  RegisterSafePasskeyOptions,
  RegisterSafePasskeyResponse,
  RemoveSafePasskeyOptions,
  UpdateSafeOptions,
  WalletShareData,
} from './iSafe';
import { coinForRoot, SAFE_ROOT_SLOTS } from './rootCoin';
import {
  RequestKeycardAccessConflictCodec,
  RequestKeycardAccessResponseCodec,
  SafeKeycardMaterialCodec,
  type ClaimedKeychain,
  type RequestKeycardAccessResult,
  type SafeKeycardMaterial,
  type SafeKeychainRoots,
} from './keycard';
import {
  buildSafeBip44Path,
  deriveAndSelfCheckSafeChildHardened,
  deriveSafeChildEd25519Hardened,
  deriveSoftPathRelative,
  DerivedFromParentWithHardenedPath,
  getEd25519MultisigCoinEncoders,
  getSafeBip44CoinType,
  onchainSlotForCoin,
  toSoftTwinPath,
  tssSlotForCoin,
} from '@bitgo/sdk-lib-safes';
import { verifyCoinCoverSafeRootProof } from './coincoverRootProof';
import { softDeriveChildPubEd25519AtPath } from './derivableEd25519Pub';

const SafeRootKeySlot = t.keyof({
  secp256k1Multisig: null,
  ecdsaMpc: null,
  eddsaMpc: null,
  ed25519Multisig: null,
});

const GetDerivationIndexResponse = t.type({
  slot: SafeRootKeySlot,
  coinType: boundedInt(0, 0x7fffffff, 'coinType'),
  account: boundedInt(0, 0x7fffffff, 'account'),
});

const CreateWalletInSafeBody = t.union([
  t.strict({
    coin: t.string,
    label: t.string,
    type: t.literal('hot'),
    multisigType: t.literal('onchain'),
    keys: t.tuple([t.string]),
  }),
  // TSS mint uses ordered user, backup, and BitGo child documents.
  t.strict({
    coin: t.string,
    label: t.string,
    type: t.literal('hot'),
    multisigType: t.literal('tss'),
    keys: t.tuple([t.string, t.string, t.string]),
  }),
]);

const PasskeyEntryCodec = t.type({
  keyId: t.string,
  encryptedPrv: t.string,
});

const RegisterSafePasskeyBody = t.type({
  otpDeviceId: t.string,
  prfSalt: t.string,
  entries: t.array(PasskeyEntryCodec),
});

const RegisterSafePasskeyResponseCodec = t.type({
  otpDeviceId: t.string,
  updatedKeys: t.array(t.string),
});

function rootIdFromSafe(safe: SafeData, slot: RootKeyType, position: 0 | 1 | 2): string | undefined {
  const triplet = safe.rootKeys?.hot?.[slot];
  if (!triplet || triplet.length !== 3) {
    return undefined;
  }
  const rootId = triplet[position];
  return rootId.length > 0 ? rootId : undefined;
}

/**
 * @experimental
 */
export class Safe implements ISafe {
  private readonly bitgo: BitGoBase;
  public readonly _safe: SafeData;

  constructor(bitgo: BitGoBase, safeData: SafeData) {
    this.bitgo = bitgo;
    this._safe = safeData;
  }

  id(): string {
    return this._safe.id;
  }

  enterpriseId(): string {
    return this._safe.enterpriseId;
  }

  label(): string {
    return this._safe.label;
  }

  status(): SafeData['status'] {
    return this._safe.status;
  }

  /**
   * Enterprise-scoped v2 URL for this safe, e.g. /api/v2/enterprise/:eId/safes/:safeId
   * @param extra
   */
  url(extra = ''): string {
    return this.bitgo.url(`/enterprise/${this.enterpriseId()}/safes/${this.id()}${extra}`, 2);
  }

  /**
   * Mint a child wallet: peek the next account for (slot, coinType), derive the child keys at
   * `m/44'/<coinType>'/<slot>'/<account>'`, register them, then mint.
   *
   * `onchain`: hardened-derive the user child at that path, register it public-only; backup
   * and BitGo children are soft-derived on the server at its soft twin.
   *
   * `tss`: decrypt the user root blob, run the user/BitGo hard-derive ceremony at that path,
   * register the ordered child documents, then mint.
   */
  async createWallet(params: CreateSafeWalletOptions): Promise<Wallet> {
    if (params.passphrase.length === 0) {
      throw new Error('passphrase is required to mint a safe wallet');
    }
    if (params.type !== undefined && params.type !== 'hot') {
      throw new Error('Safe wallets are hot-only in v1');
    }
    const multisigType = params.multisigType ?? 'onchain';
    const isTss = multisigType === 'tss';

    const coin = this.bitgo.coin(params.coin);
    const slot = isTss ? tssSlotForCoin(coin.getChain()) : onchainSlotForCoin(coin.getChain());

    const indexResponse = await this.bitgo
      .get(this.url('/derivation-index'))
      .query({ slot, coin: params.coin })
      .result();
    const peeked = decodeWithCodec(GetDerivationIndexResponse, indexResponse, 'GetDerivationIndexResponse');
    if (peeked.slot !== slot) {
      throw new Error(`derivation-index returned slot '${peeked.slot}', expected '${slot}'`);
    }
    // A statics version skew between SDK and server would put the child on another coin's tree.
    const expectedCoinType = getSafeBip44CoinType(coin.getChain());
    if (peeked.coinType !== expectedCoinType) {
      throw new Error(`derivation-index returned coinType ${peeked.coinType}, expected ${expectedCoinType}`);
    }
    const path = buildSafeBip44Path(peeked.coinType, slot, peeked.account);

    const safeData = rootIdFromSafe(this._safe, slot, 0) !== undefined ? this._safe : await this.fetchSafeData();
    const userRootId = rootIdFromSafe(safeData, slot, 0);
    if (userRootId === undefined) {
      throw new Error(`Safe ${this.id()} is missing rootKeys.hot.${slot}`);
    }

    if (isTss) {
      const backupRootId = rootIdFromSafe(safeData, slot, 1);
      const bitgoRootId = rootIdFromSafe(safeData, slot, 2);
      if (backupRootId === undefined) {
        throw new Error(`Safe ${this.id()} is missing rootKeys.hot.${slot} backup key`);
      }
      if (bitgoRootId === undefined) {
        throw new Error(`Safe ${this.id()} is missing rootKeys.hot.${slot} bitgo key`);
      }
      return this.createTssWalletInSafe(coin, slot, userRootId, backupRootId, bitgoRootId, path, params);
    }

    const keychains = coin.keychains();
    const rootKeychain = await keychains.get({ id: userRootId });
    if (rootKeychain.source !== 'user') {
      throw new InvalidRootKeychainSourceError(rootKeychain.id, rootKeychain.source);
    }
    const rootPrv = await decryptKeychainPrivateKey(this.bitgo, rootKeychain, params.passphrase);
    if (!rootPrv) {
      throw new IncorrectPasswordError();
    }

    const derived =
      slot === 'ed25519Multisig'
        ? deriveSafeChildEd25519Hardened(rootPrv, path)
        : deriveAndSelfCheckSafeChildHardened(rootPrv, path);

    const child = await keychains.add({
      pub: derived.pub,
      source: 'user',
      keyType: 'independent',
      parent: userRootId,
      safeId: this.id(),
      derivedFromParentWithPath: derived.derivationPath,
    });
    const childId = child.id;
    if (childId.length === 0) {
      throw new Error('safe child key registration returned an empty id');
    }
    const keys: [string] = [childId];

    const response = await postWithCodec(this.bitgo, this.url('/wallets'), CreateWalletInSafeBody, {
      coin: params.coin,
      label: params.label,
      type: 'hot',
      multisigType,
      keys,
    }).result();

    // CoinCover holds some safes' backup roots. Re-verify the root's issuance proof and the backup
    // child the server derived from it before handing back a wallet that would sign with it. One
    // root fetch is the only extra cost for non-CoinCover safes.
    if (slot === 'secp256k1Multisig' || slot === 'ed25519Multisig') {
      const backupRootId = rootIdFromSafe(safeData, slot, 1);
      if (backupRootId !== undefined) {
        const backupRoot = await keychains.get({ id: backupRootId });
        if (backupRoot.provider === 'coincover') {
          const walletKeys =
            typeof response === 'object' && response !== null && 'keys' in response ? response.keys : undefined;
          await this.assertCoinCoverBackupChild({ keychains, coin, slot, backupRoot, walletKeys, path });
        }
      }
    }
    return new Wallet(this.bitgo, coin, response);
  }

  /**
   * Re-verify a CoinCover-backed safe's backup root and prove the minted backup child is its soft
   * derivation at `path` (the user child is hardened; co-signers derive at the soft twin). Throws
   * before any wallet is returned when either check fails.
   */
  private async assertCoinCoverBackupChild(params: {
    keychains: IKeychains;
    coin: IBaseCoin;
    slot: 'secp256k1Multisig' | 'ed25519Multisig';
    backupRoot: Keychain;
    walletKeys: unknown;
    path: DerivedFromParentWithHardenedPath;
  }): Promise<void> {
    const { keychains, coin, slot, backupRoot, walletKeys, path } = params;
    const { pub, keyId, signedPayload, signature } = backupRoot;
    if (pub === undefined || keyId === undefined || signedPayload === undefined || signature === undefined) {
      throw new Error(`CoinCover backup root for ${slot} is missing its issuance proof; refusing to return the wallet`);
    }
    await verifyCoinCoverSafeRootProof({
      pub,
      slot,
      keyId,
      signedPayload,
      signature,
      enterpriseId: this.enterpriseId(),
      safeId: this.id(),
      attestationPublicKeys: Environments[this.bitgo.getEnv()].coinCoverAttestationPublicKeys,
    });

    const keyIds: unknown[] = Array.isArray(walletKeys) ? walletKeys : [];
    if (keyIds.length !== 3) {
      throw new Error(`minted ${slot} wallet did not return its [user, backup, bitgo] key ids`);
    }
    const backupChildId = keyIds[1];
    if (typeof backupChildId !== 'string') {
      throw new Error(`minted ${slot} wallet did not return a backup child key id`);
    }
    const backupChild = await keychains.get({ id: backupChildId });
    if (backupChild.pub === undefined) {
      throw new Error(`minted ${slot} wallet backup child ${backupChildId} has no pub`);
    }

    const softPath = toSoftTwinPath(path);
    let derivedPub: string;
    let mintedPub: string;
    if (slot === 'secp256k1Multisig') {
      derivedPub = deriveSoftPathRelative(bip32.fromBase58(pub), softPath).publicKey.toString('hex');
      mintedPub = bip32.fromBase58(backupChild.pub).publicKey.toString('hex');
    } else {
      const encoders = getEd25519MultisigCoinEncoders(coin.getChain());
      if (encoders === undefined) {
        throw new Error(
          `cannot verify the CoinCover backup child for ${slot}: coin '${coin.getChain()}' has no ed25519 multisig encoders`
        );
      }
      derivedPub = encoders.encodePub(await softDeriveChildPubEd25519AtPath(pub, softPath));
      mintedPub = backupChild.pub;
    }
    if (derivedPub !== mintedPub) {
      throw new Error(
        `Safe wallet minted for ${slot} at ${path}: the backup child does not derive from the CoinCover backup root`
      );
    }
  }

  /**
   * TSS wallet mint: decrypt the user root blob, run the user/BitGo hard-derive
   * ceremony, register the ordered child documents, then mint.
   */
  private async createTssWalletInSafe(
    coin: IBaseCoin,
    slot: RootKeyType,
    userRootId: string,
    backupRootId: string,
    bitgoRootId: string,
    path: DerivedFromParentWithHardenedPath,
    params: CreateSafeWalletOptions
  ): Promise<Wallet> {
    if (slot !== 'ecdsaMpc' && slot !== 'eddsaMpc') {
      throw new Error(`Expected an MPC safe root slot, got '${slot}'`);
    }

    const keychains = coin.keychains();
    const userRootKeychain = await keychains.get({ id: userRootId });
    if (userRootKeychain.source !== 'user') {
      throw new InvalidRootKeychainSourceError(userRootKeychain.id, userRootKeychain.source);
    }

    const userRootPrv = await decryptKeychainPrivateKey(this.bitgo, userRootKeychain, params.passphrase);
    if (!userRootPrv) {
      throw new IncorrectPasswordError();
    }
    const userRootMaterial = parseSafeMpcKeyEnvelopes(userRootPrv);

    const tssUtils =
      slot === 'eddsaMpc'
        ? new EDDSAUtils.EddsaVrfMPCv2Utils(this.bitgo, coin)
        : new ECDSAUtils.EcdsaVrfMPCv2Utils(this.bitgo, coin);
    const { userKeychain, backupKeychain, bitgoKeychain } = await tssUtils.createSafeChildKeychains({
      passphrase: params.passphrase,
      enterprise: this.enterpriseId(),
      safeId: this.id(),
      parentKeyId: bitgoRootId,
      path,
      userRootKeyId: userRootId,
      backupRootKeyId: backupRootId,
      userRootKeyShare: userRootMaterial.signing,
      userRootVrfKeyShare: userRootMaterial.vrf,
    });
    if (userKeychain.id.length === 0 || backupKeychain.id.length === 0 || bitgoKeychain.id.length === 0) {
      throw new Error('safe child key registration returned an empty id');
    }
    const keys: [string, string, string] = [userKeychain.id, backupKeychain.id, bitgoKeychain.id];

    const response = await postWithCodec(this.bitgo, this.url('/wallets'), CreateWalletInSafeBody, {
      coin: params.coin,
      label: params.label,
      type: 'hot',
      multisigType: 'tss',
      keys,
    }).result();
    return new Wallet(this.bitgo, coin, response);
  }

  private async fetchSafeData(): Promise<SafeData> {
    const response = await this.bitgo.get(this.url()).result();
    return decodeWithCodec(SafeData, response, 'SafeData');
  }

  /**
   * Add a member to the whole safe (view/admin/spend). Spend opens a key share.
   */
  async addMember(params: AddSafeMemberOptions): Promise<SafeData> {
    throw new Error('Safe.addMember is not yet implemented');
  }

  /**
   * Share ONE safe wallet with a non-member via the existing wallet-share handshake.
   */
  async addMemberToWallet(params: AddSafeWalletMemberOptions): Promise<WalletShareData> {
    throw new Error('Safe.addMemberToWallet is not yet implemented');
  }

  /**
   * List the safe key shares visible to the caller.
   */
  async listShares(params: { state?: SafeShareState } = {}): Promise<SafeShareData[]> {
    throw new Error('Safe.listShares is not yet implemented');
  }

  /**
   * Accept a safe key share addressed to the caller.
   */
  async acceptShare(params: AcceptSafeShareOptions): Promise<SafeShareData> {
    throw new Error('Safe.acceptShare is not yet implemented');
  }

  /**
   * Update the safe label.
   */
  async update(params: UpdateSafeOptions): Promise<SafeData> {
    const response = await this.bitgo.put(this.url()).send({ label: params.label }).result();
    return decodeWithCodec(SafeData, response, 'SafeData');
  }

  /**
   * Freeze the safe — blocks withdrawals on all safe wallets. Safe stays 'active'.
   * @param params
   */
  async freeze(params: FreezeSafeBody = {}): Promise<SafeData> {
    const response = await postWithCodec(this.bitgo, this.url('/freeze'), FreezeSafeBody, params).result();
    return decodeWithCodec(SafeData, response, 'SafeData');
  }

  /**
   * Archive the safe. Requires every safe wallet to already be archived; also the abandonment
   * path for a stuck 'initializing' safe.
   */
  async archive(): Promise<SafeData> {
    const response = await this.bitgo.post(this.url('/archive')).send().result();
    return decodeWithCodec(SafeData, response, 'SafeData');
  }

  /**
   * Register a PRF passkey on every user root of the safe.
   *
   * For each user root (position 0 of each populated slot), decrypt the root with the Safe
   * password, then re-encrypt it under the PRF-derived password (bound to the enterprise via
   * AES-GCM AAD). One PRF assertion serves the whole safe; the write set is the user roots only
   * — backup and BitGo roots are never wrapped.
   */
  async registerPasskey(params: RegisterSafePasskeyOptions): Promise<RegisterSafePasskeyResponse> {
    const { device, safePassphrase, provider, encryptionVersion } = params;

    if (!device.id) {
      throw new Error('device.id is required to register a passkey on the safe');
    }
    if (!device.prfSalt) {
      throw new Error('PRF extension not supported by this device. Please use a different passkey.');
    }
    const enterpriseId = this.enterpriseId();
    const prfSalt = deriveEnterpriseSalt(device.prfSalt, enterpriseId);

    const entries: { keyId: string; encryptedPrv: string }[] = [];
    for (const slot of SAFE_ROOT_SLOTS) {
      const userRootId = rootIdFromSafe(this._safe, slot, 0);
      if (userRootId === undefined) {
        continue;
      }
      const keychain = await coinForRoot(this.bitgo, slot).keychains().get({ id: userRootId });
      if (keychain.source !== 'user') {
        throw new InvalidRootKeychainSourceError(keychain.id, keychain.source);
      }
      const rootPrv = await decryptKeychainPrivateKey(this.bitgo, keychain, safePassphrase);
      if (!rootPrv) {
        throw new IncorrectPasswordError();
      }
      entries.push({ keyId: userRootId, encryptedPrv: rootPrv });
    }

    if (entries.length === 0) {
      throw new Error(`Safe ${this.id()} has no user roots to attach a passkey to`);
    }

    const nodeBuf = base64UrlToBuffer(device.credentialId);
    const credentialIdBuffer = nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
    const authResult = await provider.get({
      publicKey: {
        allowCredentials: [{ type: 'public-key', id: credentialIdBuffer }],
      } as PublicKeyCredentialRequestOptions,
      evalByCredential: { [device.credentialId]: prfSalt },
    });
    if (!authResult.prfResult) {
      throw new Error('PRF assertion did not return a result.');
    }
    if (toBase64Url(authResult.credentialId) !== toBase64Url(device.credentialId)) {
      throw new Error('PRF assertion returned an unexpected credential.');
    }
    const prfPassword = derivePassword(authResult.prfResult);

    const wrappedEntries = await Promise.all(
      entries.map(async ({ keyId, encryptedPrv }) => ({
        keyId,
        encryptedPrv: await this.bitgo.encrypt({
          password: prfPassword,
          input: encryptedPrv,
          encryptionVersion,
          adata: enterpriseId,
        }),
      }))
    );

    const response = await postWithCodec(this.bitgo, this.url('/passkeys'), RegisterSafePasskeyBody, {
      otpDeviceId: device.id,
      prfSalt,
      entries: wrappedEntries,
    }).result();
    return decodeWithCodec(RegisterSafePasskeyResponseCodec, response, 'RegisterSafePasskeyResponse');
  }

  /**
   * Remove a PRF passkey from every user root of the safe.
   *
   * The Safe password is verified client-side (decrypt one user root) before the server is
   * called; the server enforces owner authorization and performs the idempotent per-root `$pull`.
   */
  async removePasskey(params: RemoveSafePasskeyOptions): Promise<void> {
    const { device, safePassphrase } = params;
    if (!device.id) {
      throw new Error('device.id is required to remove a passkey from the safe');
    }

    const userRoots = SAFE_ROOT_SLOTS.flatMap((slot) => {
      const userRootId = rootIdFromSafe(this._safe, slot, 0);
      return userRootId === undefined ? [] : [{ slot, userRootId }];
    });
    if (userRoots.length === 0) {
      throw new Error(`Safe ${this.id()} has no user roots to remove a passkey from`);
    }

    let verified = false;
    for (const { slot, userRootId } of userRoots) {
      const keychain = await coinForRoot(this.bitgo, slot).keychains().get({ id: userRootId });
      const decrypted = await decryptKeychainPrivateKey(this.bitgo, keychain, safePassphrase);
      if (decrypted) {
        verified = true;
        break;
      }
    }
    if (!verified) {
      throw new IncorrectPasswordError();
    }

    await this.bitgo.del(this.url(`/passkeys/${device.id}`)).result();
  }

  toJSON(): SafeData {
    return this._safe;
  }

  /**
   * Request keycard regeneration access for this safe (WCN-3921 route contract): returns the
   * granted access window (200), the pending approval the request created when another
   * enterprise admin must approve (202), or `{ pendingApprovalId }` when an earlier request is
   * still pending (409). Gated server-side by the `wp_safe_keycard_access` flag.
   *
   * Requires a login (short-lived) session that has been unlocked with OTP, and the caller must
   * be the safe owner: access tokens are rejected. A flag-off or unknown safe is 404, a frozen
   * safe 403, an initializing safe 409; those errors are thrown.
   * @experimental
   */
  async requestKeycardAccess(): Promise<RequestKeycardAccessResult> {
    let response: unknown;
    try {
      response = await this.bitgo.post(this.url('/keycard/request')).send().result();
    } catch (e) {
      // 409 `{ pendingApproval: '<id>' }`: an earlier request is still awaiting approval. That is
      // a state, not a failure. Any other 409 (e.g. SafeNotActive) is an ApiError body and throws.
      if (e instanceof ApiResponseError && e.status === 409 && RequestKeycardAccessConflictCodec.is(e.result)) {
        return { pendingApprovalId: e.result.pendingApproval };
      }
      throw e;
    }
    return decodeWithCodec(RequestKeycardAccessResponseCodec, response, 'RequestKeycardAccessResponse');
  }

  /**
   * Claim the safe's keycard material (root triplets + optional passcode encryption code)
   * once keycard access has been granted. Each claimed `{ user, backup, bitgo }` triplet is
   * mapped to the `KeychainsTriplet` shape `buildSafeKeycardRoots` and `generateSafeQrData`
   * consume. Each key is decoded against WP's root-key projection (id, type, source, and optional
   * pub / commonKeychain / encryptedPrv, plus `provider` and `keyId` for a backup root a KRS
   * provider holds), so a changed response shape fails here, not deep in keycard building.
   *
   * Same session requirements as {@link requestKeycardAccess}. The first claim starts a 15-minute
   * re-claim window; outside it (or with no grant) WP answers 409 `SafeKeycardAccessNotGranted`.
   * @experimental
   */
  async claimKeycardMaterial(): Promise<SafeKeycardMaterial> {
    const response = await this.bitgo.post(this.url('/keycard')).send().result();
    const decoded = decodeWithCodec(SafeKeycardMaterialCodec, response, 'SafeKeycardMaterial');

    // WP may serialize an absent provider/keyId as null; the KeychainsTriplet shape wants them absent.
    const normalizeKeychain = (keychain: ClaimedKeychain): Keychain => {
      const { provider, keyId, ...rest } = keychain;
      return { ...rest, ...(provider ? { provider } : {}), ...(keyId ? { keyId } : {}) };
    };

    const roots: SafeKeychainRoots = {};
    for (const [slot, triplet] of Object.entries(decoded.roots)) {
      if (!SAFE_ROOT_SLOTS.includes(slot as RootKeyType)) {
        throw new Error(`SafeKeycardMaterial: unknown root slot ${slot}`);
      }
      // Each key was decoded (and stripped) against WP's root-key projection, so it is a Keychain.
      roots[slot as RootKeyType] = {
        userKeychain: normalizeKeychain(triplet.user),
        backupKeychain: normalizeKeychain(triplet.backup),
        bitgoKeychain: normalizeKeychain(triplet.bitgo),
      };
    }
    if (Object.keys(roots).length === 0) {
      throw new Error('claim returned no root material');
    }
    return { roots, passcodeEncryptionCode: decoded.passcodeEncryptionCode ?? undefined };
  }
}
