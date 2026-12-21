/**
 * @module
 * @mergeModuleWith Core
 */

import { AuthSdkError } from './AuthSdkError.ts';


/**
 * Thrown when the {@link Platform} registry cannot resolve a dependency.
 *
 * @group Errors
 */
export class PlatformRegistryError extends AuthSdkError {}
