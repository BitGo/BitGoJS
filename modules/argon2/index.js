'use strict';

const wasm = require('./argon2.umd.min.js');

const ARGON2_VERSION = 19;
const MAX_UINT32 = 0xffffffff;
const MAX_PARALLELISM = 0xffffff; // 2^24 - 1, same limit as Node's crypto.argon2

/**
 * Returns the native Node.js crypto module when it provides Argon2 hashing.
 * `process.getBuiltinModule` avoids a static `node:crypto` import so browser
 * bundles keep using the vendored hash-wasm implementation.
 */
function loadNativeCrypto() {
  try {
    if (typeof process === 'undefined' || typeof process.getBuiltinModule !== 'function') {
      return undefined;
    }
    const nodeCrypto = process.getBuiltinModule('node:crypto');
    if (nodeCrypto && typeof nodeCrypto.argon2 === 'function' && typeof nodeCrypto.timingSafeEqual === 'function') {
      return nodeCrypto;
    }
  } catch {
    // Fall through to hash-wasm.
  }
  return undefined;
}

const nativeCrypto = loadNativeCrypto();

function byteLength(value) {
  if (typeof value === 'string') {
    return new TextEncoder().encode(value).byteLength;
  }
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
    return value.byteLength;
  }
  return undefined;
}

function toBuffer(value) {
  if (typeof value === 'string') {
    return Buffer.from(value, 'utf8');
  }
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  return Buffer.from(value);
}

function isValidPositiveInteger(value, max) {
  return Number.isInteger(value) && value > 0 && value <= max;
}

function hasValidPassword(value) {
  const length = byteLength(value);
  return length !== undefined && length > 0;
}

function hasValidSecret(value) {
  return value === undefined || byteLength(value) !== undefined;
}

function hasValidArgon2Params(options) {
  if (!options || typeof options !== 'object') {
    return false;
  }
  if (!hasValidPassword(options.password) || !hasValidSecret(options.secret)) {
    return false;
  }
  const saltLength = byteLength(options.salt);
  if (saltLength === undefined || saltLength < 8) {
    return false;
  }
  const { iterations, parallelism, memorySize, hashLength } = options;
  if (!isValidPositiveInteger(parallelism, MAX_PARALLELISM)) {
    return false;
  }
  if (!isValidPositiveInteger(iterations, MAX_UINT32)) {
    return false;
  }
  if (!Number.isInteger(memorySize) || memorySize < 8 * parallelism || memorySize > MAX_UINT32) {
    return false;
  }
  if (!Number.isInteger(hashLength) || hashLength < 4 || hashLength > MAX_UINT32) {
    return false;
  }
  if (
    options.outputType !== undefined &&
    options.outputType !== 'hex' &&
    options.outputType !== 'binary' &&
    options.outputType !== 'encoded'
  ) {
    return false;
  }
  return true;
}

function isNativeUnsupportedError(error) {
  return Boolean(error && error.code === 'ERR_CRYPTO_ARGON2_NOT_SUPPORTED');
}

function nativeArgon2(algorithm, options) {
  return new Promise((resolve, reject) => {
    const parameters = {
      message: options.password,
      nonce: options.salt,
      memory: options.memorySize,
      passes: options.iterations,
      parallelism: options.parallelism,
      tagLength: options.hashLength,
    };
    if (options.secret !== undefined) {
      parameters.secret = options.secret;
    }
    try {
      nativeCrypto.argon2(algorithm, parameters, (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(result);
      });
    } catch (error) {
      reject(error);
    }
  });
}

function formatNativeResult(algorithm, options, result) {
  const outputType = options.outputType ?? 'hex';
  if (outputType === 'binary') {
    return new Uint8Array(result);
  }
  if (outputType === 'encoded') {
    const salt = toBuffer(options.salt).toString('base64').replace(/=+$/, '');
    const hash = result.toString('base64').replace(/=+$/, '');
    return `$${algorithm}$v=${ARGON2_VERSION}$m=${options.memorySize},t=${options.iterations},p=${options.parallelism}$${salt}$${hash}`;
  }
  return result.toString('hex');
}

async function hash(algorithm, options) {
  if (nativeCrypto && hasValidArgon2Params(options)) {
    try {
      const result = await nativeArgon2(algorithm, options);
      return formatNativeResult(algorithm, options, result);
    } catch (error) {
      if (!isNativeUnsupportedError(error)) {
        throw error;
      }
    }
  }
  return wasm[algorithm](options);
}

function argon2d(options) {
  return hash('argon2d', options);
}

function argon2i(options) {
  return hash('argon2i', options);
}

function argon2id(options) {
  return hash('argon2id', options);
}

const ENCODED_HASH_REGEX =
  /^\$(argon2id|argon2i|argon2d)\$v=(\d+)\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

function parseEncodedHash(encoded) {
  if (typeof encoded !== 'string') {
    return undefined;
  }
  const match = ENCODED_HASH_REGEX.exec(encoded);
  if (!match) {
    return undefined;
  }
  const [, algorithm, version, memory, passes, parallelism, saltBase64, hashBase64] = match;
  if (Number(version) !== ARGON2_VERSION) {
    return undefined;
  }
  const salt = Buffer.from(saltBase64, 'base64');
  const hashBytes = Buffer.from(hashBase64, 'base64');
  const options = {
    password: 'validation-placeholder',
    salt: new Uint8Array(salt.buffer, salt.byteOffset, salt.byteLength),
    memorySize: Number(memory),
    iterations: Number(passes),
    parallelism: Number(parallelism),
    hashLength: hashBytes.byteLength,
  };
  if (!hasValidArgon2Params(options)) {
    return undefined;
  }
  return {
    algorithm,
    options,
    hash: hashBytes,
  };
}

async function argon2Verify(options) {
  if (nativeCrypto && options && hasValidPassword(options.password) && hasValidSecret(options.secret)) {
    const parsed = parseEncodedHash(options.hash);
    if (parsed) {
      try {
        const derived = await nativeArgon2(parsed.algorithm, {
          ...parsed.options,
          password: options.password,
          secret: options.secret,
          outputType: 'binary',
        });
        if (derived.byteLength !== parsed.hash.byteLength) {
          return false;
        }
        return nativeCrypto.timingSafeEqual(derived, parsed.hash);
      } catch (error) {
        if (!isNativeUnsupportedError(error)) {
          throw error;
        }
      }
    }
  }
  return wasm.argon2Verify(options);
}

module.exports = { argon2d, argon2i, argon2id, argon2Verify };
