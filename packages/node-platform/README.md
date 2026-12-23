---
outline: [2, 3]
---

# @okta/node-platform

Platform library for Node.js environments for the Okta Client JavaScript ecosystem

> [!IMPORTANT]
> This library is in **beta**. It currently re-exports `@okta/auth-foundation`, registers its default `Platform` dependencies (in-memory DPoP key and nonce storage) and enables [confidential clients](#confidential-clients)

## Requirements

- Node >= 20.11.0
- Peer dependencies: `@okta/auth-foundation`

## Installation

```sh
yarn add @okta/auth-foundation @okta/node-platform
```

## Entry Points

```ts
// default: core + side effects (recommended)
import { /* ... */ } from '@okta/node-platform';

// core: no side effects
import { /* ... */ } from '@okta/node-platform/core';
```

(Recommended) Importing `@okta/node-platform` has the following side effects:

- Registers the `@okta/node-platform` Platform defaults

All core exports are available via `@okta/node-platform/core` to avoid the side effects, if required. When using `/core`, `Platform.registerDefaultsLoader` must be called before any other SDK code runs

> All exports from `@okta/auth-foundation` are re-exported from `@okta/node-platform`. Always import from `@okta/node-platform` or a subpath

## Confidential Clients

Unlike browser and mobile platforms, Node.js (server-side) environments can safely hold client credentials, so `@okta/node-platform` defaults every `OAuth2Client` to a **confidential client** (`authentication: 'client_secret_basic'`). Confidential client authentication ([RFC 6749 §2.3](https://datatracker.ietf.org/doc/html/rfc6749#section-2.3)) is applied to all requests made to the authorization server's `token`, `revocation` and `introspection` endpoints.

Client secrets are **not** passed to `OAuth2Client`. They are resolved through `Platform.ClientSecretRegistry` each time a request requiring client authentication is sent. Register secrets on the default (in-memory) registry, `ClientSecrets`, at application startup:

```ts
import { OAuth2Client, ClientSecrets } from '@okta/node-platform';

ClientSecrets.set('{clientId}', process.env.CLIENT_SECRET);

// confidential client, credentials sent via the `Authorization` header (`client_secret_basic`)
const client = new OAuth2Client({
  issuer: 'https://{yourOktaDomain}/oauth2/default',
  clientId: '{clientId}',
  scopes: 'openid profile email offline_access'
});

// or, send the credentials in the request body
const postClient = new OAuth2Client({
  issuer: 'https://{yourOktaDomain}/oauth2/default',
  clientId: '{clientId}',
  authentication: 'client_secret_post',
  scopes: 'openid profile email offline_access'
});

// public clients must opt out
const publicClient = new OAuth2Client({
  issuer: 'https://{yourOktaDomain}/oauth2/default',
  clientId: '{publicClientId}',
  authentication: 'none',
  scopes: 'openid profile email offline_access'
});
```

| `authentication` | Description |
| ------ | ------ |
| `'client_secret_basic'` | Credentials are sent via the `Authorization` header (**default** in Node.js) |
| `'client_secret_post'` | Credentials are sent in the request body |
| `'none'` | Public client, no client secret is used |

`authentication` can also be passed directly to `@okta/oauth2-flows` flows (e.g. `new AuthorizationCodeFlow({ ..., authentication: 'none' })`)

> [!NOTE]
> `@okta/spa-platform` and `@okta/react-native-platform` do **not** support confidential clients. They provide no `ClientSecretRegistry`, so a confidential `authentication` method fails before any request is sent. Never ship a client secret to browsers or mobile devices

### Client Secret Registry

`ClientSecrets` is an `InMemoryClientSecretRegistry`, keyed by client id:

- `ClientSecrets.set(clientId, secret)` registers a secret. Calling it again **rotates** the secret: every client using that client id uses the new secret on its next request
- `ClientSecrets.delete(clientId)` and `ClientSecrets.clear()` remove secrets
- `ClientSecrets.defaultSecret` (opt-in) is used for any client id without a registered secret

To resolve secrets from elsewhere (for example a secret manager), provide your own registry. `get` may be asynchronous and receives the client id, issuer and authentication method:

```ts
import { Platform } from '@okta/node-platform';

Platform.configure({
  ClientSecretRegistry: {
    get: async ({ clientId, issuer }) => mySecretManager.read(`okta/${clientId}`)
  }
});
```

When using `@okta/node-platform/core` with `Platform.registerDefaultsLoader`, the loader must provide a `ClientSecretRegistry`

### Secret Handling

- Client secrets are never stored alongside tokens. `Token.toJSON()`, `Token.Context` and `Token.Metadata` only contain the `authentication` method
- Secrets are resolved when a request is sent, so reading stored tokens (`Credential.getDefault()`, `Credential.find()`, `Credential.store(token)`) never requires one. A refresh, revocation or introspection request fails with a `ClientAuthenticationError` (before anything is sent) when no secret can be resolved
- Token storage is trusted: a stored token's context determines the authorization server (and its discovery document) a re-created client sends its client credentials to. Use integrity-protected storage
- Request hooks (`APIClient` interceptors, the `will_send` / `did_send` events, and DPoP `will_sign_proof`) have access to outgoing requests, including client credentials. Avoid logging full requests
