/* global __resourceQuery */
// What `require()` of an async module resolves to in the prebuilt browser bundle. The package
// name is the query string of the alias in webpack.config.js. See browserAsyncModules.js.
module.exports = require('./browserAsyncModules').standIn(decodeURIComponent(__resourceQuery.slice(1)));
