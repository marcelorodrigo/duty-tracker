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
pnpm parity          # Java↔TypeScript decimal probe; skips without a JDK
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
  `src/`.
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
  not loaded for the renderer.
- `import fs` still typechecks in a component: Nuxt UI's `Locale` type drags `@nuxt/schema` → Vite →
  Node into the renderer program. The enforceable guard is `eslint.config.mjs`
  (`no-restricted-imports` and `no-restricted-syntax` for `node:*`, builtins and `electron`). Do not
  relax it to fix a lint error.
- `electron.vite.config.mts` passes `ui({ root: __dirname })`: Nuxt UI writes its theme templates to
  `<root>/node_modules/.nuxt-ui` and Tailwind only scans them from the app root.

## Tests

| Project | Location | Environment |
|---|---|---|
| `main` | `test/main/**/*.{test,spec}.ts` | node |
| `renderer` | `test/renderer/**/*.{test,spec}.ts` | happy-dom |

Wrong folder = not picked up by the intended project. `test/fixtures/` holds inputs, not test code.
The store tests under `test/main/store/` open a real `.db` file in a temporary directory
(`temp-store.ts`), because WAL, the pre-migration copy and surviving a reopen do not exist in
`:memory:`.

`test/main/golden/` is the one suite that reads outside `app/`: it replays the committed parity
fixtures from `../../fixtures/golden/` through the real store, use cases and operations, so the
port's answer is compared with the one the Java build produced, and
`legacy-export.test.ts` imports `../../fixtures/legacy-export/java-1.0.0.json` and re-exports it for
a byte comparison. The read is legitimate because the fixtures outlive the Java tree
(`CODING_STANDARDS.md`, "What a sub-project may read from outside itself"), and `app-ci.yml` is
path-filtered on `fixtures/**` so a fixture change runs this suite.
