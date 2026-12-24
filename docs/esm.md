# Dual ESM/CJS Module Pattern

Modules that need to work in the browser (especially those importing `@bitgo/wasm-utxo`) must provide both ESM and CJS builds. The browser webpack build uses ESM to properly handle async WASM initialization.

## When to Use

Add dual builds to a module if:
- It imports `@bitgo/wasm-utxo` (required for browser WASM support)
- It's imported by other modules that need browser support
- It needs to be bundled for browser use

## How to Convert a Module

### 1. Update package.json

```json
{
  "main": "./dist/cjs/src/index.js",
  "module": "./dist/esm/index.js",
  "browser": "./dist/esm/index.js",
  "types": "./dist/cjs/src/index.d.ts",
  "exports": {
    ".": {
      "import": {
        "types": "./dist/esm/index.d.ts",
        "default": "./dist/esm/index.js"
      },
      "require": {
        "types": "./dist/cjs/src/index.d.ts",
        "default": "./dist/cjs/src/index.js"
      }
    }
  },
  "files": ["dist/cjs", "dist/esm"],
  "scripts": {
    "build": "npm run build:cjs && npm run build:esm",
    "build:cjs": "yarn tsc --build --incremental --verbose .",
    "build:esm": "yarn tsc --project tsconfig.esm.json"
  }
}
```

### 2. Update tsconfig.json

Change output directory to `dist/cjs`:

```json
{
  "compilerOptions": {
    "outDir": "./dist/cjs",
    "rootDir": "."
  }
}
```

### 3. Create tsconfig.esm.json

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist/esm",
    "rootDir": "./src",
    "module": "ES2020",
    "target": "ES2020",
    "moduleResolution": "bundler",
    "lib": ["ES2020", "DOM"],
    "declaration": true,
    "declarationMap": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "test", "dist"],
  "references": []
}
```

### 4. Add Webpack Alias (if needed for browser bundle)

If your module is imported in the browser bundle and uses `@bitgo/wasm-utxo`, you must add a webpack alias in [`webpack/bitgojs.config.js`](../webpack/bitgojs.config.js):

```javascript
resolve: {
  alias: {
    '@bitgo/your-module': path.resolve('../your-module/dist/esm/index.js'),
  }
}
```

**Why aliases are required:** Webpack doesn't automatically use the `browser` or `module` fields when resolving imports from CJS code. While we could use `resolve.conditionNames: ['browser', 'import', ...]` to prioritize ESM, this breaks third-party packages like `@solana/spl-token` and `@bufbuild/protobuf` that have broken ESM builds. The explicit aliases target only our packages.

## The Prebuilt Browser Bundle

`modules/bitgo` publishes `dist/browser/BitGoJS.min.js`, a single file built from the CommonJS
output of `bitgo`.

In this bundle, `require()` of the packages listed in
[`modules/bitgo/webpack/browserAsyncModules.js`](../modules/bitgo/webpack/browserAsyncModules.js)
resolves to a synchronous stand-in that forwards to the real module once it has loaded. `import`
of the same packages resolves to the real modules through the aliases above. The rule is set in
[`modules/bitgo/webpack.config.js`](../modules/bitgo/webpack.config.js). The packages are
`@bitgo/wasm-utxo`, `@bitgo/utxo-ord`, `@bitgo/wasm-solana` and `@bitgo/wasm-dot`.

The bundle exports `wasmReady`, a Promise that resolves when those modules have finished loading.
Code that loads the bundle with a script tag must await it before the first operation that needs
one of them:

```javascript
await BitGoJS.wasmReady;
const coin = new BitGoJS.BitGo({ env: 'test' }).coin('tbtc');
```

`wasmReady` does not reject when a module fails to load, so that one module cannot keep the
others from being used. A module that failed throws an error naming it when one of its exports
is read.

**Why stand-ins are required:** In the browser these packages are async modules, and `require()`
of an async module returns a Promise instead of the module. CommonJS code that received that
Promise would read every export as undefined.

**Adding a module:** Add its `import()` to `browserAsyncModules.js` and its name to `asyncModules`
in `webpack.config.js`. A stand-in forwards exports that are read at call time. A module that
reads an export of one of these packages while it is being evaluated (for example a module-level
`const { BitGoPsbt } = fixedScriptWallet`) must itself be added, as `@bitgo/utxo-ord` is.

## Reference Implementations

- [`modules/utxo-core`](../modules/utxo-core) - Full dual build setup
- [`modules/abstract-utxo`](../modules/abstract-utxo) - Full dual build setup
- [`modules/utxo-staking`](../modules/utxo-staking) - Full dual build setup
- [`modules/utxo-ord`](../modules/utxo-ord) - Full dual build setup