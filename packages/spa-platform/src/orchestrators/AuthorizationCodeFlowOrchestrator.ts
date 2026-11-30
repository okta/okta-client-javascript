/**
 * @module
 * @mergeModuleWith Orchestrators
 */

import {
  Token,
  hasSameValues,
  isSuperset,
  toRelativeUrl,
  TokenOrchestrator,
  TokenOrchestratorError,
  EventEmitter
} from '@okta/auth-foundation/core';
import type { JsonRecord } from '@okta/auth-foundation/core';
import { AuthorizationCodeFlow } from '../flows/index.ts';
import { Credential } from '../Credential/index.ts';


/** @internal */
const defaultOptions: AuthorizationCodeFlowOrchestrator.Options = {
  avoidPrompting: false,
  emitBeforeRedirect: true,
  getOriginalUri: () => {
    return toRelativeUrl(window.location.href);
  }
};

/**
 * An implementation of {@link AuthFoundation!TokenOrchestrator | TokenOrchestrator} leveraging 
 * {@link Flows.AuthorizationCodeFlow | AuthorizationCodeFlow}
 * 
 * Out-of-the-box this orchestrator will handle performing [Authorzation Code flow](/docs/references/authorization_code_flow) as well
 * as storing and refreshing tokens.
 * 
 * > [!IMPORTANT]
 * > `AuthorizationCodeFlowOrchestrator` is **NOT** available from the default export since it requires `@okta/oauth2-flows`.
 * >
 * > Use `import { AuthorizationCodeFlowOrchestrator } from '@okta/spa-platform/flows'`.
 * 
 * @remarks
 * `AuthorizationCodeFlowOrchestrator` defaults to {@link Flows!AuthorizationCodeFlow.PerformRedirect | PerformRedirect}. This requires the application
 * handles the redirect via {@link AuthorizationCodeFlowOrchestrator.resumeFlow}.
 * 
 * @typeParam E - Map of all events fired from {@link TokenOrchestrator.emitter}
 * 
 * @see
 * * [SPA Platform: Authorization Code Flow](/api/spa-platform/#authorization-code-flow)
 * * {@link Flows.AuthorizationCodeFlow | AuthorizationCodeFlow}
 */
export class AuthorizationCodeFlowOrchestrator<
  E extends AuthorizationCodeFlowOrchestrator.Events = AuthorizationCodeFlowOrchestrator.Events
> extends TokenOrchestrator<AuthorizationCodeFlowOrchestrator.TokenParams, E> {
  /**
   * Possible events: {@link AuthorizationCodeFlowOrchestrator.Events}
   */
  protected readonly emitter: EventEmitter<E> = new EventEmitter();

  /**
   * Enables {@link AuthorizationCodeFlowOrchestrator.TokenParams | TokenParams} (like `originalUri` and `stateData`)
   * to be provided via orchestrator consumers, like `FetchClient`
   *
   * @internal
   */
  protected readonly authParamKeys = {
    ...TokenOrchestrator.authorizeParamKeys,
    originalUri: undefined,
    stateData: undefined,
  } satisfies TokenOrchestrator.AuthorizeParamKeys<AuthorizationCodeFlowOrchestrator.TokenParams>;

  options: AuthorizationCodeFlowOrchestrator.Options = defaultOptions;

  constructor (
    public readonly flow: AuthorizationCodeFlow,
    init: Partial<AuthorizationCodeFlowOrchestrator.Options> = {}
  ) {
    const { avoidPrompting, emitBeforeRedirect, getOriginalUri, tags } = init;
    super();
    this.options = {
      tags,
      avoidPrompting: avoidPrompting ?? defaultOptions.avoidPrompting,
      emitBeforeRedirect: emitBeforeRedirect ?? defaultOptions.emitBeforeRedirect,
      getOriginalUri: getOriginalUri ?? defaultOptions.getOriginalUri,
    };
  }

  /**
   * Defines how to handle the authorization code redirect via
   * {@link AuthFoundation!AuthorizationCodeFlow.resume | AuthorizationCodeFlow.resume}
   *
   * throws if an OAuth2 error is returned
   */
  public async resumeFlow (redirectUri: string = window.location.href) {
    try {
      const { token, context } = await this.flow.resume(redirectUri);

      const { tags } = context;
      await this.storeCredential(token, tags);

      return context;
    }
    catch (err) {
      if (err instanceof Error) {
        this.emitter.emit('error', { error: err });
      }
      throw err;
    }
  }

  /**
   * Defines how to search storage for an existing token
   * 
   * @remarks
   * By default this method performs superset-based comparisons on `scopes` and `tags`, and matches
   * a requested `acrValues` against the stored token's `acr` claim.
   */
  public async selectCredential (options: TokenOrchestrator.AuthorizeParams): Promise<Credential | null> {
    const filter: Partial<Token.Metadata> = { scopes: options.scopes, acrValues: options.acrValues };

    if (this.options.tags?.length ?? 0 > 0) {
      filter.tags = this.options.tags;
    }

    const matcher = (meta: Token.Metadata) => {
      const { scopes, tags, claims } = meta;

      if (filter.tags && !hasSameValues(filter.tags, tags)) {
        return false;
      }

      // stored token must contain (at least) all requested scopes
      if (filter.scopes && !isSuperset(scopes, filter.scopes)) {
        return false;
      }

      // Stored token must have been issued at an acceptable authentication context. Without this a
      // stored single-factor token satisfies a request for `urn:okta:loa:2fa:any`, so no step-up is
      // attempted - and a token that *was* stepped up cannot be told apart from one that wasn't.
      //
      // Membership rather than equality: `acrValues` is a list of *acceptable* values, so a token
      // whose `acr` is any one of them satisfies the request. Comparing for equality would reject a
      // two-factor token for a request naming only `urn:okta:loa:1fa:pwd` and force a pointless
      // re-prompt. `acr` values are opaque identifiers with no defined ordering, so there is no
      // notion of "stronger than" to rely on here - enumerating the acceptable values is what the
      // plural `acr_values` request parameter is for.
      if (filter.acrValues) {
        const acr = claims?.acr;

        if (typeof acr !== 'string') {
          return false;
        }

        const acceptable = Array.isArray(filter.acrValues) ? filter.acrValues : [filter.acrValues];

        if (!acceptable.includes(acr)) {
          return false;
        }
      }

      return true;
    };

    return (await Credential.find(matcher))[0] ?? null;
  }

  /**
   * Defines how to store a newly acquired token
   * @internal
   */
  protected async storeCredential (token: Token, tags: string[] | undefined = this.options.tags): Promise<Credential> {
    return await Credential.store(token, tags);
  }

  /**
   * Defines how to request a token from Authorization Server
   *
   * @param params - OAuth2 parameters of the requested token
   * @internal
   */
  protected async requestToken (params: AuthorizationCodeFlowOrchestrator.TokenParams): Promise<Token | null> {
    if (this.flow.inProgress) {
      throw new TokenOrchestratorError('flow already in progress');
    }

    // TODO: handle requesting tokens from a different AS than the current flow is configured against
    // if (!this.flow.client.configuration.matches(params)) {
    // }

    // NOTE: passing different scopes is supported
    if ((params.clientId && params.clientId !== this.flow.client.configuration.clientId) ||
      (params.issuer && (new URL(params.issuer)).href !== this.flow.client.configuration.baseURL.href)
    ) {
      throw new TokenOrchestratorError('providing a differing `clientId` or `issuer` is not currently supported');
    }

    // `acrValues` and `maxAge` change what the authorization server *does* - re-prompt for a
    // stronger factor, or for a session older than `maxAge` - so they have to reach the authorize
    // request. `maxAge` is compared against `undefined` rather than tested for truthiness, because
    // `max_age=0` means "re-authenticate unconditionally" and is a meaningful request.
    //
    // `clientId` and `issuer` are deliberately still omitted: the guard above rejects any value
    // differing from the flow's own, so forwarding them would be redundant.
    const context = {
      ...(params.scopes && { scopes: params.scopes }),
      ...(params.acrValues && { acrValues: params.acrValues }),
      ...(params.maxAge !== undefined && { maxAge: params.maxAge })
    };

    if (this.options.avoidPrompting) {
      await this.flow.start({}, context);
      const { token } = await AuthorizationCodeFlow.PerformSilently(this.flow);
      const newCredential = await this.storeCredential(token);
      return newCredential.token;
    }

    // handle with redirect
    // copied so neither the caller's `stateData` nor the object held by the flow is mutated by the merge below
    const { originalUri, stateData } = params;
    const meta: JsonRecord = { ...stateData };
    if (originalUri !== undefined) {
      meta.originalUri = originalUri;
    }
    else if (meta.originalUri === undefined) {
      meta.originalUri = this.options.getOriginalUri();
    }

    if (this.options.emitBeforeRedirect) {
      // promise blocks thread until the `done` function is called in the loginPrompt listener
      let resolve;
      const promise = new Promise((res) => {
        resolve = res;
      });

      this.emitter.emit('login_prompt_required', { done: resolve, params });
      const event = await promise;
      if (typeof event === 'object') {
        Object.assign(meta, event);   // merges `meta` object with result from login prompt event
      }
    }

    await this.flow.start(meta, context);
    await AuthorizationCodeFlow.PerformRedirect(this.flow);     // returns a promise that never resolves

    throw new TokenOrchestratorError('Fatal error, failed to perform redirect');    // this line should never be reached
  }

  /**
   * Determines if a valid token already exists in storage, otherwise requests a new token
   *
   * @remarks
   * `originalUri` and `stateData` are only used if a redirect is required. They are returned by
   * {@link AuthorizationCodeFlowOrchestrator.resumeFlow} once the user has authenticated.
   * `originalUri` defaults to {@link AuthorizationCodeFlowOrchestrator.Options.getOriginalUri | Options.getOriginalUri}
   * (the current `window.location`, unless configured otherwise), which routers may not have updated yet while
   * a route loader or guard runs. In that case, provide the destination explicitly.
   *
   * @example
   * ```ts
   * // React Router loader
   * const loader = ({ request }) => {
   *   const { pathname, search, hash } = new URL(request.url);
   *   return orchestrator.getToken({ originalUri: pathname + search + hash });
   * };
   * ```
   */
  public async getToken (params: AuthorizationCodeFlowOrchestrator.TokenParams = {}): Promise<Token | null> {
    const credential = await this.selectCredential(params);
    // token found in storage
    if (credential) {
      try {
        await credential.refreshIfNeeded();
        return credential.token;
      }
      catch (err) {
        // swallow refresh errors, attempt to request new token if refresh cannot succeed

        // emit error, mostly for debugging purposes
        if (err instanceof Error) {
          this.emitter.emit('error', { error: err });
        }

        // remove the token which couldn't be refreshed
        credential.remove();
      }
    }

    return this.requestToken(params);
  }

  /**
   * Removes invalidated tokens from storage
   */
  public async invalidateToken (id: string): Promise<void> {
    const credential = await Credential.with(id);
    return credential?.remove();
  }
}

/** {@inheritDoc AuthorizationCodeFlowOrchestrator} */
export namespace AuthorizationCodeFlowOrchestrator {
  /**
   * Options to define behavior of {@link AuthorizationCodeFlowOrchestrator}.
   */
  export type Options = {
    avoidPrompting: boolean;
    emitBeforeRedirect: boolean;
    /**
     * Provides the orchestrator-wide default `originalUri`: the route the application should return the user to
     * once they have authenticated. It is returned by {@link AuthorizationCodeFlowOrchestrator.resumeFlow}.
     *
     * @remarks
     * Defaults to the current `window.location` (path, query and hash).
     *
     * This is evaluated each time a redirect is about to start, and only if the `originalUri` was not already provided
     * by {@link AuthorizationCodeFlowOrchestrator.TokenParams | getToken({ originalUri })} or `stateData.originalUri`.
     *
     * Use it for app-wide policy which applies to every redirect, including redirects triggered indirectly
     * (e.g. via `FetchClient`). Examples are removing a base path or locale prefix. Set it once, when constructing
     * the orchestrator.
     *
     * To override the value for a single call (e.g. within a router loader or guard, where `window.location` is not
     * updated yet), pass `originalUri` to {@link AuthorizationCodeFlowOrchestrator.getToken | getToken}
     * (or `fetchClient.fetch(url, { originalUri })`) rather than reassigning this option.
     *
     * @example
     * ```ts
     * const orchestrator = new AuthorizationCodeFlowOrchestrator(flow, {
     *   // app is served from `/app`, but its routes are relative to that base path
     *   getOriginalUri: () => {
     *     const { pathname, search, hash } = window.location;
     *     return pathname.replace(/^\/app/, '') + search + hash;
     *   }
     * });
     * ```
     */
    getOriginalUri: () => string;
    tags?: string[]
  };

  /**
   * Parameters accepted by {@link AuthorizationCodeFlowOrchestrator.getToken}
   */
  export type TokenParams = TokenOrchestrator.AuthorizeParams & {
    /**
     * The route to return the user to after authenticating. Shorthand for `stateData.originalUri`, which it overrides.
     * Defaults to {@link AuthorizationCodeFlowOrchestrator.Options.getOriginalUri | Options.getOriginalUri}
     * (the current `window.location`, unless configured otherwise)
     */
    originalUri?: string;
    /**
     * Data to persist across the redirect, returned as the `context` of
     * {@link AuthorizationCodeFlowOrchestrator.resumeFlow}. Must be JSON-serializable
     */
    stateData?: JsonRecord;
  };

  /**
   * A map of possible events emitted by {@link AuthorizationCodeFlowOrchestrator.emitter} 
   * @interface
   */
  export type Events = {
    'login_prompt_required': { done: () => void, params: AuthorizationCodeFlowOrchestrator.TokenParams };
  } & TokenOrchestrator.Events;
}
