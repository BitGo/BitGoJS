import assert from 'assert';
import { execFileSync } from 'child_process';
import * as path from 'path';
import { argon2d, argon2i, argon2id, argon2Verify } from '..';

const wasm = require('../argon2.umd.min.js');

const RFC_PARAMS = {
  password: new Uint8Array(32).fill(0x01),
  salt: new Uint8Array(16).fill(0x02),
  iterations: 3,
  parallelism: 4,
  memorySize: 32,
  hashLength: 32,
};

const STRING_PARAMS = {
  password: 'password123',
  salt: 'somesalt12345678',
  iterations: 1,
  parallelism: 1,
  memorySize: 256,
  hashLength: 32,
};

describe('@bitgo/argon2 native and hash-wasm parity', function () {
  const algorithms = [
    ['argon2d', argon2d],
    ['argon2i', argon2i],
    ['argon2id', argon2id],
  ] as const;

  for (const [name, hash] of algorithms) {
    it(`matches hash-wasm output for ${name}`, async function () {
      const cases = [
        RFC_PARAMS,
        { ...RFC_PARAMS, outputType: 'hex' as const },
        { ...RFC_PARAMS, outputType: 'binary' as const },
        { ...RFC_PARAMS, outputType: 'encoded' as const },
        STRING_PARAMS,
        { ...STRING_PARAMS, outputType: 'binary' as const },
        { ...STRING_PARAMS, outputType: 'encoded' as const },
        { ...STRING_PARAMS, hashLength: 16 },
        { ...STRING_PARAMS, hashLength: 64 },
        { ...STRING_PARAMS, password: new TextEncoder().encode(STRING_PARAMS.password) },
        { ...STRING_PARAMS, salt: new TextEncoder().encode(STRING_PARAMS.salt) },
        { ...STRING_PARAMS, secret: 'mysecret' },
        { ...STRING_PARAMS, secret: new Uint8Array([1, 2, 3, 4]) },
        { ...STRING_PARAMS, secret: 'mysecret', outputType: 'encoded' as const },
      ];

      for (const options of cases) {
        const [actual, expected] = await Promise.all([hash(options), wasm[name](options)]);
        assert.deepStrictEqual(actual, expected);
      }
    });
  }

  it('matches hash-wasm with default RFC 9106 memory parameters', async function () {
    const options = {
      password: 'password',
      salt: 'somesalt12345678',
      iterations: 3,
      parallelism: 4,
      memorySize: 65536,
      hashLength: 32,
    };
    const [actual, expected] = await Promise.all([argon2id(options), wasm.argon2id(options)]);
    assert.strictEqual(actual, expected);
  });

  it('matches hash-wasm verification behavior', async function () {
    const encoded = await argon2id({ ...STRING_PARAMS, outputType: 'encoded' });
    const withSecret = await argon2id({ ...STRING_PARAMS, secret: 'mysecret', outputType: 'encoded' });

    const checks = [
      { password: STRING_PARAMS.password, hash: encoded },
      { password: 'wrong-password', hash: encoded },
      { password: STRING_PARAMS.password, hash: encoded, secret: 'mysecret' },
      { password: STRING_PARAMS.password, hash: withSecret, secret: 'mysecret' },
      { password: STRING_PARAMS.password, hash: withSecret, secret: 'wrong-secret' },
    ];

    for (const options of checks) {
      const [actual, expected] = await Promise.all([argon2Verify(options), wasm.argon2Verify(options)]);
      assert.strictEqual(actual, expected);
    }
  });

  it('selects native crypto.argon2 when available and hash-wasm otherwise', function () {
    const moduleDir = path.resolve(__dirname, '..');
    const script = `
      const nodeCrypto =
        typeof process.getBuiltinModule === 'function' ? process.getBuiltinModule('node:crypto') : undefined;
      const hasNative = typeof nodeCrypto?.argon2 === 'function';
      let calls = 0;
      if (hasNative) {
        const original = nodeCrypto.argon2;
        nodeCrypto.argon2 = function (...args) {
          calls++;
          return original.apply(this, args);
        };
      }
      const { argon2id } = require('./index.js');
      argon2id({
        password: 'password',
        salt: 'somesalt12345678',
        iterations: 1,
        parallelism: 1,
        memorySize: 256,
        hashLength: 32,
      }).then((hash) => process.stdout.write(JSON.stringify({ hasNative, calls, hash })));
    `;
    const result = JSON.parse(execFileSync(process.execPath, ['-e', script], { cwd: moduleDir, encoding: 'utf8' }));
    assert.strictEqual(result.hash, '29cd44c3290116f122b8f90511a1c3a1e6b88396160a4c296afdcce06cb224c1');
    assert.strictEqual(result.calls, result.hasNative ? 1 : 0);
  });
});
