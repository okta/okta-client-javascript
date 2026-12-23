/**
 * @module
 * @mergeModuleWith Platform
 */


import { PlatformDefaults as FoundationalPlatformDefaults } from '@okta/auth-foundation/internal';
import { type PlatformDependencies } from '@okta/auth-foundation/core';
import { InMemoryClientSecretRegistry } from './ClientSecretRegistry.ts';


/**
 * The default {@link AuthFoundation!ClientSecretRegistry | ClientSecretRegistry} (in-memory). Register confidential
 * client secrets here at application startup
 *
 * @example
 * ```ts
 * import { ClientSecrets } from '@okta/node-platform';
 *
 * ClientSecrets.set('{clientId}', process.env.CLIENT_SECRET);
 * ```
 */
export const ClientSecrets = new InMemoryClientSecretRegistry();

/**
 * {@link AuthFoundation!PlatformDependencies | PlatformDependencies} implementations designed for Node.js
 *
 * @remarks
 * The `@okta/auth-foundation` defaults (in-memory DPoP key and nonce storage), plus an in-memory
 * {@link AuthFoundation!ClientSecretRegistry | ClientSecretRegistry} ({@link ClientSecrets})
 */
// TODO: replace with Node.js-specific implementations as they're added
export const PlatformDefaults: PlatformDependencies = {
  ...FoundationalPlatformDefaults,
  ClientSecretRegistry: ClientSecrets
};
