/**
 * @module
 * @mergeModuleWith OAuth2
 */

import type { JWK, JWKS } from '../jwt/index.ts';
import type { ConfigurationParams } from '../oauth2/configuration.ts';
// moved to separate file because it's so large
import type { OpenIdConfiguration } from './openid.ts';

/**
 * JSON format of an error response returned by authorization server
 * 
 * @group Types
 */
export interface OAuth2ErrorResponse {
  readonly error: string
  readonly errorDescription?: string
  readonly error_description?: string
  readonly errorUri?: string
  readonly error_uri?: string

  // readonly algs?: string
  // readonly scope?: string

  // readonly [parameter: string]: JsonValue | undefined
}


/**
 * Predicate for {@link OAuth2ErrorResponse}
 * 
 * @group Types
 */
export function isOAuth2ErrorResponse (input: unknown): input is OAuth2ErrorResponse {
  if (input && typeof input === 'object' && 'error' in input) {
    return true;
  }
  return false;
}

export { OpenIdConfiguration };
/**
 * Type predicate for {@link OpenIdConfiguration}
 * 
 * @group Types
 */
export function isOpenIdConfiguration (input: unknown): input is OpenIdConfiguration {
  if (input && typeof input === 'object' && 'issuer' in input) {
    return true;
  }
  return false;
}

/**
 * Type predicate for {@link Core.JWK | JWK}
 * 
 * @group Types
 */
export function isJWK (input: unknown): input is JWK {
  if (input && typeof input === 'object') {
    if ('alg' in input && 'kid' in input) {
      return true;
    }
  }
  return false;
}

/**
 * Type predicate for {@link Core.JWKS | JWKS}
 * 
 * @group Types
 */
export function isJWKS (input: unknown): input is JWKS {
  if (Array.isArray(input) && input.every(ele => isJWK(ele))) {
    return true;
  }
  return false;
}

export type { ConfigurationParams };

/**
 * Parameters needed to define an OAuth2 flow
 *
 * @remarks
 * `@okta/node-platform` extends this interface (via module augmentation) with confidential client parameters
 * (`clientSecret`, `authentication`), so client secrets are only available in the TypeScript types of server-side
 * (Node.js) programs. Client secrets must never be shipped to browsers or mobile devices.
 *
 * Because of this, values of this type may contain credentials and must NEVER be persisted, broadcast or otherwise
 * serialized
 *
 * @group Types
 */
export interface OAuth2Params {
  /** The Authorization Server's base URL */
  issuer: string | URL;
  /** The `client_id` registered with the {@link OAuth2Params.issuer | issuer} */
  clientId: string;
  /** Scopes to request, either space-delimited or as an array of individual scope strings */
  scopes: string | string[];
  /** Whether the {@link OAuth2Client} should request DPoP-bound tokens */
  dpop?: boolean;
}

/**
 * Possible values of `grant_type` for a `/token` request
 *
 * @group Types
 */
export type GrantType = 
  'authorization_code' |
  'refresh_token' |
  'password' |
  'urn:ietf:params:oauth:grant-type:token-exchange';

/**
 * Possible values of `token_type` from a `/token` response
 * 
 * @group Types
 */
export type TokenType = 'Bearer' | 'DPoP' | 'N_A';    // N_A is returned in interclient sso exchanges

/**
 * Possible values of {@link OAuth2.Configuration.authentication} property.
 * Determines how the {@link OAuth2Client} authenticates with the authorization server.
 * Values match the OpenID Connect `token_endpoint_auth_method` client metadata
 *
 * * `'none'` - public client (default)
 * * `'client_secret_basic'` - confidential client, secret sent via HTTP Basic authentication
 * * `'client_secret_post'` - confidential client, secret sent in the request body
 *
 * @remarks
 * Confidential client methods (`client_secret_*`) require a `clientSecret`, which is only available via `@okta/node-platform`
 *
 * @see
 * * {@link https://datatracker.ietf.org/doc/html/rfc6749#section-2.3 | RFC 6749: Client Authentication}
 * * {@link https://openid.net/specs/openid-connect-core-1_0.html#ClientAuthentication | OIDC 1.0 - Client Authentication}
 *
 * @group Types
 */
export type ClientAuthentication = 'none' | 'client_secret_basic' | 'client_secret_post';

// TODO: revisit (name, location)
export interface APIClientConfiguration {
  readonly baseURL: URL;
}

/**
 * Possible types of `acr_values` for OAuth2 requests
 * 
 * @group Types
 */
export type AcrValues = OktaAcrValues | string | string[];

/**
 * Possible `acr_values` of Okta authorization servers
 * 
 * @group Types
 * 
 * @see
 * https://developer.okta.com/docs/api/openapi/okta-oauth/oauth/tag/OrgAS/#tag/OrgAS/operation/authorize!in=query&path=acr_values&t=request
 */
// TODO: move this to enum or constant?
export type OktaAcrValues =
  /**
   * Phishing-Resistant
   */
  'phr' |
  /**
   * Phishing-Resistant Hardware-Protected
   */
  'phrh' |
  /**
   * Any one factor
   */
  'urn:okta:loa:1fa:any' |
  /**
   * Password only
   */
  'urn:okta:loa:1fa:pwd' |
  /**
   * Any two factors
   */
  'urn:okta:loa:2fa:any' |
  /**
   * Any two factors, if possible. Any two factors are presented only if the user is enrolled, otherwise any one factor is presented.
   */
  'urn:okta:loa:2fa:any:ifpossible';
