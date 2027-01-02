# Changelog

## 5.8.4

### Security

- **An avatar's content must match its declared image type.** Other files are refused with the
  existing 415 `error.avatar.invalidType` and are not kept.
- **The password-reset routes no longer write a malformed address to the security log.** The entry
  is kept without the address, and the answers are unchanged.

### Fixed

- **Alert text is readable in the light theme.** It now uses the main text color; the background
  tint and the icon keep the status color.

## 5.8.3

### Fixed

- **Tests and local checks no longer fail only because the machine is busy.** Tests and hooks get
  five minutes before they are considered stuck, two tests no longer depend on the wall clock, and
  `validate --changed` reruns after a failure instead of replaying it from its cache.
- **The local MongoDB container is given time to start.** Its health check waits longer and probes
  the address the application connects to.

## 5.8.2

### Package Updates

- **Dependencies updated within their current major versions.** Vue Router 5.2 to 5.7,
  Vue 3.5.48, vue-i18n 11.5, Express 5.3, nodemailer 10.6 and others, with a refreshed
  lockfile.

### Docker image

- **The production image is about 0.4 GB smaller** (1.14 GB to 0.72 GB as shown by Docker). Files
  belong to the `node` user from the start instead of being stored a second time by `chown`, and the
  npm cache is no longer kept. Ownership at runtime is unchanged.

## 5.8.1

### Fixed

- **A full page load counted two `page_view` in Google Analytics.** Some properties send their own
  despite `send_page_view: false` passed to `config`; the option is now also set before the tag
  starts.

## 5.8.0

### Added

- **Privacy page** at `/{locale}/privacy`, listed in the sitemap: what the application records, why, for
  how long, and who else receives it. ⚠️ The text describes the demo site and names E-XODE: a fork
  rewrites `legal.privacy.*` for its own publisher, providers and retention.
- **"Cookie settings" button** in the public footer and on the privacy page, to change an earlier choice.

### Changed

- **Nothing is requested from Google Analytics before the visitor accepts.** Accepting grants
  `analytics_storage` only; refusing removes the `_ga` cookies. An earlier "accept" is kept.
- **One `page_view` per navigation**, sent by the application with the path alone (no query or
  hash). Failed navigations and admin pages are not tracked. In the Google Analytics property, turn
  off page views based on browser history events, or views are counted twice.
- ⚠️ `trackPageView` is replaced by `trackNavigation(to, from, title)`, and `useConsent()` now
  returns `accept`, `reject` and `reopen` instead of `setConsent`, `getConsent`, `applyConsent` and
  `hasChoice`.

### Fixed

- **The session idle lifetime now is one.** The cookie was not renewed, so a session ended 7 days
  after sign-in even when in use. It now ends after 7 days without a request; the 30-day absolute
  lifetime is unchanged.

### Removed

- The footer link to a Terms of Service page that did not exist, and its `footer.terms` key.

## 5.7.0

### Security

- **Each code flow has its own code and lock.** Sign-in, password reset and email change no longer
  share a code slot or a failure counter, so failures in one flow do not lock another. ⚠️ Reset
  codes pending during the upgrade stop working; users request a new one. A fork that added a code
  purpose adds it to `CODE_FIELDS`, and `createSecurityCode`, `hasPendingCode`, `claimCodeAttempt`,
  `checkSubmittedCode`, `resendWaitSeconds`, `isCodeLocked` and `recordCodeFailure` take the purpose.
- **A login code is tied to the browser that gave the password.** ⚠️ `verify-code` requires the
  session cookie set by `signin` or `signup`; finishing a sign-in on another device no longer works.
  The pending sign-in expires after 30 minutes and is revoked with the account's sessions. "Resend"
  on the verification page then answers `error.auth.signInAgain` (`resend-code` accepts
  `purpose: "login"`).
- **A successful sign-in or a password change discards the pending codes** of the account.
- **Changing the email address requires the current password**, and the previous address receives a
  notice. ⚠️ `POST /api/auth/change-email` now requires `currentPassword`.
- **`reset-password` answers one error for every code failure** (`error.auth.invalidResetRequest`),
  and a password-reset resend during the cooldown answers `code_sent`.
- **An unsupported `locale` falls back to English** instead of failing the request.
- **The `localhost` origin is accepted only outside production.**
- **`ignoreUndefined` is off again.** It removed undefined keys from filters, so
  `{ email: undefined }` became `{}` and matched every document. No query of the kit could receive
  an undefined value. ⚠️ In a fork, an undefined value in `$set` or an insert is now stored as
  `null`.

## 5.6.2

### Security

- **Critical Vite advisory closed.** The lockfile moves `vite` from 8.3.5 to 8.4.5 (GHSA-p4f5-76q4-ffq7: a network-exposed development server permits remote code execution), with its build chain (`rolldown` 1.5.1, `postcss` 8.5.35) and `semver` 7.8.6. Only the lockfile changes: no `package.json` range moves. A fork refreshes its own lockfile to get the fix.

## 5.6.1

### Security

- **Runtime dependency advisories closed.** The lockfile moves `cross-spawn` to 7.1.2 (critical and high command and argument injection advisories), `vue-i18n` and its `@intlify` packages to 11.4.27 (translation HTML sanitizer bypasses), `mongodb` to 7.10.0 (SRV validation and reply-timeout advisories) and `ws` to 8.23.1. Only the lockfile changes: no `package.json` range moves, and the Docker image installs exactly this tree with `npm ci`.

## 5.6.0

### Security

- **Pending email-change codes no longer leave the server.** API responses about a user are now
  built from an allowlist (`USER_SAFE_PROJECTION`: `email`, `name`, `type`, `avatar`, `isBlocked`,
  `createdAt`, `updatedAt`; admin responses add `blockedAt` and `loginHistory`). The previous
  denylist named fields that did not exist and missed the real ones, so `/api/auth/me`, the
  `verify-code` response and the admin user endpoints returned the SHA-256 of a pending 6-digit
  email-change code, which can be brute-forced offline in milliseconds. ⚠️ A field added by a fork
  is now private until it is added to the allowlist.
- **Code attempts are counted atomically, and failures lock the account.** The attempt counter of
  login, password-reset and email-change codes is incremented by one conditional update before the
  code is compared, so parallel requests can no longer exceed 3 attempts. Ten wrong codes within an
  hour now lock code verification for the account until the hour has passed, even when new codes
  are requested.
- **A code only works for the flow that issued it.** A password-reset code is refused at sign-in
  and a login code is refused by the password reset; resending a pending reset code sends the reset
  email. ⚠️ Codes issued before the upgrade are refused once; users request a new one.
- **`COOKIE_SECRET` must be strong in production.** ⚠️ The server now refuses to start in
  production when the secret is shorter than 32 characters or is a documented placeholder
  (generate one with `openssl rand -hex 32`).
- **Less account enumeration.** `verify-code` answers an unknown address like a wrong code, and
  `forgot-password` answers `sent` for a blocked account.
- **`/api/auth/me` applies the same session checks as protected routes**: an expired session, a
  blocked user or a deleted user gets `user: null` and the session is destroyed.
- **Admin safeguards.** An admin cannot remove their own admin role, and an admin account cannot be
  blocked or deleted before its role is removed. Avatar files are deleted only inside the avatars
  directory.
- **reCAPTCHA verification times out after 5 seconds** and fails closed; the server logs a warning
  at production startup when a reCAPTCHA key is missing.

### Fixed

- **API errors are always JSON.** A malformed JSON body (400), a refused CORS origin (403, was 500),
  an unknown `/api` path (404) and an uncaught route error (500) now answer `{ error }` instead of
  an HTML page. A request without a JSON body no longer crashes the route that reads it.
- **A listen error stops the process.** A port already in use left a live process that served
  nothing; it now exits with a non-zero code.
- **A failing index creation no longer aborts the startup**; it is logged as a warning.
- **A sign-up or email-change race on the same address answers `emailAlreadyUsed`**, not a 500.
- **Names and codes are trimmed** before validation and storage: a code pasted with a trailing
  space is accepted, and a name is stored without surrounding spaces.
- **Route-level redirects are real redirects during SSR.** `/en/admin` answered 200 with the
  content of `/en/admin/users`; it now answers 302. Pages answered with 404 or 410 and routes that
  require authentication are always `noindex` and carry no canonical link or hreflang alternates.
- **Static files no longer consume the global rate limit** in production.
- **Blocking a user with their IP blocks the most recent login IP only**, instead of up to 50.
- **Deleting a user also removes** their IP blocks, their audit log entries and their avatar file.
- **Admin activity log and user detail.** A refused block or unblock (for example on another admin)
  now shows the API error instead of freezing the dialog. The refresh button is labelled
  "Refresh", the delete button has an accessible name, the log table stays compact at 320 and
  768 px, and the filter row is no longer clipped.
- **Form labels keep Vuetify's floating size**, French titles no longer hyphenate, the admin log
  table fits at 1280 px with its delete column always reachable, and the admin tables show a
  scroll-edge cue (new `scroll-edge-cue` mixin). Icon-only buttons and log checkboxes have
  accessible names. The focus indicator of text fields no longer crosses the floating label, and the
  French "Confirm password" label is shortened so it is no longer truncated.
- **The password visibility toggle works** on the sign-in and sign-up forms: it was bound to an
  event that never fired, and is now a real button reachable with the keyboard.
- **Contact page typography** uses Inter like the rest of the site instead of a fallback font.
- **Dark theme:** primary buttons use dark text (about 6.6:1 against the indigo, was 3:1). Auth
  links, the footer logo and dialog padding follow the design tokens; text fields get a rounded
  indigo focus ring; long French titles wrap instead of being cut with an ellipsis.
- Documentation: every guide was rewritten against the code (Node.js version, clone URL, 30
  endpoints instead of 6, real environment variable names, 10-minute codes) and is in English.

### Changed

- ⚠️ **`npm run validate` now runs the full battery** on the whole repository (lint check, format
  check, build, tests) and never modifies files. The previous behaviour, which only checked
  uncommitted changes and fixed lint errors, is `npm run validate:changed`
  (`npm run validate -- --changed`).
- `.nvmrc` added (Node 26, the version CI and the Docker images use); `engines` stays at `>=24.0.0`.
- ⚠️ **Audit log entries expire after 90 days** (TTL index on `logs.createdAt`,
  `LOG_RETENTION_DAYS`). Existing entries older than that are removed after the upgrade.
- ⚠️ **Docker development no longer needs a pre-created network.** `docker compose up` works on a
  fresh clone. To attach the container to an existing network, add `docker-compose.network.yml` to
  `COMPOSE_FILE` and set `SHARED_NETWORK`.
- `requireAdmin` is a plain middleware used after `requireAuth` (`requireAuth, requireAdmin`); it no
  longer takes `db`.
- The development MongoDB image is pinned to `mongo:8`; the development Node.js image uses the npm
  bundled with Node.js.
- Dependabot groups minor and patch updates into one pull request per ecosystem.
- npm package metadata (description, keywords, homepage, bugs) and a `files` allowlist: the
  published package no longer contains `.claude/`, `.github/`, `.impeccable/` or the tests.

### Added

- **Emails in the console during development.** Without `MAILER_HOST` and outside production, no
  email is sent and security codes are printed in the server log, so a fresh clone can sign up and
  sign in without an SMTP server.
- **`npm run seed:admin -- <email>`** promotes an existing account to admin; `npm run seed:dev-user`
  creates the development QA account.
- Script aliases `npm start`, `lint:fix` and `format:write`.
- `HEALTHCHECK` on `/healthz` in the production image.
- i18n keys `error.notFound`, `error.admin.cannotDemoteSelf`, `error.admin.cannotModifyAdmin`.

### Removed

- Unused code: `src/shared/sanitize.js`, `sendWelcomeEmail` and the welcome email template,
  `getUserWithCounts`, `getIntlLocale`, the unused analytics helpers (`trackEvent`, `trackSignup`,
  `trackLogin`, `trackContactForm`) and the `src/json/users.json` fixture.
- `README.en.md`, `DOCUMENTATION.md` and `docs/INDEX.md`: `README.md` is the single entry point.

### Package Updates

- Removed unused dependencies: `sanitize-html`, `dompurify`, `@testing-library/vue`.

## 5.5.3

### Improvements

- **Node.js 26 LTS.** The Docker images (build and dev), the CI workflows and the documentation move from Node 24 to Node 26. The package `engines` floor stays at `>=24.0.0`. Unit tests set `--no-experimental-webstorage` so Node 26's built-in `localStorage` no longer shadows the DOM test environment's.

## 5.5.2

### Security

- **vue-i18n 11.4.17.** vue-i18n and its @intlify packages move from 11.4.4 to 11.4.17, closing the open advisories on the message compiler. The lockfile also refreshes transitive development dependencies.

## 5.5.1

### Security

- **Dependency security updates.** vite 8.0.16 to 8.3.5 (dev server and launch-editor advisories), dompurify 3.4.16 to 3.4.17, sanitize-html 2.17.7 to 2.18.1, ip-address 10.7.3 to 10.7.4, and the vitest 4.1.12 test tooling. Closes the open Dependabot alerts.
- **Runtime dependency security updates.** multer 2.5.0 (denial of service through a pending asynchronous file filter), body-parser 2.4.0 (denial of service on trailing bytes after a compressed body), qs 6.17.0 and nodemailer 10.2.1 (address parser fixes). The happy-dom test tooling moves to 21.0.4 (host code execution advisory).

## 5.5.0

### Security

- **Session fixation closed.** The session id is regenerated when a login code is verified, and
  rotated after a password or email change. ⚠️ Password reset now ends every session of the account.
- **Absolute session lifetime of 30 days** on top of the 7-day idle window, so a stolen cookie used
  weekly no longer lives forever. A session whose user no longer exists is rejected and destroyed,
  and deleting a user from the admin ends their sessions. ⚠️ Existing logins are rejected once after
  the upgrade; users sign in again.
- **Client IP read from `req.ip`** (`trust proxy` 1) instead of the leftmost `X-Forwarded-For`
  entry, which the client controls. IP blocking and `loginHistory` could be bypassed or poisoned.
- **reCAPTCHA fails closed in production** when the secret is missing or Google is unreachable.
- **Authentication inputs must be strings.** MongoDB operator objects such as `{"$regex": ...}` or
  `{"$ne": null}` are rejected on every auth route (they allowed account enumeration), the email
  pattern is bounded against ReDoS, and admin search terms are escaped.
- **Avatar uploads:** the file extension comes from the validated MIME type, oversize and wrong-type
  uploads answer 413 and 415 as JSON, and uploaded files are now served in production.
- **Ban and availability checks:** forgot-password, reset-password and resend-code honour IP and
  user blocks, resend-code no longer reveals whether an account exists, forgot-password has a
  30 s cooldown, and an authentication or admin check that cannot reach MongoDB answers 503 instead
  of letting the request through.
- **Production CSP without `'unsafe-inline'` for scripts.** The Google Analytics id and the
  reCAPTCHA site key are exposed as `<meta>` tags and loaded by client code; `img-src` no longer
  allows any `https:` origin.
- **Dev ports published on `127.0.0.1` only** by default (`BIND_ADDRESS` to override), including the
  development MongoDB.

### Fixed

- **A failed email send is no longer reported as success** (contact form and authentication emails
  answer 502 `error.emailFailed`). Security-code emails are sent in the user's locale.
- **First page view counted once in Google Analytics**, with the consent default set before `config`.
- **Missing translations:** twelve API error keys and seven page meta keys were absent from both
  locales and showed as raw key paths.
- **MongoDB `ignoreUndefined`** was enabled (this removed the key from the filter instead of
  protecting it; reverted in a later release); `MONGO_TYPE` defaults to `mongodb`.
- Rendered HTML containing `$&` or `$'` was altered by the template fill, graceful shutdown could run
  twice and closed MongoDB before in-flight requests ended, and Vuetify built-in texts stayed English
  on `/fr`.
- Sign-out always clears the client user, even when the network fails. The six-digit code row no
  longer overflows on narrow screens. Page titles no longer repeat the site name.
- SEO: a structured-data `SearchAction` pointing to a missing page is removed, breadcrumbs use page
  titles, favicon links are no longer duplicated, and the social image, logo and manifest icons now
  exist.
- Missing `logs.userId` index added.

### Changed

- **Server:** `/healthz` readiness endpoint, server-side 302 for `/` by `Accept-Language` and 301
  for trailing slashes, bare page paths and wrong-locale slugs, long-lived immutable cache headers
  for hashed assets, a sitemap module that emits `<lastmod>` for entries that carry a real modification date (static pages have none, so none is emitted), and a production boot check that
  requires `NODE_HOST` to be a public https origin. `server.js` is now thin wiring over
  `src/api/http/`.
- Leveled logger (`LOG_LEVEL`) with timestamps; Vite file polling is opt-in (`VITE_USE_POLLING`).
- `npm test` now runs once; `npm run test:watch` is the watch mode.
- Removed the unused `_animations.scss` and `_utilities.scss` partials. Rendered output is unchanged.
- The dev container runs as root under rootless Docker through an entrypoint, and the Vite dev
  server accepts extra hosts from `VITE_ALLOWED_HOSTS`.

### Added

- Readable admin activity log (one-line summaries, raw JSON in a dialog) and a fluid admin
  container.
- SSR plumbing: `route.meta.prefetch`, serialized state in `#__SSR_STATE__`, `useSsrStatus`, and
  localized page slugs from one source (`src/shared/localizedRoutes.js`).
- `v-reveal` directive, system colour-scheme preference on a first visit, and the variable Inter
  font with a preload link.

### Package Updates

- **`@fontsource-variable/inter` 5.3.0 replaces `@fontsource/inter`.**

## 5.4.2

### Package Updates

- **`nodemailer` raised from 9.x to 10.0.15.** Clears the five remaining Dependabot advisories
  (2 high, 3 medium). The only breaking change in 10.0.0 is the Node.js 20+ requirement, already
  met (the kit requires Node 24). The mail transport options and `sendMail` usage are unchanged.

## 5.4.1

### Security

- **Dependency advisories cleared by a lockfile refresh** - `proxy-addr` (critical, IP spoofing via
  IPv4-mapped IPv6 trust subnet), `compression`, `brace-expansion`, `source-map-js` and `vue` /
  `@vue/server-renderer` (high), `dompurify` (3.4.16) and `ip-address` (10.7.3). No runtime range
  changed in `package.json`.
- `vitest` and `@vitest/ui` raised to 4.1.11 (dev tooling only, removed from the image by
  `npm prune --production`).
- Still open: `nodemailer` needs a major bump (9.x to 10.x), left for a separate decision.

## 5.4.0

### Fixed

- **The router is created per request, no longer shared between requests.** `src/router.js`
  exported a singleton (`export const router`) reused by every SSR request, with a
  `createMemoryHistory()` created once at module level. Each `router.push()` therefore piled onto a
  history that was never reset, growing without bound and retaining the application trees of earlier
  requests. Measured across the fleet (`e-xode/ops#17`): 5 applications built on this starter kept
  dying on `JavaScript heap out of memory`, up to 113 times in 6 weeks; the only one spared was the
  only one creating its router per request. Replaced by a `createAppRouter()` factory called from
  `createApp()`, as Pinia, Vuetify and i18n already were. ⚠️ Also fixes a **race between concurrent
  requests**, which shared `router.currentRoute`: one request could read the route pushed by another.

### Security

- **Production dependency vulnerabilities brought down to zero**: `multer` 2.4.0 (DoS through
  nested field names) and `nodemailer` 9.1.1 (arbitrary file read and SSRF through the `raw` option,
  CRLF header injection), the two *high* advisories `e-xode/ops#9` had tracked since July, plus 6
  transitive *moderate*/*low* fixes. `npm audit --omit=dev`: **0 vulnerabilities**. No `package.json`
  change, lockfile only, so no major version bump. The 3 remaining advisories target the test
  tooling (`vitest`), removed from the image by `npm prune --production`.

### Changed

- **Product dependencies bumped**: `vue` 3.5.34 -> 3.5.41, `vue-router` 5.0.7 -> 5.2.0, `vuetify`
  4.1.0 -> 4.1.5, `@fontsource/ibm-plex-mono` 5.2.7 -> 5.3.0. All patch/minor, merged from
  Dependabot with green `lint`/`test`/`build`/`deps-review` CI.
- **Docker image's global npm install is now pinned** — `npm install -g npm@latest` ->
  `npm install -g npm@12.0.2` in `docker/build/Dockerfile`. Was the last unpinned, non-deterministic
  step in the image build (see `e-xode/ops#9`).
- **Dependabot now also tracks the base image** — added a `docker` ecosystem entry (weekly,
  `docker/build/`) to `.github/dependabot.yml`, alongside the existing `npm` entry.

## 5.3.3

Claude Code configuration only (`.claude/` agents, skills, rules, audit tooling) and `CLAUDE.md` — no application changes.

---

## 5.3.2

### Security

- **npm audit advisories cleared (3 -> 0)** — bumped transitive `ip-address` 10.2.0 -> 10.4.0
  (high: `Address4` decoded leading-zero octets as decimal, plus two medium misclassification
  advisories), `nanoid` -> 3.3.18 (high: custom generators could loop indefinitely on size zero)
  and `dompurify` -> 3.4.13 (moderate: `IN_PLACE` hook removal left a detached subtree
  executable). Lockfile only — no direct dependency and no source file changed.

### Changed

- **The Docker image now installs with `npm ci` instead of `npm install`.** The lockfile audited
  by Dependabot and by CI was not what shipped: `npm install` re-resolved within semver ranges and
  froze at the mercy of the Docker layer cache. Measured across the fleet on 2026-08-09 — two apps
  built from the same starter and the same lockfile were running *different* transitive versions,
  one already patched, the other still vulnerable, decided purely by build date. `npm ci` also
  fails loudly when the lockfile and `package.json` diverge, instead of diverging silently.
- **CI now reports three independent signals — `lint`, `test` and `build` — instead of one.**
  They previously shared a job where `lint:check` ran before `test:run`, so an eslint bump turned
  the job red without ever saying whether the tests passed. `build` is new to pull requests: it
  only ran on tags, i.e. *after* merge, so a breaking `vite`/`vue`/`vuetify` bump stayed invisible
  until release.
- **`npm audit` moved out of the pull-request path** into a scheduled `audit` workflow. It audited
  the whole tree, so it was red as long as any advisory remained open — including on a pull request
  that fixed one (observed twice in three weeks). Pull requests are now guarded by
  `dependency-review-action`, which only reports advisories *introduced by the diff*. The audit
  workflow keeps reporting repository debt on its own schedule, and must never be added to
  `required_status_checks`.
- **Vitest now collects `*.spec.js` and `__tests__/` files.** They were silently ignored — vitest
  does not warn about a file it never collected, so a safety net could shrink without notice.

## 5.3.1

### Changed

- **Local MongoDB port is configurable** — a new `MONGO_PORT` environment variable (default `27017`) controls the host port `docker-compose.local.yml` maps to the local `mongo` container; `MONGO_HOST` no longer needs an embedded port suffix (was `localhost:27017`, now `localhost`). Backward-compatible — omit `MONGO_PORT` to keep the default.

### Security

- **GitHub Secret Scanning and Push Protection enabled** on this public repository — pushes containing a recognized secret pattern are now rejected automatically, and the full history is scanned for existing exposures. A full audit of the git history (including previously unfetched pull-request refs) found no leaked application secrets.
- **npm audit advisories cleared (4 -> 0)** — bumped transitive `body-parser` (DoS via silently-disabled size limit) and `brace-expansion` (exponential-time/unbounded-expansion DoS), resolving all reported `immutable` and `postcss` advisories as a side effect of the lockfile update. No direct dependency changed.

---

## 5.3.0

### Added

- **GDPR cookie-consent banner** — a new `CookieConsentBanner` (mounted app-wide in `App.vue`) and a `useConsent` composable let visitors accept or decline analytics cookies. The choice persists in `localStorage` and drives Google Consent Mode (`gtag('consent','update', …)` over `analytics_storage` + the `ad_*` signals), re-applied on load. Signals default to denied until the visitor chooses; the banner is bilingual (`component.cookieConsent.*`), keyboard-accessible, and respects `prefers-reduced-motion`.
- **HTML sanitizer utility** — `src/shared/sanitize.js` (`sanitize()` + `isEmptyHtml()`), a curated `sanitize-html` wrapper with a tag/attribute/style allowlist, YouTube/Vimeo iframe hosts, and forced `rel="noopener noreferrer"` + `target="_blank"` on links — a ready XSS-safe primitive for any rich/user-supplied HTML. Adds the `sanitize-html` dependency.

### Changed

- **`apiFetch` timeout is now configurable** — pass `{ timeout: ms }` to override the 15s default abort (useful for slow uploads or long requests). Backward-compatible.
- **Versioned container images** — the GHCR Docker image now builds on `v*` tags (aligned with npm publish) and is tagged by semver (`{{version}}`, `{{major}}.{{minor}}`, `latest`) instead of an unversioned image rebuilt on every `master` push, giving reproducible release images.

### Fixed

- **Session cookie cleared on signout** — `res.clearCookie('app.sid')` now passes the same `path`/`sameSite`/`secure`/`httpOnly` attributes the cookie was set with, so browsers actually remove it; previously a stale session cookie could survive signout.

### Security

- **reCAPTCHA can no longer be bypassed** — signup and contact previously verified the captcha only when a token was present, so omitting `captchaToken` skipped verification entirely; verification is now mandatory on both endpoints. `verifyCaptcha` was hardened to check the expected v3 action (blocks cross-action token replay), URL-encode the verify request, honor a configurable `RECAPTCHA_MIN_SCORE`, and short-circuit to success only outside production / when no secret is set (dev and local stay frictionless).
- **Login no longer distinguishes a malformed email from wrong credentials** — signin returns the generic `error.auth.invalidCredentials` for an invalid email format, reducing user enumeration.
- **npm audit advisories cleared** — bumped `nodemailer` 8.0.10 → 9.0.3, `multer` 2.1.1 → 2.2.0, `dompurify` 3.4.8 → 3.4.12 and `ws` 8.20.1 → 8.21.1, taking the repo from 6 open Dependabot alerts (3 high) to 0. The high-severity ones: nodemailer's `raw` option bypassing `disableFileAccess`/`disableUrlAccess` (arbitrary file read + SSRF), multer's DoS via deeply nested field names, and a `ws` memory-exhaustion DoS. **`nodemailer` 9 is a major**: it now validates TLS certificates by default when fetching remote content (URL attachments, OAuth2 token endpoints, HTTP proxies). `src/shared/email.js` uses none of these — plain SMTP with inline HTML — and the same version has been running in production on `e-xode.www` since 2026-06-22 with mail delivery confirmed working.

---

## 5.2.2

### Changed

- **Dev server env** — `npm run dev` now loads `.env` natively via Node's `--env-file-if-exists=.env`, so the server boots without Docker. Inside Docker the Compose-injected environment still takes precedence (no double-load), and a missing `.env` is a no-op rather than a crash.

### Security

- **Non-root container** — the production image now runs as the built-in non-root `node` user (UID/GID 1000) instead of root. The runner stage `chown`s `/app` + `/home/node` and adds `USER node`; supervisord's pidfile moved `/run` → `/tmp` to work unprivileged. Reduces the blast radius of any RCE and stops the app writing host bind-mounts as root. **Operational note:** the host bind-mounts `/home/e-xode.vue-ssr/{logs,public}` must be owned `1000:1000` (applied by the deploy script) or the app cannot write sessions/uploads/logs.

---

## 5.2.1

### Changed

- **format step** — Prettier now runs in check-only mode (`prettier --check`) in the hooks pipeline; the format script no longer mutates files during validation. Added `format` and `format:check` npm scripts.

---

## 5.2.0

### Improvements

- **Dev server** — API routes now hot-reload in dev: `src/api/router.js` exports a `createApiRouter(db)` factory mounted through Vite's module graph (`vite.ssrLoadModule`), so editing any `src/api/**` route takes effect on the next request with no process restart and the HMR socket left intact. The Vite HMR websocket now shares the app port (dedicated port `24678` removed from `docker-compose.yml` and the dev Dockerfile), and `npm run dev` uses Node's built-in `--watch` scoped to `server.js` only (no nodemon) to restart on infrastructure changes. New `#src` Vite alias so the API/server modules resolve under SSR.
- **Default port** — aligned the default dev port to `3002` (matching `.env.example`): the `NODE_PORT` fallback in `server.js`/`entry-server.js` and all documentation now use `3002` instead of the stale Vite `5173`.

### Security

- Patched 4 dependency vulnerabilities (2 high, 2 moderate) via `npm audit fix` — `js-cookie` (per-instance prototype hijack / cookie-attribute injection), `path-to-regexp` (ReDoS via wildcards and optional groups), `qs` (DoS in `stringify`), `yaml` (stack overflow on deeply nested collections). Transitive updates, `package-lock.json` only.

---

## 5.0.0

### Package Updates

- Vite 7.3 → 8.0 (Rolldown/Oxc bundler; `build.rollupOptions` → `rolldownOptions`)
- Helmet 8.1 → 8.2, ESLint 10.1 → 10.4, Vitest / @vitest/ui 4.1.6 → 4.1.7
- @vue/test-utils 2.4.6 → 2.4.10, sass-embedded 1.99 → 1.100
- Added self-hosted webfonts: @fontsource/inter, @fontsource/ibm-plex-mono
- Removed @vue/eslint-config-prettier (unused dev dependency)

### New Features

- **Theme** — Light/dark theme toggle: new `ThemeToggle` component (header + mobile menu), cookie-persisted and applied server-side for flash-free (no-FOUC) SSR rendering (new `src/shared/theme.js`)
- **AuthShell** — Shared component factoring the card layout of the 5 auth views
- Self-hosted webfonts (Inter + IBM Plex Mono via @fontsource) replacing the Google Fonts CDN
- **Docker** — Compose split: new `docker-compose.local.yml` override for a local MongoDB container, switchable via `COMPOSE_FILE`; base compose is now app-only (remote DB)
- New `.env.example` (replaces `env_sample`) with `COMPOSE_FILE`, GA, reCAPTCHA, Facebook and social-link templates
- **claude** — 10 new skills (vue3-templates, vue3-components, vue3-reusability, vue3-performance, vue3-builtin-components, skill-creator, starter-kit-adapt, vue-ssr-design, vue-ssr-release, frontend-design)

### Improvements

- Design system overhaul: new indigo/neutral Vuetify palette (light + dark), added `on-primary`/`surface-variant`/`outline` tokens, softer multi-layer shadows, default rounded `lg` + flat app bar
- SCSS tokens expanded: gray scale, accent indigo, section paddings, container widths, header height, full z-index scale; new `_typography.scss` (auto-injected)
- Migrated all components/views to Vuetify 4 theme tokens (`rgb(var(--v-theme-*))`), restoring correct light/dark colors
- Redesigned home page (IndexView) and 404 page with semantic headings and design-system classes
- Header scroll effect via CSS class; footer migrated to mixins/tokens
- Accessibility: global `:focus-visible` outlines, `::selection` style, `prefers-reduced-motion` support, themed skip-link
- Hardened CSP (`buildCsp`): removed external Google Fonts sources, dev-only `unsafe-eval`/`ws`, dynamic `theme-color` meta following the theme
- More robust reCAPTCHA: execution wrapped in try/catch, recovers after a network failure
- Admin route guard redirects unauthenticated users to Signin with a `redirect` param
- Email templates: brand color harmonized to indigo
- Docker compose modernized (removed obsolete `version` key, parameterized mongo healthcheck with `${MONGO_DB}`)
- Documentation: local-vs-remote MongoDB / `COMPOSE_FILE` documented in DEPLOYMENT + QUICK_START (en/fr); `env_sample` → `.env.example` rename propagated across docs
- Repo-wide Prettier/markdownlint normalization across source, tests, docs and config
- i18n: added `a11y.toggleTheme` and `meta.notFound.subtitle` keys (EN/FR parity maintained)

### Bug Fixes

- Replaced non-existent Vuetify `gap-*` utility with `ga-*` in 9 places (restores missing flex spacing)
- ContactView style now `scoped` (was leaking styles)
- AccountView email-change back button now disabled during save
- App.scss: removed inoperative `:deep()` wrapper around `.v-app`
- codeql.yml: fixed malformed `with: category:` block (wrong YAML nesting)
- i18n: fixed 6 `t()` keys that rendered as raw text (forgot-password link, verify back-to-login, admin-logs From/To/Reset and delete-selected) — added 4 EN/FR keys and repointed the rest to existing namespaces

### Removed

- `env_sample` (→ `.env.example`), obsolete docker-compose `version` key, inline mongo service (moved to override)
- 4 per-view auth SCSS files (factored into AuthShell), App.vue inline styles (externalized)
- Google Fonts CDN usage (preconnect/links + CSP sources)

---

## 4.0.0

### New Features

- **claude** — Added agents, skills, rules and hooks configuration for AI-assisted development workflow

---

## 3.0.2

### Bug Fixes

- Added `repository.url` in package.json for npm provenance verification

## 3.0.1

### Bug Fixes

- Fixed Dockerfile COPY path (`src/locales` → `src/translate`)
- Changed npm-publish workflow trigger from release to tag push (`v*`)
- Fixed env_sample formatting

## 3.0.0

### Package Updates

- Vue 3.5 → 3.6, Vuetify 3.8 → 3.9, Vite 6.3 → 7.0, Vitest 3 → 4
- vue-router 4.5 → 4.6, vue-i18n 11.1 → 12.0, pinia 3.0 → 3.1
- Express 5.1, Helmet 9.0, mongoose 8.15
- Node.js >=24.0.0, Docker node:24
- Added: dompurify 3.x

### New Features

- Google Analytics integration (GA_MEASUREMENT_ID)
- reCAPTCHA v3 integration (server + client)
- Dynamic sitemap with 1h TTL cache
- Graceful shutdown (SIGTERM/SIGINT)
- MongoDB connection pooling + ensureIndexes
- BreadcrumbList Schema.org structured data
- Mobile responsive header with navigation drawer
- Multi-column footer with version display
- SCSS animations library (12 keyframes)
- SCSS utilities (gradients, glass, badges, skeleton)
- apiFetch with AbortController timeout (15s)

### Improvements

- Production-conditional CSP (disabled in dev)
- Graduated rate limiting per endpoint type
- Keywords meta tag support in routes
- Facebook Open Graph app_id support
- Multiple favicon formats (SVG, PNG, ICO)
- OG image dimensions (1200x630)
- Auth views: autocomplete attributes, captcha, forgot password link
- Redirect query param preservation on auth redirects
- useLocalePath: locale validation, i18n sync, localStorage persistence
- Auth store migrated to apiFetch
- Error stack traces hidden in production
- Docker: selective COPY, npm prune --production
- ESLint: **APP_VERSION** global

### Bug Fixes

- Fixed locale hardcoding (now uses DEFAULT_LOCALE)
- Fixed trailing slash on siteUrl in SEO tags
- Fixed session cleanup error handling

---

## [1.5.1] - 2026-03-07

### Added

- **`verify.submit`** — New i18n key (EN/FR): `"Verify"` / `"Vérifier"`
- **`verify.timerExpiring`** — New i18n key (EN/FR): countdown display `"Expires in {minutes}:{seconds}"`
- **`verify.codeExpired`** — New i18n key (EN/FR): shown when the 10-min code expires
- **`verify.attemptsRemaining`** — New i18n key (EN/FR): `"{remaining} attempt(s) remaining"` warning
- **`verify.noCode`** — New i18n key (EN/FR): `"Didn't receive a code?"`

### Changed

- **`src/views/Auth/VerifyCodeView.vue`** — Complete UI rewrite: 6 individual digit input boxes (auto-focus to next, backspace navigates to previous, paste extracts digits); 10-minute countdown timer with `v-progress-linear` (turns orange at < 2 min); attempts remaining warning; submit button disabled until all 6 digits are filled; resend timer and expiry timer correctly restarted on code resend; `<style scoped>` with Vuetify theme-aware CSS variables for border colors
- **`src/stores/auth.js`** — `verifyCode()` error return now includes `attempts` field from API response (remaining attempts after wrong code)

---

## [1.5.0] - 2026-03-06

### Added

- **`error.auth.waitBeforeResend`** — New i18n key (EN/FR): `"Please wait {seconds} seconds before requesting a new code"`
- **`error.auth.noVerificationPending`** — New i18n key (EN/FR) returned when `POST /api/auth/resend-code` is called with no pending verification

### Changed

- **`src/shared/logger.js`** — `logEvent()` error catch now logs via `console.error('logEvent error:', err)` instead of silently ignoring DB failures (ported from vitapulse)
- **`src/api/middleware.js`** — `requireAuth` is now async; added `setMiddlewareDb(db)` export and `isBlocked` check: if `user.isBlocked === true`, the session is destroyed and a `403 error.auth.blocked` is returned on every authenticated request (ported from vitapulse)
- **`src/api/router.js`** — Calls `setMiddlewareDb(db)` at init so `requireAuth` has DB access for the blocked-user check
- **`src/api/auth/resendCode.js`** — Guard added for missing `securityCode`/`securityCodeExpires` (returns `error.auth.noVerificationPending`); cooldown calc uses vitapulse-style `lastCodeTime` derivation; 429 response now includes `waitSeconds` field; event name changed to `auth-resend-code`; error key changed to `waitBeforeResend`
- **`src/views/Auth/VerifyCodeView.vue`** — Resend success timer corrected from hardcoded `60s` to `30s` (matches `RESEND_COOLDOWN_MS`); on 429 error, `data.waitSeconds` from API is used to set the countdown; extracted `startResendTimer()` helper to remove duplication
- **`package.json`** — Version bumped to `1.5.0`

---

## [1.4.0] - 2026-03-02

### Added

#### Avatar Upload

- **`src/api/auth/avatar.js`** — `POST /api/auth/avatar` (multer, 2MB limit, jpg/png/webp) + `DELETE /api/auth/avatar`
- Avatar stored in `public/uploads/avatars/` with UUID filename; old avatar deleted on upload
- `user.avatar` field in MongoDB — stores relative path `/uploads/avatars/[uuid].[ext]`
- **Avatar section in `AccountView.vue`** — `v-avatar` with initials fallback, upload button, delete button (visible only when avatar exists)
- **`account.avatar.upload`** — New i18n key EN/FR
- `logEvent` calls: `user-update-avatar`, `user-delete-avatar`

#### Shared Constants & Helpers

- **`SUPPORTED_LOCALES`** — Array of `{ code, intl, og, label, flag }` objects (EN, FR)
- **`LOCALE_CODES`** — `['en', 'fr']` derived from `SUPPORTED_LOCALES`
- **`LOCALE_ROUTE_REGEX`** — `'en|fr'` for router pattern matching
- **`getIntlLocale(locale)`** — Returns IETF locale string (e.g. `'fr-FR'`)
- **`getOgLocale(locale)`** — Returns OG locale string (e.g. `'fr_FR'`)
- **`isAdmin(user)`** — Returns `user?.type === 'admin'`

### Changed

- **`src/api/router.js`** — Rate limiters now disabled in development (`NODE_ENV !== 'production'`); no-op middleware `(req, res, next) => next()` replaces rate-limit in dev
- **`AccountView.vue`** — Fixed i18n key mismatches from initial generation: `account.profile.saveSuccess` (was `success`), `account.email.changeSuccess` (was `success`), `account.email.new` (was `newEmail`), `error.auth.passwordsDoNotMatch` (was `resetPassword.passwordMismatch`)
- **`package.json`** — Version bumped to `1.4.0`

### Fixed

- **AccountView.vue i18n keys** — `account.tabs.*`, `account.password.submit` were missing from translation files; added to `en.json` and `fr.json`

---

## [1.3.0] - 2026-03-01

### Added

#### Account Management

- **`AccountView.vue`** — 3-tab page at `/account` (profile, email, password)
- **`PUT /api/auth/profile`** — Update display name
- **`POST /api/auth/change-password`** — Change password (requires current password)
- **`POST /api/auth/change-email`** — Request email change (sends verification code to new address)
- **`POST /api/auth/verify-email-change`** — Confirm email change with code
- **Account i18n keys** — `account.*` in EN/FR (`account.profile.*`, `account.email.*`, `account.password.*`)

#### Password Reset Flow

- **`ForgotPasswordView.vue`** — Request a reset code via email at `/forgot-password`
- **`ResetPasswordView.vue`** — Submit email + code + new password at `/reset-password`
- **`POST /api/auth/forgot-password`** — Sends reset code; always returns `{ status: 'sent' }` (privacy)
- **`POST /api/auth/reset-password`** — Validates `resetPasswordPending` flag + code, then updates password
- **`resetPassword` email template** — EN/FR HTML email with reset code
- **`emailChangeCode` email template** — EN/FR HTML email for email change confirmation
- **`forgotPassword.*`, `resetPassword.*` i18n keys** — EN/FR translations

#### Event Logging

- **`src/shared/logger.js`** — `logEvent(db, {event, userId, ip, meta})` — fire-and-forget writes to `logs` collection
- **`AdminLogsView.vue`** — Admin page at `/admin/logs`: filters (event type, date range, search), pagination, bulk delete
- **`GET /api/admin/logs`** — Paginated, filterable logs list
- **`GET /api/admin/logs/events`** — List of distinct event types (for filter dropdown)
- **`DELETE /api/admin/logs/:id`** — Delete single log entry
- **`DELETE /api/admin/logs`** — Bulk delete selected log entries
- **`admin.logs.*` i18n keys** — EN/FR translations

#### IP Security

- **`src/shared/security.js`** — `getClientIp`, `isIpBlocked`, `recordLoginIp` (stores last 50 IPs in `user.loginHistory`), `destroyUserSessions`
- **`blockedIps` MongoDB collection** — Managed via admin API
- **`GET /api/admin/blocked-ips`** — List blocked IPs
- **`POST /api/admin/blocked-ips`** — Add IP to blocklist
- **`DELETE /api/admin/blocked-ips/:ip`** — Remove IP from blocklist
- **IP check at signin** — Blocked IPs get 403 before password check
- **IP check at verifyCode** — Blocked IPs get 403

#### Admin Enhancements

- **`PUT /api/admin/users/:id/block`** — Block user (sets `isBlocked: true`) + optionally blocks their IPs
- **`PUT /api/admin/users/:id/unblock`** — Unblock user (sets `isBlocked: false`) + optionally unblocks IPs
- **Block dialog in `AdminUserDetailView.vue`** — Confirmation dialog with "block IPs" checkbox
- **Blocked badge in `AdminUsersView.vue`** — Red chip on blocked users in the list
- **Recent activity in `AdminUserDetailView.vue`** — Last 10 events from `logs` collection for this user
- **`admin.users.blocked`, `admin.users.block`, `admin.users.unblock`, `admin.users.blockConfirm.*`** — New i18n keys

#### New i18n Keys

- `nav.account`
- `form.currentPassword`, `form.newPassword`, `form.confirmPassword`, `form.showPassword`
- `error.auth.blocked`, `error.auth.invalidPassword`, `error.auth.passwordsDoNotMatch`, `error.auth.sameEmail`, `error.auth.invalidEmail`, `error.auth.resendTooSoon`, `error.auth.resetNotPending`
- `meta.forgotPassword.title`, `meta.resetPassword.title`, `meta.account.title`, `meta.admin.logs.title`
- `index.features.account.*`, `index.features.logging.*`, `index.features.ipSecurity.*`

#### Landing Page

- **3 new feature cards** on `IndexView.vue`: Account Management, Event Logging, IP Security

### Changed

- **`src/shared/const.js`** — Added `BCRYPT_ROUNDS = 10`, `RESEND_COOLDOWN_MS = 30000`, `USER_SAFE_PROJECTION = { password: 0 }`, `EMAIL_REGEX`; reduced `SECURITY_CODE_MAX_ATTEMPTS` from `5` to `3`
- **`src/shared/email.js`** — Fixed `verifyCode` bug; added `sendEmailChangeCodeEmail`, `sendResetPasswordEmail`
- **`signin.js`** — Added IP block check, `isBlocked` user check, `logEvent` for `auth-failed` and `user-signin`
- **`verifyCode.js`** — Added IP block check, `isBlocked` check; uses `SECURITY_CODE_MAX_ATTEMPTS` constant; adds `recordLoginIp`; logEvent
- **`signup.js`** — Uses `BCRYPT_ROUNDS` constant; logs `user-signup`
- **`signout.js`** — Now takes `(app, db)` to support logEvent; adds `res.clearCookie('app.sid')`; logs `user-signout`
- **`resendCode.js`** — Added 30s cooldown check (`RESEND_COOLDOWN_MS`); logs `resend-code`
- **`api/router.js`** — Added `accountLimiter` (20 req / 15 min); registered all new auth routes + `setupAdminLogsRoute`
- **`router.js`** — Added routes: `/forgot-password`, `/reset-password`, `/account`, `/admin/logs`
- **`admin/users.js`** — Added block/unblock/blocked-ips endpoints, `recentLogs` in detail response, `ObjectId.isValid` guards, logEvent
- **`package.json`** — Version bumped to `1.3.0`; updated `express-rate-limit` to `^8.2.1`, `mongodb` to `^7.1.0`, `vue-router` to `^5.0.3`, `vuetify` to `^4.0.0`; added `multer ^2.1.0`

### Security

- **Fixed `verifyCode` authentication bug** — code verification was always failing due to inverted hash comparison
- **IP tracking** — Login IPs recorded on successful authentication; blocked IPs rejected before credential check
- **User blocking** — `isBlocked` field checked at signin and verifyCode; admin can block/unblock with optional IP block

---

## [1.2.2] - 2026-02-22

### Changed

- **Node.js** minimum version bumped from `>=18.0.0` to `>=22.0.0`
- **package.json** version aligned to `1.2.1`

---

## [1.2.1] - 2026-02-22

### Security

- **nodemailer** upgraded from `^6.9.7` to `^8.0.1`
- **happy-dom** upgraded from `^14.12.3` to `^20.7.0`
- **eslint** upgraded from `^9.0.0` to `^10.0.1`
- **eslint-plugin-vue** upgraded from `^9.0.0` to `^10.8.0`
- **bn.js** forced to `^5.2.3` via npm overrides
- **minimatch** forced to `^10.2.2` via npm overrides

### Changed

- **eslint.config.js** — migrated to eslint-plugin-vue 10.x flat config format (`flat/recommended`)
- **server.js** — added comment in empty catch block to satisfy ESLint `no-empty` rule
- **TheHeader.vue** — removed duplicate `icon` attribute on `v-btn`

---

## [1.2.0] - 2026-02-22

### Added

- **Admin panel** — User management at `/admin/users` and `/admin/users/:userId`
- **Admin API** — `GET/PUT/DELETE /api/admin/users[/:id]`
- **`requireAdmin` middleware** — DB-verified role check
- **Rate limiting** — `express-rate-limit` on all auth endpoints (10 req / 15 min)
- **Helmet** — Security HTTP headers
- **`src/shared/const.js`** — Centralized constants
- **`src/shared/api.js`** — Generic `apiFetch()` wrapper
- **Full router navigation guards** — `requiresAuth`, `guest`, `requiresAdmin`
- **`isAdmin` computed** in `useAuthStore`
- **Welcome email** + **Contact email** with EN/FR templates
- **Enhanced SSR SEO** — OpenGraph, Twitter Card, hreflang, Schema.org JSON-LD
- **`IndexView.vue`** — Rich landing page with 6 feature cards
- **`CLAUDE.md`** — Project reference guide

### Changed

- **`generateSecurityCode()`** — Changed from `async` to synchronous
- **`server.js`** — Cookie name `app.sid`, `saveUninitialized: false`

---

## [1.1.0] - 2026-02-08

### Added

- **Vitest integration** — 9 test suites, 50+ test cases
- **ESLint + Prettier integration** — Vue 3 recommended rules

---

## [1.0.0] - 2024-01-15

### Added

- Vue 3 + SSR + Vite + Express initial release
- Authentication flow: signup, signin, verify-code, resend-code, signout
- MongoDB integration, session management, email delivery
- Docker support, GitHub Actions CI/CD
