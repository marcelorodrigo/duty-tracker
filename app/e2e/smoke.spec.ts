import type { Locator } from '@playwright/test'
import { fillDateField } from './support/date-field'
import { expect, test } from './support/fixtures'

/**
 * The compiled window's smoke test (#509), rewritten once against the design contract (#616): one
 * pass through the way a user arrives at a figure, and then the walk that hands it to MyHR.
 *
 * It runs against the bundle `pnpm package` wrote, on a throwaway user-data directory, and does what
 * a first run does — the wizard, the period sheet, a period, an incident, the `Earnings` segment and
 * one step of the report's walk. The figures are deterministic: 1 January 2024 is a Monday, the
 * profile the wizard writes keeps the seed's Mon–Fri 09:00–17:00 window and 0.06700 standby
 * percentage, and the incident is one weekday hour at 35%.
 *
 * Expected total, from the seed and the rate the wizard writes:
 * - standby: 12h × €100.00 × 160 × 0.06700 ÷ 100 = €128.64
 * - incident: 1h × €100.00 × 100% (overtime base) + 1h × €100.00 × 35% = €135.00
 * - grand total: €263.64
 *
 * The walk reads that answer in the form's order: the one standby day, then the overtime base line
 * and its allowance line, three entries in all. The second entry is the base line, `1` hour.
 *
 * Two steps exist because happy-dom cannot prove them. The renderer suite mounts a sheet against a
 * stub of the native Popover API, so only a real Chromium shows that `showPopover()` put the sheet
 * in the top layer and that `Escape` closed it; and the walk is a real navigation between entries,
 * not a rendered assertion. The rest is smoke: a renderer that cannot write the profile, a migration
 * that fails on first launch, or an operation whose payload cannot cross IPC fails here before a
 * release is published. The wizard's own selectors are untouched (#504 owns its words and fields).
 */

/** Whether the browser has the element in the top layer: true only while `showPopover()` holds. */
function isInTopLayer(sheet: Locator): Promise<boolean> {
  return sheet.evaluate((element) => element.matches(':popover-open'))
}

test('a packaged app takes a first run from the wizard to the walk', async ({ page }) => {
  await test.step('the first run starts at the wizard', async () => {
    await expect(page.getByRole('heading', { name: 'Welcome to Duty Tracker' })).toBeVisible()
  })

  await test.step('the wizard writes the profile and records the setup', async () => {
    await page.getByTestId('choose-fresh').click()
    await page.getByTestId('hourly-rate').fill('100.00')
    await page.getByTestId('save-fresh').click()

    // The home screen, not the wizard: the record landed and the shell replaced the first run.
    await expect(page.getByRole('button', { name: 'New period' })).toBeVisible()
    await expect(page.getByText('No on-call period yet')).toBeVisible()
  })

  await test.step('the period sheet opens in the top layer and Escape closes it', async () => {
    await page.getByRole('button', { name: 'New period' }).click()

    // The sheet's own element: `AppDialog` renders it as a manual popover, so the native Popover
    // API's top layer, not a z-index, is what puts it over the window.
    const sheet = page.locator('.app-dialog')

    await expect(sheet).toBeVisible()
    await expect(sheet).toHaveAttribute('popover', 'manual')
    await expect.poll(() => isInTopLayer(sheet)).toBe(true)

    await page.keyboard.press('Escape')

    await expect(sheet).toBeHidden()
    await expect(page.locator('.app-dialog:popover-open')).toHaveCount(0)
  })

  await test.step('a period is created in the period sheet', async () => {
    await page.getByRole('button', { name: 'New period' }).click()

    await fillDateField(page, page.getByTestId('period-start'), {
      day: '01',
      month: '01',
      year: '2024',
      hour: '08',
      minute: '00'
    })
    await fillDateField(page, page.getByTestId('period-end'), {
      day: '01',
      month: '01',
      year: '2024',
      hour: '20',
      minute: '00'
    })

    await page.getByTestId('period-save').click()

    await expect(page).toHaveURL(/#\/oncall\/\d+$/)
    await expect(page.getByText('1 Jan 2024 08:00 → 1 Jan 2024 20:00')).toBeVisible()
  })

  await test.step('an incident is logged in that period', async () => {
    await page.getByTestId('log-incident').click()
    await page.getByTestId('incident-name').fill('Database failover')

    await fillDateField(page, page.getByTestId('incident-start'), {
      day: '01',
      month: '01',
      year: '2024',
      hour: '19',
      minute: '00'
    })
    await fillDateField(page, page.getByTestId('incident-end'), {
      day: '01',
      month: '01',
      year: '2024',
      hour: '20',
      minute: '00'
    })

    await page.getByTestId('incident-save').click()

    // The row is a designed display row; its name cell carries the incident's own words.
    const row = page.locator('.app-data-display tbody tr', { hasText: 'Database failover' })

    await expect(row).toContainText('Database failover')
    await expect(row).toContainText('1h overtime + 1h 35% allowance')
  })

  await test.step('the Earnings segment answers the expected total', async () => {
    // The workspace's segments are a radio group, not links in a header.
    await page.getByRole('radio', { name: 'Earnings' }).click()

    await expect(page).toHaveURL(/#\/oncall\/\d+\/earnings$/)
    await expect(page.getByTestId('grand-total')).toContainText('€263.64')
  })

  await test.step('the Report segment opens the walk and one step moves to the next entry', async () => {
    await page.getByRole('radio', { name: 'Report' }).click()

    await expect(page).toHaveURL(/#\/oncall\/\d+\/report$/)

    await page.getByTestId('enter-in-myhr').click()

    const walk = page.getByTestId('report-walk')

    await expect(walk).toBeVisible()

    // Entry 1 is the one standby day; the walk reads the answer the segment already holds.
    await expect(page.getByTestId('walk-count')).toHaveText('Entry 1 of 3')
    await expect(page.getByTestId('walk-plan')).toHaveText('NL Allowances - Standby allowance')
    await expect(page.getByTestId('walk-option')).toHaveText('Monday-Saturday')
    await expect(page.getByTestId('walk-date')).toHaveText('1 Jan 2024')
    await expect(page.getByTestId('walk-hours')).toHaveText('12')

    // One step: `Next` advances the walk to the overtime base line.
    await page.getByTestId('walk-next').click()

    await expect(page.getByTestId('walk-count')).toHaveText('Entry 2 of 3')
    await expect(page.getByTestId('walk-plan')).toHaveText('NL Overtime Hours')
    await expect(page.getByTestId('walk-option')).toHaveText('Overtime hours')
    await expect(page.getByTestId('walk-date')).toHaveText('1 Jan 2024')
    await expect(page.getByTestId('walk-hours')).toHaveText('1')

    // The walk is a sheet too, so it closes the same native way.
    await page.keyboard.press('Escape')

    await expect(walk).toBeHidden()
    await expect(page.locator('.app-dialog:popover-open')).toHaveCount(0)
  })
})
