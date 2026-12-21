/**
 * @packageDocumentation
 * @internal
 */

// Include all core exports
export * from './core.ts';

// MARK - Provide Node.js platform defaults

// eslint-disable-next-line no-restricted-imports
export * from './platform/defaults.ts';

import { Platform } from '@okta/auth-foundation/core';
// eslint-disable-next-line no-restricted-imports
import { PlatformDefaults } from './platform/defaults.ts';

// Register the Node.js Platform default singleton dependencies
Platform.registerDefaultsLoader(() => PlatformDefaults);
