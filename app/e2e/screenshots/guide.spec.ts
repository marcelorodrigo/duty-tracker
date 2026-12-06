import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from '../support/fixtures'

/**
 * The screenshots the migration guide shows (#511), regenerated with `pnpm package && pnpm
 * screenshots`.
 *
 * They are taken from the packaged bundle on a throwaway user-data directory, and the import is a
 * real one: the content is `fixtures/legacy-export/java-1.0.0.json`, the same export the parity suite
 * and the byte comparison use. A screenshot pass that stubbed the store would document a screen that
 * cannot occur, so nothing here is mocked — the counts in `import-result.png` are the counts the
 * golden export carries.
 */

const APP_ROOT = join(__dirname, '../..')
const IMAGES = join(APP_ROOT, '../docs/migration/images')
const FIXTURE = join(APP_ROOT, '../fixtures/legacy-export/java-1.0.0.json')

/**
 * The fixture under the name the guide tells a reader their file has.
 *
 * The panel prints the chosen file's name, so importing the fixture directly would put
 * `java-1.0.0.json` in an image whose caption tells the reader to pick `duty-tracker-export.json` —
 * the one detail of a screenshot that is checked against the text beside it.
 */
async function exportNamedAsTheGuideDoes(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'duty-tracker-screenshots-'))
  const file = join(directory, 'duty-tracker-export.json')

  await writeFile(file, await readFile(FIXTURE))

  return file
}

/**
 * Takes one image for the guide.
 *
 * `animations: 'disabled'` is what makes the tabbed screens usable: the settings tabs animate their
 * colour over ~150ms, and a frame taken inside that window shows the old tab still highlighted beside
 * the new one. Playwright fast-forwards every transition to its end state first, so the image is the
 * screen at rest rather than mid-fade.
 */
async function capture(page: Page, file: string, fullPage = false): Promise<void> {
  await page.screenshot({ path: join(IMAGES, file), fullPage, animations: 'disabled' })
}

test('records the wizard and the import for the migration guide', async ({ page }) => {
  await mkdir(IMAGES, { recursive: true })

  await test.step('the wizard offers the two paths', async () => {
    await expect(page.getByRole('heading', { name: 'Welcome to Duty Tracker' })).toBeVisible()
    await capture(page, 'import-wizard.png')
  })

  await test.step('the import step names the file and links the guide', async () => {
    await page.getByTestId('choose-import').click()
    await expect(page.getByTestId('migration-guide')).toBeVisible()

    // The OS chooser a person sees is native and cannot be screenshotted from here; the panel's own
    // state after picking is what the guide has to describe, so the step is captured with the file
    // chosen and the Import button live.
    await page.getByTestId('file').setInputFiles(await exportNamedAsTheGuideDoes())
    await expect(page.getByTestId('file-name')).toContainText('duty-tracker-export.json')
    await expect(page.getByTestId('import')).toBeEnabled()

    await capture(page, 'import-step.png')
  })

  await test.step('the import reports what arrived and what to review', async () => {
    await page.getByTestId('import').click()
    await expect(page.getByTestId('counts')).toBeVisible()

    // Taller than the window: the counts and the holidays-to-review table are one screen in the
    // guide, so the whole page is captured.
    await capture(page, 'import-result.png', true)
  })

  await test.step('the app opens on the imported history', async () => {
    await page.getByTestId('finish-import').click()

    // Wait for the history, not for the shell: "New on-call" is in the header and is there before the
    // periods are, so an assertion on it would let the capture catch the loading spinner. *Past
    // periods* renders only once the query has answered with at least one ended period, which also
    // makes this the one image whose content depends on the clock — the fixture's dates are fixed.
    await expect(page.getByRole('heading', { name: 'Past periods' })).toBeVisible()

    await capture(page, 'import-home.png')
  })

  await test.step('the import stays reachable from Settings', async () => {
    await page.getByRole('link', { name: 'Settings' }).click()
    await page.getByRole('link', { name: 'Data' }).click()
    await expect(page.getByRole('heading', { name: 'Import from the Docker version' })).toBeVisible()
    // The screenshot is of a tabbed screen, so the tab state is part of what it documents.
    await expect(page.locator('nav[aria-label="Settings"] a').last()).toHaveClass(/router-link-active/)

    await capture(page, 'settings-data.png', true)
  })
})
