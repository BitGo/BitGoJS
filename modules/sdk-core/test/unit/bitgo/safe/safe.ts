import * as sinon from 'sinon';
import 'should';
import { SafeData } from '@bitgo/public-types';
import { bip32 } from '@bitgo/secp256k1';
import { deriveSoftPathRelative, encodeAlgoKey } from '@bitgo/sdk-lib-safes';
import {
  ECDSAUtils,
  EDDSAUtils,
  Environments,
  IncorrectPasswordError,
  buildSafeMpcKeyEnvelopes,
  Safe,
  buildSafeBip44Path,
  deriveSafeChildEd25519Hardened,
  deriveSafeChildHardenedFromXprv,
  encodeEd25519StrKeyPublicKey,
  softDeriveChildPubEd25519AtPath,
  UnverifiedSafeWalletBackupError,
} from '../../../../src';
import {
  ATTESTATION_PUBLIC_KEY_HEX,
  ED_PUBLIC_KEY_HEX,
  ED_ROOT_PUB,
  SECP_PUBLIC_KEY_HEX,
  SECP_ROOT,
  SECP_ROOT_PUB,
  signCoinCoverRoot,
} from './coincoverProofFixture';

const ROOT_XPRV =
  'xprv9s21ZrQH143K3hekyNj7TciR4XNYe1kMj68W2ipjJGNHETWP7o42AjDnSPgKhdZ4x8NBAvaL72RrXjuXNdmkMqLERZza73oYugGtbLFXG8g';

// 32-byte synthetic seed, StrKey spelling generated with stellar-sdk; pinned derivation vectors in
// test/unit/bitgo/safe/safeDerivation.ts.
const ROOT_ED25519_SEED_STRKEY = 'SAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB6NKI';
// Every ed25519 wallet coin derives from the txlm StrKey root, at the wallet coin's own coinType.
const ed25519ChildFor = (coinType: number) =>
  deriveSafeChildEd25519Hardened(ROOT_ED25519_SEED_STRKEY, buildSafeBip44Path(coinType, 'ed25519Multisig', 0));

describe('Safe', function () {
  let safe: Safe;
  let mockBitGo: any;
  let safeData: SafeData;
  // wire-shaped SafeData (timestamps as ISO strings) for mocked REST responses that get decoded
  let safeDataWire: any;

  const secp256k1Multisig: [string, string, string] = ['user-root-id', 'backup-root-id', 'bitgo-root-id'];
  const ecdsaMpc: [string, string, string] = ['ecdsa-user', 'ecdsa-backup', 'ecdsa-bitgo'];
  const eddsaMpc: [string, string, string] = ['eddsa-user', 'eddsa-backup', 'eddsa-bitgo'];
  const ed25519Multisig: [string, string, string] = ['ed-user', 'ed-backup', 'ed-bitgo'];
  const rootKeys = {
    hot: {
      secp256k1Multisig,
      ecdsaMpc,
      eddsaMpc,
      ed25519Multisig,
    },
  };

  beforeEach(function () {
    mockBitGo = {
      url: sinon.stub().callsFake((path: string) => path),
      post: sinon.stub(),
      put: sinon.stub(),
      get: sinon.stub(),
      getEnv: sinon.stub().returns('test'),
    };
    safeData = {
      id: 'test-safe-id',
      enterpriseId: 'test-enterprise-id',
      label: 'my safe',
      status: 'active',
      creator: 'creator-id',
      users: [{ userId: 'creator-id', permissions: ['admin', 'spend'] }],
      createdAt: new Date('2026-07-07T00:00:00.000Z'),
      rootKeys,
    };
    safeDataWire = {
      id: 'test-safe-id',
      enterpriseId: 'test-enterprise-id',
      label: 'my safe',
      status: 'active',
      creator: 'creator-id',
      users: [{ userId: 'creator-id', permissions: ['admin', 'spend'] }],
      createdAt: '2026-07-07T00:00:00.000Z',
      rootKeys,
    };
    safe = new Safe(mockBitGo, safeData);
  });

  afterEach(function () {
    sinon.restore();
  });

  describe('getters', function () {
    it('exposes id/enterpriseId/label/status', function () {
      safe.id().should.equal('test-safe-id');
      safe.enterpriseId().should.equal('test-enterprise-id');
      safe.label().should.equal('my safe');
      safe.status().should.equal('active');
    });

    it('toJSON returns the underlying data', function () {
      safe.toJSON().should.equal(safeData);
    });
  });

  describe('url', function () {
    it('builds the enterprise-scoped v2 path', function () {
      safe.url().should.equal('/enterprise/test-enterprise-id/safes/test-safe-id');
      safe.url('/freeze').should.equal('/enterprise/test-enterprise-id/safes/test-safe-id/freeze');
      mockBitGo.url.calledWith('/enterprise/test-enterprise-id/safes/test-safe-id', 2).should.be.true();
    });
  });

  describe('update REST plumbing', function () {
    function stubPut(response: unknown) {
      const resultStub = sinon.stub().resolves(response);
      const sendStub = sinon.stub().returns({ result: resultStub });
      mockBitGo.put.returns({ send: sendStub });
      return { resultStub, sendStub };
    }

    it('updates the label and decodes SafeData', async function () {
      const updated = { ...safeDataWire, label: 'renamed safe' };
      const { sendStub } = stubPut(updated);

      const result = await safe.update({ label: 'renamed safe' });

      mockBitGo.put.calledWith('/enterprise/test-enterprise-id/safes/test-safe-id').should.be.true();
      sendStub.calledWithExactly({ label: 'renamed safe' }).should.be.true();
      result.label.should.equal('renamed safe');
      result.createdAt.should.be.instanceof(Date);
      safe.label().should.equal('my safe');
    });

    it('propagates update errors', async function () {
      const resultStub = sinon.stub().rejects(new Error('rename failed'));
      const sendStub = sinon.stub().returns({ result: resultStub });
      mockBitGo.put.returns({ send: sendStub });

      await safe.update({ label: 'renamed safe' }).should.be.rejectedWith('rename failed');
    });
  });

  describe('freeze / archive REST plumbing', function () {
    function stubPost(response: unknown) {
      const resultStub = sinon.stub().resolves(response);
      const sendStub = sinon.stub().returns({ result: resultStub });
      mockBitGo.post.returns({ send: sendStub });
      return { sendStub };
    }

    it('freeze posts the encoded body to the freeze route and decodes SafeData', async function () {
      const frozen = { ...safeDataWire, freeze: { reason: 'incident' } };
      const { sendStub } = stubPost(frozen);
      const result = await safe.freeze({ reason: 'incident' });
      mockBitGo.post.calledWith('/enterprise/test-enterprise-id/safes/test-safe-id/freeze').should.be.true();
      sendStub.calledWith({ reason: 'incident' }).should.be.true();
      result.freeze!.reason!.should.equal('incident');
      result.createdAt.should.be.instanceof(Date);
    });

    it('archive posts an empty body to the archive route and decodes SafeData', async function () {
      const archived = { ...safeDataWire, status: 'archived' as const };
      const { sendStub } = stubPost(archived);
      const result = await safe.archive();
      mockBitGo.post.calledWith('/enterprise/test-enterprise-id/safes/test-safe-id/archive').should.be.true();
      sendStub.calledWithExactly().should.be.true();
      result.status.should.equal('archived');
    });
  });

  describe('member/share methods are stubbed', function () {
    it('addMember throws not-implemented', async function () {
      await safe.addMember({ userId: 'u', permissions: ['view'] }).should.be.rejectedWith(/not yet implemented/);
    });

    it('addMemberToWallet throws not-implemented', async function () {
      await safe
        .addMemberToWallet({ walletId: 'w', walletPassphrase: 'p' })
        .should.be.rejectedWith(/not yet implemented/);
    });

    it('listShares throws not-implemented', async function () {
      await safe.listShares().should.be.rejectedWith(/not yet implemented/);
    });

    it('acceptShare throws not-implemented', async function () {
      await safe.acceptShare({ safeShareId: 's' }).should.be.rejectedWith(/not yet implemented/);
    });
  });

  describe('createWallet (WCN-1203)', function () {
    const childAt0 = deriveSafeChildHardenedFromXprv(ROOT_XPRV, buildSafeBip44Path(0, 'secp256k1Multisig', 0));
    const childAt7 = deriveSafeChildHardenedFromXprv(ROOT_XPRV, buildSafeBip44Path(0, 'secp256k1Multisig', 7));
    let keychainsAdd: sinon.SinonStub;
    let keychainsGet: sinon.SinonStub;
    let derivationQuery: sinon.SinonStub;
    let mintSend: sinon.SinonStub;

    function stubCoin(chain: string, opts: { getDefaultMultisigType?: string } = {}) {
      keychainsGet = sinon.stub().resolves({
        id: 'user-root-id',
        source: 'user',
        encryptedPrv: `enc:${ROOT_XPRV}`,
        pub: 'root-xpub',
        type: 'independent',
      });
      keychainsAdd = sinon.stub().resolves({ id: 'child-key-id', pub: childAt0.pub, type: 'independent' });
      mockBitGo.coin = sinon.stub().returns({
        getChain: sinon.stub().returns(chain),
        getDefaultMultisigType: sinon.stub().returns(opts.getDefaultMultisigType),
        supportsTss: sinon.stub().returns(false),
        keychains: sinon.stub().returns({ get: keychainsGet, add: keychainsAdd }),
      });
    }
    beforeEach(function () {
      stubCoin('tbtc');
      mockBitGo.decrypt = sinon.stub().callsFake(({ input, password }: { input: string; password: string }) => {
        if (password !== 'pw') {
          throw new Error('bad password');
        }
        if (input.startsWith('enc:')) {
          return Promise.resolve(input.slice(4));
        }
        throw new Error('bad ciphertext');
      });
      derivationQuery = sinon.stub().returns({
        result: sinon.stub().resolves({ slot: 'secp256k1Multisig', coinType: 0, account: 0 }),
      });
      mockBitGo.get.returns({ query: derivationQuery });
      const mintResult = sinon.stub().resolves({
        id: 'wallet-id',
        coin: 'tbtc',
        keys: ['child-key-id', 'backup-child', 'bitgo-child'],
        type: 'hot',
        multisigType: 'onchain',
        enterprise: 'test-enterprise-id',
        safe: 'test-safe-id',
      });
      mintSend = sinon.stub().returns({ result: mintResult });
      mockBitGo.post.returns({ send: mintSend });
    });

    it('peeks the account, registers a public-only user child at the BIP44 path, and mints', async function () {
      const wallet = await safe.createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' });

      derivationQuery.calledOnceWithExactly({ slot: 'secp256k1Multisig', coin: 'tbtc' }).should.be.true();
      keychainsGet.calledOnceWithExactly({ id: 'user-root-id' }).should.be.true();
      keychainsAdd.calledOnce.should.be.true();
      const addArgs = keychainsAdd.firstCall.args[0];
      addArgs.should.eql({
        pub: childAt0.pub,
        source: 'user',
        keyType: 'independent',
        parent: 'user-root-id',
        safeId: 'test-safe-id',
        derivedFromParentWithPath: "m/44'/0'/1'/0'",
      });
      addArgs.should.not.have.property('encryptedPrv');
      addArgs.should.not.have.property('derivedFromParentWithSeed');
      addArgs.should.not.have.property('path');

      mockBitGo.post.calledWith('/enterprise/test-enterprise-id/safes/test-safe-id/wallets').should.be.true();
      mintSend.firstCall.args[0].should.eql({
        coin: 'tbtc',
        label: 'desk 1',
        type: 'hot',
        multisigType: 'onchain',
        keys: ['child-key-id'],
      });
      wallet.id().should.equal('wallet-id');
      const mintedSafeId = wallet.safeId();
      if (mintedSafeId === undefined) {
        throw new Error('expected minted wallet to include safeId');
      }
      mintedSafeId.should.equal('test-safe-id');
    });

    it('registers the child at the peeked account', async function () {
      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'secp256k1Multisig', coinType: 0, account: 7 }),
      });
      keychainsAdd.resolves({ id: 'child-key-id', pub: childAt7.pub, type: 'independent' });

      await safe.createWallet({ coin: 'tbtc', label: 'desk 8', passphrase: 'pw' });

      const addArgs = keychainsAdd.firstCall.args[0];
      addArgs.pub.should.equal(childAt7.pub);
      addArgs.derivedFromParentWithPath.should.equal("m/44'/0'/1'/7'");
      addArgs.should.not.have.property('path');
      addArgs.should.not.have.property('derivedFromParentWithSeed');
    });

    it('rejects a server coinType that differs from local statics before registering anything', async function () {
      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'secp256k1Multisig', coinType: 60, account: 0 }),
      });

      await safe
        .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
        .should.be.rejectedWith(/returned coinType 60, expected 0/);
      keychainsGet.notCalled.should.be.true();
      keychainsAdd.notCalled.should.be.true();
      mintSend.notCalled.should.be.true();
    });

    it('mints hteth onchain from secp256k1Multisig roots when default wallet type is tss', async function () {
      stubCoin('hteth', { getDefaultMultisigType: 'tss' });
      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'secp256k1Multisig', coinType: 60, account: 0 }),
      });

      await safe.createWallet({ coin: 'hteth', label: 'evm onchain', passphrase: 'pw' });

      derivationQuery.calledOnceWithExactly({ slot: 'secp256k1Multisig', coin: 'hteth' }).should.be.true();
      keychainsAdd.firstCall.args[0].derivedFromParentWithPath.should.equal("m/44'/60'/1'/0'");
      keychainsGet.calledOnceWithExactly({ id: 'user-root-id' }).should.be.true();
      mintSend.firstCall.args[0].should.containEql({
        coin: 'hteth',
        label: 'evm onchain',
        type: 'hot',
        multisigType: 'onchain',
        keys: ['child-key-id'],
      });
    });

    it('mints a TSS wallet via the user/BitGo derive ceremony', async function () {
      stubCoin('hteth', { getDefaultMultisigType: 'tss' });
      // Real VRF key envelope: `{version: 1, prvKeyShare, vrf}`.
      const userBlob = buildSafeMpcKeyEnvelopes(
        Buffer.from('signing-1'),
        Buffer.from('reduced-1'),
        Buffer.from('vrf-1')
      ).envelope.toString('base64');
      keychainsGet.onFirstCall().resolves({ id: 'ecdsa-user', source: 'user', encryptedPrv: `enc:${userBlob}` });
      mockBitGo.decrypt = sinon
        .stub()
        .callsFake(({ input }: { input: string }) => Promise.resolve(input.startsWith('enc:') ? input.slice(4) : ''));

      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'ecdsaMpc', coinType: 60, account: 0 }),
      });

      const ceremonyStub = sinon.stub(ECDSAUtils.EcdsaVrfMPCv2Utils.prototype, 'createSafeChildKeychains').resolves({
        userKeychain: { id: 'ecdsa-child-user' },
        backupKeychain: { id: 'ecdsa-child-backup-placeholder' },
        bitgoKeychain: { id: 'ecdsa-child-bitgo-placeholder' },
      } as never);

      const wallet = await safe.createWallet({ coin: 'hteth', label: 'evm', passphrase: 'pw', multisigType: 'tss' });

      derivationQuery.calledOnceWithExactly({ slot: 'ecdsaMpc', coin: 'hteth' }).should.be.true();
      keychainsGet.calledOnceWithExactly({ id: 'ecdsa-user' }).should.be.true();
      const ceremonyArgs = ceremonyStub.firstCall.args[0];
      ceremonyArgs.should.containEql({
        safeId: 'test-safe-id',
        enterprise: 'test-enterprise-id',
        parentKeyId: 'ecdsa-bitgo',
        path: "m/44'/60'/3'/0'",
        userRootKeyId: 'ecdsa-user',
        backupRootKeyId: 'ecdsa-backup',
      });
      ceremonyArgs.should.not.have.property('derivationIndex');
      ceremonyArgs.should.not.have.property('backupRootKeyShare');
      ceremonyArgs.should.not.have.property('backupRootVrfKeyShare');
      ceremonyArgs.userRootKeyShare.should.deepEqual(Buffer.from('signing-1'));
      ceremonyArgs.userRootVrfKeyShare.should.deepEqual(Buffer.from('vrf-1'));

      mintSend.firstCall.args[0].should.eql({
        coin: 'hteth',
        label: 'evm',
        type: 'hot',
        multisigType: 'tss',
        keys: ['ecdsa-child-user', 'ecdsa-child-backup-placeholder', 'ecdsa-child-bitgo-placeholder'],
      });
      wallet.id().should.equal('wallet-id');
    });

    for (const chain of ['sol', 'tsol']) {
      it(`mints a ${chain} TSS wallet through the EdDSA user/BitGo derivation`, async function () {
        stubCoin(chain, { getDefaultMultisigType: 'tss' });
        const userBlob = buildSafeMpcKeyEnvelopes(
          Buffer.from('eddsa-root-signing'),
          Buffer.from('eddsa-root-reduced'),
          Buffer.from('eddsa-root-vrf')
        ).envelope.toString('base64');
        keychainsGet.resolves({ id: 'eddsa-user', source: 'user', encryptedPrv: `enc:${userBlob}` });
        derivationQuery.returns({
          result: sinon.stub().resolves({ slot: 'eddsaMpc', coinType: 501, account: 7 }),
        });

        const ceremonyStub = sinon.stub(EDDSAUtils.EddsaVrfMPCv2Utils.prototype, 'createSafeChildKeychains').resolves({
          userKeychain: { id: 'eddsa-child-user', type: 'tss' },
          backupKeychain: { id: 'eddsa-child-backup', type: 'tss' },
          bitgoKeychain: { id: 'eddsa-child-bitgo', type: 'tss' },
        });

        const wallet = await safe.createWallet({
          coin: chain,
          label: 'sol desk',
          passphrase: 'pw',
          multisigType: 'tss',
        });

        derivationQuery.calledOnceWithExactly({ slot: 'eddsaMpc', coin: chain }).should.be.true();
        keychainsGet.calledOnceWithExactly({ id: 'eddsa-user' }).should.be.true();
        ceremonyStub.calledOnce.should.be.true();
        const ceremonyArgs = ceremonyStub.firstCall.args[0];
        ceremonyArgs.should.containEql({
          passphrase: 'pw',
          enterprise: 'test-enterprise-id',
          safeId: 'test-safe-id',
          parentKeyId: 'eddsa-bitgo',
          path: "m/44'/501'/4'/7'",
          userRootKeyId: 'eddsa-user',
          backupRootKeyId: 'eddsa-backup',
        });
        ceremonyArgs.userRootKeyShare.should.deepEqual(Buffer.from('eddsa-root-signing'));
        ceremonyArgs.userRootVrfKeyShare.should.deepEqual(Buffer.from('eddsa-root-vrf'));
        ceremonyArgs.should.not.have.property('derivationIndex');
        ceremonyArgs.should.not.have.property('backupRootKeyShare');
        ceremonyArgs.should.not.have.property('backupRootVrfKeyShare');
        keychainsAdd.notCalled.should.be.true();
        mintSend.firstCall.args[0].should.eql({
          coin: chain,
          label: 'sol desk',
          type: 'hot',
          multisigType: 'tss',
          keys: ['eddsa-child-user', 'eddsa-child-backup', 'eddsa-child-bitgo'],
        });
        wallet.id().should.equal('wallet-id');
      });
    }

    it('rejects a Solana derivation account from the wrong MPC slot before decrypting or minting', async function () {
      stubCoin('tsol', { getDefaultMultisigType: 'tss' });
      derivationQuery.returns({ result: sinon.stub().resolves({ slot: 'ecdsaMpc', coinType: 501, account: 0 }) });

      await safe
        .createWallet({ coin: 'tsol', label: 'sol desk', passphrase: 'pw', multisigType: 'tss' })
        .should.be.rejectedWith(/returned slot 'ecdsaMpc', expected 'eddsaMpc'/);
      derivationQuery.calledOnceWithExactly({ slot: 'eddsaMpc', coin: 'tsol' }).should.be.true();
      keychainsGet.notCalled.should.be.true();
      mintSend.notCalled.should.be.true();
    });

    it('rejects a tzec TSS wallet before any derivation-index call', async function () {
      stubCoin('tzec', { getDefaultMultisigType: 'tss' });

      await safe
        .createWallet({ coin: 'tzec', label: 'zec desk', passphrase: 'pw', multisigType: 'tss' })
        .should.be.rejectedWith("Coin 'tzec' is not supported for safe wallet minting");
      mockBitGo.get.notCalled.should.be.true();
      keychainsGet.notCalled.should.be.true();
      mintSend.notCalled.should.be.true();
    });

    it('still mints a tzec onchain wallet from slot 1', async function () {
      stubCoin('tzec');
      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'secp256k1Multisig', coinType: 133, account: 0 }),
      });

      await safe.createWallet({ coin: 'tzec', label: 'zec desk', passphrase: 'pw' });

      derivationQuery.calledOnceWithExactly({ slot: 'secp256k1Multisig', coin: 'tzec' }).should.be.true();
      keychainsAdd.firstCall.args[0].derivedFromParentWithPath.should.equal("m/44'/133'/1'/0'");
      mintSend.firstCall.args[0].should.containEql({ coin: 'tzec', multisigType: 'onchain' });
    });

    it('rejects a peeked derivation account for the wrong slot', async function () {
      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'ecdsaMpc', coinType: 0, account: 0 }),
      });
      await safe
        .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
        .should.be.rejectedWith(/returned slot 'ecdsaMpc'/);
    });

    it('mints an ed25519 wallet from the StrKey seed user root', async function () {
      stubCoin('txlm');
      keychainsGet.resolves({
        id: 'user-root-id',
        source: 'user',
        encryptedPrv: `enc:${ROOT_ED25519_SEED_STRKEY}`,
        pub: 'GAB2CB576PHBBPQ5ODORRZ2LYCMWPZGWGCN2KDK7DXOIMZASKUY3QZ6Q',
        type: 'independent',
      });
      const ed25519Child = ed25519ChildFor(148);
      keychainsAdd.resolves({ id: 'child-key-id', pub: ed25519Child.pub, type: 'independent' });
      derivationQuery.returns({
        result: sinon.stub().resolves({ slot: 'ed25519Multisig', coinType: 148, account: 0 }),
      });

      await safe.createWallet({ coin: 'txlm', label: 'xlm desk', passphrase: 'pw' });

      derivationQuery.calledOnceWithExactly({ slot: 'ed25519Multisig', coin: 'txlm' }).should.be.true();
      keychainsGet.calledOnceWithExactly({ id: 'ed-user' }).should.be.true();
      const addArgs = keychainsAdd.firstCall.args[0];
      addArgs.should.eql({
        pub: ed25519Child.pub,
        source: 'user',
        keyType: 'independent',
        parent: 'ed-user',
        safeId: 'test-safe-id',
        derivedFromParentWithPath: "m/44'/148'/2'/0'",
      });
      addArgs.should.not.have.property('encryptedPrv');
      mintSend.firstCall.args[0].should.eql({
        coin: 'txlm',
        label: 'xlm desk',
        type: 'hot',
        multisigType: 'onchain',
        keys: ['child-key-id'],
      });
    });

    for (const [chain, coinType] of [
      ['talgo', 283],
      ['thbar', 3030],
    ] as const) {
      it(`mints an ed25519 ${chain} wallet posting the user child as a StrKey (server converts)`, async function () {
        // The user child is hardened-derived from the txlm StrKey user root, so the SDK posts a
        // Stellar StrKey for EVERY ed25519 wallet coin. Wallet Platform converts the pub to the
        // wallet coin's representation at registration; the SDK never coin-encodes children.
        stubCoin(chain);
        keychainsGet.resolves({
          id: 'user-root-id',
          source: 'user',
          encryptedPrv: `enc:${ROOT_ED25519_SEED_STRKEY}`,
          pub: 'GAB2CB576PHBBPQ5ODORRZ2LYCMWPZGWGCN2KDK7DXOIMZASKUY3QZ6Q',
          type: 'independent',
        });
        keychainsAdd.resolves({ id: 'child-key-id', pub: `converted-${chain}-pub`, type: 'independent' });
        derivationQuery.returns({
          result: sinon.stub().resolves({ slot: 'ed25519Multisig', coinType, account: 0 }),
        });

        await safe.createWallet({ coin: chain, label: `${chain} desk`, passphrase: 'pw' });

        const addArgs = keychainsAdd.firstCall.args[0];
        addArgs.should.eql({
          pub: ed25519ChildFor(coinType).pub,
          source: 'user',
          keyType: 'independent',
          parent: 'ed-user',
          safeId: 'test-safe-id',
          derivedFromParentWithPath: `m/44'/${coinType}'/2'/0'`,
        });
        mintSend.firstCall.args[0].should.eql({
          coin: chain,
          label: `${chain} desk`,
          type: 'hot',
          multisigType: 'onchain',
          keys: ['child-key-id'],
        });
      });
    }

    it('rejects an empty passphrase', async function () {
      await safe
        .createWallet({ coin: 'tbtc', label: 'w', passphrase: '' })
        .should.be.rejectedWith(/passphrase is required/);
    });

    it('rejects a wrong passphrase', async function () {
      await safe
        .createWallet({ coin: 'tbtc', label: 'w', passphrase: 'nope' })
        .should.be.rejectedWith(IncorrectPasswordError);
    });

    describe('CoinCover backup root (WCN-4946)', function () {
      type Slot = 'secp256k1Multisig' | 'ed25519Multisig';
      const userRoots = {
        'user-root-id': {
          id: 'user-root-id',
          source: 'user',
          encryptedPrv: `enc:${ROOT_XPRV}`,
          pub: 'root-xpub',
          type: 'independent',
        },
        'ed-user': {
          id: 'ed-user',
          source: 'user',
          encryptedPrv: `enc:${ROOT_ED25519_SEED_STRKEY}`,
          pub: 'GAB2CB576PHBBPQ5ODORRZ2LYCMWPZGWGCN2KDK7DXOIMZASKUY3QZ6Q',
          type: 'independent',
        },
      };

      /** A CoinCover backup root whose proof is signed for `safeId` by the fixture key. */
      function coincoverRoot(slot: Slot, safeId = 'test-safe-id') {
        const secp = slot === 'secp256k1Multisig';
        return {
          id: secp ? 'backup-root-id' : 'ed-backup',
          pub: secp ? SECP_ROOT_PUB : ED_ROOT_PUB,
          source: 'backup',
          provider: 'coincover',
          providerMetadata: {
            keyId: 'cc-key-id',
            ...signCoinCoverRoot({
              enterpriseId: 'test-enterprise-id',
              safeId,
              keyId: 'cc-key-id',
              publicKeyHex: secp ? SECP_PUBLIC_KEY_HEX : ED_PUBLIC_KEY_HEX,
            }),
          },
        };
      }

      /** Stubs a CoinCover-backed `slot` whose minted backup child has `backupChildPub`. */
      function setUp(
        chain: string,
        slot: Slot,
        coinType: number,
        backupChildPub: string,
        backupRoot: Record<string, unknown> & { id: string } = coincoverRoot(slot),
        safeOverrides: Partial<SafeData> = {}
      ) {
        sinon.replace(Environments.test, 'coinCoverAttestationPublicKeys', [ATTESTATION_PUBLIC_KEY_HEX]);
        safe = new Safe(mockBitGo, { ...safeData, externalBackupSlots: [slot], ...safeOverrides });
        stubCoin(chain);
        const byId: Record<string, unknown> = {
          ...userRoots,
          [backupRoot.id]: backupRoot,
          'backup-child': { id: 'backup-child', pub: backupChildPub, source: 'backup' },
        };
        keychainsGet.callsFake(async ({ id }: { id: string }) => byId[id]);
        derivationQuery.returns({ result: sinon.stub().resolves({ slot, coinType, account: 0 }) });
      }

      const secpChildPub = (root: typeof SECP_ROOT) =>
        deriveSoftPathRelative(root.neutered(), 'm/44/0/1/0' as Parameters<typeof deriveSoftPathRelative>[1])
          .neutered()
          .toBase58();
      const edChildRaw = (path: string) => softDeriveChildPubEd25519AtPath(ED_ROOT_PUB, path);

      it('mints a tbtc wallet whose backup child derives from the CoinCover root', async function () {
        setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(SECP_ROOT));

        const wallet = await safe.createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' });

        wallet.id().should.equal('wallet-id');
        keychainsGet.calledWithExactly({ id: 'backup-root-id' }).should.be.true();
        keychainsGet.calledWithExactly({ id: 'backup-child' }).should.be.true();
      });

      it('rejects a tbtc backup child that does not derive from the CoinCover root', async function () {
        setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(bip32.fromSeed(Buffer.alloc(32, 0x32))));

        await safe
          .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
          .should.be.rejectedWith(
            /Safe wallet minted for secp256k1Multisig at m\/44'\/0'\/1'\/0': the backup child does not derive from the CoinCover backup root/
          );
      });

      it('names the live wallet when the minted backup child does not verify', async function () {
        setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(bip32.fromSeed(Buffer.alloc(32, 0x32))));

        const err = await safe.createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' }).then(
          () => undefined,
          (e: unknown) => e
        );

        if (!(err instanceof UnverifiedSafeWalletBackupError)) {
          throw new Error(`expected UnverifiedSafeWalletBackupError, got ${String(err)}`);
        }
        err.walletId.should.equal('wallet-id');
        err.slot.should.equal('secp256k1Multisig');
        err.message.should.match(/Safe wallet wallet-id was minted for secp256k1Multisig .* do not fund or reuse it/);
        mintSend.calledOnce.should.be.true();
      });

      it('names the live wallet when the backup child cannot be fetched', async function () {
        setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(SECP_ROOT));
        const fetchError = new Error('keychain service unavailable');
        keychainsGet.withArgs({ id: 'backup-child' }).rejects(fetchError);

        const err = await safe.createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' }).then(
          () => undefined,
          (e: unknown) => e
        );

        if (!(err instanceof UnverifiedSafeWalletBackupError)) {
          throw new Error(`expected UnverifiedSafeWalletBackupError, got ${String(err)}`);
        }
        err.walletId.should.equal('wallet-id');
        (err.cause === fetchError).should.be.true();
      });

      it('mints a txlm wallet whose StrKey backup child derives from the CoinCover root', async function () {
        setUp('txlm', 'ed25519Multisig', 148, encodeEd25519StrKeyPublicKey(await edChildRaw('m/44/148/2/0')));

        await safe.createWallet({ coin: 'txlm', label: 'xlm desk', passphrase: 'pw' });
      });

      it('rejects a txlm backup child that does not derive from the CoinCover root', async function () {
        // Derived at another account, so a real key that is not this wallet's backup child.
        setUp('txlm', 'ed25519Multisig', 148, encodeEd25519StrKeyPublicKey(await edChildRaw('m/44/148/2/1')));

        await safe
          .createWallet({ coin: 'txlm', label: 'xlm desk', passphrase: 'pw' })
          .should.be.rejectedWith(/the backup child does not derive from the CoinCover backup root/);
      });

      it('accepts a thbar backup child stored as raw hex', async function () {
        setUp('thbar', 'ed25519Multisig', 3030, (await edChildRaw('m/44/3030/2/0')).toString('hex'));

        await safe.createWallet({ coin: 'thbar', label: 'hbar desk', passphrase: 'pw' });
      });

      it('accepts a talgo backup child stored as an Algo key', async function () {
        setUp('talgo', 'ed25519Multisig', 283, encodeAlgoKey(await edChildRaw('m/44/283/2/0')));

        await safe.createWallet({ coin: 'talgo', label: 'algo desk', passphrase: 'pw' });
      });

      it('rejects a root proof for another safe before registering the user child', async function () {
        setUp(
          'tbtc',
          'secp256k1Multisig',
          0,
          secpChildPub(SECP_ROOT),
          coincoverRoot('secp256k1Multisig', 'other-safe-id')
        );

        await safe
          .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
          .should.be.rejectedWith(/CoinCover safe-root proof failed: external_package_id/);
        keychainsAdd.notCalled.should.be.true();
        mintSend.notCalled.should.be.true();
      });

      describe('provider downgrade fails closed', function () {
        const rootWithoutProvider = { ...coincoverRoot('secp256k1Multisig'), provider: undefined };
        const rootWithoutProof = { ...coincoverRoot('secp256k1Multisig'), providerMetadata: undefined };

        it('verifies a root without provider when the safe records a backup key provider', async function () {
          setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(SECP_ROOT), rootWithoutProvider, {
            backupKeyProvider: 'coincover',
          });

          await safe
            .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
            .should.be.rejectedWith(/the backup root is not identified as a CoinCover root/);
          keychainsAdd.notCalled.should.be.true();
          mintSend.notCalled.should.be.true();
        });

        it('verifies a root that carries providerMetadata but no provider', async function () {
          setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(SECP_ROOT), rootWithoutProvider);

          await safe
            .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
            .should.be.rejectedWith(/the backup root is not identified as a CoinCover root/);
          mintSend.notCalled.should.be.true();
        });

        it('rejects a root whose provider is not coincover', async function () {
          setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(SECP_ROOT), {
            ...coincoverRoot('secp256k1Multisig'),
            provider: 'other-krs',
          });

          await safe
            .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
            .should.be.rejectedWith(/the backup root is not identified as a CoinCover root/);
          mintSend.notCalled.should.be.true();
        });

        it('rejects a coincover root that lost its proof', async function () {
          setUp('tbtc', 'secp256k1Multisig', 0, secpChildPub(SECP_ROOT), rootWithoutProof);

          await safe
            .createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' })
            .should.be.rejectedWith(/missing its pub or issuance proof/);
          mintSend.notCalled.should.be.true();
        });

        it('mints a BYOK slot without a provider check or a backup-child fetch', async function () {
          setUp('tbtc', 'secp256k1Multisig', 0, 'unused', {
            id: 'backup-root-id',
            pub: SECP_ROOT_PUB,
            source: 'backup',
          });

          const wallet = await safe.createWallet({ coin: 'tbtc', label: 'desk 1', passphrase: 'pw' });

          wallet.id().should.equal('wallet-id');
          keychainsGet.calledWithExactly({ id: 'backup-child' }).should.be.false();
        });
      });
    });
  });

  describe('registerPasskey / removePasskey (WCN-2033)', function () {
    const device = {
      id: 'device-id-123',
      credentialId: 'credentialId-abc',
      prfSalt: 'ZqJ64M2dL65zn2-Jxd58SMN2ILc9QjbCFxUTGHd_LC8',
      isPasskey: true,
    };
    const prfResult = new Uint8Array([0x1e, 0x5c, 0xb4, 0x78]).buffer;

    let keychainsGet: sinon.SinonStub;
    let encryptStub: sinon.SinonStub;
    let decryptStub: sinon.SinonStub;
    let delResult: sinon.SinonStub;
    let postSend: sinon.SinonStub;
    let providerGet: sinon.SinonStub;

    function stubCoinCryptoAndProvider() {
      keychainsGet = sinon
        .stub()
        .callsFake(({ id }: { id: string }) =>
          Promise.resolve({ id, source: 'user', encryptedPrv: `enc:${id}`, pub: 'xpub', type: 'independent' })
        );
      mockBitGo.coin = sinon.stub().returns({ keychains: () => ({ get: keychainsGet }) });
      mockBitGo.getEnv = sinon.stub().returns('test');
      decryptStub = sinon
        .stub()
        .callsFake(({ input }: { input: string }) =>
          Promise.resolve(input.startsWith('enc:') ? input.slice(4) : undefined)
        );
      encryptStub = sinon.stub().resolves('re-encrypted-prv');
      mockBitGo.decrypt = decryptStub;
      mockBitGo.encrypt = encryptStub;
      postSend = sinon.stub().returns({ result: sinon.stub().resolves({ otpDeviceId: device.id, updatedKeys: [] }) });
      mockBitGo.post.returns({ send: postSend });
      delResult = sinon.stub().resolves({ removedKeys: [] });
      mockBitGo.del = sinon.stub().returns({ result: delResult });
      providerGet = sinon.stub().resolves({ prfResult, credentialId: device.credentialId, otpCode: '123456' });
    }

    function provider() {
      return { get: providerGet, create: sinon.stub() };
    }

    it('registers a passkey on each user root and never wraps backup/bitgo roots', async function () {
      stubCoinCryptoAndProvider();

      await safe.registerPasskey({ device, safePassphrase: 'pw', provider: provider() as never });

      sinon.assert.callCount(keychainsGet, 4);
      sinon.assert.callCount(encryptStub, 4);
      sinon.assert.alwaysCalledWithMatch(encryptStub, { adata: 'test-enterprise-id' });

      sinon.assert.calledOnce(postSend);
      const body = postSend.firstCall.args[0];
      body.otpDeviceId.should.equal('device-id-123');
      body.entries.should.have.length(4);
      const keyIds = body.entries.map((e: { keyId: string }) => e.keyId);
      keyIds.sort().should.eql(['ecdsa-user', 'ed-user', 'eddsa-user', 'user-root-id']);
      // no backup / bitgo id may ever be wrapped
      [
        'backup-root-id',
        'bitgo-root-id',
        'ecdsa-backup',
        'ecdsa-bitgo',
        'eddsa-backup',
        'eddsa-bitgo',
        'ed-backup',
        'ed-bitgo',
      ].forEach((id) => keyIds.should.not.containEql(id));
    });

    it('wraps only the populated slots (partial safe)', async function () {
      stubCoinCryptoAndProvider();
      safe = new Safe(mockBitGo, {
        ...safeData,
        rootKeys: {
          hot: {
            secp256k1Multisig: ['user-root-id', 'backup-root-id', 'bitgo-root-id'],
            ecdsaMpc: ['ecdsa-user', 'ecdsa-backup', 'ecdsa-bitgo'],
          },
        },
      });

      await safe.registerPasskey({ device, safePassphrase: 'pw', provider: provider() as never });

      sinon.assert.callCount(keychainsGet, 2);
      const body = postSend.firstCall.args[0];
      body.entries.should.have.length(2);
      body.entries
        .map((e: { keyId: string }) => e.keyId)
        .sort()
        .should.eql(['ecdsa-user', 'user-root-id']);
    });

    it('rejects a wrong safePassphrase before posting', async function () {
      stubCoinCryptoAndProvider();
      decryptStub.rejects(new Error('bad password'));

      await safe
        .registerPasskey({ device, safePassphrase: 'nope', provider: provider() as never })
        .should.be.rejectedWith(IncorrectPasswordError);

      sinon.assert.notCalled(postSend);
      sinon.assert.notCalled(encryptStub);
    });

    it('rejects a device without a PRF salt before any fetch', async function () {
      stubCoinCryptoAndProvider();

      await safe
        .registerPasskey({
          device: { ...device, prfSalt: undefined },
          safePassphrase: 'pw',
          provider: provider() as never,
        })
        .should.be.rejectedWith(/PRF extension not supported/);

      sinon.assert.notCalled(mockBitGo.coin);
      sinon.assert.notCalled(postSend);
    });

    it('removes the passkey after verifying the safePassphrase', async function () {
      stubCoinCryptoAndProvider();

      await safe.removePasskey({ device, safePassphrase: 'pw' });

      sinon.assert.calledWithMatch(
        mockBitGo.del,
        `/enterprise/test-enterprise-id/safes/test-safe-id/passkeys/${device.id}`
      );
      sinon.assert.calledOnce(delResult);
    });

    it('rejects removal with a wrong safePassphrase before deleting', async function () {
      stubCoinCryptoAndProvider();
      decryptStub.rejects(new Error('bad password'));

      await safe.removePasskey({ device, safePassphrase: 'nope' }).should.be.rejectedWith(IncorrectPasswordError);

      sinon.assert.notCalled(mockBitGo.del);
    });
  });
});
