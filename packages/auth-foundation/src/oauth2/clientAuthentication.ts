/**
 * @packageDocumentation
 * @internal
 *
 * Client authentication for confidential clients (RFC 6749 §2.3).
 *
 * Only `'none'` (public client) is supported by default. Platforms which can safely hold client credentials
 * (i.e. `@okta/node-platform`) enable additional methods via {@link registerClientAuthenticators}. Browser and
 * mobile platforms never register them, so confidential client configurations are rejected there.
 *
 * NOTE: client secrets are intentionally stored in module-scoped collections (rather than on
 * {@link Configuration}) so they are never serialized (`toJSON`, `getOptions`, `Token.Context`), never
 * appear in `util.inspect` / spreads, and cannot be read back via any public API. DO NOT export
 * the secret storage functions from a public entry point.
 */

import type { ClientAuthentication } from '../types/index.ts';
import type { OAuth2Request } from '../http/requests/OAuth2Request.ts';
import type { Configuration } from './configuration.ts';


/** @internal */
export type ConfidentialClientAuthentication = Exclude<ClientAuthentication, 'none'>;

/**
 * @internal
 * Credentials provided to a {@link ClientAuthenticator}
 */
export interface ClientCredentials {
  clientId: string;
  clientSecret: string;
}

/**
 * @internal
 * Applies a client authentication method to an outgoing {@link OAuth2Request}, before it is prepared
 *
 * @remarks
 * `authenticate` may be async to support assertion-based methods (e.g. `private_key_jwt`) in the future
 */
export interface ClientAuthenticator {
  readonly method: ConfidentialClientAuthentication;
  authenticate (request: OAuth2Request, credentials: ClientCredentials): void | Promise<void>;
}

const authenticators: Map<ClientAuthentication, ClientAuthenticator> = new Map();
// secret held by each live `Configuration` instance
const secrets: WeakMap<Configuration, string> = new WeakMap();
// secrets remembered by `issuer|clientId`, used to re-supply secrets to clients re-created from `Token.Context`
const registry: Map<string, string> = new Map();


// MARK: - Built-in authenticators

/**
 * Encodes a value via `application/x-www-form-urlencoded`, as required by RFC 6749 §2.3.1.
 * The output is always ASCII, therefore safe to pass to `btoa` even when the input contains non-Latin1 characters
 */
function formEncode (value: string): string {
  return new URLSearchParams({ v: value }).toString().slice(2);
}

/**
 * @internal
 * `client_secret_basic` - HTTP Basic authentication (RFC 6749 §2.3.1)
 */
export const clientSecretBasic: ClientAuthenticator = {
  method: 'client_secret_basic',
  authenticate (request, { clientId, clientSecret }) {
    request.headers.set('authorization', `Basic ${btoa(`${formEncode(clientId)}:${formEncode(clientSecret)}`)}`);
  }
};

/**
 * @internal
 * `client_secret_post` - credentials included in the request body (RFC 6749 §2.3.1)
 */
export const clientSecretPost: ClientAuthenticator = {
  method: 'client_secret_post',
  authenticate (request, { clientId, clientSecret }) {
    // clients MUST NOT use more than one authentication method in each request (RFC 6749 §2.3)
    request.headers.delete('authorization');
    request.body.set('client_id', clientId);
    request.body.set('client_secret', clientSecret);
  }
};


// MARK: - Registration

/**
 * @internal
 * Enables client authentication methods. Re-registering a method replaces the previous authenticator
 */
export function registerClientAuthenticators (...list: ClientAuthenticator[]): void {
  for (const authenticator of list) {
    authenticators.set(authenticator.method, authenticator);
  }
}

/** @internal */
export function isClientAuthenticationSupported (method: ClientAuthentication): boolean {
  return method === 'none' || authenticators.has(method);
}

/** @internal */
export function unsupportedClientAuthenticationMessage (method: ClientAuthentication): string {
  return `Client authentication method "${method}" is not supported on this platform. ` +
    'Confidential clients (client secrets) are only supported by @okta/node-platform';
}


// MARK: - Secret storage

/**
 * Builds a registry key from an issuer and client id. The issuer is normalized so equivalent URLs
 * (e.g. with or without a trailing slash) produce the same key. Returns `null` for invalid URLs
 */
function registryKey (issuer: string | URL, clientId: string): string | null {
  try {
    const url = new URL(issuer);
    return `${url.origin}${url.pathname.replace(/\/+$/, '')}|${clientId}`;
  }
  catch {
    return null;
  }
}

function remember (issuer: string | URL, clientId: string, clientSecret: string): void {
  const key = registryKey(issuer, clientId);
  if (key) {
    // last write wins (e.g. secret rotation); live `Configuration` instances retain their own secret
    registry.set(key, clientSecret);
  }
}

/**
 * @internal
 * Associates a secret with a `Configuration` instance and remembers it by the configuration's issuer and client id
 */
export function storeClientSecret (configuration: Configuration, clientSecret: string): void {
  secrets.set(configuration, clientSecret);
  remember(configuration.issuer, configuration.clientId, clientSecret);
}

/**
 * @internal
 * Remembers a configuration's secret under an additional issuer value. Used to record the issuer returned by the
 * authorization server's discovery document (which is written to `Token.Context`), when it differs from the
 * configured issuer URL. No-op for public clients
 */
export function aliasClientSecret (configuration: Configuration, issuer: string | URL): void {
  const clientSecret = secrets.get(configuration);
  if (clientSecret) {
    remember(issuer, configuration.clientId, clientSecret);
  }
}

/**
 * @internal
 * Returns a previously remembered secret for an issuer and client id, if available
 */
export function lookupClientSecret (issuer: string | URL, clientId: string): string | undefined {
  const key = registryKey(issuer, clientId);
  return key ? registry.get(key) : undefined;
}


// MARK: - Request authentication

/**
 * @internal
 * Applies the configuration's client authentication method to a request. No-op for public clients (`'none'`)
 *
 * @remarks
 * Intentionally NOT an `async` function: synchronous authenticators (all built-in methods) are applied synchronously,
 * so callers only need to `await` when an authenticator returns a `Promise`. Validation errors are thrown synchronously
 */
export function applyClientAuthentication (configuration: Configuration, request: OAuth2Request): void | Promise<void> {
  const { authentication, clientId } = configuration;
  if (authentication === 'none') {
    return;
  }

  // re-validated here (in addition to `Configuration` construction) in case the method was un-registered since
  const authenticator = authenticators.get(authentication);
  if (!authenticator) {
    throw new TypeError(unsupportedClientAuthenticationMessage(authentication));
  }

  const clientSecret = secrets.get(configuration);
  if (!clientSecret) {
    throw new TypeError(`Client authentication method "${authentication}" requires a clientSecret`);
  }

  return authenticator.authenticate(request, { clientId, clientSecret });
}

/**
 * @internal
 * Un-registers all authenticators and forgets all remembered secrets. Intended for testing
 */
export function resetClientAuthentication (): void {
  authenticators.clear();
  registry.clear();
}
