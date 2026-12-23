# Changelog

All notable changes to this project will be documented in this file.

## [0.12.0]

### `@okta/auth-foundation`

### Added
- `PlatformRegistryError` is now exported from `@okta/auth-foundation/core`.
- Confidential client authentication (`client_secret_basic`, `client_secret_post`). Client secrets are resolved at request time via `Platform.ClientSecretRegistry` (`ClientSecretRegistry` interface), which only `@okta/node-platform` provides, and are never stored alongside tokens.
- `ClientAuthenticationError`, thrown (before sending) when client authentication cannot be applied to a request.

### Fixed
- `OAuth2Client.revoke` now returns OAuth2 error responses instead of re-sending the request.
- A failed `OAuth2Client.refresh` no longer causes an unhandled promise rejection (fatal in Node.js).

### `@okta/node-platform`

### Added
- Confidential client support. Clients default to `authentication: 'client_secret_basic'`; register secrets via `ClientSecrets` (an `InMemoryClientSecretRegistry`) or provide a custom `ClientSecretRegistry`. Public clients use `authentication: 'none'`.

### `@okta/spa-platform`

### Fixed
- `AuthorizationCodeFlowOrchestrator.requestToken` now forwards `acrValues` and `maxAge` into the flow context, so both reach the authorize request. Previously they were dropped when building the context, so a requested step-up never reached the authorization server ([#90](https://github.com/okta/okta-client-javascript/pull/90))
- `AuthorizationCodeFlowOrchestrator.selectCredential` now matches a requested `acrValues` against the `acr` claim of each candidate's `idToken`. Previously a stored single-factor token satisfied a request for a stronger authentication context, so no step-up was attempted ([#90](https://github.com/okta/okta-client-javascript/pull/90))

### Added
- `AuthorizationCodeFlowOrchestrator`'s `login_prompt_required` event now carries a `reason` of `authentication_required` or `step_up_required`, so a listener can handle a step-up differently from a first-time sign-in ([#90](https://github.com/okta/okta-client-javascript/pull/90))

## [0.11.1] - 2026-12-04

### `@okta/auth-foundation`

### Fixed
- Time comparisons now apply `TimeCoordinator.clockTolerance` leniently fixing an issue with non-zero tolerance configurations. ([#94](https://github.com/okta/okta-client-javascript/pull/94))

## [0.11.0] - 2026-23-10

### `@okta/auth-foundation`

### Added
- Added `isSuperset` comparison function ([#85](https://github.com/okta/okta-client-javascript/pull/85))
- Added `DPoPSigningAuthority.Events`. `DPoPSigningAuthority` now emit events when signing proofs ([#88](https://github.com/okta/okta-client-javascript/pull/88))
  - Provides a means to override claims as needed.
- Added a generic `P` (param-type) to `TokenOrchestrator` to enable implementation-specific parameters ([#89](https://github.com/okta/okta-client-javascript/pull/89))

### Fixed
- Fixed issues with `JWT` clock-based validations ([#86](https://github.com/okta/okta-client-javascript/pull/86))

### `@okta/spa-platform`

### Fixed
- Improves error handling thrown by abstract methods in `HostOrchestrator.Host` ([#82](https://github.com/okta/okta-client-javascript/pull/82))
- `AuthorizationCodeFlowOrchestrator.selectCredential` no longer matches on subset-scoped tokens in storage. Now correctly requests a new token when scopes cannot be satisfied from a stored token([#85](https://github.com/okta/okta-client-javascript/pull/85))
- Updates `TokenOrchestrator` types to utilize new type param. Orchestrator-specific parameters can now be provided ([#89](https://github.com/okta/okta-client-javascript/pull/89))

## [0.10.0] - 2026-09-23

### `@okta/auth-foundation`

### Added
- Expands `JWT.verifySignature` to accept `CryptoKey` instances as well as `JWKS` ([#66](https://github.com/okta/okta-client-javascript/pull/66))
- Added support for OAuth 2.0 Token Exchange flow (and token_type `N/A`)

### Changed
- `randomBytes` now accepts a `length` parameter, defaulting to the previous hardcoded value of `32` ([#49](https://github.com/okta/okta-client-javascript/pull/49))

### `@okta/oauth2-flows`

### Added
- Added `ResourceOwnerFlow` (for Native clients) ([#48](https://github.com/okta/okta-client-javascript/pull/48))
- Added `TokenExchangeFlow`, a generic [RFC 8693](https://datatracker.ietf.org/doc/html/rfc8693) OAuth 2.0 Token Exchange flow.

#### Changed
- `AuthorizationCodeFlow.parseRedirectUri()` errors for a missing `code` or `state` now have `code: 'MISSING_REDIRECT_PARAM'`

### `@okta/spa-platform`

### Added
- Added `InterclientAccessExchangeFlow`, the web-app side of [Native-to-Web SSO](https://developer.okta.com/docs/guides/native-to-web-sso/main/).
  * `InterclientAccessExchangeFlow.parseNativeHandoff()` reads the native app's interclient `token` (and optional `path`) from a URL, defaulting to `window.location`, and returns `null` when the URL isn't a handoff
  * `InterclientAccessExchangeFlow.PerformNativeHandoff()` attaches that `interclient_token` to the `/authorize` request. When no params are given it parses `window.location` itself, and removes the token from the address bar before redirecting

#### Changed
- `AuthorizationCodeFlow.resume()` now removes the query string from the current URL (via `history.replaceState`) after a successful `resume()` using the default `window.location.href`, so navigating back cannot replay a consumed (one-time-use) authorization code
- `AuthorizationCodeFlowOrchestrator.getToken()` now accepts `originalUri` and `stateData`, allowing the redirect destination and additional state data to be provided per call. ([#79]https://github.com/okta/okta-client-javascript/pull/79)

### Fixed
- `BrowserTokenStorage` now correctly stores and generates a 12 byte `iv` when encrypted stored tokens ([#49](https://github.com/okta/okta-client-javascript/pull/49))
- `BrowserTokenStorage.getMetadata` no longer decrypts token internally ([#49](https://github.com/okta/okta-client-javascript/pull/49))

### `@okta/react-native-platform`

### Added
- Added `ResourceOwnerFlow` ([#48](https://github.com/okta/okta-client-javascript/pull/48))
- Added `InterclientAccessFlow` (from `@okta/react-native-platform/flows`), the native side of Native-to-Web SSO. It exchanges the current session for a single-use interclient token and builds the web app's bootstrap URL
- Added `SSOWebView` (via `@okta/react-native-platform/webview`), a wrapper around `react-native-webview`'s `WebView` which performs Native-to-Web SSO before loading the web app.

## [0.9.1] - 2026-10-09

### `@okta/auth-foundation`

#### Fixed
- Fixed `EventEmitter`'s internal `signals` map being keyed by `keyof Events`, which made `EventEmitter<Events>` (and therefore `TokenOrchestrator<Events>`) invariant in `Events` and rejected any orchestrator subclass that widened its event map (e.g. constructing `FetchClient` with a custom `AuthorizationCodeFlowOrchestrator<Events>`) ([#61](https://github.com/okta/okta-client-javascript/pull/61))

## [0.9.0] - 2026-09-21

### `@okta/auth-foundation`

#### Added
- Added `Configuration.getOptions()` to `OAuth2Client.Configuration`, returning the client's `authentication`, `allowHTTP`, and `syncClockWithAuthorizationServer` settings ([#35](https://github.com/okta/okta-client-javascript/pull/35))
- Added `allowHTTP` to `IDTokenValidatorContext`, allowing ID token issuer-scheme validation to be skipped on a per-call basis ([#35](https://github.com/okta/okta-client-javascript/pull/35))
- Added `TokenStorage.loadDefaultTokenId()` to explicitly (re)query storage for the default token id ([#35](https://github.com/okta/okta-client-javascript/pull/35))
- Added `jku`, `x5u`, `x5t`, and `x5c` to `JWTHeader`, and `use` to `JWK` ([#35](https://github.com/okta/okta-client-javascript/pull/35))

#### Changed
- **Breaking:** `TokenStorage` implementations must now implement `loadDefaultTokenId(): Promise<string | null>`, and `defaultTokenId` may be `undefined` (not yet loaded from storage) in addition to `string | null` ([#35](https://github.com/okta/okta-client-javascript/pull/35))

#### Fixed
- Fixed `allowHTTP: true` on `OAuth2Client.Configuration` not being honored during ID token validation, causing `http://` issuers to fail even when explicitly allowed ([#35](https://github.com/okta/okta-client-javascript/pull/35))
- Fixed `OAuth2Client` instances reconstructed from stored tokens (e.g. via `Credential.find`) losing the original client's `authentication`/`allowHTTP`/`syncClockWithAuthorizationServer` settings ([#35](https://github.com/okta/okta-client-javascript/pull/35))

### `@okta/oauth2-flows`

#### Changed
- **Breaking:** `AuthorizationCodeFlow.resume()` now requires an explicit `redirectUri` (`string | URL | URLSearchParams`) and no longer falls back to `window.location.href` ([#35](https://github.com/okta/okta-client-javascript/pull/35))

### `@okta/react-native-platform`

Initial beta release for React Native. See the [docs](https://okta.github.io/okta-client-javascript/api/react-native-platform/) for more details.

### `@okta/react-native-webcrypto-bridge`

Initial beta release, providing a native WebCrypto implementation for React Native.

## [0.8.1] - 2026-09-29

### `@okta/auth-foundation`

- Changes default of `syncClockWithAuthorizationServer` to `false` ([#53](https://github.com/okta/okta-client-javascript/pull/53))

#### Fixed

### `@okta/spa-platform`

#### Fixed
- Payload structure of tab-sync events changed, causing failure with mismatched SDK versions on same page. Updates channel used to avoid crossing events. ([#53](https://github.com/okta/okta-client-javascript/pull/53))

## [0.8.0] - 2026-09-15

### `@okta/auth-foundation`

#### Added
- Added `dispose()` to `Credential`, `OAuth2Client`, and `APIClient` to release listeners and cached resources when a credential is removed ([#39](https://github.com/okta/okta-client-javascript/pull/39))
- Added an optional `{ signal: AbortSignal }` option to `EventEmitter.on()`, and a `clear()` method, for automatic listener cleanup ([#39](https://github.com/okta/okta-client-javascript/pull/39))

#### Fixed
- Fixed a memory leak where every constructed `Credential` added a listener to the shared `CredentialCoordinator` emitter that was never removed, retaining every `Credential` (and its `OAuth2Client`) for the lifetime of the page ([#39](https://github.com/okta/okta-client-javascript/pull/39))
- `DefaultCredentialDataSource.remove()`/`.clear()` now dispose removed credentials instead of only removing them from the internal cache ([#39](https://github.com/okta/okta-client-javascript/pull/39))

### `@okta/spa-platform`

#### Fixed
- Cross-tab credential sync no longer broadcasts full token payloads over `BroadcastChannel`; tabs now read the current value from storage, and only when they already reference the credential in question, reducing memory pressure across many open tabs ([#39](https://github.com/okta/okta-client-javascript/pull/39))
- `IndexedDBStore` CRUD operations now resolve on `transaction.oncomplete` rather than `request.onsucces` ([#40](https://github.com/okta/okta-client-javascript/pull/40))

## [0.7.2] - 2026-04-09

### `@okta/spa-platform`

#### Fixed
- Fixes package exports to ensure `@okta/oauth2-flows` is truly an _optional_ dependency ([#28](https://github.com/okta/okta-client-javascript/pull/28))

## [0.7.1] - 2026-04-06

### `@okta/auth-foundation`

#### Added
- Added `invalidateToken` abstract method to `TokenOrchestrator` ([#26](https://github.com/okta/okta-client-javascript/pull/26))

#### Fixed
- `FetchClient` will now remove tokens when `401` is received (via `invalidateToken`) ([#26](https://github.com/okta/okta-client-javascript/pull/26))

### `@okta/spa-platform`

#### Added
- Implements `invalidateToken` within `HostOrchestrator` and `AuthorizationCodeFlowOrchestrator` ([#26](https://github.com/okta/okta-client-javascript/pull/26))

## [0.7.0] - 2026-03-19

### `@okta/auth-foundation`

#### Added
- Warnings for mismatched `TaskBridge` message versions ([#21](https://github.com/okta/okta-client-javascript/pull/21))

## [0.6.0] - 2026-03-18

### `@okta/auth-foundation`

#### Added
- Clock synchronization with Authorization Server ([#16](https://github.com/okta/okta-client-javascript/pull/16))

#### Changed
- Refactored to `PlatformRegistry` pattern ([#18](https://github.com/okta/okta-client-javascript/pull/18))

### `@okta/oauth2-flows`

#### Changed
- Refactored to `PlatformRegistry` pattern ([#18](https://github.com/okta/okta-client-javascript/pull/18))

### `@okta/spa-platform`

#### Changed
- Refactored to `PlatformRegistry` pattern ([#18](https://github.com/okta/okta-client-javascript/pull/18))

## [0.5.4] - 2025-12-09

### `@okta/auth-foundation`

#### Fixed
- Improved `EventEmitter` typing within abstract classes ([#12](https://github.com/okta/okta-client-javascript/pull/12))

### `@okta/oauth2-flows`

#### Fixed
- Improved `EventEmitter` typing within abstract classes ([#12](https://github.com/okta/okta-client-javascript/pull/12))

### `@okta/spa-platform`

#### Fixed
- Improved `EventEmitter` typing within abstract classes ([#12](https://github.com/okta/okta-client-javascript/pull/12))

## [0.5.3] - 2025-12-05

### `@okta/auth-foundation`

#### Added
- Adds object hashing function to produce predictable cache keys ([#11](https://github.com/okta/okta-client-javascript/pull/11))

### `@okta/oauth2-flows`

#### Fixed
- Added context to errors thrown in `AuthorizationCodeFlow` ([#9](https://github.com/okta/okta-client-javascript/pull/9))
- Fixed `Token.Metadata` handling in `TokenStorage` ([#10](https://github.com/okta/okta-client-javascript/pull/10))

### `@okta/spa-platform`

#### Fixed
- Improved local cache in `HostOrchestrator.SubApp` ([#11](https://github.com/okta/okta-client-javascript/pull/11))

## [0.5.2] - 2025-11-25

### `@okta/auth-foundation`

#### Added
- Adds defaults to Configuration classes ([#8](https://github.com/okta/okta-client-javascript/pull/8))

#### Fixed
- `APIClient` improvements ([#7](https://github.com/okta/okta-client-javascript/pull/7))

## [0.5.1] - 2025-11-12

### `@okta/auth-foundation`

#### Added
- Adds `TaskBridge` (bi-directional messaging) class ([#4](https://github.com/okta/okta-client-javascript/pull/4))

#### Fixed
- Upgraded TypeScript target to `es2022` ([#2](https://github.com/okta/okta-client-javascript/pull/2))

### `@okta/oauth2-flows`

#### Added
- Adds `LogoutFlow` abstract class ([#1](https://github.com/okta/okta-client-javascript/pull/1))

#### Fixed
- Upgraded TypeScript target to `es2022` ([#2](https://github.com/okta/okta-client-javascript/pull/2))

### `@okta/spa-platform`

#### Added
- Adds POST submit for /logout endpoint ([#1](https://github.com/okta/okta-client-javascript/pull/1))

#### Fixed
- Refactors `HostOrchestrator` to utilize `TaskBridge` ([#4](https://github.com/okta/okta-client-javascript/pull/4))
- Upgraded TypeScript target to `es2022` ([#2](https://github.com/okta/okta-client-javascript/pull/2))