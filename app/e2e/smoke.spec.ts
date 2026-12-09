import { fillDateField } from './support/date-field'
import { expect, test } from './support/fixtures'

/**
 * The release smoke test (#509): one pass through the way a user arrives at a figure.
 *
 * It runs against the bundle `pnpm package` wrote, on a throwaway user-data directory, and does what
 * a first run does — the wizard, a period, an incident, the earnings screen — then reads the grand
 * total. The figures are deterministic: 1 January 2024 is a Monday, the profile the wizard writes
 * keeps the seed's Mon–Fri 09:00–17:00 window and 0.06700 standby percentage, and the incident is
 * one weekday hour at 35%.
 *
 * Expected total, from the seed and the rate the wizard writes:
 * - standby: 12h × €100.00 × 160 × 0.06700 ÷ 100 = €128.64
 * - incident: 1h × €100.00 × 100% (overtime base) + 1h × €100.00 × 35% = €135.00
 * - grand total: €263.64
 *
 * The total is the assertion; the screens before it are the smoke. A renderer that cannot write the
 * profile, a migration that fails on first launch, or an operation whose payload cannot cross IPC
 * fails here before a release is published.
 */
test('a packaged app takes a first run from the wizard to a period total', async ({ page }) => {
  await test.step('the first run starts at the wizard', async () => {
    await expect(page.getByRole('heading', { name: 'Welcome to Duty Tracker' })).toBeVisible()
  })

  await test.step('the wizard writes the profile and records the setup', async () => {
    await page.getByTestId('choose-fresh').click()
    await page.getByTestId('hourly-rate').fill('100.00')
    await page.getByTestId('save-fresh').click()

    // The home screen, not the wizard: the record landed and the shell replaced the first run.
    await expect(page.getByRole('button', { name: 'New on-call' })).toBeVisible()
    await expect(page.getByText('No on-call period yet')).toBeVisible()
  })

  await test.step('a period is created in the period sheet', async () => {
    await page.getByRole('button', { name: 'New on-call' }).click()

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

    await page.getByRole('button', { name: 'Create period' }).click()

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

    // The row is a designed display row (#610); its name cell carries the row's test id.
    const row = page.locator('.app-data-display tbody tr', { hasText: 'Database failover' })

    await expect(row).toContainText('Database failover')
    await expect(row).toContainText('1h overtime + 1h 35% allowance')
  })

  await test.step('the earnings screen answers the expected total', async () => {
    // The two destinations are one segment control now (#610), not links in a header.
    await page.locator('.app-segments [data-slot="segmented-control-item"]', { hasText: 'Earnings' }).click()

    await expect(page).toHaveURL(/#\/oncall\/\d+\/earnings$/)
    await expect(page.getByTestId('grand-total')).toContainText('€263.64')
  })
})
