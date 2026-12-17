import { encode } from 'cbor-x';
import * as assert from 'assert';
import * as sinon from 'sinon';
import * as pgp from 'openpgp';
import { randomBytes } from 'crypto';
import { EddsaMPSDkg, EddsaMPSDsg, MPSComms, MPSTypes, MPSUtil } from '@bitgo/sdk-lib-mpc';
import { ed25519 } from '@noble/curves/ed25519';
import * as sjcl from '@bitgo/sjcl';
import {
  EddsaMPCv2SignatureShareRound1Input,
  EddsaMPCv2SignatureShareRound1Output,
  EddsaMPCv2SignatureShareRound2Input,
  EddsaMPCv2SignatureShareRound2Output,
  EddsaMPCv2SignatureShareRound3Input,
  EddsaMPCv2SignatureShareRound3Output,
} from '@bitgo/public-types';
import {
  BitGoBase,
  BitGoRequest,
  CustomEddsaMPCv2SigningRound1GeneratingFunction,
  CustomEddsaMPCv2SigningRound2GeneratingFunction,
  CustomEddsaMPCv2SigningRound3GeneratingFunction,
  EDDSAUtils,
  EddsaMPCv2KeyGenCallbacks,
  EddsaMPCv2Utils,
  IBaseCoin,
  IWallet,
  RequestTracer,
  SignatureShareRecord,
  SignatureShareType,
  TxRequest,
  getEddsaSigningMaterial,
  isEddsaSigningMaterial,
  signEddsaMpcV2RecoveryTx,
  assertSafeLegacyV1Envelope,
} from '../../../../../../src';
import {
  getSignatureShareRoundOne,
  getSignatureShareRoundTwo,
  getSignatureShareRoundThree,
  verifyPeerMessageRoundOne,
  verifyPeerMessageRoundTwo,
  verifyPeerMessageRoundThree,
} from '../../../../../../src/bitgo/tss/eddsa/eddsaMPCv2';
import { getInitializedMpcInstance } from '../../../../../../src/bitgo/tss/eddsa/eddsa';
import { getBitgoSignatureShare } from '../../../../../../src/bitgo/tss/common';
import { decodeWithCodec } from '../../../../../../src/bitgo/utils/codecs';
import { generateGPGKeyPair } from '../../../../../../src/bitgo/utils/opengpgUtils';
import { MPCv2PartiesEnum } from '../../../../../../src/bitgo/utils/tss/ecdsa/typesMPCv2';
import { isV2Envelope } from '../../../../../../src/bitgo/utils/tss/baseTypes';

describe('EdDSA MPS DSG helper functions', async () => {
  let userKeyShare: Buffer;
  let backupKeyShare: Buffer;
  let bitgoKeyShare: Buffer;
  let userGpgPrivKey: pgp.PrivateKey;
  let backupGpgPrivKey: pgp.PrivateKey;
  let bitgoGpgPrivKey: pgp.PrivateKey;
  let bitgoGpgPubKey: pgp.Key;

  const signableHex = 'deadbeef';
  const derivationPath = 'm/0';

  before('generate EdDSA DKG key shares', async () => {
    const userGpgKeyPair = await generateGPGKeyPair('ed25519');
    const backupGpgKeyPair = await generateGPGKeyPair('ed25519');
    const bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');

    userGpgPrivKey = await pgp.readPrivateKey({ armoredKey: userGpgKeyPair.privateKey });
    backupGpgPrivKey = await pgp.readPrivateKey({ armoredKey: backupGpgKeyPair.privateKey });
    bitgoGpgPrivKey = await pgp.readPrivateKey({ armoredKey: bitgoGpgKeyPair.privateKey });
    bitgoGpgPubKey = await pgp.readKey({ armoredKey: bitgoGpgKeyPair.publicKey });

    const [userDkg, backupDkg, bitgoDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    userKeyShare = userDkg.getKeyShare();
    backupKeyShare = backupDkg.getKeyShare();
    bitgoKeyShare = bitgoDkg.getKeyShare();
  });

  // ── Round 1 ─────────────────────────────────────────────────────────────────

  it('getSignatureShareRoundOne should build a valid round-1 share', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const userDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.USER);
    await userDsg.initDsg(userKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const userMsg1 = userDsg.getFirstMessage();

    const share: SignatureShareRecord = await getSignatureShareRoundOne(userMsg1, userGpgPrivKey);

    assert.strictEqual(share.from, SignatureShareType.USER);
    assert.strictEqual(share.to, SignatureShareType.BITGO);

    const parsed = decodeWithCodec(
      EddsaMPCv2SignatureShareRound1Input,
      JSON.parse(share.share),
      'EddsaMPCv2SignatureShareRound1Input'
    );
    assert.strictEqual(parsed.type, 'round1Input');
    assert.ok(parsed.data.msg1.message, 'msg1.message should be set');
    assert.ok(parsed.data.msg1.signature, 'msg1.signature should be set');
  });

  it('getSignatureShareRoundOne should build a valid backup round-1 share', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const backupDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BACKUP);
    await backupDsg.initDsg(backupKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const backupMsg1 = backupDsg.getFirstMessage();

    const share: SignatureShareRecord = await getSignatureShareRoundOne(
      backupMsg1,
      backupGpgPrivKey,
      MPCv2PartiesEnum.BACKUP
    );

    assert.strictEqual(share.from, SignatureShareType.BACKUP);
    assert.strictEqual(share.to, SignatureShareType.BITGO);

    const parsed = decodeWithCodec(
      EddsaMPCv2SignatureShareRound1Input,
      JSON.parse(share.share),
      'EddsaMPCv2SignatureShareRound1Input'
    );
    assert.strictEqual(parsed.type, 'round1Input');
    assert.ok(parsed.data.msg1.message, 'msg1.message should be set');
    assert.ok(parsed.data.msg1.signature, 'msg1.signature should be set');
  });

  it('verifyPeerMessageRoundOne should verify a valid BitGo round-1 message', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);
    const bitgoMsg1 = bitgoDsg.getFirstMessage();

    const bitgoSignedMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg1.payload), bitgoGpgPrivKey);
    const round1Output: EddsaMPCv2SignatureShareRound1Output = {
      type: 'round1Output',
      data: { msg1: bitgoSignedMsg1 },
    };

    const result = await verifyPeerMessageRoundOne(round1Output, bitgoGpgPubKey);

    assert.strictEqual(result.from, MPCv2PartiesEnum.BITGO);
    assert.ok(result.payload.length > 0, 'payload should be non-empty');
  });

  it('verifyPeerMessageRoundOne should throw on a tampered message', async () => {
    const round1Output: EddsaMPCv2SignatureShareRound1Output = {
      type: 'round1Output',
      data: {
        msg1: {
          message: Buffer.from('tampered').toString('base64'),
          signature: '-----BEGIN PGP SIGNATURE-----\n\nINVALID\n-----END PGP SIGNATURE-----\n',
        },
      },
    };

    await assert.rejects(verifyPeerMessageRoundOne(round1Output, bitgoGpgPubKey), 'should throw on invalid signature');
  });

  // ── Round 2 ─────────────────────────────────────────────────────────────────

  it('getSignatureShareRoundTwo should build a valid round-2 share', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const userDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.USER);
    await userDsg.initDsg(userKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const userMsg1 = userDsg.getFirstMessage();

    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);
    const bitgoMsg1 = bitgoDsg.getFirstMessage();

    const bitgoSignedMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg1.payload), bitgoGpgPrivKey);
    const bitgoDeserializedMsg1 = await verifyPeerMessageRoundOne(
      { type: 'round1Output', data: { msg1: bitgoSignedMsg1 } },
      bitgoGpgPubKey
    );
    const [userMsg2] = userDsg.handleIncomingMessages([userMsg1, bitgoDeserializedMsg1]);

    const share: SignatureShareRecord = await getSignatureShareRoundTwo(userMsg2, userGpgPrivKey);

    assert.strictEqual(share.from, SignatureShareType.USER);
    assert.strictEqual(share.to, SignatureShareType.BITGO);

    const parsed = decodeWithCodec(
      EddsaMPCv2SignatureShareRound2Input,
      JSON.parse(share.share),
      'EddsaMPCv2SignatureShareRound2Input'
    );
    assert.strictEqual(parsed.type, 'round2Input');
    assert.ok(parsed.data.msg2.message, 'msg2.message should be set');
    assert.ok(parsed.data.msg2.signature, 'msg2.signature should be set');
  });

  it('getSignatureShareRoundTwo should build a valid backup round-2 share', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const backupDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BACKUP);
    await backupDsg.initDsg(backupKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const backupMsg1 = backupDsg.getFirstMessage();

    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BACKUP);
    const bitgoMsg1 = bitgoDsg.getFirstMessage();

    const bitgoSignedMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg1.payload), bitgoGpgPrivKey);
    const bitgoDeserializedMsg1 = await verifyPeerMessageRoundOne(
      { type: 'round1Output', data: { msg1: bitgoSignedMsg1 } },
      bitgoGpgPubKey
    );
    const [backupMsg2] = backupDsg.handleIncomingMessages([backupMsg1, bitgoDeserializedMsg1]);

    const share: SignatureShareRecord = await getSignatureShareRoundTwo(
      backupMsg2,
      backupGpgPrivKey,
      MPCv2PartiesEnum.BACKUP
    );

    assert.strictEqual(share.from, SignatureShareType.BACKUP);
    assert.strictEqual(share.to, SignatureShareType.BITGO);

    const parsed = decodeWithCodec(
      EddsaMPCv2SignatureShareRound2Input,
      JSON.parse(share.share),
      'EddsaMPCv2SignatureShareRound2Input'
    );
    assert.strictEqual(parsed.type, 'round2Input');
    assert.ok(parsed.data.msg2.message, 'msg2.message should be set');
    assert.ok(parsed.data.msg2.signature, 'msg2.signature should be set');
  });

  it('verifyPeerMessageRoundTwo should verify a valid BitGo round-2 message', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const userDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.USER);
    await userDsg.initDsg(userKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const userMsg1 = userDsg.getFirstMessage();

    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);
    const bitgoMsg1 = bitgoDsg.getFirstMessage();

    const [bitgoMsg2] = bitgoDsg.handleIncomingMessages([bitgoMsg1, userMsg1]);
    const bitgoSignedMsg2 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg2.payload), bitgoGpgPrivKey);

    const round2Output: EddsaMPCv2SignatureShareRound2Output = {
      type: 'round2Output',
      data: { msg2: bitgoSignedMsg2 },
    };

    const result = await verifyPeerMessageRoundTwo(round2Output, bitgoGpgPubKey);

    assert.strictEqual(result.from, MPCv2PartiesEnum.BITGO);
    assert.ok(result.payload.length > 0, 'payload should be non-empty');
  });

  it('verifyPeerMessageRoundTwo should throw on a tampered message', async () => {
    const round2Output: EddsaMPCv2SignatureShareRound2Output = {
      type: 'round2Output',
      data: {
        msg2: {
          message: Buffer.from('tampered').toString('base64'),
          signature: '-----BEGIN PGP SIGNATURE-----\n\nINVALID\n-----END PGP SIGNATURE-----\n',
        },
      },
    };

    await assert.rejects(verifyPeerMessageRoundTwo(round2Output, bitgoGpgPubKey), 'should throw on invalid signature');
  });

  // ── Round 3 ─────────────────────────────────────────────────────────────────

  it('getSignatureShareRoundThree should build a valid round-3 share', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const userDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.USER);
    await userDsg.initDsg(userKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const userMsg1 = userDsg.getFirstMessage();

    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);
    const bitgoMsg1 = bitgoDsg.getFirstMessage();

    // Advance to round 2
    const bitgoSignedMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg1.payload), bitgoGpgPrivKey);
    const bitgoDeserializedMsg1 = await verifyPeerMessageRoundOne(
      { type: 'round1Output', data: { msg1: bitgoSignedMsg1 } },
      bitgoGpgPubKey
    );
    const [userMsg2] = userDsg.handleIncomingMessages([userMsg1, bitgoDeserializedMsg1]);

    const [bitgoMsg2] = bitgoDsg.handleIncomingMessages([bitgoMsg1, userMsg1]);
    const bitgoSignedMsg2 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg2.payload), bitgoGpgPrivKey);
    const bitgoDeserializedMsg2 = await verifyPeerMessageRoundTwo(
      { type: 'round2Output', data: { msg2: bitgoSignedMsg2 } },
      bitgoGpgPubKey
    );
    const [userMsg3] = userDsg.handleIncomingMessages([userMsg2, bitgoDeserializedMsg2]);

    const share: SignatureShareRecord = await getSignatureShareRoundThree(userMsg3, userGpgPrivKey);

    assert.strictEqual(share.from, SignatureShareType.USER);
    assert.strictEqual(share.to, SignatureShareType.BITGO);

    const parsed = decodeWithCodec(
      EddsaMPCv2SignatureShareRound3Input,
      JSON.parse(share.share),
      'EddsaMPCv2SignatureShareRound3Input'
    );
    assert.strictEqual(parsed.type, 'round3Input');
    assert.ok(parsed.data.msg3.message, 'msg3.message should be set');
    assert.ok(parsed.data.msg3.signature, 'msg3.signature should be set');
  });

  it('getSignatureShareRoundThree should build a valid backup round-3 share', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const backupDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BACKUP);
    await backupDsg.initDsg(backupKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BITGO);
    const backupMsg1 = backupDsg.getFirstMessage();

    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.BACKUP);
    const bitgoMsg1 = bitgoDsg.getFirstMessage();

    const bitgoSignedMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg1.payload), bitgoGpgPrivKey);
    const bitgoDeserializedMsg1 = await verifyPeerMessageRoundOne(
      { type: 'round1Output', data: { msg1: bitgoSignedMsg1 } },
      bitgoGpgPubKey
    );
    const [backupMsg2] = backupDsg.handleIncomingMessages([backupMsg1, bitgoDeserializedMsg1]);

    const [bitgoMsg2] = bitgoDsg.handleIncomingMessages([bitgoMsg1, backupMsg1]);
    const bitgoSignedMsg2 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg2.payload), bitgoGpgPrivKey);
    const bitgoDeserializedMsg2 = await verifyPeerMessageRoundTwo(
      { type: 'round2Output', data: { msg2: bitgoSignedMsg2 } },
      bitgoGpgPubKey
    );
    const [backupMsg3] = backupDsg.handleIncomingMessages([backupMsg2, bitgoDeserializedMsg2]);

    const share: SignatureShareRecord = await getSignatureShareRoundThree(
      backupMsg3,
      backupGpgPrivKey,
      MPCv2PartiesEnum.BACKUP
    );

    assert.strictEqual(share.from, SignatureShareType.BACKUP);
    assert.strictEqual(share.to, SignatureShareType.BITGO);

    const parsed = decodeWithCodec(
      EddsaMPCv2SignatureShareRound3Input,
      JSON.parse(share.share),
      'EddsaMPCv2SignatureShareRound3Input'
    );
    assert.strictEqual(parsed.type, 'round3Input');
    assert.ok(parsed.data.msg3.message, 'msg3.message should be set');
    assert.ok(parsed.data.msg3.signature, 'msg3.signature should be set');
  });

  it('verifyPeerMessageRoundThree should verify a valid BitGo round-3 message', async () => {
    const messageBuffer = Buffer.from(signableHex, 'hex');
    const [, [bitgoMsg3]] = (await MPSUtil.executeTillRound(
      2,
      new EddsaMPSDsg.DSG(MPCv2PartiesEnum.USER),
      new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO),
      userKeyShare,
      bitgoKeyShare,
      messageBuffer,
      derivationPath
    )) as MPSTypes.DeserializedMessages[];
    const bitgoSignedMsg3 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg3.payload), bitgoGpgPrivKey);

    const round3Output: EddsaMPCv2SignatureShareRound3Output = {
      type: 'round3Output',
      data: { msg3: bitgoSignedMsg3 },
    };

    const result = await verifyPeerMessageRoundThree(round3Output, bitgoGpgPubKey);

    assert.strictEqual(result.from, MPCv2PartiesEnum.BITGO);
    assert.ok(result.payload.length > 0, 'payload should be non-empty');
  });

  it('verifyPeerMessageRoundThree should throw on a tampered message', async () => {
    const round3Output: EddsaMPCv2SignatureShareRound3Output = {
      type: 'round3Output',
      data: {
        msg3: {
          message: Buffer.from('tampered').toString('base64'),
          signature: '-----BEGIN PGP SIGNATURE-----\n\nINVALID\n-----END PGP SIGNATURE-----\n',
        },
      },
    };

    await assert.rejects(
      verifyPeerMessageRoundThree(round3Output, bitgoGpgPubKey),
      'should throw on invalid signature'
    );
  });
});

describe('legacy v1 decrypt without a bitgo instance', () => {
  const PASSPHRASE = 'test-passphrase';
  const tamper = (envelope: Record<string, unknown>, change: Record<string, unknown>): string =>
    JSON.stringify({ ...envelope, ...change });
  const valid = JSON.parse(sjcl.encrypt(PASSPHRASE, 'plaintext'));

  it('rejects an iter above the cap before running PBKDF2', async () => {
    const tampered = tamper(valid, { iter: 100_001 });
    await assert.rejects(EDDSAUtils.isEddsaMpcV1SigningMaterial(tampered, PASSPHRASE), /iter out of range/);
    await assert.rejects(EDDSAUtils.getEddsaSigningMaterial(tampered, PASSPHRASE), /iter out of range/);
    await assert.rejects(
      EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(tampered, tampered, PASSPHRASE),
      /iter out of range/
    );
  });

  it('rejects an iter that is not an integer within range', async () => {
    for (const iter of ['10000', 0]) {
      await assert.rejects(
        EDDSAUtils.isEddsaMpcV1SigningMaterial(tamper(valid, { iter }), PASSPHRASE),
        /iter out of range/,
        `iter ${JSON.stringify(iter)} must be rejected`
      );
    }

    // SJCL's decoder only accepts non-negative integers, so these never reach PBKDF2.
    for (const iter of [1.5, -1]) {
      await assert.rejects(EDDSAUtils.isEddsaMpcV1SigningMaterial(tamper(valid, { iter }), PASSPHRASE));
    }
  });

  it('rejects a non-ccm mode', async () => {
    await assert.rejects(
      EDDSAUtils.isEddsaMpcV1SigningMaterial(tamper(valid, { mode: 'ocb2' }), PASSPHRASE),
      /unsupported mode/
    );
  });

  it('screens the envelope SJCL decodes, not the one JSON.parse sees', () => {
    // SJCL strips all whitespace before decoding, so these keys are iter and mode to SJCL.
    const base = JSON.stringify(valid);
    const spacedIter = base.replace(/"iter":\d+/, '"it er":3000000');
    const spacedMode = base.replace('"mode":"ccm"', '"mo de":"ocb2"');
    assert.strictEqual(JSON.parse(spacedIter).iter, undefined);
    assert.throws(() => assertSafeLegacyV1Envelope(spacedIter), /iter out of range/);
    assert.throws(() => assertSafeLegacyV1Envelope(spacedMode), /unsupported mode/);
  });

  it('leaves input SJCL cannot decode for sjcl.decrypt to report', () => {
    for (const input of ['not json', 'null', '"a string"', '42']) {
      assert.doesNotThrow(() => assertSafeLegacyV1Envelope(input), `input ${input} must pass through`);
    }
  });

  it('still decrypts an envelope with the default iter and mode', async () => {
    assert.strictEqual(await EDDSAUtils.isEddsaMpcV1SigningMaterial(JSON.stringify(valid), PASSPHRASE), false);
  });
});

describe('getEddsaMPCv2RecoveryKeyShares', () => {
  const walletPassphrase = 'testPass';

  const encryptKey = (keyShare: Buffer): string => sjcl.encrypt(walletPassphrase, keyShare.toString('base64'));

  it('should return recovery key shares from v1-encrypted reduced keys (no bitgo instance)', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const result = await EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(
      encryptKey(userDkg.getReducedKeyShare()),
      encryptKey(backupDkg.getReducedKeyShare()),
      walletPassphrase
    );

    assert.deepStrictEqual(result.userKeyShare, userDkg.getKeyShare());
    assert.deepStrictEqual(result.backupKeyShare, backupDkg.getKeyShare());
    assert.strictEqual(result.commonKeyChain, userDkg.getCommonKeychain());
  });

  it('should unwrap versioned safe-root envelopes and return VRF keyshares', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const userVrfKeyShare = Buffer.from('user-vrf-keyshare');
    const backupVrfKeyShare = Buffer.from('backup-vrf-keyshare');
    const encodeEnvelope = (reducedKeyShare: Buffer, vrfKeyShare: Buffer): Buffer =>
      Buffer.from(
        encode({
          version: 1,
          prvKeyShare: new Uint8Array(reducedKeyShare),
          vrf: new Uint8Array(vrfKeyShare),
        })
      );

    const result = await EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(
      encryptKey(encodeEnvelope(userDkg.getReducedKeyShare(), userVrfKeyShare)),
      encryptKey(encodeEnvelope(backupDkg.getReducedKeyShare(), backupVrfKeyShare)),
      walletPassphrase
    );

    assert.strictEqual(Buffer.compare(result.userKeyShare, userDkg.getKeyShare()), 0);
    assert.strictEqual(Buffer.compare(result.backupKeyShare, backupDkg.getKeyShare()), 0);
    assert.strictEqual(result.commonKeyChain, userDkg.getCommonKeychain());
    assert.ok(result.userVrfKeyShare);
    assert.ok(result.backupVrfKeyShare);
    assert.strictEqual(Buffer.compare(result.userVrfKeyShare, userVrfKeyShare), 0);
    assert.strictEqual(Buffer.compare(result.backupVrfKeyShare, backupVrfKeyShare), 0);
  });

  it('should route decryption through bitgo.decrypt when a bitgo instance is provided', async () => {
    // sdk-core has no devDependency on sdk-api or argon2, so we cannot encrypt with a real v2 envelope here.
    // The stub verifies that the function delegates to bitgo.decrypt (which supports v1 + v2 in
    // production) rather than falling back to sjcl.decrypt.
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const userKeyBase64 = userDkg.getReducedKeyShare().toString('base64');
    const backupKeyBase64 = backupDkg.getReducedKeyShare().toString('base64');

    const mockBitgo = {
      decrypt: sinon.stub().onFirstCall().resolves(userKeyBase64).onSecondCall().resolves(backupKeyBase64),
    } as unknown as BitGoBase;

    const result = await EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(
      'encrypted-user-key',
      'encrypted-backup-key',
      walletPassphrase,
      mockBitgo
    );

    sinon.assert.calledTwice(mockBitgo.decrypt as sinon.SinonStub);
    assert.deepStrictEqual(result.userKeyShare, userDkg.getKeyShare());
    assert.deepStrictEqual(result.backupKeyShare, backupDkg.getKeyShare());
    assert.strictEqual(result.commonKeyChain, userDkg.getCommonKeychain());
  });

  it('should reject a malformed keycard with a descriptive error', async () => {
    const [userDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const malformedKey = sjcl.encrypt(walletPassphrase, randomBytes(64).toString('base64'));
    await assert.rejects(
      EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(
        malformedKey,
        encryptKey(userDkg.getReducedKeyShare()),
        walletPassphrase
      ),
      /unable to decode reduced key share/
    );
  });

  it('should reject reduced keys from different wallets', async () => {
    const [userDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const [, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    await assert.rejects(
      EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(
        encryptKey(userDkg.getReducedKeyShare()),
        encryptKey(backupDkg.getReducedKeyShare()),
        walletPassphrase
      ),
      /pub keys do not match/
    );
  });

  it('should reject reduced keys with matching pub but mismatched rootChainCodes', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const userReducedKeyShare = userDkg.getReducedKeyShare();
    const backupReducedKeyShare = backupDkg.getReducedKeyShare();
    const getDecodedReducedKeyShare = MPSTypes.getDecodedReducedKeyShare;
    const decodeStub = sinon.stub(MPSTypes, 'getDecodedReducedKeyShare').callsFake((buf) => {
      const reduced = getDecodedReducedKeyShare(buf);
      if (Buffer.from(buf).equals(backupReducedKeyShare)) {
        return {
          ...reduced,
          rootChainCode: Array.from(randomBytes(32)),
        };
      }
      return reduced;
    });

    try {
      await assert.rejects(
        EDDSAUtils.getEddsaMpcV2RecoveryKeySharesFromReducedKey(
          encryptKey(userReducedKeyShare),
          encryptKey(backupReducedKeyShare),
          walletPassphrase
        ),
        /rootChainCodes do not match/
      );
    } finally {
      decodeStub.restore();
    }
  });
});

describe('EddsaMPCv2Utils.createOfflineRound1Share', () => {
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let userKeyShare: Buffer;

  const walletPassphrase = 'testPass';
  const signableHex = 'deadbeef';
  const derivationPath = 'm/0/0';
  const expectedAdata = `${signableHex}:${derivationPath}`;
  const txRequest: TxRequest = {
    txRequestId: 'txreq-eddsa-round1',
    walletId: 'wallet-eddsa-round1',
    enterpriseId: 'enterprise-eddsa-round1',
    apiVersion: 'full',
    transactions: [
      {
        unsignedTx: {
          signableHex,
          derivationPath,
          serializedTxHex: signableHex,
        },
        signatureShares: [],
      },
    ],
    intent: { intentType: 'payment' },
    unsignedTxs: [],
  } as unknown as TxRequest;

  before('generate EdDSA user key share', async () => {
    const [userDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    userKeyShare = userDkg.getKeyShare();
  });

  beforeEach(() => {
    const sjclEncrypt = (params: { password: string; input: string; adata?: string }) => {
      const salt = randomBytes(8);
      const iv = randomBytes(16);
      return sjcl.encrypt(params.password, params.input, {
        salt: [bytesToWord(salt.subarray(0, 4)), bytesToWord(salt.subarray(4))],
        iv: [
          bytesToWord(iv.subarray(0, 4)),
          bytesToWord(iv.subarray(4, 8)),
          bytesToWord(iv.subarray(8, 12)),
          bytesToWord(iv.subarray(12, 16)),
        ],
        adata: params.adata,
      });
    };
    mockBitgo = {
      encrypt: sinon.stub().callsFake(async (params) => sjclEncrypt(params)),
    } as unknown as BitGoBase;

    const mockCoin = {
      getMPCAlgorithm: sinon.stub().returns('eddsa'),
    } as unknown as IBaseCoin;

    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin);
  });

  it('should create a round-1 share and encrypted SJCL session payload', async () => {
    const result = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    assert.strictEqual(result.signatureShareRound1.from, SignatureShareType.USER);
    assert.strictEqual(result.signatureShareRound1.to, SignatureShareType.BITGO);
    assert.ok(result.userGpgPubKey.includes('BEGIN PGP PUBLIC KEY BLOCK'));
    assert.ok(JSON.parse(result.encryptedRound1Session).ct, 'encryptedRound1Session should be an SJCL JSON blob');
    assert.ok(JSON.parse(result.encryptedUserGpgPrvKey).ct, 'encryptedUserGpgPrvKey should be an SJCL JSON blob');

    const parsedShare = decodeWithCodec(
      EddsaMPCv2SignatureShareRound1Input,
      JSON.parse(result.signatureShareRound1.share),
      'EddsaMPCv2SignatureShareRound1Input'
    );
    assert.strictEqual(parsedShare.type, 'round1Input');
    assert.ok(parsedShare.data.msg1.message, 'msg1.message should be set');
    assert.ok(parsedShare.data.msg1.signature, 'msg1.signature should be set');

    const encryptedRound1Session = JSON.parse(result.encryptedRound1Session);
    const encryptedUserGpgPrvKey = JSON.parse(result.encryptedUserGpgPrvKey);
    assert.match(
      decodeURIComponent(encryptedRound1Session.adata),
      new RegExp(`^MPS_DSG_SIGNING_ROUND1_STATE:\\d+:${expectedAdata}$`),
      'round-1 session adata should bind the signing context'
    );
    assert.strictEqual(
      decodeURIComponent(encryptedUserGpgPrvKey.adata),
      `MPS_DSG_SIGNING_USER_GPG_KEY:${expectedAdata}`,
      'GPG private key adata should bind the signing context'
    );

    const sessionPayload = JSON.parse(sjcl.decrypt(walletPassphrase, result.encryptedRound1Session));
    assert.ok(sessionPayload.dsgSession, 'dsgSession should be persisted for round 2');
    assert.ok(sessionPayload.userMsgPayload, 'userMsgPayload should be persisted for round 2');
  });

  it('should use v2 encryption when encryptedPrv is a v2 envelope', async () => {
    const encrypt = sinon
      .stub()
      .callsFake((input: string, adata: string) => Promise.resolve(JSON.stringify({ v: 2, input, adata })));
    const destroy = sinon.stub();
    const createEncryptionSession = sinon.stub().resolves({ encrypt, destroy });
    mockBitgo.createEncryptionSession = createEncryptionSession;

    const result = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
      encryptedPrv: JSON.stringify({ v: 2 }),
    });

    sinon.assert.calledOnce(createEncryptionSession);
    assert.strictEqual(createEncryptionSession.getCall(0).args[0], walletPassphrase);
    sinon.assert.notCalled(mockBitgo.encrypt as sinon.SinonStub);
    sinon.assert.calledTwice(encrypt);
    sinon.assert.calledOnce(destroy);

    const encryptedRound1Session = JSON.parse(result.encryptedRound1Session);
    const encryptedUserGpgPrvKey = JSON.parse(result.encryptedUserGpgPrvKey);
    assert.strictEqual(encryptedRound1Session.v, 2);
    assert.match(encryptedRound1Session.adata, new RegExp(`^MPS_DSG_SIGNING_ROUND1_STATE:\\d+:${expectedAdata}$`));
    assert.strictEqual(encryptedUserGpgPrvKey.v, 2);
    assert.strictEqual(encryptedUserGpgPrvKey.adata, `MPS_DSG_SIGNING_USER_GPG_KEY:${expectedAdata}`);

    const sessionPayload = JSON.parse(encryptedRound1Session.input);
    assert.ok(sessionPayload.dsgSession, 'dsgSession should be persisted for round 2');
    assert.ok(sessionPayload.userMsgPayload, 'userMsgPayload should be persisted for round 2');
  });

  it('should use SJCL encryption when encryptedPrv is a v1 blob', async () => {
    mockBitgo.createEncryptionSession = sinon.stub();
    const encryptedPrv = sjcl.encrypt(walletPassphrase, userKeyShare.toString('base64'));

    const result = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
      encryptedPrv,
    });

    sinon.assert.notCalled(mockBitgo.createEncryptionSession as sinon.SinonStub);
    sinon.assert.calledTwice(mockBitgo.encrypt as sinon.SinonStub);
    assert.ok(JSON.parse(result.encryptedRound1Session).ct, 'encryptedRound1Session should be an SJCL JSON blob');
    assert.ok(JSON.parse(result.encryptedUserGpgPrvKey).ct, 'encryptedUserGpgPrvKey should be an SJCL JSON blob');
  });

  it('should propagate the tx-only guard when transactions are missing', async () => {
    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound1Share({
          txRequest: { ...txRequest, transactions: undefined } as unknown as TxRequest,
          prv: userKeyShare.toString('base64'),
          walletPassphrase,
        }),
      /Unable to find transactions in txRequest/
    );
  });
});

describe('EddsaMPCv2Utils.createOfflineKeyGenRound1Share', () => {
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let userGpgKeyPair: pgp.SerializedKeyPair<string>;
  let backupGpgKeyPair: pgp.SerializedKeyPair<string>;
  let bitgoGpgKeyPair: pgp.SerializedKeyPair<string>;

  const walletPassphrase = 'testPass';

  before('generate GPG key pairs', async () => {
    userGpgKeyPair = await generateGPGKeyPair('ed25519');
    backupGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
  });

  beforeEach(() => {
    const sjclEncrypt = (params: { password: string; input: string; adata?: string }) => {
      const salt = randomBytes(8);
      const iv = randomBytes(16);
      return sjcl.encrypt(params.password, params.input, {
        salt: [bytesToWord(salt.subarray(0, 4)), bytesToWord(salt.subarray(4))],
        iv: [
          bytesToWord(iv.subarray(0, 4)),
          bytesToWord(iv.subarray(4, 8)),
          bytesToWord(iv.subarray(8, 12)),
          bytesToWord(iv.subarray(12, 16)),
        ],
        adata: params.adata,
      });
    };
    mockBitgo = {
      encrypt: sinon.stub().callsFake(async (params) => sjclEncrypt(params)),
      decrypt: sinon.stub().callsFake(async (params) => sjcl.decrypt(params.password, params.input)),
      getEnv: sinon.stub().returns('mock'),
    } as unknown as BitGoBase;

    const mockCoin = {
      getMPCAlgorithm: sinon.stub().returns('eddsa'),
    } as unknown as IBaseCoin;

    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin);
  });

  it('should produce valid signedMsg1 and encrypted round-1 session', async () => {
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);

    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
    });

    assert.ok(result.signedMsg1.message, 'signedMsg1.message should be set');
    assert.ok(
      result.signedMsg1.signature.includes('BEGIN PGP SIGNATURE'),
      'signedMsg1.signature should be PGP armored'
    );
    assert.ok(JSON.parse(result.encryptedRound1Session).ct, 'encryptedRound1Session should be an SJCL JSON blob');
  });

  it('encryptedRound1Session should only be decryptable with correct walletPassphrase', async () => {
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);

    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
    });

    const decrypted = sjcl.decrypt(walletPassphrase, result.encryptedRound1Session);
    const session = JSON.parse(decrypted);
    assert.ok(session.dkgSession, 'dkgSession should be persisted');
    assert.ok(session.ownMsgPayload, 'ownMsgPayload should be persisted');
    assert.strictEqual(typeof session.ownMsgFrom, 'number', 'ownMsgFrom should be a number');

    assert.throws(
      () => sjcl.decrypt('wrongpassphrase', result.encryptedRound1Session),
      'should throw on wrong passphrase'
    );
  });

  it('should restore DKG session and handle round-2 messages after round 1', async () => {
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);

    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
    });

    const decrypted = sjcl.decrypt(walletPassphrase, result.encryptedRound1Session);
    const { dkgSession, ownMsgPayload, ownMsgFrom } = JSON.parse(decrypted) as {
      dkgSession: string;
      ownMsgPayload: string;
      ownMsgFrom: number;
    };

    const restoredDkg = new EddsaMPSDkg.DKG(3, 2, MPCv2PartiesEnum.USER);
    await restoredDkg.restoreSession(dkgSession);

    const ownMsg1: MPSTypes.DeserializedMessage = {
      from: ownMsgFrom,
      payload: new Uint8Array(Buffer.from(ownMsgPayload, 'base64')),
    };
    assert.ok(ownMsg1.payload.length > 0, 'restored payload should be non-empty');

    const userGpgKey = await pgp.readKey({ armoredKey: userGpgKeyPair.publicKey });
    const rawBytes = await MPSComms.verifyMpsMessage(result.signedMsg1, userGpgKey);
    assert.ok(rawBytes.length > 0, 'signedMsg1 should verify against user GPG key');
  });

  describe('counterparty key generated on a machine with a clock ahead of ours', () => {
    let aheadCounterPartyPublicKey: string;

    before('generate a counterparty key dated ahead of the local clock', async () => {
      const { publicKey } = await pgp.generateKey({
        userIDs: [{ name: 'ahead-counterparty' }],
        curve: 'ed25519',
        format: 'armored',
        date: new Date(Date.now() + 5 * 60 * 1000),
      });
      aheadCounterPartyPublicKey = publicKey;
    });

    it('accepts it in round 1', async () => {
      const result = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
        walletPassphrase,
        encryptedUserGpgPrvKey: sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey),
        bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
        counterPartyGpgPubKey: aheadCounterPartyPublicKey,
      });
      assert.ok(result.signedMsg1.message, 'signedMsg1.message should be set');
    });

    it('accepts a BitGo key dated ahead of the local clock in round 1', async () => {
      const result = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
        walletPassphrase,
        encryptedUserGpgPrvKey: sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey),
        bitgoGpgPubKey: aheadCounterPartyPublicKey,
        counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      });
      assert.ok(result.signedMsg1.message, 'signedMsg1.message should be set');
    });
  });

  it('should reject invalid encryptedUserGpgPrvKey', async () => {
    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
          walletPassphrase,
          encryptedUserGpgPrvKey: sjcl.encrypt(walletPassphrase, 'not-a-gpg-key'),
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
        }),
      'should throw when GPG key cannot be parsed'
    );
  });

  it('USER and BACKUP partyId produce different encrypted session state', async () => {
    const userEncryptedGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);

    const userResult = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey: userEncryptedGpgPrvKey,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      partyId: MPCv2PartiesEnum.USER,
    });

    const backupEncryptedGpgPrvKey2 = sjcl.encrypt(walletPassphrase, backupGpgKeyPair.privateKey);
    const backupResult = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey: backupEncryptedGpgPrvKey2,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: userGpgKeyPair.publicKey,
      partyId: MPCv2PartiesEnum.BACKUP,
    });

    const userSession = JSON.parse(sjcl.decrypt(walletPassphrase, userResult.encryptedRound1Session));
    const backupSession = JSON.parse(sjcl.decrypt(walletPassphrase, backupResult.encryptedRound1Session));

    assert.strictEqual(userSession.ownMsgFrom, MPCv2PartiesEnum.USER);
    assert.strictEqual(backupSession.ownMsgFrom, MPCv2PartiesEnum.BACKUP);
    assert.notStrictEqual(userSession.dkgSession, backupSession.dkgSession, 'Sessions should differ between parties');

    // Sessions encrypted with party-bound adata — tampered adata fails CCM tag check
    const tamperedSession = (() => {
      const parsed = JSON.parse(userResult.encryptedRound1Session);
      parsed.adata = encodeURIComponent(`MPS_DKG_KEYGEN_ROUND1_STATE:${MPCv2PartiesEnum.BACKUP}`);
      return JSON.stringify(parsed);
    })();
    assert.throws(
      () => sjcl.decrypt(walletPassphrase, tamperedSession),
      'should fail to decrypt with wrong party adata'
    );
  });
});

/** Re-signs an MPS message as if the signer's clock were `date`, e.g. an HSM or OVC running ahead. */
async function resignAt(
  msg: MPSTypes.MPSSignedMessage,
  armoredPrivateKey: string,
  date: Date
): Promise<MPSTypes.MPSSignedMessage> {
  const signature = await pgp.sign({
    message: await pgp.createMessage({ binary: Buffer.from(msg.message, 'base64') }),
    signingKeys: await pgp.readPrivateKey({ armoredKey: armoredPrivateKey }),
    detached: true,
    date,
  });
  return { message: msg.message, signature: signature as string };
}

const FIVE_MINUTES_AHEAD = () => new Date(Date.now() + 5 * 60 * 1000);

describe('EddsaMPCv2Utils.createOfflineKeyGenRound2Share', () => {
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let userGpgKeyPair: pgp.SerializedKeyPair<string>;
  let backupGpgKeyPair: pgp.SerializedKeyPair<string>;
  let bitgoGpgKeyPair: pgp.SerializedKeyPair<string>;

  const walletPassphrase = 'testPass';

  before('generate GPG key pairs', async () => {
    userGpgKeyPair = await generateGPGKeyPair('ed25519');
    backupGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
  });

  function makeMockBitgo(): BitGoBase {
    const sjclEncrypt = (params: { password: string; input: string; adata?: string }) => {
      const salt = randomBytes(8);
      const iv = randomBytes(16);
      return sjcl.encrypt(params.password, params.input, {
        salt: [bytesToWord(salt.subarray(0, 4)), bytesToWord(salt.subarray(4))],
        iv: [
          bytesToWord(iv.subarray(0, 4)),
          bytesToWord(iv.subarray(4, 8)),
          bytesToWord(iv.subarray(8, 12)),
          bytesToWord(iv.subarray(12, 16)),
        ],
        adata: params.adata,
      });
    };
    return {
      encrypt: sinon.stub().callsFake(async (params) => sjclEncrypt(params)),
      decrypt: sinon.stub().callsFake(async (params) => sjcl.decrypt(params.password, params.input)),
      getEnv: sinon.stub().returns('mock'),
    } as unknown as BitGoBase;
  }

  beforeEach(() => {
    mockBitgo = makeMockBitgo();
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin);
  });

  async function runRound1(partyId: MPCv2PartiesEnum.USER | MPCv2PartiesEnum.BACKUP = MPCv2PartiesEnum.USER): Promise<{
    result: { signedMsg1: MPSTypes.MPSSignedMessage; encryptedRound1Session: string };
    ownGpgKeyPair: pgp.SerializedKeyPair<string>;
    counterPartyGpgKeyPair: pgp.SerializedKeyPair<string>;
  }> {
    const ownGpgKeyPair = partyId === MPCv2PartiesEnum.USER ? userGpgKeyPair : backupGpgKeyPair;
    const counterPartyGpgKeyPair = partyId === MPCv2PartiesEnum.USER ? backupGpgKeyPair : userGpgKeyPair;
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, ownGpgKeyPair.privateKey);
    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: counterPartyGpgKeyPair.publicKey,
      partyId,
    });
    return { result, ownGpgKeyPair, counterPartyGpgKeyPair };
  }

  async function buildCounterPartyAndBitgoMsgs(
    _userRound1Result: MPSTypes.MPSSignedMessage,
    backupRound1Result: MPSTypes.MPSSignedMessage
  ): Promise<{ bitgoMsg1: MPSTypes.MPSSignedMessage; counterPartyMsg1ForUser: MPSTypes.MPSSignedMessage }> {
    const bitgoGpgPrivKey = await pgp.readPrivateKey({ armoredKey: bitgoGpgKeyPair.privateKey });

    const userGpgPubKeyObj = await pgp.readKey({ armoredKey: userGpgKeyPair.publicKey });
    const userPk = await MPSComms.extractEd25519PublicKey(userGpgPubKeyObj);

    const backupGpgPubKeyObj = await pgp.readKey({ armoredKey: backupGpgKeyPair.publicKey });
    const backupPk = await MPSComms.extractEd25519PublicKey(backupGpgPubKeyObj);

    const bitgoDkg = new EddsaMPSDkg.DKG(3, 2, MPCv2PartiesEnum.BITGO);
    await bitgoDkg.initDkg((await MPSComms.extractEd25519KeyPair(bitgoGpgPrivKey))[1], [userPk, backupPk]);
    const bitgoRawMsg1 = bitgoDkg.getFirstMessage();
    const bitgoMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoRawMsg1.payload), bitgoGpgPrivKey);

    return { bitgoMsg1, counterPartyMsg1ForUser: backupRound1Result };
  }

  it('Round1 → Round2 produces valid { signedMsg2, encryptedRound2Session }', async () => {
    // Run round 1 for all three parties
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);

    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);
    const { bitgoMsg1, counterPartyMsg1ForUser } = await buildCounterPartyAndBitgoMsgs(
      userRound1.signedMsg1,
      backupRound1.signedMsg1
    );

    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      encryptedRound1Session: userRound1.encryptedRound1Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      bitgoMsg1,
      counterPartyMsg1: counterPartyMsg1ForUser,
    });

    assert.ok(result.signedMsg2.message, 'signedMsg2.message should be set');
    assert.ok(
      result.signedMsg2.signature.includes('BEGIN PGP SIGNATURE'),
      'signedMsg2.signature should be PGP armored'
    );
    assert.ok(JSON.parse(result.encryptedRound2Session).ct, 'encryptedRound2Session should be an SJCL JSON blob');

    const sessionPayload = JSON.parse(sjcl.decrypt(walletPassphrase, result.encryptedRound2Session));
    assert.ok(sessionPayload.dkgSession, 'dkgSession should be persisted for finalize');
    assert.ok(sessionPayload.ownMsgPayload, 'ownMsgPayload should be persisted for finalize');
    assert.strictEqual(typeof sessionPayload.ownMsgFrom, 'number', 'ownMsgFrom should be a number');
  });

  it('encryptedRound2Session should only be decryptable with correct walletPassphrase', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);
    const { bitgoMsg1, counterPartyMsg1ForUser } = await buildCounterPartyAndBitgoMsgs(
      userRound1.signedMsg1,
      backupRound1.signedMsg1
    );

    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      encryptedRound1Session: userRound1.encryptedRound1Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      bitgoMsg1,
      counterPartyMsg1: counterPartyMsg1ForUser,
    });

    assert.throws(
      () => sjcl.decrypt('wrongpassphrase', result.encryptedRound2Session),
      'should fail to decrypt with wrong passphrase'
    );
  });

  it('should reject tampered incoming messages (signature verification failure)', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);
    const { bitgoMsg1 } = await buildCounterPartyAndBitgoMsgs(userRound1.signedMsg1, backupRound1.signedMsg1);

    const tamperedMsg: MPSTypes.MPSSignedMessage = {
      message: Buffer.from('tampered').toString('base64'),
      signature: '-----BEGIN PGP SIGNATURE-----\n\nINVALID\n-----END PGP SIGNATURE-----\n',
    };

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
          walletPassphrase,
          encryptedUserGpgPrvKey,
          encryptedRound1Session: userRound1.encryptedRound1Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg1,
          counterPartyMsg1: tamperedMsg,
        }),
      'should throw on tampered counterParty message'
    );
  });

  it('should reject wrong walletPassphrase for session decryption', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);
    const { bitgoMsg1, counterPartyMsg1ForUser } = await buildCounterPartyAndBitgoMsgs(
      userRound1.signedMsg1,
      backupRound1.signedMsg1
    );

    const wrongPassphraseBitgo = makeMockBitgo();
    (wrongPassphraseBitgo.decrypt as sinon.SinonStub).callsFake(() => {
      throw new Error('ccm: tag does not match');
    });
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    const utilsWrongPass = new EddsaMPCv2Utils(wrongPassphraseBitgo, mockCoin);

    await assert.rejects(
      () =>
        utilsWrongPass.createOfflineKeyGenRound2Share({
          walletPassphrase: 'wrongpassphrase',
          encryptedUserGpgPrvKey,
          encryptedRound1Session: userRound1.encryptedRound1Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg1,
          counterPartyMsg1: counterPartyMsg1ForUser,
        }),
      /ccm: tag does not match/
    );
  });

  it('should reject non-BitGo pub key when env requires BitGo pub key config', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);
    const { bitgoMsg1, counterPartyMsg1ForUser } = await buildCounterPartyAndBitgoMsgs(
      userRound1.signedMsg1,
      backupRound1.signedMsg1
    );

    const prodMockBitgo = makeMockBitgo();
    (prodMockBitgo.getEnv as sinon.SinonStub).returns('prod');
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    const prodUtils = new EddsaMPCv2Utils(prodMockBitgo, mockCoin);

    await assert.rejects(
      () =>
        prodUtils.createOfflineKeyGenRound2Share({
          walletPassphrase,
          encryptedUserGpgPrvKey,
          encryptedRound1Session: userRound1.encryptedRound1Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg1,
          counterPartyMsg1: counterPartyMsg1ForUser,
        }),
      /Invalid BitGo GPG public key/
    );
  });

  it('Round1 → Round2 with explicit partyId (backup) produces valid { signedMsg2, encryptedRound2Session }', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const { bitgoMsg1 } = await buildCounterPartyAndBitgoMsgs(userRound1.signedMsg1, backupRound1.signedMsg1);

    const encryptedBackupGpgPrvKey = sjcl.encrypt(walletPassphrase, backupGpgKeyPair.privateKey);
    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
      walletPassphrase,
      encryptedUserGpgPrvKey: encryptedBackupGpgPrvKey,
      encryptedRound1Session: backupRound1.encryptedRound1Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: userGpgKeyPair.publicKey,
      bitgoMsg1,
      counterPartyMsg1: userRound1.signedMsg1,
      partyId: MPCv2PartiesEnum.BACKUP,
    });

    assert.ok(result.signedMsg2.message, 'signedMsg2.message should be set');
    const sessionPayload = JSON.parse(sjcl.decrypt(walletPassphrase, result.encryptedRound2Session));
    assert.strictEqual(sessionPayload.ownMsgFrom, MPCv2PartiesEnum.BACKUP, 'ownMsgFrom should be the backup party');
  });

  it('accepts round 1 messages signed by clocks ahead of this machine', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const { bitgoMsg1 } = await buildCounterPartyAndBitgoMsgs(userRound1.signedMsg1, backupRound1.signedMsg1);
    const ahead = FIVE_MINUTES_AHEAD();

    const result = await eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
      walletPassphrase,
      encryptedUserGpgPrvKey: sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey),
      encryptedRound1Session: userRound1.encryptedRound1Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      bitgoMsg1: await resignAt(bitgoMsg1, bitgoGpgKeyPair.privateKey, ahead),
      counterPartyMsg1: await resignAt(backupRound1.signedMsg1, backupGpgKeyPair.privateKey, ahead),
    });

    assert.ok(result.signedMsg2.message, 'signedMsg2.message should be set');
  });

  it('rejects a round 1 session encrypted for a different party', async () => {
    const { result: userRound1 } = await runRound1(MPCv2PartiesEnum.USER);
    const { result: backupRound1 } = await runRound1(MPCv2PartiesEnum.BACKUP);
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey);
    const { bitgoMsg1, counterPartyMsg1ForUser } = await buildCounterPartyAndBitgoMsgs(
      userRound1.signedMsg1,
      backupRound1.signedMsg1
    );

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
          walletPassphrase,
          encryptedUserGpgPrvKey,
          encryptedRound1Session: backupRound1.encryptedRound1Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg1,
          counterPartyMsg1: counterPartyMsg1ForUser,
        }),
      /Adata does not match cyphertext adata/
    );
  });
});

describe('EddsaMPCv2Utils.createOfflineKeyGenFinalizeShare', () => {
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let userGpgKeyPair: pgp.SerializedKeyPair<string>;
  let backupGpgKeyPair: pgp.SerializedKeyPair<string>;
  let bitgoGpgKeyPair: pgp.SerializedKeyPair<string>;

  const walletPassphrase = 'testPass';

  before('generate GPG key pairs', async () => {
    userGpgKeyPair = await generateGPGKeyPair('ed25519');
    backupGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
  });

  function makeMockBitgo(): BitGoBase {
    const sjclEncrypt = (params: { password: string; input: string; adata?: string }) => {
      const salt = randomBytes(8);
      const iv = randomBytes(16);
      return sjcl.encrypt(params.password, params.input, {
        salt: [bytesToWord(salt.subarray(0, 4)), bytesToWord(salt.subarray(4))],
        iv: [
          bytesToWord(iv.subarray(0, 4)),
          bytesToWord(iv.subarray(4, 8)),
          bytesToWord(iv.subarray(8, 12)),
          bytesToWord(iv.subarray(12, 16)),
        ],
        adata: params.adata,
      });
    };
    return {
      encrypt: sinon.stub().callsFake(async (params) => sjclEncrypt(params)),
      decrypt: sinon.stub().callsFake(async (params) => sjcl.decrypt(params.password, params.input)),
      getEnv: sinon.stub().returns('mock'),
    } as unknown as BitGoBase;
  }

  beforeEach(() => {
    mockBitgo = makeMockBitgo();
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin);
  });

  async function runRound1(partyId: MPCv2PartiesEnum.USER | MPCv2PartiesEnum.BACKUP): Promise<{
    signedMsg1: MPSTypes.MPSSignedMessage;
    encryptedRound1Session: string;
  }> {
    const ownGpgKeyPair = partyId === MPCv2PartiesEnum.USER ? userGpgKeyPair : backupGpgKeyPair;
    const counterPartyGpgKeyPair = partyId === MPCv2PartiesEnum.USER ? backupGpgKeyPair : userGpgKeyPair;
    const encryptedUserGpgPrvKey = sjcl.encrypt(walletPassphrase, ownGpgKeyPair.privateKey);
    return eddsaMPCv2Utils.createOfflineKeyGenRound1Share({
      walletPassphrase,
      encryptedUserGpgPrvKey,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: counterPartyGpgKeyPair.publicKey,
      partyId,
    });
  }

  /**
   * Drives the full 3-party DKG: user and backup through the SDK round 1/2 methods, BitGo
   * (standing in for Wallet Platform) through its own DKG rounds. Returns what each party
   * needs to finalize.
   */
  async function runFullProtocol(): Promise<{
    userRound2: { signedMsg2: MPSTypes.MPSSignedMessage; encryptedRound2Session: string };
    backupRound2: { signedMsg2: MPSTypes.MPSSignedMessage; encryptedRound2Session: string };
    bitgoMsg2: MPSTypes.MPSSignedMessage;
    bitgoCommonKeychain: string;
  }> {
    const userRound1 = await runRound1(MPCv2PartiesEnum.USER);
    const backupRound1 = await runRound1(MPCv2PartiesEnum.BACKUP);

    const userKeyObj = await pgp.readKey({ armoredKey: userGpgKeyPair.publicKey });
    const backupKeyObj = await pgp.readKey({ armoredKey: backupGpgKeyPair.publicKey });
    const bitgoGpgPrvKey = await pgp.readPrivateKey({ armoredKey: bitgoGpgKeyPair.privateKey });
    const [, bitgoSk] = await MPSComms.extractEd25519KeyPair(bitgoGpgPrvKey);
    const userPk = await MPSComms.extractEd25519PublicKey(userKeyObj);
    const backupPk = await MPSComms.extractEd25519PublicKey(backupKeyObj);

    const bitgoDkg = new EddsaMPSDkg.DKG(3, 2, MPCv2PartiesEnum.BITGO);
    await bitgoDkg.initDkg(bitgoSk, [userPk, backupPk]);

    const bitgoOwnMsg1 = bitgoDkg.getFirstMessage();
    const bitgoMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoOwnMsg1.payload), bitgoGpgPrvKey);

    const userRound2 = await eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
      walletPassphrase,
      encryptedUserGpgPrvKey: sjcl.encrypt(walletPassphrase, userGpgKeyPair.privateKey),
      encryptedRound1Session: userRound1.encryptedRound1Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      bitgoMsg1,
      counterPartyMsg1: backupRound1.signedMsg1,
    });
    const backupRound2 = await eddsaMPCv2Utils.createOfflineKeyGenRound2Share({
      walletPassphrase,
      encryptedUserGpgPrvKey: sjcl.encrypt(walletPassphrase, backupGpgKeyPair.privateKey),
      encryptedRound1Session: backupRound1.encryptedRound1Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: userGpgKeyPair.publicKey,
      bitgoMsg1,
      counterPartyMsg1: userRound1.signedMsg1,
      partyId: MPCv2PartiesEnum.BACKUP,
    });

    const bitgoRound2Msgs = bitgoDkg.handleIncomingMessages([
      { from: MPCv2PartiesEnum.BITGO, payload: new Uint8Array(bitgoOwnMsg1.payload) },
      {
        from: MPCv2PartiesEnum.USER,
        payload: new Uint8Array(await MPSComms.verifyMpsMessage(userRound1.signedMsg1, userKeyObj)),
      },
      {
        from: MPCv2PartiesEnum.BACKUP,
        payload: new Uint8Array(await MPSComms.verifyMpsMessage(backupRound1.signedMsg1, backupKeyObj)),
      },
    ]);
    assert.strictEqual(bitgoRound2Msgs.length, 1, 'BitGo DKG round 2 should produce exactly one message');
    const bitgoMsg2 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoRound2Msgs[0].payload), bitgoGpgPrvKey);

    const bitgoFinalMsgs = bitgoDkg.handleIncomingMessages([
      { from: MPCv2PartiesEnum.BITGO, payload: new Uint8Array(bitgoRound2Msgs[0].payload) },
      {
        from: MPCv2PartiesEnum.USER,
        payload: new Uint8Array(await MPSComms.verifyMpsMessage(userRound2.signedMsg2, userKeyObj)),
      },
      {
        from: MPCv2PartiesEnum.BACKUP,
        payload: new Uint8Array(await MPSComms.verifyMpsMessage(backupRound2.signedMsg2, backupKeyObj)),
      },
    ]);
    assert.strictEqual(bitgoFinalMsgs.length, 0, 'BitGo DKG finalize should produce no messages');

    return { userRound2, backupRound2, bitgoMsg2, bitgoCommonKeychain: bitgoDkg.getCommonKeychain() };
  }

  it('Round1 → Round2 → Finalize produces valid { commonKeychain, keyShare }', async () => {
    const reducedKeyShareSpy = sinon.spy(EddsaMPSDkg.DKG.prototype, 'getReducedKeyShare');
    try {
      const { userRound2, backupRound2, bitgoMsg2, bitgoCommonKeychain } = await runFullProtocol();

      const userFinalize = await eddsaMPCv2Utils.createOfflineKeyGenFinalizeShare({
        walletPassphrase,
        encryptedRound2Session: userRound2.encryptedRound2Session,
        bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
        counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
        bitgoMsg2,
        counterPartyMsg2: backupRound2.signedMsg2,
        bitgoCommonKeychain,
      });
      assert.strictEqual(userFinalize.commonKeychain, bitgoCommonKeychain);
      assert.ok(Buffer.from(userFinalize.keyShare, 'base64').length > 0, 'keyShare should be valid base64');

      const backupFinalize = await eddsaMPCv2Utils.createOfflineKeyGenFinalizeShare({
        walletPassphrase,
        encryptedRound2Session: backupRound2.encryptedRound2Session,
        bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
        counterPartyGpgPubKey: userGpgKeyPair.publicKey,
        bitgoMsg2,
        counterPartyMsg2: userRound2.signedMsg2,
        bitgoCommonKeychain,
        partyId: MPCv2PartiesEnum.BACKUP,
      });
      assert.strictEqual(backupFinalize.commonKeychain, bitgoCommonKeychain);
      assert.notStrictEqual(userFinalize.keyShare, backupFinalize.keyShare);
    } finally {
      reducedKeyShareSpy.restore();
    }
    sinon.assert.notCalled(reducedKeyShareSpy);
  });

  it('accepts round 2 messages signed by clocks ahead of this machine', async () => {
    const { userRound2, backupRound2, bitgoMsg2, bitgoCommonKeychain } = await runFullProtocol();
    const ahead = FIVE_MINUTES_AHEAD();

    const userFinalize = await eddsaMPCv2Utils.createOfflineKeyGenFinalizeShare({
      walletPassphrase,
      encryptedRound2Session: userRound2.encryptedRound2Session,
      bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
      counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
      bitgoMsg2: await resignAt(bitgoMsg2, bitgoGpgKeyPair.privateKey, ahead),
      counterPartyMsg2: await resignAt(backupRound2.signedMsg2, backupGpgKeyPair.privateKey, ahead),
      bitgoCommonKeychain,
    });

    assert.strictEqual(userFinalize.commonKeychain, bitgoCommonKeychain);
  });

  it('rejects mismatched bitgoCommonKeychain', async () => {
    const { userRound2, backupRound2, bitgoMsg2 } = await runFullProtocol();
    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineKeyGenFinalizeShare({
          walletPassphrase,
          encryptedRound2Session: userRound2.encryptedRound2Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg2,
          counterPartyMsg2: backupRound2.signedMsg2,
          bitgoCommonKeychain: 'mismatchedCommonKeychain',
        }),
      /Common keychains do not match/
    );
  });

  it('rejects a round 2 session encrypted for a different party', async () => {
    const { userRound2, backupRound2, bitgoMsg2 } = await runFullProtocol();
    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineKeyGenFinalizeShare({
          walletPassphrase,
          encryptedRound2Session: userRound2.encryptedRound2Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg2,
          counterPartyMsg2: backupRound2.signedMsg2,
          bitgoCommonKeychain: 'unused',
          partyId: MPCv2PartiesEnum.BACKUP,
        }),
      /Adata does not match cyphertext adata/
    );
  });

  it('rejects wrong walletPassphrase for round 2 session decryption', async () => {
    const { userRound2, backupRound2, bitgoMsg2, bitgoCommonKeychain } = await runFullProtocol();
    const wrongPassphraseBitgo = makeMockBitgo();
    (wrongPassphraseBitgo.decrypt as sinon.SinonStub).callsFake(() => {
      throw new Error('ccm: tag does not match');
    });
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    const utilsWrongPass = new EddsaMPCv2Utils(wrongPassphraseBitgo, mockCoin);

    await assert.rejects(
      () =>
        utilsWrongPass.createOfflineKeyGenFinalizeShare({
          walletPassphrase: 'wrongpassphrase',
          encryptedRound2Session: userRound2.encryptedRound2Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg2,
          counterPartyMsg2: backupRound2.signedMsg2,
          bitgoCommonKeychain,
        }),
      /ccm: tag does not match/
    );
  });

  it('rejects tampered round 2 messages (signature verification failure)', async () => {
    const { userRound2, bitgoMsg2 } = await runFullProtocol();
    const tamperedMsg: MPSTypes.MPSSignedMessage = {
      message: Buffer.from('tampered').toString('base64'),
      signature: '-----BEGIN PGP SIGNATURE-----\n\nINVALID\n-----END PGP SIGNATURE-----\n',
    };
    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineKeyGenFinalizeShare({
          walletPassphrase,
          encryptedRound2Session: userRound2.encryptedRound2Session,
          bitgoGpgPubKey: bitgoGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg2,
          counterPartyMsg2: tamperedMsg,
          bitgoCommonKeychain: 'unused',
        }),
      'should throw on tampered round 2 message'
    );
  });

  it('should reject non-BitGo pub key when env requires BitGo pub key config', async () => {
    const { userRound2, backupRound2, bitgoMsg2, bitgoCommonKeychain } = await runFullProtocol();
    const prodMockBitgo = makeMockBitgo();
    (prodMockBitgo.getEnv as sinon.SinonStub).returns('prod');
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    const prodUtils = new EddsaMPCv2Utils(prodMockBitgo, mockCoin);

    await assert.rejects(
      () =>
        prodUtils.createOfflineKeyGenFinalizeShare({
          walletPassphrase,
          encryptedRound2Session: userRound2.encryptedRound2Session,
          bitgoGpgPubKey: backupGpgKeyPair.publicKey,
          counterPartyGpgPubKey: backupGpgKeyPair.publicKey,
          bitgoMsg2,
          counterPartyMsg2: backupRound2.signedMsg2,
          bitgoCommonKeychain,
        }),
      /Invalid BitGo GPG public key/
    );
  });
});

describe('EddsaMPCv2Utils.createOfflineRound2Share', () => {
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let userKeyShare: Buffer;
  let bitgoKeyShare: Buffer;
  let bitgoGpgKeyPair: pgp.SerializedKeyPair<string>;
  let bitgoGpgPrivKey: pgp.PrivateKey;

  const walletPassphrase = 'testPass';
  const signableHex = 'deadbeef';
  const derivationPath = 'm/0/0';
  const expectedAdata = `${signableHex}:${derivationPath}`;

  const baseTxRequest: TxRequest = {
    txRequestId: 'txreq-eddsa-round2',
    walletId: 'wallet-eddsa-round2',
    enterpriseId: 'enterprise-eddsa-round2',
    apiVersion: 'full',
    transactions: [
      {
        unsignedTx: {
          signableHex,
          derivationPath,
          serializedTxHex: signableHex,
        },
        signatureShares: [],
      },
    ],
    intent: { intentType: 'payment' },
    unsignedTxs: [],
  } as unknown as TxRequest;

  before('generate EdDSA key shares and GPG keys', async () => {
    const [userDkg, , bitgoDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    userKeyShare = userDkg.getKeyShare();
    bitgoKeyShare = bitgoDkg.getKeyShare();

    bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgPrivKey = await pgp.readPrivateKey({ armoredKey: bitgoGpgKeyPair.privateKey });
  });

  beforeEach(() => {
    mockBitgo = {
      encrypt: sinon.stub().callsFake(async (params) => {
        const salt = randomBytes(8);
        const iv = randomBytes(16);
        return sjcl.encrypt(params.password, params.input, {
          salt: [bytesToWord(salt.subarray(0, 4)), bytesToWord(salt.subarray(4))],
          iv: [
            bytesToWord(iv.subarray(0, 4)),
            bytesToWord(iv.subarray(4, 8)),
            bytesToWord(iv.subarray(8, 12)),
            bytesToWord(iv.subarray(12, 16)),
          ],
          adata: params.adata,
        });
      }),
      decrypt: sinon.stub().callsFake(async (params) => sjcl.decrypt(params.password, params.input)),
      getEnv: sinon.stub().returns('mock'),
    } as unknown as BitGoBase;

    const mockCoin = {
      getMPCAlgorithm: sinon.stub().returns('eddsa'),
    } as unknown as IBaseCoin;

    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin);
  });

  it('should reject a replayed encryptedRound1Session', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    const params = {
      txRequest: txRequestRound1,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound1Session: round1.encryptedRound1Session,
    };
    await eddsaMPCv2Utils.createOfflineRound2Share(params);

    await assert.rejects(
      () => eddsaMPCv2Utils.createOfflineRound2Share(params),
      /Session state has already been used; replay is not allowed/
    );

    // Reformatting the envelope JSON (whitespace, key order, extra field) must not mint
    // a fresh digest for the same ciphertext: the digest covers iv/salt/ct only.
    const reformatted = JSON.stringify(
      { extraField: 'ignored', ...JSON.parse(params.encryptedRound1Session) },
      null,
      2
    );
    await assert.rejects(
      () => eddsaMPCv2Utils.createOfflineRound2Share({ ...params, encryptedRound1Session: reformatted }),
      /Session state has already been used; replay is not allowed/
    );
  });

  it('should reject session envelopes with non-canonical base64 iv or ct', async () => {
    // A canonical v1 envelope: valid base64 iv/ct that would pass the digest gate.
    const envelope = {
      v: 1,
      ts: 64,
      salt: randomBytes(8).toString('base64'),
      iv: randomBytes(16).toString('base64'),
      ct: randomBytes(32).toString('base64'),
      adata: 'MPS_DSG_SIGNING_ROUND1_STATE:deadbeef:m/0/0',
    };
    // '=' inserted inside ct: Node's decoder stops at it while the SJCL fallback
    // decoder strips it, so such a blob decrypts identically and must be rejected.
    const embeddedEquals = { ...envelope, ct: envelope.ct.slice(0, 8) + '=' + envelope.ct.slice(8) };
    // extra trailing bytes on the iv (iv-extension) and internal whitespace are
    // likewise decrypt-equivalent mutations that must fail the canonical check.
    const ivExtended = { ...envelope, iv: envelope.iv + 'AA==' };
    const whitespace = { ...envelope, iv: envelope.iv.slice(0, 4) + ' ' + envelope.iv.slice(4) };
    for (const mutated of [embeddedEquals, ivExtended, whitespace]) {
      await assert.rejects(
        () =>
          eddsaMPCv2Utils.createOfflineRound2Share({
            txRequest: baseTxRequest,
            walletPassphrase,
            bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
            encryptedUserGpgPrvKey: 'unused',
            encryptedRound1Session: JSON.stringify(mutated),
          }),
        /Session state is not a valid encrypted session envelope/
      );
    }
  });

  it('should reject an encryptedRound1Session that does not parse', async () => {
    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: baseTxRequest,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: 'unused',
          encryptedRound1Session: 'not-json',
        }),
      /Session state is not a valid encrypted session envelope/
    );
  });

  it('should reject non-BitGo GPG key when env requires BitGo pub key config', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    const prodMockBitgo = {
      ...mockBitgo,
      getEnv: sinon.stub().returns('prod'),
    } as unknown as BitGoBase;
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    const prodUtils = new EddsaMPCv2Utils(prodMockBitgo, mockCoin);

    await assert.rejects(
      () =>
        prodUtils.createOfflineRound2Share({
          txRequest: txRequestRound1,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound1Session: round1.encryptedRound1Session,
        }),
      /Invalid BitGo GPG public key/
    );
  });

  it('should invoke markSessionConsumed only after the session authenticates', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    const markConsumed = sinon.spy();
    // A failed round (wrong passphrase) must not reach the durable registry.
    await assert.rejects(() =>
      eddsaMPCv2Utils.createOfflineRound2Share({
        txRequest: txRequestRound1,
        walletPassphrase: 'wrongPassphrase',
        bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
        encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
        encryptedRound1Session: round1.encryptedRound1Session,
        markSessionConsumed: markConsumed,
      })
    );
    assert.strictEqual(markConsumed.callCount, 0);

    await eddsaMPCv2Utils.createOfflineRound2Share({
      txRequest: txRequestRound1,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound1Session: round1.encryptedRound1Session,
      markSessionConsumed: markConsumed,
    });
    assert.strictEqual(markConsumed.callCount, 1);
  });

  it('should create a round-2 share from offline round 1', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    const round2 = await eddsaMPCv2Utils.createOfflineRound2Share({
      txRequest: txRequestRound1,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound1Session: round1.encryptedRound1Session,
    });

    assert.strictEqual(round2.signatureShareRound2.from, SignatureShareType.USER);
    assert.strictEqual(round2.signatureShareRound2.to, SignatureShareType.BITGO);

    const parsedShare = decodeWithCodec(
      EddsaMPCv2SignatureShareRound2Input,
      JSON.parse(round2.signatureShareRound2.share),
      'EddsaMPCv2SignatureShareRound2Input'
    );
    assert.strictEqual(parsedShare.type, 'round2Input');
    assert.ok(parsedShare.data.msg2.message, 'msg2.message should be set');
    assert.ok(parsedShare.data.msg2.signature, 'msg2.signature should be set');

    const encryptedRound2Session = JSON.parse(round2.encryptedRound2Session);
    assert.match(
      decodeURIComponent(encryptedRound2Session.adata),
      new RegExp(`^MPS_DSG_SIGNING_ROUND2_STATE:\\d+:${expectedAdata}$`)
    );

    const sessionPayload = JSON.parse(sjcl.decrypt(walletPassphrase, round2.encryptedRound2Session));
    assert.ok(sessionPayload.dsgSession, 'dsgSession should be persisted for round 3');
    assert.ok(sessionPayload.userMsgPayload, 'userMsgPayload should be persisted for round 3');
  });

  it('should use v2 decryption when encryptedRound1Session is a v2 envelope', async () => {
    const encrypt = sinon.stub().callsFake((input: string, adata: string) =>
      Promise.resolve(
        JSON.stringify({
          v: 2,
          iv: randomBytes(12).toString('base64'),
          hkdfSalt: randomBytes(16).toString('base64'),
          ct: Buffer.from(input, 'utf8').toString('base64'),
          adata,
        })
      )
    );
    const destroy = sinon.stub();
    const createEncryptionSession = sinon.stub().resolves({ encrypt, destroy });
    mockBitgo.createEncryptionSession = createEncryptionSession;

    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
      encryptedPrv: JSON.stringify({ v: 2 }),
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    const decrypt = sinon.stub().callsFake(async (params: { input: string }) => {
      const envelope = JSON.parse(params.input);
      if (envelope.v === 2) {
        return Buffer.from(envelope.ct, 'base64').toString('utf8');
      }
      return envelope.input;
    });
    mockBitgo.decrypt = decrypt;

    const round2 = await eddsaMPCv2Utils.createOfflineRound2Share({
      txRequest: txRequestRound1,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound1Session: round1.encryptedRound1Session,
    });

    sinon.assert.called(mockBitgo.decrypt as sinon.SinonStub);
    assert.strictEqual(round2.signatureShareRound2.from, SignatureShareType.USER);

    const encryptedRound2Session = JSON.parse(round2.encryptedRound2Session);
    assert.strictEqual(encryptedRound2Session.v, 2);
    assert.match(encryptedRound2Session.adata, new RegExp(`^MPS_DSG_SIGNING_ROUND2_STATE:\\d+:${expectedAdata}$`));
  });

  it('should reject an expired encryptedRound1Session', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    // The validator runs before decryption, so rewriting the stamped adata in the
    // envelope is enough to exercise the expiry path.
    const expiredAdata = `MPS_DSG_SIGNING_ROUND1_STATE:${
      Date.now() - 31 * 24 * 3600 * 1000
    }:${signableHex}:${derivationPath}`;
    const expiredEnvelope = { ...JSON.parse(round1.encryptedRound1Session), adata: expiredAdata };

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: txRequestRound1,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound1Session: JSON.stringify(expiredEnvelope),
        }),
      /Encrypted session envelope has expired; restart the signing session/
    );
  });

  it('should reject tampered encryptedRound1Session adata', async () => {
    const otherTxRequest: TxRequest = {
      ...baseTxRequest,
      transactions: [
        {
          unsignedTx: {
            signableHex: 'cafebabe',
            derivationPath: 'm/1/2',
            serializedTxHex: 'cafebabe',
          },
          signatureShares: [],
        },
      ],
    } as unknown as TxRequest;

    const round1Other = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: otherTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: txRequestRound1,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound1Session: round1Other.encryptedRound1Session,
        }),
      /Adata does not match cyphertext adata/
    );
  });

  it('should reject tampered encryptedUserGpgPrvKey adata', async () => {
    const otherTxRequest: TxRequest = {
      ...baseTxRequest,
      transactions: [
        {
          unsignedTx: {
            signableHex: 'cafebabe',
            derivationPath: 'm/1/2',
            serializedTxHex: 'cafebabe',
          },
          signatureShares: [],
        },
      ],
    } as unknown as TxRequest;

    const round1Other = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: otherTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const messageBuffer = Buffer.from(signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(baseTxRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: txRequestRound1,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1Other.encryptedUserGpgPrvKey,
          encryptedRound1Session: round1.encryptedRound1Session,
        }),
      /Adata does not match cyphertext adata/
    );
  });

  it('should reject when BitGo signature share is missing', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    const baseTransaction = assertSingleTransaction(baseTxRequest);
    const txRequestNoBitgoShare: TxRequest = {
      ...baseTxRequest,
      transactions: [
        {
          ...baseTransaction,
          signatureShares: [round1.signatureShareRound1],
        },
      ],
    };

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: txRequestNoBitgoShare,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound1Session: round1.encryptedRound1Session,
        }),
      /Missing BitGo round1Output signature share/
    );
  });

  it('should propagate the tx-only guard when transactions are missing', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: { ...baseTxRequest, transactions: undefined } as unknown as TxRequest,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound1Session: round1.encryptedRound1Session,
        }),
      /Unable to find transactions in txRequest/
    );
  });

  it('should reject when transactions array is empty', async () => {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest: baseTxRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
    });

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound2Share({
          txRequest: { ...baseTxRequest, transactions: [] },
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound1Session: round1.encryptedRound1Session,
        }),
      /Unable to find transactions in txRequest/
    );
  });
});

describe('EddsaMPCv2Utils.createOfflineRound3Share', () => {
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let userKeyShare: Buffer;
  let bitgoKeyShare: Buffer;
  let bitgoGpgKeyPair: pgp.SerializedKeyPair<string>;
  let bitgoGpgPrivKey: pgp.PrivateKey;

  const walletPassphrase = 'testPass';
  const signableHex = 'deadbeef';
  const derivationPath = 'm/0/0';

  const baseTxRequest: TxRequest = {
    txRequestId: 'txreq-eddsa-round3',
    walletId: 'wallet-eddsa-round3',
    enterpriseId: 'enterprise-eddsa-round3',
    apiVersion: 'full',
    transactions: [
      {
        unsignedTx: {
          signableHex,
          derivationPath,
          serializedTxHex: signableHex,
        },
        signatureShares: [],
      },
    ],
    intent: { intentType: 'payment' },
    unsignedTxs: [],
  } as unknown as TxRequest;

  before('generate EdDSA key shares and GPG keys', async () => {
    const [userDkg, , bitgoDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    userKeyShare = userDkg.getKeyShare();
    bitgoKeyShare = bitgoDkg.getKeyShare();

    bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgPrivKey = await pgp.readPrivateKey({ armoredKey: bitgoGpgKeyPair.privateKey });
  });

  beforeEach(() => {
    mockBitgo = {
      encrypt: sinon.stub().callsFake(async (params) => {
        const salt = randomBytes(8);
        const iv = randomBytes(16);
        return sjcl.encrypt(params.password, params.input, {
          salt: [bytesToWord(salt.subarray(0, 4)), bytesToWord(salt.subarray(4))],
          iv: [
            bytesToWord(iv.subarray(0, 4)),
            bytesToWord(iv.subarray(4, 8)),
            bytesToWord(iv.subarray(8, 12)),
            bytesToWord(iv.subarray(12, 16)),
          ],
          adata: params.adata,
        });
      }),
      decrypt: sinon.stub().callsFake(async (params) => sjcl.decrypt(params.password, params.input)),
      getEnv: sinon.stub().returns('mock'),
    } as unknown as BitGoBase;

    const mockCoin = {
      getMPCAlgorithm: sinon.stub().returns('eddsa'),
    } as unknown as IBaseCoin;

    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin);
  });

  it('should reject a replayed encryptedRound2Session', async () => {
    const { round1, round2, txRequestRound2 } = await createRound2Flow(baseTxRequest);

    const params = {
      txRequest: txRequestRound2,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound2Session: round2.encryptedRound2Session,
    };
    await eddsaMPCv2Utils.createOfflineRound3Share(params);

    await assert.rejects(
      () => eddsaMPCv2Utils.createOfflineRound3Share(params),
      /Session state has already been used; replay is not allowed/
    );

    // Reformatting the envelope JSON (whitespace, key order, extra field) must not mint
    // a fresh digest for the same ciphertext: the digest covers the inner iv/salt/ct only.
    const reformatted = JSON.stringify(
      { extraField: 'ignored', ...JSON.parse(params.encryptedRound2Session) },
      null,
      2
    );
    await assert.rejects(
      () => eddsaMPCv2Utils.createOfflineRound3Share({ ...params, encryptedRound2Session: reformatted }),
      /Session state has already been used; replay is not allowed/
    );
  });

  it('should reject non-BitGo GPG key when env requires BitGo pub key config', async () => {
    const { round1, round2, txRequestRound2 } = await createRound2Flow(baseTxRequest);

    const prodMockBitgo = {
      ...mockBitgo,
      getEnv: sinon.stub().returns('prod'),
    } as unknown as BitGoBase;
    const mockCoin = { getMPCAlgorithm: sinon.stub().returns('eddsa') } as unknown as IBaseCoin;
    const prodUtils = new EddsaMPCv2Utils(prodMockBitgo, mockCoin);

    await assert.rejects(
      () =>
        prodUtils.createOfflineRound3Share({
          txRequest: txRequestRound2,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound2Session: round2.encryptedRound2Session,
        }),
      /Invalid BitGo GPG public key/
    );
  });

  async function createRound2Flow(
    txRequest: TxRequest,
    encryptedPrv?: string
  ): Promise<{
    round1: {
      signatureShareRound1: SignatureShareRecord;
      userGpgPubKey: string;
      encryptedRound1Session: string;
      encryptedUserGpgPrvKey: string;
    };
    round2: {
      signatureShareRound2: SignatureShareRecord;
      encryptedRound2Session: string;
    };
    txRequestRound1: TxRequest;
    txRequestRound2: TxRequest;
    messageBuffer: Buffer;
  }> {
    const round1 = await eddsaMPCv2Utils.createOfflineRound1Share({
      txRequest,
      prv: userKeyShare.toString('base64'),
      walletPassphrase,
      encryptedPrv,
    });

    const transaction = assertSingleTransaction(txRequest);
    const messageBuffer = Buffer.from(transaction.unsignedTx.signableHex, 'hex');
    const bitgoDsg = new EddsaMPSDsg.DSG(MPCv2PartiesEnum.BITGO);
    await bitgoDsg.initDsg(bitgoKeyShare, messageBuffer, transaction.unsignedTx.derivationPath, MPCv2PartiesEnum.USER);

    const txRequestRound1 = await signBitgoEddsaRound1(
      bitgoDsg,
      cloneTxRequestWithEmptySignatureShares(txRequest),
      round1.signatureShareRound1,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    const round2 = await eddsaMPCv2Utils.createOfflineRound2Share({
      txRequest: txRequestRound1,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound1Session: round1.encryptedRound1Session,
    });

    const round1Transaction = assertSingleTransaction(txRequestRound1);
    const txRequestRound2 = await signBitgoEddsaRound2(
      bitgoDsg,
      {
        ...txRequestRound1,
        transactions: [
          {
            ...round1Transaction,
            signatureShares: [...round1Transaction.signatureShares],
          },
        ],
      },
      round2.signatureShareRound2,
      round1.userGpgPubKey,
      bitgoGpgPrivKey
    );

    return { round1, round2, txRequestRound1, txRequestRound2, messageBuffer };
  }

  it('should create a round-3 share from offline round 2', async () => {
    const { round1, round2, txRequestRound2 } = await createRound2Flow(baseTxRequest);

    const round3 = await eddsaMPCv2Utils.createOfflineRound3Share({
      txRequest: txRequestRound2,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound2Session: round2.encryptedRound2Session,
    });

    assert.strictEqual(round3.signatureShareRound3.from, SignatureShareType.USER);
    assert.strictEqual(round3.signatureShareRound3.to, SignatureShareType.BITGO);

    const parsedShare = decodeWithCodec(
      EddsaMPCv2SignatureShareRound3Input,
      JSON.parse(round3.signatureShareRound3.share),
      'EddsaMPCv2SignatureShareRound3Input'
    );
    assert.strictEqual(parsedShare.type, 'round3Input');
    assert.ok(parsedShare.data.msg3.message, 'msg3.message should be set');
    assert.ok(parsedShare.data.msg3.signature, 'msg3.signature should be set');
  });

  it('should use v2 decryption when encryptedRound2Session is a v2 envelope', async () => {
    const encrypt = sinon.stub().callsFake((input: string, adata: string) =>
      Promise.resolve(
        JSON.stringify({
          v: 2,
          iv: randomBytes(12).toString('base64'),
          hkdfSalt: randomBytes(16).toString('base64'),
          ct: Buffer.from(input, 'utf8').toString('base64'),
          adata,
        })
      )
    );
    const destroy = sinon.stub();
    const createEncryptionSession = sinon.stub().resolves({ encrypt, destroy });
    mockBitgo.createEncryptionSession = createEncryptionSession;

    const decrypt = sinon.stub().callsFake(async (params: { input: string }) => {
      const envelope = JSON.parse(params.input);
      if (envelope.v === 2) {
        return Buffer.from(envelope.ct, 'base64').toString('utf8');
      }
      return envelope.input;
    });
    mockBitgo.decrypt = decrypt;

    const { round1, round2, txRequestRound2 } = await createRound2Flow(baseTxRequest, JSON.stringify({ v: 2 }));

    const round3 = await eddsaMPCv2Utils.createOfflineRound3Share({
      txRequest: txRequestRound2,
      walletPassphrase,
      bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
      encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
      encryptedRound2Session: round2.encryptedRound2Session,
    });

    assert.strictEqual((mockBitgo.decrypt as sinon.SinonStub).callCount, 4);
    assert.strictEqual(round3.signatureShareRound3.from, SignatureShareType.USER);
  });

  it('should reject tampered encryptedRound2Session adata', async () => {
    const otherTxRequest: TxRequest = {
      ...baseTxRequest,
      transactions: [
        {
          unsignedTx: {
            signableHex: 'cafebabe',
            derivationPath: 'm/1/2',
            serializedTxHex: 'cafebabe',
          },
          signatureShares: [],
        },
      ],
    } as unknown as TxRequest;

    const otherFlow = await createRound2Flow(otherTxRequest);
    const { round1, txRequestRound2 } = await createRound2Flow(baseTxRequest);

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound3Share({
          txRequest: txRequestRound2,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound2Session: otherFlow.round2.encryptedRound2Session,
        }),
      /Adata does not match cyphertext adata/
    );
  });

  it('should reject tampered encryptedUserGpgPrvKey adata', async () => {
    const otherTxRequest: TxRequest = {
      ...baseTxRequest,
      transactions: [
        {
          unsignedTx: {
            signableHex: 'cafebabe',
            derivationPath: 'm/1/2',
            serializedTxHex: 'cafebabe',
          },
          signatureShares: [],
        },
      ],
    } as unknown as TxRequest;

    const otherFlow = await createRound2Flow(otherTxRequest);
    const { round2, txRequestRound2 } = await createRound2Flow(baseTxRequest);

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound3Share({
          txRequest: txRequestRound2,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: otherFlow.round1.encryptedUserGpgPrvKey,
          encryptedRound2Session: round2.encryptedRound2Session,
        }),
      /Adata does not match cyphertext adata/
    );
  });

  it('should reject when BitGo round-2 signature share is missing', async () => {
    const { round1, round2, txRequestRound1 } = await createRound2Flow(baseTxRequest);

    const round1Transaction = assertSingleTransaction(txRequestRound1);
    const txRequestNoBitgoRound2Share: TxRequest = {
      ...txRequestRound1,
      transactions: [
        {
          ...round1Transaction,
          signatureShares: [...round1Transaction.signatureShares, round2.signatureShareRound2],
        },
      ],
    };

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound3Share({
          txRequest: txRequestNoBitgoRound2Share,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound2Session: round2.encryptedRound2Session,
        }),
      /Missing BitGo round2Output signature share/
    );
  });

  it('should propagate the tx-only guard when transactions are missing', async () => {
    const { round1, round2 } = await createRound2Flow(baseTxRequest);

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound3Share({
          txRequest: { ...baseTxRequest, transactions: undefined } as unknown as TxRequest,
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound2Session: round2.encryptedRound2Session,
        }),
      /Unable to find transactions in txRequest/
    );
  });

  it('should reject when transactions array is empty', async () => {
    const { round1, round2 } = await createRound2Flow(baseTxRequest);

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.createOfflineRound3Share({
          txRequest: { ...baseTxRequest, transactions: [] },
          walletPassphrase,
          bitgoPublicGpgKey: bitgoGpgKeyPair.publicKey,
          encryptedUserGpgPrvKey: round1.encryptedUserGpgPrvKey,
          encryptedRound2Session: round2.encryptedRound2Session,
        }),
      /Unable to find transactions in txRequest/
    );
  });
});

describe('getBitgoSignatureShare', () => {
  const round1OutputShare: SignatureShareRecord = {
    from: SignatureShareType.BITGO,
    to: SignatureShareType.USER,
    share: JSON.stringify({ type: 'round1Output', data: {} }),
  };
  const round2OutputShare: SignatureShareRecord = {
    from: SignatureShareType.BITGO,
    to: SignatureShareType.USER,
    share: JSON.stringify({ type: 'round2Output', data: {} }),
  };

  it('selects the requested BitGo round output when multiple round outputs are present', () => {
    const signatureShares = [round1OutputShare, round2OutputShare];

    assert.strictEqual(
      getBitgoSignatureShare(signatureShares, SignatureShareType.USER, 'round2Output'),
      round2OutputShare
    );
    assert.strictEqual(
      getBitgoSignatureShare(signatureShares, SignatureShareType.USER, 'round1Output'),
      round1OutputShare
    );
  });

  it('skips malformed share records while selecting the requested BitGo round output', () => {
    const malformedShare: SignatureShareRecord = {
      from: SignatureShareType.BITGO,
      to: SignatureShareType.USER,
      share: 'not-json',
    };

    assert.strictEqual(
      getBitgoSignatureShare([malformedShare, round2OutputShare], SignatureShareType.USER, 'round2Output'),
      round2OutputShare
    );
  });
});

type TxRequestTransaction = NonNullable<TxRequest['transactions']>[number];

function assertSingleTransaction(txRequest: TxRequest): TxRequestTransaction {
  assert.ok(txRequest.transactions, 'txRequest must include transactions');
  assert.strictEqual(txRequest.transactions.length, 1, 'txRequest must have exactly one transaction');
  return txRequest.transactions[0];
}

function cloneTxRequestWithEmptySignatureShares(txRequest: TxRequest): TxRequest {
  const transaction = assertSingleTransaction(txRequest);
  return {
    ...txRequest,
    transactions: [{ ...transaction, signatureShares: [] }],
  };
}

async function signBitgoEddsaRound1(
  bitgoDsg: EddsaMPSDsg.DSG,
  txRequest: TxRequest,
  userRound1Share: SignatureShareRecord,
  userGpgPubKeyArmored: string,
  bitgoGpgPrivKey: pgp.PrivateKey
): Promise<TxRequest> {
  const transaction = assertSingleTransaction(txRequest);
  transaction.signatureShares.push(userRound1Share);

  const bitgoMsg1 = bitgoDsg.getFirstMessage();

  const parsedUserShare = decodeWithCodec(
    EddsaMPCv2SignatureShareRound1Input,
    JSON.parse(userRound1Share.share),
    'EddsaMPCv2SignatureShareRound1Input'
  );
  const userGpgKey = await pgp.readKey({ armoredKey: userGpgPubKeyArmored });
  const userRawMsg1Bytes = await MPSComms.verifyMpsMessage(parsedUserShare.data.msg1, userGpgKey);
  const userMsg1 = {
    from: MPCv2PartiesEnum.USER,
    payload: new Uint8Array(userRawMsg1Bytes),
  };

  const [bitgoMsg2] = bitgoDsg.handleIncomingMessages([bitgoMsg1, userMsg1]);
  assert.ok(bitgoMsg2, 'BitGo DSG produced no round-2 output');
  (bitgoDsg as EddsaMPSDsg.DSG & { round2Message?: MPSTypes.DeserializedMessage }).round2Message = bitgoMsg2;

  const bitgoSignedMsg1 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg1.payload), bitgoGpgPrivKey);
  const round1Output: EddsaMPCv2SignatureShareRound1Output = {
    type: 'round1Output',
    data: { msg1: bitgoSignedMsg1 },
  };

  transaction.signatureShares.push({
    from: SignatureShareType.BITGO,
    to: SignatureShareType.USER,
    share: JSON.stringify(round1Output),
  });

  return txRequest;
}

async function signBitgoEddsaRound2(
  bitgoDsg: EddsaMPSDsg.DSG,
  txRequest: TxRequest,
  userRound2Share: SignatureShareRecord,
  userGpgPubKeyArmored: string,
  bitgoGpgPrivKey: pgp.PrivateKey
): Promise<TxRequest> {
  const transaction = assertSingleTransaction(txRequest);
  transaction.signatureShares.push(userRound2Share);

  const userGpgKey = await pgp.readKey({ armoredKey: userGpgPubKeyArmored });
  const bitgoMsg2 = (bitgoDsg as EddsaMPSDsg.DSG & { round2Message?: MPSTypes.DeserializedMessage }).round2Message;
  assert.ok(bitgoMsg2, 'BitGo DSG is missing the cached round-2 output');

  const parsedUserRound2Share = decodeWithCodec(
    EddsaMPCv2SignatureShareRound2Input,
    JSON.parse(userRound2Share.share),
    'EddsaMPCv2SignatureShareRound2Input'
  );
  const userRawMsg2Bytes = await MPSComms.verifyMpsMessage(parsedUserRound2Share.data.msg2, userGpgKey);
  const userMsg2 = {
    from: MPCv2PartiesEnum.USER,
    payload: new Uint8Array(userRawMsg2Bytes),
  };

  const bitgoSignedMsg2 = await MPSComms.detachSignMpsMessage(Buffer.from(bitgoMsg2.payload), bitgoGpgPrivKey);
  const round2Output: EddsaMPCv2SignatureShareRound2Output = {
    type: 'round2Output',
    data: { msg2: bitgoSignedMsg2 },
  };

  transaction.signatureShares.push({
    from: SignatureShareType.BITGO,
    to: SignatureShareType.USER,
    share: JSON.stringify(round2Output),
  });

  bitgoDsg.handleIncomingMessages([bitgoMsg2, userMsg2]);

  return txRequest;
}

describe('EddsaMPCv2Utils.signEddsaMPCv2TssUsingExternalSigner', () => {
  let sandbox: sinon.SinonSandbox;
  let eddsaMPCv2Utils: EddsaMPCv2Utils;
  let mockBitgo: BitGoBase;
  let bitgoGpgKeyPair: pgp.SerializedKeyPair<string>;
  let bitgoGpgPubKey: pgp.Key;

  const walletId = 'abc123wallet';
  const txRequestId = 'txreq-001';
  const enterpriseId = 'ent-001';

  const mockTxRequest: TxRequest = {
    txRequestId,
    walletId,
    enterpriseId,
    apiVersion: 'full',
    transactions: [
      {
        unsignedTx: {
          signableHex: 'deadbeef',
          derivationPath: 'm/0',
          serializedTxHex: 'deadbeef',
        },
        signatureShares: [
          {
            from: SignatureShareType.BITGO,
            to: SignatureShareType.USER,
            share: JSON.stringify({ type: 'round1Output', data: {} }),
          },
        ],
      },
    ],
    intent: { intentType: 'payment' },
    unsignedTxs: [],
  } as unknown as TxRequest;

  const mockTxRequestTransaction = assertSingleTransaction(mockTxRequest);
  const mockTxRequestRound2: TxRequest = {
    ...mockTxRequest,
    transactions: [
      {
        ...mockTxRequestTransaction,
        signatureShares: [
          {
            from: SignatureShareType.BITGO,
            to: SignatureShareType.USER,
            share: JSON.stringify({ type: 'round2Output', data: {} }),
          },
        ],
      },
    ],
  };

  const dummyShare: SignatureShareRecord = {
    from: SignatureShareType.USER,
    to: SignatureShareType.BITGO,
    share: JSON.stringify({ type: 'round1Input', data: {} }),
  };

  // Returns a chain compatible with: bitgo.post(url).send(body).result()
  const makePostChain = (response: TxRequest, requestBodies?: unknown[]): BitGoRequest<TxRequest> =>
    ({
      send: (body?: unknown) => {
        if (requestBodies && body !== undefined) {
          requestBodies.push(body);
        }
        return { result: sinon.stub().resolves(response) };
      },
    } as unknown as BitGoRequest<TxRequest>);

  // Returns a chain compatible with: bitgo.get(url).query(params).retry(n).result()
  const makeGetChain = (txRequests: TxRequest[]): BitGoRequest<{ txRequests: TxRequest[] }> =>
    ({
      query: () => ({
        retry: () => ({ result: sinon.stub().resolves({ txRequests }) }),
      }),
    } as unknown as BitGoRequest<{ txRequests: TxRequest[] }>);

  before(async () => {
    bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgPubKey = await pgp.readKey({ armoredKey: bitgoGpgKeyPair.publicKey });
  });

  beforeEach(async () => {
    sandbox = sinon.createSandbox();

    // Full mock of the BitGo HTTP client (consistent with other sdk-core tests such as
    // tokenApproval.ts and walletsEvmKeyring.ts).  Module-level stubs on tssCommon functions
    // do not work under tsx 4.x (ESM live bindings), so we mock at the bitgo object level.
    mockBitgo = {
      getEnv: sinon.stub().returns('test'),
      setRequestTracer: sinon.stub(),
      url: sinon.stub().callsFake((path: string) => `https://test.bitgo.com${path}`),
      post: sinon.stub(),
      get: sinon.stub(),
    } as unknown as BitGoBase;

    const mockCoin = {
      getMPCAlgorithm: sinon.stub().returns('eddsa'),
    } as unknown as IBaseCoin;

    const mockWallet = {
      id: sinon.stub().returns(walletId),
      keyIds: sinon.stub().returns(['userKeyId', 'backupKeyId', 'bitgoKeyId']),
      multisigTypeVersion: sinon.stub().returns('MPCv2'),
    } as unknown as IWallet;

    eddsaMPCv2Utils = new EddsaMPCv2Utils(mockBitgo, mockCoin, mockWallet);

    sandbox.stub(eddsaMPCv2Utils, 'pickBitgoPubGpgKeyForSigning').resolves(bitgoGpgPubKey);
  });

  afterEach(() => {
    sandbox.restore();
  });

  it('should submit attestation only with the first external signer request', async () => {
    const finalTxRequest = { ...mockTxRequest, txRequestId };
    const requestBodies: unknown[] = [];

    // sendSignatureShareV2 runs for each signing round; sendTxRequest has no body.
    (mockBitgo.post as sinon.SinonStub)
      .onCall(0)
      .returns(makePostChain(mockTxRequest, requestBodies))
      .onCall(1)
      .returns(makePostChain(mockTxRequestRound2, requestBodies))
      .onCall(2)
      .returns(makePostChain(mockTxRequestRound2, requestBodies))
      .onCall(3)
      .returns(makePostChain(finalTxRequest, requestBodies));

    const attestation = {
      signature: 'webauthn-signature',
      credentialId: 'credential-123',
      clientDataJSON: 'client-data',
      authenticatorData: 'authenticator-data',
    };
    const round1Generator = sinon.stub().resolves({
      signatureShareRound1: dummyShare,
      userGpgPubKey: bitgoGpgKeyPair.publicKey,
      encryptedRound1Session: 'r1',
      encryptedUserGpgPrvKey: 'key',
    });
    const round2Generator = sinon.stub().resolves({ signatureShareRound2: dummyShare, encryptedRound2Session: 'r2' });
    const round3Generator = sinon.stub().resolves({ signatureShareRound3: dummyShare });

    await eddsaMPCv2Utils.signEddsaMPCv2TssUsingExternalSigner(
      { txRequest: mockTxRequest, reqId: new RequestTracer(), attestation },
      round1Generator as unknown as CustomEddsaMPCv2SigningRound1GeneratingFunction,
      round2Generator as unknown as CustomEddsaMPCv2SigningRound2GeneratingFunction,
      round3Generator as unknown as CustomEddsaMPCv2SigningRound3GeneratingFunction
    );

    assert.strictEqual(requestBodies.length, 3, 'all three /sign request bodies should be captured');
    for (const [index, body] of requestBodies.entries()) {
      assert.ok(body !== null && typeof body === 'object', `round ${index + 1} body should be an object`);
      if (index === 0) {
        assert.ok('attestation' in body, 'round 1 /sign body must include attestation');
        assert.deepStrictEqual(body.attestation, attestation);
      } else {
        assert.ok(!('attestation' in body), `round ${index + 1} /sign body must omit attestation`);
      }
    }
  });

  it('should call all 3 generators and return the final tx request', async () => {
    const finalTxRequest = { ...mockTxRequest, txRequestId };

    // sendSignatureShareV2 is called 3 times (one per round), sendTxRequest once — all use bitgo.post
    (mockBitgo.post as sinon.SinonStub)
      .onCall(0)
      .returns(makePostChain(mockTxRequest)) // round 1 sign
      .onCall(1)
      .returns(makePostChain(mockTxRequestRound2)) // round 2 sign
      .onCall(2)
      .returns(makePostChain(mockTxRequestRound2)) // round 3 sign
      .onCall(3)
      .returns(makePostChain(finalTxRequest)); // sendTxRequest (send)

    const encryptedRound1Session = 'encrypted-r1-session';
    const encryptedRound2Session = 'encrypted-r2-session';
    const encryptedUserGpgPrvKey = 'encrypted-gpg-key';
    const userGpgPubKey = bitgoGpgKeyPair.publicKey;

    const round1Share: SignatureShareRecord = { ...dummyShare };
    const round2Share: SignatureShareRecord = { ...dummyShare, share: JSON.stringify({ type: 'round2Input' }) };
    const round3Share: SignatureShareRecord = { ...dummyShare, share: JSON.stringify({ type: 'round3Input' }) };

    const round1Generator = sinon
      .stub()
      .resolves({ signatureShareRound1: round1Share, userGpgPubKey, encryptedRound1Session, encryptedUserGpgPrvKey });
    const round2Generator = sinon.stub().resolves({ signatureShareRound2: round2Share, encryptedRound2Session });
    const round3Generator = sinon.stub().resolves({ signatureShareRound3: round3Share });

    const result = await eddsaMPCv2Utils.signEddsaMPCv2TssUsingExternalSigner(
      { txRequest: mockTxRequest, reqId: new RequestTracer() },
      round1Generator as unknown as CustomEddsaMPCv2SigningRound1GeneratingFunction,
      round2Generator as unknown as CustomEddsaMPCv2SigningRound2GeneratingFunction,
      round3Generator as unknown as CustomEddsaMPCv2SigningRound3GeneratingFunction
    );

    assert.deepStrictEqual(result, finalTxRequest);

    sinon.assert.calledOnce(round1Generator);
    sinon.assert.calledWith(round1Generator, { txRequest: mockTxRequest });

    sinon.assert.calledOnce(round2Generator);
    const round2Call = round2Generator.getCall(0);
    assert.strictEqual(round2Call.args[0].txRequest, mockTxRequest);
    assert.strictEqual(round2Call.args[0].encryptedRound1Session, encryptedRound1Session);
    assert.strictEqual(round2Call.args[0].encryptedUserGpgPrvKey, encryptedUserGpgPrvKey);
    assert.strictEqual(round2Call.args[0].bitgoPublicGpgKey, bitgoGpgPubKey.armor());

    sinon.assert.calledOnce(round3Generator);
    const round3Call = round3Generator.getCall(0);
    assert.strictEqual(round3Call.args[0].txRequest, mockTxRequestRound2);
    assert.strictEqual(round3Call.args[0].encryptedRound2Session, encryptedRound2Session);
    assert.strictEqual(round3Call.args[0].encryptedUserGpgPrvKey, encryptedUserGpgPrvKey);
    assert.strictEqual(round3Call.args[0].bitgoPublicGpgKey, bitgoGpgPubKey.armor());

    // 3 sendSignatureShareV2 calls + 1 sendTxRequest = 4 POST calls total
    assert.strictEqual((mockBitgo.post as sinon.SinonStub).callCount, 4);
  });

  it('should resolve txRequest by ID string using getTxRequest', async () => {
    // getTxRequest uses bitgo.get; sendSignatureShareV2 (×3) + sendTxRequest use bitgo.post
    (mockBitgo.get as sinon.SinonStub).returns(makeGetChain([mockTxRequest]));
    (mockBitgo.post as sinon.SinonStub)
      .onCall(0)
      .returns(makePostChain(mockTxRequest))
      .onCall(1)
      .returns(makePostChain(mockTxRequestRound2))
      .onCall(2)
      .returns(makePostChain(mockTxRequestRound2))
      .onCall(3)
      .returns(makePostChain(mockTxRequest));

    const round1Generator = sinon.stub().resolves({
      signatureShareRound1: dummyShare,
      userGpgPubKey: bitgoGpgKeyPair.publicKey,
      encryptedRound1Session: 'r1',
      encryptedUserGpgPrvKey: 'key',
    });
    const round2Generator = sinon.stub().resolves({ signatureShareRound2: dummyShare, encryptedRound2Session: 'r2' });
    const round3Generator = sinon.stub().resolves({ signatureShareRound3: dummyShare });

    await eddsaMPCv2Utils.signEddsaMPCv2TssUsingExternalSigner(
      { txRequest: txRequestId, reqId: new RequestTracer() },
      round1Generator as unknown as CustomEddsaMPCv2SigningRound1GeneratingFunction,
      round2Generator as unknown as CustomEddsaMPCv2SigningRound2GeneratingFunction,
      round3Generator as unknown as CustomEddsaMPCv2SigningRound3GeneratingFunction
    );

    sinon.assert.calledOnce(mockBitgo.get as sinon.SinonStub);
    sinon.assert.calledWith(round1Generator, { txRequest: mockTxRequest });
  });

  it('should throw when round 2 txRequest is missing signatureShares', async () => {
    const round2NoShares: TxRequest = {
      ...mockTxRequest,
      transactions: [{ ...mockTxRequestTransaction, signatureShares: undefined as unknown as [] }],
    };

    (mockBitgo.post as sinon.SinonStub)
      .onCall(0)
      .returns(makePostChain(mockTxRequest))
      .onCall(1)
      .returns(makePostChain(round2NoShares));

    const round1Generator = sinon.stub().resolves({
      signatureShareRound1: dummyShare,
      userGpgPubKey: bitgoGpgKeyPair.publicKey,
      encryptedRound1Session: 'r1',
      encryptedUserGpgPrvKey: 'key',
    });
    const round2Generator = sinon.stub().resolves({ signatureShareRound2: dummyShare, encryptedRound2Session: 'r2' });
    const round3Generator = sinon.stub().resolves({ signatureShareRound3: dummyShare });

    await assert.rejects(
      () =>
        eddsaMPCv2Utils.signEddsaMPCv2TssUsingExternalSigner(
          { txRequest: mockTxRequest, reqId: new RequestTracer() },
          round1Generator as unknown as CustomEddsaMPCv2SigningRound1GeneratingFunction,
          round2Generator as unknown as CustomEddsaMPCv2SigningRound2GeneratingFunction,
          round3Generator as unknown as CustomEddsaMPCv2SigningRound3GeneratingFunction
        ),
      /Missing signature shares in round 2 txRequest/
    );
  });

  it('should pass armored BitGo public GPG key to round 2 and round 3 generators', async () => {
    (mockBitgo.post as sinon.SinonStub)
      .onCall(0)
      .returns(makePostChain(mockTxRequest))
      .onCall(1)
      .returns(makePostChain(mockTxRequestRound2))
      .onCall(2)
      .returns(makePostChain(mockTxRequestRound2))
      .onCall(3)
      .returns(makePostChain(mockTxRequest));

    const round1Generator = sinon.stub().resolves({
      signatureShareRound1: dummyShare,
      userGpgPubKey: bitgoGpgKeyPair.publicKey,
      encryptedRound1Session: 'r1',
      encryptedUserGpgPrvKey: 'key',
    });
    const round2Generator = sinon.stub().resolves({ signatureShareRound2: dummyShare, encryptedRound2Session: 'r2' });
    const round3Generator = sinon.stub().resolves({ signatureShareRound3: dummyShare });

    await eddsaMPCv2Utils.signEddsaMPCv2TssUsingExternalSigner(
      { txRequest: mockTxRequest, reqId: new RequestTracer() },
      round1Generator as unknown as CustomEddsaMPCv2SigningRound1GeneratingFunction,
      round2Generator as unknown as CustomEddsaMPCv2SigningRound2GeneratingFunction,
      round3Generator as unknown as CustomEddsaMPCv2SigningRound3GeneratingFunction
    );

    const armoredKey = bitgoGpgPubKey.armor();
    assert.strictEqual(
      round2Generator.getCall(0).args[0].bitgoPublicGpgKey,
      armoredKey,
      'round 2 should receive armored BitGo GPG key'
    );
    assert.strictEqual(
      round3Generator.getCall(0).args[0].bitgoPublicGpgKey,
      armoredKey,
      'round 3 should receive armored BitGo GPG key'
    );
  });
});

function bytesToWord(bytes?: Uint8Array | number[]): number {
  if (!(bytes instanceof Uint8Array) || bytes.length !== 4) {
    throw new Error('bytes must be a Uint8Array with length 4');
  }

  return bytes.reduce((num, byte) => num * 0x100 + byte, 0);
}

describe('EDDSAUtils.isEddsaMpcV1SigningMaterial', () => {
  const PASSPHRASE = 'test-passphrase';

  const MPCv1_MATERIAL_BACKUP = {
    uShare: { i: 1, t: 2, n: 3, y: 'aabbcc', seed: 'deadbeef01234567', chaincode: '00' },
    bitgoYShare: { i: 3, j: 1, y: 'aabbcc', u: 'bitgo-u-value', chaincode: '00' },
    backupYShare: { i: 2, j: 1, y: 'aabbcc', u: 'backup-u-value', chaincode: '00' },
  };

  const MPCv1_MATERIAL_USER = {
    uShare: { i: 2, t: 2, n: 3, y: 'aabbcc', seed: 'deadbeef01234567', chaincode: '00' },
    bitgoYShare: { i: 3, j: 2, y: 'aabbcc', u: 'bitgo-u-value', chaincode: '00' },
    userYShare: { i: 1, j: 2, y: 'aabbcc', u: 'user-u-value', chaincode: '00' },
  };

  const MPCv2_CBOR_BYTES = Buffer.from([0xd9, 0x01, 0x04, 0xa3, 0x61, 0x78, 0x18, 0x00]).toString('base64');

  let mockBitgo: BitGoBase;
  beforeEach(() => {
    // sdk-core has no devDependency on sdk-api/argon2, so v2 envelopes are simulated here.
    // Real bitgo.decrypt routes v2 to Argon2id; the stub returns MPCv2 CBOR plaintext instead.
    mockBitgo = {
      decrypt: sinon.stub().callsFake(async (params: { input: string; password: string }) => {
        if (isV2Envelope(params.input)) {
          return MPCv2_CBOR_BYTES;
        }
        return sjcl.decrypt(params.password, params.input);
      }),
    } as unknown as BitGoBase;
  });

  it('returns true for MPCv1 SJCL-encrypted keycard with backupYShare + correct passphrase', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(MPCv1_MATERIAL_BACKUP));
    assert.strictEqual(await EDDSAUtils.isEddsaMpcV1SigningMaterial(encrypted, PASSPHRASE), true);
  });

  it('returns true for MPCv1 SJCL-encrypted keycard with userYShare + correct passphrase', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(MPCv1_MATERIAL_USER));
    assert.strictEqual(await EDDSAUtils.isEddsaMpcV1SigningMaterial(encrypted, PASSPHRASE), true);
  });

  it('returns false for MPCv2 CBOR content wrapped in SJCL envelope + correct passphrase', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, MPCv2_CBOR_BYTES);
    assert.strictEqual(await EDDSAUtils.isEddsaMpcV1SigningMaterial(encrypted, PASSPHRASE), false);
  });

  it('returns false for MPCv2 Argon2id envelope (v2) + correct passphrase (forward-compat)', async () => {
    const fakeV2Envelope = JSON.stringify({ v: 2, m: 65536, t: 3, p: 4, salt: 'AAAA', iv: 'AAAA', ct: 'AAAA' });
    assert.strictEqual(await EDDSAUtils.isEddsaMpcV1SigningMaterial(fakeV2Envelope, PASSPHRASE, mockBitgo), false);
  });

  it('throws on wrong passphrase', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(MPCv1_MATERIAL_BACKUP));
    await assert.rejects(
      EDDSAUtils.isEddsaMpcV1SigningMaterial(encrypted, 'wrong-passphrase'),
      /ccm: tag doesn't match/
    );
  });

  it('returns false when neither backupYShare.u nor userYShare.u is present', async () => {
    const partial = { uShare: { seed: 'abc' }, bitgoYShare: { u: 'xyz' } };
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(partial));
    assert.strictEqual(await EDDSAUtils.isEddsaMpcV1SigningMaterial(encrypted, PASSPHRASE), false);
  });
});

describe('signRecoveryEddsaMPCv2', () => {
  const derivationPath = 'm/0/0';

  it('should return a 64-byte signature that verifies against the derived public key', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const message = Buffer.from('deadbeef', 'hex');
    const commonKeyChain = userDkg.getCommonKeychain();

    const signature = await EDDSAUtils.signRecoveryEddsaMPCv2(
      message,
      derivationPath,
      userDkg.getKeyShare(),
      backupDkg.getKeyShare(),
      commonKeyChain
    );

    assert.strictEqual(signature.length, 64);

    const mpc = await getInitializedMpcInstance();
    const derivedKeychain = mpc.deriveUnhardened(commonKeyChain, derivationPath);
    const publicKeyBytes = Buffer.from(derivedKeychain.slice(0, 64), 'hex');
    const ok = ed25519.verify(new Uint8Array(signature), new Uint8Array(message), new Uint8Array(publicKeyBytes));
    assert.strictEqual(ok, true);
  });

  it('should return false when verifying the signature against a different message', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const message = Buffer.from('deadbeef', 'hex');
    const commonKeyChain = userDkg.getCommonKeychain();

    const signature = await EDDSAUtils.signRecoveryEddsaMPCv2(
      message,
      derivationPath,
      userDkg.getKeyShare(),
      backupDkg.getKeyShare(),
      commonKeyChain
    );

    const differentMessage = Buffer.from('cafebabe', 'hex');
    const mpc = await getInitializedMpcInstance();
    const derivedKeychain = mpc.deriveUnhardened(commonKeyChain, derivationPath);
    const publicKeyBytes = Buffer.from(derivedKeychain.slice(0, 64), 'hex');
    const ok = ed25519.verify(
      new Uint8Array(signature),
      new Uint8Array(differentMessage),
      new Uint8Array(publicKeyBytes)
    );
    assert.strictEqual(ok, false);
  });

  it('should throw when a wrong commonKeyChain is provided (verification mismatch)', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const [wrongDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const message = Buffer.from('deadbeef', 'hex');

    await assert.rejects(
      () =>
        EDDSAUtils.signRecoveryEddsaMPCv2(
          message,
          derivationPath,
          userDkg.getKeyShare(),
          backupDkg.getKeyShare(),
          wrongDkg.getCommonKeychain() // key chain from a different wallet
        ),
      /EdDSA MPCv2 recovery signature verification failed/
    );
  });
});

describe('getEddsaSigningMaterial', () => {
  const PASSPHRASE = 'test-passphrase';

  const MPCv1_MATERIAL = {
    uShare: { i: 1, t: 2, n: 3, y: 'aabbcc', seed: 'deadbeef01234567', chaincode: '00' },
    bitgoYShare: { i: 3, j: 1, y: 'aabbcc', u: 'bitgo-u-value', chaincode: '00' },
    backupYShare: { i: 2, j: 1, y: 'aabbcc', u: 'backup-u-value', chaincode: '00' },
  };

  it('returns { version: v1, userPrv } for MPCv1 JSON keycard', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(MPCv1_MATERIAL));
    const decryptStub = sinon.stub().resolves(JSON.stringify(MPCv1_MATERIAL));
    const mockBitgo = { decrypt: decryptStub } as unknown as BitGoBase;

    const result = await getEddsaSigningMaterial(encrypted, PASSPHRASE, mockBitgo);

    assert.strictEqual(result.version, 'v1');
    assert.strictEqual((result as { version: 'v1'; userPrv: string }).userPrv, JSON.stringify(MPCv1_MATERIAL));
    sinon.assert.calledOnce(decryptStub);
    sinon.assert.calledWithMatch(decryptStub, { input: sinon.match.string, password: PASSPHRASE });
  });

  it('returns { version: v2, encryptedUserKey } for MPCv2 CBOR keycard', async () => {
    const MPCv2_CBOR_BYTES = Buffer.from([0xd9, 0x01, 0x04, 0xa3, 0x61, 0x78, 0x18, 0x00]).toString('base64');
    const encrypted = sjcl.encrypt(PASSPHRASE, MPCv2_CBOR_BYTES);
    const normalizedKey = encrypted.replace(/\s/g, '');

    const result = await getEddsaSigningMaterial(encrypted, PASSPHRASE);

    assert.strictEqual(result.version, 'v2');
    assert.ok('encryptedUserKey' in result);
    assert.strictEqual((result as { version: 'v2'; encryptedUserKey: string }).encryptedUserKey, normalizedKey);
  });

  it('throws with context message when decryption fails', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(MPCv1_MATERIAL));
    await assert.rejects(
      () => getEddsaSigningMaterial(encrypted, 'wrong-passphrase'),
      /Error decrypting user keychain/
    );
  });

  it('returns v1 via sjcl fallback when bitgo is omitted', async () => {
    const encrypted = sjcl.encrypt(PASSPHRASE, JSON.stringify(MPCv1_MATERIAL));
    const result = await getEddsaSigningMaterial(encrypted, PASSPHRASE);
    assert.strictEqual(result.version, 'v1');
    assert.strictEqual((result as { version: 'v1'; userPrv: string }).userPrv, JSON.stringify(MPCv1_MATERIAL));
  });
});

describe('isEddsaSigningMaterial', () => {
  it('returns true for a valid v1 shape', () => {
    assert.strictEqual(isEddsaSigningMaterial({ version: 'v1', userPrv: '{}' }), true);
  });

  it('returns true for a valid v2 shape', () => {
    assert.strictEqual(isEddsaSigningMaterial({ version: 'v2', encryptedUserKey: 'abc123' }), true);
  });

  it('returns false for a v1 shape with a non-string userPrv', () => {
    assert.strictEqual(isEddsaSigningMaterial({ version: 'v1', userPrv: 123 }), false);
  });

  it('returns false for a v2 shape with a non-string encryptedUserKey', () => {
    assert.strictEqual(isEddsaSigningMaterial({ version: 'v2', encryptedUserKey: 123 }), false);
  });

  it('returns false for an unrecognized version value', () => {
    assert.strictEqual(isEddsaSigningMaterial({ version: 'v3', userPrv: '{}' }), false);
  });

  it('returns false for an object missing a version field', () => {
    assert.strictEqual(isEddsaSigningMaterial({ userPrv: '{}' }), false);
  });

  it('returns false for null', () => {
    assert.strictEqual(isEddsaSigningMaterial(null), false);
  });

  it('returns false for undefined', () => {
    assert.strictEqual(isEddsaSigningMaterial(undefined), false);
  });

  it('returns false for primitive values', () => {
    assert.strictEqual(isEddsaSigningMaterial('a string'), false);
    assert.strictEqual(isEddsaSigningMaterial(42), false);
    assert.strictEqual(isEddsaSigningMaterial(true), false);
  });

  it('returns false for an ArrayBuffer (regression: WRW openSSLBytes collision)', () => {
    // WRW's generic Electron 'recover' IPC handler passes openSSLBytes as a second
    // positional argument to every coin's recover(), colliding with precomputedMaterial
    // on coins that accept it. This must be rejected rather than misread as signing material.
    assert.strictEqual(isEddsaSigningMaterial(new ArrayBuffer(8)), false);
  });
});

describe('signEddsaMpcV2RecoveryTx', () => {
  const derivationPath = 'm/0/0';
  const walletPassphrase = 'testPass';

  const makeDecryptBitgo = (userKeyBase64: string, backupKeyBase64: string): BitGoBase =>
    ({
      decrypt: sinon.stub().onFirstCall().resolves(userKeyBase64).onSecondCall().resolves(backupKeyBase64),
    } as unknown as BitGoBase);

  it('returns a 64-byte signature that verifies against the derived public key', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const message = Buffer.from('deadbeef', 'hex');
    const commonKeyChain = userDkg.getCommonKeychain();
    const mockBitgo = makeDecryptBitgo(
      userDkg.getReducedKeyShare().toString('base64'),
      backupDkg.getReducedKeyShare().toString('base64')
    );

    const result = await signEddsaMpcV2RecoveryTx({
      message,
      userKey: 'encrypted-user-key',
      backupKey: 'encrypted-backup-key',
      walletPassphrase,
      bitgoKey: commonKeyChain,
      derivationPath,
      bitgo: mockBitgo,
    });

    assert.strictEqual(result.length, 64);
    const mpc = await getInitializedMpcInstance();
    const derivedKeychain = mpc.deriveUnhardened(commonKeyChain, derivationPath);
    const publicKeyBytes = Buffer.from(derivedKeychain.slice(0, 64), 'hex');
    const ok = ed25519.verify(new Uint8Array(result), new Uint8Array(message), new Uint8Array(publicKeyBytes));
    assert.strictEqual(ok, true);
  });

  it('throws when commonKeyChain does not match bitgoKey', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const message = Buffer.from('deadbeef', 'hex');
    const mockBitgo = makeDecryptBitgo(
      userDkg.getReducedKeyShare().toString('base64'),
      backupDkg.getReducedKeyShare().toString('base64')
    );

    await assert.rejects(
      () =>
        signEddsaMpcV2RecoveryTx({
          message,
          userKey: 'encrypted-user-key',
          backupKey: 'encrypted-backup-key',
          walletPassphrase,
          bitgoKey: 'bbbb'.repeat(32),
          derivationPath,
          bitgo: mockBitgo,
        }),
      /commonKeyChain from keycard does not match bitgoKey/
    );
  });

  it('passes userKey, backupKey, passphrase, and bitgo to getEddsaMpcV2RecoveryKeySharesFromReducedKey', async () => {
    const [userDkg, backupDkg] = await MPSUtil.generateEdDsaDKGKeyShares();
    const message = Buffer.from('deadbeef', 'hex');
    const decryptStub = sinon
      .stub()
      .onFirstCall()
      .resolves(userDkg.getReducedKeyShare().toString('base64'))
      .onSecondCall()
      .resolves(backupDkg.getReducedKeyShare().toString('base64'));
    const mockBitgo = { decrypt: decryptStub } as unknown as BitGoBase;

    await signEddsaMpcV2RecoveryTx({
      message,
      userKey: 'u-key',
      backupKey: 'b-key',
      walletPassphrase,
      bitgoKey: userDkg.getCommonKeychain(),
      derivationPath,
      bitgo: mockBitgo,
    });

    sinon.assert.calledWith(decryptStub.firstCall, { input: 'u-key', password: walletPassphrase });
    sinon.assert.calledWith(decryptStub.secondCall, { input: 'b-key', password: walletPassphrase });
  });
});

describe('EddsaMPCv2Utils.createKeychainsWithExternalSigner', function () {
  let utils: EddsaMPCv2Utils;
  let callbacks: EddsaMPCv2KeyGenCallbacks;
  const enterprise = 'enterprise-id';
  const sessionId = 'session-001';
  const commonKeychain = 'common-keychain-hex';

  const userState = { encryptedData: 'u-data', encryptedDataKey: 'u-data-key' };
  const backupState = { encryptedData: 'b-data', encryptedDataKey: 'b-data-key' };
  const userSignedMsg1: MPSTypes.MPSSignedMessage = { message: 'umsg1', signature: 'usig1' };
  const backupSignedMsg1: MPSTypes.MPSSignedMessage = { message: 'bmsg1', signature: 'bsig1' };
  const userSignedMsg2: MPSTypes.MPSSignedMessage = { message: 'umsg2', signature: 'usig2' };
  const backupSignedMsg2: MPSTypes.MPSSignedMessage = { message: 'bmsg2', signature: 'bsig2' };
  const bitgoMsg1: MPSTypes.MPSSignedMessage = { message: 'bitgo-msg1', signature: 'bitgo-sig1' };
  const bitgoMsg2: MPSTypes.MPSSignedMessage = { message: 'bitgo-msg2', signature: 'bitgo-sig2' };

  beforeEach(function () {
    callbacks = {
      initializeCallback: sinon.stub().resolves({
        userGpgPublicKey: 'user-gpg-pub',
        backupGpgPublicKey: 'backup-gpg-pub',
        userState,
        backupState,
      }),
      round1Callback: sinon.stub().resolves({
        userSignedMsg1,
        backupSignedMsg1,
        userState,
        backupState,
      }),
      round2Callback: sinon.stub().resolves({
        userSignedMsg2,
        backupSignedMsg2,
        userState,
        backupState,
      }),
      finalizeCallback: sinon.stub().resolves({ commonKeychain }),
    };

    const mockBitGo = {
      getEnv: sinon.stub().returns('dev'),
    } as any;

    const mockKeychains = {
      add: sinon
        .stub()
        .callsFake((params: any) => Promise.resolve({ id: `${params.source}-key-id`, commonKeychain, isMPCv2: true })),
    };

    const mockCoin = {
      keychains: sinon.stub().returns(mockKeychains),
    } as any;

    utils = new EddsaMPCv2Utils(mockBitGo, mockCoin);

    sinon.stub(utils, 'getBitgoGpgPubkeyBasedOnFeatureFlags' as any).resolves({ eddsaMpcv2PublicKey: null });
    (utils as any).bitgoEddsaMpcv2PublicGpgKey = { armor: () => '-----BEGIN PGP PUBLIC KEY BLOCK-----\n' };

    sinon.stub(utils, 'sendKeyGenerationRound1').resolves({
      sessionId: sessionId as any,
      bitgoMsg1,
    });
    sinon.stub(utils, 'sendKeyGenerationRound2').resolves({
      sessionId: sessionId as any,
      commonPublicKeychain: commonKeychain as any,
      bitgoMsg2,
    });
    sinon.stub(utils as any, 'addBitgoKeychain').resolves({ id: 'bitgo-key-id', commonKeychain, isMPCv2: true });
  });

  afterEach(function () {
    sinon.restore();
  });

  it('should invoke callbacks in order and return keychains', async function () {
    const keychains = await utils.createKeychainsWithExternalSigner({ enterprise, callbacks });

    assert.ok(keychains.userKeychain);
    assert.ok(keychains.backupKeychain);
    assert.ok(keychains.bitgoKeychain);

    sinon.assert.calledOnce(callbacks.initializeCallback as sinon.SinonStub);
    sinon.assert.calledOnce(callbacks.round1Callback as sinon.SinonStub);
    sinon.assert.calledOnce(callbacks.round2Callback as sinon.SinonStub);
    sinon.assert.calledOnce(callbacks.finalizeCallback as sinon.SinonStub);
  });

  it('should pass round1 response to round2Callback', async function () {
    await utils.createKeychainsWithExternalSigner({ enterprise, callbacks });

    const round2Args = (callbacks.round2Callback as sinon.SinonStub).firstCall.args[0];
    assert.deepStrictEqual(round2Args.bitgoMsg1, bitgoMsg1);
    assert.deepStrictEqual(round2Args.userSignedMsg1, userSignedMsg1);
    assert.deepStrictEqual(round2Args.backupSignedMsg1, backupSignedMsg1);
    assert.deepStrictEqual(round2Args.userState, userState);
    assert.deepStrictEqual(round2Args.backupState, backupState);
  });

  it('should pass round2 response to finalizeCallback', async function () {
    await utils.createKeychainsWithExternalSigner({ enterprise, callbacks });

    const finalizeArgs = (callbacks.finalizeCallback as sinon.SinonStub).firstCall.args[0];
    assert.deepStrictEqual(finalizeArgs.bitgoMsg2, bitgoMsg2);
    assert.strictEqual(finalizeArgs.bitgoCommonKeychain, commonKeychain);
    assert.deepStrictEqual(finalizeArgs.userState, userState);
    assert.deepStrictEqual(finalizeArgs.backupState, backupState);
  });

  it('should register keychains with isMPCv2: true', async function () {
    await utils.createKeychainsWithExternalSigner({ enterprise, callbacks });

    const mockKeychains = (utils as any).baseCoin.keychains();
    const addCalls = (mockKeychains.add as sinon.SinonStub).getCalls();
    assert.ok(addCalls.length >= 2, 'keychains.add should be called for user and backup');
    for (const call of addCalls) {
      assert.strictEqual(call.args[0].isMPCv2, true);
      assert.strictEqual(call.args[0].keyType, 'tss');
      assert.strictEqual(call.args[0].commonKeychain, commonKeychain);
    }
  });

  it('should reject when finalizeCallback returns mismatched commonKeychain', async function () {
    (callbacks.finalizeCallback as sinon.SinonStub).resolves({ commonKeychain: 'different-keychain' });

    await assert.rejects(
      () => utils.createKeychainsWithExternalSigner({ enterprise, callbacks }),
      /Common keychains do not match/
    );
  });

  it('should reject when round2 returns mismatched sessionId', async function () {
    (utils.sendKeyGenerationRound2 as sinon.SinonStub).resolves({
      sessionId: 'different-session' as any,
      commonPublicKeychain: commonKeychain as any,
      bitgoMsg2,
    });

    await assert.rejects(
      () => utils.createKeychainsWithExternalSigner({ enterprise, callbacks }),
      /Round 1 and round 2 session IDs do not match/
    );
  });

  it('should reject when BitGo EdDSA MPCv2 GPG public key is missing', async function () {
    (utils as any).bitgoEddsaMpcv2PublicGpgKey = undefined;

    await assert.rejects(
      () => utils.createKeychainsWithExternalSigner({ enterprise, callbacks }),
      /Failed to get BitGo EdDSA MPCv2 GPG public key/
    );
  });
});

describe('EddsaMPCv2Utils.getMpcV2RetrofitDataFromMpcV1Keys', () => {
  let utils: EddsaMPCv2Utils;
  // Real 3-party MPCv1 EdDSA key shares: 1 = user, 2 = backup, 3 = bitgo.
  let userSigningMaterial: Record<string, unknown>;
  let backupSigningMaterial: Record<string, unknown>;
  let expectedUserPShare: { y: string; u: string; chaincode: string };
  let expectedBackupPShare: { y: string; u: string; chaincode: string };

  before(async () => {
    const MPC = await getInitializedMpcInstance();
    const user = MPC.keyShare(1, 2, 3);
    const backup = MPC.keyShare(2, 2, 3);
    const bitgo = MPC.keyShare(3, 2, 3);

    expectedUserPShare = MPC.keyCombine(user.uShare, [backup.yShares[1], bitgo.yShares[1]]).pShare;
    expectedBackupPShare = MPC.keyCombine(backup.uShare, [user.yShares[2], bitgo.yShares[2]]).pShare;

    userSigningMaterial = {
      uShare: user.uShare,
      bitgoYShare: bitgo.yShares[1],
      backupYShare: backup.yShares[1],
    };
    backupSigningMaterial = {
      uShare: backup.uShare,
      bitgoYShare: bitgo.yShares[2],
      userYShare: user.yShares[2],
    };
  });

  beforeEach(() => {
    const mockBitGo = {} as unknown as BitGoBase;
    const mockCoin = {} as unknown as IBaseCoin;
    utils = new EddsaMPCv2Utils(mockBitGo, mockCoin);
  });

  it('derives matching expectedPk and chainCode for user and backup from real MPCv1 key combine', async () => {
    const { userRetrofitData, backupRetrofitData } = await utils.getMpcV2RetrofitDataFromMpcV1Keys({
      mpcv1UserKeyShare: JSON.stringify(userSigningMaterial),
      mpcv1BackupKeyShare: JSON.stringify(backupSigningMaterial),
    });

    assert.strictEqual(userRetrofitData.expectedPk, expectedUserPShare.y);
    assert.strictEqual(backupRetrofitData.expectedPk, expectedBackupPShare.y);
    assert.strictEqual(userRetrofitData.expectedPk, backupRetrofitData.expectedPk);

    assert.strictEqual(userRetrofitData.chainCode, expectedUserPShare.chaincode);
    assert.strictEqual(backupRetrofitData.chainCode, expectedBackupPShare.chaincode);
    assert.strictEqual(userRetrofitData.chainCode, backupRetrofitData.chainCode);
  });

  it('derives s_i_0 as the combined pShare.u (clamped scalar) for each party', async () => {
    const { userRetrofitData, backupRetrofitData } = await utils.getMpcV2RetrofitDataFromMpcV1Keys({
      mpcv1UserKeyShare: JSON.stringify(userSigningMaterial),
      mpcv1BackupKeyShare: JSON.stringify(backupSigningMaterial),
    });

    assert.strictEqual(userRetrofitData.s_i_0, expectedUserPShare.u);
    assert.strictEqual(backupRetrofitData.s_i_0, expectedBackupPShare.u);
    assert.notStrictEqual(userRetrofitData.s_i_0, backupRetrofitData.s_i_0);
  });

  it('throws if user key is missing uShare', async () => {
    const keyNoUShare = JSON.stringify({
      bitgoYShare: userSigningMaterial.bitgoYShare,
      backupYShare: userSigningMaterial.backupYShare,
    });
    await assert.rejects(
      () =>
        utils.getMpcV2RetrofitDataFromMpcV1Keys({
          mpcv1UserKeyShare: keyNoUShare,
          mpcv1BackupKeyShare: JSON.stringify(backupSigningMaterial),
        }),
      /MPCv1 key material missing uShare/
    );
  });

  it('throws if user key is missing bitgoYShare', async () => {
    const keyNoBitgoYShare = JSON.stringify({
      uShare: userSigningMaterial.uShare,
      backupYShare: userSigningMaterial.backupYShare,
    });
    await assert.rejects(
      () =>
        utils.getMpcV2RetrofitDataFromMpcV1Keys({
          mpcv1UserKeyShare: keyNoBitgoYShare,
          mpcv1BackupKeyShare: JSON.stringify(backupSigningMaterial),
        }),
      /MPCv1 key material missing bitgoYShare/
    );
  });

  it('throws if user key is missing backupYShare', async () => {
    const keyNoBackupYShare = JSON.stringify({
      uShare: userSigningMaterial.uShare,
      bitgoYShare: userSigningMaterial.bitgoYShare,
    });
    await assert.rejects(
      () =>
        utils.getMpcV2RetrofitDataFromMpcV1Keys({
          mpcv1UserKeyShare: keyNoBackupYShare,
          mpcv1BackupKeyShare: JSON.stringify(backupSigningMaterial),
        }),
      /User MPCv1 key material missing backupYShare/
    );
  });

  it('throws if backup key is missing uShare', async () => {
    const keyNoUShare = JSON.stringify({
      bitgoYShare: backupSigningMaterial.bitgoYShare,
      userYShare: backupSigningMaterial.userYShare,
    });
    await assert.rejects(
      () =>
        utils.getMpcV2RetrofitDataFromMpcV1Keys({
          mpcv1UserKeyShare: JSON.stringify(userSigningMaterial),
          mpcv1BackupKeyShare: keyNoUShare,
        }),
      /MPCv1 key material missing uShare/
    );
  });

  it('throws if backup key is missing bitgoYShare', async () => {
    const keyNoBitgoYShare = JSON.stringify({
      uShare: backupSigningMaterial.uShare,
      userYShare: backupSigningMaterial.userYShare,
    });
    await assert.rejects(
      () =>
        utils.getMpcV2RetrofitDataFromMpcV1Keys({
          mpcv1UserKeyShare: JSON.stringify(userSigningMaterial),
          mpcv1BackupKeyShare: keyNoBitgoYShare,
        }),
      /MPCv1 key material missing bitgoYShare/
    );
  });

  it('throws if backup key is missing userYShare', async () => {
    const keyNoUserYShare = JSON.stringify({
      uShare: backupSigningMaterial.uShare,
      bitgoYShare: backupSigningMaterial.bitgoYShare,
    });
    await assert.rejects(
      () =>
        utils.getMpcV2RetrofitDataFromMpcV1Keys({
          mpcv1UserKeyShare: JSON.stringify(userSigningMaterial),
          mpcv1BackupKeyShare: keyNoUserYShare,
        }),
      /Backup MPCv1 key material missing userYShare/
    );
  });
});

describe('EddsaMPCv2Utils.getKeyDataForRetrofit', () => {
  let userSigningMaterial: Record<string, unknown>;
  let backupSigningMaterial: Record<string, unknown>;
  let expectedUserPShare: { y: string; u: string; chaincode: string };
  let expectedBackupPShare: { y: string; u: string; chaincode: string };

  before(async () => {
    const MPC = await getInitializedMpcInstance();
    const user = MPC.keyShare(1, 2, 3);
    const backup = MPC.keyShare(2, 2, 3);
    const bitgo = MPC.keyShare(3, 2, 3);

    expectedUserPShare = MPC.keyCombine(user.uShare, [backup.yShares[1], bitgo.yShares[1]]).pShare;
    expectedBackupPShare = MPC.keyCombine(backup.uShare, [user.yShares[2], bitgo.yShares[2]]).pShare;

    userSigningMaterial = {
      uShare: user.uShare,
      bitgoYShare: bitgo.yShares[1],
      backupYShare: backup.yShares[1],
    };
    backupSigningMaterial = {
      uShare: backup.uShare,
      bitgoYShare: bitgo.yShares[2],
      userYShare: user.yShares[2],
    };
  });

  it('derives USER retrofit data matching keyCombine pShare fields', async () => {
    const retrofitData = await EddsaMPCv2Utils.getKeyDataForRetrofit(
      JSON.stringify(userSigningMaterial),
      MPCv2PartiesEnum.USER
    );

    assert.strictEqual(retrofitData.s_i_0, expectedUserPShare.u);
    assert.strictEqual(retrofitData.expectedPk, expectedUserPShare.y);
    assert.strictEqual(retrofitData.chainCode, expectedUserPShare.chaincode);
  });

  it('derives BACKUP retrofit data matching keyCombine pShare fields', async () => {
    const retrofitData = await EddsaMPCv2Utils.getKeyDataForRetrofit(
      JSON.stringify(backupSigningMaterial),
      MPCv2PartiesEnum.BACKUP
    );

    assert.strictEqual(retrofitData.s_i_0, expectedBackupPShare.u);
    assert.strictEqual(retrofitData.expectedPk, expectedBackupPShare.y);
    assert.strictEqual(retrofitData.chainCode, expectedBackupPShare.chaincode);
  });

  it('throws if USER material is missing backupYShare', async () => {
    const keyNoBackupYShare = JSON.stringify({
      uShare: userSigningMaterial.uShare,
      bitgoYShare: userSigningMaterial.bitgoYShare,
    });
    await assert.rejects(
      () => EddsaMPCv2Utils.getKeyDataForRetrofit(keyNoBackupYShare, MPCv2PartiesEnum.USER),
      /User MPCv1 key material missing backupYShare/
    );
  });

  it('throws if BACKUP material is missing userYShare', async () => {
    const keyNoUserYShare = JSON.stringify({
      uShare: backupSigningMaterial.uShare,
      bitgoYShare: backupSigningMaterial.bitgoYShare,
    });
    await assert.rejects(
      () => EddsaMPCv2Utils.getKeyDataForRetrofit(keyNoUserYShare, MPCv2PartiesEnum.BACKUP),
      /Backup MPCv1 key material missing userYShare/
    );
  });

  it('USER and BACKUP expectedPk and chainCode match when built from the same three keyShares', async () => {
    const userRetrofitData = await EddsaMPCv2Utils.getKeyDataForRetrofit(
      JSON.stringify(userSigningMaterial),
      MPCv2PartiesEnum.USER
    );
    const backupRetrofitData = await EddsaMPCv2Utils.getKeyDataForRetrofit(
      JSON.stringify(backupSigningMaterial),
      MPCv2PartiesEnum.BACKUP
    );

    assert.strictEqual(userRetrofitData.expectedPk, backupRetrofitData.expectedPk);
    assert.strictEqual(userRetrofitData.chainCode, backupRetrofitData.chainCode);
  });
});

describe('EddsaMPCv2Utils.getUserAndBackupSession', () => {
  let utils: EddsaMPCv2Utils;
  let userSigningMaterial: Record<string, unknown>;
  let backupSigningMaterial: Record<string, unknown>;

  before(async () => {
    const MPC = await getInitializedMpcInstance();
    const user = MPC.keyShare(1, 2, 3);
    const backup = MPC.keyShare(2, 2, 3);
    const bitgo = MPC.keyShare(3, 2, 3);
    userSigningMaterial = {
      uShare: user.uShare,
      bitgoYShare: bitgo.yShares[1],
      backupYShare: backup.yShares[1],
    };
    backupSigningMaterial = {
      uShare: backup.uShare,
      bitgoYShare: bitgo.yShares[2],
      userYShare: user.yShares[2],
    };
  });

  beforeEach(() => {
    const mockBitGo = {} as unknown as BitGoBase;
    const mockCoin = {} as unknown as IBaseCoin;
    utils = new EddsaMPCv2Utils(mockBitGo, mockCoin);
  });

  afterEach(() => {
    sinon.restore();
  });

  it('returns plain DKG sessions when retrofit is undefined', async () => {
    const { userDkg, backupDkg } = await (utils as any).getUserAndBackupSession(undefined);
    assert.ok(userDkg, 'user DKG should be created');
    assert.ok(backupDkg, 'backup DKG should be created');
  });

  it('returns retrofit-seeded DKG sessions when retrofit payload is supplied', async () => {
    const retrofit = {
      decryptedUserKey: JSON.stringify(userSigningMaterial),
      decryptedBackupKey: JSON.stringify(backupSigningMaterial),
      walletId: 'wallet-123',
    };
    const { userDkg, backupDkg } = await (utils as any).getUserAndBackupSession(retrofit);
    assert.ok(userDkg, 'user DKG should be created with retrofit data');
    assert.ok(backupDkg, 'backup DKG should be created with retrofit data');
  });
});

describe('EddsaMPCv2Utils.createKeychains with retrofit wiring', () => {
  let utils: EddsaMPCv2Utils;
  let userSigningMaterial: Record<string, unknown>;
  let backupSigningMaterial: Record<string, unknown>;
  let bitgoGpgPublicKeyArmored: string;
  const enterprise = 'enterprise-id';
  const sessionId = 'session-001';
  const walletId = 'wallet-retrofit-123';

  before(async () => {
    const MPC = await getInitializedMpcInstance();
    const user = MPC.keyShare(1, 2, 3);
    const backup = MPC.keyShare(2, 2, 3);
    const bitgo = MPC.keyShare(3, 2, 3);
    userSigningMaterial = {
      uShare: user.uShare,
      bitgoYShare: bitgo.yShares[1],
      backupYShare: backup.yShares[1],
    };
    backupSigningMaterial = {
      uShare: backup.uShare,
      bitgoYShare: bitgo.yShares[2],
      userYShare: user.yShares[2],
    };
    // Generate a real Ed25519 GPG key to stand in for the BitGo GPG key
    const bitgoGpgKeyPair = await generateGPGKeyPair('ed25519');
    bitgoGpgPublicKeyArmored = bitgoGpgKeyPair.publicKey;
  });

  beforeEach(() => {
    const mockBitGo = {
      getEnv: sinon.stub().returns('dev'),
      encrypt: sinon.stub().resolves('encrypted'),
    } as any;
    const mockKeychains = {
      add: sinon
        .stub()
        .callsFake((params: any) =>
          Promise.resolve({ id: `${params.source}-key-id`, commonKeychain: 'a'.repeat(128), isMPCv2: true })
        ),
    };
    const mockCoin = {
      keychains: sinon.stub().returns(mockKeychains),
    } as any;

    utils = new EddsaMPCv2Utils(mockBitGo, mockCoin);
    sinon.stub(utils, 'getBitgoGpgPubkeyBasedOnFeatureFlags' as any).resolves({ eddsaMpcv2PublicKey: null });
    // Use a real armored GPG public key so pgp.readKey() succeeds inside createKeychains
    (utils as any).bitgoEddsaMpcv2PublicGpgKey = { armor: () => bitgoGpgPublicKeyArmored };
    sinon.stub(utils as any, 'addBitgoKeychain').resolves({ id: 'bitgo-key-id', commonKeychain: 'a'.repeat(128) });
  });

  afterEach(() => {
    sinon.restore();
  });

  it('spreads walletId into round-1 payload when retrofit is provided', async () => {
    const capturedPayloads: any[] = [];
    sinon.stub(utils, 'sendKeyGenerationRound1').callsFake(async (_enterprise: string, payload: any) => {
      capturedPayloads.push(payload);
      // Return a bad bitgoMsg1 to short-circuit the ceremony after R1 capture
      return { sessionId: sessionId as any, bitgoMsg1: { message: '', signature: '' } as any };
    });

    const retrofit = {
      decryptedUserKey: JSON.stringify(userSigningMaterial),
      decryptedBackupKey: JSON.stringify(backupSigningMaterial),
      walletId,
    };

    await assert.rejects(
      () => utils.createKeychains({ passphrase: 'test', enterprise, retrofit }),
      () => true
    );

    assert.strictEqual(capturedPayloads.length, 1, 'sendKeyGenerationRound1 should be called once');
    assert.strictEqual(capturedPayloads[0].walletId, walletId, 'walletId must be present in round-1 payload');
  });

  it('omits walletId from round-1 payload when retrofit is absent', async () => {
    const capturedPayloads: any[] = [];
    sinon.stub(utils, 'sendKeyGenerationRound1').callsFake(async (_enterprise: string, payload: any) => {
      capturedPayloads.push(payload);
      return { sessionId: sessionId as any, bitgoMsg1: { message: '', signature: '' } as any };
    });

    await assert.rejects(
      () => utils.createKeychains({ passphrase: 'test', enterprise }),
      () => true
    );

    assert.strictEqual(capturedPayloads.length, 1, 'sendKeyGenerationRound1 should be called once');
    assert.strictEqual(capturedPayloads[0].walletId, undefined, 'walletId must be absent when no retrofit');
  });
});

describe('EddsaMPCv2Utils.signTxRequest token recipient verification', () => {
  const recipientAddress = 'CHc8TiF9xoXoqoYEaQgVVwh2wXLjdAuHvD54SikuLZff';
  const txRequest = {
    txRequestId: 'txreq-token',
    walletId: 'wallet-token',
    enterpriseId: 'enterprise-token',
    apiVersion: 'full',
    transactions: [{ unsignedTx: { signableHex: 'deadbeef', derivationPath: 'm/0', serializedTxHex: 'deadbeef' } }],
    intent: {
      intentType: 'payment',
      recipients: [{ address: { address: recipientAddress }, amount: { value: '1', symbol: 'tsol:usdcv2' } }],
    },
    unsignedTxs: [],
  } as unknown as TxRequest;

  async function captureVerifiedTxParams(chain: string): Promise<{ recipients?: { tokenName?: string }[] }> {
    const verifyTransaction = sinon.stub().resolves(true);
    const baseCoin = {
      getMPCAlgorithm: () => 'eddsa',
      getChain: () => chain,
      verifyTransaction,
    } as unknown as IBaseCoin;
    const wallet = {
      id: () => 'wallet-token',
      multisigType: () => 'tss',
    } as unknown as IWallet;
    const utils = new EddsaMPCv2Utils({ setRequestTracer: sinon.stub() } as unknown as BitGoBase, baseCoin, wallet);
    sinon.stub(utils as any, 'pickBitgoPubGpgKeyForSigning').resolves({ armor: () => 'key' });
    // Signing itself is out of scope; verification runs before the WASM rounds and the rounds throw on a bad share.
    await utils
      .signTxRequest({ txRequest, prv: 'bm90IGEgc2hhcmU=', reqId: new RequestTracer() })
      .catch(() => undefined);
    assert.strictEqual(verifyTransaction.callCount, 1);
    return verifyTransaction.firstCall.args[0].txParams;
  }

  afterEach(() => sinon.restore());

  it('keeps tokenName when the wallet is loaded via its token coin and no txParams are supplied', async () => {
    const txParams = await captureVerifiedTxParams('tsol:usdcv2');
    assert.strictEqual(txParams.recipients?.[0].tokenName, 'tsol:usdcv2');
  });

  it('keeps tokenName when the wallet is loaded via the native coin', async () => {
    const txParams = await captureVerifiedTxParams('tsol');
    assert.strictEqual(txParams.recipients?.[0].tokenName, 'tsol:usdcv2');
  });
});
