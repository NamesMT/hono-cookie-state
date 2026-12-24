# Changelog


## v0.3.0

[compare changes](https://github.com/NamesMT/hono-cookie-state/compare/v0.2.2...v0.3.0)

### 🚀 Enhancements

- ⚠️  Default to HttpOnly, Secure, SameSite=Lax and a 14 day limit on saved state ([19b1922](https://github.com/NamesMT/hono-cookie-state/commit/19b1922))
- Warn when a Secure cookie cannot work over plain HTTP ([576e569](https://github.com/NamesMT/hono-cookie-state/commit/576e569))

### 🩹 Fixes

- ⚠️  Fail the request when a state change does not fit in the cookie ([3cadcf4](https://github.com/NamesMT/hono-cookie-state/commit/3cadcf4))
- ⚠️  Support Hono 4.3 and 5 only, and test both ([9d66585](https://github.com/NamesMT/hono-cookie-state/commit/9d66585))
- Report the size error for fetched and redirect responses ([04b517c](https://github.com/NamesMT/hono-cookie-state/commit/04b517c))

### 📖 Documentation

- Complete the 0.3 update notes ([bb196b4](https://github.com/NamesMT/hono-cookie-state/commit/bb196b4))

#### ⚠️ Breaking Changes

- ⚠️  Default to HttpOnly, Secure, SameSite=Lax and a 14 day limit on saved state ([19b1922](https://github.com/NamesMT/hono-cookie-state/commit/19b1922))
- ⚠️  Fail the request when a state change does not fit in the cookie ([3cadcf4](https://github.com/NamesMT/hono-cookie-state/commit/3cadcf4))
- ⚠️  Support Hono 4.3 and 5 only, and test both ([9d66585](https://github.com/NamesMT/hono-cookie-state/commit/9d66585))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.2.2

[compare changes](https://github.com/NamesMT/hono-cookie-state/compare/v0.2.1...v0.2.2)

### 🩹 Fixes

- **deps:** Update pnpm to 12.30.1 ([82f7c4d](https://github.com/NamesMT/hono-cookie-state/commit/82f7c4d))
- Wait a day before installing new dependency versions ([055d3eb](https://github.com/NamesMT/hono-cookie-state/commit/055d3eb))
- Renew the session once half its lifetime has passed ([2b8532f](https://github.com/NamesMT/hono-cookie-state/commit/2b8532f))

### 📖 Documentation

- Say when renewals can keep or restore a session ([36bd23f](https://github.com/NamesMT/hono-cookie-state/commit/36bd23f))

### 🤖 CI

- Run release tools from the lockfile and pin actions ([6374216](https://github.com/NamesMT/hono-cookie-state/commit/6374216))
- Pin the actions of the other workflows ([610a9ab](https://github.com/NamesMT/hono-cookie-state/commit/610a9ab))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.2.1

[compare changes](https://github.com/NamesMT/hono-cookie-state/compare/v0.2.0...v0.2.1)

### 🚀 Enhancements

- Report rejected cookies through onUnsealError ([dad87ba](https://github.com/NamesMT/hono-cookie-state/commit/dad87ba))
- Accept several secrets so they can be rotated ([04affe4](https://github.com/NamesMT/hono-cookie-state/commit/04affe4))

### 🩹 Fixes

- Read cookies back under their configured prefix ([781efc1](https://github.com/NamesMT/hono-cookie-state/commit/781efc1))
- Copy initData so state cannot leak between visitors ([eaa68f9](https://github.com/NamesMT/hono-cookie-state/commit/eaa68f9))
- Do not rewrite the cookie when only non-JSON values differ ([94eab7a](https://github.com/NamesMT/hono-cookie-state/commit/94eab7a))
- Expire the sealed value with cookieOptions.expires ([6a026a5](https://github.com/NamesMT/hono-cookie-state/commit/6a026a5))
- Reject a cookie value sealed for another cookie name ([208d99a](https://github.com/NamesMT/hono-cookie-state/commit/208d99a))
- Warn when the cookie is too large for browsers to keep ([f579094](https://github.com/NamesMT/hono-cookie-state/commit/f579094))
- Copy dates, maps, sets and class instances returned by initData ([6cf4f95](https://github.com/NamesMT/hono-cookie-state/commit/6cf4f95))

### 📖 Documentation

- Restore the copyright notices of the inlined crypto ([5fa2e1c](https://github.com/NamesMT/hono-cookie-state/commit/5fa2e1c))
- Explain secret rotation, rejected cookies and cookie limits ([3793890](https://github.com/NamesMT/hono-cookie-state/commit/3793890))
- Correct the secret rotation sample and remove outdated notes ([15e6a1b](https://github.com/NamesMT/hono-cookie-state/commit/15e6a1b))

### 🤖 CI

- Check npm provenance metadata and support guarded publish-only retries ([f14398d](https://github.com/NamesMT/hono-cookie-state/commit/f14398d))
- Run release checks on pull requests and main with read-only permissions ([549a0b9](https://github.com/NamesMT/hono-cookie-state/commit/549a0b9))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))
- Trung Dang ([@NamesMT](https://github.com/NamesMT))

## v0.2.0

[compare changes](https://github.com/NamesMT/hono-cookie-state/compare/v0.1.10...v0.2.0)

### 🩹 Fixes

- **release:** Validate canonical versions and order prereleases with semver ([1107a0f](https://github.com/NamesMT/hono-cookie-state/commit/1107a0f))
- **release:** Validate notes before pushing the commit and tag atomically ([993eff2](https://github.com/NamesMT/hono-cookie-state/commit/993eff2))
- ⚠️  Require a private cookie secret before handling requests ([f61ed85](https://github.com/NamesMT/hono-cookie-state/commit/f61ed85))
- Build distribution files for clean npm and pnpm packs ([67099c8](https://github.com/NamesMT/hono-cookie-state/commit/67099c8))
- Mark GitHub prereleases and publish them to npm next ([68fc471](https://github.com/NamesMT/hono-cookie-state/commit/68fc471))

### 📖 Documentation

- Add the working-method, conciseness and user-docs rules ([05f7508](https://github.com/NamesMT/hono-cookie-state/commit/05f7508))
- Make the README rule a preference, not a false description ([52eebcd](https://github.com/NamesMT/hono-cookie-state/commit/52eebcd))
- Add the three-tier docs convention ([05c1e2b](https://github.com/NamesMT/hono-cookie-state/commit/05c1e2b))
- **agent:** Canonical section names and order, and the method inline ([4f807d1](https://github.com/NamesMT/hono-cookie-state/commit/4f807d1))
- **agents:** Bound code-comment length, not just its topic ([2c21a1e](https://github.com/NamesMT/hono-cookie-state/commit/2c21a1e))
- Re-baseline agent docs onto canonical blocks ([388042c](https://github.com/NamesMT/hono-cookie-state/commit/388042c))

### 🏡 Chore

- **devcontainer:** Migrate pnpm store mount to XDG ~/.local/share/pnpm ([6fbca06](https://github.com/NamesMT/hono-cookie-state/commit/6fbca06))

### ✅ Tests

- **release:** Distinguish invalid versions from non-increasing updates ([31382f2](https://github.com/NamesMT/hono-cookie-state/commit/31382f2))

#### ⚠️ Breaking Changes

- ⚠️  Require a private cookie secret before handling requests ([f61ed85](https://github.com/NamesMT/hono-cookie-state/commit/f61ed85))

### ❤️ Contributors

- Trung Dang ([@NamesMT](https://github.com/NamesMT))
- Codex
- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.10

[compare changes](https://github.com/NamesMT/hono-cookie-state/compare/v0.1.9...v0.1.10)

### 🩹 Fixes

- Honor the cookieKey option for the cookie name ([bb2faad](https://github.com/NamesMT/hono-cookie-state/commit/bb2faad))

### 📖 Documentation

- Drop the fixed cookieKey gotcha ([70d54f7](https://github.com/NamesMT/hono-cookie-state/commit/70d54f7))

### ❤️ Contributors

- NamesMT

## v0.1.9

[compare changes](https://github.com/NamesMT/hono-cookie-state/compare/v0.1.8...v0.1.9)

### 🩹 Fixes

- Publish npm metadata and correct repository URL casing ([0af4618](https://github.com/NamesMT/hono-cookie-state/commit/0af4618))
- Publish npm metadata and correct repository URL casing ([2b28dd9](https://github.com/NamesMT/hono-cookie-state/commit/2b28dd9))

### 🏡 Chore

- **devcontainer:** Migrate from Alpine (musl) to Arch (glibc) image ([9c4172e](https://github.com/NamesMT/hono-cookie-state/commit/9c4172e))

### 🤖 CI

- **release:** Dispatch releases by hand and add an AGENTS.md ([10452fa](https://github.com/NamesMT/hono-cookie-state/commit/10452fa))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.8

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.7...v0.1.8)

### 📦 Build

- Migrate to tsdown with native import maps ([0d09a0e](https://github.com/namesmt/hono-cookie-state/commit/0d09a0e))

### ✅ Tests

- Add cookie state round-trip smoke test ([eb9df9f](https://github.com/namesmt/hono-cookie-state/commit/eb9df9f))

### 🤖 CI

- Remove stale turbo leftovers from quickcheck workflow ([147ec19](https://github.com/namesmt/hono-cookie-state/commit/147ec19))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.7

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.6...v0.1.7)

### 🏡 Chore

- Drop invalid `@__PURE__` annotation on array literal ([799b4cf](https://github.com/namesmt/hono-cookie-state/commit/799b4cf))
- Migrate to pnpm 12 ([61b45fe](https://github.com/namesmt/hono-cookie-state/commit/61b45fe))

### 🤖 CI

- Use pnpm/action-setup for pnpm 12 ([1a6d283](https://github.com/namesmt/hono-cookie-state/commit/1a6d283))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.6

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.5...v0.1.6)

### 🏡 Chore

- Fix ts@6 baseurl config ([b0a36ed](https://github.com/namesmt/hono-cookie-state/commit/b0a36ed))
- Update deps ([924aeb8](https://github.com/namesmt/hono-cookie-state/commit/924aeb8))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.5

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.4...v0.1.5)

### 🩹 Fixes

- Backwards logic ([e62a9bb](https://github.com/namesmt/hono-cookie-state/commit/e62a9bb))

### 🤖 CI

- Enable push trigger for Typedoc workflow ([db74f29](https://github.com/namesmt/hono-cookie-state/commit/db74f29))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))
- Trung Dang ([@NamesMT](https://github.com/NamesMT))

## v0.1.4

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.3...v0.1.4)

### 🏡 Chore

- Shave a bit off bundle size ([67363f5](https://github.com/namesmt/hono-cookie-state/commit/67363f5))
- Update deps ([62c0ecc](https://github.com/namesmt/hono-cookie-state/commit/62c0ecc))

### ❤️ Contributors

- NamesMT <dangquoctrung123@gmail.com>

## v0.1.3

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.2...v0.1.3)

### 🩹 Fixes

- `ttl` error ([35336d6](https://github.com/namesmt/hono-cookie-state/commit/35336d6))

### 📖 Documentation

- **README:** Fix guide ([a9f00e0](https://github.com/namesmt/hono-cookie-state/commit/a9f00e0))

### 🌊 Types

- Fix declaration of `dataSnapshot` ([d2db03f](https://github.com/namesmt/hono-cookie-state/commit/d2db03f))

### 🏡 Chore

- Update deps ([0c5f289](https://github.com/namesmt/hono-cookie-state/commit/0c5f289))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.2

[compare changes](https://github.com/namesmt/hono-cookie-state/compare/v0.1.1...v0.1.2)

### 🩹 Fixes

- Init typo ([eb4de9b](https://github.com/namesmt/hono-cookie-state/commit/eb4de9b))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

## v0.1.1


### 🏡 Chore

- Init ([31f4922](https://github.com/namesmt/hono-cookie-state/commit/31f4922))

### ❤️ Contributors

- NamesMT ([@NamesMT](https://github.com/NamesMT))

