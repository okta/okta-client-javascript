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

Unlike browser and mobile platforms, Node.js (server-side) environments can safely hold client credentials. Importing `@okta/node-platform` (or `@okta/node-platform/core`) adds `clientSecret` (and `authentication`) to the TypeScript types of `OAuth2Client` configurations and `@okta/oauth2-flows` options. Confidential client authentication ([RFC 6749 §2.3](https://datatracker.ietf.org/doc/html/rfc6749#section-2.3)) is applied to all requests made to the authorization server's `token`, `revocation` and `introspection` endpoints.

> [!NOTE]
> `@okta/spa-platform` and `@okta/react-native-platform` do **not** support confidential clients: `clientSecret` is a type error on those platforms. This is enforced by TypeScript types only (there is no runtime check), so never ship a client secret to browsers or mobile devices

A `clientSecret` is optional. Without one, the client is a public client (`authentication: 'none'`)

```ts
import { OAuth2Client } from '@okta/node-platform';

// defaults to `client_secret_basic`
const client = new OAuth2Client({
  issuer: 'https://{yourOktaDomain}/oauth2/default',
  clientId: '{clientId}',
  clientSecret: process.env.CLIENT_SECRET,
  scopes: 'openid profile email offline_access'
});

// or, send the credentials in the request body
const postClient = new OAuth2Client({
  issuer: 'https://{yourOktaDomain}/oauth2/default',
  clientId: '{clientId}',
  clientSecret: process.env.CLIENT_SECRET,
  authentication: 'client_secret_post',
  scopes: 'openid profile email offline_access'
});
```

| `authentication` | Description |
| ------ | ------ |
| `'none'` | Public client (default when no `clientSecret` is provided) |
| `'client_secret_basic'` | Credentials are sent via the `Authorization` header (default when a `clientSecret` is provided) |
| `'client_secret_post'` | Credentials are sent in the request body |

`clientSecret` and `authentication` can also be passed directly to `@okta/oauth2-flows` flows (e.g. `new AuthorizationCodeFlow({ ..., clientSecret })`)

### Secret Handling

- The `clientSecret` is never serialized: it is excluded from `OAuth2Client.Configuration.toJSON()`, `getOptions()` and `Token.Context`. Only the `authentication` method is stored alongside tokens
- When a client is re-created from a stored token (for example `Credential.store(token)` or loading a stored `Credential`), the secret is resolved from an **in-memory** registry keyed by client id, populated when a client is constructed with a `clientSecret`. The registry only lives for the lifetime of the process: after a restart, construct the confidential client (with its `clientSecret`) before loading stored credentials
- Request hooks (`APIClient` interceptors, the `will_send` / `did_send` events, and DPoP `will_sign_proof`) have access to outgoing requests, including client credentials. Avoid logging full requests
