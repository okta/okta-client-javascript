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

import { addEnv } from '@okta/auth-foundation/internal';

// defined in rollup.config.mjs and jest.config.js
declare const __PKG_NAME__: string;
declare const __PKG_VERSION__: string;

addEnv(`${__PKG_NAME__}/${__PKG_VERSION__}`);

// MARK - Re-export auth-foundation

export * from '@okta/auth-foundation/core';
