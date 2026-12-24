const path = require('path');
const fs = require('fs');
const HTMLWebpackPlugin = require('html-webpack-plugin');
const mode = process.env.NODE_ENV ?? 'production';
const { mergeWith } = require('lodash');
const bitgoConfig = require('../../webpack/bitgojs.config');
const { mergeCustomizer } = require('../../webpack/mergeCustomizer');

function replaceUnsafeEval(file) {
  const replacementRegex = /Function\("return this"\)\(\)/g;
  const replaceWith = 'window';

  if (!file) {
    throw new Error('must specify webpack bundle file to replace unsafe evals');
  }

  // eslint-disable-next-line no-sync
  if (!fs.existsSync(file)) {
    throw new Error(`bundle file ${file} does not exist`);
  }

  let replacements = 0;

  // eslint-disable-next-line no-sync
  const bundle = fs
    .readFileSync(file)
    .toString('utf8')
    .replace(replacementRegex, () => {
      replacements++;
      return replaceWith;
    });

  // eslint-disable-next-line no-sync
  fs.writeFileSync(file, bundle);

  return replacements;
}

function getOutputFileName() {
  return mode === 'production' ? 'BitGoJS.min.js' : 'BitGoJS.js';
}

const config = mergeWith(
  {
    mode,
    target: 'web',
    entry: path.join(__dirname, '/webpack/browserEntry.js'),
    output: {
      path: path.join(__dirname, '/dist/browser'),
      filename: getOutputFileName(),
      library: 'BitGoJS',
      libraryTarget: 'umd',
    },
    plugins: [
      new HTMLWebpackPlugin({ filename: 'browser.html', title: 'BitGo SDK Sandbox' }),
      // This plugin uses webpack's hooks to perform a post processing step to find + replace unsafe code.
      // currently, hashgraph protobufs generated code will attempt resolve the global object with:
      //   Function("return this")()
      // which is not permitted in strict CSP environments. This can safely just be replaced with the *actual* global
      // object, i.e. window
      {
        apply: (compiler) => {
          compiler.hooks.afterEmit.tap('AfterEmitPlugin', () => {
            replaceUnsafeEval(`./dist/browser/${getOutputFileName()}`);
          });
        },
      },
    ],
  },
  bitgoConfig,
  mergeCustomizer
);

// This bundle is built from CommonJS output, which loads the packages below with `require()`. In
// the browser they are async modules, so `require()` returned a Promise and their exports were
// undefined. For `require()` only, resolve each one to a synchronous stand-in that forwards to the
// real module once loaded; see webpack/browserAsyncModules.js. `import` keeps resolving to the
// real modules through the shared aliases. This is set here, not in the shared config, because
// the other users of that config (sdk-api, web-demo) are not built this way.
//
// The rule applies by dependency type, not by package: every `require()` of these packages in
// the bundle gets the stand-in, whichever package it is made from. The keys are the same as in
// the shared aliases so that they replace those entries. A differently named key, such as
// `@bitgo/wasm-utxo$`, is merged in after the shared entry for the same package and never matches.
//
// To add a package, add it here and add its `import()` to webpack/browserAsyncModules.js.
const asyncModules = ['@bitgo/wasm-utxo', '@bitgo/utxo-ord', '@bitgo/wasm-solana', '@bitgo/wasm-dot'];
const standIn = path.join(__dirname, '/webpack/browserStandIn.js');

// A package that is loaded in browserAsyncModules.js but missing here would stay broken without
// any error, so fail the build when the two lists differ.
// eslint-disable-next-line no-sync
const loaderSource = fs.readFileSync(path.join(__dirname, '/webpack/browserAsyncModules.js'), 'utf8');
const loadedModules = Array.from(loaderSource.matchAll(/'([^']+)':\s*\(\)\s*=>\s*import\(/g), (match) => match[1]);
const mismatched = [
  ...asyncModules.filter((name) => !loadedModules.includes(name)),
  ...loadedModules.filter((name) => !asyncModules.includes(name)),
];
if (mismatched.length > 0) {
  throw new Error(
    `asyncModules in webpack.config.js and imports in webpack/browserAsyncModules.js differ: ${mismatched.join(', ')}`
  );
}

config.resolve.byDependency = {
  ...config.resolve.byDependency,
  commonjs: {
    alias: {
      ...config.resolve.alias,
      ...Object.fromEntries(asyncModules.map((name) => [name, `${standIn}?${encodeURIComponent(name)}`])),
    },
  },
};

module.exports = config;
