/**
 * Entry point of the prebuilt browser bundle (`dist/browser/BitGoJS.min.js`).
 *
 * Exports the SDK plus `wasmReady`, a Promise that resolves once the WebAssembly modules listed
 * in browserAsyncModules.js have finished loading. Await it before the first operation that
 * needs one of them: a UTXO coin operation, or explaining or verifying a Solana or Polkadot transaction.
 */
const sdk = require('../dist/src/index.js');
const { ready } = require('./browserAsyncModules');

sdk.wasmReady = ready;

module.exports = sdk;
