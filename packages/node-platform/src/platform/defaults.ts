/**
 * @module
 * @mergeModuleWith Platform
 */


import { PlatformDefaults as FoundationalPlatformDefaults } from '@okta/auth-foundation/internal';
import { type PlatformDependencies } from '@okta/auth-foundation/core';


/**
 * {@link AuthFoundation!PlatformDependencies | PlatformDependencies} implementations designed for Node.js
 *
 * @remarks
 * Currently identical to the `@okta/auth-foundation` defaults (in-memory DPoP key and nonce storage)
 */
// TODO: replace with Node.js-specific implementations as they're added
export const PlatformDefaults: PlatformDependencies = FoundationalPlatformDefaults;
