import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  _electron as electron,
  test as base,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { packagedAppBinary, requirePackagedApp } from './packaged-app'

/** `app/`, resolved from this file so the test runs from wherever Playwright was started. */
const appRoot = join(__dirname, '../..')

interface SmokeFixtures {
  /** The launched bundle, for the tests that need to reach the main process directly. */
  app: ElectronApplication
  /** The one window the app opens: the renderer a user sees. */
  page: Page
}

/**
 * The packaged app on a throwaway profile (#509).
 *
 * `--user-data-dir` moves `app.getPath('userData')`, so the store this launch creates is inside
 * `$TMP` and the account's own profile is never opened. The directory is removed even when a step
 * fails, which is what makes a second run start from the wizard again rather than from the previous
 * run's database.
 */
export const test = base.extend<SmokeFixtures>({
  // eslint-disable-next-line no-empty-pattern -- Playwright fixtures destructure their dependencies.
  app: async ({}, use) => {
    const userDataDir = await mkdtemp(join(tmpdir(), 'duty-tracker-e2e-'))
    const app = await electron.launch({
      executablePath: requirePackagedApp(packagedAppBinary(appRoot)),
      args: [`--user-data-dir=${userDataDir}`],
      cwd: appRoot
    })

    try {
      await use(app)
    } finally {
      await app.close().catch(() => {
        // A window the test already closed has nothing left to quit.
      })
      await rm(userDataDir, { recursive: true, force: true })
    }
  },
  page: async ({ app }, use) => {
    await use(await app.firstWindow())
  }
})

export { expect } from '@playwright/test'
