/**
 * Loads the modules that the prebuilt browser bundle cannot load with `require()`.
 *
 * The browser builds of the `@bitgo/wasm-*` packages instantiate their WebAssembly binary
 * asynchronously, which makes each of them, and every ES module that imports one, an async
 * module. `require()` of an async module returns a Promise instead of the module, so CommonJS
 * code that loads one this way reads every export as undefined.
 *
 * The modules listed in `imports` are loaded here with `import()`, starting as soon as the bundle
 * is evaluated. `standIn(name)` gives CommonJS code an object it can hold from the start: each
 * property read is forwarded to the real module once it has loaded, and is undefined before that.
 * Enumerating the object lists the real exports once loaded, and nothing before that. Compiled
 * CommonJS code reads exports at call time (`wasm_utxo_1.hasPsbtMagic(...)`), so calls made after
 * `ready` has resolved reach the real exports.
 *
 * To add a module, add its `import()` here and its name to `asyncModules` in webpack.config.js.
 * webpack needs each `import()` written out with a literal package name.
 *
 * Do not add a package whose caller awaits the result of `require()`, as `@bitgo/sdk-coin-ton`
 * does with `@bitgo/wasm-ton`. That code depends on `require()` returning a Promise. A stand-in
 * is not a Promise, so the await would continue before the module has loaded.
 */
const imports = {
  '@bitgo/wasm-utxo': () => import(/* webpackMode: "eager" */ '@bitgo/wasm-utxo'),
  '@bitgo/utxo-ord': () => import(/* webpackMode: "eager" */ '@bitgo/utxo-ord'),
  '@bitgo/wasm-solana': () => import(/* webpackMode: "eager" */ '@bitgo/wasm-solana'),
  '@bitgo/wasm-dot': () => import(/* webpackMode: "eager" */ '@bitgo/wasm-dot'),
};

const loaded = {};
const failed = {};

/**
 * Resolves once every module has finished loading. It does not reject when a module fails, so
 * that one module cannot keep the others from being used. A module that failed throws an error
 * naming it when one of its exports is read.
 */
const ready = Promise.all(
  Object.keys(imports).map((name) =>
    imports[name]().then(
      (module) => {
        loaded[name] = module;
      },
      (cause) => {
        failed[name] = new Error(`${name} failed to load: ${cause && cause.message ? cause.message : cause}`);
      }
    )
  )
).then(() => undefined);

/**
 * @param {string} name a key of `imports`
 * @returns an object that forwards property reads to the named module
 */
function standIn(name) {
  if (!Object.prototype.hasOwnProperty.call(imports, name)) {
    throw new Error(`${name} is not registered in browserAsyncModules.js`);
  }
  return new Proxy(
    {},
    {
      get(_target, property) {
        if (property === '__esModule') {
          return true;
        }
        // `then` is read when a value is awaited, so it must not throw.
        if (failed[name] !== undefined && typeof property === 'string' && property !== 'then') {
          throw failed[name];
        }
        const module = loaded[name];
        return module === undefined ? undefined : module[property];
      },
      has(_target, property) {
        if (property === '__esModule') {
          return true;
        }
        const module = loaded[name];
        return module !== undefined && property in module;
      },
      // Object.keys, spread and `export *` enumerate the exports through these two traps.
      ownKeys() {
        const module = loaded[name];
        return module === undefined ? [] : Reflect.ownKeys(module);
      },
      getOwnPropertyDescriptor(_target, property) {
        const module = loaded[name];
        const descriptor = module === undefined ? undefined : Reflect.getOwnPropertyDescriptor(module, property);
        if (descriptor === undefined) {
          return undefined;
        }
        // The property is not on the Proxy target, so it has to be reported as configurable.
        return { value: module[property], writable: false, enumerable: descriptor.enumerable, configurable: true };
      },
    }
  );
}

module.exports = { ready, standIn };
