/**
 * @module
 * @mergeModuleWith OAuth2
 */

import type { ClientAuthentication } from '../types/index.ts';


/**
 * Describes the client being authenticated. Provided to {@link ClientSecretRegistry.get}
 *
 * @group OAuth2Client
 */
export interface ClientSecretRegistryContext {
  /** The `client_id` of the client being authenticated */
  clientId: string;
  /** The issuer (authorization server) the authenticated request will be sent to */
  issuer: URL;
  /** The client authentication method being applied */
  authentication: ClientAuthentication;
}

/**
 * Resolves the `client_secret` of a confidential client when a request requiring client authentication is sent
 * (token, revocation and introspection requests)
 *
 * @remarks
 * Accessed via `Platform.ClientSecretRegistry`. Only `@okta/node-platform` provides an implementation, so confidential
 * client authentication methods (`client_secret_basic`, `client_secret_post`) are only supported in Node.js. On all
 * other platforms no secret is ever resolved. Client secrets must never be shipped to browsers or mobile devices.
 *
 * Secrets are resolved at request time and are never stored alongside tokens, so a secret can be registered (or
 * rotated) at any point before a request requiring client authentication is sent
 *
 * @see
 * {@link https://datatracker.ietf.org/doc/html/rfc6749#section-2.3.1 | RFC 6749: Client Password}
 *
 * @group OAuth2Client
 */
export interface ClientSecretRegistry {
  /**
   * Returns the `client_secret` of the provided client, or `undefined` when none is available
   */
  get (client: ClientSecretRegistryContext): string | undefined | Promise<string | undefined>;
}
