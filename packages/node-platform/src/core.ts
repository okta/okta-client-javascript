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

import type { ClientAuthentication } from '@okta/auth-foundation/core';
import { addEnv } from '@okta/auth-foundation/internal';

// defined in rollup.config.mjs and jest.config.js
declare const __PKG_NAME__: string;
declare const __PKG_VERSION__: string;

addEnv(`${__PKG_NAME__}/${__PKG_VERSION__}`);

// MARK - Enable confidential clients
// Node.js (server-side) environments can safely hold client credentials, so `clientSecret` is added to the
// `@okta/auth-foundation` types (`OAuth2Client` configuration and `@okta/oauth2-flows` options) for any program which
// imports `@okta/node-platform`. Browser and mobile platforms don't augment these types, so `clientSecret` is a type
// error there. NOTE: type-level only, there is no runtime enforcement

declare module '@okta/auth-foundation/core' {
  interface ConfidentialClientParams {
    /**
     * The `client_secret` issued by the authorization server. Providing a secret makes the client confidential
     * (defaults `authentication` to `'client_secret_basic'`)
     *
     * @see
     * {@link https://datatracker.ietf.org/doc/html/rfc6749#section-2.3.1 | RFC 6749: Client Password}
     */
    clientSecret?: string;
    /**
     * Client authentication method. Defaults to `'none'` (public client), or `'client_secret_basic'` when a
     * `clientSecret` is provided
     */
    authentication?: ClientAuthentication;
  }
}

// MARK - Re-export auth-foundation

export * from '@okta/auth-foundation/core';
