import 'should';
import * as sinon from 'sinon';
import express from 'express';
import request from 'supertest';
import { createHostValidationMiddleware, isAllowedHost, isAllowedOrigin } from '../../src/hostValidation';

describe('hostValidation', function () {
  describe('isAllowedHost', function () {
    const allowed = [
      'localhost',
      'localhost:3080',
      'LOCALHOST:3080',
      '127.0.0.1',
      '127.0.0.1:3080',
      '127.0.1.1:3080',
      '127.255.255.254',
      '[::1]',
      '[::1]:3080',
      '10.1.2.3:3080',
      '172.16.0.1',
      '172.31.255.255:1',
      '192.168.1.10',
      '[fd12:3456::1]:3080',
      '[fc00::1]',
      'bitgo-signer',
      'signer:3080',
      'bitgo_signer',
    ];
    for (const host of allowed) {
      it(`allows ${host}`, function () {
        isAllowedHost(host, []).should.be.true();
      });
    }

    const rejected = [
      undefined,
      '',
      'unlisted.example',
      'unlisted.example:3080',
      '172.32.0.1',
      '172.15.0.1',
      '11.0.0.1',
      '8.8.8.8',
      '[2001:db8::1]',
      '::1',
      'localhost:abc',
      'localhost:123456',
      '[::1]x',
      '[::1',
      'localhost.',
      '127.0.0.1.unlisted.example',
      '10.0.0.1.nip.io',
      'signer.example@127.0.0.1',
      'user:pw@localhost:3080',
      'localhost/path',
      'localhost:3080?q',
      'localhost#f',
    ];
    for (const host of rejected) {
      it(`rejects ${JSON.stringify(host)}`, function () {
        isAllowedHost(host, []).should.be.false();
      });
    }

    it('allows the configured bind address', function () {
      isAllowedHost('0.0.0.0:3080', [], '0.0.0.0').should.be.true();
      isAllowedHost('signer.corp.example:3080', [], 'signer.corp.example').should.be.true();
      isAllowedHost('signer.corp.example:3080', []).should.be.false();
    });

    it('matches allowlist hostnames on any port', function () {
      for (const host of ['signer.internal', 'signer.internal:443', 'signer.internal:3080', 'SIGNER.INTERNAL:80']) {
        isAllowedHost(host, ['signer.internal']).should.be.true();
      }
      isAllowedHost('other.signer.internal', ['signer.internal']).should.be.false();
    });

    it('normalizes hosts with the WHATWG URL parser', function () {
      isAllowedHost('127.1', []).should.be.true();
      isAllowedHost('0x7f.0.0.1:3080', []).should.be.true();
      isAllowedHost('[FD12:3456::1]:3080', []).should.be.true();
    });
  });

  describe('isAllowedOrigin', function () {
    it('allows origins on allowed hosts', function () {
      isAllowedOrigin('http://localhost:3080', [], []).should.be.true();
      isAllowedOrigin('http://127.0.0.1', [], []).should.be.true();
      isAllowedOrigin('http://[::1]:3080', [], []).should.be.true();
      isAllowedOrigin('http://192.168.0.5', [], []).should.be.true();
      isAllowedOrigin('https://signer.internal', ['signer.internal'], []).should.be.true();
    });

    it('allows exactly listed origins', function () {
      isAllowedOrigin('https://ops.example.com', [], ['https://ops.example.com']).should.be.true();
      isAllowedOrigin('https://ops.example.com.other.example', [], ['https://ops.example.com']).should.be.false();
      isAllowedOrigin('http://ops.example.com', [], ['https://ops.example.com']).should.be.false();
    });

    it('rejects unlisted, opaque, malformed and non-http origins', function () {
      isAllowedOrigin('http://unlisted.example', [], []).should.be.false();
      isAllowedOrigin('null', [], []).should.be.false();
      isAllowedOrigin('not a url', [], []).should.be.false();
      isAllowedOrigin('file:///etc/passwd', [], []).should.be.false();
    });
  });

  describe('createHostValidationMiddleware', function () {
    it('rejects allowlist entries that are not a plain hostname[:port] or http(s) origin at startup', function () {
      for (const allowedHosts of [
        ['a b'],
        ['host:abc'],
        [''],
        ['https://signer.corp.example'],
        ['signer.corp.example/path'],
        ['user@signer.corp.example'],
        ['signer.corp.example?x'],
      ]) {
        (() => createHostValidationMiddleware({ allowedHosts })).should.throw(/^Invalid allowedHosts entry/);
      }
      for (const allowedOrigins of [['ops.example.com'], ['file:///etc'], ['null']]) {
        (() => createHostValidationMiddleware({ allowedOrigins })).should.throw(/^Invalid allowedOrigins entry/);
      }
    });

    it('normalizes valid allowlist entries and ignores their ports', async function () {
      const app = express();
      app.use(
        createHostValidationMiddleware({
          allowedHosts: ['Signer.Internal:443'],
          allowedOrigins: ['HTTPS://Ops.Example.com:443/'],
          enforceHostValidation: true,
        })
      );
      app.get('/', (req, res) => res.json({ ok: true }));
      for (const host of ['signer.internal', 'signer.internal:443', 'signer.internal:9999']) {
        const res = await request(app).get('/').set('Host', host).set('Origin', 'https://ops.example.com');
        res.status.should.equal(200);
      }
      const res = await request(app).get('/').set('Host', 'localhost').set('Origin', 'https://signer.internal');
      res.status.should.equal(200);
    });

    let warnStub: sinon.SinonStub;
    let handlerCalls: number;

    const buildApp = (config: Parameters<typeof createHostValidationMiddleware>[0]) => {
      const app = express();
      app.use(createHostValidationMiddleware(config));
      app.post('/api/v2/tbtc/sign', (req, res) => {
        handlerCalls++;
        res.json({ ok: true });
      });
      return app;
    };

    beforeEach(function () {
      handlerCalls = 0;
      warnStub = sinon.stub(console, 'warn');
    });

    afterEach(function () {
      warnStub.restore();
    });

    describe('when enforceHostValidation is true', function () {
      const app = () =>
        buildApp({ allowedHosts: [], allowedOrigins: ['https://ops.example.com/'], enforceHostValidation: true });

      it('allows an allowlisted Host without Origin', async function () {
        const res = await request(app()).post('/api/v2/tbtc/sign').set('Host', 'localhost:3080');
        res.status.should.equal(200);
        res.body.should.eql({ ok: true });
      });

      it('allows an allowlisted Origin, normalizing a configured trailing slash', async function () {
        const res = await request(app())
          .post('/api/v2/tbtc/sign')
          .set('Host', 'localhost:3080')
          .set('Origin', 'https://ops.example.com');
        res.status.should.equal(200);
      });

      it('returns 403 for an unallowlisted Host without reaching the handler', async function () {
        const res = await request(app()).post('/api/v2/tbtc/sign').set('Host', 'unlisted.example:3080');
        res.status.should.equal(403);
        res.body.should.eql({ error: 'Forbidden: Host header not allowed' });
        handlerCalls.should.equal(0);
        warnStub.called.should.be.false();
      });

      it('returns 403 for an unallowlisted Origin', async function () {
        for (const origin of ['http://unlisted.example', 'null']) {
          const res = await request(app())
            .post('/api/v2/tbtc/sign')
            .set('Host', 'localhost:3080')
            .set('Origin', origin);
          res.status.should.equal(403);
          res.body.should.eql({ error: 'Forbidden: Origin header not allowed' });
        }
        handlerCalls.should.equal(0);
      });

      it('returns 403 when Host and Origin are both unlisted', async function () {
        const res = await request(app())
          .post('/api/v2/tbtc/sign')
          .set('Host', 'unlisted.example')
          .set('Origin', 'http://unlisted.example');
        res.status.should.equal(403);
        res.body.should.eql({ error: 'Forbidden: Host header not allowed' });
        handlerCalls.should.equal(0);
      });
    });

    describe('when enforceHostValidation is false (default)', function () {
      const app = () => buildApp({ allowedHosts: [], allowedOrigins: [] });

      it('warns and lets an unallowlisted Host through', async function () {
        const res = await request(app()).post('/api/v2/tbtc/sign').set('Host', 'unlisted.example:3080');
        res.status.should.equal(200);
        handlerCalls.should.equal(1);
        warnStub.calledOnce.should.be.true();
        const message: string = warnStub.firstCall.args[0];
        message.should.startWith('[SECURITY WARNING] Request Host is not allowlisted: "unlisted.example:3080"');
        message.should.containEql('POST /api/v2/tbtc/sign');
      });

      it('warns once per violating header and lets the request through', async function () {
        const res = await request(app())
          .post('/api/v2/tbtc/sign')
          .set('Host', 'unlisted.example')
          .set('Origin', 'http://unlisted.example');
        res.status.should.equal(200);
        handlerCalls.should.equal(1);
        warnStub.callCount.should.equal(2);
        (warnStub.firstCall.args[0] as string).should.startWith('[SECURITY WARNING] Request Host is not allowlisted');
        (warnStub.secondCall.args[0] as string).should.startWith(
          '[SECURITY WARNING] Request Origin is not allowlisted: "http://unlisted.example"'
        );
      });

      it('does not warn for allowlisted requests', async function () {
        const res = await request(app())
          .post('/api/v2/tbtc/sign')
          .set('Host', 'localhost:3080')
          .set('Origin', 'http://localhost:3080');
        res.status.should.equal(200);
        warnStub.called.should.be.false();
      });
    });
  });
});
