import * as assert from 'assert';
import { BitGoAPI } from '../../src/bitgoAPI';
import { ProxyAgent } from 'proxy-agent';
import * as should from 'should';
import * as sinon from 'sinon';
import nock from 'nock';
import type { IHmacAuthStrategy } from '@bitgo/sdk-hmac';
import type { IEncryptionSession } from '@bitgo/sdk-core';
import type { PasswordRotationProgress } from '../../src/types';

describe('Constructor', function () {
  describe('cookiesPropagationEnabled argument', function () {
    it('cookiesPropagationEnabled is enabled explicitly', function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        cookiesPropagationEnabled: true,
      });

      bitgo.should.have.property('cookiesPropagationEnabled');
      bitgo.cookiesPropagationEnabled.should.equal(true);
    });

    it('cookiesPropagationEnabled is disabled explicitly', function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        cookiesPropagationEnabled: false,
      });

      bitgo.should.have.property('cookiesPropagationEnabled');
      bitgo.cookiesPropagationEnabled.should.equal(false);
    });

    it('cookiesPropagationEnabled is disabled by default', function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
      });

      bitgo.should.have.property('cookiesPropagationEnabled');
      bitgo.cookiesPropagationEnabled.should.equal(false);
    });
  });

  describe('upgradeEncryptionOnSign argument', function () {
    it('is off by default', function () {
      const bitgo = new BitGoAPI({ env: 'custom', customRootURI: 'https://app.example.local' });
      bitgo.isUpgradeEncryptionOnSignEnabled().should.equal(false);
    });

    it('is on when set to true', function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        upgradeEncryptionOnSign: true,
      });
      bitgo.isUpgradeEncryptionOnSignEnabled().should.equal(true);
    });

    it('is off when set to false', function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        upgradeEncryptionOnSign: false,
      });
      bitgo.isUpgradeEncryptionOnSignEnabled().should.equal(false);
    });
  });

  describe('requestIdPrefix argument', function () {
    afterEach(function () {
      nock.cleanAll();
    });

    it('should prepend requestIdPrefix to Request-ID header when set', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        requestIdPrefix: 'test-prefix-',
      });

      const scope = nock('https://app.example.local')
        .get('/api/v1/ping')
        .matchHeader('Request-ID', /^test-prefix-/)
        .reply(200, { status: 'ok' });

      await bitgo.ping({
        reqId: {
          toString: () => '12345',
          inc: () => {
            /* mock */
          },
        } as any,
      });

      scope.isDone().should.be.true();
    });

    it('should not modify Request-ID header when requestIdPrefix is not set', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
      });

      const scope = nock('https://app.example.local')
        .get('/api/v1/ping')
        .matchHeader('Request-ID', /^12345$/)
        .reply(200, { status: 'ok' });

      await bitgo.ping({
        reqId: {
          toString: () => '12345',
          inc: () => {
            /* mock */
          },
        } as any,
      });

      scope.isDone().should.be.true();
    });

    it('should correctly format Request-ID with prefix and numeric sequence', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        requestIdPrefix: 'myapp-v1-',
      });

      const scope = nock('https://app.example.local')
        .get('/api/v1/ping')
        .matchHeader('Request-ID', 'myapp-v1-trace-123')
        .reply(200, { status: 'ok' });

      await bitgo.ping({
        reqId: {
          toString: () => 'trace-123',
          inc: () => {
            /* mock */
          },
        } as any,
      });

      scope.isDone().should.be.true();
    });

    it('should work with empty string prefix', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        requestIdPrefix: '',
      });

      const scope = nock('https://app.example.local')
        .get('/api/v1/ping')
        .matchHeader('Request-ID', 'abc-123')
        .reply(200, { status: 'ok' });

      await bitgo.ping({
        reqId: {
          toString: () => 'abc-123',
          inc: () => {
            /* mock */
          },
        } as any,
      });

      scope.isDone().should.be.true();
    });
  });
  describe('http proxy agent', function () {
    it('http proxy agent shall be created when proxy(customProxyagent) is set', function () {
      const customProxyAgent = new ProxyAgent({
        getProxyForUrl: () => 'http://localhost:3000',
      });
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        customProxyAgent,
      });

      bitgo.should.have.property('_customProxyAgent', customProxyAgent);
    });

    it('bitgo api is still initiated when proxy(customProxyAgent) is not set', function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
      });

      bitgo.should.have.property('_customProxyAgent', undefined);
    });
  });

  describe('verifyAddress', function () {
    it('should successfully verify a base58 address', function () {
      const bitgo = new BitGoAPI({
        env: 'test',
      });

      bitgo.verifyAddress({ address: '2N6paT2TU4N1XpaZjJiApWJXoeyrL3UWpkZ' }).should.be.true();
    });

    it('should successfully verify a bech32 address', function () {
      const bitgo = new BitGoAPI({
        env: 'test',
      });

      bitgo
        .verifyAddress({ address: 'tb1qguzyk4w6kaqtpsczs5aj0w8r7598jq36egm8e98wqph3rwmex68seslgsg' })
        .should.be.true();
    });
  });

  describe('url', function () {
    it('should return the correct URL for version 1', function () {
      const bitgo = new BitGoAPI({
        env: 'test',
        customRootURI: 'https://test.bitgo.com',
      });
      const path = '/test-path';
      const expectedUrl = 'https://test.bitgo.com/api/v1/test-path';
      const result = bitgo.url(path, 1);
      result.should.equal(expectedUrl);
    });

    it('should return the correct URL for version 2', function () {
      const bitgo = new BitGoAPI({
        env: 'test',
        customRootURI: 'https://test.bitgo.com',
      });
      const path = '/test-path';
      const expectedUrl = 'https://test.bitgo.com/api/v2/test-path';
      const result = bitgo.url(path, 2);
      result.should.equal(expectedUrl);
    });

    it('should return the correct URL for version 3', function () {
      const bitgo = new BitGoAPI({
        env: 'test',
        customRootURI: 'https://test.bitgo.com',
      });
      const path = '/test-path';
      const expectedUrl = 'https://test.bitgo.com/api/v3/test-path';
      const result = bitgo.url(path, 3);
      result.should.equal(expectedUrl);
    });

    it('should default to version 1 if no version is provided', function () {
      const bitgo = new BitGoAPI({
        env: 'test',
        customRootURI: 'https://test.bitgo.com',
      });
      const path = '/test-path';
      const expectedUrl = 'https://test.bitgo.com/api/v1/test-path';
      const result = bitgo.url(path);
      result.should.equal(expectedUrl);
    });
  });

  describe('decryptKeys', function () {
    let bitgo: BitGoAPI;

    beforeEach(function () {
      bitgo = new BitGoAPI({ env: 'test' });
    });

    afterEach(function () {
      sinon.restore();
    });

    it('should throw if no params are provided', async function () {
      // @ts-expect-error - intentionally calling with no params for test
      await bitgo.decryptKeys().should.be.rejectedWith('Missing parameter: walletIdEncryptedKeyPairs');
    });

    it('should throw if walletIdEncryptedKeyPairs is missing', async function () {
      await bitgo
        // @ts-expect-error - intentionally missing required param
        .decryptKeys({ password: 'password123' })
        .should.be.rejectedWith('Missing parameter: walletIdEncryptedKeyPairs');
    });

    it('should throw if password is missing', async function () {
      // @ts-expect-error - intentionally missing required param
      await bitgo.decryptKeys({ walletIdEncryptedKeyPairs: [] }).should.be.rejectedWith('Missing parameter: password');
    });

    it('should throw if walletIdEncryptedKeyPairs is not an array', async function () {
      await bitgo
        // @ts-expect-error - intentionally providing wrong type
        .decryptKeys({ walletIdEncryptedKeyPairs: 'not an array', password: 'password123' })
        .should.be.rejectedWith('walletIdEncryptedKeyPairs must be an array');
    });

    it('should return empty array for empty walletIdEncryptedKeyPairs', async function () {
      const result = await bitgo.decryptKeys({ walletIdEncryptedKeyPairs: [], password: 'password123' });
      result.should.be.an.Array();
      result.should.be.empty();
    });

    it('should throw if any walletId is missing or not a string', async function () {
      await bitgo
        .decryptKeys({
          walletIdEncryptedKeyPairs: [
            // @ts-expect-error - intentionally missing walletId
            { encryptedPrv: 'encrypted-data' },
          ],
          password: 'password123',
        })
        .should.be.rejectedWith('each key pair must have a string walletId');

      await bitgo
        .decryptKeys({
          walletIdEncryptedKeyPairs: [
            // @ts-expect-error - intentionally providing wrong type
            { walletId: 123, encryptedPrv: 'encrypted-data' },
          ],
          password: 'password123',
        })
        .should.be.rejectedWith('each key pair must have a string walletId');
    });

    it('should throw if any encryptedPrv is missing or not a string', async function () {
      await bitgo
        .decryptKeys({
          walletIdEncryptedKeyPairs: [
            // @ts-expect-error - intentionally missing encryptedPrv
            { walletId: 'wallet-id-1' },
          ],
          password: 'password123',
        })
        .should.be.rejectedWith('each key pair must have a string encryptedPrv');

      await bitgo
        .decryptKeys({
          walletIdEncryptedKeyPairs: [
            // @ts-expect-error - intentionally providing wrong type
            { walletId: 'wallet-id-1', encryptedPrv: 123 },
          ],
          password: 'password123',
        })
        .should.be.rejectedWith('each key pair must have a string encryptedPrv');
    });
  });

  describe('decryptKeys', function () {
    let bitgo: BitGoAPI;

    beforeEach(function () {
      bitgo = new BitGoAPI({ env: 'test' });
    });

    afterEach(function () {
      sinon.restore();
    });

    it('should return walletIds of keys that failed to decrypt', async function () {
      const decryptAsyncStub = sinon.stub(bitgo, 'decrypt');
      decryptAsyncStub.onFirstCall().resolves('decrypted-key-1');
      decryptAsyncStub.onSecondCall().rejects(new Error('decryption failed'));

      const result = await bitgo.decryptKeys({
        walletIdEncryptedKeyPairs: [
          { walletId: 'wallet-id-1', encryptedPrv: 'encrypted-data-1' },
          { walletId: 'wallet-id-2', encryptedPrv: 'encrypted-data-2' },
        ],
        password: 'password123',
      });

      result.should.be.an.Array();
      result.should.have.length(1);
      result[0].should.equal('wallet-id-2');
    });

    it('should correctly process multiple wallet keys', async function () {
      const decryptAsyncStub = sinon.stub(bitgo, 'decrypt');
      decryptAsyncStub
        .withArgs({ input: 'encrypted-data-2', password: 'password123' })
        .rejects(new Error('decryption failed'));
      decryptAsyncStub
        .withArgs({ input: 'encrypted-data-4', password: 'password123' })
        .rejects(new Error('decryption failed'));
      decryptAsyncStub.resolves('success');

      const result = await bitgo.decryptKeys({
        walletIdEncryptedKeyPairs: [
          { walletId: 'wallet-id-1', encryptedPrv: 'encrypted-data-1' },
          { walletId: 'wallet-id-2', encryptedPrv: 'encrypted-data-2' },
          { walletId: 'wallet-id-3', encryptedPrv: 'encrypted-data-3' },
          { walletId: 'wallet-id-4', encryptedPrv: 'encrypted-data-4' },
        ],
        password: 'password123',
      });

      decryptAsyncStub.callCount.should.equal(4);
      result.should.be.an.Array();
      result.should.have.length(2);
      result.should.containDeep(['wallet-id-2', 'wallet-id-4']);
    });
  });

  describe('User-Agent header based on environment', function () {
    afterEach(function () {
      nock.cleanAll();
      sinon.restore();
    });

    it('should set User-Agent header when running in Node.js (no XMLHttpRequest)', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        userAgent: 'TestAgent/1.0',
      });

      // Ensure we're in a Node.js environment by verifying XMLHttpRequest is undefined
      (typeof XMLHttpRequest).should.equal('undefined');

      const scope = nock('https://app.example.local')
        .get('/api/v1/ping')
        .matchHeader('User-Agent', 'TestAgent/1.0')
        .reply(200, { status: 'ok' });

      await bitgo.ping({
        reqId: {
          toString: () => 'test-123',
          inc: () => {
            /* mock */
          },
        } as any,
      });

      scope.isDone().should.be.true();
    });

    it('should not set User-Agent header when running in browser (window and XMLHttpRequest available)', async function () {
      // Mock the browser globals: window and XMLHttpRequest
      const windowStub = { location: 'mock' };
      (global as any).window = windowStub;
      (global as any).XMLHttpRequest = class MockXMLHttpRequest {};

      try {
        const bitgo = new BitGoAPI({
          env: 'custom',
          customRootURI: 'https://app.example.local',
          userAgent: 'TestAgent/1.0',
        });

        const scope = nock('https://app.example.local')
          .get('/api/v1/ping')
          .reply(function () {
            // Verify User-Agent header is NOT set to our custom value
            const userAgent = this.req.headers['user-agent'];
            if (userAgent && userAgent.includes('TestAgent/1.0')) {
              throw new Error('User-Agent should not be set in browser environment');
            }
            return [200, { status: 'ok' }];
          });

        await bitgo.ping({
          reqId: {
            toString: () => 'test-123',
            inc: () => {
              /* mock */
            },
          } as any,
        });

        scope.isDone().should.be.true();
      } finally {
        // Clean up the global browser mocks
        delete (global as any).window;
        delete (global as any).XMLHttpRequest;
      }
    });

    it('should not set User-Agent header in a dedicated worker runtime (no window, no process.versions.node, XMLHttpRequest available)', async function () {
      // Dedicated workers expose XMLHttpRequest but neither `window` nor a Node runtime.
      // Detection must key on process.versions.node: workers bundle a process shim without
      // `versions`, so they must never attempt to set User-Agent even with XHR available.
      (typeof window).should.equal('undefined');
      (global as any).XMLHttpRequest = class MockXMLHttpRequest {};
      // process.versions is non-writable on the real process object, so simulate the
      // worker runtime by swapping in a process shim without `versions`.
      const realProcess = (globalThis as any).process;
      (globalThis as any).process = { ...realProcess, versions: undefined };

      try {
        const bitgo = new BitGoAPI({
          env: 'custom',
          customRootURI: 'https://app.example.local',
          userAgent: 'TestAgent/1.0',
        });

        const scope = nock('https://app.example.local')
          .get('/api/v1/ping')
          .reply(function () {
            // Verify User-Agent header is NOT set to our custom value
            const userAgent = this.req.headers['user-agent'];
            if (userAgent && userAgent.includes('TestAgent/1.0')) {
              throw new Error('User-Agent should not be set in a dedicated worker');
            }
            return [200, { status: 'ok' }];
          });

        await bitgo.ping({
          reqId: {
            toString: () => 'test-123',
            inc: () => {
              /* mock */
            },
          } as any,
        });

        scope.isDone().should.be.true();
      } finally {
        delete (global as any).XMLHttpRequest;
        (globalThis as any).process = realProcess;
      }
    });

    it('should still set User-Agent in Node when an XHR polyfill is installed globally', async function () {
      // Regression: xhr2/jsdom-style shims define global XMLHttpRequest in Node, but the
      // request still goes out over the Node http stack, so the SDK User-Agent must be sent.
      (typeof window).should.equal('undefined');
      (global as any).XMLHttpRequest = class MockXMLHttpRequest {};

      try {
        const bitgo = new BitGoAPI({
          env: 'custom',
          customRootURI: 'https://app.example.local',
          userAgent: 'TestAgent/1.0',
        });

        const scope = nock('https://app.example.local')
          .get('/api/v1/ping')
          .matchHeader('User-Agent', 'TestAgent/1.0')
          .reply(200, { status: 'ok' });

        await bitgo.ping({
          reqId: {
            toString: () => 'test-123',
            inc: () => {
              /* mock */
            },
          } as any,
        });

        scope.isDone().should.be.true();
      } finally {
        delete (global as any).XMLHttpRequest;
      }
    });
  });

  describe('hmacAuthStrategy token lifecycle', function () {
    const ROOT = 'https://app.example.local';

    // Builds a mock strategy whose setToken / clearToken are sinon stubs.
    function makeStrategy(overrides: Partial<IHmacAuthStrategy> = {}): {
      strategy: IHmacAuthStrategy;
      setTokenStub: sinon.SinonStub;
      clearTokenStub: sinon.SinonStub;
    } {
      const setTokenStub = sinon.stub().resolves();
      const clearTokenStub = sinon.stub().resolves();
      const strategy: IHmacAuthStrategy = {
        calculateRequestHeaders: sinon.stub().resolves({ hmac: 'hmac', timestamp: 1, tokenHash: 'hash' }),
        verifyResponse: sinon.stub().resolves({
          isValid: true,
          expectedHmac: 'hmac',
          signatureSubject: '',
          isInResponseValidityWindow: true,
          verificationTime: Date.now(),
        }),
        calculateHMAC: sinon.stub().resolves('hashed-pw'),
        setToken: setTokenStub,
        clearToken: clearTokenStub,
        ...overrides,
      };
      return { strategy, setTokenStub, clearTokenStub };
    }

    afterEach(function () {
      nock.cleanAll();
      sinon.restore();
    });

    describe('authenticate()', function () {
      it('calls setToken with the access_token received from the server', async function () {
        const { strategy, setTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });

        nock(ROOT)
          .post('/api/auth/v1/session')
          .reply(200, {
            user: { username: 'test@example.com' },
            access_token: 'v2xmyaccesstoken',
          });

        await bitgo.authenticate({ username: 'test@example.com', password: 'hunter2' });

        setTokenStub.calledOnce.should.be.true();
        setTokenStub.firstCall.args[0].should.equal('v2xmyaccesstoken');
      });

      it('awaits setToken before making ensureEcdhKeychain requests', async function () {
        // This is the core regression test: if setToken is not awaited, the
        // strategy's key material won't be ready before calculateRequestHeaders
        // is called for the GET /user/settings request, and it would throw.
        let keyReady = false;
        const { strategy } = makeStrategy({
          setToken: sinon.stub().callsFake(async () => {
            // Simulate non-trivial async key derivation (like crypto.subtle.importKey).
            await new Promise<void>((resolve) => setImmediate(resolve));
            keyReady = true;
          }),
          calculateRequestHeaders: sinon.stub().callsFake(async () => {
            if (!keyReady) {
              throw new Error('No token available. Call setToken() or restoreToken() first.');
            }
            return { hmac: 'hmac', timestamp: Date.now(), tokenHash: 'hash' };
          }),
        });
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });

        nock(ROOT)
          .post('/api/auth/v1/session')
          .reply(200, {
            user: { username: 'test@example.com' },
            access_token: 'v2xmytoken',
          });
        // The GET /user/settings request made by ensureUserEcdhKeychainIsCreated
        // must succeed — it would throw if setToken wasn't awaited first.
        nock(ROOT)
          .get('/api/v1/user/settings')
          .reply(200, {
            settings: { ecdhKeychain: 'xpub123' },
          });

        await bitgo.authenticate({
          username: 'test@example.com',
          password: 'hunter2',
          ensureEcdhKeychain: true,
        });

        keyReady.should.be.true();
      });
    });

    describe('authenticateWithPasskey()', function () {
      const validPasskey = JSON.stringify({
        id: 'credential-id',
        rawId: 'raw-id',
        type: 'public-key',
        response: {
          authenticatorData: 'auth-data',
          clientDataJSON: 'client-data',
          signature: 'sig',
          userHandle: 'user-handle-123',
        },
      });

      it('calls setToken with the access_token received from the server', async function () {
        const { strategy, setTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });

        nock(ROOT)
          .post('/api/auth/v1/session')
          .reply(200, {
            user: { username: 'test@example.com' },
            access_token: 'v2xpasskeytoken',
          });

        await bitgo.authenticateWithPasskey(validPasskey);

        setTokenStub.calledOnce.should.be.true();
        setTokenStub.firstCall.args[0].should.equal('v2xpasskeytoken');
      });
    });

    describe('clearAsync()', function () {
      it('clears _token and calls clearToken on the strategy', async function () {
        const { strategy, clearTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });

        bitgo.authenticateWithAccessToken({ accessToken: 'v2xsometoken' });
        (bitgo as any)._token.should.equal('v2xsometoken');

        await bitgo.clearAsync();

        ((bitgo as any)._token === undefined).should.be.true();
        clearTokenStub.calledOnce.should.be.true();
      });
    });

    describe('refreshToken()', function () {
      it('calls setToken with the new access_token from the OAuth response', async function () {
        const { strategy, setTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({
          env: 'custom',
          customRootURI: ROOT,
          hmacAuthStrategy: strategy,
          clientId: 'client-id',
          clientSecret: 'client-secret',
        });
        (bitgo as any)._refreshToken = 'old-refresh-token';

        nock(ROOT).post('/oauth/token').reply(200, {
          access_token: 'v2xnewtoken',
          refresh_token: 'new-refresh-token',
        });

        await bitgo.refreshToken();

        setTokenStub.calledOnce.should.be.true();
        setTokenStub.firstCall.args[0].should.equal('v2xnewtoken');
      });
    });

    describe('authenticateWithAuthCode()', function () {
      it('calls setToken with the access_token from the OAuth response', async function () {
        const { strategy, setTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({
          env: 'custom',
          customRootURI: ROOT,
          hmacAuthStrategy: strategy,
          clientId: 'client-id',
          clientSecret: 'client-secret',
        });

        nock(ROOT).post('/oauth/token').reply(200, {
          access_token: 'v2xauthcodetoken',
          refresh_token: 'refresh-token',
        });
        // authenticateWithAuthCode calls this.me() after setting the token
        nock(ROOT)
          .get('/api/v1/user/me')
          .reply(200, {
            user: { username: 'test@example.com' },
          });

        await bitgo.authenticateWithAuthCode({ authCode: 'my-auth-code' });

        setTokenStub.calledOnce.should.be.true();
        setTokenStub.firstCall.args[0].should.equal('v2xauthcodetoken');
      });
    });

    describe('sync token-setting methods', function () {
      it('authenticateWithAccessToken does not call setToken (synchronous — caller must invoke setToken on the strategy manually)', function () {
        const { strategy, setTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });

        bitgo.authenticateWithAccessToken({ accessToken: 'v2xsynctoken' });

        setTokenStub.called.should.be.false();
      });

      it('fromJSON does not call setToken (synchronous — caller must invoke setToken on the strategy manually)', function () {
        const { strategy, setTokenStub } = makeStrategy();
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });

        (bitgo as any).fromJSON({ user: { username: 'test@example.com' }, token: 'v2xjsontoken' });

        setTokenStub.called.should.be.false();
      });
    });

    describe('addAccessToken()', function () {
      const validParams = {
        label: 'test-token',
        scope: ['wallet_view_all'],
        duration: 3600,
      };

      it('should force V1 auth and return plain token when ecdhXprv is absent, even if hmacAuthStrategy is authenticated (SSO/enterprise users)', async function () {
        // Regression test for WCN-1790 / ANT-963: HMAC request signing and ECDH response
        // encryption are orthogonal. forceV1Auth tells the server to return a plaintext token
        // instead of ECDH-encrypting it. It must be set whenever ecdhXprv is absent,
        // regardless of whether the HMAC strategy is active.
        const { strategy } = makeStrategy({
          isAuthenticated: sinon.stub().returns(true),
        });
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
        // Do NOT set _ecdhXprv — simulates SSO/enterprise session (Okta, Entra, etc.)
        bitgo.authenticateWithAccessToken({ accessToken: 'v2xstrategytoken' });

        const scope = nock(ROOT).post('/api/auth/v1/accesstoken').reply(200, {
          token: 'v2xnewplaintoken',
          label: 'test-token',
        });

        const result = await bitgo.addAccessToken(validParams);

        scope.isDone().should.be.true();
        // forceV1Auth MUST be set — server returns plaintext token since we have no decryption key
        (result as any).warning.should.match(/protocol downgrade/);
        result.token.should.equal('v2xnewplaintoken');
      });

      it('should not call handleTokenIssuance when ecdhXprv is present but the server returned a plaintext token', async function () {
        const handleTokenSpy = sinon.spy(BitGoAPI.prototype, 'handleTokenIssuance');
        const { strategy } = makeStrategy({
          isAuthenticated: sinon.stub().returns(true),
        });
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
        bitgo.fromJSON({
          user: { username: 'test@example.com' },
          token: 'a'.repeat(40),
          ecdhXprv: 'xprv-test-key',
        });

        nock(ROOT).post('/api/auth/v1/accesstoken').reply(200, {
          token: 'v2xplaintextfromv1',
          label: 'test-token',
        });

        try {
          const result = await bitgo.addAccessToken(validParams);

          handleTokenSpy.called.should.be.false();
          result.token.should.equal('v2xplaintextfromv1');
        } finally {
          handleTokenSpy.restore();
        }
      });

      it('should not call handleTokenIssuance when ecdhXprv is absent', async function () {
        const handleTokenSpy = sinon.spy(BitGoAPI.prototype, 'handleTokenIssuance');
        const { strategy } = makeStrategy({
          isAuthenticated: sinon.stub().returns(true),
        });
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
        bitgo.authenticateWithAccessToken({ accessToken: 'v2xstrategytoken' });

        nock(ROOT).post('/api/auth/v1/accesstoken').reply(200, {
          token: 'v2xplaintoken',
          label: 'test-token',
        });

        const result = await bitgo.addAccessToken(validParams);

        // handleTokenIssuance must not be called — no ecdhXprv to decrypt with
        handleTokenSpy.called.should.be.false();
        result.token.should.equal('v2xplaintoken');

        handleTokenSpy.restore();
      });

      it('should force V1 auth when ecdhXprv is absent and strategy is not authenticated', async function () {
        const { strategy } = makeStrategy({
          isAuthenticated: sinon.stub().returns(false),
        });
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
        bitgo.authenticateWithAccessToken({ accessToken: 'v2xlegacytoken' });

        nock(ROOT).post('/api/auth/v1/accesstoken').reply(200, {
          token: 'v2xlegacyresult',
          label: 'test-token',
        });

        const result = await bitgo.addAccessToken(validParams);

        (result as any).warning.should.match(/protocol downgrade/);
      });

      it('should force V1 auth when isAuthenticated is not defined on strategy', async function () {
        const { strategy } = makeStrategy();
        const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
        bitgo.authenticateWithAccessToken({ accessToken: 'v2xnoauthmethod' });

        nock(ROOT).post('/api/auth/v1/accesstoken').reply(200, {
          token: 'v2xresult',
          label: 'test-token',
        });

        const result = await bitgo.addAccessToken(validParams);

        // Without isAuthenticated, should fall back to V1 auth
        (result as any).warning.should.match(/protocol downgrade/);
      });
    });
  });

  describe('constants parameter', function () {
    it('should allow passing constants via options and expose via fetchConstants', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
        clientConstants: { maxFeeRate: '123123123123123' },
      });

      const constants = await bitgo.fetchConstants();
      constants.should.have.property('maxFeeRate', '123123123123123');
    });

    it('should refresh constants when cache has expired', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
      });

      // Set up cached constants with an expired cache
      (BitGoAPI as any)._constants = (BitGoAPI as any)._constants || {};
      (BitGoAPI as any)._constantsExpire = (BitGoAPI as any)._constantsExpire || {};
      (BitGoAPI as any)._constants['custom'] = { maxFeeRate: 'old-value' };
      (BitGoAPI as any)._constantsExpire['custom'] = new Date(Date.now() - 1000); // Expired 1 second ago

      const scope = nock('https://app.example.local')
        .get('/api/v1/client/constants')
        .reply(200, {
          constants: { maxFeeRate: 'new-value', newConstant: 'added' },
        });

      const constants = await bitgo.fetchConstants();

      // Should return the new constants from the server
      constants.should.have.property('maxFeeRate', 'new-value');
      constants.should.have.property('newConstant', 'added');

      scope.isDone().should.be.true();

      nock.cleanAll();
    });

    it('should use cached constants when cache is still valid', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
      });

      // Set up cached constants with a future expiry
      const cachedConstants = { maxFeeRate: 'cached-value', anotherSetting: 'cached-setting' };
      (BitGoAPI as any)._constants = (BitGoAPI as any)._constants || {};
      (BitGoAPI as any)._constantsExpire = (BitGoAPI as any)._constantsExpire || {};
      (BitGoAPI as any)._constants['custom'] = cachedConstants;
      (BitGoAPI as any)._constantsExpire['custom'] = new Date(Date.now() + 5 * 60 * 1000); // Valid for 5 more minutes

      const scope = nock('https://app.example.local')
        .get('/api/v1/client/constants')
        .reply(200, { constants: { shouldNotBeUsed: true } });

      const constants = await bitgo.fetchConstants();

      // Should return the cached constants
      constants.should.deepEqual(cachedConstants);

      // Verify that no HTTP request was made (since cache was valid)
      scope.isDone().should.be.false();

      nock.cleanAll();
    });

    it('should use cached constants when no cache expiry is set', async function () {
      const bitgo = new BitGoAPI({
        env: 'custom',
        customRootURI: 'https://app.example.local',
      });

      // Set up cached constants with no expiry
      const cachedConstants = { maxFeeRate: 'no-expiry-value' };
      (BitGoAPI as any)._constants = (BitGoAPI as any)._constants || {};
      (BitGoAPI as any)._constantsExpire = (BitGoAPI as any)._constantsExpire || {};
      (BitGoAPI as any)._constants['custom'] = cachedConstants;
      (BitGoAPI as any)._constantsExpire['custom'] = undefined;

      const scope = nock('https://app.example.local')
        .get('/api/v1/client/constants')
        .reply(200, { constants: { shouldNotBeUsed: true } });

      const constants = await bitgo.fetchConstants();

      // Should return the cached constants
      constants.should.deepEqual(cachedConstants);

      // Verify that no HTTP request was made (since no expiry means cache is always valid)
      scope.isDone().should.be.false();

      nock.cleanAll();
    });
  });

  describe('packKeychainsFFD', function () {
    let bitgo: BitGoAPI;

    before(function () {
      bitgo = new BitGoAPI({ env: 'custom', customRootURI: 'https://app.example.local' });
    });

    function ffd(
      keychains: Record<string, string>,
      v2Keychains: Record<string, string>,
      maxBatchSizeBytes: number
    ): Array<{ v1Batch: Record<string, string>; v2Batch: Record<string, string>; sizeBytes: number }> {
      return (bitgo as any).packKeychainsFFD(keychains, v2Keychains, maxBatchSizeBytes);
    }

    it('returns an empty array when both inputs are empty', function () {
      const bins = ffd({}, {}, 1024);
      bins.should.be.an.Array();
      bins.should.have.length(0);
    });

    it('packs all items into a single bin when they fit within the limit', function () {
      // Each entry: 2-byte id + 10-byte value = 12 bytes; 5 entries = 60 bytes < 200 limit
      const keychains = { k1: 'aaaaaaaaaa', k2: 'bbbbbbbbbb', k3: 'cccccccccc' };
      const v2Keychains = { v1: 'dddddddddd', v2: 'eeeeeeeeee' };
      const bins = ffd(keychains, v2Keychains, 200);
      bins.should.have.length(1);
      Object.keys(bins[0].v1Batch).should.have.length(3);
      Object.keys(bins[0].v2Batch).should.have.length(2);
    });

    it('splits into multiple bins when a single bin cannot fit all items', function () {
      // id='k1' (2 bytes) + 600-char value = 602 bytes; 2 entries exceed 700-byte limit
      const keychains = { k1: 'x'.repeat(600), k2: 'y'.repeat(600) };
      const bins = ffd(keychains, {}, 700);
      bins.should.have.length(2);
    });

    it('throws when a single item exceeds maxBatchSizeBytes', function () {
      // id='k1' (2 bytes) + 200-char value = 202 bytes > 100-byte limit
      const keychains = { k1: 'x'.repeat(200) };
      try {
        ffd(keychains, {}, 100);
        throw new Error('Expected error not thrown');
      } catch (e) {
        e.message.should.match(/exceeds the maximum batch size/);
      }
    });

    it('places V1 keychains in v1Batch and V2 keychains in v2Batch', function () {
      const keychains = { k1: 'v1value' };
      const v2Keychains = { k2: 'v2value' };
      const bins = ffd(keychains, v2Keychains, 10000);
      bins.should.have.length(1);
      bins[0].v1Batch.should.have.property('k1', 'v1value');
      bins[0].v2Batch.should.have.property('k2', 'v2value');
      bins[0].v1Batch.should.not.have.property('k2');
      bins[0].v2Batch.should.not.have.property('k1');
    });

    it('uses FFD ordering so the largest item is packed first', function () {
      // 'big': id(3) + 497 bytes = 500 bytes; 's1','s2': id(2) + 98 bytes = 100 bytes each
      // maxBatchSizeBytes = 600
      // FFD order (descending): big(500), s1(100), s2(100)
      //   bin0: big(500). s1: 500+100=600 <=600, fits. s2: 600+100=700 > 600, new bin1.
      //   Result: bin0={big,s1}, bin1={s2}
      const keychains = { big: 'x'.repeat(497), s1: 'y'.repeat(98), s2: 'z'.repeat(98) };
      const bins = ffd(keychains, {}, 600);
      bins.should.have.length(2);
      // 'big' should share its bin with one small item (FFD packs the largest first)
      const binWithBig = bins.find((b) => 'big' in b.v1Batch)!;
      Object.keys(binWithBig.v1Batch).should.have.length(2);
    });
  });

  describe('computeChangePasswordPayloadSize', function () {
    let bitgo: BitGoAPI;

    before(function () {
      bitgo = new BitGoAPI({ env: 'custom', customRootURI: 'https://app.example.local' });
    });

    function payloadSize(params: {
      keychains: Record<string, string>;
      v2_keychains: Record<string, string>;
      version?: number;
      oldPassword: string;
      password: string;
    }): number {
      return (bitgo as any).computeChangePasswordPayloadSize(params);
    }

    it('equals the scalar scaffold when both maps are empty', function () {
      const params = { keychains: {}, v2_keychains: {}, version: 2, oldPassword: 'old', password: 'new' };
      payloadSize(params).should.equal(JSON.stringify({ version: 2, oldPassword: 'old', password: 'new' }).length);
    });

    it('equals scalar scaffold plus per-entry id/value byte lengths', function () {
      const keychains = { k1: 'v'.repeat(1000), 'id"q': 'x'.repeat(500), plain: 'base64+/=envelope' };
      const v2Keychains = { xpub: 'y'.repeat(2000) };
      const params = { keychains, v2_keychains: v2Keychains, version: 2, oldPassword: 'old', password: 'new' };
      const scalars = JSON.stringify({ version: 2, oldPassword: 'old', password: 'new' }).length;
      const material = [...Object.entries(keychains), ...Object.entries(v2Keychains)].reduce(
        (sum, [id, value]) => sum + Buffer.byteLength(id, 'utf8') + Buffer.byteLength(value, 'utf8'),
        0
      );
      payloadSize(params).should.equal(scalars + material);
    });

    it('sizes a payload larger than V8 max string length without materializing it', function () {
      // 600 MiB of key material — past V8's 536,870,888-char string cap, where a full
      // stringify would throw RangeError: Invalid string length
      const oneMiB = 'x'.repeat(1024 * 1024);
      const keychains: Record<string, string> = {};
      for (let i = 0; i < 600; i++) {
        keychains[`id${i}`] = oneMiB;
      }
      const params = { keychains, v2_keychains: {}, version: 1, oldPassword: 'old', password: 'new' };
      const size = payloadSize(params);
      (size >= 600 * 1024 * 1024).should.be.true();
    });
  });

  describe('processKeychainPasswordUpdatesInBatches', function () {
    const ROOT = 'https://app.example.local';
    let bitgo: BitGoAPI;

    beforeEach(function () {
      const strategy: IHmacAuthStrategy = {
        calculateRequestHeaders: sinon.stub().resolves({ hmac: 'hmac', timestamp: Date.now(), tokenHash: 'hash' }),
        verifyResponse: sinon.stub().resolves({
          isValid: true,
          expectedHmac: 'hmac',
          signatureSubject: '',
          isInResponseValidityWindow: true,
          verificationTime: Date.now(),
        }),
        calculateHMAC: sinon.stub().resolves('hashed-pw'),
        setToken: sinon.stub().resolves(),
        clearToken: sinon.stub().resolves(),
      };
      bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
    });

    afterEach(function () {
      nock.cleanAll();
      sinon.restore();
    });

    async function runBatches(
      keychains: Record<string, string>,
      v2Keychains: Record<string, string>,
      maxBatchSizeKB: number,
      maxRetries = 3
    ): Promise<void> {
      return (bitgo as any).processKeychainPasswordUpdatesInBatches(keychains, v2Keychains, maxBatchSizeKB, maxRetries);
    }

    it('makes a single PUT request for a small payload', async function () {
      const scope = nock(ROOT).put('/api/v2/user/keychains').reply(200, {});
      await runBatches({ k1: 'small' }, {}, 1024);
      scope.isDone().should.be.true();
    });

    it('makes two PUT requests when the payload spans two bins', async function () {
      // id='k1'(2) + 600 = 602 bytes each; 2 entries exceed 1 KB limit => 2 bins
      const keychains = { k1: 'x'.repeat(600), k2: 'y'.repeat(600) };
      const scope = nock(ROOT).put('/api/v2/user/keychains').twice().reply(200, {});
      await runBatches(keychains, {}, 1);
      scope.isDone().should.be.true();
    });

    it('retries a failed batch and succeeds on the second attempt', async function () {
      nock(ROOT).put('/api/v2/user/keychains').reply(500, { error: 'internal error' });
      nock(ROOT).put('/api/v2/user/keychains').reply(200, {});
      // Should not throw
      await runBatches({ k1: 'value' }, {}, 1024, 3);
    });

    it('throws after exhausting all retries on persistent HTTP errors', async function () {
      nock(ROOT).put('/api/v2/user/keychains').times(3).reply(500, { error: 'internal error' });
      let thrownError: Error | undefined;
      try {
        await runBatches({ k1: 'value' }, {}, 1024, 3);
      } catch (e) {
        thrownError = e;
      }
      thrownError!.message.should.match(/failed after 3 retries/);
    });

    it('throws after exhausting all retries when the server reports failed keychains', async function () {
      nock(ROOT)
        .put('/api/v2/user/keychains')
        .times(3)
        .reply(200, { failed: { v1: { k1: 'encryption error' } } });
      let thrownError: Error | undefined;
      try {
        await runBatches({ k1: 'value' }, {}, 1024, 3);
      } catch (e) {
        thrownError = e;
      }
      thrownError!.message.should.match(/had failed keychains/);
    });

    it('issues one empty PUT when both keychain maps are empty', async function () {
      const scope = nock(ROOT).put('/api/v2/user/keychains', { keychains: {}, v2_keychains: {} }).reply(200, {});
      await runBatches({}, {}, 1024);
      scope.isDone().should.be.true();
    });

    it('uploads bins concurrently, capping in-flight PUTs at 4', async function () {
      // 12 entries at ~1000 bytes each with a 1 KB cap => 12 single-entry bins
      const v2Keychains: Record<string, string> = {};
      for (let i = 0; i < 12; i++) {
        v2Keychains[`vk${i}`] = 'x'.repeat(1000);
      }

      let inFlight = 0;
      let maxInFlight = 0;
      let saturated = false;
      const releases: Array<(result: [number, Record<string, unknown>]) => void> = [];
      const putBodies: Record<string, unknown>[] = [];
      nock(ROOT)
        .put('/api/v2/user/keychains')
        .times(12)
        .reply((uri, body) => {
          if (typeof body === 'object' && body !== null) {
            putBodies.push(body);
          }
          if (saturated) {
            return [200, {}] as [number, Record<string, unknown>];
          }
          inFlight++;
          maxInFlight = Math.max(maxInFlight, inFlight);
          return new Promise((resolve) => {
            releases.push(resolve);
          });
        });

      const batchesDone = runBatches({}, v2Keychains, 1);
      // wait until the pool saturates (4 PUTs held in flight)
      for (let waited = 0; inFlight < 4 && waited < 200; waited++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      inFlight.should.equal(4);
      saturated = true;
      releases.splice(0).forEach((resolve) => resolve([200, {}]));
      await batchesDone;
      maxInFlight.should.equal(4);

      const seenCounts: Record<string, number> = {};
      for (const body of putBodies) {
        const v2Batch = typeof body === 'object' && body !== null ? body.v2_keychains : undefined;
        for (const key of Object.keys((v2Batch as Record<string, string> | undefined) ?? {})) {
          seenCounts[key] = (seenCounts[key] ?? 0) + 1;
        }
      }
      for (const key of Object.keys(v2Keychains)) {
        seenCounts[key].should.equal(1);
      }
    });

    it('dispatches every bin exactly once under concurrency', async function () {
      // 8 entries at ~1000 bytes each with a 1 KB cap => 8 single-entry bins
      const v2Keychains: Record<string, string> = {};
      for (let i = 0; i < 8; i++) {
        v2Keychains[`vk${i}`] = 'x'.repeat(1000);
      }

      let putCount = 0;
      const mergedV2: Record<string, string> = {};
      nock(ROOT)
        .put('/api/v2/user/keychains')
        .times(8)
        .reply((uri, body) => {
          putCount++;
          const v2Batch = typeof body === 'object' && body !== null ? body.v2_keychains : undefined;
          Object.assign(mergedV2, (v2Batch as Record<string, string> | undefined) ?? {});
          return [200, {}] as [number, Record<string, unknown>];
        });

      await runBatches({}, v2Keychains, 1);

      putCount.should.equal(8);
      mergedV2.should.deepEqual(v2Keychains);
    });

    it('stops dispatching new bins and rethrows the first terminal error', async function () {
      // 10 entries at ~1000 bytes each with a 1 KB cap => 10 single-entry bins
      const v2Keychains: Record<string, string> = {};
      for (let i = 0; i < 10; i++) {
        v2Keychains[`vk${i}`] = 'x'.repeat(1000);
      }

      let putCount = 0;
      nock(ROOT)
        .put('/api/v2/user/keychains')
        .times(10)
        .reply(() => {
          putCount++;
          return [500, { error: 'internal error' }] as [number, Record<string, unknown>];
        });

      let thrownError: Error | undefined;
      try {
        await runBatches({}, v2Keychains, 1, 1);
      } catch (e) {
        thrownError = e as Error;
      }
      should.exist(thrownError);
      thrownError!.message.should.match(/Batch \d+ failed after 1 retries/);
      // 4 workers each pull one bin; a terminal failure stops all further pulls
      putCount.should.equal(4);
    });
  });

  describe('changePassword batching flow', function () {
    const ROOT = 'https://app.example.local';
    let bitgo: BitGoAPI;
    let sandbox: sinon.SinonSandbox;
    let v1UpdatePasswordStub: sinon.SinonStub;
    let v2UpdatePasswordStub: sinon.SinonStub;

    beforeEach(function () {
      sandbox = sinon.createSandbox();

      const strategy: IHmacAuthStrategy = {
        calculateRequestHeaders: sandbox.stub().resolves({ hmac: 'hmac', timestamp: Date.now(), tokenHash: 'hash' }),
        verifyResponse: sandbox.stub().resolves({
          isValid: true,
          expectedHmac: 'hmac',
          signatureSubject: '',
          isInResponseValidityWindow: true,
          verificationTime: Date.now(),
        }),
        calculateHMAC: sandbox.stub().resolves('hashed-pw'),
        setToken: sandbox.stub().resolves(),
        clearToken: sandbox.stub().resolves(),
      };

      bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT, hmacAuthStrategy: strategy });
      (bitgo as any)._user = { username: 'test@bitgo.com' };

      sandbox.stub(bitgo, 'verifyPassword').resolves(true);

      v1UpdatePasswordStub = sandbox.stub().resolves({ keychains: { k1: 'v1enc' }, version: 25 });
      sandbox.stub(bitgo, 'keychains').returns({
        updatePassword: v1UpdatePasswordStub,
      } as any);

      v2UpdatePasswordStub = sandbox.stub().resolves({ v2k1: 'v2enc' });
      sandbox.stub(bitgo, 'coin').returns({
        keychains: () => ({
          updatePassword: v2UpdatePasswordStub,
        }),
      } as any);
    });

    afterEach(function () {
      nock.cleanAll();
      sandbox.restore();
    });

    it('calls PUT /user/keychains and POST /user/changepassword without keychains when batching is enabled', async function () {
      nock(ROOT)
        .get('/api/v2/user/checkBatchingPasswordFlow')
        .query(true)
        .reply(200, { isBatchingFlowEnabled: true, maxBatchSizeKB: 900 });

      const batchPutScope = nock(ROOT).put('/api/v2/user/keychains').reply(200, {});

      const changePassScope = nock(ROOT)
        .post(
          '/api/v1/user/changepassword',
          (body: Record<string, unknown>) => !body.keychains && !body.v2_keychains && body.expectedKeychainCount === 2
        )
        .reply(200, {});

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw' });

      batchPutScope.isDone().should.be.true();
      changePassScope.isDone().should.be.true();
    });

    it('stages an empty batch and changes password when no keychains are re-encryptable', async function () {
      v1UpdatePasswordStub.resolves({ keychains: {}, version: 25 });
      v2UpdatePasswordStub.resolves({});
      nock(ROOT)
        .get('/api/v2/user/checkBatchingPasswordFlow')
        .query(true)
        .reply(200, { isBatchingFlowEnabled: true, maxBatchSizeKB: 900 });
      const batchPutScope = nock(ROOT)
        .put('/api/v2/user/keychains', { keychains: {}, v2_keychains: {} })
        .reply(200, {});
      const changePassScope = nock(ROOT)
        .post(
          '/api/v1/user/changepassword',
          (body: Record<string, unknown>) => !body.keychains && !body.v2_keychains && body.expectedKeychainCount === 0
        )
        .reply(200, {});
      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw' });
      batchPutScope.isDone().should.be.true();
      changePassScope.isDone().should.be.true();
    });

    it('sends keychains in the POST body (legacy flow) when the server disables batching', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });

      const legacyScope = nock(ROOT)
        .post(
          '/api/v1/user/changepassword',
          (body: Record<string, unknown>) =>
            !!body.keychains && !!body.v2_keychains && body.expectedKeychainCount === undefined
        )
        .reply(200, {});

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw' });

      legacyScope.isDone().should.be.true();
    });

    it('falls back to legacy flow when the batching check request fails', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(503, { error: 'service unavailable' });

      const legacyScope = nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw' });

      legacyScope.isDone().should.be.true();
    });

    it('forwards encryptionVersion to both v1 and v2 keychains().updatePassword calls', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw', encryptionVersion: 2 });

      sinon.assert.calledWithMatch(v1UpdatePasswordStub, { encryptionVersion: 2 });
      sinon.assert.calledWithMatch(v2UpdatePasswordStub, { encryptionVersion: 2 });
    });
    it('forwards yieldEvery to both v1 and v2 keychains().updatePassword calls', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw', yieldEvery: 1 });

      sinon.assert.calledWithMatch(v1UpdatePasswordStub, { yieldEvery: 1 });
      sinon.assert.calledWithMatch(v2UpdatePasswordStub, { yieldEvery: 1 });
    });
    it('passes yieldEvery: undefined to both lower-level calls when not requested', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw' });

      // sinon records untyped args; the shape is pinned by the calledWithMatch assertions above.
      const v1Params = v1UpdatePasswordStub.firstCall.args[0] as { yieldEvery?: number };
      const v2Params = v2UpdatePasswordStub.firstCall.args[0] as { yieldEvery?: number };
      // the key is forwarded but carries no value, preserving the no-yield behavior exactly
      (v1Params.yieldEvery === undefined).should.be.true();
      (v2Params.yieldEvery === undefined).should.be.true();
    });
    it('rejects invalid yieldEvery values at the public entry before any rotation work', async function () {
      const invalidValues: unknown[] = [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1, '1'];
      for (const yieldEvery of invalidValues) {
        await bitgo
          .changePassword({ oldPassword: 'oldpw', newPassword: 'newpw', yieldEvery: yieldEvery as number })
          .should.be.rejectedWith('yieldEvery must be a positive safe integer');
      }
      sinon.assert.notCalled(v1UpdatePasswordStub);
      sinon.assert.notCalled(v2UpdatePasswordStub);
    });
    it('creates one encryption session, passes it to both keychain update calls, and destroys it', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: unknown) => {
          if (!body || typeof body !== 'object') {
            return false;
          }
          return 'keychains' in body && 'v2_keychains' in body;
        })
        .reply(200, {});

      const destroy = sandbox.stub();
      const session: IEncryptionSession = {
        encrypt: sandbox.stub().resolves('session-encrypted'),
        decrypt: sandbox.stub().resolves('session-decrypted'),
        destroy,
      };
      const createSession = sandbox.stub(bitgo, 'createEncryptionSession').resolves(session);

      await bitgo.changePassword({ oldPassword: 'oldpw', newPassword: 'newpw', encryptionVersion: 2 });

      sinon.assert.calledOnce(createSession);
      sinon.assert.calledWithExactly(createSession, 'newpw', 2);
      // Call-site truth: the params object reaches both updatePassword calls, but the
      // deprecated v1-leg (src/v1/keychains.ts) ignores encryptionSession/encryptionVersion
      // and preserves each envelope's version -- see test/unit/v1/keychains.ts. Only the
      // coin-leg consumes the session.
      sinon.assert.calledWithMatch(v1UpdatePasswordStub, {
        oldPassword: 'oldpw',
        newPassword: 'newpw',
      });
      sinon.assert.calledWithMatch(v1UpdatePasswordStub, {
        encryptionVersion: 2,
        encryptionSession: session,
      });
      sinon.assert.calledWithMatch(v2UpdatePasswordStub, {
        encryptionVersion: 2,
        encryptionSession: session,
      });
      sinon.assert.calledOnce(destroy);
    });

    it('emits keychains/started, monotonic keychains/updated events, then finalizing/started and finalizing/completed', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      v1UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub1' });
        params.progressCallback?.({ status: 'skipped', currentKeychainId: 'xpub2' });
        // one map entry per emitted event, since the map's size now feeds the v2 total
        return { keychains: { k1: 'v1enc', k2: 'v1enc2' }, version: 25 };
      });
      v2UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub3' });
        return { v2k1: 'v2enc' };
      });

      const events: PasswordRotationProgress[] = [];
      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: (progress) => events.push(progress),
      });

      events.should.deepEqual([
        { phase: 'keychains', status: 'started', completed: 0, attempted: 0, succeeded: 0, skipped: 0 },
        {
          phase: 'keychains',
          status: 'updated',
          completed: 1,
          attempted: 1,
          succeeded: 1,
          skipped: 0,
          total: undefined,
          currentKeychainId: 'xpub1',
          keychainVersion: 'v1',
        },
        {
          phase: 'keychains',
          status: 'updated',
          completed: 2,
          attempted: 2,
          succeeded: 1,
          skipped: 1,
          total: undefined,
          currentKeychainId: 'xpub2',
          keychainVersion: 'v1',
        },
        {
          phase: 'keychains',
          status: 'updated',
          completed: 3,
          attempted: 3,
          succeeded: 2,
          skipped: 1,
          total: undefined,
          currentKeychainId: 'xpub3',
          keychainVersion: 'v2',
        },
        { phase: 'finalizing', status: 'started' },
        { phase: 'finalizing', status: 'completed' },
      ]);
    });

    it('forwards a truthful total from the v2 lower-level callback into every keychains/updated event', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      v2UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub1', total: 2 });
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub2', total: 2 });
        return { v2k1: 'v2enc', v2k2: 'v2enc2' };
      });

      const events: PasswordRotationProgress[] = [];
      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: (progress) => events.push(progress),
      });

      const v2Events = events.filter(
        (e): e is Extract<PasswordRotationProgress, { phase: 'keychains' }> =>
          e.phase === 'keychains' && e.status === 'updated' && e.keychainVersion === 'v2'
      );
      // the v1 stub keeps its default 1-entry map, so v2 events forward 1 (v1) + 2 (v2) = 3
      v2Events.every((e) => e.total === 3).should.be.true();
    });

    it('covers both keychain sets in the total so mixed v1/v2 accounts complete exactly (2 v1 + 32 v2 = 34 of 34)', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      v1UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub1' });
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub2' });
        return { keychains: { k1: 'v1enc', k2: 'v1enc2' }, version: 25 };
      });
      v2UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        for (let i = 1; i <= 32; i++) {
          params.progressCallback?.({ status: 'updated', currentKeychainId: `v2key-${i}`, total: 32 });
        }
        return { v2k1: 'v2enc' };
      });

      const events: PasswordRotationProgress[] = [];
      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: (progress) => events.push(progress),
      });

      const keychainEvents = events.filter(
        (e): e is Extract<PasswordRotationProgress, { phase: 'keychains' }> =>
          e.phase === 'keychains' && e.status === 'updated'
      );
      const v1Events = keychainEvents.filter((e) => e.keychainVersion === 'v1');
      const v2Events = keychainEvents.filter((e) => e.keychainVersion === 'v2');

      // v1 events stay indeterminate: the v1 set has no server-provided count
      v1Events.should.have.length(2);
      v1Events.every((e) => e.total === undefined).should.be.true();

      // v2 events carry the combined denominator: 2 (v1 set) + 32 (totalCount)
      v2Events.should.have.length(32);
      v2Events.every((e) => e.total === 34).should.be.true();

      // the counter completes exactly instead of overshooting the total
      const last = v2Events[v2Events.length - 1];
      last.completed.should.equal(34);
      last.total!.should.equal(34);
    });

    it('emits a terminal total for v1-only accounts so the counter can render n of n', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      v1UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub1' });
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub2' });
        return { keychains: { k1: 'v1enc', k2: 'v1enc2' }, version: 25 };
      });
      // a v1-only account: the v2 walk finds nothing and emits nothing
      v2UpdatePasswordStub.callsFake(async () => ({}));

      const events: PasswordRotationProgress[] = [];
      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: (progress) => events.push(progress),
      });

      const keychainEvents = events.filter(
        (e): e is Extract<PasswordRotationProgress, { phase: 'keychains' }> =>
          e.phase === 'keychains' && e.status === 'updated'
      );
      const v1Events = keychainEvents.filter((e) => e.keychainVersion === 'v1');
      v1Events.should.have.length(2);
      v1Events.every((e) => e.total === undefined).should.be.true();

      // no v2 event ever arrived, so the terminal keychains/updated event carries the
      // client-known v1 set size as the denominator: 2 of 2, immediately before finalizing
      const last = keychainEvents[keychainEvents.length - 1];
      last.completed.should.equal(2);
      last.total!.should.equal(2);
      events[events.length - 2].should.deepEqual({ phase: 'finalizing', status: 'started' });
    });

    it('does not let a throwing progressCallback abort the rotation', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(200, { isBatchingFlowEnabled: false });
      const changePassScope = nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: () => {
          throw new Error('observer boom');
        },
      });

      changePassScope.isDone().should.be.true();
    });

    it('emits no finalizing/completed and no legacy fallback when the batching-path final POST fails', async function () {
      nock(ROOT)
        .get('/api/v2/user/checkBatchingPasswordFlow')
        .query(true)
        .reply(200, { isBatchingFlowEnabled: true, maxBatchSizeKB: 900 });
      nock(ROOT).put('/api/v2/user/keychains').reply(200, {});
      const changePassScope = nock(ROOT).post('/api/v1/user/changepassword').reply(500, { error: 'boom' });

      const events: PasswordRotationProgress[] = [];
      await bitgo
        .changePassword({
          oldPassword: 'oldpw',
          newPassword: 'newpw',
          progressCallback: (progress) => events.push(progress),
        })
        .should.be.rejected();

      changePassScope.isDone().should.be.true();
      events.some((e) => e.phase === 'finalizing' && e.status === 'completed').should.be.false();
    });

    it('completes exactly once via legacy fallback when the batching check fails', async function () {
      nock(ROOT).get('/api/v2/user/checkBatchingPasswordFlow').query(true).reply(503, { error: 'service unavailable' });
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !!body.keychains && !!body.v2_keychains)
        .reply(200, {});

      const events: PasswordRotationProgress[] = [];
      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: (progress) => events.push(progress),
      });

      events.filter((e) => e.phase === 'finalizing' && e.status === 'completed').should.have.length(1);
    });

    it('does not add keychain events or double-count when a transport batch is retried', async function () {
      nock(ROOT)
        .get('/api/v2/user/checkBatchingPasswordFlow')
        .query(true)
        .reply(200, { isBatchingFlowEnabled: true, maxBatchSizeKB: 900 });
      nock(ROOT).put('/api/v2/user/keychains').reply(500, { error: 'transient' });
      nock(ROOT).put('/api/v2/user/keychains').reply(200, {});
      nock(ROOT)
        .post('/api/v1/user/changepassword', (body: any) => !body.keychains && !body.v2_keychains)
        .reply(200, {});

      v1UpdatePasswordStub.callsFake(async (params: { progressCallback?: (p: unknown) => void }) => {
        params.progressCallback?.({ status: 'updated', currentKeychainId: 'xpub1' });
        return { keychains: { k1: 'v1enc' }, version: 25 };
      });

      const events: PasswordRotationProgress[] = [];
      await bitgo.changePassword({
        oldPassword: 'oldpw',
        newPassword: 'newpw',
        progressCallback: (progress) => events.push(progress),
      });

      const keychainEvents = events.filter((e) => e.phase === 'keychains' && e.status === 'updated');
      // one real keychain event plus the terminal denominator event for this v1-only
      // account — the retried transport must contribute neither a duplicate event
      // nor a double-count to either
      keychainEvents.should.have.length(2);
      keychainEvents[0].should.have.properties({ succeeded: 1, skipped: 0, attempted: 1, completed: 1 });
      keychainEvents[1].should.have.properties({ succeeded: 1, skipped: 0, attempted: 1, completed: 1, total: 1 });
    });
  });

  describe('createUserEcdhKeychain - encryptionVersion threading', function () {
    const ROOT = 'https://app.bitgo-test.com';
    let bitgo: BitGoAPI;

    beforeEach(function () {
      bitgo = new BitGoAPI({ env: 'test' });
    });

    afterEach(function () {
      nock.cleanAll();
      sinon.restore();
    });

    it('passes encryptionVersion: 2 to encrypt', async function () {
      const encryptAsyncSpy = sinon.spy(bitgo, 'encrypt');
      nock(ROOT).post('/api/v1/keychain').reply(200, { xpub: 'xpub123', id: 'key-id' });

      await bitgo.createUserEcdhKeychain('loginPassword', 2);

      assert.ok(encryptAsyncSpy.calledOnce);
      assert.strictEqual(encryptAsyncSpy.firstCall.args[0].encryptionVersion, 2);
    });

    it('passes encryptionVersion: undefined when not set (defaults to v1)', async function () {
      const encryptAsyncSpy = sinon.spy(bitgo, 'encrypt');
      nock(ROOT).post('/api/v1/keychain').reply(200, { xpub: 'xpub123', id: 'key-id' });

      await bitgo.createUserEcdhKeychain('loginPassword');

      assert.ok(encryptAsyncSpy.calledOnce);
      assert.strictEqual(encryptAsyncSpy.firstCall.args[0].encryptionVersion, undefined);
    });
  });

  describe('splitSecret - encryptionVersion threading', function () {
    let bitgo: BitGoAPI;

    beforeEach(function () {
      bitgo = new BitGoAPI({ env: 'test' });
    });

    afterEach(function () {
      sinon.restore();
    });

    it('passes encryptionVersion: 2 to every encrypt shard call', async function () {
      const encryptAsyncSpy = sinon.spy(bitgo, 'encrypt');
      const passwords = ['pw1', 'pw2', 'pw3'];

      await bitgo.splitSecret({
        seed: 'a'.repeat(64),
        passwords,
        m: 2,
        encryptionVersion: 2,
      });

      assert.strictEqual(encryptAsyncSpy.callCount, 3, 'should encrypt each shard');
      for (const call of encryptAsyncSpy.getCalls()) {
        assert.strictEqual(call.args[0].encryptionVersion, 2);
      }
    });

    it('passes encryptionVersion: undefined when not set', async function () {
      const encryptAsyncSpy = sinon.spy(bitgo, 'encrypt');

      await bitgo.splitSecret({
        seed: 'b'.repeat(64),
        passwords: ['pw1', 'pw2'],
        m: 2,
      });

      assert.strictEqual(encryptAsyncSpy.callCount, 2);
      for (const call of encryptAsyncSpy.getCalls()) {
        assert.strictEqual(call.args[0].encryptionVersion, undefined);
      }
    });
  });
});

describe('wallets() v1 facade', function () {
  it('returns BitGoApiV1Wallets with bitgo reference and all prototype methods', function () {
    const bitgo = new BitGoAPI({ env: 'test' });
    const wallets = bitgo.wallets();
    wallets.bitgo.should.equal(bitgo);
    wallets.list.should.be.a.Function();
    wallets.get.should.be.a.Function();
    wallets.getWallet.should.be.a.Function();
    wallets.add.should.be.a.Function();
    wallets.remove.should.be.a.Function();
    wallets.acceptShare.should.be.a.Function();
    wallets.createWalletWithKeychains.should.be.a.Function();
    wallets.createForwardWallet.should.be.a.Function();
    wallets.createKey.should.be.a.Function();
    wallets.listInvites.should.be.a.Function();
    wallets.cancelInvite.should.be.a.Function();
    wallets.listShares.should.be.a.Function();
    wallets.getShare.should.be.a.Function();
    wallets.updateShare.should.be.a.Function();
    wallets.cancelShare.should.be.a.Function();
    wallets.resendShareInvite.should.be.a.Function();
  });
});

describe('getECDHKeychain', function () {
  const ROOT = 'https://app.example.local';

  afterEach(function () {
    nock.cleanAll();
  });

  it('rejects when the user has no ecdhKeychain in settings', async function () {
    const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT });
    nock(ROOT)
      .get('/api/v1/user/settings')
      .reply(200, { settings: { ecdhKeychain: null } });

    await bitgo
      .getECDHKeychain()
      .should.be.rejectedWith(
        'Your account is missing the sharing key needed for this action. Please contact support@bitgo.com so it can be set up.'
      );
  });

  it('returns undefined when the user has no ecdhKeychain and allowMissing is true', async function () {
    const bitgo = new BitGoAPI({ env: 'custom', customRootURI: ROOT });
    nock(ROOT)
      .get('/api/v1/user/settings')
      .reply(200, { settings: { ecdhKeychain: null } });

    const keychain = await bitgo.getECDHKeychain(undefined, { allowMissing: true });

    assert.strictEqual(keychain, undefined);
  });
});
