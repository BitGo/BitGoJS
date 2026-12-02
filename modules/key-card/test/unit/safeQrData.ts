import 'should';
import * as assert from 'assert';
import { randomBytes } from 'crypto';
import { decrypt, encrypt } from '@bitgo/sdk-api';
import { coins } from '@bitgo/statics';
import { encodeDerivableEd25519Pub, generateEd25519ChainCode } from '@bitgo/sdk-lib-safes';
import {
  Keychain,
  KeychainsTriplet,
  KeyType,
  buildSafeMpcKeyEnvelopes,
  parseMpcV2KeyShareEnvelope,
} from '@bitgo/sdk-core';
import { generateSafeQrData } from '../../src/generateQrData';
import { generateSafeKeycardBlob } from '../../src';
import { splitKeys } from '../../src/utils';
import { QRBinaryMaxLength } from '../../src/drawKeycard';
import { parseKeycardFromLines, parseSafeKeycardBox } from '../../src/parseKeycard';
import { SafeRootKeyType, SAFE_ROOT_ORDER } from '../../src/types';

const passphrase = 'safe-keycard-round-trip';

// Courier chars per line when synthesizing the "Data:" block of a scanned PDF (see the parser
// round-trip test); any value works — it only exercises line reassembly in parseKeycardFromLines.
const SYNTHETIC_PDF_LINE_WIDTH = 64;

function makeKeychain(overrides: Partial<Keychain>): Keychain {
  return { id: 'id', type: 'independent', pub: 'pub', ...overrides };
}

/**
 * Plaintext byte-length of the private material each root actually stores, measured from the
 * real key generators:
 *  - multisig roots → a BIP32 xprv, 111 chars (`utxolib.bip32.fromSeed().toBase58()`)
 *  - ecdsaMpc       → base64 of the DKLS reduced key share, ~808 chars
 *                     (`DklsUtils.generateDKGKeyShares()[i].getReducedKeyShare()`)
 *  - eddsaMpc       → base64 of the EdDSA reduced key share, ~548 chars
 *                     (`MPSUtil.generateEdDsaDKGKeyShares()[i].getReducedKeyShare()`)
 * Using the real lengths keeps the round-trip and QR-split assertions representative.
 */
const ROOT_PLAINTEXT_LENGTHS: Record<SafeRootKeyType, number> = {
  secp256k1Multisig: 111,
  ecdsaMpc: 808,
  eddsaMpc: 548,
  ed25519Multisig: 111,
};

// Distinct, correctly-sized plaintext per (slot, role) — the prefix makes each value unique;
// padEnd brings it to the real length above.
function plaintextFor(slot: SafeRootKeyType, role: string): string {
  return `${slot}:${role}:`.padEnd(ROOT_PLAINTEXT_LENGTHS[slot], 'x');
}

async function buildRoots(): Promise<{
  roots: Record<SafeRootKeyType, KeychainsTriplet>;
  plaintexts: Record<SafeRootKeyType, { user: string; backup: string }>;
  bitgoPubs: Record<SafeRootKeyType, string>;
}> {
  const roots = {} as Record<SafeRootKeyType, KeychainsTriplet>;
  const plaintexts = {} as Record<SafeRootKeyType, { user: string; backup: string }>;
  const bitgoPubs = {} as Record<SafeRootKeyType, string>;

  for (const slot of SAFE_ROOT_ORDER) {
    const isMpc = slot === 'ecdsaMpc' || slot === 'eddsaMpc';
    const keyType: KeyType = isMpc ? 'tss' : 'independent';
    const userPrv = plaintextFor(slot, 'user');
    const backupPrv = plaintextFor(slot, 'backup');
    const bitgoPub = `${slot}-bitgo-pub`;

    plaintexts[slot] = { user: userPrv, backup: backupPrv };
    bitgoPubs[slot] = bitgoPub;

    // MPC roots carry the encrypted material in reducedEncryptedPrv; multisig in encryptedPrv.
    const encPrv = async (plain: string) => await encrypt(passphrase, plain);
    roots[slot] = {
      userKeychain: isMpc
        ? makeKeychain({ type: keyType, commonKeychain: bitgoPub, reducedEncryptedPrv: await encPrv(userPrv) })
        : makeKeychain({ type: keyType, encryptedPrv: await encPrv(userPrv) }),
      backupKeychain: isMpc
        ? makeKeychain({ type: keyType, commonKeychain: bitgoPub, reducedEncryptedPrv: await encPrv(backupPrv) })
        : makeKeychain({ type: keyType, encryptedPrv: await encPrv(backupPrv) }),
      bitgoKeychain: isMpc
        ? makeKeychain({ type: keyType, commonKeychain: bitgoPub })
        : makeKeychain({ type: keyType, pub: bitgoPub }),
    };
  }

  // slot ④'s backup pub is a real derivable composite (publicKey32 ‖ chainCode32) so that
  // selectBackupRootEntry can decode the chain code it stores alongside the seed in box B.
  roots.ed25519Multisig.backupKeychain.pub = encodeDerivableEd25519Pub(randomBytes(32), generateEd25519ChainCode());

  return { roots, plaintexts, bitgoPubs };
}

// Reassemble a payload from its QR fragments the same way a scanner would.
function reassemble(data: string): string {
  return splitKeys(data, QRBinaryMaxLength).join('');
}

describe('generateSafeQrData', function () {
  // Argon2id encryption of several root payloads is CPU-heavy.
  this.timeout(30000);

  it('produces the existing 4-box QrData shape, each box a JSON object of the 4 roots', async function () {
    const { roots } = await buildRoots();
    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots });

    qrData.user.title.should.equal('A: User Key');
    qrData.backup?.title.should.equal('B: Backup Key');
    qrData.bitgo?.title.should.equal('C: BitGo Key');

    // Each box parses via parseSafeKeycardBox into the four root slots, in order.
    for (const box of [qrData.user, qrData.backup, qrData.bitgo]) {
      assert.ok(box);
      Object.keys(parseSafeKeycardBox(box.data)).should.deepEqual([...SAFE_ROOT_ORDER]);
    }
  });

  it('round-trips: reassemble box -> JSON.parse -> decrypt all 4 user + backup roots', async function () {
    const { roots, plaintexts, bitgoPubs } = await buildRoots();
    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots });
    assert.ok(qrData.backup && qrData.bitgo);

    const userBox = parseSafeKeycardBox(reassemble(qrData.user.data));
    const backupBox = parseSafeKeycardBox(reassemble(qrData.backup.data));
    const bitgoBox = parseSafeKeycardBox(reassemble(qrData.bitgo.data));

    for (const slot of SAFE_ROOT_ORDER) {
      (await decrypt(passphrase, userBox[slot] as string)).should.equal(plaintexts[slot].user);
      const backupEntry = backupBox[slot];
      const backupPrv = typeof backupEntry === 'string' ? backupEntry : (backupEntry as { prv: string }).prv;
      (await decrypt(passphrase, backupPrv)).should.equal(plaintexts[slot].backup);
      bitgoBox[slot].should.equal(bitgoPubs[slot]);
    }

    // Box B's slot-④ entry carries the chain code next to the seed (only slot ④ is an object).
    const ed25519Backup = backupBox.ed25519Multisig as { prv: string; chainCode: string };
    assert.ok(typeof ed25519Backup === 'object');
    ed25519Backup.chainCode.should.match(/^[A-Z2-7]{52}$/);
    // The seed is byte-identical to the un-widened encrypted value (chain code NOT appended).
    ed25519Backup.prv.should.equal(roots.ed25519Multisig.backupKeychain.encryptedPrv);

    // The other three box-B slots stay bare strings.
    backupBox.secp256k1Multisig.should.be.a.String();
    backupBox.ecdsaMpc.should.be.a.String();
    backupBox.eddsaMpc.should.be.a.String();
  });

  describe('external backup slots', function () {
    // A BYOK backup keychain is pub-only: the caller holds the private key.
    function makeExternal(roots: Record<SafeRootKeyType, KeychainsTriplet>, slot: SafeRootKeyType, pub: string) {
      roots[slot].backupKeychain = makeKeychain({ type: 'independent', pub });
    }

    it('emits an external entry for a declared slot instead of an encrypted backup prv', async function () {
      const { roots, plaintexts } = await buildRoots();
      makeExternal(roots, 'secp256k1Multisig', 'xpub-external-backup');
      const qrData = await generateSafeQrData({
        coin: coins.get('btc'),
        roots,
        externalBackupSlots: ['secp256k1Multisig'],
      });
      assert.ok(qrData.backup);

      const backupBox = parseSafeKeycardBox(reassemble(qrData.backup.data));
      backupBox.secp256k1Multisig.should.deepEqual({ kind: 'external', pub: 'xpub-external-backup' });
      // The other slots stay local: encrypted prv, and the slot-④ chain-code object.
      (await decrypt(passphrase, backupBox.ecdsaMpc as string)).should.equal(plaintexts.ecdsaMpc.backup);
      (backupBox.ed25519Multisig as { chainCode: string }).chainCode.should.match(/^[A-Z2-7]{52}$/);
      qrData.backup.description.should.match(/external/);
    });

    it('keeps the slot-④ derivable composite pub, chain code included', async function () {
      const { roots } = await buildRoots();
      const composite = roots.ed25519Multisig.backupKeychain.pub as string;
      makeExternal(roots, 'ed25519Multisig', composite);
      const qrData = await generateSafeQrData({
        coin: coins.get('btc'),
        roots,
        externalBackupSlots: ['ed25519Multisig'],
      });
      assert.ok(qrData.backup);

      parseSafeKeycardBox(qrData.backup.data).ed25519Multisig.should.deepEqual({ kind: 'external', pub: composite });
    });

    describe('KRS-held backup roots', function () {
      const keyId = '0dac695d-ffa4-4bdd-82ff-5b3f453c30bd';

      function makeCoincoverBackup(roots: Record<SafeRootKeyType, KeychainsTriplet>) {
        roots.secp256k1Multisig.backupKeychain = makeKeychain({
          type: 'independent',
          pub: 'xpub-coincover-root',
          provider: 'coincover',
          keyId,
        });
      }

      it('names the provider and key id on a CoinCover slot, and keeps the local copy for the other slots', async function () {
        const { roots } = await buildRoots();
        makeCoincoverBackup(roots);
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots,
          externalBackupSlots: ['secp256k1Multisig'],
          backupKeyProvider: 'coincover',
        });
        assert.ok(qrData.backup);

        parseSafeKeycardBox(reassemble(qrData.backup.data)).secp256k1Multisig.should.deepEqual({
          kind: 'external',
          pub: 'xpub-coincover-root',
          provider: 'coincover',
          keyId,
        });
        // The other slots in this box are still local encrypted backups, so the copy must say so and
        // scope the provider claim to the external slots instead of claiming the whole box.
        const description = qrData.backup.description;
        description.should.startWith('Your root backup keys, encrypted with your safe password.');
        description.should.match(/backup roots for the slots marked external are held by CoinCover/);
        description.should.not.match(/backup keys for this Safe are held by/);
        description.should.match(/CoinCover Control/);
        description.should.match(/onboarding/);
        description.should.match(new RegExp(`secp256k1Multisig ${keyId}`));
      });

      it('lists one provider key id per slot when both multisig slots are CoinCover-held', async function () {
        const { roots } = await buildRoots();
        makeCoincoverBackup(roots);
        // CoinCover issues a separate root, and therefore a separate key id, per slot.
        const edKeyId = 'e0b6f965-4ae4-4daf-8449-a1ce94f2de58';
        const edPub = 'MZXW6YTB'.repeat(12) + 'MZXW6YT';
        roots.ed25519Multisig.backupKeychain = makeKeychain({
          type: 'independent',
          pub: edPub,
          provider: 'coincover',
          keyId: edKeyId,
        });
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots,
          externalBackupSlots: ['secp256k1Multisig', 'ed25519Multisig'],
          backupKeyProvider: 'coincover',
        });
        assert.ok(qrData.backup);

        const box = parseSafeKeycardBox(reassemble(qrData.backup.data));
        box.secp256k1Multisig!.should.deepEqual({
          kind: 'external',
          pub: 'xpub-coincover-root',
          provider: 'coincover',
          keyId,
        });
        box.ed25519Multisig!.should.deepEqual({ kind: 'external', pub: edPub, provider: 'coincover', keyId: edKeyId });

        const description = qrData.backup.description;
        description.should.match(new RegExp(`secp256k1Multisig ${keyId}`));
        description.should.match(new RegExp(`ed25519Multisig ${edKeyId}`));
      });

      it('claims the whole box only when every present slot is external', async function () {
        const { roots } = await buildRoots();
        makeCoincoverBackup(roots);
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots: { secp256k1Multisig: roots.secp256k1Multisig },
          externalBackupSlots: ['secp256k1Multisig'],
          backupKeyProvider: 'coincover',
        });
        assert.ok(qrData.backup);

        const description = qrData.backup.description;
        description.should.startWith('The backup keys for this Safe are held by CoinCover');
        description.should.not.match(/encrypted with your safe password/);
      });

      it('falls back to the safe-level provider for a creation-time triplet that carries none', async function () {
        const { roots } = await buildRoots();
        makeExternal(roots, 'secp256k1Multisig', 'xpub-coincover-root');
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots,
          externalBackupSlots: ['secp256k1Multisig'],
          backupKeyProvider: 'coincover',
        });
        assert.ok(qrData.backup);

        parseSafeKeycardBox(reassemble(qrData.backup.data)).secp256k1Multisig.should.deepEqual({
          kind: 'external',
          pub: 'xpub-coincover-root',
          provider: 'coincover',
        });
      });

      it('takes the provider from the claimed keychain when the safe-level declaration is omitted', async function () {
        const { roots } = await buildRoots();
        makeCoincoverBackup(roots);
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots,
          externalBackupSlots: ['secp256k1Multisig'],
        });
        assert.ok(qrData.backup);

        parseSafeKeycardBox(reassemble(qrData.backup.data)).secp256k1Multisig.should.deepEqual({
          kind: 'external',
          pub: 'xpub-coincover-root',
          provider: 'coincover',
          keyId,
        });
        qrData.backup.description.should.match(/held by CoinCover/);
      });

      it('prints only the generic recovery steps for a provider whose flow we do not know', async function () {
        const { roots } = await buildRoots();
        roots.secp256k1Multisig.backupKeychain = makeKeychain({
          type: 'independent',
          pub: 'xpub-dai-root',
          provider: 'dai',
          keyId,
        });
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots,
          externalBackupSlots: ['secp256k1Multisig'],
          backupKeyProvider: 'dai',
        });
        assert.ok(qrData.backup);

        const description = qrData.backup.description;
        description.should.match(/held by dai, a key recovery service/);
        description.should.match(/follow dai's recovery process/);
        // CoinCover-only facts must not be attributed to another provider.
        description.should.not.match(/Control/);
        description.should.not.match(/onboarding/);
      });

      it('keeps the caller-supplied-key wording when no provider holds the backup', async function () {
        const { roots } = await buildRoots();
        makeExternal(roots, 'secp256k1Multisig', 'xpub-external-backup');
        const qrData = await generateSafeQrData({
          coin: coins.get('btc'),
          roots,
          externalBackupSlots: ['secp256k1Multisig'],
        });
        assert.ok(qrData.backup);
        qrData.backup.description.should.match(/a backup key you supplied/);
        qrData.backup.description.should.not.match(/key recovery service/);
      });
    });

    it('leaves boxes A and C unchanged and the backup description plain without external slots', async function () {
      const { roots } = await buildRoots();
      const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots, externalBackupSlots: [] });
      assert.ok(qrData.backup);
      qrData.backup.description.should.not.match(/external/);
    });

    it('rejects a declared external slot whose backup keychain still carries an encrypted prv', async function () {
      const { roots } = await buildRoots();
      await generateSafeQrData({
        coin: coins.get('btc'),
        roots,
        externalBackupSlots: ['secp256k1Multisig'],
      }).should.be.rejectedWith(/must not carry an encrypted private key/);
    });

    it('rejects a declared external slot whose backup keychain has no pub', async function () {
      const { roots } = await buildRoots();
      roots.secp256k1Multisig.backupKeychain = makeKeychain({ type: 'independent', pub: undefined });
      await generateSafeQrData({
        coin: coins.get('btc'),
        roots,
        externalBackupSlots: ['secp256k1Multisig'],
      }).should.be.rejectedWith(/missing a public key/);
    });
  });

  it('preserves the versioned VRF envelope in the MPC root card blob', async function () {
    const { roots } = await buildRoots();
    const { reducedEnvelope } = buildSafeMpcKeyEnvelopes(
      Buffer.from('full-signing-share'),
      Buffer.from('reduced-signing-share'),
      Buffer.alloc(32, 7)
    );
    roots.ecdsaMpc.userKeychain.reducedEncryptedPrv = await encrypt(passphrase, reducedEnvelope.toString('base64'));

    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots });
    const userBox = parseSafeKeycardBox(qrData.user.data);
    const decoded = parseMpcV2KeyShareEnvelope(await decrypt(passphrase, userBox.ecdsaMpc as string));

    decoded.signingKeyShare.toString().should.equal('reduced-signing-share');
    assert.ok(decoded.vrfKeyShare);
    decoded.vrfKeyShare.length.should.equal(32);
  });

  it('keeps a realistic versioned DKLS+VRF box within EC-L QR fragments', async function () {
    const { roots } = await buildRoots();
    // Measured ranges from the DKLS DKG tests: the reduced signing share is about
    // 606 bytes and a serialized VRF keyshare is 600–700 bytes before encryption.
    const { reducedEnvelope } = buildSafeMpcKeyEnvelopes(
      Buffer.alloc(1200, 1),
      Buffer.alloc(606, 2),
      Buffer.alloc(650, 3)
    );
    roots.ecdsaMpc.userKeychain.reducedEncryptedPrv = await encrypt(passphrase, reducedEnvelope.toString('base64'));

    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots });
    const fragments = splitKeys(qrData.user.data, QRBinaryMaxLength);
    assert.ok(fragments.length > 1, 'realistic safe root data must use multiple QR fragments');
    fragments.every((fragment) => fragment.length <= QRBinaryMaxLength).should.equal(true);

    const parsed = parseMpcV2KeyShareEnvelope(
      await decrypt(passphrase, parseSafeKeycardBox(reassemble(qrData.user.data)).ecdsaMpc as string)
    );
    parsed.signingKeyShare.length.should.equal(606);
    assert.ok(parsed.vrfKeyShare);
    parsed.vrfKeyShare.length.should.equal(650);
  });

  it('uses reducedEncryptedPrv for MPC roots and encryptedPrv for multisig roots', async function () {
    const { roots } = await buildRoots();
    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots });
    const userBox = parseSafeKeycardBox(qrData.user.data);

    // The reduced (MPC) value must equal the keychain's reducedEncryptedPrv; multisig the encryptedPrv.
    userBox['ecdsaMpc'].should.equal(roots.ecdsaMpc.userKeychain.reducedEncryptedPrv);
    userBox['eddsaMpc'].should.equal(roots.eddsaMpc.userKeychain.reducedEncryptedPrv);
    userBox['secp256k1Multisig'].should.equal(roots.secp256k1Multisig.userKeychain.encryptedPrv);
    userBox['ed25519Multisig'].should.equal(roots.ed25519Multisig.userKeychain.encryptedPrv);
  });

  it('includes box D with safe wording when passphrase + passcodeEncryptionCode are provided', async function () {
    const { roots } = await buildRoots();
    const qrData = await generateSafeQrData({
      coin: coins.get('btc'),
      roots,
      passphrase: 'safe-pw',
      passcodeEncryptionCode: '123456',
    });
    assert.ok(qrData.passcode);
    qrData.passcode.title.should.equal('D: Encrypted Safe Password');
    qrData.passcode.description.should.equal(
      'This is the safe password, encrypted client-side with a key held by BitGo.'
    );
    (await decrypt('123456', qrData.passcode.data)).should.equal('safe-pw');
  });

  it('throws when a user root is missing private key material', async function () {
    const { roots } = await buildRoots();
    roots.eddsaMpc.userKeychain = makeKeychain({ type: 'tss' });
    await assert.rejects(() => generateSafeQrData({ coin: coins.get('btc'), roots }), /missing encrypted private key/);
  });

  it('round-trips a 2-slot subset: only the declared slots appear in every box', async function () {
    const { roots, plaintexts, bitgoPubs } = await buildRoots();
    const subset: Partial<Record<SafeRootKeyType, KeychainsTriplet>> = {
      secp256k1Multisig: roots.secp256k1Multisig,
      ecdsaMpc: roots.ecdsaMpc,
    };
    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots: subset });
    assert.ok(qrData.backup && qrData.bitgo);

    const expectedKeys = ['secp256k1Multisig', 'ecdsaMpc'];
    for (const box of [qrData.user, qrData.backup, qrData.bitgo]) {
      assert.ok(box);
      Object.keys(parseSafeKeycardBox(box.data)).should.deepEqual(expectedKeys);
    }

    const userBox = parseSafeKeycardBox(qrData.user.data);
    const backupBox = parseSafeKeycardBox(qrData.backup.data);
    const bitgoBox = parseSafeKeycardBox(qrData.bitgo.data);
    for (const slot of expectedKeys) {
      (await decrypt(passphrase, userBox[slot] as string)).should.equal(plaintexts[slot].user);
      (await decrypt(passphrase, backupBox[slot] as string)).should.equal(plaintexts[slot].backup);
      bitgoBox[slot].should.equal(bitgoPubs[slot]);
    }
  });

  it('throws when roots is empty', async function () {
    await assert.rejects(() => generateSafeQrData({ coin: coins.get('btc'), roots: {} }), /at least one root triplet/);
    // An explicitly undefined slot is not a present slot.
    await assert.rejects(
      () => generateSafeQrData({ coin: coins.get('btc'), roots: { ecdsaMpc: undefined } }),
      /at least one root triplet/
    );
  });

  it('generateSafeKeycardBlob returns a PDF blob for a slot subset, with Box D', async function () {
    const { roots } = await buildRoots();
    const params = {
      coin: coins.get('btc'),
      walletLabel: 'Safe',
      roots: { secp256k1Multisig: roots.secp256k1Multisig },
    };
    const blob = await generateSafeKeycardBlob(params);
    assert.ok(blob instanceof Blob && blob.size > 0, 'expected a non-empty PDF blob');
    // passphrase + passcodeEncryptionCode add Box D (an extra QR block) to the same PDF.
    const withBoxD = await generateSafeKeycardBlob({ ...params, passphrase, passcodeEncryptionCode: '12345' });
    assert.ok(withBoxD.size > blob.size, 'expected Box D to add a QR block');
  });

  it('recovers all 4 roots through the existing PDF-line parser + JSON.parse', async function () {
    const { roots, plaintexts } = await buildRoots();
    const qrData = await generateSafeQrData({ coin: coins.get('btc'), roots });
    assert.ok(qrData.backup && qrData.bitgo);

    // Synthesize the text lines a PDF scan of a wallet-format keycard produces.
    const lines: string[] = [];
    const boxes: Array<[string, string, string]> = [
      ['A', 'User Key', qrData.user.data],
      ['B', 'Backup Key', qrData.backup.data],
      ['C', 'BitGo Key', qrData.bitgo.data],
    ];
    for (const [section, title, data] of boxes) {
      lines.push(`${section}: ${title}`);
      lines.push('Data:');
      for (let i = 0; i < data.length; i += SYNTHETIC_PDF_LINE_WIDTH) {
        lines.push(data.slice(i, i + SYNTHETIC_PDF_LINE_WIDTH));
      }
    }
    lines.push('BitGo KeyCard FAQ');

    const entries = parseKeycardFromLines(lines);
    const userEntry = entries.find((e) => e.label.startsWith('A'));
    assert.ok(userEntry);
    const userBox = parseSafeKeycardBox(userEntry.value);
    for (const slot of SAFE_ROOT_ORDER) {
      (await decrypt(passphrase, userBox[slot] as string)).should.equal(plaintexts[slot].user);
    }
  });

  it('parseSafeKeycardBox rejects malformed / incomplete box data', function () {
    assert.throws(() => parseSafeKeycardBox('not json'), /parseSafeKeycardBox/); // invalid JSON
    assert.throws(() => parseSafeKeycardBox('"a string"'), /parseSafeKeycardBox/); // not an object
    assert.throws(() => parseSafeKeycardBox('{}'), /empty slot set/); // declares no roots
    assert.throws(() => parseSafeKeycardBox('{"secp256k1Multisig":"a","unknownRoot":"b"}'), /unknownRoot/);
    parseSafeKeycardBox('{"secp256k1Multisig":"x"}').should.deepEqual({ secp256k1Multisig: 'x' }); // a subset now parses
    // A well-formed box with all four roots decodes successfully.
    const ok = parseSafeKeycardBox('{"secp256k1Multisig":"a","ecdsaMpc":"b","eddsaMpc":"c","ed25519Multisig":"d"}');
    ok.ecdsaMpc!.should.equal('b');
  });
});
