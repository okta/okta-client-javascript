import pkg from './package.json' with { type: 'json' };


const config = {
  displayName: 'node: @okta/node-platform',
  preset: '@repo/jest-helpers/node',
  globals: {
    __PKG_NAME__: pkg.name,
    __PKG_VERSION__: pkg.version,
  },
  moduleNameMapper: {
    // NOTE: '@okta/auth-foundation' maps to '@okta/auth-foundation/core' since every src file
    // imports from /core rather than the base entrypoint
    '^@okta/auth-foundation$': '<rootDir>/../auth-foundation/src/core.ts',
    '^@okta/auth-foundation/core$': '<rootDir>/../auth-foundation/src/core.ts',
    '^@okta/auth-foundation/internal$': '<rootDir>/../auth-foundation/src/internal.ts',
  },
};

export default config;
