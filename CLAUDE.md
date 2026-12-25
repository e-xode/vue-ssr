# CLAUDE.md — Vue SSR Starter Kit

> Vue 3 + Express SSR starter kit with authentication, i18n, Vuetify 4, admin panel, and MongoDB. Hard rules only — project knowledge lives in skills (`.claude/skills/`).

---

## 🎨 Visual gate (rendered output)

**Verification is consent-gated.** After ANY task that changes rendered output (`.vue`/`.scss` under `src/views/` or `src/components/`), end the reply with a visual-QA offer alongside the validation offer — never uninvited, never omitted. It captures the touched routes and grades them against `DESIGN.md` and the `brand-art-direction` checklist; route findings to `design`, then re-run until clean. Quality never depends on the offer being accepted.

---

## 🚨 Task completion protocol

After completing ANY task that changes the project, before responding:

1. Run: `git diff --name-only HEAD && git ls-files --others --exclude-standard`
2. **Changelog** — for changelog-worthy changes (feature, bug fix, behavior/UI/i18n, or **product** dependency change), silently add a curated entry under `## [Unreleased]` in `CHANGELOG.md` per `vue-ssr-release`. Skip by purpose, not path: `.claude/` config incl. its deps, reformatting, lockfile-only, test-only, internal-docs. Unconditional — never waits on validation; never bump the version or commit.
3. **Validation is opt-in** — if any `.vue`/`.js`/`.mjs`/`.scss`/`.css` changed, do NOT validate automatically. Offer it at the end of the reply; delegate to `validation` ONLY on acceptance or an explicit request this turn.
4. On failure → fix it yourself, re-delegate, repeat until `validation` reports all-pass.

At most two end-of-task questions are sanctioned, each firing only when its condition holds: the visual gate above and this validation offer. **Never ask about the changelog** — add it silently. An agent workflow the user explicitly invoked (e.g. `release`) may prompt within its own flow — not governed by this count. Omitting an offer whose condition holds, or running a gate unasked, is a protocol violation.

---

## Hard rules

**Commit gate** — No commit, push, tag or history rewrite (`rebase`/`reset --hard`) on your own initiative. They are allowed when the user asks for them in the current turn, or after you asked and they agreed ("ok"/"finalise" ≠ a request; read-only git is always allowed). Commit format: `[$branch] content`. **No `Co-authored-by` trailer or any mention of a non-human contributor on any commit, ever** — commit author is always the user's own git account, full stop. **Exception: "release"** — full release process (CHANGELOG, version bump, commit, push, tag). A change lands through a PR (worktree, never the session clone): `~/workspace/e-xode.ops/infra/fleet-pr.e-xode.dev.sh`; the clone stays on the default branch at origin (0 0), never switch branches or tags there.

**Clone alignment (2026-11-03)**: a release, tag, deployment or campaign runs in a throw-away `git worktree` (`git worktree add ~/worktrees/<project>-<op> origin/master`), never in the clone a session has open; no local-only commit survives the operation (pushed, or PR merged, before it is declared done); at the end, `git fetch` then `git pull --ff-only` in the session clone if it is clean and on `master`, otherwise leave it alone and say why. The report gives `git rev-list --left-right --count origin/master...HEAD` (expected `0 0`).

**Dev sign-in for agents** — `~/workspace/e-xode.ops/infra/dev-session.e-xode.dev.sh vue-ssr`, then load `~/.dev-sessions/vue-ssr.json` as Playwright storageState; never a password, a code or a token typed. New apps copy this pattern: `.claude/reference/dev-login.md`.

**English only** — All persisted artefacts (code, markdown, skills, commits, PR descriptions) in English. Conversation with the user: any language. Non-English in a persisted file = defect to fix before completing.

**No confidential information** — Public, open-source (MIT) repository. Never write real credentials, keys, tokens, passwords, private hostnames/IPs, or SSH details anywhere in it — code, docs, commits, or `.claude/` config. `.env.example` and docs carry placeholders only; production infra is referenced by name only (private Ops tooling), never inlined.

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

---

## Agents directory

10-agent fleet plus 4 `impeccable-*` agents spawned by the `impeccable` skill, never called directly. Validation: `validation` only, orchestrator-delegated (see Sub-agent orchestration).

| Agent       | Trigger (delegate when…)                                                                    |
| ----------- | --------------------------------------------------------------------------------------------- |
| `vue`       | Vue components **(logic/state — styling → `design`)**, composables, Pinia stores, routing, unit tests |
| `server`    | `server.js`, `src/api/**`, server-only `src/shared/**` — Express, MongoDB, sessions           |
| `design`    | UI/UX, SCSS, Vuetify theming, accessibility, responsive layout — **produces** visual work (grading → `visual-qa`) |
| `translate` | Any change to `src/translate/*.json`                                                          |
| `content`   | Editorial content: LinkedIn, page copy, README, **daily execution** growth advisory (what to write next) |
| `marketing` | Strategy: positioning, monetization stance, campaigns, channels, **funnel-level** growth      |
| `visual-qa` | Offer-gated visual **grading** of changed views — read-only, never uninvited, never edits     |
| `review`    | Review a branch / PR / diff — read-only, structured report                                   |
| `release`   | User says "release" — version bump, CHANGELOG, branch, commit/push/tag proposal              |
| `validation`| Post-task validation only — orchestrator-called, never by sub-agents                         |
| `impeccable-asset-producer` | Spawned by the `impeccable` skill only — raster assets from approved mocks |
| `impeccable-documenter` | Spawned by the `impeccable` skill only — records DESIGN.md from a finished build |
| `impeccable-finish-reviewer` | Spawned by the `impeccable` skill only — reviews a finished build against its direction |
| `impeccable-manual-edit-applier` | Spawned by the `impeccable` skill only — applies live-mode copy edits to source |

**Quick delegation card** — route by file path first, then intent. Multiple agents can work in parallel on independent scopes.

---

## Sub-agent orchestration

These rules override any contrary suggestion from a skill or tool documentation. A user instruction in the current turn always wins.

1. **Validation is centralized and opt-in** — NEVER run `npm test/lint/format/build/validate` yourself. Only the **`validation` agent** validates (`npm run validate -- --changed` after a task; plain `npm run validate` is the full battery), and only when the user opts in per the Task completion protocol. No other agent may run validation. Pipeline: `vue-ssr-validation`.
2. **Sub-agent contract** — Scoped work → no validation → no comments → structured summary (what/files/skipped-with-reason/unverified/blockers) → stay in scope. Report out-of-scope discoveries, don't act on them. An item skipped in silence is a reporting defect, not saved words.
3. **Fleet** — Split by independent file boundaries, self-contained prompts (no prior context); fleet members never run validation and never delegate to another sub-agent (flat only — see `governance` rule 16). Analysis delegated for model routing goes to the built-in Plan/Explore agents, not the 10-agent fleet.
4. **Reuse before writing** — Search `src/shared/`, `src/composables/`, existing modules before adding utility code. Key shared: `apiFetch`, `parseObjectId`, `parsePagination`, `findUserSafe`, `generateSecurityCode`, `escapeHtml`.
5. **Every incoming request is tracked** — never leave a request untracked, never ask before deciding to parallelize. Mechanics: `governance` → `references/orchestration-procedures.md`.

Model routing and context delegation: `.claude/rules/model-routing.md`.

---

## Path-scoped rules

Apply every `.claude/rules/` file whose `paths:` frontmatter glob matches the files being edited. Rules are lightweight guardrails; skills carry the workflows.

---

## Fleet verification contract

Read by fleet-wide campaigns driven from `e-xode/ops` (dependency/security updates across all
apps — see `e-xode/ops#9`). Those campaigns are **not** run by this repo's agents and must not
guess these values. Keep this block accurate; it is the interface, not documentation. One trap:
`audit` is not a merge gate — it judges repo state, not a diff, and can go red with no new commit;
never add it to `required_status_checks`. The PR gate is `deps-review`. Call `npm run test:run`
(`npm test` also runs once; `npm run test:watch` is the watch mode).

| Key | Value |
| --- | --- |
| `install` | `npm ci` |
| `test` | `npm run test:run` |
| `lint` | `npm run lint:check` |
| `build` | `npm run build` |
| `full` | `npm run validate` (always the whole repo: lint:check serially, then format:check + build + test:run in parallel; never add `--changed`, which checks dirty files only and passes on a clean tree) |
| `publish` | tag push `v*` → `npm-publish.yml` (npm, irreversible) + `docker-build.yml` (GHCR image) |
| `server` | vps703361 |
| `container` | `e-xode.vue-ssr` (port 3002, behind `e-xode.proxy`) |
| `deploy` | `cd /home/e-xode.vue-ssr && ./deploy.sh` (symlink → `e-xode/ops`) — run by ops, never by the project agent |
| `smoke` | `curl -sf https://vue-ssr.e-xode.net/` → 200 |
| `rollback` | ⚠️ no direct lever — `deploy.sh` runs `docker pull …:latest` unpinned. Rolling back means rebuilding an earlier commit via CI. See `e-xode/ops#10`. |

**Release chain:** merge → annotated tag → green pipeline → hand-off to the ops session. Pushing the tag publishes the version to npm, which cannot be undone: a failed release is fixed by a new patch version, never by moving the tag. The project agent never deploys to production and never uses SSH to a host; ops deploys under its standing authorization, without a live owner confirmation, and verifies (`e-xode.ops` → `.claude/reference/release-handoff.md`). The publication gate of this repo is unchanged.

---

## Meta

Governance → `governance` skill. Skill authoring → `skill-creator` skill.

---

## Skills index

The harness lists every skill's name and description each turn — that listing is the index,
so it is not duplicated here. This section carries only what the listing cannot: the skills
withheld from it.

- **Withheld from the listing** (`disable-model-invocation: true`, invoked by name only) — `skill-creator`, `starter-kit-adapt`
