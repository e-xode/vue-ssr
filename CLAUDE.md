# CLAUDE.md — Vue SSR Starter Kit

> Vue 3 + Express SSR starter kit with authentication, i18n (EN/FR), Vuetify 4, admin panel, contact form and MongoDB.

## Stack

Node.js 24 or later, Vue 3.5, Vite 8, Express 5, Vuetify 4, Pinia, Vue Router, vue-i18n, MongoDB, Vitest. `package.json` is authoritative for versions.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Develop (port 3002) | `npm run dev` |
| Lint | `npm run lint:check` |
| Test | `npm run test:run` |
| Build | `npm run build` |
| Everything CI checks | `npm run validate` |

## Code rules

**English only** — All persisted artefacts (code, markdown, skills, commits, PR descriptions) in English. Conversation with the user: any language. Non-English in a persisted file = defect to fix before completing.

**No confidential information** — Public, open-source (MIT) repository. Never write real credentials, keys, tokens, passwords, private hostnames/IPs, or SSH details anywhere in it — code, docs, commits. `.env.example` and docs carry placeholders only; production infra is referenced by name only (private Ops tooling), never inlined.

**No code comments** — No `//`/`/* */`/`<!--` in `.vue/.js/.scss/.css`. Exception: empty catch blocks need `console.error(err)`. Refactor with self-explanatory names and named helpers, never an explanatory comment.

**SCSS externalized** — Every Vue component with styles has its own `.scss` file referenced via `<style lang="scss" scoped src="./ComponentName.scss"></style>`.

**i18n mandatory** — All user-visible text via `t('key')`. No hardcoded strings in templates.

**SCSS variables** — No hardcoded colors, spacings, or font sizes. Use `styles/variables.scss`.

**Composition API only** — No Options API. Always `<script setup>`.

**Shared factorization** — Reusable logic in `src/shared/`. Never duplicate code.

**ObjectId validation** — Always `parseObjectId()` from `dbHelpers.js` before MongoDB queries.

**catch blocks** — Always `console.error(err)`. Never empty catch.

**Regression = audit, not patch** — Never iterate patches on a regression. Stop, restart the analysis, find the real root cause, fix the cause not the symptom. Applies everywhere (SCSS, JS, SSR, MongoDB).

**No over-engineering** — Keep it simple. YAGNI.

## More

[CONTRIBUTING.md](./CONTRIBUTING.md), [TESTING.md](./TESTING.md), [docs/](./docs/).
