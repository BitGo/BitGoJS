import * as sinon from 'sinon';
import 'should';
import { Keychains, decodeDerivableEd25519Pub } from '../../../../src';
import type { IEncryptionSession } from '../../../../src/api';
import type { BitGoBase } from '../../../../src/bitgo/bitgoBase';
import { IncorrectPasswordError, MissingEncryptedKeychainError } from '../../../../src/bitgo/errors';
import type { IBaseCoin } from '../../../../src/bitgo/baseCoin/iBaseCoin';
import type { Keychain, ListKeychainOptions } from '../../../../src/bitgo/keychain/iKeychains';

/** Slot-④ roots are generated as XLM keychains, then persisted as raw pub||chain-code base32. */
const STRKEY_PUB = 'GA5WUJ54Z23KILLCUOUNAKTPBVZWKMQVO4O6EQ5GHLAERIMLLHNCSKYH';
const SAFE_ID = 'safe-1';
const XPUB =
  'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8';
const BASE32_ROOT = /^[A-Z2-7]{103}$/;

describe('Keychains.createBackup', function () {
  let keychains: Keychains;
  let send: sinon.SinonStub;
  let mockBitGo: any;

  /** The body actually handed to `.send()` — i.e. what goes on the wire. */
  function sentBody(): Record<string, unknown> {
    return send.firstCall.args[0];
  }

  function buildKeychains(pub = STRKEY_PUB): Keychains {
    const mockBaseCoin = {
      url: sinon.stub().callsFake((path: string) => path),
      generateKeyPair: sinon.stub().returns({ pub, prv: 'SOME_SEED' }),
    };
    return new Keychains(mockBitGo, mockBaseCoin as any);
  }

  beforeEach(function () {
    send = sinon.stub().returns({ result: sinon.stub().resolves({ id: 'backup-key-id' }) });
    mockBitGo = {
      post: sinon.stub().returns({ send }),
      encrypt: sinon.stub().resolves('encrypted-prv'),
      setRequestTracer: sinon.stub(),
    };
    keychains = buildKeychains();
  });

  describe('safe child key registration', function () {
    it('serializes the hardened derivation path', async function () {
      await keychains.add({
        pub: XPUB,
        source: 'user',
        keyType: 'independent',
        parent: 'user-root-id',
        safeId: SAFE_ID,
        derivedFromParentWithPath: "m/7'",
      });

      const derivedPath = sentBody().derivedFromParentWithPath;
      if (typeof derivedPath !== 'string') {
        throw new Error('expected derivedFromParentWithPath to be serialized');
      }
      derivedPath.should.equal("m/7'");
    });
  });

  describe('safe ed25519Multisig root (slot ④)', function () {
    it('posts raw public key plus chain code as unpadded base32', async function () {
      await keychains.createBackup({ passphrase: 'pw', safeId: SAFE_ID });

      const pub = sentBody().pub as string;
      BASE32_ROOT.test(pub).should.equal(true);
      decodeDerivableEd25519Pub(pub)
        .pub.toString('hex')
        .should.match(/^[0-9a-f]{64}$/);
      decodeDerivableEd25519Pub(pub)
        .chainCode.toString('hex')
        .should.match(/^[0-9a-f]{64}$/);
    });

    it('mints a different chain code for each backup key', async function () {
      await keychains.createBackup({ passphrase: 'pw', safeId: SAFE_ID });
      const first = decodeDerivableEd25519Pub(send.firstCall.args[0].pub).chainCode;
      await keychains.createBackup({ passphrase: 'pw', safeId: SAFE_ID });
      const second = decodeDerivableEd25519Pub(send.secondCall.args[0].pub).chainCode;
      first.equals(second).should.equal(false);
    });

    it('sends no separate chainCode field', async function () {
      await keychains.createBackup({ passphrase: 'pw', safeId: SAFE_ID });
      sentBody().should.not.have.property('chainCode');
    });

    it('still encrypts and returns the un-composed prv', async function () {
      const result = await keychains.createBackup({ passphrase: 'pw', safeId: SAFE_ID });
      sentBody().encryptedPrv!.should.equal('encrypted-prv');
      result.prv!.should.equal('SOME_SEED');
    });
  });

  describe('leaves every other key untouched', function () {
    it('does not compose without a safeId, even for an ed25519 coin', async function () {
      await keychains.createBackup({ passphrase: 'pw' });
      const body = sentBody();
      body.pub!.should.equal(STRKEY_PUB);
      (body.pub as string).length.should.equal(56);
    });

    it('does not compose a safe secp256k1Multisig root', async function () {
      const btcKeychains = buildKeychains(XPUB);
      await btcKeychains.createBackup({ passphrase: 'pw', safeId: SAFE_ID });
      sentBody().pub!.should.equal(XPUB);
    });

    it('sends a body with no chainCode and source backup', async function () {
      await keychains.createBackup({ passphrase: 'pw' });

      const body = sentBody();
      body.should.not.have.property('chainCode');
      body.source!.should.equal('backup');
      body.encryptedPrv!.should.equal('encrypted-prv');
    });

    it('leaves a KRS-provider backup key untouched', async function () {
      await keychains.createBackup({ provider: 'krs-provider', safeId: SAFE_ID });

      const body = sentBody();
      (body.pub === undefined).should.be.true();
      body.provider!.should.equal('krs-provider');
    });
  });
  describe('password rotation encryption session', function () {
    it('uses the supplied session for the new encrypted private key', async function () {
      mockBitGo.decrypt = sinon.stub().resolves('decrypted-prv');
      const sessionEncrypt = sinon.stub().resolves('session-encrypted');
      const session: IEncryptionSession = {
        encrypt: sessionEncrypt,
        decrypt: sinon.stub().resolves('decrypted-prv'),
        destroy: sinon.stub(),
      };

      const updatedKeychain = await keychains.updateSingleKeychainPassword({
        keychain: {
          id: 'key-id',
          encryptedPrv: 'legacy-encrypted-prv',
          type: 'independent',
        },
        oldPassword: 'old-password',
        newPassword: 'new-password',
        encryptionVersion: 2,
        encryptionSession: session,
      });

      sessionEncrypt.calledOnceWithExactly('decrypted-prv').should.equal(true);
      mockBitGo.encrypt.called.should.equal(false);
      updatedKeychain.encryptedPrv!.should.equal('session-encrypted');
    });
  });
});

describe('Keychains.updatePassword (safe mode)', function () {
  const SAFE_ID = 'safe-123';
  const OLD_PASSWORD = 'old-passphrase';
  const NEW_PASSWORD = 'new-passphrase';

  let keychains: Keychains;
  let decryptStub: sinon.SinonStub;
  let sessionEncrypt: sinon.SinonStub;
  let sessionDestroy: sinon.SinonSpy;
  let createEncryptionSession: sinon.SinonStub;
  let url: sinon.SinonStub;
  let put: sinon.SinonStub;
  let send: sinon.SinonStub;

  /** sinon records untyped args; this is the only shape updateSafePassword puts on the wire. */
  interface SentBulkBody {
    updates: { keyId: string; encryptedPrv: string; expectedOldEncryptedPrv: string }[];
  }

  function sentBodies(): SentBulkBody[] {
    return send.getCalls().map((call) => call.args[0] as SentBulkBody);
  }

  function key(id: string, overrides: Partial<Keychain> = {}): Keychain {
    return { id, pub: `pub-${id}`, type: 'independent', encryptedPrv: `enc:prv-${id}`, ...overrides };
  }

  function stubListPages(pages: Keychain[][]): sinon.SinonStub {
    const listStub = sinon.stub(keychains, 'list');
    listStub.callsFake(async (params: ListKeychainOptions = {}) => {
      const pageIndex = params.prevId === undefined ? 0 : Number(params.prevId);
      return {
        keys: pages[pageIndex],
        nextBatchPrevId: pageIndex + 1 < pages.length ? String(pageIndex + 1) : undefined,
      };
    });
    return listStub;
  }

  beforeEach(function () {
    sessionEncrypt = sinon.stub().callsFake(async (plaintext: string) => `enc:${plaintext}`);
    sessionDestroy = sinon.spy();
    createEncryptionSession = sinon.stub().resolves({ encrypt: sessionEncrypt, destroy: sessionDestroy });
    decryptStub = sinon.stub().callsFake(async ({ input, password }: { input: string; password: string }) => {
      if (password !== OLD_PASSWORD) {
        throw new Error('incorrect password');
      }
      if (!input.startsWith('enc:')) {
        throw new Error('incorrect password');
      }
      return input.slice('enc:'.length);
    });
    send = sinon.stub().returns({ result: sinon.stub().resolves({ updates: [] }) });
    put = sinon.stub().returns({ send });
    url = sinon.stub().callsFake((path: string) => path);
    // BitGoBase and IBaseCoin are large surfaces; the tests only exercise these members.
    const bitgo = {
      decrypt: decryptStub,
      createEncryptionSession,
      encrypt: sinon.stub().resolves('new-envelope'),
      put,
      url,
      setRequestTracer: sinon.stub(),
    } as unknown as BitGoBase;
    const baseCoin = {
      url: sinon.stub().callsFake((path: string) => path),
      generateKeyPair: sinon.stub(),
    } as unknown as IBaseCoin;
    keychains = new Keychains(bitgo, baseCoin);
  });

  it('walks all pages, rotates every envelope-bearing key and persists with one batch PUT', async function () {
    const listStub = stubListPages([
      [key('root-ecdsa-user'), key('msig-child', { encryptedPrv: undefined })],
      [key('root-eddsa-user'), key('mpc-child-user')],
    ]);
    send.returns({ result: sinon.stub().resolves({ updates: [{ keyId: 'x', updated: true }] }) });

    const response = await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
    });

    // the walk is safe-scoped and paginated
    sinon.assert.calledWith(listStub.getCall(0), { limit: 500, prevId: undefined, safeId: SAFE_ID });
    sinon.assert.calledWith(listStub.getCall(1), { limit: 500, prevId: '1', safeId: SAFE_ID });

    // one shared session, one Argon2
    sinon.assert.calledOnce(createEncryptionSession);
    sinon.assert.calledWith(createEncryptionSession, NEW_PASSWORD, undefined);

    // keychains without an encryptedPrv are skipped; every rotation carries compare-and-swap
    const bodies = sentBodies();
    bodies.length.should.equal(1);
    bodies[0].updates.map((u) => u.keyId).should.deepEqual(['root-ecdsa-user', 'root-eddsa-user', 'mpc-child-user']);
    for (const update of bodies[0].updates) {
      update.encryptedPrv.should.equal(`enc:prv-${update.keyId}`);
      update.expectedOldEncryptedPrv.should.equal(`enc:prv-${update.keyId}`);
    }
    sinon.assert.calledOnce(put);
    sinon.assert.calledWith(url, '/key/bulk', 2);

    // the batch response is passed through
    response.updates.should.deepEqual([{ keyId: 'x', updated: true }]);

    // the SDK-owned session is destroyed afterwards
    sinon.assert.calledOnce(sessionDestroy);
  });

  it('skips a safe backup root whose encryptedPrv is redacted (WCN-3920), never touching reducedEncryptedPrv', async function () {
    // WCN-3920 redacts a safe backup root's encryptedPrv on every key read (only the keycard
    // claim route returns it), so rotation sees the backup with no envelope and must emit no
    // update for it — only for the user roots that do carry one. reducedEncryptedPrv is
    // client-only and never stored in WP; it is set here solely to prove rotation ignores it.
    const backupRoot = key('root-ecdsa-backup', {
      type: 'tss',
      encryptedPrv: undefined,
      reducedEncryptedPrv: 'enc:reduced-root-ecdsa-backup',
    });
    stubListPages([[key('root-ecdsa-user'), backupRoot, key('root-eddsa-user')]]);

    const response = await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
    });

    const bodies = sentBodies();
    bodies.length.should.equal(1);
    bodies[0].updates.map((u) => u.keyId).should.deepEqual(['root-ecdsa-user', 'root-eddsa-user']);
    response.updates.should.deepEqual([]);
    for (const call of decryptStub.getCalls()) {
      // sinon records untyped args; decrypt is only ever called with an { input, password } shape.
      const decryptParams = call.args[0] as { input: string };
      decryptParams.input.should.not.equal('enc:reduced-root-ecdsa-backup');
    }
  });

  it('fails fast on the first undecryptable envelope with zero writes', async function () {
    stubListPages([[key('good-1'), key('stale', { encryptedPrv: 'corrupt-envelope' }), key('good-2')]]);

    await keychains
      .updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, safeId: SAFE_ID })
      .should.be.rejectedWith(/stale/);

    sinon.assert.notCalled(put);
    sinon.assert.calledOnce(sessionDestroy);
  });

  it('rejects with IncorrectPasswordError naming the offending key', async function () {
    stubListPages([[key('stale', { encryptedPrv: 'corrupt-envelope' })]]);

    try {
      await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, safeId: SAFE_ID });
      throw new Error('expected updatePassword to reject');
    } catch (e) {
      (e as IncorrectPasswordError).name.should.equal('IncorrectPasswordError');
      (e as IncorrectPasswordError).message.should.match(/failed to decrypt keychain stale with the old passphrase/);
    }
  });

  it('rejects with IncorrectPasswordError when the old passphrase does not match', async function () {
    stubListPages([[key('root-1')]]);

    await keychains
      .updatePassword({ oldPassword: 'totally-wrong', newPassword: NEW_PASSWORD, safeId: SAFE_ID })
      .should.be.rejectedWith(IncorrectPasswordError);

    sinon.assert.notCalled(put);
  });

  it('re-encrypts through a caller-provided session without destroying it', async function () {
    stubListPages([[key('root-1')]]);
    const encryptedByCaller: string[] = [];
    let callerDestroyed = false;
    const callerSession: IEncryptionSession = {
      encrypt: async (plaintext: string) => {
        encryptedByCaller.push(plaintext);
        return 'caller-session-envelope';
      },
      decrypt: async () => '',
      destroy: () => {
        callerDestroyed = true;
      },
    };

    await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
      encryptionSession: callerSession,
    });

    sinon.assert.notCalled(createEncryptionSession);
    encryptedByCaller.should.deepEqual(['prv-root-1']);
    callerDestroyed.should.equal(false);
  });

  it('passes an explicit encryptionVersion to the session factory', async function () {
    stubListPages([[key('root-1')]]);

    await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
      encryptionVersion: 1,
    });

    sinon.assert.calledOnce(createEncryptionSession);
    sinon.assert.calledWith(createEncryptionSession, NEW_PASSWORD, 1);
  });

  it('chunks the batch past the server transaction budget and merges the responses', async function () {
    const page = Array.from({ length: 501 }, (_, i) => key(`key-${i}`));
    stubListPages([page]);
    send.callsFake((body: SentBulkBody) => ({
      result: sinon.stub().resolves({ updates: body.updates.map((u) => ({ keyId: u.keyId, updated: true })) }),
    }));

    const response = await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
    });

    sinon.assert.calledTwice(put);
    sentBodies()[0].updates.length.should.equal(500);
    sentBodies()[1].updates.length.should.equal(1);
    response.updates.length.should.equal(501);
  });

  it('propagates a mid-chunk failure after earlier chunks were sent and destroys the session', async function () {
    const page = Array.from({ length: 501 }, (_, i) => key(`key-${i}`));
    stubListPages([page]);
    let chunkIndex = 0;
    send.callsFake((body: SentBulkBody) => {
      chunkIndex += 1;
      if (chunkIndex === 2) {
        return { result: sinon.stub().rejects(new Error('boom')) };
      }
      return {
        result: sinon.stub().resolves({ updates: body.updates.map((u) => ({ keyId: u.keyId, updated: true })) }),
      };
    });

    await keychains
      .updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, safeId: SAFE_ID })
      .should.be.rejectedWith('boom');

    // the first chunk went out before the second failed; the SDK-owned session is destroyed
    sinon.assert.calledTwice(put);
    sentBodies()[0].updates.length.should.equal(500);
    sinon.assert.calledOnce(sessionDestroy);
  });

  it('rejects a chunk response missing the updates array', async function () {
    stubListPages([[key('root-1')]]);
    send.returns({ result: sinon.stub().resolves({ unexpected: true }) });

    await keychains
      .updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, safeId: SAFE_ID })
      .should.be.rejectedWith(/invalid key bulk update response/);

    sinon.assert.calledOnce(sessionDestroy);
  });

  it('rotates nothing and issues no PUT when the safe has no encrypted keys', async function () {
    stubListPages([[key('msig-child', { encryptedPrv: undefined }), key('placeholder', { encryptedPrv: undefined })]]);

    const response = await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
    });

    response.updates.should.deepEqual([]);
    sinon.assert.notCalled(put);
    sinon.assert.notCalled(createEncryptionSession);
  });

  it('rejects a non-string safeId', async function () {
    // deliberate: proves the runtime guard rejects a non-string safeId
    const unsafeId = 42 as unknown as string;

    await keychains
      .updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD, safeId: unsafeId })
      .should.be.rejectedWith('Expecting parameter string: safeId but found number');
  });

  it('keeps legacy mode write-free', async function () {
    // getEncryptionVersion re-parses the old envelope in the legacy path, so it must be JSON
    const legacyKey = key('user-key', { encryptedPrv: JSON.stringify({ v: 1 }) });
    decryptStub.callsFake(async () => 'prv-user-key');
    sinon.stub(keychains, 'list').resolves({ keys: [legacyKey], nextBatchPrevId: undefined });

    const changedKeys = await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    changedKeys.should.deepEqual({ 'pub-user-key': 'new-envelope' });
    sinon.assert.notCalled(put);
  });

  it('keeps skipping undecryptable keys in legacy mode', async function () {
    // getEncryptionVersion re-parses the old envelope in the legacy path, so it must be JSON
    const goodEnvelope = JSON.stringify({ v: 1, ct: 'prv-good' });
    decryptStub.callsFake(async ({ input }: { input: string; password: string }) => {
      if (input !== goodEnvelope) {
        throw new Error('private key is incorrect');
      }
      return 'prv-good';
    });
    sinon.stub(keychains, 'list').resolves({
      keys: [key('bad', { encryptedPrv: 'corrupt-envelope' }), key('good', { encryptedPrv: goodEnvelope })],
      nextBatchPrevId: undefined,
    });

    const changedKeys = await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    changedKeys.should.deepEqual({ 'pub-good': 'new-envelope' });
    sinon.assert.notCalled(put);
  });

  it('yields between listed records when yieldEvery is provided', async function () {
    stubListPages([[key('root-1'), key('root-2'), key('root-3')]]);

    const timeline: string[] = [];
    sessionEncrypt.callsFake(async (plaintext: string) => {
      timeline.push(`encrypt:${plaintext}`);
      if (timeline.length === 1) {
        // A zero-delay timer scheduled from the first re-encryption is enqueued before the
        // loop's own yield timer, so with a per-record boundary it must run before the second
        // record begins.
        setTimeout(() => timeline.push('macrotask'), 0);
      }
      return `enc:${plaintext}`;
    });

    await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
      yieldEvery: 1,
    });

    timeline.should.deepEqual(['encrypt:prv-root-1', 'macrotask', 'encrypt:prv-root-2', 'encrypt:prv-root-3']);
  });

  it('yields via MessageChannel in browser-like runtimes (worker simulation)', async function () {
    stubListPages([[key('root-1'), key('root-2'), key('root-3')]]);

    const timeline: string[] = [];
    sessionEncrypt.callsFake(async (plaintext: string) => {
      timeline.push(`encrypt:${plaintext}`);
      if (timeline.length === 1) {
        // The rotation must leave this timer runnable: a completed rotation plus a fired
        // timer proves the loop handed control back. Node delivers same-thread port
        // messages before timers (microtask-like), so strict per-record interleaving is
        // browser-only semantics and cannot be asserted in this runtime.
        setTimeout(() => timeline.push('macrotask'), 0);
      }
      return `enc:${plaintext}`;
    });

    // Browsers and dedicated workers expose a global MessageChannel but no
    // process.versions.node; simulate that runtime to exercise the helper's
    // MessageChannel branch. (Node 22+ also has a global MessageChannel, but the
    // helper must prefer setTimeout there: Node never clamps chained timers.)
    const { MessageChannel } = require('worker_threads');
    // process.versions is non-writable on the real process object, so simulate the
    // browser/worker runtime by swapping in a process shim without `versions`.
    // MessageChannel is an own configurable global on Node 22+, so save it and
    // restore by assignment in the finally — a delete would strip the built-in
    // from every later test in this mocha process.
    const realProcess = (globalThis as any).process;
    const realMessageChannel = (globalThis as any).MessageChannel;
    (globalThis as any).MessageChannel = MessageChannel;
    (globalThis as any).process = { ...realProcess, versions: undefined };
    try {
      await keychains.updatePassword({
        oldPassword: OLD_PASSWORD,
        newPassword: NEW_PASSWORD,
        safeId: SAFE_ID,
        yieldEvery: 1,
      });
      // Records must complete in order, but Node's same-thread port-message delivery
      // races timers nondeterministically, so the observer timer may or may not sit
      // between records; only assert it ran by the end of a flushed turn.
      timeline
        .filter((entry) => entry !== 'macrotask')
        .should.deepEqual(['encrypt:prv-root-1', 'encrypt:prv-root-2', 'encrypt:prv-root-3']);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      timeline.should.containEql('macrotask');
    } finally {
      (globalThis as any).MessageChannel = realMessageChannel;
      (globalThis as any).process = realProcess;
    }
  });

  it('counts missing-envelope records toward the yieldEvery boundary', async function () {
    stubListPages([[key('no-env', { encryptedPrv: undefined }), key('root-2'), key('root-3')]]);

    const timeline: string[] = [];
    sessionEncrypt.callsFake(async (plaintext: string) => {
      timeline.push(`encrypt:${plaintext}`);
      if (timeline.length === 1) {
        setTimeout(() => timeline.push('macrotask'), 0);
      }
      return `enc:${plaintext}`;
    });

    await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      safeId: SAFE_ID,
      // the missing-envelope record is record 1 and 'root-2' is record 2, so the boundary
      // fires after root-2 only if missing-envelope records are counted
      yieldEvery: 2,
    });

    timeline.should.deepEqual(['encrypt:prv-root-2', 'macrotask', 'encrypt:prv-root-3']);
  });

  it('rejects invalid yieldEvery values before touching any keychain', async function () {
    stubListPages([[key('root-1')]]);

    const invalidValues: unknown[] = [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1, '1'];
    for (const yieldEvery of invalidValues) {
      await keychains
        .updatePassword({
          oldPassword: OLD_PASSWORD,
          newPassword: NEW_PASSWORD,
          safeId: SAFE_ID,
          yieldEvery: yieldEvery as number,
        })
        .should.be.rejectedWith('yieldEvery must be a positive safe integer');
    }
    sinon.assert.notCalled(put);
  });
});

describe('Keychains.list safeId filter', function () {
  it('forwards safeId as a query parameter', async function () {
    const query = sinon.stub();
    const chain = { query, result: sinon.stub().resolves({ keys: [] }) };
    query.returns(chain);
    // BitGoBase and IBaseCoin are large surfaces; the tests only exercise these members.
    const get = sinon.stub().returns(chain);
    // BitGoBase and IBaseCoin are large surfaces; the tests only exercise these members.
    const bitgo = { get } as unknown as BitGoBase;
    const baseCoin = { url: sinon.stub().callsFake((path: string) => path) } as unknown as IBaseCoin;
    const listKeychains = new Keychains(bitgo, baseCoin);

    await listKeychains.list({ safeId: 'safe-123' });

    sinon.assert.calledWith(get, '/key');
    sinon.assert.calledWith(query, { safeId: 'safe-123' });
  });
});

describe('Keychains.list envelopeOnly', function () {
  function buildListKeychains() {
    const query = sinon.stub();
    const chain = { query, result: sinon.stub().resolves({ keys: [] }) };
    query.returns(chain);
    const get = sinon.stub().returns(chain);
    const bitgo = { get } as unknown as BitGoBase;
    const baseCoin = { url: sinon.stub().callsFake((path: string) => path) } as unknown as IBaseCoin;
    return { listKeychains: new Keychains(bitgo, baseCoin), query };
  }

  it('forwards envelopeOnly=true as a query parameter', async function () {
    const { listKeychains, query } = buildListKeychains();
    await listKeychains.list({ envelopeOnly: true });
    sinon.assert.calledWith(query, { envelopeOnly: 'true' });
  });

  it('omits the parameter when envelopeOnly is false or undefined', async function () {
    const { listKeychains, query } = buildListKeychains();
    await listKeychains.list({ envelopeOnly: false });
    sinon.assert.calledWith(query, {});
    await listKeychains.list({});
    sinon.assert.calledWith(query, {});
  });

  it('rejects a non-boolean envelopeOnly', async function () {
    const { listKeychains } = buildListKeychains();
    await listKeychains
      // @ts-expect-error exercising the runtime guard
      .list({ envelopeOnly: 'true' })
      .should.be.rejectedWith('invalid envelopeOnly argument, expecting boolean');
  });
});

describe('Keychains.updatePassword (legacy mode, slim walk)', function () {
  const OLD_PASSWORD = 'old-passphrase';
  const NEW_PASSWORD = 'new-passphrase';

  let keychains: Keychains;
  let decryptStub: sinon.SinonStub;

  // getEncryptionVersion re-parses the old envelope in the legacy path, so it must be JSON.
  function key(id: string, overrides: Partial<Keychain> = {}): Keychain {
    return {
      id,
      pub: `pub-${id}`,
      type: 'independent',
      encryptedPrv: JSON.stringify({ v: 1, iv: 'iv-' + id, ct: 'ct-' + id }),
      ...overrides,
    };
  }

  beforeEach(function () {
    decryptStub = sinon.stub().callsFake(async ({ password }: { input: string; password: string }) => {
      if (password !== OLD_PASSWORD) {
        throw new Error('incorrect password');
      }
      return 'plain-prv';
    });
    const bitgo = {
      decrypt: decryptStub,
      createEncryptionSession: sinon
        .stub()
        .resolves({ encrypt: sinon.stub().resolves('new-envelope'), destroy: sinon.stub() }),
      encrypt: sinon.stub().resolves('new-envelope'),
      setRequestTracer: sinon.stub(),
    } as unknown as BitGoBase;
    const baseCoin = { url: sinon.stub().callsFake((path: string) => path) } as unknown as IBaseCoin;
    keychains = new Keychains(bitgo, baseCoin);
  });

  it('opts the walk into the slim key list and rotates a slim response', async function () {
    // Slim shape: only the fields the rotation walk consumes.
    const slimKey = key('slim-1');
    const listStub = sinon.stub(keychains, 'list').callsFake(async (params: ListKeychainOptions = {}) => ({
      keys: params.prevId === undefined ? [slimKey] : [],
      nextBatchPrevId: params.prevId === undefined ? 'page-2' : undefined,
    }));

    const changedKeys = await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    changedKeys.should.deepEqual({ 'pub-slim-1': 'new-envelope' });
    sinon.assert.calledWithExactly(listStub.firstCall, { limit: 500, envelopeOnly: true });
    sinon.assert.calledWithExactly(listStub.secondCall, { limit: 500, envelopeOnly: true, prevId: 'page-2' });
  });

  it('starts the next page fetch before finishing the current page', async function () {
    // Page 2's fetch must be issued while page 1's re-encryption is still running.
    let listCalls = 0;
    let listCallsAtDecrypt = -1;
    sinon.stub(keychains, 'list').callsFake(async (params: ListKeychainOptions = {}) => {
      listCalls++;
      const keys = params.prevId === undefined ? [key('page1')] : [key('page2')];
      return { keys, nextBatchPrevId: params.prevId === undefined ? 'page-2' : undefined };
    });
    decryptStub.callsFake(async (args: { input: string; password: string }) => {
      if (args.input.includes('page1')) {
        listCallsAtDecrypt = listCalls;
      }
      if (args.password !== OLD_PASSWORD) {
        throw new Error('incorrect password');
      }
      return 'plain-prv';
    });

    await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    (listCallsAtDecrypt >= 2).should.be.true();
  });

  it('still rotates full (old-server) responses when the param is ignored', async function () {
    const fullKey = key('full-1', { commonKeychain: 'a'.repeat(64) });
    sinon.stub(keychains, 'list').resolves({ keys: [fullKey], nextBatchPrevId: undefined });

    const changedKeys = await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    changedKeys.should.deepEqual({ 'pub-full-1': 'new-envelope' });
  });

  it('keys slim responses by id for tss and ofc multi-user keys, by pub otherwise', async function () {
    const tssKey = key('tss-1', { type: 'tss' });
    const ofcKey = key('ofc-1', {
      coinSpecific: { ofc: { features: ['multi-user-key'] } },
    });
    const plainKey = key('plain-1');
    sinon.stub(keychains, 'list').resolves({ keys: [tssKey, ofcKey, plainKey], nextBatchPrevId: undefined });

    const changedKeys = await keychains.updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD });

    changedKeys.should.deepEqual({
      // tss and ofc multi-user keys are identified by id; plain keys by pub.
      'tss-1': 'new-envelope',
      'ofc-1': 'new-envelope',
      'pub-plain-1': 'new-envelope',
    });
  });

  it('still rejects with the fetch error when a later page fails', async function () {
    // The pipelined prefetch must not swallow fetch failures: the walk rejects
    // before processing any record of the failing page, after finishing page 1.
    sinon.stub(keychains, 'list').callsFake(async (params: ListKeychainOptions = {}) => {
      if (params.prevId === undefined) {
        return { keys: [key('page1')], nextBatchPrevId: 'page-2' };
      }
      throw new Error('page 2 fetch failed');
    });

    await keychains
      .updatePassword({ oldPassword: OLD_PASSWORD, newPassword: NEW_PASSWORD })
      .should.be.rejectedWith('page 2 fetch failed');
  });

  it('reports a slim key without an envelope as skipped, not an error', async function () {
    // S3-residency / listed-but-no-envelope records: the slim shape is exactly
    // { id, pub, type, source } with no encryptedPrv — the walk must report the
    // record skipped and leave it out of changedKeys, never throw.
    const noEnvelope: Keychain = { id: 'slim-no-env', pub: 'pub-slim-no-env', type: 'independent' };
    const events: { status: string; currentKeychainId?: string }[] = [];
    sinon.stub(keychains, 'list').resolves({ keys: [noEnvelope], nextBatchPrevId: undefined });

    const changedKeys = await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      progressCallback: (p) => events.push({ status: p.status, currentKeychainId: p.currentKeychainId }),
    });

    changedKeys.should.deepEqual({});
    events.should.deepEqual([{ status: 'skipped', currentKeychainId: 'pub-slim-no-env' }]);
  });

  it('yields between listed records when yieldEvery is provided', async function () {
    sinon.stub(keychains, 'list').resolves({ keys: [key('a'), key('b'), key('c')], nextBatchPrevId: undefined });

    const timeline: string[] = [];
    await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      yieldEvery: 1,
      progressCallback: (p) => {
        timeline.push(`progress:${p.currentKeychainId}`);
        if (timeline.length === 1) {
          // A zero-delay timer scheduled from the first progress callback is enqueued before
          // the loop's own yield timer, so with a per-record boundary it must run before the
          // second record begins.
          setTimeout(() => timeline.push('macrotask'), 0);
        }
      },
    });

    timeline.should.deepEqual(['progress:pub-a', 'macrotask', 'progress:pub-b', 'progress:pub-c']);
  });

  it('counts skipped missing-envelope records toward the yieldEvery boundary', async function () {
    const noEnvelope: Keychain = { id: 'slim-no-env', pub: 'pub-slim-no-env', type: 'independent' };
    sinon.stub(keychains, 'list').resolves({
      keys: [noEnvelope, key('a'), key('b')],
      nextBatchPrevId: undefined,
    });

    const timeline: string[] = [];
    await keychains.updatePassword({
      oldPassword: OLD_PASSWORD,
      newPassword: NEW_PASSWORD,
      // noEnvelope is record 1 and key('a') is record 2, so the boundary fires after 'a' only
      // if missing-envelope records are counted
      yieldEvery: 2,
      progressCallback: (p) => {
        timeline.push(`progress:${p.currentKeychainId}`);
        if (timeline.length === 1) {
          setTimeout(() => timeline.push('macrotask'), 0);
        }
      },
    });

    timeline.should.deepEqual(['progress:pub-slim-no-env', 'progress:pub-a', 'macrotask', 'progress:pub-b']);
  });

  it('rejects invalid yieldEvery values before touching any keychain', async function () {
    sinon.stub(keychains, 'list').resolves({ keys: [key('a')], nextBatchPrevId: undefined });

    const invalidValues: unknown[] = [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1, '1'];
    for (const yieldEvery of invalidValues) {
      await keychains
        .updatePassword({
          oldPassword: OLD_PASSWORD,
          newPassword: NEW_PASSWORD,
          yieldEvery: yieldEvery as number,
        })
        .should.be.rejectedWith('yieldEvery must be a positive safe integer');
    }
    sinon.assert.notCalled(decryptStub);
  });
});

describe('Keychains.getDecryptedRetrofitKeysWithPassword', function () {
  const WALLET_ID = 'wallet-id';
  const USER_ID = 'user-key-id';
  const BACKUP_ID = 'backup-key-id';
  const PASSPHRASE = 'passphrase';

  let keychains: Keychains;
  let get: sinon.SinonStub;
  let decrypt: sinon.SinonStub;
  let walletsGet: sinon.SinonStub;

  function key(id: string, source: Keychain['source'], overrides: Partial<Keychain> = {}): Keychain {
    return { id, type: 'tss', source, encryptedPrv: `enc:prv-${id}`, ...overrides };
  }

  beforeEach(function () {
    decrypt = sinon
      .stub()
      .callsFake(async ({ input }: { input: string; password: string }) => input.slice('enc:'.length));
    const bitgo = { decrypt, setRequestTracer: sinon.stub() } as unknown as BitGoBase;
    walletsGet = sinon.stub().resolves({ keyIds: () => [USER_ID, BACKUP_ID, 'bitgo-key-id'] });
    const baseCoin = { url: sinon.stub(), wallets: () => ({ get: walletsGet }) } as unknown as IBaseCoin;
    keychains = new Keychains(bitgo, baseCoin);
    get = sinon.stub(keychains, 'get');
    get.callsFake(async (params: { id: string }) => {
      if (params.id === USER_ID) {
        return key(USER_ID, 'user');
      }
      if (params.id === BACKUP_ID) {
        return key(BACKUP_ID, 'backup');
      }
      throw new Error(`unexpected keychain id ${params.id}`);
    });
  });

  it('fetches both keychains by id and returns the decrypted retrofit payload', async function () {
    const payload = await keychains.getDecryptedRetrofitKeysWithPassword({
      walletId: WALLET_ID,
      userKeychainId: USER_ID,
      backupKeychainId: BACKUP_ID,
      passphrase: PASSPHRASE,
    });

    payload.should.deepEqual({
      walletId: WALLET_ID,
      decryptedUserKey: `prv-${USER_ID}`,
      decryptedBackupKey: `prv-${BACKUP_ID}`,
    });
    sinon.assert.calledTwice(get);
    get
      .getCalls()
      .map((call) => call.args[0].id)
      .should.deepEqual([USER_ID, BACKUP_ID]);
  });

  it('rejects a keychain id that is not a key of the wallet, before fetching keychains', async function () {
    await keychains
      .getDecryptedRetrofitKeysWithPassword({
        walletId: WALLET_ID,
        userKeychainId: 'foreign-key-id',
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
      })
      .should.be.rejectedWith('user keychain foreign-key-id is not a key of wallet wallet-id');

    sinon.assert.calledOnce(walletsGet);
    walletsGet.firstCall.args[0].id.should.equal(WALLET_ID);
    sinon.assert.notCalled(get);
  });

  it('rejects a keychain without a server-stored envelope with a keycard hint', async function () {
    get.callsFake(async (params: { id: string }) =>
      params.id === USER_ID ? key(USER_ID, 'user') : key(BACKUP_ID, 'backup', { encryptedPrv: undefined })
    );

    try {
      await keychains.getDecryptedRetrofitKeysWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
      });
      throw new Error('expected getDecryptedRetrofitKeysWithPassword to reject');
    } catch (e) {
      (e instanceof MissingEncryptedKeychainError).should.equal(true);
      (e as MissingEncryptedKeychainError).message.should.match(/keycard/);
    }
  });

  it('rethrows a decrypt failure as IncorrectPasswordError with the underlying error as cause', async function () {
    // bitgo.decrypt normalizes a wrong-passphrase auth failure to this exact message
    const decryptError = new Error('incorrect password');
    decrypt.rejects(decryptError);

    try {
      await keychains.getDecryptedRetrofitKeysWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: 'wrong-passphrase',
      });
      throw new Error('expected getDecryptedRetrofitKeysWithPassword to reject');
    } catch (e) {
      (e as IncorrectPasswordError).name.should.equal('IncorrectPasswordError');
      ((e as IncorrectPasswordError).cause as Error).should.equal(decryptError);
    }
  });

  it('propagates a corrupt envelope as a data error, not IncorrectPasswordError', async function () {
    decrypt.rejects(new Error('decrypt: ciphertext is not valid JSON'));

    try {
      await keychains.getDecryptedRetrofitKeysWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
      });
      throw new Error('expected getDecryptedRetrofitKeysWithPassword to reject');
    } catch (e) {
      (e instanceof IncorrectPasswordError).should.equal(false);
      (e as Error).message.should.equal(
        `failed to decrypt user keychain ${USER_ID}: decrypt: ciphertext is not valid JSON`
      );
    }
  });

  it('rejects a swapped id pair when the server labels contradict the request', async function () {
    get.callsFake(async (params: { id: string }) =>
      params.id === USER_ID ? key(USER_ID, 'backup') : key(BACKUP_ID, 'backup')
    );

    await keychains
      .getDecryptedRetrofitKeysWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
      })
      .should.be.rejectedWith(`expected keychain ${USER_ID} to be the user keychain`);
  });

  it('propagates the fetch failure for a nonexistent keychain id instead of wrapping it', async function () {
    const notFound = new Error('keychain not found');
    get.rejects(notFound);

    await keychains
      .getDecryptedRetrofitKeysWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
      })
      .should.be.rejectedWith(notFound);
  });
});

describe('Keychains.retrofitMpcWithPassword', function () {
  const WALLET_ID = 'wallet-id';
  const USER_ID = 'user-key-id';
  const BACKUP_ID = 'backup-key-id';
  const PASSPHRASE = 'passphrase';
  const NEW_PASSPHRASE = 'new-passphrase';
  const OTP = 'otp-code';
  const ENTERPRISE = 'enterprise-id';

  let keychains: Keychains;
  let get: sinon.SinonStub;
  let decrypt: sinon.SinonStub;
  let post: sinon.SinonStub;
  let send: sinon.SinonStub;
  let createMpc: sinon.SinonStub;
  let walletsGet: sinon.SinonStub;
  const TRIPLET = {
    userKeychain: { id: 'new-user', type: 'tss' as const },
    backupKeychain: { id: 'new-backup', type: 'tss' as const },
    bitgoKeychain: { id: 'new-bitgo', type: 'tss' as const },
  };

  beforeEach(function () {
    decrypt = sinon
      .stub()
      .callsFake(async ({ input }: { input: string; password: string }) => input.slice('enc:'.length));
    send = sinon.stub().returns({ result: sinon.stub().resolves({}) });
    post = sinon.stub().returns({ send });
    const bitgo = {
      decrypt,
      post,
      microservicesUrl: sinon.stub().callsFake((path: string) => path),
      setRequestTracer: sinon.stub(),
    } as unknown as BitGoBase;
    walletsGet = sinon.stub().resolves({ keyIds: () => [USER_ID, BACKUP_ID, 'bitgo-key-id'] });
    const baseCoin = { url: sinon.stub(), wallets: () => ({ get: walletsGet }) } as unknown as IBaseCoin;
    keychains = new Keychains(bitgo, baseCoin);
    get = sinon.stub(keychains, 'get');
    get.callsFake(async (params: { id: string }) => ({
      id: params.id,
      type: 'tss' as const,
      source: params.id === USER_ID ? ('user' as const) : ('backup' as const),
      encryptedPrv: `enc:prv-${params.id}`,
    }));
    createMpc = sinon.stub(keychains, 'createMpc').resolves(TRIPLET);
  });

  it('decrypts the stored keys, then unlocks with the OTP, then runs the ceremony', async function () {
    const result = await keychains.retrofitMpcWithPassword({
      walletId: WALLET_ID,
      userKeychainId: USER_ID,
      backupKeychainId: BACKUP_ID,
      passphrase: PASSPHRASE,
      newPassphrase: NEW_PASSPHRASE,
      otp: OTP,
      enterprise: ENTERPRISE,
    });

    result.should.equal(TRIPLET);
    // unlock only — the pre-decrypted payload replaces the passcoderecovery steps
    sinon.assert.calledOnce(post);
    sinon.assert.calledWith(post, '/api/v1/user/unlock');
    sinon.assert.calledOnce(send);
    send.firstCall.args[0].should.deepEqual({ otp: OTP });
    sinon.assert.calledOnce(createMpc);
    sinon.assert.calledWith(createMpc, {
      walletId: WALLET_ID,
      multisigType: 'tss',
      passphrase: NEW_PASSPHRASE,
      otp: OTP,
      enterprise: ENTERPRISE,
      encryptionVersion: undefined,
      webauthnInfo: undefined,
      originalPasscodeEncryptionCode: undefined,
      retrofit: {
        walletId: WALLET_ID,
        decryptedUserKey: `prv-${USER_ID}`,
        decryptedBackupKey: `prv-${BACKUP_ID}`,
      },
    });
    sinon.assert.callOrder(walletsGet, get, decrypt, send, createMpc);
  });

  it('fails fast on a wrong password without consuming the OTP or starting the ceremony', async function () {
    decrypt.rejects(new Error('incorrect password'));

    await keychains
      .retrofitMpcWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: 'wrong-passphrase',
        newPassphrase: NEW_PASSPHRASE,
        otp: OTP,
        enterprise: ENTERPRISE,
      })
      .should.be.rejectedWith(IncorrectPasswordError);

    sinon.assert.notCalled(post);
    sinon.assert.notCalled(createMpc);
  });

  it('rejects a missing otp before any request is made', async function () {
    await keychains
      .retrofitMpcWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
        newPassphrase: NEW_PASSPHRASE,
        otp: undefined as unknown as string,
        enterprise: ENTERPRISE,
      })
      .should.be.rejectedWith('Missing parameter: otp');

    sinon.assert.notCalled(get);
    sinon.assert.notCalled(post);
    sinon.assert.notCalled(createMpc);
  });

  it('rejects a missing new password before any request is made', async function () {
    await keychains
      .retrofitMpcWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
        newPassphrase: undefined as unknown as string,
        otp: OTP,
        enterprise: ENTERPRISE,
      })
      .should.be.rejectedWith('Missing parameter: newPassphrase');

    sinon.assert.notCalled(get);
    sinon.assert.notCalled(post);
    sinon.assert.notCalled(createMpc);
  });

  it('surfaces a wrong-OTP unlock rejection after the fetch, before the ceremony', async function () {
    // the server answers a missing or incorrect code with a 401 needsOTP error
    const wrongOtp = new Error('incorrect otp');
    send.returns({ result: sinon.stub().rejects(wrongOtp) });

    await keychains
      .retrofitMpcWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
        newPassphrase: NEW_PASSPHRASE,
        otp: '0000000',
        enterprise: ENTERPRISE,
      })
      .should.be.rejectedWith(wrongOtp);

    sinon.assert.calledOnce(post);
    sinon.assert.calledTwice(get);
    sinon.assert.notCalled(createMpc);
  });

  it('propagates a nonexistent keychain id without starting the ceremony', async function () {
    get.rejects(new Error('keychain not found'));

    await keychains
      .retrofitMpcWithPassword({
        walletId: WALLET_ID,
        userKeychainId: USER_ID,
        backupKeychainId: BACKUP_ID,
        passphrase: PASSPHRASE,
        newPassphrase: NEW_PASSPHRASE,
        otp: OTP,
        enterprise: ENTERPRISE,
      })
      .should.be.rejectedWith('keychain not found');

    sinon.assert.notCalled(post);
    sinon.assert.notCalled(createMpc);
  });
});

describe('Keychains.recreateMpc', function () {
  const WALLET_ID = 'wallet-id';
  const OTP = 'otp-code';
  const ENTERPRISE = 'enterprise-id';
  const PASSCODE_ENCRYPTION_CODE = 'pec';
  const OLD_WALLET_PASSPHRASE = 'old-wallet-passphrase';

  let keychains: Keychains;
  let decrypt: sinon.SinonStub;
  let post: sinon.SinonStub;
  let send: sinon.SinonStub;
  let createMpc: sinon.SinonStub;
  const TRIPLET = {
    userKeychain: { id: 'new-user', type: 'tss' as const },
    backupKeychain: { id: 'new-backup', type: 'tss' as const },
    bitgoKeychain: { id: 'new-bitgo', type: 'tss' as const },
  };

  beforeEach(function () {
    decrypt = sinon.stub().callsFake(async ({ input, password }: { input: string; password: string }) => {
      if (password === PASSCODE_ENCRYPTION_CODE) {
        return OLD_WALLET_PASSPHRASE;
      }
      if (password === OLD_WALLET_PASSPHRASE) {
        return `prv:${input}`;
      }
      throw new Error('incorrect password');
    });
    send = sinon.stub().returns({ result: sinon.stub().resolves({}) });
    const recoveryResult = sinon
      .stub()
      .resolves({ recoveryInfo: { passcodeEncryptionCode: PASSCODE_ENCRYPTION_CODE } });
    post = sinon.stub().callsFake((url: string) => (url.includes('unlock') ? { send } : { result: recoveryResult }));
    const bitgo = {
      decrypt,
      post,
      microservicesUrl: sinon.stub().callsFake((path: string) => path),
      setRequestTracer: sinon.stub(),
    } as unknown as BitGoBase;
    const baseCoin = { url: sinon.stub() } as unknown as IBaseCoin;
    keychains = new Keychains(bitgo, baseCoin);
    createMpc = sinon.stub(keychains, 'createMpc').resolves(TRIPLET);
  });

  it('seeds the ceremony from a retrofit payload with no unlock, passcoderecovery or keycard decrypts', async function () {
    const result = await keychains.recreateMpc({
      walletId: WALLET_ID,
      passphrase: 'new-passphrase',
      otp: OTP,
      enterprise: ENTERPRISE,
      retrofit: {
        walletId: WALLET_ID,
        decryptedUserKey: 'user-prv',
        decryptedBackupKey: 'backup-prv',
      },
    });

    result.should.equal(TRIPLET);
    // the payload caller owns the unlock; no passcoderecovery or keycard decrypts run
    sinon.assert.notCalled(post);
    sinon.assert.notCalled(decrypt);
    sinon.assert.calledOnce(createMpc);
    sinon.assert.calledWith(createMpc, {
      walletId: WALLET_ID,
      passphrase: 'new-passphrase',
      otp: OTP,
      enterprise: ENTERPRISE,
      retrofit: {
        walletId: WALLET_ID,
        decryptedUserKey: 'user-prv',
        decryptedBackupKey: 'backup-prv',
      },
      multisigType: 'tss',
    });
  });

  it('derives the retrofit payload from keycard material via passcoderecovery', async function () {
    const encryptedMaterial = {
      encryptedUserKey: 'enc:user-box',
      encryptedBackupKey: 'enc:backup-box',
      encryptedWalletPassphrase: 'enc:wallet-passphrase-box',
    };

    await keychains.recreateMpc({
      coin: 'tbtc',
      walletId: WALLET_ID,
      passphrase: 'new-passphrase',
      otp: OTP,
      enterprise: ENTERPRISE,
      encryptedMaterial,
    });

    sinon.assert.calledTwice(post);
    sinon.assert.calledWith(post, `/api/v2/tbtc/wallet/${WALLET_ID}/passcoderecovery`);
    sinon.assert.calledOnce(createMpc);
    sinon.assert.calledWith(createMpc, {
      coin: 'tbtc',
      walletId: WALLET_ID,
      passphrase: 'new-passphrase',
      otp: OTP,
      enterprise: ENTERPRISE,
      encryptedMaterial,
      multisigType: 'tss',
      retrofit: {
        decryptedUserKey: 'prv:enc:user-box',
        decryptedBackupKey: 'prv:enc:backup-box',
        walletId: WALLET_ID,
      },
    });
  });

  it('rejects a retrofit payload whose walletId does not match, before unlocking', async function () {
    await keychains
      .recreateMpc({
        walletId: WALLET_ID,
        passphrase: 'new-passphrase',
        otp: OTP,
        enterprise: ENTERPRISE,
        retrofit: {
          walletId: 'other-wallet',
          decryptedUserKey: 'user-prv',
          decryptedBackupKey: 'backup-prv',
        },
      })
      .should.be.rejectedWith('retrofit payload walletId must match the walletId parameter');

    sinon.assert.notCalled(post);
    sinon.assert.notCalled(createMpc);
  });

  it('rejects empty key material in a retrofit payload before unlocking', async function () {
    await keychains
      .recreateMpc({
        walletId: WALLET_ID,
        passphrase: 'new-passphrase',
        otp: OTP,
        enterprise: ENTERPRISE,
        retrofit: {
          walletId: WALLET_ID,
          decryptedUserKey: '',
          decryptedBackupKey: 'backup-prv',
        },
      })
      .should.be.rejectedWith('missing required param decryptedUserKey');

    sinon.assert.notCalled(post);
    sinon.assert.notCalled(createMpc);
  });
});

describe('Keychains.createMpc retrofit guard', function () {
  it('rejects a retrofit payload when the TSS settings select the MPCv1 ceremony', async function () {
    const result = sinon.stub().resolves({ coinSettings: {} });
    const query = sinon.stub().returns({ result });
    const get = sinon.stub().returns({ query });
    const bitgo = {
      get,
      microservicesUrl: sinon.stub().callsFake((path: string) => path),
    } as unknown as BitGoBase;
    const baseCoin = { getFamily: () => 'eddsa' } as unknown as IBaseCoin;
    const keychains = new Keychains(bitgo, baseCoin);

    await keychains
      .createMpc({
        multisigType: 'tss',
        retrofit: {
          walletId: 'wallet-id',
          decryptedUserKey: 'user-prv',
          decryptedBackupKey: 'backup-prv',
        },
      })
      .should.be.rejectedWith('retrofit requires the MPCv2 ceremony (enterprise TSS settings did not select MPCv2)');

    // fires before any ceremony selection — only the settings fetch happened
    sinon.assert.calledOnce(get);
  });
});
