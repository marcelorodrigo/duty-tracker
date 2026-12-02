# AGENTS.md

## Repo layout

Monorepo with three independent sub-projects and no shared tooling:

- `backend/` — Spring Boot 4.1.2 / Java 25 / Maven. **The only place `./mvnw` exists** (there is no root POM).
- `frontend/` — Nuxt 4.6 SPA (`ssr: false`) / Vue 3 / pnpm 11.6.0 / Node 26 (root `.nvmrc`).
- `app/` — the Electron desktop app (Electron 45 / Vue 3 / electron-vite / pnpm 11.6.0 / Node 26) that replaces the two above; see `app/README.md`. It reads nothing outside itself, and nothing else reads it.
- `fixtures/` — artefacts that outlive a sub-project. `fixtures/legacy-export/` holds the real export document the desktop port's importer is built against; `fixtures/golden/` holds the parity fixtures that decide whether the port is correct. Backend tests read both, so these are the paths a build depends on outside its own sub-project.

Always `cd` into the sub-project first. Nothing builds from the repo root.

---

## Backend

Run from `backend/`.

```bash
./mvnw clean package              # compile + tests + Spotless check (fails on unformatted code)
./mvnw package -DskipTests        # skip tests
./mvnw test -Dtest=SomeUseCaseTest
./mvnw test -Dtest=SomeUseCaseTest#methodName
./mvnw spotless:apply             # fix formatting (Palantir Java Format 2.90.0)
./mvnw generate-sources           # regenerate OpenAPI interfaces only
```

### Package root and wiring

Root package is **`com.github.marcelorodrigo.dutytracker`** (not `com.dutytracker`, despite the Maven `groupId`). Layout:

```
configuration/    BusinessClock — business timezone Europe/Amsterdam + Clock bean
                  (all LocalDate/LocalTime/LocalDateTime values are implicitly Amsterdam time)
domain/           records + domain exceptions, no Spring, no I/O
usecase/          one UseCase<Request, Response> class per operation, @Service + @Transactional
  request/        hand-written request records
  response/       hand-written response records (returned straight by controllers)
  validator/      one validator per use case; called as the first line of execute()
gateway/          controllers/, postgres/ (JPA adapters), holiday/, calendarfeed/
infrastructure/   Spring config, converters, CORS, app properties
```

The recurring pattern: a use case invokes its validator, loads/creates domain records through a gateway interface, and returns a response record. Mappers are MapStruct, boilerplate is Lombok (`@RequiredArgsConstructor`) — never hand-write what they generate.

JSON is **Jackson 3**: `tools.jackson.databind.*`, with `isString()`/`asString()` on `JsonNode`. A `com.fasterxml.jackson` import is the old major and will not resolve.

`ArchitectureTest` (ArchUnit) enforces three rules that are easy to break:

- `domain` and `usecase` must not depend on `infrastructure`, `gateway.postgres`, or `gateway.controllers`.
- No field `@Autowired` injection anywhere (constructor injection only).
- `ical4j` is only allowed inside `gateway.calendarfeed`.

### Contract-first API

`src/main/resources/openapi/openapi.yaml` is the single source of truth. Controllers implement interfaces generated from it (`*Api`, e.g. `OnCallPeriodController implements OnCallPeriodsApi`), while request/response types are **hand-written use case records** wired in through the plugin's `importMappings`. Schema names in the YAML must match those records.

When changing the API: edit the YAML → add/rename the `importMapping` if needed → `./mvnw generate-sources` → update the controller. Swagger UI serves this static file at `/swagger-ui.html`.

`GET /api/v1/export` is a frozen contract: it emits the whole application state for the desktop app's importer. Temporal and decimal values are pre-formatted strings inside `ExportResponseMapper`, not Jackson-serialised domain types, and every timestamp keeps its sub-minute part when the stored value has one. Every endpoint, not just the export, emits decimals at their stored scale (`15.0000`, never `15.0`); a Jackson 3 `JsonNode` round trip drops that scale unless `JsonNodeFeature.USE_BIG_DECIMAL_FOR_FLOATS` is enabled, which is why the parity fixtures are read and written through one mapper (`fixtures/golden/README.md`).

Flyway migrations live in `src/main/resources/db/migration/`. Never edit an existing `V*` file; append a new one. `ddl-auto` is `validate`, so entity changes without a migration fail at startup.

### Testing

- Unit tests: Mockito, no Spring context, no DB (`usecase/`, gateway adapters).
- Controller tests: `@WebMvcTest` slices (requires `spring-boot-starter-webmvc-test`, already added).
- Testcontainers is used by `gateway/postgres/integration/` (`PaginationTest`, `ExportRoundTripTest`) and by `golden/` (`GoldenOracleTest`). All are guarded by `testsupport/DockerAvailableCondition` and **silently skip** when Docker is not running, so a green local build does not prove they passed. The image and datasource wiring they share live in `testsupport/PostgresTestSupport`.
- `golden/GoldenOracleTest` replays every fixture in `../fixtures/golden/` through the real HTTP API and compares the response field by field. Regenerate with `./mvnw test -Dtest=GoldenOracleTest -Dgolden.update=true`; see `fixtures/golden/README.md`.
- `legacyexport/LegacyExportFixtureTest` reads `../fixtures/legacy-export/`; with `GoldenOracleTest` these are the only tests that leave the module. `backend-ci.yml` is path-filtered on `fixtures/**` as well as `backend/**`, so a fixture-only change still runs both.

---

## Frontend

Run from `frontend/`.

```bash
pnpm install         # postinstall runs `nuxt prepare`; required before typecheck on a fresh clone
pnpm dev             # http://localhost:3000
pnpm build           # static SPA output in .output/public/
pnpm lint
pnpm typecheck
pnpm test            # both vitest projects (watch mode; use `pnpm test --run` for one-shot)
pnpm test:unit       # test/unit/ only
pnpm test:nuxt       # test/nuxt/ only
pnpm test:coverage
```

### Structure and state

Nuxt 4 uses `app/` as the source dir (`app/pages`, `app/components`, `app/composables`, `app/queries`, `app/utils`, `app/types`).

State lives in two layers — follow this instead of calling Colada directly:

- `app/queries/*.ts` — declarative `defineQueryOptions` / mutation definitions with keys from `app/queries/keys.ts` (`QUERY_KEYS`, tree-shaped for invalidation).
- `app/composables/*.ts` — thin wrappers exposing `data` / `pending` / `error` / `refresh` to components.

Components must not call `useQuery` / `useMutation` directly. Full conventions: `frontend/docs/state-management.md`.

### Tests

| Project | Location | Environment |
|---|---|---|
| `unit` | `test/unit/*.{test,spec}.ts` | node |
| `nuxt` | `test/nuxt/*.{test,spec}.ts` | nuxt + happy-dom |

Wrong folder = not picked up by the intended project. Shared helpers are in `test/utils/`: `setupFetchMock` (mocks ofetch's `$fetch`), `withComposable` (mounts a composable with Pinia + Pinia Colada so `useQuery` works outside a component), and `factories.ts`.

### Quirks

- Fully static SPA: `ssr: false`, `prerender` only for `/`, served by nginx with an `index.html` fallback.
- `NUXT_PUBLIC_API_BASE` defaults to `http://localhost:8080` and is read **at build time**. Do not append `/api/v1` — request paths already include it. There is no dev proxy; backend CORS allows `http://localhost:3000`.
- `frontend/tsconfig.json` just delegates to the generated `.nuxt/tsconfig.json`; run `pnpm install` (or `nuxt prepare`) before `pnpm typecheck`.
- Use the pnpm version from `package.json` (`11.6.0`), not npm/yarn. `frontend/Dockerfile` still pins `pnpm@11.1.3` via corepack — update both together.
- Dates/times: use Nuxt UI's `UInputDate` with `@internationalized/date`. `app/app.vue` wraps everything in `UApp :locale="en_gb"`, so inputs render `dd/mm/yyyy` and date+time in a single field with `granularity="minute"`. Do not use `<input type="datetime-local">`.

---

## App (Electron)

Run from `app/`.

```bash
pnpm install         # also fetches the Electron binary; required before typecheck
pnpm dev             # window over app:// with HMR (dev server pinned to :5173)
pnpm build           # out/{main,preload,renderer}; also generates components.d.ts
pnpm lint            # eslint, including the "no Node in the renderer" rule
pnpm arch            # dependency-cruiser layer rules
pnpm typecheck       # tsc for main+preload, vue-tsc for the renderer
pnpm test            # both vitest projects (watch mode; use `pnpm test --run` for one-shot)
```

### Layout and rules

`src/{contract,main,preload,renderer}`; `src/main/platform/` is the only place Electron is imported and `src/main/index.ts` only calls `start()`. `src/main/store/` holds SQLite: `database.ts` is the seam (`prepare`, `run`, `all`, `get`, `exec`, `transaction`), `sqlite.ts` its only implementation, `migrations/` the ported V1 schema and V2 seed applied by a `PRAGMA user_version` runner (one transaction, `.db` copied first), and `repositories/` one per table. Every stored value is `TEXT`: exact decimals at their stored scale, `HH:MM:SS`, `YYYY-MM-DD`, Amsterdam wall-clock `YYYY-MM-DDTHH:MM` — never `REAL`, never `datetime`. `src/main/domain/` is the I/O-free core: `money.ts` (`decimal.js`, HALF_UP at scale 2 and 4, the `UNNECESSARY` exactness assertion, and `new Decimal(String(raw))` for Java's `BigDecimal.valueOf(double)` path), `clock.ts` (the `Clock` port fixed to Europe/Amsterdam, faked with `fixedClock`), `local-date.ts`/`local-time.ts`/`local-date-time.ts` (the stored wall-clock strings, with civil-day arithmetic that never becomes an instant), `standby-hours.ts`, and `errors.ts` (one class per Java exception, each with its `ErrorCode`). Nothing outside `clock.ts` may call `new Date()` or `Date.now()`; ESLint enforces it. `src/main/usecase/` grows one operation per ticket and the five aggregates arrive with #489–#493.

`src/contract/` is what main, preload and renderer all compile against: one entry per operation in `operations.ts` (key = channel name, `namespace:method` = how the preload nests it), the channel list in `names.ts` (so the preload does not ship Zod; a test keeps the two in sync), the `window.dutyTracker` type in `bridge.ts`, and the `{ ok, data } | { ok: false, error }` envelope plus the closed `ErrorCode` union in `result.ts`. `src/main/ipc/` registers exactly those channels: parse input, run the use case, parse output, and turn every throw into an envelope (`AppError` keeps its code, everything else is `INTERNAL` with a fixed message and the real error only in the main-process log). It never imports Electron; `platform/ipc.ts` supplies `ipcMain.handle` behind the registrar interface. The preload builds one frozen method per declared operation and exposes no generic `invoke`.

- `.dependency-cruiser.cjs` enforces five layer rules: domain/usecase may not import store/platform/electron (subpaths like `electron/main` included); only store may import `node:sqlite`; only platform may import `electron`; and contract may import neither Electron nor a Node core module. `pnpm arch` fails on a violation, and `test/main/architecture.test.ts` runs the same config over `test/fixtures/depcruise/` to prove each rule bites.
- The renderer loads over a privileged `app://` scheme, never `file://`, in dev and production alike; the CSP is a header set by the same protocol handler.
- Three tsconfigs: `tsconfig.node.json` (main, preload, contract, node tests), `tsconfig.web.json` (renderer and contract, `types: []`), and `tsconfig.test.json` (`test/renderer`, which needs Node because Vitest is a Node tool). `vite/client` is deliberately not loaded for the renderer — `src/renderer/src/env.d.ts` declares what it needs by hand.
- `import fs` still typechecks in a component: `en_gb` is typed through `Locale`, whose type module re-exports every Nuxt UI component, and those component types import `@nuxt/schema` → Vite → Node. So the enforceable guard lives in `eslint.config.mjs`: `no-restricted-imports` for `node:*`/builtins/`electron`+`electron/*`, and `no-restricted-syntax` for `import(...)` of the same. Do not relax either to fix a lint error.
- `electron.vite.config.mts` passes `ui({ root: __dirname })`: Nuxt UI writes its theme templates to `<root>/node_modules/.nuxt-ui` and Tailwind only scans them from the app root.
- Never add a second Vite dev port: the page origin is `app://bundle`, so the HMR client cannot infer the dev server and both sides are pinned to 5173.

### Tests

| Project | Location | Environment |
|---|---|---|
| `main` | `test/main/**/*.{test,spec}.ts` | node |
| `renderer` | `test/renderer/**/*.{test,spec}.ts` | happy-dom |

`test/fixtures/` holds inputs, not test code: the dependency-cruiser violation tree and the seeded
profile both suites compare against. The store tests under `test/main/store/` open a real `.db` file
in a temporary directory (`temp-store.ts`), because WAL, the pre-migration copy and surviving a
reopen do not exist in `:memory:`.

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

- `master` is protected and the integration branch: every change arrives as a PR with CI green, including one-line fixes — especially one-line fixes made in a hurry. Branch first, then commit.
- `frontend-ci.yml`: `pnpm install` → `pnpm lint`, plus a Sonar job running `pnpm typecheck` → `pnpm build` → `pnpm test:coverage`.
- `backend-ci.yml`: `./mvnw -ntp -T1C verify … sonar` from `backend/` (Temurin 25) — Spotless, ArchUnit, and all tests run there.
- `app-ci.yml`: `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm arch` → `pnpm build` → `pnpm typecheck` → `pnpm test --run`. The build comes before the typecheck because it generates `components.d.ts`.
- Workflows are path-filtered (`frontend/**`, `backend/**`, `app/**`, `fixtures/**`) and pinned to `ubuntu-26.04`; both Sonar jobs skip Dependabot PRs. There is no Sonar project for `app/` yet.
- Commit messages follow Conventional Commits (`feat(backend):`, `fix(frontend):`, `chore(deps):`).
- One pre-commit hook lives in `frontend/.husky/pre-commit`, installed by `pnpm install` through `frontend/scripts/install-hooks.sh`. It runs `lint-staged` (ESLint `--fix` on staged frontend files only), `pnpm typecheck` and `pnpm test --run`, but only when something under `frontend/` is staged; a backend-only or docs-only commit skips the pnpm work entirely. Java formatting is enforced by Spotless in CI, not by the hook; `--no-verify` is the escape hatch.
- The hook checks the staged snapshot, not the working tree: unstaged and untracked work is parked and restored around the checks. The installer points `core.hooksPath` at `frontend/.husky/_`, but leaves a `core.hooksPath` that already points somewhere else alone and prints how to chain the two.
- Review enforces `CODING_STANDARDS.md`: the judgement calls no check can decide (test placement, reading outside a sub-project, what a release document may claim). Mechanical rules live in the linters, not there.

---

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues (`marcelorodrigo/duty-tracker`), driven by the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Five state roles plus two category roles (`bug` / `enhancement`); label strings match the canonical names. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root, plus the binding rules in `doc/`. See `docs/agents/domain.md`.
