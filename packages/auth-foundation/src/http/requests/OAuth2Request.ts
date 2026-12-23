/**
 * @module
 * @mergeModuleWith OAuth2
 */

import type { OpenIdConfiguration } from '../../types/index.ts';
import type { OAuth2Client } from '../../oauth2/client.ts';
import { ClientAuthenticationError } from '../../errors/ClientAuthenticationError.ts';
import { Platform } from '../../platform/Platform.ts';
import { APIRequest } from './APIRequest.ts';

/**
 * Encodes a value via `application/x-www-form-urlencoded`, as required by RFC 6749 §2.3.1.
 * The output is always ASCII, therefore safe to pass to `btoa` even when the input contains non-Latin1 characters
 */
function formEncode (value: string): string {
  return new URLSearchParams({ v: value }).toString().slice(2);
}

/**
 * A builder class for {@link !Request} instances representing a OAuth2 endpoint request
 * @group OAuth2Client
 */
export abstract class OAuth2Request {
  /** HTTP headers for the outgoing request */
  headers: Headers = new Headers();
  /** HTTP body for the outgoing request */
  body: URLSearchParams = new URLSearchParams();
  /** Reference to the OAuth2 Metadata document from the authorization server */
  openIdConfiguration: OpenIdConfiguration;
  /** Configuration of the {@link OAuth2Client} being used to send the request */
  clientConfiguration: OAuth2Client.Configuration;
  /**
   * When `true`, the request is signed with the client's credentials (confidential clients only) when it's
   * {@link OAuth2Request.prepare | prepared}. Enabled for authorization server endpoints which authenticate
   * clients (token, revocation, introspection)
   */
  protected readonly requiresClientAuthentication: boolean = false;

  constructor (params: OAuth2Request.RequestParams) {
    this.openIdConfiguration = params.openIdConfiguration;
    this.clientConfiguration = params.clientConfiguration;
  }

  /** Returns the URL of the request */
  public abstract get url (): string;

  /**
   * Applies client authentication (RFC 6749 §2.3) to the request, based on {@link OAuth2Request.authentication}.
   * A no-op for public clients (`'none'`)
   *
   * NOTE: error messages must NEVER include the secret value
   */
  public async sign (): Promise<void> {
    const { clientId, issuer, authentication } = this.clientConfiguration;

    if (authentication === 'none') {
      if (this.requiresClientAuthentication) {
        this.headers.set('authorization', `Basic ${ btoa(formEncode(clientId)) }`);
      }

      return;
    }

    // resolved via `Platform.ClientSecretRegistry` (only provided by `@okta/node-platform`)
    const clientSecret = await Platform.ClientSecretRegistry.get({ clientId, issuer, authentication });

    if (!clientSecret) {
      throw new ClientAuthenticationError(
        `No client secret is available for client "${clientId}" (client authentication method "${authentication}").`,
        { code: 'MISSING_CLIENT_SECRET' }
      );
    }

    switch (authentication) {
      case 'client_secret_basic':
        this.headers.set('authorization', `Basic ${btoa(`${formEncode(clientId)}:${formEncode(clientSecret)}`)}`);
        break;
      case 'client_secret_post':
        this.body.set('client_id', clientId);
        this.body.set('client_secret', clientSecret);
        break;
      default:
        throw new TypeError(`Unsupported client authentication method "${authentication}"`);
    }
  }

  public async prepare (context: object = {}): Promise<APIRequest> {
    const url = new URL(this.url);

    await this.sign();

    return new APIRequest(url, {
      method: 'POST',
      // calling `.toString()` is required for RN. The default impl of `URLSearchParams` in RN doesn't
      // convert the object to a string body. Calling `.toString()` directly seems to fix the issue
      body: this.body.toString(),
      headers: this.headers,
      context
    });
  }
}

/**
 * @group OAuth2Client
 */
export namespace OAuth2Request {
  export interface RequestParams {
    /** Reference to the OAuth2 Metadata document from the authorization server */
    openIdConfiguration: OpenIdConfiguration;
    /** Configuration of the {@link OAuth2Client} being used to send the request */
    clientConfiguration: OAuth2Client.Configuration;
  }
}
