//
// Test for Keychains
//

import { CoinFamily, CoinKind, coins, KeyCurve, UnderlyingAsset } from '@bitgo/statics';
import * as assert from 'assert';
import * as _ from 'lodash';
import nock = require('nock');
import should = require('should');
import * as sinon from 'sinon';

import {
  common,
  decodeOrElse,
  ECDSAUtils,
  EDDSAUtils,
  KeyEncryptionUpgradeFailureReason,
  KeyEncryptionUpgradeSkipReason,
  Keychain,
  Keychains,
  OvcShare,
} from '@bitgo/sdk-core';
import { TestBitGo } from '@bitgo/sdk-test';
import { BitGo } from '../../../src/bitgo';
import { SinonStub } from 'sinon';

describe('V2 Keychains', function () {
  let bitgo;
  let basecoin;
  let keychains;
  let bgUrl;

  before(function () {
    bitgo = TestBitGo.decorate(BitGo, { env: 'mock' });
    bitgo.initializeTestVars();
    bitgo.setValidate(false);
    basecoin = bitgo.coin('tltc');
    keychains = basecoin.keychains();

    bgUrl = common.Environments[bitgo.getEnv()].uri;
  });

  describe('Add Keychain', function () {
    it('should add a keychain', async function () {
      const scope = nock(bgUrl)
        .post('/api/v2/tltc/key', function (body) {
          body.pub.should.equal('pub');
          body.derivedFromParentWithSeed.should.equal('derivedFromParentWithSeed');
          return true;
        })
        .reply(200, {});
      await keychains.add({ pub: 'pub', derivedFromParentWithSeed: 'derivedFromParentWithSeed' });
      scope.done();
    });

    it('should add a safe child keychain with derivedFromParentWithPath', async function () {
      const scope = nock(bgUrl)
        .post('/api/v2/tltc/key', function (body) {
          body.pub.should.equal('pub');
          body.parent.should.equal('parent-key-id');
          body.safeId.should.equal('safe-id');
          body.derivedFromParentWithPath.should.equal("m/7'");
          should.equal(body.path, undefined);
          should.equal(body.derivedFromParentWithSeed, undefined);
          return true;
        })
        .reply(200, { id: 'child-key-id', derivedFromParentWithPath: "m/7'", path: '/0/0' });
      const result = await keychains.add({
        pub: 'pub',
        parent: 'parent-key-id',
        safeId: 'safe-id',
        derivedFromParentWithPath: "m/7'",
      });
      result.derivedFromParentWithPath.should.equal("m/7'");
      scope.done();
    });
  });

  /**
   * This section's intention is to provide some key generation sanity checking. generateKeyPair is a general surface
   * for key generation but the keys are treated the same by BitGo down the line. Any SECP256K1 based coins key-pairs can
   * be re-used so need to be the same.
   **/
  describe('Key generation enforcement for SECP256K1', function () {
    // iterate over non-fiat crypto secp coins
    const coinFamilyValues = Object.keys(CoinFamily).map((n) => n.toLowerCase());
    const cryptoSecpCoins = coins.filter(
      (n) =>
        n.primaryKeyCurve === KeyCurve.Secp256k1 &&
        n.kind === CoinKind.CRYPTO &&
        n.asset !== UnderlyingAsset.USD &&
        n.asset !== UnderlyingAsset.AVAXP &&
        n.asset !== UnderlyingAsset.APECHAIN &&
        n.asset !== UnderlyingAsset.DOGE &&
        n.asset !== UnderlyingAsset.ETHW &&
        n.asset !== UnderlyingAsset.KAVACOSMOS &&
        n.asset !== UnderlyingAsset.COREUM &&
        n.asset !== UnderlyingAsset.BERA &&
        n.asset !== UnderlyingAsset.ISLM &&
        n.asset !== UnderlyingAsset.ARBETH && // TODO(WIN-692): remove this once coin-specific module for arbeth is added
        n.asset !== UnderlyingAsset.OPETH && // TODO(WIN-692): remove this once coin-specific module for opeth is added
        n.asset !== UnderlyingAsset.ZKETH && // TODO(WIN-1427): remove this once coin-specific module for zketh is added
        n.asset !== UnderlyingAsset.OAS && // TODO(WIN-3696): remove this once coin-specific module for oas is added
        n.asset !== UnderlyingAsset.COREDAO && // TODO(WIN-3696): remove this once coin-specific module for coredao is added
        n.asset !== UnderlyingAsset.FLR && // TODO(WIN-4215): remove this once coin-specific module for FLR is added
        n.asset !== UnderlyingAsset.SGB && // TODO(WIN-4216): remove this once coin-specific module for SGB is added
        n.asset !== UnderlyingAsset.WEMIX && // TODO(WIN-4177): remove this once coin-specific module for WEMIX is added
        n.asset !== UnderlyingAsset.XDC && // TODO(WIN-4173): remove this once coin-specific module for XDC is added
        n.asset !== UnderlyingAsset.RUNE &&
        n.asset !== UnderlyingAsset.BABY &&
        n.asset !== UnderlyingAsset.ICP &&
        n.asset !== UnderlyingAsset.VFX && // generateKeyPair returns a compressed hex public key, like ICP
        n.asset !== UnderlyingAsset.MANTRA &&
        n.asset !== UnderlyingAsset.MON &&
        n.asset !== UnderlyingAsset.OG &&
        n.asset !== UnderlyingAsset.WORLD &&
        n.asset !== UnderlyingAsset.PHRS &&
        n.asset !== UnderlyingAsset.CTC &&
        n.asset !== UnderlyingAsset.HYPEEVM &&
        n.asset !== UnderlyingAsset.XPL &&
        n.asset !== UnderlyingAsset.SONEIUM &&
        n.asset !== UnderlyingAsset.VET &&
        n.asset !== UnderlyingAsset.CRONOS &&
        n.asset !== UnderlyingAsset.FETCHAI &&
        n.asset !== UnderlyingAsset.INITIA &&
        n.asset !== UnderlyingAsset.ASI &&
        n.asset !== UnderlyingAsset.SONIC &&
        n.asset !== UnderlyingAsset.SEIEVM &&
        n.asset !== UnderlyingAsset.KAIA &&
        n.asset !== UnderlyingAsset.IRYS &&
        n.asset !== UnderlyingAsset.LINEAETH &&
        n.asset !== UnderlyingAsset.IP && // Data Network
        n.asset !== UnderlyingAsset.BASEETH &&
        n.asset !== UnderlyingAsset.SOMI &&
        n.asset !== UnderlyingAsset.FLRP &&
        n.asset !== UnderlyingAsset.FLUENTETH &&
        n.asset !== UnderlyingAsset.MANTLE &&
        n.asset !== UnderlyingAsset.H &&
        n.asset !== UnderlyingAsset.HOODETH &&
        n.asset !== UnderlyingAsset.HPPETH &&
        n.asset !== UnderlyingAsset.JOVAYETH &&
        n.asset !== UnderlyingAsset.OKBXLAYER &&
        n.asset !== UnderlyingAsset.UNIETH &&
        n.asset !== UnderlyingAsset.MORPH &&
        n.asset !== UnderlyingAsset.MORPHETH &&
        n.asset !== UnderlyingAsset.DOGEOS &&
        n.asset !== UnderlyingAsset.MEGAETH &&
        n.asset !== UnderlyingAsset.ARCUSDC &&
        n.asset !== UnderlyingAsset.ZKSYNCERA &&
        n.asset !== UnderlyingAsset.HYPERLIQUID &&
        n.asset !== UnderlyingAsset.BOBAETH &&
        coinFamilyValues.includes(n.name)
    );

    const expectedXpub =
      'xpub661MyMwAqRbcGpZf8mxNWhSPdWaLGvQzzage6vq2oQFzq8toVzmkjygYZ3HcZw6eCzAfn9ZdyGjKoKkcpKwackdgznVbiunpq7rkxDu7quS';
    const expectedXprv =
      'xprv9s21ZrQH143K4LVC2kRN9ZVf5UjqsTh9dMm3JYRRF4j1xLZexTTWCBN4hmdZUHeT3vCJPL181ErVaY489ArBKSWaB7Du7vyVS6XC43WtK7A';

    const seed = Buffer.from('this is some random seed we will use', 'utf-8');

    cryptoSecpCoins.forEach((coin) => {
      it(`should create the same ${coin.name} key with the same seed`, function () {
        const currentCoin = bitgo.coin(coin.name);
        const keyPair = currentCoin.generateKeyPair(seed);

        should.exist(keyPair.pub);
        should.exist(keyPair.prv);

        keyPair.pub.should.equal(expectedXpub);
        keyPair.prv.should.equal(expectedXprv);
      });
    });
  });

  describe('Update Password', function () {
    const oldPassword = 'oldPassword';
    const newPassword = 'newPassword';
    const otherPassword = 'otherPassword';

    describe('should fail', function () {
      let sandbox;
      beforeEach(function () {
        sandbox = sinon.createSandbox();
      });

      afterEach(function () {
        sandbox.restore();
      });

      it('to update the password', async function () {
        await keychains
          .updatePassword({ newPassword: '5678' })
          .should.be.rejectedWith('Missing parameter: oldPassword');

        await keychains
          .updatePassword({ oldPassword: 1234, newPassword: '5678' })
          .should.be.rejectedWith('Expecting parameter string: oldPassword but found number');

        await keychains
          .updatePassword({ oldPassword: '1234' })
          .should.be.rejectedWith('Missing parameter: newPassword');

        await keychains
          .updatePassword({ oldPassword: '1234', newPassword: 5678 })
          .should.be.rejectedWith('Expecting parameter string: newPassword but found number');
      });

      it('to update the password for a single keychain', async function () {
        (() => keychains.updateSingleKeychainPassword({ newPassword: '5678' })).should.throw(
          'expected old password to be a string'
        );

        (() => keychains.updateSingleKeychainPassword({ oldPassword: 1234, newPassword: '5678' })).should.throw(
          'expected old password to be a string'
        );

        (() => keychains.updateSingleKeychainPassword({ oldPassword: '1234' })).should.throw(
          'expected new password to be a string'
        );

        (() => keychains.updateSingleKeychainPassword({ oldPassword: '1234', newPassword: 5678 })).should.throw();

        (() => keychains.updateSingleKeychainPassword({ oldPassword: '1234', newPassword: '5678' })).should.throw(
          'expected keychain to be an object with an encryptedPrv property'
        );

        (() =>
          keychains.updateSingleKeychainPassword({
            oldPassword: '1234',
            newPassword: '5678',
            keychain: {},
          })).should.throw('expected keychain to be an object with an encryptedPrv property');

        (() =>
          keychains.updateSingleKeychainPassword({
            oldPassword: '1234',
            newPassword: '5678',
            keychain: { encryptedPrv: 123 },
          })).should.throw('expected keychain to be an object with an encryptedPrv property');

        const keychain = { encryptedPrv: await bitgo.encrypt({ input: 'xprv1', password: otherPassword }) };
        (() => keychains.updateSingleKeychainPassword({ oldPassword, newPassword, keychain })).should.throw(
          'password used to decrypt keychain private key is incorrect'
        );
      });

      it('to update the password for a single keychain (async)', async function () {
        await keychains
          .updateSingleKeychainPassword({ newPassword: '5678' })
          .should.be.rejectedWith('expected old password to be a string');

        await keychains
          .updateSingleKeychainPassword({ oldPassword: 1234, newPassword: '5678' })
          .should.be.rejectedWith('expected old password to be a string');

        await keychains
          .updateSingleKeychainPassword({ oldPassword: '1234' })
          .should.be.rejectedWith('expected new password to be a string');

        await keychains
          .updateSingleKeychainPassword({ oldPassword: '1234', newPassword: 5678 })
          .should.be.rejectedWith('expected new password to be a string');

        await keychains
          .updateSingleKeychainPassword({ oldPassword: '1234', newPassword: '5678' })
          .should.be.rejectedWith('expected keychain to be an object with an encryptedPrv property');

        await keychains
          .updateSingleKeychainPassword({ oldPassword: '1234', newPassword: '5678', keychain: {} })
          .should.be.rejectedWith('expected keychain to be an object with an encryptedPrv property');

        await keychains
          .updateSingleKeychainPassword({
            oldPassword: '1234',
            newPassword: '5678',
            keychain: { encryptedPrv: 123 },
          })
          .should.be.rejectedWith('expected keychain to be an object with an encryptedPrv property');

        // wrong password — decrypt fails
        const keychain = { encryptedPrv: await bitgo.encrypt({ input: 'xprv1', password: otherPassword }) };
        await keychains
          .updateSingleKeychainPassword({ oldPassword, newPassword, keychain })
          .should.be.rejectedWith('failed to update keychain password: incorrect password');

        // invalid JSON in encryptedPrv
        await keychains
          .updateSingleKeychainPassword({ oldPassword, newPassword, keychain: { encryptedPrv: 'not-valid-json' } })
          .should.be.rejectedWith('failed to update keychain password: decrypt: ciphertext is not valid JSON');

        // unknown envelope version
        const unknownVersionEnvelope = JSON.stringify({ v: 99, ct: 'abc' });
        await keychains
          .updateSingleKeychainPassword({
            oldPassword,
            newPassword,
            keychain: { encryptedPrv: unknownVersionEnvelope },
          })
          .should.be.rejectedWith('failed to update keychain password: decrypt: unknown envelope version 99');
      });

      it('on any other error', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              {
                pub: 'xpub1',
                encryptedPrv: encXprv1,
              },
            ],
          });

        sandbox.stub(keychains, 'updateSingleKeychainPassword').throws('error', 'some random error');

        await keychains.updatePassword({ oldPassword, newPassword }).should.be.rejectedWith('some random error');
      });
    });

    describe('successful password update', function () {
      const validateKeys = async function (keys, newPassword, expectedLength) {
        assert.ok(Object.keys(keys).length === expectedLength, 'should have the expected number of keys');
        for (const [key, value] of Object.entries(keys)) {
          assert.ok(key.includes('xpub') || key.includes('randomid'), 'key should be xpub or randomid');
          const decryptedPrv = await bitgo.decrypt({ input: value as string, password: newPassword });
          decryptedPrv.should.startWith('xprv');
        }
      };

      it('receive only one page when listing keychains', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: otherPassword });
        const encXprv3 = await bitgo.encrypt({ input: 'xprv3', password: oldPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              {
                pub: 'xpub1',
                encryptedPrv: encXprv1,
              },
              {
                pub: 'xpub2',
                encryptedPrv: encXprv2,
              },
              {
                id: 'randomid1',
                type: 'tss',
                encryptedPrv: encXprv3,
              },
            ],
          });

        const keys = await keychains.updatePassword({ oldPassword: oldPassword, newPassword: newPassword });
        await validateKeys(keys, newPassword, 2);
      });

      it('receive multiple pages when listing keychains', async function () {
        const prevId = 'prevId';
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: otherPassword });
        const encXprv3a = await bitgo.encrypt({ input: 'xprv3', password: oldPassword });
        const encXprv3b = await bitgo.encrypt({ input: 'xprv3', password: oldPassword });
        const encXprv4 = await bitgo.encrypt({ input: 'xprv4', password: otherPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            nextBatchPrevId: prevId,
            keys: [
              {
                pub: 'xpub1',
                encryptedPrv: encXprv1,
              },
              {
                pub: 'xpub2',
                encryptedPrv: encXprv2,
              },
              {
                id: 'randomid1',
                type: 'tss',
                encryptedPrv: encXprv3a,
              },
            ],
          });

        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(function queryNextPageMatch(queryObject) {
            return queryObject.prevId === prevId;
          })
          .reply(200, {
            keys: [
              {
                pub: 'xpub3',
                encryptedPrv: encXprv3b,
              },
              {
                pub: 'xpub4',
                encryptedPrv: encXprv4,
              },
            ],
          });

        const keys = await keychains.updatePassword({ oldPassword: oldPassword, newPassword: newPassword });
        await validateKeys(keys, newPassword, 3);
      });

      it('single keychain password update', async () => {
        const prv = 'xprvtest';
        const keychain = {
          xpub: 'xpub123',
          encryptedPrv: await bitgo.encrypt({ input: prv, password: oldPassword }),
        };

        const newKeychain = await keychains.updateSingleKeychainPassword({ keychain, oldPassword, newPassword });

        const decryptedPrv = await bitgo.decrypt({ input: newKeychain.encryptedPrv, password: newPassword });
        decryptedPrv.should.equal(prv);
      });

      it('single keychain password update emits a v2 (Argon2id) envelope for a v2 input', async () => {
        const prv = 'xprvtest-v2';
        const encryptedPrv = await bitgo.encrypt({ input: prv, password: oldPassword, encryptionVersion: 2 });
        const envelope = JSON.parse(encryptedPrv);
        envelope.v.should.equal(2, 'pre-condition: keychain must be v2-encrypted');

        const keychain = { xpub: 'xpub123', encryptedPrv };
        const newKeychain = await keychains.updateSingleKeychainPassword({ keychain, oldPassword, newPassword });

        const newEnvelope = JSON.parse(newKeychain.encryptedPrv);
        newEnvelope.v.should.equal(2, 're-encrypted keychain must still be v2');

        const decryptedPrv = await bitgo.decrypt({ input: newKeychain.encryptedPrv, password: newPassword });
        decryptedPrv.should.equal(prv, 'new password must decrypt to original prv');

        await bitgo.decrypt({ input: newKeychain.encryptedPrv, password: oldPassword }).should.be.rejected();
      });

      it('single keychain password update preserves a v1 (SJCL) envelope by default', async () => {
        const prv = 'xprvtest-v1';
        const encryptedPrv = await bitgo.encrypt({ input: prv, password: oldPassword, encryptionVersion: 1 });
        JSON.parse(encryptedPrv).should.not.have.property('v', 2, 'pre-condition: input must not be v2');

        const keychain = { xpub: 'xpub123', encryptedPrv };
        const newKeychain = await keychains.updateSingleKeychainPassword({ keychain, oldPassword, newPassword });

        JSON.parse(newKeychain.encryptedPrv).should.not.have.property('v', 2, 'v1 keychain must stay v1 by default');

        const decryptedPrv = await bitgo.decrypt({ input: newKeychain.encryptedPrv, password: newPassword });
        decryptedPrv.should.equal(prv, 'new password must decrypt to original prv');

        await bitgo.decrypt({ input: newKeychain.encryptedPrv, password: oldPassword }).should.be.rejected();
      });

      it('single keychain password update upgrades a v1 envelope to v2 when encryptionVersion: 2 is passed', async () => {
        const prv = 'xprvtest-v1-opt-in';
        const encryptedPrv = await bitgo.encrypt({ input: prv, password: oldPassword, encryptionVersion: 1 });

        const keychain = { xpub: 'xpub123', encryptedPrv };
        const newKeychain = await keychains.updateSingleKeychainPassword({
          keychain,
          oldPassword,
          newPassword,
          encryptionVersion: 2,
        });

        JSON.parse(newKeychain.encryptedPrv).v.should.equal(2, 'v2 opt-in must emit a v2 envelope');

        const decryptedPrv = await bitgo.decrypt({ input: newKeychain.encryptedPrv, password: newPassword });
        decryptedPrv.should.equal(prv, 'new password must decrypt to original prv');
      });

      it("updatePassword preserves each keychain's existing envelope version by default", async function () {
        const v1Prv = 'xprv-v1';
        const v2Prv = 'xprv-v2';

        const encV1 = await bitgo.encrypt({ input: v1Prv, password: oldPassword, encryptionVersion: 1 });
        const encV2 = await bitgo.encrypt({ input: v2Prv, password: oldPassword, encryptionVersion: 2 });
        const encOther = await bitgo.encrypt({ input: 'xprv-other', password: 'different-password' });

        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              {
                pub: 'xpub-v1',
                encryptedPrv: encV1,
              },
              {
                pub: 'xpub-v2',
                encryptedPrv: encV2,
              },
              {
                pub: 'xpub-other',
                encryptedPrv: encOther,
              },
            ],
          });

        const updatedKeys = await keychains.updatePassword({ oldPassword, newPassword });

        assert.strictEqual(Object.keys(updatedKeys).length, 2, 'only the two matching keychains should be updated');

        const updatedV1 = updatedKeys['xpub-v1'];
        const updatedV2 = updatedKeys['xpub-v2'];
        assert.ok(updatedV1, 'v1 keychain must be in the result');
        assert.ok(updatedV2, 'v2 keychain must be in the result');

        JSON.parse(updatedV1).should.not.have.property('v', 2, 'v1 keychain must stay v1 by default');
        const decryptedV1 = await bitgo.decrypt({ input: updatedV1, password: newPassword });
        decryptedV1.should.equal(v1Prv);

        JSON.parse(updatedV2).v.should.equal(2, 'v2 keychain must remain v2 after password change');
        const decryptedV2 = await bitgo.decrypt({ input: updatedV2, password: newPassword });
        decryptedV2.should.equal(v2Prv);
      });

      it('should return the updated keys with ids', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: otherPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              {
                id: 'randomid1',
                type: 'tss',
                encryptedPrv: encXprv1,
              },
              {
                id: 'randomid2',
                type: 'tss',
                encryptedPrv: encXprv2,
              },
            ],
          });

        const keys = await keychains.updatePassword({ oldPassword: oldPassword, newPassword: newPassword });
        await validateKeys(keys, newPassword, 1);
      });

      it('should update multi-user-ofc keys', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: otherPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              {
                id: 'randomid1',
                encryptedPrv: encXprv1,
                coinSpecific: {
                  ofc: {
                    features: ['multi-user-key'],
                  },
                },
              },
              {
                id: 'randomid2',
                encryptedPrv: encXprv2,
                coinSpecific: {
                  ofc: {
                    features: ['multi-user-key'],
                  },
                },
              },
            ],
          });

        const keys = await keychains.updatePassword({ oldPassword: oldPassword, newPassword: newPassword });
        await validateKeys(keys, newPassword, 1);
      });

      it('should emit progressCallback outcomes in cursor order across every page', async function () {
        const prevId = 'prevId';
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: otherPassword });
        const encXprv3 = await bitgo.encrypt({ input: 'xprv3', password: oldPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            nextBatchPrevId: prevId,
            keys: [
              { pub: 'xpub1', encryptedPrv: encXprv1 },
              { pub: 'xpub2', encryptedPrv: encXprv2 },
            ],
          });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(function queryNextPageMatch(queryObject) {
            return queryObject.prevId === prevId;
          })
          .reply(200, {
            keys: [{ pub: 'xpub3', encryptedPrv: encXprv3 }],
          });

        const events: Array<{ status: string; currentKeychainId?: string }> = [];
        await keychains.updatePassword({
          oldPassword,
          newPassword,
          progressCallback: (progress) => events.push(progress),
        });

        events.should.deepEqual([
          { status: 'updated', currentKeychainId: 'xpub1', total: undefined },
          { status: 'skipped', currentKeychainId: 'xpub2', total: undefined },
          { status: 'updated', currentKeychainId: 'xpub3', total: undefined },
        ]);
      });

      it('threads totalCount from the first page into total on every emitted event', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: oldPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              { pub: 'xpub1', encryptedPrv: encXprv1 },
              { pub: 'xpub2', encryptedPrv: encXprv2 },
            ],
            totalCount: 2,
          });

        const events: Array<{ status: string; currentKeychainId?: string; total?: number }> = [];
        await keychains.updatePassword({
          oldPassword,
          newPassword,
          progressCallback: (progress) => events.push(progress),
        });

        events.should.deepEqual([
          { status: 'updated', currentKeychainId: 'xpub1', total: 2 },
          { status: 'updated', currentKeychainId: 'xpub2', total: 2 },
        ]);
      });

      it('emits skipped for a listed record with no encryptedPrv so completed reaches totalCount', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [{ pub: 'xpub1', encryptedPrv: encXprv1 }, { pub: 'xpub2' }],
            totalCount: 2,
          });

        const events: Array<{ status: string; currentKeychainId?: string; total?: number }> = [];
        await keychains.updatePassword({
          oldPassword,
          newPassword,
          progressCallback: (progress) => events.push(progress),
        });

        // Every listed record reports an outcome (updated | skipped): the placeholder
        // record is counted by the list total, so it MUST report skipped — a silent
        // drop would leave `completed` one short of `totalCount` in the UI.
        events.should.deepEqual([
          { status: 'updated', currentKeychainId: 'xpub1', total: 2 },
          { status: 'skipped', currentKeychainId: 'xpub2', total: 2 },
        ]);
      });

      it('should emit skipped for a known decrypt-failure and never mislabel a fatal error as skipped', async function () {
        const encXprv1 = await bitgo.encrypt({ input: 'xprv1', password: oldPassword });
        const encXprv2 = await bitgo.encrypt({ input: 'xprv2', password: otherPassword });
        nock(bgUrl)
          .get('/api/v2/tltc/key')
          .query(true)
          .reply(200, {
            keys: [
              { pub: 'xpub1', encryptedPrv: encXprv1 },
              { pub: 'xpub2', encryptedPrv: encXprv2 },
            ],
          });

        const events: Array<{ status: string; currentKeychainId?: string }> = [];
        await keychains.updatePassword({
          oldPassword,
          newPassword,
          progressCallback: (progress) => events.push(progress),
        });

        events.should.containEql({ status: 'updated', currentKeychainId: 'xpub1', total: undefined });
        events.should.containEql({ status: 'skipped', currentKeychainId: 'xpub2', total: undefined });

        const sandbox = sinon.createSandbox();
        try {
          nock(bgUrl)
            .get('/api/v2/tltc/key')
            .query(true)
            .reply(200, {
              keys: [{ pub: 'xpub3', encryptedPrv: encXprv1 }],
            });
          sandbox.stub(keychains, 'updateSingleKeychainPassword').throws(new Error('some random error'));
          const fatalEvents: Array<{ status: string; currentKeychainId?: string }> = [];
          await keychains
            .updatePassword({ oldPassword, newPassword, progressCallback: (progress) => fatalEvents.push(progress) })
            .should.be.rejectedWith('some random error');
          fatalEvents.should.have.length(0);
        } finally {
          sandbox.restore();
        }
      });
    });

    describe('Create TSS Keychains', function () {
      const stubbedKeychainsTriplet = {
        userKeychain: {
          id: '1',
          pub: 'userPub',
        },
        backupKeychain: {
          id: '2',
          pub: 'userPub',
        },
        bitgoKeychain: {
          id: '3',
          pub: 'userPub',
        },
      };

      let sandbox;
      beforeEach(function () {
        sandbox = sinon.createSandbox();
      });

      afterEach(function () {
        sandbox.restore();
      });

      ['tsol', 'tdot', 'tnear'].forEach((coin) => {
        it('should create EDDSA TSS Keychains', async function () {
          sandbox.stub(EDDSAUtils.default.prototype, 'createKeychains').resolves(stubbedKeychainsTriplet);
          const keychains = await bitgo.coin(coin).keychains().createMpc({
            multisigType: 'tss',
            passphrase: 'password',
            enterprise: 'enterprise',
            originalPasscodeEncryptionCode: 'originalPasscodeEncryptionCode',
          });
          keychains.should.deepEqual(stubbedKeychainsTriplet);
        });
      });

      ['tbsc'].forEach((coin) => {
        it('should create ECDSA TSS Keychains', async function () {
          nock(bgUrl).get('/api/v2/tss/settings').query(true).reply(200, {
            coinSettings: {},
          });
          sandbox.stub(ECDSAUtils.EcdsaUtils.prototype, 'createKeychains').resolves(stubbedKeychainsTriplet);
          const keychains = await bitgo.coin(coin).keychains().createMpc({
            multisigType: 'tss',
            passphrase: 'password',
            enterprise: 'enterprise',
            originalPasscodeEncryptionCode: 'originalPasscodeEncryptionCode',
          });
          keychains.should.deepEqual(stubbedKeychainsTriplet);
        });
      });

      ['tsol'].forEach((coin) => {
        it('should forward the enterprise param on the GET /tss/settings call', async function () {
          // Exact query match (not .query(true)) — this only passes if `enterprise` is actually
          // forwarded on the request, proving WCI-1358's fix rather than just tolerating it.
          const tssSettingsNock = nock(bgUrl)
            .get('/api/v2/tss/settings')
            .query({ enterprise: 'enterprise-123' })
            .reply(200, { coinSettings: {} });
          sandbox.stub(EDDSAUtils.default.prototype, 'createKeychains').resolves(stubbedKeychainsTriplet);
          await bitgo.coin(coin).keychains().createMpc({
            multisigType: 'tss',
            passphrase: 'password',
            enterprise: 'enterprise-123',
            originalPasscodeEncryptionCode: 'originalPasscodeEncryptionCode',
          });
          tssSettingsNock.isDone().should.be.true();
        });
      });

      ['tsol'].forEach((coin) => {
        it('should send no enterprise query param on GET /tss/settings when enterprise is not supplied', async function () {
          const tssSettingsNock = nock(bgUrl).get('/api/v2/tss/settings').reply(200, { coinSettings: {} });
          sandbox.stub(EDDSAUtils.default.prototype, 'createKeychains').resolves(stubbedKeychainsTriplet);
          await bitgo.coin(coin).keychains().createMpc({
            multisigType: 'tss',
            passphrase: 'password',
            originalPasscodeEncryptionCode: 'originalPasscodeEncryptionCode',
          });
          tssSettingsNock.isDone().should.be.true();
        });
      });

      ['tsol'].forEach((coin) => {
        it('should pass webauthnInfo to createKeychains for EDDSA TSS', async function () {
          const webauthnInfo = {
            otpDeviceId: 'device-1',
            prfSalt: 'salt-1',
            passphrase: 'prf-derived-passphrase',
          };
          const createKeychains = sandbox
            .stub(EDDSAUtils.default.prototype, 'createKeychains')
            .resolves(stubbedKeychainsTriplet);
          await bitgo.coin(coin).keychains().createMpc({
            multisigType: 'tss',
            passphrase: 'password',
            enterprise: 'enterprise',
            webauthnInfo,
          });
          createKeychains.calledOnce.should.be.true();
          createKeychains.firstCall.args[0].should.have.property('webauthnInfo', webauthnInfo);
        });
      });

      ['tbsc'].forEach((coin) => {
        it('should reject safe root creation when the resolved ceremony is legacy MPCv1', async function () {
          nock(bgUrl).get('/api/v2/tss/settings').query(true).reply(200, {
            coinSettings: {},
          });
          const createKeychains = sandbox
            .stub(ECDSAUtils.EcdsaUtils.prototype, 'createKeychains')
            .resolves(stubbedKeychainsTriplet);
          await bitgo
            .coin(coin)
            .keychains()
            .createMpc({
              multisigType: 'tss',
              passphrase: 'password',
              enterprise: 'enterprise',
              safeId: 'safeId',
            })
            .should.be.rejectedWith(/legacy MPCv1 ceremony/);
          createKeychains.called.should.be.false();
        });
      });

      ['tbsc'].forEach((coin) => {
        it('should pass webauthnInfo to createKeychains for ECDSA TSS', async function () {
          nock(bgUrl).get('/api/v2/tss/settings').query(true).reply(200, {
            coinSettings: {},
          });
          const webauthnInfo = {
            otpDeviceId: 'device-1',
            prfSalt: 'salt-1',
            passphrase: 'prf-derived-passphrase',
          };
          const createKeychains = sandbox
            .stub(ECDSAUtils.EcdsaUtils.prototype, 'createKeychains')
            .resolves(stubbedKeychainsTriplet);
          await bitgo.coin(coin).keychains().createMpc({
            multisigType: 'tss',
            passphrase: 'password',
            enterprise: 'enterprise',
            webauthnInfo,
          });
          createKeychains.calledOnce.should.be.true();
          createKeychains.firstCall.args[0].should.have.property('webauthnInfo', webauthnInfo);
        });
      });
    });

    describe('Recreate Keychains from MPCV1 to MPCV2', async function () {
      const coin = 'hteth';
      const walletId = 'walletId';
      const otp = '000000';
      const sandbox = sinon.createSandbox();

      const decryptResult = JSON.stringify({ key: 'decrypted' });

      beforeEach(function () {
        nock(bgUrl)
          .get('/api/v2/tss/settings')
          .query(true)
          .reply(200, {
            coinSettings: {
              eth: {
                walletCreationSettings: {
                  multiSigTypeVersion: 'MPCv2',
                },
              },
            },
          });

        sandbox.stub(bitgo, 'decrypt').resolves(decryptResult);
      });

      afterEach(function () {
        sandbox.restore();
        nock.cleanAll();
      });

      it('should fail if empty strings are provided', async function () {
        const params: Parameters<Keychains['recreateMpc']>[0] = {
          coin,
          walletId,
          otp,
          passphrase: 'password',
          enterprise: 'enterprise',
          encryptedMaterial: {
            encryptedUserKey: 'encrypted',
            encryptedBackupKey: 'encrypted',
            encryptedWalletPassphrase: 'passphrase',
          },
        };

        await keychains.recreateMpc({ ...params, coin: '' }).should.be.rejectedWith('missing required param coin');

        await keychains
          .recreateMpc({ ...params, walletId: '' })
          .should.be.rejectedWith('missing required param walletId');

        await keychains.recreateMpc({ ...params, otp: '' }).should.be.rejectedWith('missing required param otp');

        await keychains
          .recreateMpc({ ...params, passphrase: '' })
          .should.be.rejectedWith('missing required param passphrase');

        await keychains
          .recreateMpc({
            ...params,
            encryptedMaterial: {
              ...params.encryptedMaterial,
              encryptedWalletPassphrase: '',
            },
          })
          .should.be.rejectedWith('missing required param encryptedWalletPassphrase');
        await keychains
          .recreateMpc({
            ...params,
            encryptedMaterial: {
              ...params.encryptedMaterial,
              encryptedUserKey: '',
            },
          })
          .should.be.rejectedWith('missing required param encryptedUserKey');
        await keychains
          .recreateMpc({
            ...params,
            encryptedMaterial: {
              ...params.encryptedMaterial,
              encryptedBackupKey: '',
            },
          })
          .should.be.rejectedWith('missing required param encryptedBackupKey');
      });

      it('should fail if otp unlock fails', async function () {
        nock(bgUrl).post('/api/v1/user/unlock').replyWithError('otp error');
        const params = {
          coin,
          walletId,
          otp,
          passphrase: 'password',
          encryptedMaterial: {
            encryptedUserKey: 'encryptedUserKey',
            encryptedBackupKey: 'encryptedBackupKey',
            encryptedWalletPassphrase: 'encryptedWalletPassphrase',
          },
        };

        await keychains.recreateMpc(params).should.be.rejectedWith('otp error');
      });

      it('should fail if passcode recovery api call fails', async function () {
        nock(bgUrl).post('/api/v1/user/unlock').reply(200, { otp });
        nock(bgUrl)
          .post(`/api/v2/${coin}/wallet/${walletId}/passcoderecovery`)
          .replyWithError('passcode recovery error');

        const params = {
          coin,
          walletId,
          otp,
          passphrase: 'password',
          encryptedMaterial: {
            encryptedUserKey: 'encryptedUserKey',
            encryptedBackupKey: 'encryptedBackupKey',
            encryptedWalletPassphrase: 'encryptedWalletPassphrase',
          },
        };

        await keychains.recreateMpc(params).should.be.rejectedWith('passcode recovery error');
      });

      it('should fail if passcode recovery api call returns invalid recovery info', async function () {
        nock(bgUrl).post('/api/v1/user/unlock').reply(200, { otp });
        nock(bgUrl).post(`/api/v2/${coin}/wallet/${walletId}/passcoderecovery`).reply(200, { recoveryInfo: {} });

        const params = {
          coin,
          walletId,
          otp,
          passphrase: 'password',
          encryptedMaterial: {
            encryptedUserKey: 'encryptedUserKey',
            encryptedBackupKey: 'encryptedBackupKey',
            encryptedWalletPassphrase: 'encryptedWalletPassphrase',
          },
        };

        await keychains.recreateMpc(params).should.be.rejectedWith('failed to get recovery info');
      });

      it('should call createMpc with the correct parameters', async function () {
        nock(bgUrl).post('/api/v1/user/unlock').reply(200, { otp });
        nock(bgUrl)
          .post(`/api/v2/${coin}/wallet/${walletId}/passcoderecovery`)
          .reply(200, { recoveryInfo: { passcodeEncryptionCode: '123' } });

        const params = {
          coin,
          walletId: 'walletId',
          otp,
          passphrase: 'password',
          enterprise: 'enterprise',
          originalPasscodeEncryptionCode: 'originalPasscodeEncryptionCode',
          encryptedMaterial: {
            encryptedUserKey: 'encryptedUserKey',
            encryptedBackupKey: 'encryptedBackupKey',
            encryptedWalletPassphrase: 'encryptedWalletPassphrase',
          },
        };
        const createMpcStub = sinon.stub(keychains, 'createMpc').resolves();
        await keychains.recreateMpc(params);

        assert.ok(
          createMpcStub.calledOnceWith({
            ...params,
            multisigType: 'tss',
            retrofit: {
              decryptedUserKey: decryptResult,
              decryptedBackupKey: decryptResult,
              walletId: params.walletId,
            },
          })
        );
      });
    });

    after(function afterUpdatePassword() {
      nock.pendingMocks().should.be.empty();
    });
  });

  describe('Create BitGo Key from OVC JSON', function () {
    const bitGoKeyResult = {
      id: '6421eb755fea9e0006c2c040072f74bb',
      commonKeychain: '123',
      walletHSMGPGPublicKeySigs: '123',
      verifiedVssProof: true,
      keyShares: [
        {
          from: 'bitgo',
          to: 'user',
          publicShare: 'ccc',
          privateShare: 'ccc private',
          paillierPublicKey: 'ccc paillier',
          vssProof: 'ccc vss proof',
        },
        {
          from: 'bitgo',
          to: 'backup',
          publicShare: 'fff',
          privateShare: 'fff private',
          paillierPublicKey: 'fff paillier',
          vssProof: 'fff vss proof',
        },
      ],
    };

    const ovcOutputJson = {
      tssVersion: '0.0.1',
      walletType: 'tss',
      coin: 'sol',
      state: 1,
      ovc: {
        1: {
          gpgPubKey:
            '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsq9RMFK4EEAAoCAwRgDpgm1bptRT5yLOMadcGAHuvkxISL8/3xPy/D\nYA+1NgBqIFK/3OOXxp73Tv86bt1dgH7OD1ACO0mVXAoX5EaVzWZvdmMtMS11\nc2VyLWRmMjQwOWY0NWNhMTZmNTU3OGNkMzAxMyA8b3ZjLTEtdXNlci1kZjI0\nMDlmNDVjYTE2ZjU1NzhjZDMwMTNAZGYyNDA5ZjQ1Y2ExNmY1NTc4Y2QzMDEz\nLmNvbT7CjAQQEwgAHQUCZBsq9QQLCQcIAxUICgQWAAIBAhkBAhsDAh4BACEJ\nEOUeC7QrGL+2FiEEjN6vPUFRweVtDKFZ5R4LtCsYv7Z7oAEAvNKaJrTIs3ky\nbxjkUicsuxOyA2oWGarJH6TGlWF6WD8A/3EIeZzPKSLaW+3enpbCPiU8RVDp\nC6yo6NMAqKp4XlyQzlMEZBsq9RIFK4EEAAoCAwQWlWPNMpk3afEzfgG0xFg4\nCEjY7fGO35n47nZ4qxjEXz2XN4I23xFMiwZbXbptDXlqm7W9ZAHKi892h+Yt\nU4B6AwEIB8J4BBgTCAAJBQJkGyr1AhsMACEJEOUeC7QrGL+2FiEEjN6vPUFR\nweVtDKFZ5R4LtCsYv7YqZwD8DLRuneB0HEzBCyrE4YL+UHaofoHQX1+nRh0j\n82qaDzAA/i3U1SoEIi32YMrorNG50vb4vaEPbbYmfglb+JQ1Yx7o\n=vjgl\n-----END PGP PUBLIC KEY BLOCK-----\n',
          ovcToBitgoShare: {
            publicShare:
              '07bfbb052a1f4b106b315bd5a9d6a71604653289f861320d9801881e952f8550753c89511a360e3b599d9f239a8d36a4956437ed0b152180e22cb94fb08fdc81',
            privateShare:
              '-----BEGIN PGP MESSAGE-----\n\nwX4DUQ8XhGVGcTISAgMEd/wQ/AhwIRsSf/6iHwmHKvEYAwfaLtTQotS6BwZm\naX00T7LumGIrNZzBgcggBKMl+8Omom8mX5sP8FUE451iZjBmXlkpHlpAqskS\nEi5SfjlsT31utoLaBLA7NjNSmyYHIiyfh6YnwfV5U72k6hhfpuDSsQGy8Yxp\nM2dVlN4uoO31zgQPf+fgJkZvAPwvjYLBL4O8hs21HGf0VvG99brk4xlFVRhw\nQnuPpM51GOs4vUtbLNSYnAuhU4ReXwwDV9Xu0MXAjfQMk2E3wQLGQ+82uv2B\n1hPD9nDHTtAdWrXd6ZjXFrG4Mf2MQBxySFvVSnFi6yStjfZeiKcD5Vg38PjG\nWg1O5N3/paq98HfH0Q4qNKGZljwo3oEQZzlYm2kVnI0PULoMYg==\n=ovAx\n-----END PGP MESSAGE-----\n',
            vssProof: 'be8198c2cef94cb381aa8aa9277a0a46ba5a54b0ac9930034b4af66b1b805234',
            i: 3,
            j: 1,
            uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsq9RMFK4EEAAoCAwRgDpgm1bptRT5yLOMadcGAHuvkxISL8/3xPy/D\nYA+1NgBqIFK/3OOXxp73Tv86bt1dgH7OD1ACO0mVXAoX5EaVzWZvdmMtMS11\nc2VyLWRmMjQwOWY0NWNhMTZmNTU3OGNkMzAxMyA8b3ZjLTEtdXNlci1kZjI0\nMDlmNDVjYTE2ZjU1NzhjZDMwMTNAZGYyNDA5ZjQ1Y2ExNmY1NTc4Y2QzMDEz\nLmNvbT7CjAQQEwgAHQUCZBsq9QQLCQcIAxUICgQWAAIBAhkBAhsDAh4BACEJ\nEOUeC7QrGL+2FiEEjN6vPUFRweVtDKFZ5R4LtCsYv7Z7oAEAvNKaJrTIs3ky\nbxjkUicsuxOyA2oWGarJH6TGlWF6WD8A/3EIeZzPKSLaW+3enpbCPiU8RVDp\nC6yo6NMAqKp4XlyQzlMEZBsq9RIFK4EEAAoCAwQWlWPNMpk3afEzfgG0xFg4\nCEjY7fGO35n47nZ4qxjEXz2XN4I23xFMiwZbXbptDXlqm7W9ZAHKi892h+Yt\nU4B6AwEIB8J4BBgTCAAJBQJkGyr1AhsMACEJEOUeC7QrGL+2FiEEjN6vPUFR\nweVtDKFZ5R4LtCsYv7YqZwD8DLRuneB0HEzBCyrE4YL+UHaofoHQX1+nRh0j\n82qaDzAA/i3U1SoEIi32YMrorNG50vb4vaEPbbYmfglb+JQ1Yx7ozjMEZBsq\n9RYJKwYBBAHaRw8BAQdAS1534LdCC60ASpEgnEBC8pWPSOWWBLXyWaBhEOW2\n/ijCeAQYEwgACQUCZBsq9QIbIAAhCRDlHgu0Kxi/thYhBIzerz1BUcHlbQyh\nWeUeC7QrGL+2FUYA/AgMU4V7C7I/5HwK73mctaGXNdfVr/muRMNOGW/CAxVL\nAP9KaBr95o32oEN5eo7tWFByoOCCk9JMjs36Cq7o+sR31A==\n=eZ3B\n-----END PGP PUBLIC KEY BLOCK-----\n',
          },
        },
        2: {
          gpgPubKey:
            '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsrNBMFK4EEAAoCAwT2xXv/mG/daPdKGD/fHIUEE2ZtcK+njtCZtMEr\nkIubmUwe3Dj8+hQxt3SKaTxQbuD+WaLSj986QYUr4Zw4T+W3zWpvdmMtMi1i\nYWNrdXAtNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4IDxvdmMtMi1iYWNrdXAt\nNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4QDU0N2JiZGYzMDhjMWU2MWNkOWRi\nODZlOC5jb20+wowEEBMIAB0FAmQbKzQECwkHCAMVCAoEFgACAQIZAQIbAwIe\nAQAhCRC2Ak5G2Sk7ZRYhBLTpSkFOe3ajbqouerYCTkbZKTtlxtYBALLIBnAa\n4AS77XvXmmznNCWO/HNuDPD2ugRqVhqU4SxmAQDma14APuMNSVyi17xomZjW\n0nimtaMIBjc0A4MXE6G4Xc5TBGQbKzQSBSuBBAAKAgMEUHoQDY98y8CAVouu\ny4y3Q2QnBpnUBK/0PELV7VANXd9lY7CShyogJScgPliUm97Au9FC17vqZa1B\n5bBMJAdXVwMBCAfCeAQYEwgACQUCZBsrNAIbDAAhCRC2Ak5G2Sk7ZRYhBLTp\nSkFOe3ajbqouerYCTkbZKTtlR5wA/3zOFTSeXXRRemXl3hY10spxabE4O2J8\nZD2VRfjbDpZjAQDWg1W+jPbM2Htikd1N01V+zweNDhJEH65r0Qr8BlXh2w==\n=Ettu\n-----END PGP PUBLIC KEY BLOCK-----\n',
          ovcToBitgoShare: {
            publicShare:
              'ecf95e9ba6f02c0bc4c2ab254565d21a1562059c8a1ab70d286fa04ae2c511e0491410b6d6fa8ab22e691bed7938a7adaabfa8d9d59aab9cc2c078cd37dde01b',
            privateShare:
              '-----BEGIN PGP MESSAGE-----\n\nwX4DUQ8XhGVGcTISAgMEe1nYNv9DnHl8HX8jNs3reGs5nPT2bNzGMCFL0N3P\nKLwGd8DBkDJIMpoClaAS/HTUTPTRzj4U1GShV79I+bbfTDBV6uhyfZ7a88dV\nRDTXl6rchFl/fmwLoXnqH+BDPEXytpAvKwDrAg55T/H7aop5QbfSsQErEv7X\nTpTLHHHflEEQL62p1Rnnq2kKvwJK7TY1g5RtPgYXH6GEs33DLulPeUs8UkKq\nTPLf2+1KCLYyzMwmSi8KEC8HJb0vAkXZAlZ1+DoZ2PfiIJcVnz7a3omjiP77\nhmC8phTcJ718UxIB09f8uic0/fM7FNu0JHFgRDA69zzeFYnZc2XNQg5hs/dZ\nZ8AitP4rnaAfprsq4rAEE/c3Trm9tzQHZPCqr/2s4LluyUMVJw==\n=IJZH\n-----END PGP MESSAGE-----\n',
            vssProof: '309d2fef2272ad31375954b99a862742f22d8023eef9855b8ae26ea84e08bf5e',
            i: 3,
            j: 2,
            uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsrNBMFK4EEAAoCAwT2xXv/mG/daPdKGD/fHIUEE2ZtcK+njtCZtMEr\nkIubmUwe3Dj8+hQxt3SKaTxQbuD+WaLSj986QYUr4Zw4T+W3zWpvdmMtMi1i\nYWNrdXAtNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4IDxvdmMtMi1iYWNrdXAt\nNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4QDU0N2JiZGYzMDhjMWU2MWNkOWRi\nODZlOC5jb20+wowEEBMIAB0FAmQbKzQECwkHCAMVCAoEFgACAQIZAQIbAwIe\nAQAhCRC2Ak5G2Sk7ZRYhBLTpSkFOe3ajbqouerYCTkbZKTtlxtYBALLIBnAa\n4AS77XvXmmznNCWO/HNuDPD2ugRqVhqU4SxmAQDma14APuMNSVyi17xomZjW\n0nimtaMIBjc0A4MXE6G4Xc5TBGQbKzQSBSuBBAAKAgMEUHoQDY98y8CAVouu\ny4y3Q2QnBpnUBK/0PELV7VANXd9lY7CShyogJScgPliUm97Au9FC17vqZa1B\n5bBMJAdXVwMBCAfCeAQYEwgACQUCZBsrNAIbDAAhCRC2Ak5G2Sk7ZRYhBLTp\nSkFOe3ajbqouerYCTkbZKTtlR5wA/3zOFTSeXXRRemXl3hY10spxabE4O2J8\nZD2VRfjbDpZjAQDWg1W+jPbM2Htikd1N01V+zweNDhJEH65r0Qr8BlXh284z\nBGQbKzQWCSsGAQQB2kcPAQEHQIVTmlt8a/fjJCY9UyP8J51eTPX9PMRF3/Hr\nBYwtfOZYwngEGBMIAAkFAmQbKzQCGyAAIQkQtgJORtkpO2UWIQS06UpBTnt2\no26qLnq2Ak5G2Sk7ZcthAQD4ek3aqUDEbhfRHolm4jFhIPIbb9hUJwuBR0R4\n+gvaeAEAk8uk5cEACeqmpdEF52oGx7jmGCoX73AIILYVcf9iMkI=\n=92Hf\n-----END PGP PUBLIC KEY BLOCK-----\n',
          },
          ovcToOvcShare: {
            publicShare:
              'ecf95e9ba6f02c0bc4c2ab254565d21a1562059c8a1ab70d286fa04ae2c511e0491410b6d6fa8ab22e691bed7938a7adaabfa8d9d59aab9cc2c078cd37dde01b',
            privateShare:
              '-----BEGIN PGP MESSAGE-----\n\nwX4D+F3vI962zVMSAgMENy2X9xDIOm1gwOfMdL/1vZjeMW/ile/f2dRIP2GV\nv4w60K92+mHI9yooU1VT77jZrVOcNK41DFNCF/fuoUU+VzBON0I1hHyXm2QJ\nwL+nNdvAXwRv7nSFD3ABUmRYdG71AFIWjW2L+1C2hxpsNlmdxffSsQHHT9uP\nBNpFYgQN77OUxcgrweSVrPyer1rCQ8o+QnoK2/hIx9PlJZkcl3uwF6TpBtjs\nqvRxThomoHyo0hJHG0vmI42Gq5u0tcSeU902efpCDaeJhPVOiqISoJ96wn0r\nFB3lYLSflOpCLAE7nsZJRoXA6akU7xMCMNA++d4tv6p98FQ+MZ6e9x6kiSw1\nM+VWj+PvN1dtQ8fNYwpJf7KBfD1w6ISMFDmewkDE7iBOXF6FLw==\n=+3Yc\n-----END PGP MESSAGE-----\n',
            vssProof: '309d2fef2272ad31375954b99a862742f22d8023eef9855b8ae26ea84e08bf5e',
            i: 1,
            j: 2,
            uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsrNBMFK4EEAAoCAwT2xXv/mG/daPdKGD/fHIUEE2ZtcK+njtCZtMEr\nkIubmUwe3Dj8+hQxt3SKaTxQbuD+WaLSj986QYUr4Zw4T+W3zWpvdmMtMi1i\nYWNrdXAtNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4IDxvdmMtMi1iYWNrdXAt\nNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4QDU0N2JiZGYzMDhjMWU2MWNkOWRi\nODZlOC5jb20+wowEEBMIAB0FAmQbKzQECwkHCAMVCAoEFgACAQIZAQIbAwIe\nAQAhCRC2Ak5G2Sk7ZRYhBLTpSkFOe3ajbqouerYCTkbZKTtlxtYBALLIBnAa\n4AS77XvXmmznNCWO/HNuDPD2ugRqVhqU4SxmAQDma14APuMNSVyi17xomZjW\n0nimtaMIBjc0A4MXE6G4Xc5TBGQbKzQSBSuBBAAKAgMEUHoQDY98y8CAVouu\ny4y3Q2QnBpnUBK/0PELV7VANXd9lY7CShyogJScgPliUm97Au9FC17vqZa1B\n5bBMJAdXVwMBCAfCeAQYEwgACQUCZBsrNAIbDAAhCRC2Ak5G2Sk7ZRYhBLTp\nSkFOe3ajbqouerYCTkbZKTtlR5wA/3zOFTSeXXRRemXl3hY10spxabE4O2J8\nZD2VRfjbDpZjAQDWg1W+jPbM2Htikd1N01V+zweNDhJEH65r0Qr8BlXh284z\nBGQbKzQWCSsGAQQB2kcPAQEHQNVGg0vPsfK1yJjFuDYB8Tj7CQRHKGAVEDcj\nh/QIqr0KwngEGBMIAAkFAmQbKzQCGyAAIQkQtgJORtkpO2UWIQS06UpBTnt2\no26qLnq2Ak5G2Sk7ZS9oAQCe2zJD5ItW2GEgAitnY+NrLBjbXI6+LY29GjRa\nf6yFTQD/cP0E1DleqXMjgfR+ewt6quVFMZebhr3tBr/H0Zv/9EA=\n=8ai+\n-----END PGP PUBLIC KEY BLOCK-----\n',
          },
        },
      },
    };
    const expectedBitGoOutput = {
      wallet: {
        ...ovcOutputJson,
        state: 2,
        platform: {
          commonKeychain: bitGoKeyResult.commonKeychain,
          walletGpgPubKeySigs: bitGoKeyResult.walletHSMGPGPublicKeySigs,
          ovc: {
            1: {
              bitgoToOvcShare: {
                i: 1,
                j: 3,
                publicShare: bitGoKeyResult.keyShares[0].publicShare,
                privateShare: bitGoKeyResult.keyShares[0].privateShare,
                paillierPublicKey: bitGoKeyResult.keyShares[0].paillierPublicKey,
                vssProof: bitGoKeyResult.keyShares[0].vssProof,
              },
            },
            2: {
              bitgoToOvcShare: {
                i: 2,
                j: 3,
                publicShare: bitGoKeyResult.keyShares[1].publicShare,
                privateShare: bitGoKeyResult.keyShares[1].privateShare,
                paillierPublicKey: bitGoKeyResult.keyShares[1].paillierPublicKey,
                vssProof: bitGoKeyResult.keyShares[1].vssProof,
              },
            },
          },
        },
      },
    };
    it('Parses the OVC JSON file properly and creates the next input for OVC', async function () {
      nock(bgUrl)
        .post('/api/v2/tsol/key', _.matches({ source: 'bitgo', keyType: 'tss' }))
        .reply(200, bitGoKeyResult);
      const platformOutput = await bitgo.coin('tsol').keychains().createTssBitGoKeyFromOvcShares(ovcOutputJson);
      should.equal(platformOutput.bitGoKeyId, bitGoKeyResult.id);
      should.deepEqual(platformOutput.bitGoOutputJsonForOvc, expectedBitGoOutput);
    });

    it('Passes the enterprise with correct value to bitgo if provided by caller', async function () {
      const bitgoNock = nock(bgUrl)
        .post('/api/v2/tsol/key', _.matches({ source: 'bitgo', keyType: 'tss' }))
        .reply(200, (uri, body: any) => {
          body.should.have.property('enterprise');
          body.enterprise.should.equal('enterpriseId');
          return bitGoKeyResult;
        });
      const platformOutput = await bitgo
        .coin('tsol')
        .keychains()
        .createTssBitGoKeyFromOvcShares(ovcOutputJson, 'enterpriseId');
      should.equal(platformOutput.bitGoKeyId, bitGoKeyResult.id);
      should.deepEqual(platformOutput.bitGoOutputJsonForOvc, expectedBitGoOutput);
      bitgoNock.isDone();
    });

    it('Should fail if the state is not 1', async function () {
      const ovcOutputJson = {
        tssVersion: '0.0.1',
        walletType: 'tss',
        coin: 'sol',
        state: 0,
        ovc: {
          1: {
            gpgPubKey:
              '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsq9RMFK4EEAAoCAwRgDpgm1bptRT5yLOMadcGAHuvkxISL8/3xPy/D\nYA+1NgBqIFK/3OOXxp73Tv86bt1dgH7OD1ACO0mVXAoX5EaVzWZvdmMtMS11\nc2VyLWRmMjQwOWY0NWNhMTZmNTU3OGNkMzAxMyA8b3ZjLTEtdXNlci1kZjI0\nMDlmNDVjYTE2ZjU1NzhjZDMwMTNAZGYyNDA5ZjQ1Y2ExNmY1NTc4Y2QzMDEz\nLmNvbT7CjAQQEwgAHQUCZBsq9QQLCQcIAxUICgQWAAIBAhkBAhsDAh4BACEJ\nEOUeC7QrGL+2FiEEjN6vPUFRweVtDKFZ5R4LtCsYv7Z7oAEAvNKaJrTIs3ky\nbxjkUicsuxOyA2oWGarJH6TGlWF6WD8A/3EIeZzPKSLaW+3enpbCPiU8RVDp\nC6yo6NMAqKp4XlyQzlMEZBsq9RIFK4EEAAoCAwQWlWPNMpk3afEzfgG0xFg4\nCEjY7fGO35n47nZ4qxjEXz2XN4I23xFMiwZbXbptDXlqm7W9ZAHKi892h+Yt\nU4B6AwEIB8J4BBgTCAAJBQJkGyr1AhsMACEJEOUeC7QrGL+2FiEEjN6vPUFR\nweVtDKFZ5R4LtCsYv7YqZwD8DLRuneB0HEzBCyrE4YL+UHaofoHQX1+nRh0j\n82qaDzAA/i3U1SoEIi32YMrorNG50vb4vaEPbbYmfglb+JQ1Yx7o\n=vjgl\n-----END PGP PUBLIC KEY BLOCK-----\n',
            ovcToBitgoShare: {
              publicShare:
                '07bfbb052a1f4b106b315bd5a9d6a71604653289f861320d9801881e952f8550753c89511a360e3b599d9f239a8d36a4956437ed0b152180e22cb94fb08fdc81',
              privateShare:
                '-----BEGIN PGP MESSAGE-----\n\nwX4DUQ8XhGVGcTISAgMEd/wQ/AhwIRsSf/6iHwmHKvEYAwfaLtTQotS6BwZm\naX00T7LumGIrNZzBgcggBKMl+8Omom8mX5sP8FUE451iZjBmXlkpHlpAqskS\nEi5SfjlsT31utoLaBLA7NjNSmyYHIiyfh6YnwfV5U72k6hhfpuDSsQGy8Yxp\nM2dVlN4uoO31zgQPf+fgJkZvAPwvjYLBL4O8hs21HGf0VvG99brk4xlFVRhw\nQnuPpM51GOs4vUtbLNSYnAuhU4ReXwwDV9Xu0MXAjfQMk2E3wQLGQ+82uv2B\n1hPD9nDHTtAdWrXd6ZjXFrG4Mf2MQBxySFvVSnFi6yStjfZeiKcD5Vg38PjG\nWg1O5N3/paq98HfH0Q4qNKGZljwo3oEQZzlYm2kVnI0PULoMYg==\n=ovAx\n-----END PGP MESSAGE-----\n',
              vssProof: 'be8198c2cef94cb381aa8aa9277a0a46ba5a54b0ac9930034b4af66b1b805234',
              i: 3,
              j: 1,
              uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsq9RMFK4EEAAoCAwRgDpgm1bptRT5yLOMadcGAHuvkxISL8/3xPy/D\nYA+1NgBqIFK/3OOXxp73Tv86bt1dgH7OD1ACO0mVXAoX5EaVzWZvdmMtMS11\nc2VyLWRmMjQwOWY0NWNhMTZmNTU3OGNkMzAxMyA8b3ZjLTEtdXNlci1kZjI0\nMDlmNDVjYTE2ZjU1NzhjZDMwMTNAZGYyNDA5ZjQ1Y2ExNmY1NTc4Y2QzMDEz\nLmNvbT7CjAQQEwgAHQUCZBsq9QQLCQcIAxUICgQWAAIBAhkBAhsDAh4BACEJ\nEOUeC7QrGL+2FiEEjN6vPUFRweVtDKFZ5R4LtCsYv7Z7oAEAvNKaJrTIs3ky\nbxjkUicsuxOyA2oWGarJH6TGlWF6WD8A/3EIeZzPKSLaW+3enpbCPiU8RVDp\nC6yo6NMAqKp4XlyQzlMEZBsq9RIFK4EEAAoCAwQWlWPNMpk3afEzfgG0xFg4\nCEjY7fGO35n47nZ4qxjEXz2XN4I23xFMiwZbXbptDXlqm7W9ZAHKi892h+Yt\nU4B6AwEIB8J4BBgTCAAJBQJkGyr1AhsMACEJEOUeC7QrGL+2FiEEjN6vPUFR\nweVtDKFZ5R4LtCsYv7YqZwD8DLRuneB0HEzBCyrE4YL+UHaofoHQX1+nRh0j\n82qaDzAA/i3U1SoEIi32YMrorNG50vb4vaEPbbYmfglb+JQ1Yx7ozjMEZBsq\n9RYJKwYBBAHaRw8BAQdAS1534LdCC60ASpEgnEBC8pWPSOWWBLXyWaBhEOW2\n/ijCeAQYEwgACQUCZBsq9QIbIAAhCRDlHgu0Kxi/thYhBIzerz1BUcHlbQyh\nWeUeC7QrGL+2FUYA/AgMU4V7C7I/5HwK73mctaGXNdfVr/muRMNOGW/CAxVL\nAP9KaBr95o32oEN5eo7tWFByoOCCk9JMjs36Cq7o+sR31A==\n=eZ3B\n-----END PGP PUBLIC KEY BLOCK-----\n',
            },
          },
          2: {
            gpgPubKey:
              '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsrNBMFK4EEAAoCAwT2xXv/mG/daPdKGD/fHIUEE2ZtcK+njtCZtMEr\nkIubmUwe3Dj8+hQxt3SKaTxQbuD+WaLSj986QYUr4Zw4T+W3zWpvdmMtMi1i\nYWNrdXAtNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4IDxvdmMtMi1iYWNrdXAt\nNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4QDU0N2JiZGYzMDhjMWU2MWNkOWRi\nODZlOC5jb20+wowEEBMIAB0FAmQbKzQECwkHCAMVCAoEFgACAQIZAQIbAwIe\nAQAhCRC2Ak5G2Sk7ZRYhBLTpSkFOe3ajbqouerYCTkbZKTtlxtYBALLIBnAa\n4AS77XvXmmznNCWO/HNuDPD2ugRqVhqU4SxmAQDma14APuMNSVyi17xomZjW\n0nimtaMIBjc0A4MXE6G4Xc5TBGQbKzQSBSuBBAAKAgMEUHoQDY98y8CAVouu\ny4y3Q2QnBpnUBK/0PELV7VANXd9lY7CShyogJScgPliUm97Au9FC17vqZa1B\n5bBMJAdXVwMBCAfCeAQYEwgACQUCZBsrNAIbDAAhCRC2Ak5G2Sk7ZRYhBLTp\nSkFOe3ajbqouerYCTkbZKTtlR5wA/3zOFTSeXXRRemXl3hY10spxabE4O2J8\nZD2VRfjbDpZjAQDWg1W+jPbM2Htikd1N01V+zweNDhJEH65r0Qr8BlXh2w==\n=Ettu\n-----END PGP PUBLIC KEY BLOCK-----\n',
            ovcToBitgoShare: {
              publicShare:
                'ecf95e9ba6f02c0bc4c2ab254565d21a1562059c8a1ab70d286fa04ae2c511e0491410b6d6fa8ab22e691bed7938a7adaabfa8d9d59aab9cc2c078cd37dde01b',
              privateShare:
                '-----BEGIN PGP MESSAGE-----\n\nwX4DUQ8XhGVGcTISAgMEe1nYNv9DnHl8HX8jNs3reGs5nPT2bNzGMCFL0N3P\nKLwGd8DBkDJIMpoClaAS/HTUTPTRzj4U1GShV79I+bbfTDBV6uhyfZ7a88dV\nRDTXl6rchFl/fmwLoXnqH+BDPEXytpAvKwDrAg55T/H7aop5QbfSsQErEv7X\nTpTLHHHflEEQL62p1Rnnq2kKvwJK7TY1g5RtPgYXH6GEs33DLulPeUs8UkKq\nTPLf2+1KCLYyzMwmSi8KEC8HJb0vAkXZAlZ1+DoZ2PfiIJcVnz7a3omjiP77\nhmC8phTcJ718UxIB09f8uic0/fM7FNu0JHFgRDA69zzeFYnZc2XNQg5hs/dZ\nZ8AitP4rnaAfprsq4rAEE/c3Trm9tzQHZPCqr/2s4LluyUMVJw==\n=IJZH\n-----END PGP MESSAGE-----\n',
              vssProof: '309d2fef2272ad31375954b99a862742f22d8023eef9855b8ae26ea84e08bf5e',
              i: 3,
              j: 2,
              uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsrNBMFK4EEAAoCAwT2xXv/mG/daPdKGD/fHIUEE2ZtcK+njtCZtMEr\nkIubmUwe3Dj8+hQxt3SKaTxQbuD+WaLSj986QYUr4Zw4T+W3zWpvdmMtMi1i\nYWNrdXAtNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4IDxvdmMtMi1iYWNrdXAt\nNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4QDU0N2JiZGYzMDhjMWU2MWNkOWRi\nODZlOC5jb20+wowEEBMIAB0FAmQbKzQECwkHCAMVCAoEFgACAQIZAQIbAwIe\nAQAhCRC2Ak5G2Sk7ZRYhBLTpSkFOe3ajbqouerYCTkbZKTtlxtYBALLIBnAa\n4AS77XvXmmznNCWO/HNuDPD2ugRqVhqU4SxmAQDma14APuMNSVyi17xomZjW\n0nimtaMIBjc0A4MXE6G4Xc5TBGQbKzQSBSuBBAAKAgMEUHoQDY98y8CAVouu\ny4y3Q2QnBpnUBK/0PELV7VANXd9lY7CShyogJScgPliUm97Au9FC17vqZa1B\n5bBMJAdXVwMBCAfCeAQYEwgACQUCZBsrNAIbDAAhCRC2Ak5G2Sk7ZRYhBLTp\nSkFOe3ajbqouerYCTkbZKTtlR5wA/3zOFTSeXXRRemXl3hY10spxabE4O2J8\nZD2VRfjbDpZjAQDWg1W+jPbM2Htikd1N01V+zweNDhJEH65r0Qr8BlXh284z\nBGQbKzQWCSsGAQQB2kcPAQEHQIVTmlt8a/fjJCY9UyP8J51eTPX9PMRF3/Hr\nBYwtfOZYwngEGBMIAAkFAmQbKzQCGyAAIQkQtgJORtkpO2UWIQS06UpBTnt2\no26qLnq2Ak5G2Sk7ZcthAQD4ek3aqUDEbhfRHolm4jFhIPIbb9hUJwuBR0R4\n+gvaeAEAk8uk5cEACeqmpdEF52oGx7jmGCoX73AIILYVcf9iMkI=\n=92Hf\n-----END PGP PUBLIC KEY BLOCK-----\n',
            },
            ovcToOvcShare: {
              publicShare:
                'ecf95e9ba6f02c0bc4c2ab254565d21a1562059c8a1ab70d286fa04ae2c511e0491410b6d6fa8ab22e691bed7938a7adaabfa8d9d59aab9cc2c078cd37dde01b',
              privateShare:
                '-----BEGIN PGP MESSAGE-----\n\nwX4D+F3vI962zVMSAgMENy2X9xDIOm1gwOfMdL/1vZjeMW/ile/f2dRIP2GV\nv4w60K92+mHI9yooU1VT77jZrVOcNK41DFNCF/fuoUU+VzBON0I1hHyXm2QJ\nwL+nNdvAXwRv7nSFD3ABUmRYdG71AFIWjW2L+1C2hxpsNlmdxffSsQHHT9uP\nBNpFYgQN77OUxcgrweSVrPyer1rCQ8o+QnoK2/hIx9PlJZkcl3uwF6TpBtjs\nqvRxThomoHyo0hJHG0vmI42Gq5u0tcSeU902efpCDaeJhPVOiqISoJ96wn0r\nFB3lYLSflOpCLAE7nsZJRoXA6akU7xMCMNA++d4tv6p98FQ+MZ6e9x6kiSw1\nM+VWj+PvN1dtQ8fNYwpJf7KBfD1w6ISMFDmewkDE7iBOXF6FLw==\n=+3Yc\n-----END PGP MESSAGE-----\n',
              vssProof: '309d2fef2272ad31375954b99a862742f22d8023eef9855b8ae26ea84e08bf5e',
              i: 1,
              j: 2,
              uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsrNBMFK4EEAAoCAwT2xXv/mG/daPdKGD/fHIUEE2ZtcK+njtCZtMEr\nkIubmUwe3Dj8+hQxt3SKaTxQbuD+WaLSj986QYUr4Zw4T+W3zWpvdmMtMi1i\nYWNrdXAtNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4IDxvdmMtMi1iYWNrdXAt\nNTQ3YmJkZjMwOGMxZTYxY2Q5ZGI4NmU4QDU0N2JiZGYzMDhjMWU2MWNkOWRi\nODZlOC5jb20+wowEEBMIAB0FAmQbKzQECwkHCAMVCAoEFgACAQIZAQIbAwIe\nAQAhCRC2Ak5G2Sk7ZRYhBLTpSkFOe3ajbqouerYCTkbZKTtlxtYBALLIBnAa\n4AS77XvXmmznNCWO/HNuDPD2ugRqVhqU4SxmAQDma14APuMNSVyi17xomZjW\n0nimtaMIBjc0A4MXE6G4Xc5TBGQbKzQSBSuBBAAKAgMEUHoQDY98y8CAVouu\ny4y3Q2QnBpnUBK/0PELV7VANXd9lY7CShyogJScgPliUm97Au9FC17vqZa1B\n5bBMJAdXVwMBCAfCeAQYEwgACQUCZBsrNAIbDAAhCRC2Ak5G2Sk7ZRYhBLTp\nSkFOe3ajbqouerYCTkbZKTtlR5wA/3zOFTSeXXRRemXl3hY10spxabE4O2J8\nZD2VRfjbDpZjAQDWg1W+jPbM2Htikd1N01V+zweNDhJEH65r0Qr8BlXh284z\nBGQbKzQWCSsGAQQB2kcPAQEHQNVGg0vPsfK1yJjFuDYB8Tj7CQRHKGAVEDcj\nh/QIqr0KwngEGBMIAAkFAmQbKzQCGyAAIQkQtgJORtkpO2UWIQS06UpBTnt2\no26qLnq2Ak5G2Sk7ZS9oAQCe2zJD5ItW2GEgAitnY+NrLBjbXI6+LY29GjRa\nf6yFTQD/cP0E1DleqXMjgfR+ewt6quVFMZebhr3tBr/H0Zv/9EA=\n=8ai+\n-----END PGP PUBLIC KEY BLOCK-----\n',
            },
          },
        },
      };

      await bitgo
        .coin('tsol')
        .keychains()
        .createTssBitGoKeyFromOvcShares(ovcOutputJson)
        .should.be.rejectedWith('State expected to be "1". Please complete the first two OVC operations');
    });

    it('Fails to decode if the OVC json is missing fields', async function () {
      const ovcOutputJson = {
        tssVersion: '0.0.1',
        state: 1,
        coin: 'tsol',
        ovc: {
          1: {
            gpgPubKey:
              '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsq9RMFK4EEAAoCAwRgDpgm1bptRT5yLOMadcGAHuvkxISL8/3xPy/D\nYA+1NgBqIFK/3OOXxp73Tv86bt1dgH7OD1ACO0mVXAoX5EaVzWZvdmMtMS11\nc2VyLWRmMjQwOWY0NWNhMTZmNTU3OGNkMzAxMyA8b3ZjLTEtdXNlci1kZjI0\nMDlmNDVjYTE2ZjU1NzhjZDMwMTNAZGYyNDA5ZjQ1Y2ExNmY1NTc4Y2QzMDEz\nLmNvbT7CjAQQEwgAHQUCZBsq9QQLCQcIAxUICgQWAAIBAhkBAhsDAh4BACEJ\nEOUeC7QrGL+2FiEEjN6vPUFRweVtDKFZ5R4LtCsYv7Z7oAEAvNKaJrTIs3ky\nbxjkUicsuxOyA2oWGarJH6TGlWF6WD8A/3EIeZzPKSLaW+3enpbCPiU8RVDp\nC6yo6NMAqKp4XlyQzlMEZBsq9RIFK4EEAAoCAwQWlWPNMpk3afEzfgG0xFg4\nCEjY7fGO35n47nZ4qxjEXz2XN4I23xFMiwZbXbptDXlqm7W9ZAHKi892h+Yt\nU4B6AwEIB8J4BBgTCAAJBQJkGyr1AhsMACEJEOUeC7QrGL+2FiEEjN6vPUFR\nweVtDKFZ5R4LtCsYv7YqZwD8DLRuneB0HEzBCyrE4YL+UHaofoHQX1+nRh0j\n82qaDzAA/i3U1SoEIi32YMrorNG50vb4vaEPbbYmfglb+JQ1Yx7o\n=vjgl\n-----END PGP PUBLIC KEY BLOCK-----\n',
            ovcToBitgoShare: {
              publicShare:
                '07bfbb052a1f4b106b315bd5a9d6a71604653289f861320d9801881e952f8550753c89511a360e3b599d9f239a8d36a4956437ed0b152180e22cb94fb08fdc81',
              privateShare:
                '-----BEGIN PGP MESSAGE-----\n\nwX4DUQ8XhGVGcTISAgMEd/wQ/AhwIRsSf/6iHwmHKvEYAwfaLtTQotS6BwZm\naX00T7LumGIrNZzBgcggBKMl+8Omom8mX5sP8FUE451iZjBmXlkpHlpAqskS\nEi5SfjlsT31utoLaBLA7NjNSmyYHIiyfh6YnwfV5U72k6hhfpuDSsQGy8Yxp\nM2dVlN4uoO31zgQPf+fgJkZvAPwvjYLBL4O8hs21HGf0VvG99brk4xlFVRhw\nQnuPpM51GOs4vUtbLNSYnAuhU4ReXwwDV9Xu0MXAjfQMk2E3wQLGQ+82uv2B\n1hPD9nDHTtAdWrXd6ZjXFrG4Mf2MQBxySFvVSnFi6yStjfZeiKcD5Vg38PjG\nWg1O5N3/paq98HfH0Q4qNKGZljwo3oEQZzlYm2kVnI0PULoMYg==\n=ovAx\n-----END PGP MESSAGE-----\n',
              vssProof: 'be8198c2cef94cb381aa8aa9277a0a46ba5a54b0ac9930034b4af66b1b805234',
              i: 3,
              j: 1,
              uSig: '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\nxk8EZBsq9RMFK4EEAAoCAwRgDpgm1bptRT5yLOMadcGAHuvkxISL8/3xPy/D\nYA+1NgBqIFK/3OOXxp73Tv86bt1dgH7OD1ACO0mVXAoX5EaVzWZvdmMtMS11\nc2VyLWRmMjQwOWY0NWNhMTZmNTU3OGNkMzAxMyA8b3ZjLTEtdXNlci1kZjI0\nMDlmNDVjYTE2ZjU1NzhjZDMwMTNAZGYyNDA5ZjQ1Y2ExNmY1NTc4Y2QzMDEz\nLmNvbT7CjAQQEwgAHQUCZBsq9QQLCQcIAxUICgQWAAIBAhkBAhsDAh4BACEJ\nEOUeC7QrGL+2FiEEjN6vPUFRweVtDKFZ5R4LtCsYv7Z7oAEAvNKaJrTIs3ky\nbxjkUicsuxOyA2oWGarJH6TGlWF6WD8A/3EIeZzPKSLaW+3enpbCPiU8RVDp\nC6yo6NMAqKp4XlyQzlMEZBsq9RIFK4EEAAoCAwQWlWPNMpk3afEzfgG0xFg4\nCEjY7fGO35n47nZ4qxjEXz2XN4I23xFMiwZbXbptDXlqm7W9ZAHKi892h+Yt\nU4B6AwEIB8J4BBgTCAAJBQJkGyr1AhsMACEJEOUeC7QrGL+2FiEEjN6vPUFR\nweVtDKFZ5R4LtCsYv7YqZwD8DLRuneB0HEzBCyrE4YL+UHaofoHQX1+nRh0j\n82qaDzAA/i3U1SoEIi32YMrorNG50vb4vaEPbbYmfglb+JQ1Yx7ozjMEZBsq\n9RYJKwYBBAHaRw8BAQdAS1534LdCC60ASpEgnEBC8pWPSOWWBLXyWaBhEOW2\n/ijCeAQYEwgACQUCZBsq9QIbIAAhCRDlHgu0Kxi/thYhBIzerz1BUcHlbQyh\nWeUeC7QrGL+2FUYA/AgMU4V7C7I/5HwK73mctaGXNdfVr/muRMNOGW/CAxVL\nAP9KaBr95o32oEN5eo7tWFByoOCCk9JMjs36Cq7o+sR31A==\n=eZ3B\n-----END PGP PUBLIC KEY BLOCK-----\n',
            },
          },
        },
      };
      await bitgo.coin('tsol').keychains().createTssBitGoKeyFromOvcShares(ovcOutputJson).should.be.rejected();
    });

    it('OvcShare codec decodes correctly', async function () {
      const test = {
        publicShare:
          '07bfbb052a1f4b106b315bd5a9d6a71604653289f861320d9801881e952f8550753c89511a360e3b599d9f239a8d36a4956437ed0b152180e22cb94fb08fdc81',
        privateShare:
          '-----BEGIN PGP MESSAGE-----\n\nwX4DUQ8XhGVGcTISAgMEd/wQ/AhwIRsSf/6iHwmHKvEYAwfaLtTQotS6BwZm\naX00T7LumGIrNZzBgcggBKMl+8Omom8mX5sP8FUE451iZjBmXlkpHlpAqskS\nEi5SfjlsT31utoLaBLA7NjNSmyYHIiyfh6YnwfV5U72k6hhfpuDSsQGy8Yxp\nM2dVlN4uoO31zgQPf+fgJkZvAPwvjYLBL4O8hs21HGf0VvG99brk4xlFVRhw\nQnuPpM51GOs4vUtbLNSYnAuhU4ReXwwDV9Xu0MXAjfQMk2E3wQLGQ+82uv2B\n1hPD9nDHTtAdWrXd6ZjXFrG4Mf2MQBxySFvVSnFi6yStjfZeiKcD5Vg38PjG\nWg1O5N3/paq98HfH0Q4qNKGZljwo3oEQZzlYm2kVnI0PULoMYg==\n=ovAx\n-----END PGP MESSAGE-----\n',
        vssProof: 'be8198c2cef94cb381aa8aa9277a0a46ba5a54b0ac9930034b4af66b1b805234',
        i: 3,
        j: 1,
      };
      const decodedRes = decodeOrElse(OvcShare.name, OvcShare, test, (errors) => {
        throw new Error(`error(s) parsing parsing json: ${errors}`);
      });
      assert.ok(decodedRes);
    });
  });

  it('should generate backup without encryptedPrv when passphrase not provided', async () => {
    const scope = nock(bgUrl)
      .post('/api/v2/tltc/key', (body) => {
        return body.encryptedPrv === undefined && body.prv === undefined;
      })
      .reply(200);

    const backup = await keychains.createBackup({});
    scope.isDone().should.be.true();
    backup.should.not.have.property('encryptedPrv');
    backup.should.have.property('prv');
  });

  it('should generate backup and call endpoint with encryptedPrv when passphrase is provided', async () => {
    const scope = nock(bgUrl)
      .post('/api/v2/tltc/key', (body) => {
        return body.encryptedPrv !== undefined && body.prv === undefined;
      })
      .reply(200);

    const backup = await keychains.createBackup({ passphrase: 'XKCUOvGT+N6Ae2g9aVEllpYN' });
    scope.isDone().should.be.true();
    backup.should.have.property('encryptedPrv');
    const decryptedPrv = await bitgo.decrypt({ input: backup.encryptedPrv, password: 'XKCUOvGT+N6Ae2g9aVEllpYN' });
    decryptedPrv.should.startWith('xprv');
  });

  describe('Rotate OFC multi-user-key keychains', function () {
    let ofcBaseCoin;
    let ofcKeychains;
    const mockOfcKeychain: Keychain = {
      id: 'ofcKeychainId',
      pub: 'ofcKeychainPub',
      encryptedPrv: 'ofcEncryptedPrv',
      source: 'user',
      coinSpecific: {
        ofc: {
          features: ['multi-user-key'],
        },
      },
      type: 'tss',
    };
    let nonOfcBaseCoin;
    let nonOfcKeychains;
    const mockNonOfcKeychain: Keychain = {
      id: 'nonOfcKeychainId',
      pub: 'nonOfcKeychainPub',
      source: 'user',
      type: 'tss',
    };

    const mockNewKeypair = {
      pub: 'newPub',
      prv: 'newPrv',
    };

    let sandbox;
    let updateKeychainStub: SinonStub;
    let createKeypairStub: SinonStub;
    let encryptionStub: SinonStub;

    beforeEach(function () {
      ofcBaseCoin = bitgo.coin('ofc');
      ofcKeychains = ofcBaseCoin.keychains();

      nonOfcBaseCoin = bitgo.coin('hteth');
      nonOfcKeychains = nonOfcBaseCoin.keychains();

      sandbox = sinon.createSandbox();
      updateKeychainStub = sandbox.stub().returns({ result: sandbox.stub().resolves() });
      sandbox.stub(BitGo.prototype, 'put').returns({ send: updateKeychainStub });
      createKeypairStub = sandbox.stub(ofcKeychains, 'create').returns(mockNewKeypair);
      encryptionStub = sandbox.stub(BitGo.prototype, 'encrypt').resolves('newEncryptedPrv');
    });

    afterEach(function () {
      sandbox.restore();
    });

    it('should rotate ofc multi-user-key properly', async function () {
      nock(bgUrl).get(`/api/v2/ofc/key/${mockOfcKeychain.id}`).query(true).reply(200, mockOfcKeychain);

      await ofcKeychains.rotateKeychain({ id: mockOfcKeychain.id, password: '1234' });
      sinon.assert.called(createKeypairStub);
      sinon.assert.calledWith(encryptionStub, { input: mockNewKeypair.prv, password: '1234', encryptionVersion: 2 });
      sinon.assert.calledWith(updateKeychainStub, {
        pub: mockNewKeypair.pub,
        encryptedPrv: 'newEncryptedPrv',
        reqId: undefined,
      });
    });

    it('should allow user to supply pub and encryptedPrv directly', async function () {
      nock(bgUrl).get(`/api/v2/ofc/key/${mockOfcKeychain.id}`).query(true).reply(200, mockOfcKeychain);

      await ofcKeychains.rotateKeychain({ id: mockOfcKeychain.id, pub: 'pub', encryptedPrv: 'encryptedPrv' });
      sinon.assert.notCalled(createKeypairStub);
      sinon.assert.notCalled(encryptionStub);
      sinon.assert.calledWith(updateKeychainStub, {
        pub: 'pub',
        encryptedPrv: 'encryptedPrv',
        reqId: undefined,
      });
    });

    it('should throw when trying to rotate non-ofc keychain', async function () {
      nock(bgUrl).get(`/api/v2/hteth/key/${mockNonOfcKeychain.id}`).query(true).reply(200, mockNonOfcKeychain);

      await assert.rejects(
        async () => await nonOfcKeychains.rotateKeychain({ id: mockNonOfcKeychain.id, password: '1234' }),
        (err: Error) => err.message === 'rotateKeychain is only permitted for ofc multi-user-key wallet'
      );
    });
  });

  describe('getEncryptionVersion', function () {
    it('returns 1 when the v field is absent', function () {
      const envelope = JSON.stringify({ ct: 'cipher', iv: 'iv', s: 'salt' });
      keychains.getEncryptionVersion(envelope).should.equal(1);
    });

    it('returns 1 when v is explicitly 1', function () {
      keychains.getEncryptionVersion(JSON.stringify({ v: 1, ct: 'abc' })).should.equal(1);
    });

    it('returns 2 when v is 2', function () {
      keychains.getEncryptionVersion(JSON.stringify({ v: 2, ct: 'abc' })).should.equal(2);
    });

    it('throws on an unrecognized version number', function () {
      assert.throws(
        () => keychains.getEncryptionVersion(JSON.stringify({ v: 3, ct: 'abc' })),
        /Unrecognized encryption version: 3/
      );
    });

    it('throws when the input is not valid JSON', function () {
      assert.throws(() => keychains.getEncryptionVersion('not-json'), /Failed to parse ciphertext envelope/);
    });

    it('throws when the input is an empty string', function () {
      assert.throws(() => keychains.getEncryptionVersion(''), /Failed to parse ciphertext envelope/);
    });

    it('handles a real SJCL v1 envelope', function () {
      const sjcl = JSON.stringify({
        iv: 'aaaa',
        v: 1,
        iter: 10000,
        ks: 256,
        ts: 64,
        mode: 'ccm',
        adata: '',
        cipher: 'aes',
        salt: 'ssss',
        ct: 'cccc',
      });
      keychains.getEncryptionVersion(sjcl).should.equal(1);
    });

    it('handles a real Argon2id v2 envelope', function () {
      const argon2 = JSON.stringify({
        v: 2,
        ct: 'cccc',
        iv: 'iiii',
        tag: 'tttt',
        salt: 'ssss',
        m: 65536,
        t: 3,
        p: 4,
      });
      keychains.getEncryptionVersion(argon2).should.equal(2);
    });
  });

  describe('reencryptAsV2', function () {
    it('decrypts a v1 envelope with the passphrase and re-encrypts as v2', async function () {
      const prv = 'thePrivateKey';
      const encryptedV1 = await bitgo.encrypt({ input: prv, password: 'myPass', encryptionVersion: 1 });
      JSON.parse(encryptedV1).v.should.equal(1);

      const result = await keychains.reencryptAsV2(encryptedV1, 'myPass');
      JSON.parse(result).v.should.equal(2);
      (await bitgo.decrypt({ input: result, password: 'myPass' })).should.equal(prv);
    });

    it('accepts a v2 envelope and re-encrypts it as v2 (idempotent)', async function () {
      const prv = 'xprv-v2';
      const encryptedV2 = await bitgo.encrypt({ input: prv, password: 'pass', encryptionVersion: 2 });
      JSON.parse(encryptedV2).v.should.equal(2);

      const result = await keychains.reencryptAsV2(encryptedV2, 'pass');
      JSON.parse(result).v.should.equal(2);
      (await bitgo.decrypt({ input: result, password: 'pass' })).should.equal(prv);
    });

    it('surfaces decrypt errors directly (no fallback logic in the primitive)', async function () {
      const encrypted = await bitgo.encrypt({ input: 'prv', password: 'realPass', encryptionVersion: 1 });
      await keychains.reencryptAsV2(encrypted, 'wrongPass').should.be.rejected();
    });
  });

  describe('upgradeEncryption', function () {
    const prv = 'xprvUpgradeTestKey';
    const passphrase = 'upgradePass';
    const keyId = 'upgradeKeyId';
    let sandbox: sinon.SinonSandbox;
    let encryptedV1: string;
    type UpgradeBody = {
      encryptedPrv: string;
      existingEncryptedPrv: string;
      encryptionUpgrade: boolean;
      pub?: string;
    };

    before(async function () {
      encryptedV1 = await bitgo.encrypt({ input: prv, password: passphrase, encryptionVersion: 1 });
    });

    beforeEach(function () {
      sandbox = sinon.createSandbox();
    });

    afterEach(function () {
      sandbox.restore();
      nock.cleanAll();
      // Every upgrade a test starts must have settled, so none is shared with the next test.
      keychains.upgradesInFlight.size.should.equal(0);
    });

    function v1Keychain(overrides: Partial<Keychain> = {}): Keychain {
      return { id: keyId, pub: 'xpubUpgrade', encryptedPrv: encryptedV1, type: 'independent', ...overrides };
    }

    function mockPut(status = 200, times = 1) {
      const bodies: UpgradeBody[] = [];
      const scope = nock(bgUrl)
        .put(`/api/v2/tltc/key/${keyId}`)
        .times(times)
        .reply((uri, body) => {
          bodies.push(body as UpgradeBody);
          return [status, status === 200 ? { id: keyId } : { error: 'failed' }];
        });
      return { scope, bodies };
    }

    it('upgrades a v1 key by sending the v2 encryption of the same prv with existingEncryptedPrv', async function () {
      const keychain = v1Keychain();
      const { scope, bodies } = mockPut();

      const result = await keychains.upgradeEncryption({ keychain, passphrase });

      result.should.deepEqual({ upgraded: true });
      scope.isDone().should.be.true();
      bodies.should.have.length(1);
      const body = bodies[0];
      body.encryptionUpgrade.should.equal(true);
      body.existingEncryptedPrv.should.equal(encryptedV1);
      body.should.not.have.property('pub');
      JSON.parse(body.encryptedPrv).v.should.equal(2);
      (await bitgo.decrypt({ input: body.encryptedPrv, password: passphrase })).should.equal(prv);
      should(keychain.encryptedPrv).equal(encryptedV1);
    });

    it('upgrades when called directly, even with upgradeEncryptionOnSign off', async function () {
      sandbox.stub(bitgo, 'isUpgradeEncryptionOnSignEnabled').returns(false);
      const { scope, bodies } = mockPut();

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      result.should.deepEqual({ upgraded: true });
      scope.isDone().should.be.true();
      bodies.should.have.length(1);
    });

    it('skips a key that is already v2', async function () {
      const encryptedV2 = await bitgo.encrypt({ input: prv, password: passphrase, encryptionVersion: 2 });
      const { scope } = mockPut();

      const result = await keychains.upgradeEncryption({
        keychain: v1Keychain({ encryptedPrv: encryptedV2 }),
        passphrase,
      });

      result.should.deepEqual({ upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.AlreadyUpgraded });
      scope.isDone().should.be.false();
    });

    it('reports an error without writing when encryptedPrv cannot be parsed', async function () {
      const { scope } = mockPut();

      const result = await keychains.upgradeEncryption({
        keychain: v1Keychain({ encryptedPrv: 'not json' }),
        passphrase,
      });

      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error });
      scope.isDone().should.be.false();
    });

    it('reports an error without writing when the keychain has no id', async function () {
      const { scope } = mockPut();

      const result = await keychains.upgradeEncryption({
        keychain: v1Keychain({ id: undefined as unknown as string }),
        passphrase,
      });

      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error });
      scope.isDone().should.be.false();
    });

    it('reports an error without writing when the passphrase is wrong', async function () {
      const { scope } = mockPut();

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase: 'wrongPass' });

      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error });
      scope.isDone().should.be.false();
    });

    it('reports keyChanged when the key changed on the server (409)', async function () {
      const { scope } = mockPut(409);

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      scope.isDone().should.be.true();
      result.should.deepEqual({ upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.KeyChanged });
    });

    it('reports an error when the server fails with 500', async function () {
      const { scope } = mockPut(500);

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      scope.isDone().should.be.true();
      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error });
    });

    it('reports unavailable when the server rejects the upgrade with 503', async function () {
      const { scope } = mockPut(503);

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      scope.isDone().should.be.true();
      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Unavailable });
    });

    it('reports an error when the request fails at the network level', async function () {
      const scope = nock(bgUrl).put(`/api/v2/tltc/key/${keyId}`).replyWithError('socket hang up');

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      scope.isDone().should.be.true();
      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.Error });
    });

    it('reports verificationFailed without writing when the new encryption does not decrypt back to the same prv', async function () {
      const decrypt = sandbox.stub(bitgo, 'decrypt').callThrough();
      decrypt.onSecondCall().resolves('other');
      const { scope } = mockPut();

      const result = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      decrypt.callCount.should.equal(2);
      result.should.deepEqual({ upgraded: false, failed: KeyEncryptionUpgradeFailureReason.VerificationFailed });
      scope.isDone().should.be.false();
    });

    it('sends one write for concurrent upgrades of the same key and gives both callers its outcome', async function () {
      const { bodies } = mockPut(200, 2);

      const results = await Promise.all([
        keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase }),
        keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase }),
      ]);

      bodies.should.have.length(1);
      results.should.deepEqual([{ upgraded: true }, { upgraded: true }]);
    });

    it('starts a new upgrade of the same key after the previous one settled', async function () {
      const { bodies } = mockPut(200, 2);

      const first = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });
      const second = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      first.should.deepEqual({ upgraded: true });
      second.should.deepEqual({ upgraded: true });
      bodies.should.have.length(2);
    });

    it('starts a new upgrade of the same key after the previous one was skipped', async function () {
      const { bodies } = mockPut(409, 2);

      const first = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });
      const second = await keychains.upgradeEncryption({ keychain: v1Keychain(), passphrase });

      first.should.deepEqual({ upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.KeyChanged });
      second.should.deepEqual({ upgraded: false, skipped: KeyEncryptionUpgradeSkipReason.KeyChanged });
      bodies.should.have.length(2);
    });

    it('includes pub for an OFC multi-user key', async function () {
      const ofcKeychains = bitgo.coin('ofc').keychains();
      const bodies: UpgradeBody[] = [];
      const scope = nock(bgUrl)
        .put(`/api/v2/ofc/key/${keyId}`)
        .reply((uri, body) => {
          bodies.push(body as UpgradeBody);
          return [200, { id: keyId }];
        });

      await ofcKeychains.upgradeEncryption({
        keychain: v1Keychain({ coinSpecific: { ofc: { features: ['multi-user-key'] } } }),
        passphrase,
      });

      scope.isDone().should.be.true();
      should(bodies[0].pub).equal('xpubUpgrade');
      bodies[0].encryptionUpgrade.should.equal(true);
    });
  });
});
