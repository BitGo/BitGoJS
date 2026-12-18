// Re-export the runtime-selected implementation: native Node.js crypto.argon2
// when available, vendored hash-wasm otherwise.
import argon2 from './index.js';
export const { argon2d, argon2i, argon2id, argon2Verify } = argon2;
