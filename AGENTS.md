# AGENTS.md

Repo-wide facts: the layout, the contracts between the parts that remain, and the rules that hold
everywhere. The application carries its own [`app/AGENTS.md`](app/AGENTS.md) — binding for the
commands, the layer rules, the store's text-only values and the test wiring — and Pi loads it when it
runs inside `app/`. Read it before working there.

## Repo layout

One application and three directories that outlive it:

- `app/` — the Electron desktop app (Electron 45 / Vue 3 / electron-vite / pnpm 11.6.0 / Node 26,
  pinned by the root `.nvmrc`). **The only place a build runs.** There is no root `package.json`.
- `doc/` — the compensation rules (standby hours, overtime, allowance percentages, edge cases). They
  bind the code, not the other way round. Change calculation behaviour only against these docs.
- `fixtures/` — artefacts that outlive a build. `fixtures/legacy-export/` holds the real export
  document the importer is built against; `fixtures/golden/` holds the parity fixtures that decide
  whether the port is correct. The app's golden suite reads both, so `app-ci.yml` runs on
  `fixtures/**`.
- `docs/` — long-form prose: the migration guide (`docs/migration/`), the release notes
  (`docs/releases/`), and the agent skills' own docs (`docs/agents/`). `app/` reads the migration
  guide in one test, so `app-ci.yml` runs on `docs/**` too.

**The Java/Spring + Nuxt/Docker line is frozen at the `java-1.0.0` tag.** Its source, its
`docker-compose.release.yml`, its images and its release notes are fetched from that tag — never from
`master`, where none of them exist any more. `git show java-1.0.0:<path>` is how to read a file the
port reproduced; the goldens and `app/scripts/parity/RoundingProbe.java` are how to prove it.
`docs/releases/README.md` says why a published tag is immutable.

Always `cd app` first. Nothing builds from the repo root.

---

## Commands

```bash
cd app
pnpm install     # also fetches the Electron binary
pnpm dev         # window over app:// with HMR
pnpm verify      # the gate, in the order CI runs it (`app/AGENTS.md`)
pnpm test        # both vitest projects, watch; add --run for one shot
pnpm package     # dist/DutyTracker-<version>-arm64.zip (macOS host only)
```

`app/AGENTS.md` explains each one and why `pnpm verify` runs them in that order. CI runs exactly
`pnpm verify`, so a local pass is a green build.

---

## CI and commits

- `master` is protected and the integration branch: every change arrives as a PR with CI green,
  including one-line fixes — especially one-line fixes made in a hurry. Branch from `origin/master`
  before the first edit, then commit.
- `app-ci.yml`: two jobs. `check` runs `pnpm install --frozen-lockfile` → `pnpm verify` on
  `ubuntu-26.04`, then a SonarCloud scan; `e2e` runs `pnpm package` → `pnpm test:e2e` on `macos-26`,
  because the smoke test drives a signed bundle. It is path-filtered on `app/**`, `fixtures/**`,
  `docs/**` and itself — the two extra paths because the golden suite reads the fixtures and one test
  reads the migration guide. Only a change under `app/` triggers the scan, so a fixtures-only fix
  still runs the goldens without re-analysing unchanged sources.
- `app-release.yml`: on a `v*` tag, on an arm64 macOS runner — `pnpm verify`, `pnpm package`, a check
  that the ad-hoc signature carries `disable-library-validation` and no hardened runtime, then
  `pnpm test:e2e` (Playwright driving the packaged bundle through the first run), then a signed
  `latest.json` and the zip, manifest and `install.sh` on the GitHub Release. The tag must equal
  `app/package.json`'s version. It fails in seconds when `DUTY_TRACKER_SIGNING_KEY` is missing.
- `workflows-ci.yml`: `actionlint` over every workflow plus `shellcheck` over the shell scripts a
  build or a user runs, on `.github/**` and `**/*.sh`. It is the only check the release workflow gets
  before a tag.
- Branch and pull-request workflows are path-filtered (`app/**`, `fixtures/**`, `docs/**`) and pinned
  to `ubuntu-26.04`, except the e2e job that needs `macos-26` for `codesign`; the tag workflow is not
  path-filtered (`app-release.yml` on `v*`, also on `macos-26`). The Sonar job skips Dependabot PRs. `actionlint`
  does not know the `ubuntu-26.04` label; `.github/actionlint.yaml` declares it.
- Commit messages follow Conventional Commits (`feat(app):`, `fix(app):`, `chore(deps):`).
- There is no pre-commit hook. The one that existed ran in `frontend/`, which #512 removed; `pnpm
  verify` is the gate and CI enforces it.
- **Wait for CI; don't poll it.** After a push, `gh pr checks <n> --watch --interval 30` blocks until
  the run finishes. When no run appears within a minute or two, ask GitHub before retrying:
  `curl -s https://www.githubstatus.com/api/v2/components.json` (Actions degrades often, and during
  an incident a pushed commit queues nothing). Once it is back, re-fire the event with
  `gh pr close <n> && gh pr reopen <n>` rather than pushing an empty commit. `gh` prints its
  `event listen` hints on stderr, so redirect stderr only when you need it.
- Review enforces `CODING_STANDARDS.md`: the judgement calls no check can decide (test placement,
  reading outside `app/`, reproducing Java's numbers, what a release document may claim). Mechanical
  rules live in the linters, not there.

---

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`marcelorodrigo/duty-tracker`), driven by the `gh` CLI. See
`docs/agents/issue-tracker.md`.

### Triage labels

Five state roles plus two category roles (`bug` / `enhancement`); label strings match the canonical
names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, plus the binding rules in `doc/`. See
`docs/agents/domain.md`.

### Skills in `.agents/skills/`

`nuxt-ui`, `tailwindcss`, `vitest` and `vue-best-practices` are vendored from their upstream
repositories (`skills-lock.json`); they apply to the renderer. The Java/Spring skills that once sat
here moved to the user's agent config in #518 — this repository carries none, and nothing in it
consumes them.
