---
outline: [2, 3]
---

# @okta/node-platform

Platform library for Node.js environments for the Okta Client JavaScript ecosystem

> [!IMPORTANT]
> This library is in **beta** and does not yet provide Node.js-specific functionality. It currently re-exports `@okta/auth-foundation` and registers its default `Platform` dependencies (in-memory DPoP key and nonce storage)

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
