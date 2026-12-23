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

import type { ClientAuthentication, ClientSecretRegistry } from '@okta/auth-foundation/core';
import { OAuth2Client } from '@okta/auth-foundation/core';
import { addEnv } from '@okta/auth-foundation/internal';

// defined in rollup.config.mjs and jest.config.js
declare const __PKG_NAME__: string;
declare const __PKG_VERSION__: string;

addEnv(`${__PKG_NAME__}/${__PKG_VERSION__}`);

// MARK - Enable confidential clients
// Node.js (server-side) environments can safely hold client credentials, so clients default to confidential client
// authentication (`client_secret_basic`). Secrets are resolved at request time via `Platform.ClientSecretRegistry`,
// which only `@okta/node-platform` provides. Other platforms (browser, mobile) never resolve a secret, so confidential
// client authentication fails there before any request is sent. Public clients use `authentication: 'none'`

OAuth2Client.Configuration.DefaultOptions.authentication = 'client_secret_basic';

declare module '@okta/auth-foundation/core' {
  interface OAuth2Params {
    /**
     * Client authentication method. Defaults to `'client_secret_basic'` in Node.js (confidential client), whose secret
     * is resolved via {@link AuthFoundation!ClientSecretRegistry | ClientSecretRegistry}. Use `'none'` for public clients
     */
    authentication?: ClientAuthentication;
  }

  interface PlatformDependencies {
    /**
     * Resolves confidential client secrets when requests requiring client authentication are sent.
     * Required by `@okta/node-platform`
     */
    ClientSecretRegistry: ClientSecretRegistry;
  }
}

// MARK - Re-export auth-foundation

export * from '@okta/auth-foundation/core';

// MARK - Node.js platform

export * from './platform/ClientSecretRegistry.ts';
