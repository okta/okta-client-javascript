/**
 * @module OAuth2
 * 
 * @groupDescription DPoP
 * Defined in {@link https://datatracker.ietf.org/doc/html/rfc9449 | RFC 9449}, Demonstrating Proof of Possession (DPoP)
 * is a **significant** security improvement which binds OAuth2 tokens to a private/public key pair. The private key is only
 * accessible to the requesting client. Any resource server (or `refresh_token` grant) requests made with bound tokens are
 * required to be signed by the private key. Any requests which attempt to use bound tokens without a valid signature will be
 * rejected. This results in a significantly improved security posture against token theft-based attacks, as tokens are nearly
 * useless without access to the private key they are bound to.
 * 
 * @groupDescription PKCE
 * Defined in {@link https://datatracker.ietf.org/doc/html/rfc7636 | RFC 7636}, Proof Key for Code Exchange (PKCE) helps protect
 * authorization codes (returned as the query paramter `code`) when performing `Authorization Code Flow`. 
 * The client generates a cryptographically-random string and hashes it (the challenge). Both the challenge andhashing algorithm are 
 * provided to the authorization server as parameters to `/authorize`. When the client receives the `code` from the authorization server, 
 * it must provide a `code_verifier`, the orginial pre-hashed string when the `code` is exchanged for tokens. The token exchange will fail 
 * if an incorrect verifier is provided.
 */

/* eslint max-depth: [2, 4] */
import type {
  OpenIdConfiguration,
  OAuth2ErrorResponse,
  JsonRecord
} from '../types/index.ts';
import type { IDTokenValidatorContext } from '../jwt/IDTokenValidator.ts';
import { isJWKS, isOAuth2ErrorResponse, isOpenIdConfiguration } from '../types/index.ts';
import { OAuth2Error, JWTError, TokenError } from '../errors/index.ts';
import { validateURL, validateString } from '../utils/validators.ts';
import {
  JWT,
  JWKS,
  DefaultIDTokenValidator,
  IDTokenValidator,
  DefaultTokenHashValidator,
  TokenHashValidator
} from '../jwt/index.ts';
import { APIClient, APIRequest, type OAuth2Request } from '../http/index.ts';
import { Configuration as ConfigurationConstructor, type ConfigurationParams } from './configuration.ts';
import { applyClientAuthentication, aliasClientSecret } from './clientAuthentication.ts';
import { TokenInit, Token } from '../Token.ts';
import { UserInfo } from './requests/UserInfo.ts';
import { PromiseQueue } from '../utils/PromiseQueue.ts';
import { EventEmitter } from '../utils/EventEmitter.ts';
import { hasSameValues } from '../utils/index.ts';
import { Timestamp } from '../utils/TimeCoordinator.ts';
import { Platform } from '../platform/Platform.ts';


// ref: https://developer.okta.com/docs/reference/api/oidc/

/**
 * @group OAuth2Client
 * @typeParam E - Map of all events fired from {@link APIClient.emitter}
 * @noInheritDoc
 */
export class OAuth2Client<E extends OAuth2Client.Events = OAuth2Client.Events> extends APIClient<E> {
  /**
   * @group Validators
   */
  public static readonly idTokenValidator: IDTokenValidator = DefaultIDTokenValidator;
  /**
   * @group Validators
   */
  public static readonly accessTokenValidator: TokenHashValidator = DefaultTokenHashValidator('accessToken');

  /** @internal */
  #httpCache: Map<string, JsonRecord> = new Map();
  /** @internal */
  #pendingRefresh: Map<string, Promise<Token | OAuth2ErrorResponse>> = new Map();
  /** @internal */
  protected readonly queue: PromiseQueue = new PromiseQueue();

  /**
   * Possible events: {@link OAuth2Client.Events}
   */
  readonly emitter: EventEmitter<E> = new EventEmitter();
  /**
   * Configuration of client
   * 
   * @remarks 
   */
  readonly configuration: OAuth2Client.Configuration;

  constructor (params: ConfigurationParams | OAuth2Client.Configuration) {
    const configuration = params instanceof OAuth2Client.Configuration ? params : new OAuth2Client.Configuration(params);
    super(configuration);
    this.configuration = configuration;
  }

  /** @internal */
  protected getDPoPNonceCacheKey (request: APIRequest): string {
    return `${this.configuration.clientId}.${super.getDPoPNonceCacheKey(request)}`;
  }

  /**
   * @remarks
   * Auth Servers return a 400 with dpop-nonce header and a json body identifying the error
   * 
   * @see
   * - https://datatracker.ietf.org/doc/html/rfc9449#section-8
   * - https://datatracker.ietf.org/doc/html/rfc9449#figure-20
   * 
   * @internal
   */
  protected async checkForDPoPNonceErrorResponse (response: Response): Promise<string | undefined> {
    if (response.status === 400) {
      const json = await response.clone().json();

      if (isOAuth2ErrorResponse(json) && json.error === 'use_dpop_nonce') {
        const nonce = response.headers.get('dpop-nonce');
        if (nonce && validateString(nonce)) {
          return nonce;
        }
      }
    }
  }

  /** @internal */
  protected async prepareDPoPNonceRetry (request: APIRequest, nonce: string): Promise<void> {
    request.context.dpopNonce = nonce;
    return this.signTokenRequestWithDPoP(request);
  }

  /** @internal */
  protected async signTokenRequestWithDPoP (request: APIRequest, nonce?: string): Promise<void> {
    const { dpopPairId } = request.context;
    // dpop nonce may not be available for this request (undefined), this is expected
    const dpopNonce = nonce ?? await this.getDPoPNonceFromCache(request);
    await Platform.DPoPSigningAuthority.sign(request, { keyPairId: dpopPairId, nonce: dpopNonce });
  }

  /** @internal */
  protected async processResponse(response: Response, request: APIRequest): Promise<void> {
    await super.processResponse(response, request);

    if (this.configuration.syncClockWithAuthorizationServer) {
      // NOTE: this logic will not work on CORS requests, the Date header needs to be allowlisted via access-control-expose-headers
      const dateHeader = response.headers.get('date');
      if (dateHeader) {
        const parsedDate = new Date(dateHeader);
        if (parsedDate.toString() !== 'Invalid Date') {
          const serverTime = Timestamp.from(parsedDate);
          const skew = Math.round(serverTime.timeSince(Date.now() / 1000));
          Platform.TimeCoordinator.clockSkew = skew;
        }
      }
    }
  }

  /** @internal */
  protected async getJson (url: URL, options: OAuth2Client.GetJsonOptions = {}): Promise<JsonRecord> {
    const { skipCache } = { ...OAuth2Client.DefaultGetJsonOptions, ...options };

    if (!skipCache && this.#httpCache.has(url.href)) {
      return this.#httpCache.get(url.href)!;
    }

    const headers = new Headers();
    headers.set('accept', 'application/json');

    const response = await this.fetch(url, {
      headers,
      method: 'GET',
      redirect: 'manual',
      // https://developer.mozilla.org/en-US/docs/Web/API/RequestInit#cache
      cache: skipCache ? 'reload': 'default'
    });
    const json = await response.json();

    this.#httpCache.set(url.href, json);
    return json;
  }

  /**
   * Cleans up resources associated with the client instance to prevent leaks.
   */
  public dispose () {
    super.dispose();
    this.#httpCache.clear();
  }

  /**
   * Retrieves the Authorization Server's OpenID configuration
   * 
   * @see
   * {@link https://datatracker.ietf.org/doc/html/rfc8414#section-3 | RFC 8414: Obtaining Authorization Server Metadata}
   */
  public async openIdConfiguration (options: OAuth2Client.GetJsonOptions = {}): Promise<OpenIdConfiguration> {
    const url = this.configuration.discoveryURL;

    const openIdConfig = await this.getJson(url, options);
    if (!isOpenIdConfiguration(openIdConfig)) {
      throw new OAuth2Error('Unexpected payload from `/.well-known/openid-configuration`');
    }
    return openIdConfig;
  }

  /**
   * Retrieves authorization server's `jwks_uri` endpoint.
   * Resulting {@link Core.JWKS | JWKS} are used to perform `id_token` validation
   * 
   * @see {@link https://datatracker.ietf.org/doc/html/rfc8414#section-2 | RFC 8414 - Authorization Server Metadata}
   */
  public async jwks (options: OAuth2Client.GetJsonOptions = {}): Promise<JWKS> {
    const openIdConfig = await this.openIdConfiguration(options);
    const url = openIdConfig.jwks_uri!;
  
    const jwks = await this.getJson(new URL(url), options);
  
    if (!isJWKS(jwks.keys)) {
      throw new OAuth2Error(`Unexpected response from ${openIdConfig.jwks_uri}`);
    }

    // `isJWKS` is type predicate
    return jwks.keys;
  }

  /**
   * @internal
   * Applies client authentication (for confidential clients) to an authorization server request, then
   * prepares it to be sent. No client authentication is applied for public clients (`authentication: 'none'`)
   *
   * @remarks
   * Client authentication is applied before DPoP signing; the DPoP proof only covers `htm`/`htu`.
   *
   * Intentionally NOT `async`: when client authentication is synchronous (`'none'` and all built-in methods) the request
   * is prepared synchronously, so errors thrown by {@link OAuth2Request.prepare} (e.g. a missing endpoint) are thrown
   * synchronously, preserving error precedence in callers which run requests concurrently (e.g. `exchange`)
   */
  protected prepareAuthenticatedRequest (request: OAuth2Request, context: object = {}): APIRequest | Promise<APIRequest> {
    const pending = applyClientAuthentication(this.configuration, request);
    return pending ? pending.then(() => request.prepare(context)) : request.prepare(context);
  }

  /** @internal */
  protected async sendTokenRequest (
    tokenRequest: Token.TokenRequest,
    requestContext: OAuth2Client.TokenRequestContext = {}
  ): Promise<Token | OAuth2ErrorResponse> {
    const { dpopPairId } = requestContext;
    const request = await this.prepareAuthenticatedRequest(tokenRequest, { dpopPairId });

    const { acrValues, maxAge } = tokenRequest;

    if (this.configuration.dpop) {
      request.context.dpopPairId = dpopPairId;
      await this.signTokenRequestWithDPoP(request);
    }

    const response = await this.send(request);
    let json = await response.json();

    if (isOAuth2ErrorResponse(json)) {
      if (
        // proper error is returned from AS
        OAuth2Client.isDPoPProofClockSkewError(json) &&
        // request hasn't been retried too many times previously
        request.canRetry() &&
        // (heuristic) the TimeCoordinator updated with a meaningful time difference (~2.5 mintues)
        Math.abs(Date.now() - Platform.TimeCoordinator.clockSkew) >= 150
      ) {
        // If a JWT (DPoP Proof) clock skew error is returned we can retry the request.
        // The `Date` header of the /token response will be have been processed, hopefully
        // this will align the client's clock with the Authorization Server's
        await this.signTokenRequestWithDPoP(request);     // re-sign request (with new `TimeCoordinator.now()`)
        const retryReponse = await this.retry(request);   // trigger retry
        json = await retryReponse.json();
      }

      // redundant, but handles scenario where retry returns error
      if (isOAuth2ErrorResponse(json)) {
        return json;
      }
    }

    // `Token.Context.issuer` is the issuer from the discovery document, which may differ from the configured issuer URL.
    // Remember a confidential client's secret under that issuer too, so clients re-created from the context can find it
    aliasClientSecret(this.configuration, tokenRequest.openIdConfiguration.issuer);

    const tokenContext: Token.Context = {
      issuer: tokenRequest.openIdConfiguration.issuer,
      clientId: this.configuration.clientId,
      scopes: (json.scope ?? this.configuration.scopes).split(' '),
      ...(acrValues && { acrValues }),
      ...(maxAge && { maxAge }),
      clientSettings: this.configuration.getOptions()
    };

    if (this.configuration.dpop && dpopPairId) {
      tokenContext.dpopPairId = dpopPairId;
    }

    const result: TokenInit = {
      tokenType: json.token_type,
      expiresIn: json.expires_in,
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      issuedTokenType: json.issued_token_type,
      scopes: json.scope,
      context: tokenContext
    };

    if (json.id_token) {
      result.idToken = new JWT(json.id_token);
    }

    if (tokenRequest instanceof Token.RefreshRequest && tokenRequest.id) {
      result.id = tokenRequest.id;
    }

    const token = new Token(result);
    return token;
  }

  /** @internal */
  protected async validateToken (
    request: Token.TokenRequest,
    keySet: JWKS,
    token: Token
  ): Promise<Token | OAuth2ErrorResponse> {
    // Token Exchange (RFC 8693) responses will return a property "access_token", but are not required 
    // to be OAuth2 tokens ("access_token" is used for historical reasons). Therefore bypass token
    // validation, as it should only be performed on OAuth2 tokens.
    if (token.tokenType === 'N_A') {
      return token;
    }

    if (this.configuration.dpop && token.tokenType !== 'DPoP') {
      throw new TokenError(`'${token.tokenType}' token received when DPoP expected`);
    }

    if (token.idToken) {
      // eslint-disable-next-line camelcase
      const { issuer, id_token_signing_alg_values_supported } = await this.openIdConfiguration();

      if (!validateURL(issuer, this.configuration.allowHTTP)) {
        throw new TokenError('invalidConfiguration');
      }

      const context = request as IDTokenValidatorContext;

      // Will throw if invalid
      OAuth2Client.idTokenValidator.validate(token.idToken, new URL(issuer), this.configuration.clientId, {
        // eslint-disable-next-line camelcase
        supportedAlgs: id_token_signing_alg_values_supported,
        allowHTTP: this.configuration.allowHTTP,
        ...context
      });

      await OAuth2Client.accessTokenValidator.validate(token.accessToken, token.idToken);

      // TODO: if deviceSecret: await Token.deviceSecretValidator.validate

      let isIDTokenValid: boolean;
      try {
        // attempt to verify idToken with current keySet (via jwks, which may be cached and therefore stale)
        isIDTokenValid = await token.idToken.verifySignature(keySet);
      }
      catch (err) {
        // indicates no public key was found in current keySet
        if (err instanceof JWTError && err.message === 'No public key found') {
          // attempts to re-fetch jwks (bypassing cache) and re-verifies idToken
          const newKeySet = await this.jwks({ skipCache: true });
          isIDTokenValid = await token.idToken.verifySignature(newKeySet);
        }
        else {
          throw err;
        }
      }

      if (!isIDTokenValid) {
        throw new JWTError('Unable to verify id token signature');
      }
    }

    return token;
  }

  /**
   * Attempts a `token_endpoint` request. If the request is sucessful, the resulting tokens are validated
   * 
   * @see
   * * {@link https://datatracker.ietf.org/doc/html/rfc8414#section-2 | RFC 8414 - Authorization Server Metadata}
   * * {@link https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation | OIDC 1.0 - ID Token Validation}
   */
  public async exchange (request: Token.TokenRequest): Promise<Token | OAuth2ErrorResponse> {
    const context: OAuth2Client.TokenRequestContext = {};
    if (this.configuration.dpop) {
      const dpopPairId = await Platform.DPoPSigningAuthority.createDPoPKeyPair();
      context.dpopPairId = dpopPairId;
    }

    const [keySet, response] = await Promise.all([
      this.jwks(),
      this.sendTokenRequest(request, context)
    ]);

    if (isOAuth2ErrorResponse(response)) {
      return response;
    }

    return this.validateToken(request, keySet, response);
  }

  /**
   * Attempts to refresh the provided token, using the {@link Token.refreshToken | refreshToken}
   * 
   * @remarks
   * Requires `offline_access` to a scope in the orginial authentication request
   * 
   * @see {@link https://datatracker.ietf.org/doc/html/rfc6749#section-6 | RFC 6749 - Refreshing an Access Token}
   */
  public async refresh (token: Token, scopes?: string[]): Promise<Token | OAuth2ErrorResponse> {
    if (!token.refreshToken) {
      throw new OAuth2Error(`Missing token: refreshToken`);
    }

    // If there is a pending refresh request for a giving refresh token, wait that request to resolve
    if (this.#pendingRefresh.has(token.refreshToken)) {
      // refresh tokens are often single use, therefore sending concurrent requests against the same token
      // will most likely fail anyways, therefore waiting for the pending refresh request to finish still
      // has value even if the requests aren't indentical (aka different scopes)
      const response = await this.#pendingRefresh.get(token.refreshToken)!;
      // only propagate the result of the refresh request if the scopes match
      // TODO: consider propagating result if requests results in an OAuth Error (we would be unable to compare scopes)
      if (!isOAuth2ErrorResponse(response) && hasSameValues(response.scopes, scopes ?? token.scopes)) {
        return response;
      }
    }

    const tokenRequest = this.queue.push(this.performRefresh.bind(this, token, scopes));
    tokenRequest.finally(() => {
      // clean up pendingRefresh map
      if (token.refreshToken) {
        this.#pendingRefresh.delete(token.refreshToken);
      }
    });

    this.#pendingRefresh.set(token.refreshToken, tokenRequest);
    return tokenRequest;
  }

  /** @internal */
  protected async sendRefreshRequest (request: Token.RefreshRequest, context: OAuth2Client.TokenRequestContext) {
    // await (new Promise((resolve) => { setTimeout(resolve, 15000)}));
    // console.log('sending token request')
    return this.sendTokenRequest(request, context);
  }

  /** @internal */
  /* eslint max-statements: [2, 28] */
  protected async performRefresh (token: Token, scopes?: string[]) {
    if (!token.refreshToken) {
      return { error: `Missing token: refreshToken` };
    }

    const openIdConfiguration = await this.openIdConfiguration();
    const refreshParams: Token.RefreshRequestParams = {
      id: token.id,
      openIdConfiguration,
      clientConfiguration: this.configuration,
      refreshToken: token.refreshToken
    };

    if (!scopes) {
      refreshParams.scope = this.configuration.scopes;
    }
    else if (scopes.length > 0) {
      refreshParams.scope = scopes.join(' ');
    }

    const request = new Token.RefreshRequest(refreshParams);

    const context: OAuth2Client.TokenRequestContext = {};
    if (token.context?.dpopPairId) {
      context.dpopPairId = token.context.dpopPairId;
    }

    this.emitter.emit('token_will_refresh', { token });

    const [keySet, response] = await Promise.all([
      this.jwks(),
      this.sendRefreshRequest(request, context)
    ]);

    if (isOAuth2ErrorResponse(response)) {
      return response;
    }

    let newToken: Token;
    let refreshedToken: Token;

    // when refresh is used to produce a downscoped token via:
    // 1. providing a sub-set of scopes
    // 2. providing no scopes (empty array)
    if (!hasSameValues(response.scopes, token.scopes) || scopes?.length === 0) {
      refreshedToken = new Token({
        ...(token.toJSON() as TokenInit),
        id: token.id,
        refreshToken: response.refreshToken
      });

      const tokenInit = { ...response.toJSON() } as TokenInit;
      newToken = new Token({
        ...tokenInit,
        // downscoped token should "inherit" context from "parent" token
        context: { ...refreshedToken.context, ...tokenInit.context },
        // token endpoint will return the original scopes during an empty downscope refresh
        scopes: (scopes?.length ?? -1) >= 1 ? response.scopes : undefined,
        refreshToken: undefined
      });
    }
    // standard token refresh
    else {
      newToken = response.merge(token);
      refreshedToken = newToken;
    }

    await this.validateToken(request, keySet, newToken);
    this.emitter.emit('token_did_refresh', { token: refreshedToken });
    return newToken;
  }

  /**
   * Attempts a `revocation_endpoint` request with the provided {@link Token}
   * @param token - The token to be revoked
   * @param type - Possible values:<br/>
   *   * `'ALL'` - revokes both the `access_token` and `refresh_token`.<br/>
   *   * `'ACCESS'` - revokes **only** the `access_token`.<br/>
   *   * `'REFRESH'` - revokes **only** the `refresh_token`.
   * 
   * @see {@link https://datatracker.ietf.org/doc/html/rfc7009 | RFC 7009 - OAuth 2.0 Token Revocation }
   */
  public async revoke (token: Token, type: Token.RevokeType): Promise<void | OAuth2ErrorResponse> {
    if (type === 'ALL') {
      return this.revokeAll(token);
    }

    let tokenString: string | undefined;
    let hint: 'access_token' | 'refresh_token' | undefined;

    switch (type) {
      case 'ACCESS':
        tokenString = token.accessToken;
        hint = 'access_token';
        break;
      case 'REFRESH':
        tokenString = token.refreshToken;
        hint = 'refresh_token';
        break;
      default:
        throw new Error(`Unrecognized Token Type: ${type}`);
    }

    if (!tokenString || !hint) {
      throw new TokenError(`missing expected token (${type})`);
    }

    const openIdConfiguration = await this.openIdConfiguration();
    const request = await this.prepareAuthenticatedRequest(new Token.RevokeRequest({
      openIdConfiguration,
      token: tokenString,
      hint,
      clientConfiguration: this.configuration
    }));

    const response = await this.send(request);

    if (!response.ok) {
      // error responses are JSON (RFC 7009 §2.2.1); tolerate a non-JSON body rather than throwing a parse error
      const json = await response.json().catch(() => null);
      if (isOAuth2ErrorResponse(json)) {
        return json;
      }
    }
  }

  /** @internal */
  protected async revokeAll (token: Token): Promise<void | OAuth2ErrorResponse> {
    const types: Token.RevokeType[] = ['ACCESS'];

    if (token.refreshToken) {
      types.push('REFRESH');
    }

    const responses = await Promise.all(
      types.map(type => this.revoke(token, type))
    );

    for (const r of responses) {
      if (isOAuth2ErrorResponse(r)) {
        return r;
      }
    }
  }

  /**
   * Attempts an `introspection_endpoint` request with the provided {@link Token}
   * 
   * @see {@link https://datatracker.ietf.org/doc/html/rfc7662 | RFC 7662 - OAuth 2.0 Token Introspection }
   */
  public async introspect (token: Token, kind: Token.Kind): Promise<Token.IntrospectResponse | OAuth2ErrorResponse> {
    const openIdConfiguration = await this.openIdConfiguration();
    const request = await this.prepareAuthenticatedRequest(new Token.IntrospectRequest({
      openIdConfiguration,
      token,
      type: kind,
      clientConfiguration: this.configuration
    }));

    const response = await this.send(request);
    const json = await response.json();

    if (isOAuth2ErrorResponse(json)) {
      return json;
    }

    return json as Token.IntrospectResponse;
  }

  /**
   * Attempts an `userinfo_endpoint` request with the provided {@link Token}
   * 
   * @remarks
   * The user profile returned by this method will vary based on user's profle data and organization settings
   * @inlineType UserInfo
   * 
   * @see {@link https://openid.net/specs/openid-connect-core-1_0.html#UserInfo | OIDC 1.0 - UserInfo Endpoint}
   */
  public async userInfo (token: Token): Promise<UserInfo | OAuth2ErrorResponse> {
    const openIdConfiguration = await this.openIdConfiguration();
    const request = new UserInfo.Request({
      openIdConfiguration,
      clientConfiguration: this.configuration,
      token
    }).prepare();

    await token.authorize(request);     // signs request with authorization header
    const response = await this.send(request);
    const json = await response.json();

    if (isOAuth2ErrorResponse(json)) {
      return json;
    }

    return json as UserInfo;
  }
}

/**
 * @group OAuth2Client
 */
export namespace OAuth2Client {
  /** @reexport */
  export const Configuration = ConfigurationConstructor;
  export type Configuration = InstanceType<typeof ConfigurationConstructor>;

  /**
   * @interface
   * Map of events fired from {@link OAuth2Client.emitter}
   * 
   * @example
   * ```ts
   * // key = Event name
   * // value = Event Type
   * client.emitter.on('will_send', ({ request }) => {
   *   console.log(request.url.href);
   * });
   * ```
   */
  export type Events = {
    /**
     * Triggered when a token refresh attempt begins
     */
    'token_will_refresh': { token: Token };
    /**
     * Triggered when a token refresh attempt succeeds
     */
    'token_did_refresh': { token: Token };
  } & APIClient.Events;

  /** @internal */
  export type TokenRequestContext = {
    dpopPairId?: string;
  };

  /** @internal */
  export const DefaultGetJsonOptions: GetJsonOptions = { skipCache: false };
  /** @internal */
  export type GetJsonOptions = {
    skipCache?: boolean;
  };

  /**
   * When a client has the incorrect time, all DPoP JWTs signed by the client will be rejected by the
   * authorization or resource server because the JWT's claims cannot be validated. This method checks
   * server responses for this specific error condition.
   * 
   * @remarks
   * This method has only been tested against Okta authorization servers. Different IDPs may use a
   * different `error_description`.
   */
  export function isDPoPProofClockSkewError (error: OAuth2ErrorResponse) {
    return error.error === 'invalid_dpop_proof' && (
      error.error_description === 'The DPoP proof JWT is issued in the future.' ||
      error.error_description === 'The DPoP proof JWT is issued more than five minutes in the past.'
    );
  }
}
