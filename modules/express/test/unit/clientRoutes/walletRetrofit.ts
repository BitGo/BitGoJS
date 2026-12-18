import * as assert from 'assert';
import * as sinon from 'sinon';
import { handleV2WalletRetrofit } from '../../../src/clientRoutes';
import type { ExpressApiRouteRequest } from '../../../src/typedRoutes/api';
import { WalletRetrofitResponse } from '../../../src/typedRoutes/api/v2/walletRetrofit';

type RetrofitError = Error & { result?: { keyIds?: unknown }; status?: number };

describe('Wallet Retrofit handler', function () {
  const keychains = {
    userKeychain: { id: 'user-key', source: 'user', type: 'tss', commonKeychain: 'common' },
    backupKeychain: { id: 'backup-key', source: 'backup', type: 'tss', commonKeychain: 'common' },
    bitgoKeychain: { id: 'bitgo-key', source: 'bitgo', type: 'tss', commonKeychain: 'common', isBitGo: true },
  };
  const requestBody = {
    coin: 'tsol',
    id: 'wallet-id',
    otp: '0000000',
    passphrase: 'wallet-passphrase',
    enterprise: 'enterprise-id',
    originalPasscodeEncryptionCode: '654321',
    encryptedMaterial: {
      encryptedUserKey: 'box-a',
      encryptedBackupKey: 'box-b',
      encryptedWalletPassphrase: 'box-d',
    },
  };
  const passwordBody = {
    coin: 'tsol',
    id: 'wallet-id',
    otp: '0000000',
    passphrase: 'new-passphrase',
    enterprise: 'enterprise-id',
    originalPasscodeEncryptionCode: '654321',
    walletPassword: 'wallet-passphrase',
  };

  function makeRequest(walletResult: unknown, finalizationError?: Error) {
    const recreateMpc = sinon.stub().resolves(keychains);
    const retrofitMpcWithPassword = sinon.stub().resolves(keychains);
    const walletsGet = sinon.stub().resolves({ keyIds: () => ['user-key', 'backup-key', 'bitgo-key'] });
    const finalizationRequest = {
      result: sinon.stub(),
      send: sinon.stub(),
    };
    finalizationRequest.send.returns(finalizationRequest);
    if (finalizationError) {
      finalizationRequest.result.rejects(finalizationError);
    } else {
      finalizationRequest.result.resolves(walletResult);
    }
    const bitgo = {
      coin: sinon
        .stub()
        .returns({ keychains: () => ({ recreateMpc, retrofitMpcWithPassword }), wallets: () => ({ get: walletsGet }) }),
      microservicesUrl: sinon.stub().callsFake((path: string) => `https://staging.example${path}`),
      post: sinon.stub().returns(finalizationRequest),
    };
    return {
      bitgo,
      decoded: requestBody,
      finalizationRequest,
      retrofitMpcWithPassword,
      recreateMpc,
      walletsGet,
    };
  }

  it('returns keychains and the finalized wallet from one request', async function () {
    const wallet = { id: 'wallet-id', keys: ['user-key', 'backup-key', 'bitgo-key'], multisigTypeVersion: 'MPCv2' };
    const fixture = makeRequest(wallet);
    // The test fixture supplies the decoded fields consumed by the typed handler.
    const typedRequest = fixture as unknown as ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>;

    const result = await handleV2WalletRetrofit(typedRequest);

    assert.deepStrictEqual(result, { ...keychains, wallet });
    assert.ok(fixture.recreateMpc.calledOnce);
    assert.ok(
      fixture.finalizationRequest.send.calledOnceWith({
        userKeyId: 'user-key',
        backupKeyId: 'backup-key',
        bitGoKeyId: 'bitgo-key',
      })
    );
    assert.ok(fixture.finalizationRequest.result.calledOnce);
    assert.ok(fixture.bitgo.post.calledOnceWith('https://staging.example/api/v2/wallet/wallet-id/retrofit'));

    const decoded = WalletRetrofitResponse[200].decode(result);
    assert.strictEqual(decoded._tag, 'Right');
  });

  it('strips whitespace from wrapped keycard boxes before the ceremony', async function () {
    const wrapped = {
      ...requestBody,
      encryptedMaterial: {
        // Raw line breaks inside the envelope break its JSON parse; the handler must strip them.
        encryptedUserKey: '{"v":2,\n "ct":"a b\nc"}',
        // Surrounding whitespace around an already-valid envelope passes through untouched.
        encryptedBackupKey: ' {"v":2,"ct":"d"} ',
        // A line break inside the ct value breaks the envelope's JSON parse; the handler strips it.
        encryptedWalletPassphrase: '{"v":2,"salt":"s","ct":"e\r\nf"}',
      },
    };
    const fixture = makeRequest({ id: 'wallet-id', multisigTypeVersion: 'MPCv2' });
    // The test fixture supplies the decoded fields consumed by the typed handler.
    const typedRequest = {
      ...fixture,
      decoded: wrapped,
    } as unknown as ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>;

    await handleV2WalletRetrofit(typedRequest);

    const arg = fixture.recreateMpc.firstCall.args[0];
    assert.strictEqual(arg.encryptedMaterial.encryptedUserKey, '{"v":2,"ct":"abc"}');
    assert.strictEqual(arg.encryptedMaterial.encryptedWalletPassphrase, '{"v":2,"salt":"s","ct":"ef"}');
  });

  it('includes new key ids when finalization fails', async function () {
    const finalizationError = Object.assign(new Error('commonKeychain mismatch'), {
      result: { error: 'commonKeychain mismatch' },
      status: 422,
    });
    const fixture = makeRequest(undefined, finalizationError);
    // The test fixture supplies the decoded fields consumed by the typed handler.
    const typedRequest = fixture as unknown as ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>;

    await assert.rejects(
      () => handleV2WalletRetrofit(typedRequest),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        const enrichedError = error as RetrofitError;
        assert.match(enrichedError.message, /userKeyId=user-key/);
        assert.match(enrichedError.message, /backupKeyId=backup-key/);
        assert.match(enrichedError.message, /bitGoKeyId=bitgo-key/);
        assert.deepStrictEqual(enrichedError.result?.keyIds, {
          userKeyId: 'user-key',
          backupKeyId: 'backup-key',
          bitGoKeyId: 'bitgo-key',
        });
        assert.strictEqual(enrichedError.status, 422);
        return true;
      }
    );
  });

  it('runs the password-based retrofit when walletPassword is sent', async function () {
    const wallet = { id: 'wallet-id', keys: ['user-key', 'backup-key', 'bitgo-key'], multisigTypeVersion: 'MPCv2' };
    const fixture = makeRequest(wallet);
    const typedRequest = {
      ...fixture,
      decoded: passwordBody,
    } as unknown as ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>;

    const result = await handleV2WalletRetrofit(typedRequest);

    assert.ok(fixture.walletsGet.calledOnceWith({ id: 'wallet-id' }));
    assert.ok(
      fixture.retrofitMpcWithPassword.calledOnceWith({
        walletId: 'wallet-id',
        userKeychainId: 'user-key',
        backupKeychainId: 'backup-key',
        passphrase: 'wallet-passphrase',
        newPassphrase: 'new-passphrase',
        otp: '0000000',
        enterprise: 'enterprise-id',
        originalPasscodeEncryptionCode: '654321',
      })
    );
    assert.ok(fixture.recreateMpc.notCalled);
    assert.ok(
      fixture.finalizationRequest.send.calledOnceWith({
        userKeyId: 'user-key',
        backupKeyId: 'backup-key',
        bitGoKeyId: 'bitgo-key',
      })
    );

    const decoded = WalletRetrofitResponse[200].decode(result);
    assert.strictEqual(decoded._tag, 'Right');
  });

  it('rejects when both walletPassword and encryptedMaterial are sent', async function () {
    const fixture = makeRequest(undefined);
    const typedRequest = {
      ...fixture,
      decoded: { ...passwordBody, encryptedMaterial: requestBody.encryptedMaterial },
    } as unknown as ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>;

    await assert.rejects(
      () => handleV2WalletRetrofit(typedRequest),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match((error as Error).message, /not both/);
        assert.strictEqual((error as RetrofitError).status, 400);
        return true;
      }
    );
    assert.ok(fixture.recreateMpc.notCalled);
    assert.ok(fixture.retrofitMpcWithPassword.notCalled);
    assert.ok(fixture.walletsGet.notCalled);
    assert.ok(fixture.bitgo.post.notCalled);
  });

  it('rejects when neither walletPassword nor encryptedMaterial is sent', async function () {
    const fixture = makeRequest(undefined);
    const bodyWithoutMaterial = {
      coin: 'tsol',
      id: 'wallet-id',
      otp: '0000000',
      passphrase: 'wallet-passphrase',
      enterprise: 'enterprise-id',
      originalPasscodeEncryptionCode: '654321',
    };
    const typedRequest = {
      ...fixture,
      decoded: bodyWithoutMaterial,
    } as unknown as ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>;

    await assert.rejects(
      () => handleV2WalletRetrofit(typedRequest),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match((error as Error).message, /Missing required field/);
        assert.strictEqual((error as RetrofitError).status, 400);
        return true;
      }
    );
    assert.ok(fixture.recreateMpc.notCalled);
    assert.ok(fixture.retrofitMpcWithPassword.notCalled);
    assert.ok(fixture.walletsGet.notCalled);
    assert.ok(fixture.bitgo.post.notCalled);
  });
});
