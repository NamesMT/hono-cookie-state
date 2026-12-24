<!-- eslint-disable markdown/no-multiple-h1 -->
<!-- eslint-disable markdown/no-unused-definitions -->
<div align="center">

<h1>Hono Cookie State</h1>

</div>

# hono-cookie-state ![TypeScript heart icon](https://img.shields.io/badge/♡-%23007ACC.svg?logo=typescript&logoColor=white)

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![Codecov][codecov-src]][codecov-href]
[![Bundlejs][bundlejs-src]][bundlejs-href]
[![TypeDoc][TypeDoc-src]][TypeDoc-href]

* [hono-cookie-state ](#hono-cookie-state-)
  * [Overview](#overview)
  * [Features](#features)
  * [Usage](#usage)
    * [Install package](#install-package)
    * [Import and use](#import-and-use)
    * [How long state lasts](#how-long-state-lasts)
    * [Rotate the secret](#rotate-the-secret)
    * [Know when a cookie is rejected](#know-when-a-cookie-is-rejected)
    * [Limits](#limits)
  * [Roadmap](#roadmap)
  * [Credits and Notes](#credits-and-notes)
  * [Releasing](#releasing)
  * [License](#license)

## Overview

**hono-cookie-state** is a simple library to persist data / states in cookies for Hono, securely (via [`iron-webcrypto`](https://github.com/brc-dd/iron-webcrypto)) and with type-safety.

## Features

+ 👌 TypeScript

## Usage

### Install package

```sh
# npm
npm install hono-cookie-state

# bun
bun add hono-cookie-state

# pnpm
pnpm install hono-cookie-state
```

### Configure a secret

Set `COOKIE_STATE_SECRET` in the runtime environment or pass `secret` directly. Generate a random value once (for example, with `openssl rand -hex 32`) and store it in your deployment’s secret manager. Use the same value across instances.

The middleware rejects missing secrets and strings shorter than 32 characters before your handler runs.

### Import and use

```ts
import type { CookieState } from 'hono-cookie-state'
import { Hono } from 'hono'
import { createCookieState } from 'hono-cookie-state'

// Change `state.data`; the cookie updates when it changes or half its lifetime has passed
const app = new Hono()
  .use(createCookieState({
    key: 'hiWorld',
    cookieOptions: {
      maxAge: 90 * 60, // 90 mins
      sameSite: 'Lax',
      secure: true,
      path: '/',
      httpOnly: true,
    },
  }))
  // For simple inline usage, variable type is automatically populated to context chain
  .get('/sample', async (c) => {
    const state = c.var.hiWorld // is of type CookieState<any>
    state.data.hi = 'world'
    return c.text('OK')
  })

// For more complex usage, you can populate Hono's init Env:
const typedApp = new Hono<{ Variables: { hiWorld: CookieState<{ hello: string }> } }>()
// Or pass the data type into createCookieState, note you need to also pass the key as the second generic, due to TS limitation:
createCookieState<{ hello: string }, 'hiWorld'>({
  key: 'hiWorld',
})
```

Set `httpOnly`, `secure`, `sameSite` and `maxAge` yourself, as above: without `cookieOptions` the cookie has none of them, and its value never expires. Use `sameSite: 'None'` only if other sites must send the cookie.

### How long state lasts

State is always lost when a visitor stays away for `maxAge`, and can be lost after half of it. A visit after half of `maxAge`, or within the last 16 minutes, renews the cookie for another full `maxAge`. A visitor who returns at least every half `maxAge` therefore keeps their state.

Set `autoRefreshSession: false` to end a session `maxAge` after its last change, even for active visitors. A cookie with a fixed `expires` date or no `maxAge` is never renewed.

### Rotate the secret

Pass a list with the new secret first. New cookies use the first secret; the others only read existing cookies, which move to the new secret on their next request (unless `autoRefreshSession` is off).

```ts
createCookieState({
  key: 'hiWorld',
  secret: env => [env.COOKIE_STATE_SECRET!, env.OLD_COOKIE_STATE_SECRET!].filter(Boolean),
})
```

Remove the old secret after your cookies’ `maxAge` has passed.

### Know when a cookie is rejected

An expired, tampered or unreadable cookie gives the visitor fresh state. Use `onUnsealError` to log it:

```ts
createCookieState({
  key: 'hiWorld',
  onUnsealError: (error, c) => console.warn(c.req.path, error.message),
})
```

### Limits

- **Size:** browsers silently drop a cookie over 4,096 bytes (name and value), which is about 2,800 characters of JSON. The middleware logs a warning when that happens.
- **Class instances:** create them inside `initData`. An instance defined outside it is shared between visitors.
- **Logout:** clearing `state.data` replaces the browser’s cookie, but a copy made earlier still works, and its visits can keep renewing it. To revoke sessions, keep a session id in the state and check it on your server.
- **Parallel requests:** the last response wins and replaces the whole state, even if it only renewed the cookie. A slow request can so undo a logout that finished during it. Keep unrelated state under separate keys.
- **Streaming:** changes made after the response has started are not saved.
- **JSON only:** a `Date` comes back as a string on the next request.

## Roadmap

- Chunked cookie support
  - Awaits [honojs/hono#4447](https://github.com/honojs/hono/issues/4447)

## Credits and Notes

This package copies the inline, rewritten [`iron-crypto.ts`](https://github.com/brc-dd/iron-webcrypto) and base64url `encoding.ts` from [h3](https://github.com/h3js/h3)

## Releasing

Run `pnpm install` before checking a version locally. Use a higher SemVer without a leading `v` or build metadata. For example, `1.0.0-rc.10` follows `1.0.0-rc.2`.

Prereleases are marked on GitHub and published to npm under `next`, leaving `latest` unchanged.

If npm publication fails after the GitHub release, check npm for the exact version and any pending approvals. Once you confirm the upload failed, dispatch **Release** on `main` with the same version and **publish-only**. Select **dry-run** as well to check the retry without uploading. Only the release workflow and repository URL may differ from the tag.

Releases are version-first and manual. Go to **Actions → Release → Run workflow**, enter the version to ship (e.g. `0.2.0`) and optionally tick `dry-run` to stop before pushing. The workflow validates the version, runs the lint/type/test gate, builds, lets changelogen bump `package.json`, write `CHANGELOG.md`, commit and tag `v<version>`, pushes that, creates the GitHub release and publishes to npm via trusted publishing (OIDC). A pushed tag publishes nothing — only a workflow dispatch does.

First-time setup: publish the package once by hand, then add this repository as a trusted publisher on npmjs.com (package → Settings → Trusted Publisher), naming the workflow file `release.yml`.

Local helpers: `pnpm run release:check 0.2.0` validates a version against `package.json`, `pnpm run release:preview` prints the changelog the next release would get.

## License

[![License][license-src]][license-href]

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/hono-cookie-state?labelColor=18181B&color=F0DB4F
[npm-version-href]: https://npmjs.com/package/hono-cookie-state
[npm-downloads-src]: https://img.shields.io/npm/dm/hono-cookie-state?labelColor=18181B&color=F0DB4F
[npm-downloads-href]: https://npmjs.com/package/hono-cookie-state
[codecov-src]: https://img.shields.io/codecov/c/gh/namesmt/hono-cookie-state/main?labelColor=18181B&color=F0DB4F
[codecov-href]: https://codecov.io/gh/namesmt/hono-cookie-state
[license-src]: https://img.shields.io/github/license/NamesMT/hono-cookie-state.svg?labelColor=18181B&color=F0DB4F
[license-href]: https://github.com/NamesMT/hono-cookie-state/blob/main/LICENSE
[bundlejs-src]: https://img.shields.io/bundlejs/size/hono-cookie-state?labelColor=18181B&color=F0DB4F
[bundlejs-href]: https://bundlejs.com/?q=hono-cookie-state
[jsDocs-src]: https://img.shields.io/badge/Check_out-jsDocs.io---?labelColor=18181B&color=F0DB4F
[jsDocs-href]: https://www.jsdocs.io/package/hono-cookie-state
[TypeDoc-src]: https://img.shields.io/badge/Check_out-TypeDoc---?labelColor=18181B&color=F0DB4F
[TypeDoc-href]: https://namesmt.github.io/hono-cookie-state/
