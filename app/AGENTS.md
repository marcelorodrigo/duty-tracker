# app (Electron)

The desktop app that replaces the Spring Boot + PostgreSQL stack. `app/README.md` is the long form
and this file is the binding summary for work inside `app/`. Reach the section the work needs:

- porting a calculation → README § *The domain core*, § *The calculations*, § *The golden fixtures*;
- adding an operation → § *The IPC spine*;
- proving something by hand → § *Verifying the app by hand* (it can stall from an agent's shell).

## Commands

Run from `app/`.

```bash
pnpm install         # also fetches the Electron binary; required before typecheck
pnpm dev             # window over app:// with HMR (the dev server is pinned to :5173)
pnpm verify          # the gate: lint → arch → build → typecheck → test:coverage → sonar:report → parity
pnpm test:e2e        # Playwright against the packaged app: needs `pnpm package` and a macOS host
pnpm screenshots     # rewrites the migration guide's images from that bundle (macOS host)
pnpm parity          # Java↔TypeScript decimal probe; skips without a JDK
pnpm icons:tray      # redraws resources/tray/*.png; the script is the icon's source
pnpm package         # electron-builder: dist/DutyTracker-<version>-arm64.zip (macOS host only)
```

`pnpm verify` is the order `app-ci.yml` runs, with the build before the typecheck because the build
generates `components.d.ts`, and the parity probe last because it needs a JDK. Run it before every
commit; the individual scripts remain for a single step while iterating. The test step runs with
coverage because `pnpm verify` also produces the `coverage/lcov.info` and
`coverage/sonar-test-execution.xml` that the SonarCloud scan reads (`sonar-project.properties`);
run `pnpm test` alone for a fast pass.

## Rules

- `src/{contract,main,preload,renderer}`. `src/main/platform/` is the only place Electron is
  imported, and `src/main/index.ts` only calls `start()`.
- `.dependency-cruiser.cjs` enforces five layer rules: domain and usecase may not import
  store/platform/electron (subpaths like `electron/main` included); only store may import
  `node:sqlite`; only platform may import `electron`; contract may import neither Electron nor a
  Node core module. `pnpm arch` fails on a violation and `test/main/architecture.test.ts` proves each
  rule bites.
- Every stored value is `TEXT`: exact decimals at their stored scale, `HH:MM:SS`, `YYYY-MM-DD`,
  Amsterdam wall-clock `YYYY-MM-DDTHH:MM` — never `REAL`, never `datetime`. A row imported from the
  legacy export keeps its sub-minute part (`YYYY-MM-DDTHH:MM:SS.ffffff`), because the export writes
  what the Docker version stored and a re-export has to reproduce it.
- `src/main/domain/` is the I/O-free core (money, clock, temporal values, errors). Only
  `domain/clock.ts` reads the clock; ESLint fails `new Date()` and `Date.now()` anywhere else in
  `src/`. The renderer asks for the time through `clock:now` (`nowQuery`/`useNow`), never itself.
- `src/contract/` is what main, preload and renderer share; it imports neither Electron nor Node.
  `src/main/ipc/` listens on exactly the declared channels, parses input and output, and turns every
  throw into the result envelope. The preload exposes one frozen method per operation and no generic
  `invoke`.
- The renderer loads over a privileged `app://` scheme, never `file://`, in dev and production
  alike; the CSP is a header set by the same protocol handler. Never add a second Vite dev port: the
  page origin is `app://bundle`, so the HMR client cannot infer the dev server.
- Three tsconfigs: `tsconfig.node.json` (main, preload, contract, node tests),
  `tsconfig.web.json` (renderer and contract, `types: []`) and `tsconfig.test.json`
  (`test/renderer`, which needs Node because Vitest is a Node tool). `vite/client` is deliberately
  not loaded for the renderer. Both web configs include `src/renderer/components.d.ts`, which is
  where the plugin generates it (electron-vite's Vite root), not `<app>/components.d.ts`.
- `~/` is the renderer's one source alias, set in `electron.vite.config.mts`, `vitest.config.mts` and
  `tsconfig.web.json`. Do not add a second name for the same root.
- The renderer has no Nuxt auto-imports: Vue's APIs, `vue-router`, the composables and the app's own
  components are imported where they are used (`autoImport: false` in the Nuxt UI plugin). Nuxt UI's
  components are still resolved by that plugin — that is the integration — and a page imports its
  own components explicitly.
- The renderer's data flow is `queries/` → `composables/` → component. A page may call the bridge
  only if it is a `#/debug/*` route rendering raw envelopes on purpose. `api()` is the typed client,
  `call()` in `src/renderer/src/api/index.ts` is the one place the envelope is unwrapped, and an
  `ok: false` becomes an `ApiError`. A failure that names fields — `VALIDATION_FAILED` or a domain refusal carrying
  `details` — goes to the form via `fieldErrors`/`rethrowFieldFailure`; every other failure becomes
  a toast in the mutation
  (`reportFailure`), and a landed write confirms with `reportSuccess`. Pinia Colada owns the caches,
  so a write reconciles its `QUERY_KEYS` entry through `reconcileWrite` (invalidate when it settles,
  reuse the optimistic value while another write is in flight); a paged list that `useInfiniteList`
  owns resets itself instead.
- `import fs` still typechecks in a component: Nuxt UI's `Locale` type drags `@nuxt/schema` → Vite →
  Node into the renderer program. The enforceable guard is `eslint.config.mjs`
  (`no-restricted-imports` and `no-restricted-syntax` for `node:*`, builtins and `electron`). Do not
  relax it to fix a lint error.
- The macOS package is `electron-builder.json`: one `zip` target at `arm64`, ad-hoc signed
  (`identity: "-"`) with hardened runtime **off**, and `build/entitlements.mac.plist` carrying
  `disable-library-validation`. No `.dmg` target: the updater's archive is the zip, and the one-liner
  (`scripts/install.sh`, published as a release asset) installs it into `~/Applications`. The
  artefacts land in `dist/`, which is git-ignored.
- `electron.vite.config.mts` passes `ui({ root: __dirname })`: Nuxt UI writes its theme templates to
  `<root>/node_modules/.nuxt-ui` and Tailwind only scans them from the app root. The same call
  bundles the `i-lucide-*` icons through `icon.clientBundle.scan`, so a component's icon is data in
  the build, never a runtime Iconify request; a new icon collection needs its `@iconify-json/*`
  package installed or the build fails.

## ui-sdk

Before using ui-sdk, follow the ui-sdk skill if it is installed, and read
`node_modules/@ui-sdk/vue/docs/llms.txt`. To build a new component, also search
`node_modules/@ui-sdk/vue/docs/core.md` by heading, and read `rendering.md` next to it.

## Tests

| Project | Location | Environment |
|---|---|---|
| `main` | `test/main/**/*.{test,spec}.ts` | node |
| `renderer` | `test/renderer/**/*.{test,spec}.ts` | happy-dom |

The renderer tests mount with `test/renderer/support/app.ts` (Pinia + Pinia Colada + Nuxt UI), so a
composable that needs the query cache works in a test the way it works in the window. `Router.test.ts`
visits every screen and `envelope.test.ts` covers the envelope's two failure paths. A suite that mounts
`App` answers `setup:status`: the shell's first-run gate reads it before it renders anything, and
`support/mock-bridge.ts` exports `SET_UP` for every suite that is not the wizard's own.

Wrong folder = not picked up by the intended project. `test/fixtures/` holds inputs, not test code.
The store tests under `test/main/store/` open a real `.db` file in a temporary directory
(`temp-store.ts`), because WAL, the pre-migration copy and surviving a reopen do not exist in
`:memory:`.

`test/main/golden/` replays the committed parity fixtures from `../../fixtures/golden/` through the
real store, use cases and operations, so the port's answer is compared with the one the Java build
produced, and `legacy-export.test.ts` imports `../../fixtures/legacy-export/java-1.0.0.json` and
re-exports it for a byte comparison. Three smaller suites read outside `app/` as well:
`test/main/docs/migration-guide.test.ts` reads `docs/migration/docker-to-desktop.md` to keep the
refusals it quotes equal to the messages the domain throws, `test/main/docs/release-notes.test.ts`
reads `docs/releases/v<version>.md` to keep the notes a tag would publish equal to the version in
`package.json` and to keep the install command before the first section, and
`e2e/screenshots/guide.spec.ts` ("`pnpm screenshots`", below) reads that same export and **writes**
the guide's images into `../../docs/migration/images/`.

Each read is legitimate because the artefact outlives this build (`CODING_STANDARDS.md`, "What the
app may read from outside itself"), and `app-ci.yml` is path-filtered on `fixtures/**` and
`docs/**` so a change to either runs this build. The screenshot pass is the exception the standard
cannot cover: it needs a packaged bundle and a macOS host, so it never runs in CI and no filter can
make a fixture change re-run it. Running `pnpm screenshots` is part of editing the guide, which is
what #511's images are.

`e2e/` is Playwright, not Vitest, and it is deliberately outside `pnpm verify`: it drives the bundle
`pnpm package` writes (`dist/mac-arm64/Duty Tracker.app`) on a throwaway `--user-data-dir`, which
needs a macOS host and a completed packaging run. It exists to open a window — the wizard, a period,
an incident and the earnings total — after `verify` has proven everything that does not (#509).
`app-ci.yml`'s `e2e` job and `app-release.yml` both run it after `pnpm package`, so a bundle that
cannot launch or write fails a pull request instead of a user's first run.
