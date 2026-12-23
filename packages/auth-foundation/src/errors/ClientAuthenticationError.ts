/**
 * @module
 * @mergeModuleWith Core
 */

import { AuthSdkError } from './AuthSdkError.ts';


/**
 * Thrown when client authentication cannot be applied to a request which requires it, for example when no
 * `client_secret` can be resolved for a confidential client. The request is never sent
 *
 * @group Errors
 */
export class ClientAuthenticationError extends AuthSdkError {}
