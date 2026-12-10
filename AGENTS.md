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
- `fixtures/` — artefacts that outlive a build. `fixtures/golden/` holds the golden fixtures that
  decide whether the app is correct; the golden suite reads them, so `app-ci.yml` runs on
  `fixtures/**`.
- `docs/` — long-form prose: the release checklist and the archived 0.0.1/0.0.2 notes
  (`docs/releases/`), the design contract (`docs/design/`), and the agent skills' own docs
  (`docs/agents/`). `docs/design/README.md` is the contract's index and the read order. No app test
  reads `docs/` any more (the release-notes guard was retired with the move to release-please,
  #662), so `app-ci.yml` does not run on `docs/**`.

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
  because the smoke test drives a signed bundle. It is path-filtered on `app/**`, `fixtures/**`
  and itself — the extra path because the golden suite reads the fixtures. Only a change under
  `app/` triggers the scan, so a fixtures-only fix still runs the goldens without re-analysing
  unchanged sources.
- `release-please.yml`: on every push to `master`, `googleapis/release-please-action` maintains the
  standing release PR in manifest mode (`release-please-config.json`, seeded at 0.0.2 in
  `.release-please-manifest.json`). Merging that PR bumps `app/package.json`, writes
  `app/CHANGELOG.md`, and creates the `v*` tag plus a **draft** release — never `latest`. It runs on
  `RELEASE_PLEASE_TOKEN`, a maintainer-owned PAT named `duty-tracker-release-please` (contents +
  issues + pull-requests write, this repo only), never the default `GITHUB_TOKEN`, whose creations
  would trigger no further workflows.
- `app-release.yml`: on a `v*` tag — normally the tag release-please cut, so the tag-triggered
  packaging workflow is now triggered by release-please rather than by hand — on an arm64 macOS
  runner: `pnpm verify`, `pnpm package`, a check that the ad-hoc signature carries
  `disable-library-validation` and no hardened runtime, then `pnpm test:e2e` (Playwright driving the
  packaged bundle through the first run), then it signs `latest.json`, uploads the zip, manifest and
  `install.sh` to the release, and publishes that draft as `latest` as its final step, body
  untouched. A hand-cut emergency tag takes the create path instead (see the checklist). The tag
  must equal `app/package.json`'s version. It fails in seconds when `DUTY_TRACKER_SIGNING_KEY` is
  missing.
- `workflows-ci.yml`: `actionlint` over every workflow plus `shellcheck` over the shell scripts a
  build or a user runs, on `.github/**` and `**/*.sh`. It is the only check the release workflow gets
  before a tag.
- Branch and pull-request workflows are path-filtered (`app/**`, `fixtures/**`) and pinned
  to `ubuntu-26.04`, except the e2e job that needs `macos-26` for `codesign`; the tag workflow is not
  path-filtered (`app-release.yml` on `v*`, also on `macos-26`). The Sonar job skips Dependabot PRs. `actionlint`
  does not know the `ubuntu-26.04` label; `.github/actionlint.yaml` declares it.
- `conventional-commits.yml`: on every pull request, `dev-build-deploy/commit-me` validates the
  **title** and nothing else. The squash merge makes that title the single commit `master` receives,
  and release-please reads it to cut the next version; the commits on the branch never land. Hence
  `include-commits: false` (so `contents: read` suffices for validation; unset, the action reads the
  repository's rebase-merge setting and needs `write`) and no path filter: a title is wrong whatever
  the diff touches. The `token` input stays: the action fetches its configuration file over the API
  even when none exists. `update-labels: true` keeps `breaking` / `feature` / `fix` in step with the
  title, which is what the job's `pull-requests: write` is for.
  The types live in `.commit-me.json` (`feat` and `fix` are always allowed) and must cover every type
  the repo writes — `chore(deps)`, `chore(release)`, `ci`, `deps`, `docs`, `test`; an unlisted one is
  a failure, so a new vocabulary needs an entry there.
- Commit messages follow Conventional Commits (`feat(app):`, `fix(app):`, `chore(deps):`). Since the
  merge is squash-only, the pull request title is the one that is enforced.
- There is no pre-commit hook. The one that existed ran in `frontend/`, which #512 removed; `pnpm
  verify` is the gate and CI enforces it.
- **Wait for CI; don't poll it.** After a push, `gh pr checks <n> --watch --interval 30` blocks until
  the run finishes. When no run appears within a minute or two, ask GitHub before retrying:
  `curl -s https://www.githubstatus.com/api/v2/components.json` (Actions degrades often, and during
  an incident a pushed commit queues nothing). Once it is back, re-fire the event with
  `gh pr close <n> && gh pr reopen <n>` rather than pushing an empty commit. `gh` prints its
  `event listen` hints on stderr, so redirect stderr only when you need it.
- **Read the SonarCloud analysis after pushing an `app/` change.** CI's scan is green with issues
  open; the PR's analysis is where they surface. `search_sonar_issues_in_projects` with the project
  key and `organization` from `app/sonar-project.properties`, and the PR number, then fix the new
  ones before review. The HTTP MCP takes the organisation per call; it cannot read the file.
- Review enforces `CODING_STANDARDS.md`: the judgement calls no check can decide (test placement,
  reading outside `app/`, exact decimal arithmetic, what a release document may claim). Mechanical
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

`tailwindcss`, `vitest` and `vue-best-practices` are vendored from their upstream repositories
(`skills-lock.json`); they apply to the renderer.
