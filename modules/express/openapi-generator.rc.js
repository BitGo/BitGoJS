/**
 * OpenAPI Generator Configuration
 * Custom codec handlers for OpenAPI generation
 */

const { Project } = require('@api-ts/openapi-generator');

// The CLI merges this file over its built-in table one package key deep, so an 'io-ts' entry
// replaces every built-in io-ts handler. Fall back to the built-ins through the public
// Project#resolveKnownImport instead of copying them or importing the generator's dist internals.
const builtins = new Project();
const withBuiltins = (pkg, overrides) =>
  new Proxy(overrides, {
    get: (target, name) =>
      typeof name === 'string' && !(name in target) ? builtins.resolveKnownImport(pkg, name) : target[name],
  });

module.exports = (E) => {
  return {
    'io-ts': withBuiltins('io-ts', {
      // A refinement only narrows decoding at runtime; its wire shape is the inner codec's.
      refinement: (_, innerSchema) => E.right(innerSchema),
    }),
    '.': {
      JsonFromStringifiedJson: () => E.right({ type: 'string' }),
      Optional: (_, innerSchema) => E.right({ type: 'union', schemas: [innerSchema, { type: 'undefined' }] }),
    },
    'io-ts-types': {
      Json: () => E.right({ type: 'object', properties: {}, required: [] }),
      NonEmptyString: () => E.right({ type: 'string', minLength: 1 }),
      DateFromISOString: () => E.right({ type: 'string', format: 'date-time' }),
      // Matches the generator's built-in io-ts-types handler (used by wallet-platform) so that
      // components shared with wallet-platform.yaml are emitted identically.
      BigIntFromString: () => E.right({ type: 'string', format: 'number', decodedType: 'bigint' }),
      BooleanFromString: () => E.right({ type: 'boolean' }),
      NumberFromString: () => E.right({ type: 'string' }),
    },
    'io-ts-bigint': {
      BigIntFromString: () => E.right({ type: 'string' }),
      NegativeBigIntFromString: () => E.right({ type: 'string' }),
      PositiveBigIntFromString: () => E.right({ type: 'string' }),
      NonZeroBigIntFromString: () => E.right({ type: 'string' }),
      NonNegativeBigIntFromString: () => E.right({ type: 'string' }),
    },
    'io-ts-numbers': {
      NumberFromString: () => E.right({ type: 'string' }),
    },
  };
};
