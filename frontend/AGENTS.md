# frontend (Nuxt SPA)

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

## Structure and state

Nuxt 4 uses `app/` as the source dir (`app/pages`, `app/components`, `app/composables`, `app/queries`, `app/utils`, `app/types`).

State lives in two layers — follow this instead of calling Colada directly:

- `app/queries/*.ts` — declarative `defineQueryOptions` / mutation definitions with keys from `app/queries/keys.ts` (`QUERY_KEYS`, tree-shaped for invalidation).
- `app/composables/*.ts` — thin wrappers exposing `data` / `pending` / `error` / `refresh` to components.

Components must not call `useQuery` / `useMutation` directly. Full conventions: `frontend/docs/state-management.md`.

## Tests

| Project | Location | Environment |
|---|---|---|
| `unit` | `test/unit/*.{test,spec}.ts` | node |
| `nuxt` | `test/nuxt/*.{test,spec}.ts` | nuxt + happy-dom |

Wrong folder = not picked up by the intended project. Shared helpers are in `test/utils/`: `setupFetchMock` (mocks ofetch's `$fetch`), `withComposable` (mounts a composable with Pinia + Pinia Colada so `useQuery` works outside a component), and `factories.ts`.

## Quirks

- Fully static SPA: `ssr: false`, `prerender` only for `/`, served by nginx with an `index.html` fallback.
- `NUXT_PUBLIC_API_BASE` defaults to `http://localhost:8080` and is read **at build time**. Do not append `/api/v1` — request paths already include it. There is no dev proxy; backend CORS allows `http://localhost:3000`.
- `frontend/tsconfig.json` just delegates to the generated `.nuxt/tsconfig.json`; run `pnpm install` (or `nuxt prepare`) before `pnpm typecheck`.
- Use the pnpm version from `package.json` (`11.6.0`), not npm/yarn. `frontend/Dockerfile` still pins `pnpm@11.1.3` via corepack — update both together.
- Dates/times: use Nuxt UI's `UInputDate` with `@internationalized/date`. `app/app.vue` wraps everything in `UApp :locale="en_gb"`, so inputs render `dd/mm/yyyy` and date+time in a single field with `granularity="minute"`. Do not use `<input type="datetime-local">`.
