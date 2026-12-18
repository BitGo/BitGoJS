/**
 * @prettier
 */
import { logger } from '@bitgo/logger';
import {
  CommitmentShareRecord,
  CreateNetworkConnectionParams,
  CustomCommitmentGeneratingFunction,
  CustomGShareGeneratingFunction,
  CustomKShareGeneratingFunction,
  CustomEddsaMPCv2SigningRound1GeneratingFunction,
  CustomEddsaMPCv2SigningRound2GeneratingFunction,
  CustomEddsaMPCv2SigningRound3GeneratingFunction,
  CustomMPCv2SigningRound1GeneratingFunction,
  CustomMPCv2SigningRound2GeneratingFunction,
  CustomMPCv2SigningRound3GeneratingFunction,
  CustomMuDeltaShareGeneratingFunction,
  CustomPaillierModulusGetterFunction,
  CustomRShareGeneratingFunction,
  CustomSShareGeneratingFunction,
  DeriveAddressOptions,
  EcdsaMPCv2Utils,
  EcdsaUtils,
  EddsaMPCv2Utils,
  EddsaUtils,
  EncryptedSignerShareRecord,
  encryptRsaWithAesGcm,
  GetNetworkPartnersResponse,
  GShare,
  IncorrectPasswordError,
  MPCType,
  multisigTypes,
  Safes,
  ShareType,
  SignShare,
  SShare,
  computeEncryptedSessionDigest,
  TssEcdsaStep1ReturnMessage,
  TssEcdsaStep2ReturnMessage,
  UnsupportedCoinError,
  Wallet,
} from '@bitgo/sdk-core';
import { BitGo, BitGoOptions, Coin, CustomSigningFunction, SignedTransaction, SignedTransactionRequest } from 'bitgo';
import * as bodyParser from 'body-parser';
import debugLib from 'debug';
import express from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import * as _ from 'lodash';
import * as superagent from 'superagent';

// RequestTracer should be extracted into a separate npm package (along with
// the rest of the BitGoJS HTTP request machinery)
import { RequestTracer } from 'bitgo/dist/src/v2/internal/util';

import { Config } from './config';
import { ApiResponseError, BitGoExpressError, ExternalSignerConfigError } from './errors';
import { promises as fs } from 'fs';
import { retryPromise } from './retryPromise';
import { computeConsumedShareKey, getConsumedShareRegistry, isSameFilePath } from './consumedSharesRegistry';
import { SENSITIVE_REQUEST_KEYS } from './sensitiveRequestKeys';
import {
  handleCreateSignerMacaroon,
  handleGetLightningWalletState,
  handleInitLightningWallet,
  handleUnlockLightningWallet,
} from './lightning/lightningSignerRoutes';
import { handlePayLightningInvoice } from './lightning/lightningInvoiceRoutes';
import { handleUpdateLightningWalletCoinSpecific } from './lightning/lightningWalletRoutes';
import { ProxyAgent } from 'proxy-agent';
import { getBitGoTlsPolicy } from './tlsPolicy';
import { isLightningCoinName } from '@bitgo/abstract-lightning';
import { handleLightningWithdraw } from './lightning/lightningWithdrawRoutes';
import createExpressRouter from './typedRoutes';
import { ExpressApiRouteRequest } from './typedRoutes/api';
import { TypedRequestHandler, WrappedRequest, WrappedResponse } from '@api-ts/typed-express-router';

const { version } = require('bitgo/package.json');
const pjson = require('../package.json');
const debug = debugLib('bitgo:express');

const BITGOEXPRESS_USER_AGENT = `BitGoExpress/${pjson.version} BitGoJS/${version}`;

/**
 * Headers from the incoming request that should be forwarded to the BitGo API.
 * Header names must be lowercase (Express normalizes incoming headers to lowercase).
 */
const FORWARDED_HEADERS = ['x-bitgo-otp'];

function handlePing(
  req: ExpressApiRouteRequest<'express.v1.ping' | 'express.ping', 'get'>,
  res: express.Response,
  next: express.NextFunction
) {
  return req.bitgo.ping();
}

function handlePingExpress(req: ExpressApiRouteRequest<'express.v1.pingexpress' | 'express.pingexpress', 'get'>) {
  return {
    status: 'express server is ok!',
  };
}

function handleLogin(req: ExpressApiRouteRequest<'express.v1.login' | 'express.login', 'post'>) {
  const username = req.decoded.username || req.decoded.email;
  const body = req.body;
  body.username = username;
  return req.bitgo.authenticate(body);
}

async function handleDecrypt(req: ExpressApiRouteRequest<'express.v1.decrypt' | 'express.decrypt', 'post'>) {
  return {
    decrypted: await req.bitgo.decrypt(req.body),
  };
}

async function handleEncrypt(req: ExpressApiRouteRequest<'express.v1.encrypt' | 'express.encrypt', 'post'>) {
  return {
    encrypted: await req.bitgo.encrypt(req.body),
  };
}

/**
 * @deprecated
 * @param req
 */
function handleVerifyAddress(
  req: ExpressApiRouteRequest<'express.v1.verifyaddress' | 'express.verifyaddress', 'post'>
) {
  return {
    verified: req.bitgo.verifyAddress(req.body),
  };
}

/**
 * @deprecated
 * @param req
 */
function handleCreateLocalKeyChain(req: ExpressApiRouteRequest<'express.v1.keychain.local', 'post'>) {
  return req.bitgo.keychains().create(req.body);
}

/**
 * @deprecated
 * @param req
 */
function handleDeriveLocalKeyChain(req: ExpressApiRouteRequest<'express.v1.keychain.derive', 'post'>) {
  return req.bitgo.keychains().deriveLocal(req.body);
}

/**
 * @deprecated
 * @param req
 */
function handleCreateWalletWithKeychains(req: ExpressApiRouteRequest<'express.v1.wallet.simplecreate', 'post'>) {
  return req.bitgo.wallets().createWalletWithKeychains(req.body);
}

/**
 * @deprecated
 * @param req
 */
function handleSendCoins(req: express.Request) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.sendCoins(req.body);
    })
    .catch(function (err) {
      err.status = 400;
      throw err;
    })
    .then(function (result) {
      if (result.status === 'pendingApproval') {
        throw apiResponse(202, result);
      }
      return result;
    });
}

/**
 * @deprecated
 * @param req
 */
function handleSendMany(req: express.Request) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.sendMany(req.body);
    })
    .catch(function (err) {
      err.status = 400;
      throw err;
    })
    .then(function (result) {
      if (result.status === 'pendingApproval') {
        throw apiResponse(202, result);
      }
      return result;
    });
}

/**
 * @deprecated
 * @param req
 */
function handleCreateTransaction(req: express.Request) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.createTransaction(req.body);
    })
    .catch(function (err) {
      err.status = 400;
      throw err;
    });
}

/**
 * @deprecated
 * @param req
 */
function handleSignTransaction(req: ExpressApiRouteRequest<'express.v1.wallet.signTransaction', 'post'>) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.signTransaction(req.body);
    });
}

/**
 * @deprecated
 * @param req
 */
function handleShareWallet(req: express.Request) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.shareWallet(req.body);
    });
}

/**
 * @deprecated
 * @param req
 */
function handleAcceptShare(req: ExpressApiRouteRequest<'express.v1.wallet.acceptShare', 'post'>) {
  const params = req.body || {};
  params.walletShareId = req.decoded.shareId;
  return req.bitgo.wallets().acceptShare(params);
}

/**
 * @deprecated
 * @param req
 */
function handleApproveTransaction(req: ExpressApiRouteRequest<'express.v1.pendingapprovals', 'put'>) {
  const params = req.body || {};
  return req.bitgo
    .pendingApprovals()
    .get({ id: req.params.id })
    .then(function (pendingApproval) {
      if (params.state === 'approved') {
        return pendingApproval.approve(params);
      }
      return pendingApproval.reject(params);
    });
}

/**
 * @deprecated
 * @param req
 */
function handleConstructApprovalTx(req: ExpressApiRouteRequest<'express.v1.pendingapproval.constructTx', 'put'>) {
  const params = req.body || {};
  return req.bitgo
    .pendingApprovals()
    .get({ id: req.params.id })
    .then(function (pendingApproval) {
      return pendingApproval.constructApprovalTx(params);
    });
}

/**
 * @deprecated
 * @param req
 */
function handleConsolidateUnspents(req: ExpressApiRouteRequest<'express.v1.wallet.consolidateunspents', 'put'>) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.consolidateUnspents(req.body);
    });
}

/**
 * @deprecated
 * @param req
 */
function handleFanOutUnspents(req: ExpressApiRouteRequest<'express.v1.wallet.fanoutunspents', 'put'>) {
  return req.bitgo
    .wallets()
    .get({ id: req.params.id })
    .then(function (wallet) {
      return wallet.fanOutUnspents(req.body);
    });
}

/**
 * @deprecated
 * @param req
 */
function handleCalculateMinerFeeInfo(req: ExpressApiRouteRequest<'express.calculateminerfeeinfo', 'post'>) {
  return req.bitgo.calculateMinerFeeInfo({
    bitgo: req.bitgo,
    feeRate: req.body.feeRate,
    nP2shInputs: req.body.nP2shInputs,
    nP2pkhInputs: req.body.nP2pkhInputs,
    nP2shP2wshInputs: req.body.nP2shP2wshInputs,
    nOutputs: req.body.nOutputs,
  });
}

/**
 * Builds the API's URL string, optionally building the querystring if parameters exist
 * @param req
 * @return {string}
 */
function createAPIPath(req: express.Request) {
  let apiPath = '/' + req.params[0];
  if (!_.isEmpty(req.query)) {
    // req.params does not contain the querystring, so we take it from the raw req.url.
    // Slice instead of URL parsing to preserve the query bytes exactly as the client sent
    // them (e.g. WHATWG URL would re-encode a raw "'"). The fragment part cannot be
    // forwarded, matching legacy url.parse().search behavior.
    const queryStart = req.url.indexOf('?');
    if (queryStart !== -1) {
      const fragmentStart = req.url.indexOf('#', queryStart);
      apiPath += fragmentStart === -1 ? req.url.slice(queryStart) : req.url.slice(queryStart, fragmentStart);
    }
  }
  return apiPath;
}

/**
 * handle any other V1 API call
 * @deprecated
 * @param req
 * @param res
 * @param next
 */
function handleREST(req: express.Request, res: express.Response, next: express.NextFunction) {
  const method = req.method;
  const bitgo = req.bitgo;
  const bitgoURL = bitgo.url(createAPIPath(req));
  return redirectRequest(bitgo, method, bitgoURL, req, next);
}

/**
 * handle any other V2 API call
 * @param req
 * @param res
 * @param next
 */
function handleV2UserREST(req: express.Request, res: express.Response, next: express.NextFunction) {
  const method = req.method;
  const bitgo = req.bitgo;
  const bitgoURL = bitgo.url('/user' + createAPIPath(req), 2);
  return redirectRequest(bitgo, method, bitgoURL, req, next);
}

/**
 * handle v2 address validation
 * @param req
 */
function handleV2VerifyAddress(req: ExpressApiRouteRequest<'express.verifycoinaddress', 'post'>): { isValid: boolean } {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.params.coin);

  if (coin instanceof Coin.AbstractUtxoCoin) {
    return {
      isValid: coin.isValidAddress(req.decoded.address, req.decoded.supportOldScriptHashVersion),
    };
  }

  if (coin instanceof Coin.Trx) {
    return {
      isValid: coin.isValidAddress(req.decoded.address, { strictBase58: req.decoded.strictBase58 }),
    };
  }

  return {
    isValid: coin.isValidAddress(req.decoded.address),
  };
}

/**
 * handle address canonicalization
 * @param req
 */
function handleCanonicalAddress(req: ExpressApiRouteRequest<'express.canonicaladdress', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  if (!['ltc', 'bch', 'bsv'].includes(coin.getFamily())) {
    throw new Error('only Litecoin/Bitcoin Cash/Bitcoin SV address canonicalization is supported');
  }

  const address = req.body.address;
  const fallbackVersion = req.body.scriptHashVersion; // deprecate
  const version = req.body.version;
  return (coin as Coin.Bch | Coin.Bsv | Coin.Ltc).canonicalAddress(address, version || fallbackVersion);
}

function getWalletPwFromEnv(walletId: string): string {
  const name = `WALLET_${walletId}_PASSPHRASE`;
  const walletPw = process.env[name];
  if (walletPw === undefined) {
    throw new Error(`Could not find wallet passphrase ${name} in environment`);
  }
  return walletPw;
}

/**
 * Returns the wallet passphrase from the environment, or undefined if not set.
 * Unlike getWalletPwFromEnv, this does not throw when the env variable is absent.
 * Use this when the passphrase is optional (e.g. KMS-backed wallets).
 */
function findWalletPwFromEnv(walletId: string): string | undefined {
  return process.env[`WALLET_${walletId}_PASSPHRASE`];
}

async function getEncryptedPrivKey(path: string, walletId: string): Promise<string> {
  const privKeyFile = await fs.readFile(path, { encoding: 'utf8' });
  const encryptedPrivKey = JSON.parse(privKeyFile);
  if (encryptedPrivKey[walletId] === undefined) {
    throw new Error(`Could not find a field for walletId: ${walletId} in ${path}`);
  }
  return encryptedPrivKey[walletId];
}

/**
 * Marks an encrypted share as consumed for this wallet. Each wShare (MuDelta
 * round) and oShare (S round) ciphertext may be used exactly once; a replayed
 * ciphertext throws before the share is used (fail-closed).
 */
function markConsumedShareClosure(
  registryFilePath: string,
  shareType: string,
  encryptedShare: unknown
): (adata: string) => void {
  if (typeof encryptedShare !== 'string' || !encryptedShare) {
    throw new ApiResponseError('Missing encrypted share in request', 400);
  }
  // Cheap pre-checks before the helper runs: an unparseable body or one without string
  // iv/ct would fail decryption anyway, and rejecting it early with a 400 keeps junk
  // requests from ever reaching the registry.
  let envelope: Record<string, unknown>;
  try {
    envelope = JSON.parse(encryptedShare) as Record<string, unknown>;
  } catch {
    throw new ApiResponseError('Invalid encrypted share envelope', 400);
  }
  if (typeof envelope.iv !== 'string' || typeof envelope.ct !== 'string') {
    throw new ApiResponseError('Invalid encrypted share envelope', 400);
  }
  // The registry key is the validated adata (assigned by the SDK helper after AEAD
  // authentication), so re-serialization or byte-level malleation of the envelope
  // cannot mint a fresh key.
  return (adata: string) =>
    getConsumedShareRegistry(registryFilePath).markConsumed(computeConsumedShareKey(shareType, adata));
}

/**
 * Durable single-use consumption of an encrypted offline-signing session blob
 * (EdDSA and ECDSA MPCv2 rounds 2/3). Keys the file-backed ConsumedShareRegistry
 * on the sdk-core canonical session digest so JSON reformulation of the same
 * ciphertext is still rejected, and consumption survives signer restarts.
 * Returns a lazy closure that the sdk-core helper invokes only after the
 * session has decrypted and authenticated (as the MuDelta/S closures do), so
 * junk requests never reach the registry.
 */
function markConsumedOfflineSessionClosure(
  registryFilePath: string,
  shareType: string,
  encryptedSession: unknown
): () => void {
  if (typeof encryptedSession !== 'string' || !encryptedSession) {
    throw new ApiResponseError('Missing encrypted session state in request', 400);
  }
  let digest: string;
  try {
    digest = computeEncryptedSessionDigest(encryptedSession);
  } catch {
    throw new ApiResponseError('Invalid encrypted session envelope', 400);
  }
  return () => getConsumedShareRegistry(registryFilePath).markConsumed(computeConsumedShareKey(shareType, digest));
}

async function decryptPrivKey(bg: BitGo, encryptedPrivKey: string, walletPw: string): Promise<string> {
  try {
    return await bg.decrypt({ password: walletPw, input: encryptedPrivKey });
  } catch (e) {
    if (e instanceof Error && e.name === 'AsyncWorkQueueFullError') {
      throw e;
    }
    const detail = e instanceof Error ? e.message : String(e);
    if (/not valid JSON|unknown envelope version|salt must be|iv must be/i.test(detail)) {
      throw new Error(`Error when trying to decrypt private key: ${detail}`);
    }
    throw new IncorrectPasswordError();
  }
}

export async function handleV2GenerateShareTSS(
  req: ExpressApiRouteRequest<'express.v2.tssshare.generate', 'post'>
): Promise<any> {
  const txRequest = req.body.txRequest ?? req.body.tssParams?.txRequest;
  const walletId =
    txRequest && typeof txRequest === 'object' && !Array.isArray(txRequest) ? txRequest.walletId : undefined;
  if (typeof walletId !== 'string' || !walletId) {
    throw new ApiResponseError('Missing required field: walletId', 400);
  }

  const walletPw = getWalletPwFromEnv(walletId);
  const { signerFileSystemPath } = req.config;

  if (!signerFileSystemPath) {
    throw new Error('Missing required configuration: signerFileSystemPath');
  }
  const registryFilePath = req.config.signerRegistryFilePath ?? `${signerFileSystemPath}.consumedShares.json`;
  if (isSameFilePath(registryFilePath, signerFileSystemPath)) {
    throw new ExternalSignerConfigError(
      'signerRegistryFilePath must not equal signerFileSystemPath — the consumed-share registry would overwrite the encrypted private keys file.'
    );
  }

  const encryptedPrivKey = await getEncryptedPrivKey(signerFileSystemPath, walletId);
  const bitgo = req.bitgo;
  const privKey = await decryptPrivKey(bitgo, encryptedPrivKey, walletPw);
  const coin = bitgo.coin(req.decoded.coin);
  req.body.prv = privKey;
  req.body.walletPassphrase = walletPw;
  try {
    if (coin.getMPCAlgorithm() === MPCType.EDDSA) {
      const isMPCv2 =
        [
          ShareType.EddsaMPCv2Round1.toString(),
          ShareType.EddsaMPCv2Round2.toString(),
          ShareType.EddsaMPCv2Round3.toString(),
        ].includes(req.decoded.sharetype) || req.decoded.sharetype.startsWith('EddsaMPCv2');

      if (isMPCv2) {
        const eddsaMPCv2Utils = new EddsaMPCv2Utils(bitgo, coin);
        switch (req.decoded.sharetype) {
          case ShareType.EddsaMPCv2Round1:
            return await eddsaMPCv2Utils.createOfflineRound1Share(req.body);
          case ShareType.EddsaMPCv2Round2:
            return await eddsaMPCv2Utils.createOfflineRound2Share({
              ...req.body,
              markSessionConsumed: markConsumedOfflineSessionClosure(
                registryFilePath,
                req.decoded.sharetype,
                req.body.encryptedRound1Session
              ),
            });
          case ShareType.EddsaMPCv2Round3:
            return await eddsaMPCv2Utils.createOfflineRound3Share({
              ...req.body,
              markSessionConsumed: markConsumedOfflineSessionClosure(
                registryFilePath,
                req.decoded.sharetype,
                req.body.encryptedRound2Session
              ),
            });
          default:
            throw new Error(
              `Share type ${req.decoded.sharetype} not supported for EdDSA MPCv2, only EddsaMPCv2Round1, EddsaMPCv2Round2 and EddsaMPCv2Round3 is supported.`
            );
        }
      } else {
        const eddsaUtils = new EddsaUtils(bitgo, coin);
        switch (req.decoded.sharetype) {
          case ShareType.Commitment:
            return await eddsaUtils.createCommitmentShareFromTxRequest(req.body);
          case ShareType.R:
            return await eddsaUtils.createRShareFromTxRequest(req.body);
          case ShareType.G:
            return await eddsaUtils.createGShareFromTxRequest(req.body);
          default:
            throw new Error(
              `Share type ${req.decoded.sharetype} not supported, only commitment, G and R share generation is supported.`
            );
        }
      }
    } else if (coin.getMPCAlgorithm() === MPCType.ECDSA) {
      const isMPCv2 = [
        ShareType.MPCv2Round1.toString(),
        ShareType.MPCv2Round2.toString(),
        ShareType.MPCv2Round3.toString(),
      ].includes(req.decoded.sharetype);

      if (isMPCv2) {
        const ecdsaMPCv2Utils = new EcdsaMPCv2Utils(bitgo, coin);
        switch (req.decoded.sharetype) {
          case ShareType.MPCv2Round1:
            return await ecdsaMPCv2Utils.createOfflineRound1Share(req.body);
          case ShareType.MPCv2Round2:
            return await ecdsaMPCv2Utils.createOfflineRound2Share({
              ...req.body,
              markSessionConsumed: markConsumedOfflineSessionClosure(
                registryFilePath,
                req.decoded.sharetype,
                req.body.encryptedRound1Session
              ),
            });
          case ShareType.MPCv2Round3:
            return await ecdsaMPCv2Utils.createOfflineRound3Share({
              ...req.body,
              markSessionConsumed: markConsumedOfflineSessionClosure(
                registryFilePath,
                req.decoded.sharetype,
                req.body.encryptedRound2Session
              ),
            });
          default:
            throw new Error(
              `Share type ${req.decoded.sharetype} not supported for MPCv2, only MPCv2Round1, MPCv2Round2 and MPCv2Round3 is supported.`
            );
        }
      } else {
        const ecdsaUtils = new EcdsaUtils(bitgo, coin);
        switch (req.decoded.sharetype) {
          case ShareType.PaillierModulus:
            return ecdsaUtils.getOfflineSignerPaillierModulus(req.body);
          case ShareType.K:
            return await ecdsaUtils.createOfflineKShare(req.body);
          case ShareType.MuDelta: {
            req.body.markConsumed = markConsumedShareClosure(
              registryFilePath,
              req.decoded.sharetype,
              req.body.encryptedWShare
            );
            return await ecdsaUtils.createOfflineMuDeltaShare(req.body);
          }
          case ShareType.S: {
            req.body.markConsumed = markConsumedShareClosure(
              registryFilePath,
              req.decoded.sharetype,
              req.body.encryptedOShare
            );
            return await ecdsaUtils.createOfflineSShare(req.body);
          }
          default:
            throw new Error(
              `Share type ${req.decoded.sharetype} not supported, only PaillierModulus, K, MUDelta, and S share generation is supported.`
            );
        }
      }
    } else {
      throw new Error(`MPC Algorithm ${coin.getMPCAlgorithm()} is not supported.`);
    }
  } catch (error) {
    logger.error('error while signing wallet transaction', error);
    throw error;
  }
}

export async function handleV2SignTSSWalletTx(req: ExpressApiRouteRequest<'express.wallet.signtxtss', 'post'>) {
  assertWalletIdMatchesRoute(req.decoded.id, req.decoded.txPrebuild?.walletId);
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });

  try {
    return await wallet.ensureCleanSigSharesAndSignTransaction(createTSSSendParams(req, wallet));
  } catch (error) {
    logger.error('error while signing wallet transaction', error);
    throw error;
  }
}

/**
 * This route is used to sign while external express signer is enabled
 */
export async function handleV2Sign(req: ExpressApiRouteRequest<'express.v2.coin.sign', 'post'>) {
  const walletId = req.body.txPrebuild?.walletId;

  if (!walletId) {
    throw new Error('Missing required field: walletId');
  }

  const walletPw = getWalletPwFromEnv(walletId);
  const { signerFileSystemPath } = req.config;

  if (!signerFileSystemPath) {
    throw new Error('Missing required configuration: signerFileSystemPath');
  }

  const encryptedPrivKey = await getEncryptedPrivKey(signerFileSystemPath, walletId);
  const bitgo = req.bitgo;
  let privKey = await decryptPrivKey(bitgo, encryptedPrivKey, walletPw);
  const coin = bitgo.coin(req.decoded.coin);
  if (req.body.derivationSeed) {
    privKey = coin.deriveKeyWithSeed({ key: privKey, seed: req.body.derivationSeed }).key;
  }
  try {
    return await coin.signTransaction({ ...req.body, prv: privKey });
  } catch (error) {
    logger.error('error while signing wallet transaction', error);
    throw error;
  }
}

export async function handleV2OFCSignPayloadInExtSigningMode(
  req: ExpressApiRouteRequest<'express.v2.ofc.extSignPayload', 'post'>
): Promise<{ payload: string; signature: string }> {
  const walletId = req.body.walletId;
  const payload = req.body.payload;
  const bodyWalletPassphrase = req.body.walletPassphrase;
  const ofcCoinName = 'ofc';

  if (!payload) {
    throw new ApiResponseError('Missing required field: payload', 400);
  }

  if (!walletId) {
    throw new ApiResponseError('Missing required field: walletId', 400);
  }

  // fetch the password for the given walletId from the body or the env. This is required for decrypting the private key that belongs to that wallet.
  const walletPw = bodyWalletPassphrase || getWalletPwFromEnv(walletId);

  const { signerFileSystemPath } = req.config;
  if (!signerFileSystemPath) {
    throw new ApiResponseError('Missing required configuration: signerFileSystemPath', 500);
  }
  // get the encrypted private key from the local JSON file (encryptedPrivKeys.json) (populated using fetchEncryptedPrivateKeys.ts)
  const encryptedPrivKey = await getEncryptedPrivKey(signerFileSystemPath, walletId);

  const bitgo = req.bitgo;

  // decrypt the encrypted private key using the wallet pwd
  const privKey = await decryptPrivKey(bitgo, encryptedPrivKey, walletPw);

  // create a BaseCoin instance for 'ofc'
  const coin = bitgo.coin(ofcCoinName);

  // stringify the payload if not already a string
  const stringifiedPayload = typeof payload === 'string' ? payload : JSON.stringify(payload);

  try {
    // sign the message using the decrypted private key
    const signature = (await coin.signMessage({ prv: privKey }, stringifiedPayload)).toString('hex');
    return {
      payload: stringifiedPayload,
      signature,
    };
  } catch (error) {
    logger.error('Error while signing message', error);
    throw error;
  }
}

export async function handleV2OFCSignPayload(
  req: ExpressApiRouteRequest<'express.ofc.signPayload', 'post'>
): Promise<{ payload: string; signature: string }> {
  const { walletId, payload, walletPassphrase: bodyWalletPassphrase } = req.decoded;
  const ofcCoinName = 'ofc';

  // If the externalSignerUrl is set, forward the request to the express server hosted on the externalSignerUrl
  const externalSignerUrl = req.config?.externalSignerUrl;
  if (externalSignerUrl) {
    const { body: payloadWithSignature } = await retryPromise(
      () =>
        superagent
          .post(`${externalSignerUrl}/api/v2/ofc/signPayload`)
          .type('json')
          .send({ walletId: walletId, payload: payload }),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return payloadWithSignature;
  }

  const bitgo = req.bitgo;

  // This is to set us up for multiple trading accounts per enterprise
  const wallet = await bitgo.coin(ofcCoinName).wallets().get({ id: walletId });

  if (wallet === undefined) {
    throw new ApiResponseError(`Could not find OFC wallet ${walletId}`, 404);
  }

  // Prefer the passphrase from the request body; fall back to the env var.
  // If neither is present, pass undefined — signPayload() routes to KMS internally.
  const walletPassphrase = bodyWalletPassphrase ?? findWalletPwFromEnv(wallet.id());
  const tradingAccount = wallet.toTradingAccount();
  const stringifiedPayload = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const signature = await tradingAccount.signPayload({
    payload: stringifiedPayload,
    walletPassphrase,
  });
  return {
    payload: stringifiedPayload,
    signature,
  };
}

/**
 * handle new wallet creation
 * @param req
 */
export async function handleV2GenerateWallet(req: ExpressApiRouteRequest<'express.wallet.generate', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const result = await coin.wallets().generateWallet(req.decoded);
  if ((req.decoded.includeKeychains as any) === false) {
    return result.wallet.toJSON();
  }
  return { ...result, wallet: result.wallet.toJSON() };
}

/**
 * One-shot Wallet Safe creation: initialize → local root-key ceremonies → finalize.
 */
export async function handleV2GenerateSafe(
  req: ExpressApiRouteRequest<'express.v2.safes.generate', 'post'>
): Promise<any> {
  const safes = new Safes(req.bitgo, req.decoded.enterpriseId);
  if (req.decoded.multisigRoots !== undefined && req.decoded.backupKeyProvider !== undefined) {
    throw new ApiResponseError('backupKeyProvider and multisigRoots are mutually exclusive', 400);
  }
  const { safe } = await safes.generateSafe({
    label: req.decoded.label,
    passphrase: req.decoded.passphrase,
    ...(req.decoded.multisigRoots === undefined ? {} : { multisigRoots: req.decoded.multisigRoots }),
    ...(req.decoded.backupKeyProvider === undefined ? {} : { backupKeyProvider: req.decoded.backupKeyProvider }),
  });
  return safe.toJSON();
}

/**
 * Mint a hot child wallet from a Wallet Safe (onchain hardened derive or TSS ceremony).
 */
export async function handleV2GenerateSafeWallet(
  req: ExpressApiRouteRequest<'express.v2.safes.wallet.generate', 'post'>
) {
  const safes = new Safes(req.bitgo, req.decoded.enterpriseId);
  const safe = await safes.get({ id: req.decoded.safeId });
  const wallet = await safe.createWallet({
    coin: req.decoded.coin,
    label: req.decoded.label,
    passphrase: req.decoded.passphrase,
    multisigType: req.decoded.multisigType,
  });
  return wallet.toJSON();
}

/**
 * Phase-2-only Safe key ceremonies for an already-initialized safe.
 */
export async function handleV2GenerateSafeKeys(req: ExpressApiRouteRequest<'express.v2.safes.keys.generate', 'post'>) {
  const safes = new Safes(req.bitgo, req.decoded.enterpriseId);
  if (req.decoded.multisigRoots !== undefined && req.decoded.backupKeyProvider !== undefined) {
    throw new ApiResponseError('backupKeyProvider and multisigRoots are mutually exclusive', 400);
  }
  const created = await safes.createSafeKeys({
    label: '',
    passphrase: req.decoded.passphrase,
    safeId: req.decoded.safeId,
    enabledRootSlots: req.decoded.enabledRootSlots,
    multisigRoots: req.decoded.multisigRoots,
    backupKeyProvider: req.decoded.backupKeyProvider,
    externalBackupSlots: req.decoded.externalBackupSlots,
  });
  // The root triplets are client-side keycard material (encrypted private keys); the express
  // wire contract stays the documented one — only the root key ids.
  return { rootKeys: created.rootKeys };
}

/**
 * Independently verify newly created address(es) against client-supplied trusted keychains.
 *
 * "Bring your own trusted keys": the caller passes keychains it holds independently, and we
 * locally re-derive each created address and compare it to what the service returned. Because the
 * keys do not come from the service, a match is an independent correctness guarantee (unlike the
 * SDK's built-in check, which verifies using service-fetched keys). Throws on any mismatch.
 *
 * The caller opted in by supplying the keychains, so if the coin/wallet does not support local
 * derivation we surface that as an error rather than silently skipping the requested verification.
 */
/**
 * The fields of a created address we read to re-derive it. `wallet.createAddress` is typed `any`
 * in the SDK and returns either a single address or `{ addresses: [...] }`, so we model just the
 * subset we consume and reuse {@link DeriveAddressOptions} types for the derivation inputs.
 */
type CreatedAddress = {
  address?: unknown;
  index?: unknown;
  chain?: number;
  format?: DeriveAddressOptions['format'];
  baseAddress?: string;
  coinSpecific?: DeriveAddressOptions['coinSpecific'];
};
type CreateAddressResult = CreatedAddress & { addresses?: CreatedAddress[] };

async function verifyCreatedAddressesWithTrustedKeys(
  coin: ReturnType<BitGo['coin']>,
  wallet: Wallet,
  result: CreateAddressResult,
  trustedKeychains: ({ pub: string } | { commonKeychain: string })[]
): Promise<void> {
  const addresses = Array.isArray(result?.addresses) ? result.addresses : [result];
  const walletCoinSpecific = (wallet.coinSpecific?.() ?? {}) as { walletVersion?: number; baseAddress?: string };

  for (const addr of addresses) {
    if (!addr || typeof addr.address !== 'string' || typeof addr.index !== 'number') {
      continue;
    }
    // The caller opted in, so any derivation failure (e.g. an unsupported coin) must surface as a
    // 400 rather than the default 500 — hence we map derivation errors and mismatches alike to 400.
    try {
      const derived = await coin.deriveAddress({
        keychains: trustedKeychains,
        index: addr.index,
        chain: addr.chain,
        format: addr.format,
        walletVersion: walletCoinSpecific.walletVersion,
        baseAddress: addr.baseAddress ?? walletCoinSpecific.baseAddress,
        coinSpecific: addr.coinSpecific,
      });
      if (derived.address !== addr.address) {
        throw new ApiResponseError(
          `address verification failed: service returned ${addr.address} but trusted keychains derive ${derived.address}`,
          400
        );
      }
    } catch (e) {
      if (e instanceof ApiResponseError) {
        throw e;
      }
      throw new ApiResponseError(
        `address verification with trusted keychains failed for ${addr.address}: ${(e as Error).message}`,
        400
      );
    }
  }
}

/**
 * handle new address creation
 * @param req
 */
export async function handleV2CreateAddress(req: ExpressApiRouteRequest<'express.v2.wallet.createAddress', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  const result = await wallet.createAddress(req.decoded);

  // Opt-in, per-request: if the caller supplied trusted keychains, independently verify the
  // created address(es) before returning. No effect on requests that omit trustedKeychains.
  // Token (e.g. SPL) deposit addresses derive differently (associated token account) and are not
  // verified here yet — that lands once token derivation (WCN-1054) is available on this path.
  const trustedKeychains = req.decoded.trustedKeychains;
  if (trustedKeychains && trustedKeychains.length > 0 && !req.decoded.onToken) {
    await verifyCreatedAddressesWithTrustedKeys(coin, wallet, result, trustedKeychains);
  }
  return result;
}

/**
 * handle v2 verifyKey - verify that user-held TSS key material belongs to a wallet
 * @param req
 */
export async function handleV2VerifyKey(req: ExpressApiRouteRequest<'express.v2.wallet.verifyKey', 'post'>) {
  const coin = req.bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  try {
    return await wallet.verifyKey({ prv: req.decoded.prv });
  } catch (e) {
    // errors with a meaningful HTTP status (e.g. the keychain fetch inside wallet.verifyKey)
    // surface it instead of being masked as a 400
    if (e instanceof Error && typeof (e as ApiResponseError).status === 'number') {
      throw e;
    }
    // transport-level failures (DNS, connection refused, TLS) carry a system `code` instead;
    // they are infrastructure errors, not malformed input
    if (e instanceof Error && typeof (e as NodeJS.ErrnoException).code === 'string') {
      throw e;
    }
    throw new ApiResponseError(e instanceof Error ? e.message : String(e), 400);
  }
}

/**
 * handle v2 isWalletAddress - verify if an address belongs to a wallet
 * @param req
 */
export async function handleV2IsWalletAddress(
  req: ExpressApiRouteRequest<'express.v2.wallet.isWalletAddress', 'post'>
) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return await wallet.baseCoin.isWalletAddress(req.decoded as any);
}

/**
 * handle v2 deriveAddress - locally derive and return a wallet receive address from a
 * derivation path, using public key material only.
 *
 * Offline by design: operates purely on the request body (keychains + chain/index), with no
 * `wallets().get` lookup and no network access. The inverse of {@link handleV2IsWalletAddress}.
 * @param req
 */
export async function handleV2DeriveAddress(req: ExpressApiRouteRequest<'express.v2.address.derive', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  return await coin.deriveAddress(req.decoded as any);
}

/**
 * handle v2 approve transaction
 * @param req
 */
async function handleV2PendingApproval(req: ExpressApiRouteRequest<'express.pendingapprovals', 'put'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const params = req.body || {};
  const pendingApproval = await coin.pendingApprovals().get({ id: req.decoded.id });
  if (params.state === 'approved') {
    return pendingApproval.approve(params);
  }
  return pendingApproval.reject(params);
}

/**
 * create a keychain
 * @param req
 */
export function handleV2CreateLocalKeyChain(req: ExpressApiRouteRequest<'express.keychain.local', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.params.coin);
  return coin.keychains().create(req.body);
}

/**
 * Normalizes a pasted keycard box value before decryption.
 *
 * KeyCard PDFs wrap long box values across lines, so a pasted box can carry line breaks and
 * stray spaces inside the envelope. Whitespace is never meaningful in these envelopes (every
 * field is base64/hex), but it breaks the envelope's JSON parse. Only strip it as a fallback
 * when the raw value fails to parse, so valid envelopes — including ones whose adata contains
 * meaningful whitespace — pass through byte-for-byte. Mirrors key-card's normalizeSectionValue.
 * @param box
 */
function normalizeKeycardBox(box: string): string {
  try {
    JSON.parse(box);
    return box;
  } catch {
    return box.replace(/\s+/g, '');
  }
}

/**
 * Retrofit a wallet's MPCv1 keys to MPCv2. Runs the MPCv2 key ceremony locally, uploads the new
 * keychains, then finalizes the wallet key swap through Wallet Platform before returning.
 *
 * The MPCv1 seed material arrives in one of two forms: the wallet's keycard material
 * (encryptedMaterial) or the current wallet password (walletPassword), with which the wallet's
 * stored user and backup keys are fetched from the server and decrypted. Exactly one must be sent.
 *
 * The wallet's passcodeEncryptionCode is fetched server-side via passcoderecovery, which requires
 * an unlocked login session: the request must carry a short-lived access token and a valid otp
 * (long-lived API tokens lack the required user_manage scope).
 * @param req
 */
export async function handleV2WalletRetrofit(req: ExpressApiRouteRequest<'express.wallet.retrofit', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const { id: walletId, walletPassword, encryptedMaterial, ...params } = req.decoded;
  if (walletPassword && encryptedMaterial) {
    throw new ApiResponseError('Send either walletPassword or encryptedMaterial, not both', 400);
  }
  let keychains;
  if (walletPassword) {
    const wallet = await coin.wallets().get({ id: walletId });
    const keyIds = wallet.keyIds();
    keychains = await coin.keychains().retrofitMpcWithPassword({
      walletId,
      userKeychainId: keyIds[0],
      backupKeychainId: keyIds[1],
      passphrase: walletPassword,
      newPassphrase: params.passphrase,
      otp: params.otp,
      enterprise: params.enterprise,
      originalPasscodeEncryptionCode: params.originalPasscodeEncryptionCode,
    });
  } else if (encryptedMaterial) {
    const normalizedMaterial = _.mapValues(encryptedMaterial, normalizeKeycardBox);
    keychains = await coin.keychains().recreateMpc({ ...params, encryptedMaterial: normalizedMaterial, walletId });
  } else {
    throw new ApiResponseError('Missing required field: walletPassword or encryptedMaterial', 400);
  }
  const keyIds = {
    userKeyId: keychains.userKeychain.id,
    backupKeyId: keychains.backupKeychain.id,
    bitGoKeyId: keychains.bitgoKeychain.id,
  };

  try {
    const wallet = await bitgo
      .post(bitgo.microservicesUrl(`/api/v2/wallet/${walletId}/retrofit`))
      .send(keyIds)
      .result();
    return { ...keychains, wallet };
  } catch (error) {
    const cause = error as {
      message?: string;
      name?: string;
      response?: unknown;
      result?: unknown;
      status?: number;
    };
    const message = `Wallet key finalization failed after keychain recreation (${Object.entries(keyIds)
      .map(([name, id]) => `${name}=${id}`)
      .join(', ')}). ${cause.message ?? String(error)}`;
    const enrichedError = new Error(message);
    enrichedError.name = cause.name ?? 'RetrofitFinalizationError';
    const result =
      typeof cause.result === 'object' && cause.result !== null ? (cause.result as Record<string, unknown>) : {};
    Object.assign(enrichedError, {
      response: cause.response,
      result: { ...result, error: message, keyIds },
      status: cause.status ?? 502,
    });
    throw enrichedError;
  }
}

/**
 * handle wallet share
 * @param req
 */
export async function handleV2ShareWallet(req: ExpressApiRouteRequest<'express.wallet.share', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.shareWallet(req.decoded);
}

/**
 * handle accept wallet share
 * @param req
 */
async function handleV2AcceptWalletShare(req: express.Request) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.params.coin);
  const params = _.extend({}, req.body, { walletShareId: req.params.id });
  return coin.wallets().acceptShare(params);
}

/**
 * Ensure a prebuild cannot direct a wallet route to sign for a different wallet.
 */
function assertWalletIdMatchesRoute(routeWalletId: string, prebuildWalletId: string | undefined): void {
  if (prebuildWalletId !== undefined && prebuildWalletId !== routeWalletId) {
    throw new ApiResponseError('Wallet ID in txPrebuild does not match the route wallet ID', 400);
  }
}

/**
 * handle wallet sign transaction
 */
async function handleV2SignTxWallet(req: ExpressApiRouteRequest<'express.wallet.signtx', 'post'>) {
  assertWalletIdMatchesRoute(req.decoded.id, req.decoded.txPrebuild?.walletId);
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  try {
    return await wallet.signTransaction(createSendParams(req));
  } catch (error) {
    logger.error('error while signing wallet transaction', error);
    throw error;
  }
}

/**
 * handle sign transaction
 * @param req
 */
async function handleV2SignTx(req: ExpressApiRouteRequest<'express.signtx', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  try {
    return await coin.signTransaction(req.decoded);
  } catch (error) {
    logger.error('error while signing the transaction', error);
    throw error;
  }
}

/**
 * handle wallet recover token
 * @param req
 */
async function handleV2RecoverToken(req: ExpressApiRouteRequest<'express.wallet.recovertoken', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.params.coin);

  const wallet = await coin.wallets().get({ id: req.params.id });
  return wallet.recoverToken(req.body);
}

/**
 * handle wallet fanout unspents
 * @param req
 */
async function handleV2ConsolidateUnspents(req: ExpressApiRouteRequest<'express.wallet.consolidateunspents', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.consolidateUnspents(createSendParams(req));
}

/**
 * Handle Wallet Account Consolidation.
 *
 * @param req
 */
export async function handleV2ConsolidateAccount(
  req: ExpressApiRouteRequest<'express.wallet.consolidateaccount', 'post'>
) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);

  if (req.body.consolidateAddresses && !_.isArray(req.body.consolidateAddresses)) {
    throw new Error('consolidate address must be an array of addresses');
  }

  if (!coin.allowsAccountConsolidations()) {
    throw new Error('invalid coin selected');
  }

  const wallet = await coin.wallets().get({ id: req.decoded.id });

  let result: any;
  try {
    if (wallet._wallet.multisigType === multisigTypes.tss) {
      result = await wallet.sendAccountConsolidations(createTSSSendParams(req, wallet));
    } else {
      result = await wallet.sendAccountConsolidations(createSendParams(req));
    }
  } catch (err) {
    err.status = 400;
    throw err;
  }

  // we had failures to handle
  if (result.failure.length && result.failure.length > 0) {
    let msg = '';
    let status = 202;

    if (result.success.length && result.success.length > 0) {
      // but we also had successes
      msg = `Transactions failed: ${result.failure.length} and succeeded: ${result.success.length}`;
    } else {
      // or in this case only failures
      status = 400;
      msg = `All transactions failed`;
    }

    throw apiResponse(status, result, msg);
  }

  return result;
}

/**
 * handle wallet fanout unspents
 * @param req
 */
async function handleV2FanOutUnspents(req: ExpressApiRouteRequest<'express.wallet.fanoutunspents', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.fanoutUnspents(createSendParams(req));
}

/**
 * handle wallet sweep
 * @param req
 */
async function handleV2Sweep(req: ExpressApiRouteRequest<'express.wallet.sweep', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.sweep(createSendParams(req));
}

/**
 * handle CPFP accelerate transaction creation
 * @param req
 */
async function handleV2AccelerateTransaction(req: ExpressApiRouteRequest<'express.wallet.acceleratetx', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.accelerateTransaction(createSendParams(req));
}

function cloneRequestBody(req: express.Request) {
  return req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body) ? { ...req.body } : req.body;
}

function createSendParams(req: express.Request) {
  if (req.config?.externalSignerUrl !== undefined) {
    return {
      ...req.body,
      customSigningFunction: createCustomSigningFunction(req.config.externalSignerUrl),
    };
  } else {
    return cloneRequestBody(req);
  }
}

function createTSSSendParams(req: express.Request, wallet: Wallet) {
  if (req.config?.externalSignerUrl !== undefined) {
    const coin = req.bitgo.coin(req.params.coin);
    if (coin.getMPCAlgorithm() === MPCType.EDDSA) {
      if (wallet._wallet.multisigTypeVersion === 'MPCv2') {
        return {
          ...req.body,
          customEddsaMPCv2SigningRound1GenerationFunction: createCustomEddsaMPCv2SigningRound1Generator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customEddsaMPCv2SigningRound2GenerationFunction: createCustomEddsaMPCv2SigningRound2Generator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customEddsaMPCv2SigningRound3GenerationFunction: createCustomEddsaMPCv2SigningRound3Generator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
        };
      } else {
        return {
          ...req.body,
          customCommitmentGeneratingFunction: createCustomCommitmentGenerator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customRShareGeneratingFunction: createCustomRShareGenerator(req.config.externalSignerUrl, req.params.coin),
          customGShareGeneratingFunction: createCustomGShareGenerator(req.config.externalSignerUrl, req.params.coin),
        };
      }
    } else if (coin.getMPCAlgorithm() === MPCType.ECDSA) {
      if (wallet._wallet.multisigTypeVersion === 'MPCv2') {
        return {
          ...req.body,
          customMPCv2SigningRound1GenerationFunction: createCustomMPCv2SigningRound1Generator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customMPCv2SigningRound2GenerationFunction: createCustomMPCv2SigningRound2Generator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customMPCv2SigningRound3GenerationFunction: createCustomMPCv2SigningRound3Generator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
        };
      } else {
        return {
          ...req.body,
          customPaillierModulusGeneratingFunction: createCustomPaillierModulusGetter(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customKShareGeneratingFunction: createCustomKShareGenerator(req.config.externalSignerUrl, req.params.coin),
          customMuDeltaShareGeneratingFunction: createCustomMuDeltaShareGenerator(
            req.config.externalSignerUrl,
            req.params.coin
          ),
          customSShareGeneratingFunction: createCustomSShareGenerator(req.config.externalSignerUrl, req.params.coin),
        };
      }
    } else {
      throw new Error(`MPC Algorithm ${coin.getMPCAlgorithm()} is not supported.`);
    }
  } else {
    return cloneRequestBody(req);
  }
}

/**
 * handle send one
 * @param req
 */
async function handleV2SendOne(req: ExpressApiRouteRequest<'express.wallet.sendcoins', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const reqId = new RequestTracer();
  const wallet = await coin.wallets().get({ id: req.decoded.id, reqId });
  req.body.reqId = reqId;

  // Validate eip1559: reject partial objects, normalize empty objects to undefined
  if (req.body.eip1559) {
    const { maxFeePerGas, maxPriorityFeePerGas } = req.body.eip1559;
    const hasMax = maxFeePerGas !== undefined;
    const hasPriority = maxPriorityFeePerGas !== undefined;
    if (hasMax && !hasPriority) {
      throw new ApiResponseError('eip1559 missing maxPriorityFeePerGas', 400);
    }
    if (hasPriority && !hasMax) {
      throw new ApiResponseError('eip1559 missing maxFeePerGas', 400);
    }
    // Normalize empty object to undefined for server-side auto-estimation
    if (!hasMax && !hasPriority) {
      req.body.eip1559 = undefined;
    }
  }

  let result;
  try {
    result = await wallet.send(createSendParams(req));
  } catch (err) {
    err.status = 400;
    throw err;
  }
  if (result.status === 'pendingApproval') {
    throw apiResponse(202, result);
  }
  return result;
}

/**
 * handle send many
 * @param req
 */
async function handleV2SendMany(req: ExpressApiRouteRequest<'express.wallet.sendmany', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const reqId = new RequestTracer();
  const wallet = await coin.wallets().get({ id: req.decoded.id, reqId });
  req.body.reqId = reqId;

  // Validate eip1559: reject partial objects, normalize empty objects to undefined
  if (req.body.eip1559) {
    const { maxFeePerGas, maxPriorityFeePerGas } = req.body.eip1559;
    const hasMax = maxFeePerGas !== undefined;
    const hasPriority = maxPriorityFeePerGas !== undefined;
    if (hasMax && !hasPriority) {
      throw new ApiResponseError('eip1559 missing maxPriorityFeePerGas', 400);
    }
    if (hasPriority && !hasMax) {
      throw new ApiResponseError('eip1559 missing maxFeePerGas', 400);
    }
    // Normalize empty object to undefined for server-side auto-estimation
    if (!hasMax && !hasPriority) {
      req.body.eip1559 = undefined;
    }
  }

  let result;
  try {
    if (wallet._wallet.multisigType === 'tss') {
      result = await wallet.sendMany(createTSSSendParams(req, wallet));
    } else {
      result = await wallet.sendMany(createSendParams(req));
    }
  } catch (err) {
    err.status = 400;
    throw err;
  }
  if (result.status === 'pendingApproval') {
    throw apiResponse(202, result);
  }
  return result;
}

/**
 * handle get account resources
 * @param req
 */
export async function handleV2AccountResources(
  req: ExpressApiRouteRequest<'express.v2.wallet.getaccountresources', 'post'>
) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.getAccountResources({
    addresses: req.decoded.addresses,
    destinationAddress: req.decoded.destinationAddress,
  });
}

/**
 * handle get resource delegations
 * @param req
 */
export async function handleV2ResourceDelegations(
  req: ExpressApiRouteRequest<'express.v2.wallet.resourcedelegations', 'get'>
) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const wallet = await coin.wallets().get({ id: req.decoded.id });
  return wallet.getResourceDelegations({
    type: req.decoded.type,
    resource: req.decoded.resource,
    limit: req.decoded.limit,
    nextBatchPrevId: req.decoded.nextBatchPrevId,
  });
}

/**
 * Shared handler for bulk resource management (delegation / undelegation).
 * Builds, signs, and sends one on-chain transaction per entry.
 */
async function handleV2ResourceManagement(
  type: 'delegateResource' | 'undelegateResource',
  req:
    | ExpressApiRouteRequest<'express.v2.wallet.delegateresources', 'post'>
    | ExpressApiRouteRequest<'express.v2.wallet.undelegateresources', 'post'>
) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);

  if (type === 'delegateResource') {
    const decoded = (req as ExpressApiRouteRequest<'express.v2.wallet.delegateresources', 'post'>).decoded;
    if (!Array.isArray(decoded.delegations) || decoded.delegations.length === 0) {
      throw new Error('delegations must be a non-empty array');
    }
  } else {
    const decoded = (req as ExpressApiRouteRequest<'express.v2.wallet.undelegateresources', 'post'>).decoded;
    if (!Array.isArray(decoded.undelegations) || decoded.undelegations.length === 0) {
      throw new Error('undelegations must be a non-empty array');
    }
  }

  if (!coin.supportsResourceDelegation()) {
    throw new Error(`${coin.getFamily()} does not support resource delegation`);
  }

  const wallet = await coin.wallets().get({ id: req.decoded.id });

  let result: any;
  try {
    const params = wallet._wallet.multisigType === 'tss' ? createTSSSendParams(req, wallet) : createSendParams(req);
    result =
      type === 'delegateResource'
        ? await wallet.sendResourceDelegations(params)
        : await wallet.sendResourceUndelegations(params);
  } catch (err) {
    // Surface unexpected errors as 400 rather than 500
    err.status = 400;
    throw err;
  }

  // Handle partial success / failure
  if (result.failure.length > 0) {
    let msg = '';
    let status = 202;

    if (result.success.length > 0) {
      msg = `Transactions failed: ${result.failure.length} and succeeded: ${result.success.length}`;
    } else {
      status = 400;
      msg = `All transactions failed`;
    }

    throw apiResponse(status, result, msg);
  }

  return result;
}

/**
 * Handle bulk resource delegation (e.g. TRX ENERGY/BANDWIDTH delegation).
 * Builds, signs, and sends one on-chain delegation transaction per entry in req.body.delegations.
 * @param req
 */
export async function handleV2DelegateResources(
  req: ExpressApiRouteRequest<'express.v2.wallet.delegateresources', 'post'>
) {
  return handleV2ResourceManagement('delegateResource', req);
}

/**
 * Handle bulk resource undelegation (e.g. TRX ENERGY/BANDWIDTH undelegation).
 * Builds, signs, and sends one on-chain undelegation transaction per entry in req.body.undelegations.
 * @param req
 */
export async function handleV2UndelegateResources(
  req: ExpressApiRouteRequest<'express.v2.wallet.undelegateresources', 'post'>
) {
  return handleV2ResourceManagement('undelegateResource', req);
}

/**
 *  payload meant for prebuildAndSignTransaction() in sdk-core which
 * validates the payload and makes the appropriate request to WP to
 * build, sign, and send a tx.
 * - sends request to Platform to build the transaction
 * - signs with user key
 * - request signature from the second key (BitGo HSM)
 * - send/broadcast transaction
 * @param req where req.body is {@link PrebuildAndSignTransactionOptions}
 */
export async function handleV2PrebuildAndSignTransaction(
  req: ExpressApiRouteRequest<'express.v2.wallet.prebuildandsigntransaction', 'post'>
): Promise<SignedTransactionRequest> {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const reqId = new RequestTracer();
  const wallet = await coin.wallets().get({ id: req.decoded.id, reqId });
  req.body.reqId = reqId;
  let result;
  try {
    result = await wallet.prebuildAndSignTransaction(createSendParams(req));
  } catch (err) {
    err.status = 400;
    throw err;
  }
  return result;
}

/**
 * Enables tokens on a wallet
 * @param req
 */
export async function handleV2EnableTokens(req: ExpressApiRouteRequest<'express.v2.wallet.enableTokens', 'post'>) {
  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.decoded.coin);
  const reqId = new RequestTracer();
  const wallet = await coin.wallets().get({ id: req.decoded.id, reqId });
  req.body.reqId = reqId;
  try {
    return wallet.sendTokenEnablements(createSendParams(req));
  } catch (err) {
    err.status = 400;
    throw err;
  }
}

/**
 * Handle Update Wallet
 * @param req
 */
export async function handleWalletUpdate(
  req: ExpressApiRouteRequest<'express.wallet.update', 'put'>
): Promise<unknown> {
  // If it's a lightning coin, use the lightning-specific handler
  if (isLightningCoinName(req.decoded.coin)) {
    return handleUpdateLightningWalletCoinSpecific(req);
  }

  const bitgo = req.bitgo;
  const coin = bitgo.coin(req.params.coin);
  // For non-lightning coins, directly update the wallet
  const wallet = await coin.wallets().get({ id: req.params.id });
  return await bitgo.put(wallet.url()).send(req.body).result();
}

/**
 * Changes a keychain's passphrase, re-encrypting the key to a new password
 * @param req
 */
export async function handleKeychainChangePassword(
  req: ExpressApiRouteRequest<'express.keychain.changePassword', 'post'>
): Promise<unknown> {
  const { oldPassword, newPassword, otp, coin: coinName, id } = req.decoded;
  const reqId = new RequestTracer();

  const bitgo = req.bitgo;
  const coin = bitgo.coin(coinName);

  if (otp) {
    await bitgo.unlock({ otp });
  }

  const keychain = await coin.keychains().get({
    id: id,
    reqId,
  });

  if (!keychain) {
    throw new ApiResponseError(`Keychain ${req.params.id} not found`, 404);
  }

  // OFC wallet supports multiple keys (one per spender) on a single keychain.
  const isMultiUserKey = (keychain.coinSpecific?.[coinName]?.['features'] ?? []).includes('multi-user-key');
  if (isMultiUserKey && !keychain.pub) {
    throw new ApiResponseError(
      `Unexpected missing field "keychain.pub". Please contact support@bitgo.com for more details`,
      500
    );
  }

  const updatedKeychain = await coin.keychains().updateSingleKeychainPassword({
    keychain,
    oldPassword,
    newPassword,
  });

  return bitgo.put(coin.url(`/key/${updatedKeychain.id}`)).send({
    encryptedPrv: updatedKeychain.encryptedPrv,
    pub: keychain.pub,
  });
}

/**
 * handle any other API call
 * @param req
 * @param res
 * @param next
 */
function handleV2CoinSpecificREST(req: express.Request, res: express.Response, next: express.NextFunction) {
  const method = req.method;
  const bitgo = req.bitgo;

  debug('handling v2 coin specific rest req');

  try {
    const coin = bitgo.coin(req.params.coin);
    const coinURL = coin.url(createAPIPath(req));
    return redirectRequest(bitgo, method, coinURL, req, next);
  } catch (e) {
    if (e instanceof UnsupportedCoinError) {
      const queryParams = _.transform(
        req.query,
        (acc: string[], value, key) => {
          for (const val of _.castArray(value)) {
            acc.push(`${key}=${val}`);
          }
        },
        []
      );
      const baseUrl = bitgo.url(req.baseUrl.replace(/^\/api\/v2/, ''), 2);
      const url = _.isEmpty(queryParams) ? baseUrl : `${baseUrl}?${queryParams.join('&')}`;

      debug(`coin ${req.params.coin} not supported, attempting to handle as a coinless route with url ${url}`);
      return redirectRequest(bitgo, method, url, req, next);
    }

    throw e;
  }
}

/**
 * Handle additional option to encrypt on the express route for partners requiring value encryption
 * @param req.body.encrypt - boolean to determine if the request should handle encryption on behalf of the submission.
 */
async function handleNetworkV1EnterpriseClientConnections(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  debug('handling network v1 partner connection creation');

  const bitgo = req.bitgo;
  const params = req.params;
  const body = req.body as CreateNetworkConnectionParams & {
    encrypt?: boolean;
  };

  if (body.encrypt === true) {
    if (!body.partnerId) {
      throw new ApiResponseError('Missing required field: partnerId', 400);
    }

    const partnersUrl = bitgo.microservicesUrl(`/api/network/v1/enterprises/${params.enterpriseId}/partners`);

    const response: GetNetworkPartnersResponse = await bitgo
      .get(partnersUrl)
      .set('enterprise-id', params.enterpriseId)
      .send({ ids: [params.partnerId] })
      .result();

    const partners = response.partners;
    const partner = partners.find((p) => p.id === body.partnerId);

    if (!partner) {
      throw new ApiResponseError(`Partner not found for partnerId: ${body.partnerId}`, 400);
    }

    if (!partner.publicKey) {
      throw new ApiResponseError('Partner does not require encryption', 400);
    }

    switch (body.connectionKey.schema) {
      case 'token':
        req.body.connectionKey.connectionToken = await encryptRsaWithAesGcm(
          partner.publicKey,
          body.connectionKey.connectionToken
        );
        break;
      case 'tokenAndSignature':
        req.body.connectionKey.connectionToken = await encryptRsaWithAesGcm(
          partner.publicKey,
          body.connectionKey.connectionToken
        );
        req.body.connectionKey.signature = await encryptRsaWithAesGcm(partner.publicKey, body.connectionKey.signature);
        break;
      case 'apiKeyAndSecret':
      case 'clearloop':
        req.body.connectionKey.apiKey = await encryptRsaWithAesGcm(partner.publicKey, body.connectionKey.apiKey);
        req.body.connectionKey.apiSecret = await encryptRsaWithAesGcm(partner.publicKey, body.connectionKey.apiSecret);
        break;
    }
  }

  return handleProxyReq(req, res, next);
}

/**
 * Helper to send request body, using raw bytes when available.
 *
 * For v4 HMAC authentication, we need to send the exact bytes that were
 * received from the client to ensure the HMAC signature matches.
 * The rawBodyBuffer is captured by body-parser's verify callback before
 * JSON parsing, preserving exact whitespace, key ordering, etc.
 *
 * For v2/v3, sending the raw string also works because serializeRequestData
 * now properly returns strings as-is for HMAC calculation.
 *
 * @param request - The superagent request object
 * @param req - The Express request containing body and rawBodyBuffer
 * @returns The request with body attached
 */
function sendRequestBody(request: ReturnType<BitGo['post']>, req: express.Request) {
  if (req.rawBodyBuffer) {
    // Preserve original Content-Type header from client
    const contentTypeHeader = req.headers['content-type'];
    if (contentTypeHeader) {
      request.set('Content-Type', Array.isArray(contentTypeHeader) ? contentTypeHeader[0] : contentTypeHeader);
    }
    // Send raw body as UTF-8 string to preserve exact bytes for HMAC.
    // JSON is always UTF-8 (RFC 8259), so this is lossless for JSON bodies.
    // serializeRequestData will return this string as-is for HMAC calculation.
    return request.send(req.rawBodyBuffer.toString('utf8'));
  }

  // Fall back to parsed body for backward compatibility (e.g., non-JSON bodies)
  return request.send(req.body);
}

/**
 * Redirect a request using the bitgo request functions.
 * @param bitgo
 * @param method
 * @param url
 * @param req
 * @param next
 */
export function redirectRequest(
  bitgo: BitGo,
  method: string,
  url: string,
  req: express.Request,
  next: express.NextFunction
) {
  let request;

  switch (method) {
    case 'GET':
      request = bitgo.get(url);
      break;
    case 'POST':
      request = sendRequestBody(bitgo.post(url), req);
      break;
    case 'PUT':
      request = sendRequestBody(bitgo.put(url), req);
      break;
    case 'PATCH':
      request = sendRequestBody(bitgo.patch(url), req);
      break;
    case 'OPTIONS':
      request = sendRequestBody(bitgo.options(url), req);
      break;
    case 'DELETE':
      request = sendRequestBody(bitgo.del(url), req);
      break;
  }

  if (request) {
    if (req.params.enterpriseId) {
      request.set('enterprise-id', req.params.enterpriseId);
    }

    for (const header of FORWARDED_HEADERS) {
      const value = req.headers[header];
      if (value) {
        request.set(header, Array.isArray(value) ? value[0] : value);
      }
    }

    return request.result().then((result) => {
      const status = request.res?.statusCode || 200;
      return { status, body: result };
    });
  }

  // something has presumably gone wrong
  next();
}

async function handleProxyReq(req: express.Request, res: express.Response, next: express.NextFunction) {
  const fullUrl = req.bitgo.microservicesUrl(req.originalUrl);
  if (req.url && (/^\/api.*$/.test(req.originalUrl) || /^\/oauth\/token.*$/.test(req.url))) {
    req.isProxy = true;
    debug('proxying %s request to %s', req.method, fullUrl);
    return await redirectRequest(req.bitgo, req.method, fullUrl, req, next);
  }
  // user tried to access a url which is not an api route, do not proxy
  debug('unable to proxy %s request to %s', req.method, fullUrl);
  throw new ApiResponseError('bitgo-express can only proxy BitGo API requests', 404);
}

/**
 *
 * @param status
 * @param result
 * @param message
 */
function apiResponse(status: number, result: any, message?: string): ApiResponseError {
  return new ApiResponseError(message, status, result);
}

const expressJSONParser = bodyParser.json({
  limit: '20mb',
  verify: (req, res, buf) => {
    (req as express.Request).rawBodyBuffer = buf;
  },
});

/**
 * Perform body parsing here only on routes we want
 */
function parseBody(req: express.Request, res: express.Response, next: express.NextFunction) {
  // Set the default Content-Type, in case the client doesn't set it.  If
  // Content-Type isn't specified, Express silently refuses to parse the
  // request body.
  req.headers['content-type'] = req.headers['content-type'] || 'application/json';
  return expressJSONParser(req, res, next);
}

/**
 * Create the bitgo object in the request
 * @param config
 */
function prepareBitGo(config: Config) {
  const { env, customRootUri, customBitcoinNetwork } = config;
  const tlsPolicy = getBitGoTlsPolicy(config);

  return function prepBitGo(req: express.Request, res: express.Response, next: express.NextFunction) {
    // Get access token
    let accessToken;
    if (req.headers.authorization) {
      const authSplit = req.headers.authorization.split(' ');
      if (authSplit.length === 2 && authSplit[0].toLowerCase() === 'bearer') {
        accessToken = authSplit[1];
      }
    }
    const userAgent = req.headers['user-agent']
      ? BITGOEXPRESS_USER_AGENT + ' ' + req.headers['user-agent']
      : BITGOEXPRESS_USER_AGENT;

    const useProxyUrl = process.env.BITGO_USE_PROXY;
    const bitgoConstructorParams: BitGoOptions = {
      env,
      customRootURI: customRootUri,
      customBitcoinNetwork,
      argon2Concurrency: config.argon2Concurrency,
      accessToken,
      userAgent,
      ...(useProxyUrl
        ? {
            customProxyAgent: new ProxyAgent({
              getProxyForUrl: () => useProxyUrl,
            }),
          }
        : { tlsPolicy }),
    };

    req.bitgo = new BitGo(bitgoConstructorParams);
    req.config = config;

    next();
  };
}
type RequestHandlerResponse = string | unknown | undefined | { status: number; body: unknown };
interface RequestHandler extends express.RequestHandler<ParamsDictionary, any, RequestHandlerResponse> {
  (req: express.Request, res: express.Response, next: express.NextFunction):
    | RequestHandlerResponse
    | Promise<RequestHandlerResponse>;
}

function isTraversableObject(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === 'object';
}

/**
 * Maximum number of distinct sensitive values per request whose redaction the
 * error path can guarantee. A body can carry hundreds of thousands of values
 * under sensitive keys, and redaction cost is linear in the number of collected
 * secrets, so requests carrying more than this many fail closed instead of
 * scanning them all. No legitimate request comes anywhere near this many.
 */
const MAX_SENSITIVE_VALUES = 32;

interface CollectedSensitiveValues {
  values: Set<string>;
  /** True when the request contained more distinct sensitive values than can be guaranteed redactable. */
  exceeded: boolean;
}

function collectSensitiveRequestValues(
  value: unknown,
  collected: CollectedSensitiveValues = { values: new Set<string>(), exceeded: false },
  seen = new WeakSet<Record<string, unknown> | unknown[]>()
): CollectedSensitiveValues {
  if (!isTraversableObject(value) || seen.has(value)) {
    return collected;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((item) => collectSensitiveRequestValues(item, collected, seen));
  } else {
    Object.entries(value).forEach(([key, item]) => {
      if (SENSITIVE_REQUEST_KEYS.has(key.toLowerCase()) && typeof item === 'string' && item.length > 0) {
        if (!collected.values.has(item)) {
          if (collected.values.size < MAX_SENSITIVE_VALUES) {
            collected.values.add(item);
          } else {
            collected.exceeded = true;
          }
        }
      }
      collectSensitiveRequestValues(item, collected, seen);
    });
  }
  return collected;
}

function redactSensitiveValues(
  value: unknown,
  sensitiveValues: Set<string>,
  ancestors = new WeakSet<Record<string, unknown> | unknown[]>()
): unknown {
  if (typeof value === 'string') {
    if (sensitiveValues.size === 0) {
      return value;
    }
    // Single scan over the input:
    // - every secret keeps a cached next-match position that only moves
    //   forward, so each secret scans the string about once and the total
    //   cost is linear in the input length and the number of secrets, even
    //   when one secret matches thousands of times while another never does;
    // - when matches overlap, the union of their ranges is replaced, so no
    //   part of any matched secret can remain in the output;
    // - replaced text is never rescanned, so output length stays bounded at
    //   roughly 11x the input regardless of the number or content of the
    //   collected secrets.
    const secrets = [...sensitiveValues];
    const notSearched = -2;
    const nextMatch = new Array<number>(secrets.length).fill(notSearched);
    let redacted = '';
    let fromIndex = 0;
    while (fromIndex < value.length) {
      let matchIndex = -1;
      let matchEnd = -1;
      for (let i = 0; i < secrets.length; i++) {
        const cached = nextMatch[i];
        if (cached !== -1 && (cached === notSearched || cached < fromIndex)) {
          nextMatch[i] = value.indexOf(secrets[i], fromIndex);
        }
        const index = nextMatch[i];
        if (index !== -1 && (matchIndex === -1 || index < matchIndex)) {
          matchIndex = index;
          matchEnd = index + secrets[i].length;
        }
      }
      if (matchIndex === -1) {
        break;
      }
      // extend the replacement over every secret that starts inside the matched
      // span, so a secret overlapping the chosen match cannot leak its tail
      let extended = true;
      while (extended) {
        extended = false;
        for (let i = 0; i < secrets.length; i++) {
          const index = nextMatch[i];
          if (index !== -1 && index >= matchIndex && index < matchEnd) {
            const end = index + secrets[i].length;
            if (end > matchEnd) {
              matchEnd = end;
              extended = true;
            }
          }
        }
      }
      redacted += `${value.slice(fromIndex, matchIndex)}[REDACTED]`;
      fromIndex = matchEnd;
    }
    return redacted + value.slice(fromIndex);
  }
  if (!isTraversableObject(value)) {
    return value;
  }
  if (ancestors.has(value)) {
    return '[Circular]';
  }
  ancestors.add(value);
  const redacted = Array.isArray(value)
    ? value.map((item) => redactSensitiveValues(item, sensitiveValues, ancestors))
    : Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
          key,
          SENSITIVE_REQUEST_KEYS.has(key.toLowerCase())
            ? '[REDACTED]'
            : redactSensitiveValues(item, sensitiveValues, ancestors),
        ])
      );
  ancestors.delete(value);
  return redacted;
}

function handleRequestHandlerError(res: express.Response, error: unknown, requestBody?: unknown) {
  try {
    let err;
    if (error instanceof Error) {
      err = error;
    } else if (typeof error === 'string') {
      err = new BitGoExpressError('(string_error) ' + error);
    } else {
      err = new BitGoExpressError('(object_error) ' + JSON.stringify(error));
    }

    const { values: sensitiveValues, exceeded: exceededSensitiveValues } = collectSensitiveRequestValues(requestBody);
    // Values of any length (including 1-3 characters) are collected and redacted,
    // so nothing sensitive is echoed. Only a request carrying more distinct
    // sensitive values than can be guaranteed redactable fails closed - with a
    // message naming that cause - so every other request keeps its real,
    // redacted error details.
    const message = exceededSensitiveValues
      ? 'error details withheld: too many sensitive values in request'
      : (redactSensitiveValues(err.message, sensitiveValues) as string) || 'local error';
    // the message is already redacted above; running it through redaction again
    // would re-match [REDACTED]-substring secrets inside the inserted tokens
    let result = exceededSensitiveValues
      ? { error: message }
      : err.result
      ? redactSensitiveValues(err.result, sensitiveValues)
      : { error: message };
    result = _.extend({}, result, {
      message,
      name: err.name || 'BitGoExpressError',
      bitgoJsVersion: version,
      bitgoExpressVersion: pjson.version,
      ...(err.code ? { code: err.code } : {}),
    });
    const status = err.status || 500;
    if (!(status >= 200 && status < 300)) {
      console.log('error %s: %s', status, message);
    }
    if (status >= 500 && status <= 599 && !exceededSensitiveValues) {
      if (err.response && err.response.request) {
        console.log(`failed to make ${err.response.request.method} request to ${err.response.request.url}`);
      }
      console.log(redactSensitiveValues(err.stack, sensitiveValues));
    }
    res.status(status).send(result);
  } catch (e) {
    // Building the error response failed: respond generically, and log only
    // the error name, since its message may contain unredacted secrets.
    if (!res.headersSent) {
      res.status(500).send({ message: 'internal error' });
    }
    console.log('error-response construction failed:', e instanceof Error ? e.name : typeof e);
  }
}

/**
 * Promise handler wrapper to handle sending responses and error cases
 * @param promiseRequestHandler
 */
export function promiseWrapper(promiseRequestHandler: RequestHandler) {
  return async function promWrapper(req: express.Request, res: express.Response, next: express.NextFunction) {
    debug(`handle: ${req.method} ${req.originalUrl}`);
    try {
      const result = await promiseRequestHandler(req, res, next);
      if (typeof result === 'object' && result !== null && 'body' in result && 'status' in result) {
        const { status, body } = result as { status: number; body: unknown };
        res.status(status).send(body);
      } else {
        res.status(200).send(result);
      }
    } catch (e) {
      handleRequestHandlerError(res, e, req.body);
    }
  };
}

export function typedPromiseWrapper(promiseRequestHandler: TypedRequestHandler) {
  return async function (req: WrappedRequest, res: WrappedResponse, next: express.NextFunction) {
    debug(`handle: ${req.method} ${req.originalUrl}`);
    try {
      const result = await promiseRequestHandler(req, res, next);
      if (typeof result === 'object' && result !== null && 'body' in result && 'status' in result) {
        const { status, body } = result as { status: number; body: unknown };
        res.status(status).send(body);
      } else {
        res.status(200).send(result);
      }
    } catch (e) {
      handleRequestHandlerError(res, e, req.body);
    }
  };
}

export function createCustomSigningFunction(externalSignerUrl: string): CustomSigningFunction {
  return async function (params): Promise<SignedTransaction> {
    const { body: signedTx } = await retryPromise(
      () =>
        superagent.post(`${externalSignerUrl}/api/v2/${params.coin.getChain()}/sign`).type('json').send({
          txPrebuild: params.txPrebuild,
          pubs: params.pubs,
          derivationSeed: params.derivationSeed,
          signingStep: params.signingStep,
        }),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return signedTx;
  };
}
export function createCustomPaillierModulusGetter(
  externalSignerUrl: string,
  coin: string
): CustomPaillierModulusGetterFunction {
  return async function (params): Promise<{
    userPaillierModulus: string;
  }> {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/PaillierModulus`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomKShareGenerator(externalSignerUrl: string, coin: string): CustomKShareGeneratingFunction {
  return async function (params): Promise<TssEcdsaStep1ReturnMessage> {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/K`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomMuDeltaShareGenerator(
  externalSignerUrl: string,
  coin: string
): CustomMuDeltaShareGeneratingFunction {
  return async function (params): Promise<TssEcdsaStep2ReturnMessage> {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/MuDelta`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomSShareGenerator(externalSignerUrl: string, coin: string): CustomSShareGeneratingFunction {
  return async function (params): Promise<SShare> {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/S`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomCommitmentGenerator(
  externalSignerUrl: string,
  coin: string
): CustomCommitmentGeneratingFunction {
  return async function (params): Promise<{
    userToBitgoCommitment: CommitmentShareRecord;
    encryptedSignerShare: EncryptedSignerShareRecord;
    encryptedUserToBitgoRShare: EncryptedSignerShareRecord;
  }> {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/commitment`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomRShareGenerator(externalSignerUrl: string, coin: string): CustomRShareGeneratingFunction {
  return async function (params): Promise<{ rShare: SignShare }> {
    const { body: rShare } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/R`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return rShare;
  };
}

export function createCustomGShareGenerator(externalSignerUrl: string, coin: string): CustomGShareGeneratingFunction {
  return async function (params): Promise<GShare> {
    const { body: signedTx } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/G`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return signedTx;
  };
}

export function createCustomMPCv2SigningRound1Generator(
  externalSignerUrl: string,
  coin: string
): CustomMPCv2SigningRound1GeneratingFunction {
  return async function (params) {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/MPCv2Round1`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomMPCv2SigningRound2Generator(
  externalSignerUrl: string,
  coin: string
): CustomMPCv2SigningRound2GeneratingFunction {
  return async function (params) {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/MPCv2Round2`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomMPCv2SigningRound3Generator(
  externalSignerUrl: string,
  coin: string
): CustomMPCv2SigningRound3GeneratingFunction {
  return async function (params) {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/MPCv2Round3`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomEddsaMPCv2SigningRound1Generator(
  externalSignerUrl: string,
  coin: string
): CustomEddsaMPCv2SigningRound1GeneratingFunction {
  return async function (params) {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/EddsaMPCv2Round1`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomEddsaMPCv2SigningRound2Generator(
  externalSignerUrl: string,
  coin: string
): CustomEddsaMPCv2SigningRound2GeneratingFunction {
  return async function (params) {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/EddsaMPCv2Round2`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function createCustomEddsaMPCv2SigningRound3Generator(
  externalSignerUrl: string,
  coin: string
): CustomEddsaMPCv2SigningRound3GeneratingFunction {
  return async function (params) {
    const { body: result } = await retryPromise(
      () => superagent.post(`${externalSignerUrl}/api/v2/${coin}/tssshare/EddsaMPCv2Round3`).type('json').send(params),
      (err, tryCount) => {
        debug(`failed to connect to external signer (attempt ${tryCount}, error: ${err.message})`);
      }
    );
    return result;
  };
}

export function setupAPIRoutes(app: express.Application, config: Config): void {
  // When adding new routes to BitGo Express make sure that you also add the exact same routes to the server. Since
  // some customers were confused when calling a BitGo Express route on the BitGo server, we now handle all BitGo
  // Express routes on the BitGo server and return an error message that says that one should call BitGo Express
  // instead.
  // V1 routes should be added to www/config/routes.js
  // V2 routes should be added to www/config/routesV2.js

  // ping
  // /api/v1/pingexpress and /api/v2/pingexpress are the only exceptions to the rule above, as they explicitly check
  // the health of the express server without running into rate limiting with the BitGo server.
  const router = createExpressRouter();
  app.use(router);

  router.get('express.v1.ping', [prepareBitGo(config), typedPromiseWrapper(handlePing)]);
  router.get('express.ping', [prepareBitGo(config), typedPromiseWrapper(handlePing)]);
  router.get('express.v1.pingexpress', [typedPromiseWrapper(handlePingExpress)]);
  router.get('express.pingexpress', [typedPromiseWrapper(handlePingExpress)]);

  // auth
  router.post('express.v1.login', [prepareBitGo(config), typedPromiseWrapper(handleLogin)]);
  router.post('express.login', [prepareBitGo(config), typedPromiseWrapper(handleLogin)]);

  router.post('express.v1.decrypt', [prepareBitGo(config), typedPromiseWrapper(handleDecrypt)]);
  router.post('express.decrypt', [prepareBitGo(config), typedPromiseWrapper(handleDecrypt)]);
  router.post('express.v1.encrypt', [prepareBitGo(config), typedPromiseWrapper(handleEncrypt)]);
  router.post('express.encrypt', [prepareBitGo(config), typedPromiseWrapper(handleEncrypt)]);
  router.post('express.v1.verifyaddress', [prepareBitGo(config), typedPromiseWrapper(handleVerifyAddress)]);
  router.post('express.verifyaddress', [prepareBitGo(config), typedPromiseWrapper(handleVerifyAddress)]);
  router.post('express.v1.calculateminerfeeinfo', [
    prepareBitGo(config),
    typedPromiseWrapper(handleCalculateMinerFeeInfo),
  ]);
  router.post('express.calculateminerfeeinfo', [
    prepareBitGo(config),
    typedPromiseWrapper(handleCalculateMinerFeeInfo),
  ]);

  router.post('express.v1.keychain.local', [prepareBitGo(config), typedPromiseWrapper(handleCreateLocalKeyChain)]);
  router.post('express.v1.keychain.derive', [prepareBitGo(config), typedPromiseWrapper(handleDeriveLocalKeyChain)]);
  router.post('express.v1.wallet.simplecreate', [
    prepareBitGo(config),
    typedPromiseWrapper(handleCreateWalletWithKeychains),
  ]);

  app.post('/api/v1/wallet/:id/sendcoins', parseBody, prepareBitGo(config), promiseWrapper(handleSendCoins));
  app.post('/api/v1/wallet/:id/sendmany', parseBody, prepareBitGo(config), promiseWrapper(handleSendMany));
  app.post(
    '/api/v1/wallet/:id/createtransaction',
    parseBody,
    prepareBitGo(config),
    promiseWrapper(handleCreateTransaction)
  );

  router.post('express.v1.wallet.signTransaction', [prepareBitGo(config), typedPromiseWrapper(handleSignTransaction)]);

  app.post('/api/v1/wallet/:id/simpleshare', parseBody, prepareBitGo(config), promiseWrapper(handleShareWallet));
  router.post('express.v1.wallet.acceptShare', [prepareBitGo(config), typedPromiseWrapper(handleAcceptShare)]);

  router.put('express.v1.pendingapprovals', [prepareBitGo(config), typedPromiseWrapper(handleApproveTransaction)]);

  router.put('express.v1.pendingapproval.constructTx', [
    prepareBitGo(config),
    typedPromiseWrapper(handleConstructApprovalTx),
  ]);

  router.put('express.v1.wallet.consolidateunspents', [
    prepareBitGo(config),
    typedPromiseWrapper(handleConsolidateUnspents),
  ]);

  router.put('express.v1.wallet.fanoutunspents', [prepareBitGo(config), typedPromiseWrapper(handleFanOutUnspents)]);

  // any other API call
  app.use('/api/v[1]/*', parseBody, prepareBitGo(config), promiseWrapper(handleREST));

  // API v2

  // create keychain
  router.post('express.keychain.local', [prepareBitGo(config), typedPromiseWrapper(handleV2CreateLocalKeyChain)]);

  // generate wallet
  router.post('express.wallet.generate', [prepareBitGo(config), typedPromiseWrapper(handleV2GenerateWallet)]);

  // generate wallet safe / mint a child wallet from a safe / phase-2 key ceremonies
  router.post('express.v2.safes.generate', [prepareBitGo(config), typedPromiseWrapper(handleV2GenerateSafe)]);
  router.post('express.v2.safes.wallet.generate', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2GenerateSafeWallet),
  ]);
  router.post('express.v2.safes.keys.generate', [prepareBitGo(config), typedPromiseWrapper(handleV2GenerateSafeKeys)]);

  // retrofit wallet keys (MPCv1 to MPCv2)
  router.post('express.wallet.retrofit', [prepareBitGo(config), typedPromiseWrapper(handleV2WalletRetrofit)]);

  router.put('express.wallet.update', [prepareBitGo(config), typedPromiseWrapper(handleWalletUpdate)]);

  // change wallet passphrase
  router.post('express.keychain.changePassword', [
    prepareBitGo(config),
    typedPromiseWrapper(handleKeychainChangePassword),
  ]);

  router.post('express.v2.wallet.createAddress', [prepareBitGo(config), typedPromiseWrapper(handleV2CreateAddress)]);
  router.post('express.v2.wallet.verifyKey', [prepareBitGo(config), typedPromiseWrapper(handleV2VerifyKey)]);
  router.post('express.v2.wallet.isWalletAddress', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2IsWalletAddress),
  ]);
  router.post('express.v2.address.derive', [prepareBitGo(config), typedPromiseWrapper(handleV2DeriveAddress)]);

  router.post('express.wallet.share', [prepareBitGo(config), typedPromiseWrapper(handleV2ShareWallet)]);
  app.post(
    '/api/v2/:coin/walletshare/:id/acceptshare',
    parseBody,
    prepareBitGo(config),
    promiseWrapper(handleV2AcceptWalletShare)
  );

  // sign arbitrary payloads w/ trading account key
  router.post('express.ofc.signPayload', [prepareBitGo(config), typedPromiseWrapper(handleV2OFCSignPayload)]);

  // sign transaction
  router.post('express.signtx', [prepareBitGo(config), typedPromiseWrapper(handleV2SignTx)]);
  router.post('express.wallet.signtx', [prepareBitGo(config), typedPromiseWrapper(handleV2SignTxWallet)]);
  router.post('express.wallet.signtxtss', [prepareBitGo(config), typedPromiseWrapper(handleV2SignTSSWalletTx)]);
  router.post('express.wallet.recovertoken', [prepareBitGo(config), typedPromiseWrapper(handleV2RecoverToken)]);

  // send transaction
  router.post('express.wallet.sendcoins', [prepareBitGo(config), typedPromiseWrapper(handleV2SendOne)]);
  router.post('express.wallet.sendmany', [prepareBitGo(config), typedPromiseWrapper(handleV2SendMany)]);
  router.post('express.v2.wallet.prebuildandsigntransaction', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2PrebuildAndSignTransaction),
  ]);

  // token enablement
  router.post('express.v2.wallet.enableTokens', [prepareBitGo(config), typedPromiseWrapper(handleV2EnableTokens)]);

  // unspent changes
  router.post('express.wallet.consolidateunspents', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2ConsolidateUnspents),
  ]);
  router.post('express.wallet.fanoutunspents', [prepareBitGo(config), typedPromiseWrapper(handleV2FanOutUnspents)]);

  router.post('express.wallet.sweep', [prepareBitGo(config), typedPromiseWrapper(handleV2Sweep)]);

  // CPFP
  router.post('express.wallet.acceleratetx', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2AccelerateTransaction),
  ]);

  // account-based
  router.post('express.wallet.consolidateaccount', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2ConsolidateAccount),
  ]);

  // TRX resource delegation
  router.post('express.v2.wallet.getaccountresources', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2AccountResources),
  ]);
  router.get('express.v2.wallet.resourcedelegations', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2ResourceDelegations),
  ]);
  router.post('express.v2.wallet.delegateresources', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2DelegateResources),
  ]);
  router.post('express.v2.wallet.undelegateresources', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2UndelegateResources),
  ]);

  // Miscellaneous
  router.post('express.canonicaladdress', [prepareBitGo(config), typedPromiseWrapper(handleCanonicalAddress)]);
  router.post('express.verifycoinaddress', [prepareBitGo(config), typedPromiseWrapper(handleV2VerifyAddress)]);
  router.put('express.pendingapprovals', [prepareBitGo(config), typedPromiseWrapper(handleV2PendingApproval)]);

  // lightning - pay invoice
  router.post('express.lightningpayinvoice', [prepareBitGo(config), typedPromiseWrapper(handlePayLightningInvoice)]);

  // lightning - onchain withdrawal
  router.post('express.lightningwithdrawonchain', [prepareBitGo(config), typedPromiseWrapper(handleLightningWithdraw)]);

  // any other API v2 call
  app.use('/api/v2/user/*', parseBody, prepareBitGo(config), promiseWrapper(handleV2UserREST));
  app.use('/api/v2/:coin/*', parseBody, prepareBitGo(config), promiseWrapper(handleV2CoinSpecificREST));

  app.post(
    '/api/network/v1/enterprises/:enterpriseId/clients/connections',
    parseBody,
    prepareBitGo(config),
    promiseWrapper(handleNetworkV1EnterpriseClientConnections)
  );

  // everything else should use the proxy handler
  if (config.disableProxy !== true) {
    app.use(
      '/api/:namespace/v[12]/enterprises/:enterpriseId/*',
      parseBody,
      prepareBitGo(config),
      promiseWrapper(handleProxyReq)
    );

    app.use(parseBody, prepareBitGo(config), promiseWrapper(handleProxyReq));
  }
}

export function setupSigningRoutes(app: express.Application, config: Config): void {
  const router = createExpressRouter();
  app.use(router);

  router.post('express.v2.coin.sign', [prepareBitGo(config), typedPromiseWrapper(handleV2Sign)]);
  router.post('express.v2.tssshare.generate', [prepareBitGo(config), typedPromiseWrapper(handleV2GenerateShareTSS)]);
  router.post('express.v2.ofc.extSignPayload', [
    prepareBitGo(config),
    typedPromiseWrapper(handleV2OFCSignPayloadInExtSigningMode),
  ]);
}

export function setupLightningSignerNodeRoutes(app: express.Application, config: Config): void {
  const router = createExpressRouter();
  app.use(router);
  router.post('express.lightning.initWallet', [prepareBitGo(config), typedPromiseWrapper(handleInitLightningWallet)]);
  router.post('express.lightning.signerMacaroon', [
    prepareBitGo(config),
    typedPromiseWrapper(handleCreateSignerMacaroon),
  ]);
  router.post('express.lightning.unlockWallet', [
    prepareBitGo(config),
    typedPromiseWrapper(handleUnlockLightningWallet),
  ]);
  router.get('express.lightning.getState', [prepareBitGo(config), typedPromiseWrapper(handleGetLightningWalletState)]);
}
