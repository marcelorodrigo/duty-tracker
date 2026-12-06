# AGENTS.md

Repo-wide facts: the layout shared by the sub-projects, the contracts between them, and the rules
that hold everywhere. Each sub-project carries its own `AGENTS.md` with its commands, layout and
quirks, and Pi loads it when it runs in that directory — read
[`backend/AGENTS.md`](backend/AGENTS.md), [`frontend/AGENTS.md`](frontend/AGENTS.md) or
[`app/AGENTS.md`](app/AGENTS.md) before working there.

## Repo layout

Monorepo with three independent sub-projects and no shared tooling:

- `backend/` — Spring Boot 4.1.2 / Java 25 / Maven. **The only place `./mvnw` exists** (there is no root POM).
- `frontend/` — Nuxt 4.6 SPA (`ssr: false`) / Vue 3 / pnpm 11.6.0 / Node 26 (root `.nvmrc`).
- `app/` — the Electron desktop app (Electron 45 / Vue 3 / electron-vite / pnpm 11.6.0 / Node 26) that replaces the two above; see `app/README.md`. It reads `fixtures/golden/`, the legacy export and the migration guide from outside itself, and writes that guide's images; nothing else reads it.
- `fixtures/` — artefacts that outlive a sub-project. `fixtures/legacy-export/` holds the real export document the desktop port's importer is built against; `fixtures/golden/` holds the parity fixtures that decide whether the port is correct. Backend tests read both and the app's golden suite reads `fixtures/golden/`, so these are the paths a build depends on outside its own sub-project.

Always `cd` into the sub-project first. Nothing builds from the repo root.

---

## Domain rules

- `doc/` holds the compensation rules (standby hours, overtime, allowance percentages, edge cases). Change calculation behavior only against those docs.

---

## Full-stack local dev (repo root)

```bash
./run.sh                # docker compose down + build + up, foreground
docker compose up --build
./feed.sh               # seed periods/incidents via the API (backend must be up)
```

Backend `:8080`, frontend `:3000` (nginx), Swagger UI `:8080/swagger-ui.html`, PostgreSQL `:5432` (`dutytracker`/`dutytracker`). `run.sh` uses `docker compose down` (keeps the named volume), so seeded data survives unless you pass `-v`.

---

## CI and commits

- `master` is protected and the integration branch: every change arrives as a PR with CI green, including one-line fixes — especially one-line fixes made in a hurry. Branch from `origin/master` before the first edit, then commit.
- `frontend-ci.yml`: `pnpm install` → `pnpm lint`, plus a Sonar job running `pnpm typecheck` → `pnpm build` → `pnpm test:coverage`.
- `backend-ci.yml`: `./mvnw -ntp -T1C verify … sonar` from `backend/` (Temurin 25) — Spotless, ArchUnit, and all tests run there.
- `app-ci.yml`: `pnpm install --frozen-lockfile` → `pnpm verify`, the same gate a local run uses (`app/AGENTS.md` says what it runs, and why in that order).
- `app-release.yml`: on a `v*` tag, on an arm64 macOS runner — `pnpm verify`, `pnpm package`, a check that the ad-hoc signature carries `disable-library-validation` and no hardened runtime, then `pnpm test:e2e` (Playwright driving the packaged bundle through the first run), then a signed `latest.json` and the zip, manifest and `install.sh` on the GitHub Release. The tag must equal `app/package.json`'s version. It fails in seconds when `DUTY_TRACKER_SIGNING_KEY` is missing.
- `workflows-ci.yml`: `actionlint` over every workflow plus `shellcheck` over the shell scripts a build or a user runs, on `.github/**` and `**/*.sh`. It is the only check the release workflow gets before a tag.
- Branch and pull-request workflows are path-filtered (`frontend/**`, `backend/**`, `app/**`, `fixtures/**`) and pinned to `ubuntu-26.04`; tag workflows are not path-filtered (`release.yml` runs on `java-*`, `app-release.yml` on `v*` and on `macos-26` because packaging needs `codesign`). Both Sonar jobs skip Dependabot PRs. There is no Sonar project for `app/` yet. `actionlint` does not know the `ubuntu-26.04` label; `.github/actionlint.yaml` declares it.
- Commit messages follow Conventional Commits (`feat(backend):`, `fix(frontend):`, `chore(deps):`).
- One pre-commit hook lives in `frontend/.husky/pre-commit`, installed by `pnpm install` through `frontend/scripts/install-hooks.sh`. It runs `lint-staged` (ESLint `--fix` on staged frontend files only), `pnpm typecheck` and `pnpm test --run`, but only when a frontend source file is staged; a markdown-only, backend-only or docs-only commit skips the pnpm work entirely. Java formatting is enforced by Spotless in CI, not by the hook; `--no-verify` is the escape hatch.
- The hook checks the staged snapshot, not the working tree: unstaged and untracked work is parked and restored around the checks. The installer points `core.hooksPath` at `frontend/.husky/_`, but leaves a `core.hooksPath` that already points somewhere else alone and prints how to chain the two.
- **Wait for CI; don't poll it.** After a push, `gh pr checks <n> --watch --interval 30` blocks until the run finishes. When no run appears within a minute or two, ask GitHub before retrying: `curl -s https://www.githubstatus.com/api/v2/components.json` (Actions degrades often, and during an incident a pushed commit queues nothing). Once it is back, re-fire the event with `gh pr close <n> && gh pr reopen <n>` rather than pushing an empty commit. `gh` prints its `event listen` hints on stderr, so redirect stderr only when you need it.
- Review enforces `CODING_STANDARDS.md`: the judgement calls no check can decide (test placement, reading outside a sub-project, porting Java, what a release document may claim). Mechanical rules live in the linters, not there.

---

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`marcelorodrigo/duty-tracker`), driven by the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five state roles plus two category roles (`bug` / `enhancement`); label strings match the canonical names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, plus the binding rules in `doc/`. See `docs/agents/domain.md`.
