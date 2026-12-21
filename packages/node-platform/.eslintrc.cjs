module.exports = {
  extends: ["@repo/eslint-config/sdk.js"],
  root: true,
  parser: "@typescript-eslint/parser",
  env: {
    browser: false,
    node: true
  },
  rules: {
    // NOTE: rule options defined here REPLACE (not merge with) those defined in `@repo/eslint-config/sdk.js`,
    // so the `@okta/auth-foundation` path restriction from the shared config is repeated here
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: '@okta/auth-foundation',
            message: 'Import from "@okta/auth-foundation/core" instead to avoid bundling default platform implementations.',
          },
        ],
        patterns: [
          {
            group: ['**/platform/defaults', '**/platform/defaults.ts', '**/platform/defaults.js'],
            message: "Importing from 'platform/defaults' is not allowed. Import `platform/Platform` and use `Platform.X` instead."
          },
        ]
      }
    ]
  }
};
