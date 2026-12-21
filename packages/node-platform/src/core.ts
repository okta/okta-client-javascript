/**
 * @packageDocumentation
 * @internal
 *
 * NOTE: DO NOT INCLUDE ANY FILES WHICH DEPEND ON `@okta/oauth2-flows`
 *
 * Unlike `index.ts`, this entry point does NOT register default {@link AuthFoundation!Platform | Platform}
 * dependency implementations (see {@link AuthFoundation!PlatformRegistry.registerDefaultsLoader | registerDefaultsLoader})
 */

// MARK - Update UA

import {
  addEnv,
  registerClientAuthenticators,
  clientSecretBasic,
  clientSecretPost
} from '@okta/auth-foundation/internal';

// defined in rollup.config.mjs and jest.config.js
declare const __PKG_NAME__: string;
declare const __PKG_VERSION__: string;

addEnv(`${__PKG_NAME__}/${__PKG_VERSION__}`);

// MARK - Enable confidential clients
// Node.js (server-side) environments can safely hold client credentials. Browser and mobile platforms never
// register these, so confidential client configurations are rejected there.
// Registered in `core` (not `index`) since this is a platform capability, not a default `Platform` dependency

registerClientAuthenticators(clientSecretBasic, clientSecretPost);

// MARK - Re-export auth-foundation

export * from '@okta/auth-foundation/core';
