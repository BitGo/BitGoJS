import { BaseCoin } from '@bitgo/statics';
import { HIGH_ENTROPY_ENCRYPTION_VERSION, Keychain, KeychainsTriplet } from '@bitgo/sdk-core';
import { encrypt } from '@bitgo/sdk-api';
import {
  decodeDerivableEd25519Pub,
  encodeEd25519ChainCode,
  type ExternalBackupEntry,
  type SafeKeycardRootEntry,
} from '@bitgo/sdk-lib-safes';
import * as assert from 'assert';
import {
  GenerateLightningQrDataParams,
  GenerateQrDataParams,
  GenerateSafeQrDataParams,
  KeycardEntity,
  MasterPublicKeyQrDataEntry,
  QrData,
  QrDataEntry,
  SafeKeycardRoots,
  SafeRootKeyType,
  SAFE_ROOT_ORDER,
} from './types';

function getPubFromKey(key: Keychain): string | undefined {
  switch (key.type) {
    case 'blsdkg':
      return key.commonPub;
    case 'tss':
      return key.commonKeychain;
    case 'independent':
      return key.pub;
  }
}

function generateUserQrData(userKeychain: Keychain, userMasterKey?: string): QrDataEntry {
  if (userKeychain.reducedEncryptedPrv) {
    return {
      title: 'A: User Key',
      description: 'This is your private key, encrypted with your wallet password.',
      data: userKeychain.reducedEncryptedPrv,
    };
  }
  if (userKeychain.encryptedPrv) {
    return {
      title: 'A: User Key',
      description: 'This is your private key, encrypted with your wallet password.',
      data: userKeychain.encryptedPrv,
    };
  }

  const pub = getPubFromKey(userKeychain);
  assert.ok(pub);

  return {
    title: 'A: Provided User Key',
    description: 'This is the public key you provided for your wallet.',
    data: pub,
    publicMasterKey: userMasterKey,
  };
}

function generateBackupQrData(
  coin: Readonly<BaseCoin>,
  backupKeychain: Keychain,
  {
    backupKeyProvider,
    backupMasterKey,
  }: {
    backupKeyProvider?: string;
    backupMasterKey?: string;
  } = {}
): QrDataEntry {
  const title = 'B: Backup Key';
  if (backupKeychain.reducedEncryptedPrv) {
    return {
      title,
      description: 'This is your backup private key, encrypted with your wallet password.',
      data: backupKeychain.reducedEncryptedPrv,
    };
  }
  if (backupKeychain.encryptedPrv) {
    return {
      title,
      description: 'This is your backup private key, encrypted with your wallet password.',
      data: backupKeychain.encryptedPrv,
    };
  }

  if (backupKeyProvider === 'BitGo Trust' && backupKeychain.type === 'tss') {
    const keyShares = backupKeychain.keyShares?.filter((keyShare) => keyShare.to === 'backup');
    assert.ok(keyShares?.length === 2);
    return {
      title: 'B: Backup Key Shares',
      description:
        `These are the key shares for ${backupKeyProvider}. If BitGo Inc. goes out of business,\r\n` +
        `contact ${backupKeyProvider} and they will help you recover your funds.`,
      data: JSON.stringify(keyShares),
    };
  }

  const pub = getPubFromKey(backupKeychain);
  assert.ok(pub);

  if (backupKeyProvider) {
    return {
      title: 'B: Backup Key',
      description:
        `This is the public key held at ${backupKeyProvider}, an ${coin.name} recovery service. ` +
        `If you lose\r\nyour key, ${backupKeyProvider} will be able to sign transactions to recover funds.`,
      data: pub,
    };
  }

  return {
    title: 'B: Provided Backup Key',
    description: 'This is the public key you provided for your wallet.',
    data: pub,
    publicMasterKey: backupMasterKey,
  };
}

function generateBitGoQrData(bitgoKeychain: Keychain): QrDataEntry {
  const bitgoData = getPubFromKey(bitgoKeychain);
  assert.ok(bitgoData);

  return {
    title: 'C: BitGo Key',
    description: 'This is the public part of the key held by BitGo.',
    data: bitgoData,
  };
}

function generateUserMasterPublicKeyQRData(publicKey: string): MasterPublicKeyQrDataEntry {
  return {
    title: 'E: Master User Public Key',
    description:
      'This is the public key used to derive the user key for the wallet. This is not stored by BitGo, and may be required for use in recovery scenarios.',
    data: publicKey,
  };
}

async function generatePasscodeQrData(
  passphrase: string,
  passcodeEncryptionCode: string,
  entityNoun: KeycardEntity = 'wallet'
): Promise<QrDataEntry> {
  // Box D uses the fixed version for its generated encryption key.
  const encryptedPasscode = await encrypt(passcodeEncryptionCode, passphrase, {
    encryptionVersion: HIGH_ENTROPY_ENCRYPTION_VERSION,
  });
  const titleNoun = entityNoun === 'safe' ? 'Safe' : 'Wallet';
  return {
    title: `D: Encrypted ${titleNoun} Password`,
    description: `This is the ${entityNoun} password, encrypted client-side with a key held by BitGo.`,
    data: encryptedPasscode,
  };
}

function generateBackupMasterPublicKeyQRData(publicKey: string): MasterPublicKeyQrDataEntry {
  return {
    title: 'F: Master Backup Public Key',
    description:
      'This is the public key used to derive the backup key for the wallet. This is not stored by BitGo, and may be required for use in recovery scenarios.',
    data: publicKey,
  };
}

function buildWalletQrData({
  backupKeychain,
  backupKeyProvider,
  backupMasterKey,
  bitgoKeychain,
  coin,
  userKeychain,
  userMasterKey,
  userMasterPublicKey,
  backupMasterPublicKey,
}: GenerateQrDataParams): QrData {
  return {
    user: generateUserQrData(userKeychain, userMasterKey),
    userMasterPublicKey: userMasterPublicKey ? generateUserMasterPublicKeyQRData(userMasterPublicKey) : undefined,
    backup: generateBackupQrData(coin, backupKeychain, {
      backupKeyProvider,
      backupMasterKey,
    }),
    backupMasterPublicKey: backupMasterPublicKey
      ? generateBackupMasterPublicKeyQRData(backupMasterPublicKey)
      : undefined,
    bitgo: generateBitGoQrData(bitgoKeychain),
  };
}

function buildLightningQrData({ userAuthKeychain }: GenerateLightningQrDataParams): QrData {
  assert.ok(userAuthKeychain.encryptedPrv, 'userAuthKeychain must have an encryptedPrv');

  return {
    user: {
      title: 'A: User Auth Key',
      description:
        'This is your user authentication private key, encrypted with your wallet password.\r\nIt is used to authenticate payment and wallet operations.',
      data: userAuthKeychain.encryptedPrv,
    },
  };
}

export async function generateQrData(params: GenerateQrDataParams): Promise<QrData> {
  const qrData = buildWalletQrData(params);

  if (params.passphrase && params.passcodeEncryptionCode) {
    qrData.passcode = await generatePasscodeQrData(params.passphrase, params.passcodeEncryptionCode);
  }

  return qrData;
}

export async function generateLightningQrData(params: GenerateLightningQrDataParams): Promise<QrData> {
  const qrData = buildLightningQrData(params);

  if (params.passphrase && params.passcodeEncryptionCode) {
    qrData.passcode = await generatePasscodeQrData(params.passphrase, params.passcodeEncryptionCode);
  }

  return qrData;
}

function selectRootPrivateKey(keychain: Keychain, slot: SafeRootKeyType, role: 'user' | 'backup'): string {
  // Prefer the compact MPCv2 reduced envelope; safe MPC envelopes carry the serialized
  // VRF keyshare alongside the reduced signing share. Fall back to encryptedPrv (e.g. multisig roots).
  const data = keychain.reducedEncryptedPrv ?? keychain.encryptedPrv;
  assert.ok(data, `Safe ${role} root ${slot} is missing encrypted private key material`);
  return data;
}

// Box B carries the backup's ed25519 chain code alongside the encrypted seed for slot ④ only —
// the chain code is independent randomness and cannot be recomputed from the seed, unlike the
// slot-① xprv whose chain code rides inside the ciphertext. Every other slot (and boxes A/C
// everywhere) stays a bare string. A slot declared external carries the root public key instead.
function selectBackupRootEntry(
  keychain: Keychain,
  slot: SafeRootKeyType,
  external: boolean,
  backupKeyProvider?: string
): SafeKeycardRootEntry {
  if (external) {
    // The caller (BYOK) or a KRS provider holds the backup private key, so the card carries only the
    // root public key. For slot ④ the pub is already the derivable composite, so the chain code
    // survives. A provider-held root also names the provider and its key id, so recovery can show
    // which key at the provider the card corresponds to. The provider is read from the keychain when
    // WP put it there (regenerated cards) and falls back to the safe-level declaration (cards built
    // straight from the creation triplets).
    assert.ok(keychain.pub, `Safe external backup root ${slot} is missing a public key`);
    assert.ok(!keychain.encryptedPrv, `Safe external backup root ${slot} must not carry an encrypted private key`);
    const provider = keychain.provider ?? backupKeyProvider;
    const entry: ExternalBackupEntry = {
      kind: 'external',
      pub: keychain.pub,
      ...(provider === undefined ? {} : { provider }),
      ...(keychain.keyId === undefined ? {} : { keyId: keychain.keyId }),
    };
    return entry;
  }
  const prv = selectRootPrivateKey(keychain, slot, 'backup');
  if (slot !== 'ed25519Multisig') {
    return prv;
  }
  assert.ok(keychain.pub, `Safe backup root ${slot} is missing a public key`);
  const { chainCode } = decodeDerivableEd25519Pub(keychain.pub);
  return { prv, chainCode: encodeEd25519ChainCode(chainCode) };
}

function selectRootPublicKey(keychain: Keychain, slot: SafeRootKeyType): string {
  const pub = getPubFromKey(keychain);
  assert.ok(pub, `Safe BitGo root ${slot} is missing a public key`);
  return pub;
}

/**
 * Serializes one box's roots into a single JSON object keyed by rootKeyType, e.g.
 * `{"secp256k1Multisig":"<encPrv>","ecdsaMpc":"<reducedEncPrv>",...}`. Only the root slots the
 * safe actually carries are packed, in canonical order, so partial-slot safes render a
 * keycard too. This keeps the safe keycard on the existing 4-box layout — one box (= one
 * QR/data block) per role — with the roots packed into each box's data. `splitKeys` fragments
 * the box if it exceeds the QR threshold, exactly as for a normal wallet keycard. Reversed
 * by {@link parseSafeKeycardBox}.
 */
function buildSafeBoxData(
  roots: Partial<Record<SafeRootKeyType, KeychainsTriplet>>,
  select: (root: KeychainsTriplet, slot: SafeRootKeyType) => SafeKeycardRootEntry
): string {
  const box: SafeKeycardRoots = {} as SafeKeycardRoots;
  for (const slot of SAFE_ROOT_ORDER) {
    const root = roots[slot];
    // A safe need not carry every slot: a root type can be disabled for it (e.g. no ed25519
    // multisig), so absent slots are simply left out of the box rather than failing.
    if (root === undefined) {
      continue;
    }
    box[slot] = select(root, slot);
  }
  return JSON.stringify(box);
}

const SAFE_LOCAL_BACKUP_DESCRIPTION = 'Your root backup keys, encrypted with your safe password.';
const SAFE_EXTERNAL_BACKUP_DESCRIPTION =
  SAFE_LOCAL_BACKUP_DESCRIPTION +
  ' Slots marked external carry only the public key of a backup key you supplied; its private key is not on ' +
  'this card and you must keep it safe.';

// Wallet-platform stores the provider id ('coincover'); printed raw the copy reads "held by coincover".
// Map known ids to the product's own capitalisation, and print an unknown id as given. The QR entry keeps
// the raw id, which is what recovery matches on.
const PROVIDER_DISPLAY_NAMES: Record<string, string> = { coincover: 'CoinCover' };

/**
 * Box B's description is one block of text for the whole box, and a box can hold more than one kind
 * of backup key: a KRS provider (CoinCover) can hold the external multisig slots while another slot
 * present on the same safe still carries its local encrypted backup, because only multisig slots can
 * be declared external. So the provider wording is scoped to the external slots rather than claiming
 * the whole box, and it says how a recovery happens, that the provider onboards the customer before
 * any recovery, and the provider key ids the box entries carry.
 */
function describeSafeBackupBox(
  roots: Partial<Record<SafeRootKeyType, KeychainsTriplet>>,
  externalSlots: Set<SafeRootKeyType>,
  backupKeyProvider?: string
): string {
  const presentSlots = SAFE_ROOT_ORDER.filter((slot) => roots[slot] !== undefined);
  const hasLocalBackup = presentSlots.some((slot) => !externalSlots.has(slot));
  const held: { slot: SafeRootKeyType; provider?: string; keyId?: string }[] = [];
  for (const slot of presentSlots) {
    const root = roots[slot];
    if (root === undefined || !externalSlots.has(slot)) {
      continue;
    }
    held.push({
      slot,
      provider: root.backupKeychain.provider ?? backupKeyProvider,
      keyId: root.backupKeychain.keyId,
    });
  }
  const providers = [...new Set(held.map((entry) => entry.provider).filter((p): p is string => p !== undefined))];
  if (providers.length === 0) {
    return externalSlots.size === 0 ? SAFE_LOCAL_BACKUP_DESCRIPTION : SAFE_EXTERNAL_BACKUP_DESCRIPTION;
  }
  const provider = providers.map((name) => PROVIDER_DISPLAY_NAMES[name.toLowerCase()] ?? name).join(' and ');
  const keyIds = held.filter((entry) => entry.keyId !== undefined).map((entry) => `${entry.slot} ${entry.keyId}`);
  const subject = hasLocalBackup
    ? `The backup roots for the slots marked external are held by ${provider}`
    : `The backup keys for this Safe are held by ${provider}`;
  // Only CoinCover's recovery flow is known: approval in CoinCover Control, and onboarding by email
  // after issuance (guide v1.1, sections 3 and 8). Any other provider gets only the parts that hold
  // for every KRS, so the card never prints one provider's process as if it were another's.
  const recoveryCopy = providers.every((name) => name.toLowerCase() === 'coincover')
    ? ` Neither BitGo nor you hold those private keys: recovery means ${provider} signs a recovery ` +
      `transaction, one transaction at a time. To recover, take the half-signed recovery transaction from ` +
      `BitGo's recovery tool to ${provider} Control, where ${provider} verifies you, applies your approval ` +
      `policy and returns the transaction with its signature. ${provider} will contact you by email to ` +
      `complete onboarding, and you must finish it before you can recover.`
    : ` Neither BitGo nor you hold those private keys: recovery means ${provider} signs a recovery ` +
      `transaction, one transaction at a time. Build the recovery transaction with BitGo's recovery tool ` +
      `and follow ${provider}'s recovery process.`;
  const providerCopy =
    `${subject}, a key recovery service.${recoveryCopy}` +
    (keyIds.length > 0 ? ` ${provider} key ids: ${keyIds.join(', ')}.` : '');
  // The local backup keys are printed in this same box, so the local sentence stays when any are present.
  // drawKeycard wraps the whole description to the text column, so no line breaks are added here.
  return hasLocalBackup ? `${SAFE_LOCAL_BACKUP_DESCRIPTION} ${providerCopy}` : providerCopy;
}

/**
 * Builds safe keycard QR data in the existing wallet {@link QrData} shape: boxes A (user),
 * B (backup), C (BitGo), D (passcode). Each of A/B/C carries a JSON object of the safe's
 * root slots, so the safe renders and parses through the same {@link drawKeycard} path as
 * a wallet. Requires at least one root triplet.
 */
export async function generateSafeQrData(params: GenerateSafeQrDataParams): Promise<QrData> {
  const { roots } = params;
  const externalBackupSlots = new Set<SafeRootKeyType>(params.externalBackupSlots ?? []);
  // Count present slots, not keys: `{ ecdsaMpc: undefined }` would otherwise print a keycard
  // whose A/B/C boxes are all `{}`, which parseSafeKeycardBox later rejects.
  if (SAFE_ROOT_ORDER.every((slot) => roots[slot] === undefined)) {
    throw new Error('safe keycard requires at least one root triplet');
  }
  const qrData: QrData = {
    user: {
      title: 'A: User Key',
      description: 'Your root private keys, encrypted with your safe password.',
      data: buildSafeBoxData(roots, (root, slot) => selectRootPrivateKey(root.userKeychain, slot, 'user')),
    },
    backup: {
      title: 'B: Backup Key',
      description: describeSafeBackupBox(roots, externalBackupSlots, params.backupKeyProvider),
      data: buildSafeBoxData(roots, (root, slot) =>
        selectBackupRootEntry(root.backupKeychain, slot, externalBackupSlots.has(slot), params.backupKeyProvider)
      ),
    },
    bitgo: {
      title: 'C: BitGo Key',
      description: 'The public parts of the root keys held by BitGo.',
      data: buildSafeBoxData(roots, (root, slot) => selectRootPublicKey(root.bitgoKeychain, slot)),
    },
  };

  if (params.passphrase && params.passcodeEncryptionCode) {
    qrData.passcode = await generatePasscodeQrData(params.passphrase, params.passcodeEncryptionCode, 'safe');
  }

  return qrData;
}
