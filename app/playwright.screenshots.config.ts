import { defineConfig } from '@playwright/test'

/**
 * The migration guide's screenshots (#511), kept apart from the smoke test on purpose.
 *
 * `e2e/smoke.spec.ts` proves something and writes nothing; this pass writes PNGs into
 * `../docs/migration/images/`, so it runs when a person asks for it (`pnpm screenshots`) and never as
 * a side effect of `pnpm test:e2e` or of CI. It drives the same packaged bundle the smoke test does,
 * for the same reason: a screenshot of the dev server would document a build no user has.
 */
export default defineConfig({
  testDir: './e2e/screenshots',
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    testIdAttribute: 'data-test'
  }
})
