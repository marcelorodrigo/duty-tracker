import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import ReportPage from '~/pages/ReportPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HOLIDAYS, INCIDENT, PERIOD, REPORT } from './support/data'
import { failure, installMockBridge, recording, success } from './support/mock-bridge'

/**
 * The MyHR report screen (#502): one period's day entries grouped by rate type, the grouped overtime
 * lines, the holidays the calculation priced, and the copy that puts the whole sheet on the
 * clipboard.
 *
 * The copy goes through `clipboard:write` rather than `navigator.clipboard`: the renderer holds no
 * permission (every one is denied) and cannot import Electron, so the main process writes it.
 */
async function mountReport(path = `/oncall/${PERIOD.id}/report`) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(ReportPage, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return wrapper
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ReportPage', () => {
  it('shows the period, the holidays it priced and the day entries grouped by rate type', async () => {
    installMockBridge({ 'onCallPeriods:getReport': () => success(REPORT) })

    const wrapper = await mountReport()

    expect(wrapper.find('h1').text()).toBe('On-call Period Report')
    expect(wrapper.text()).toContain('05 Jan 2026 14:00 → 12 Jan 2026 14:00')
    expect(wrapper.text()).toContain('Incidents: 1')

    // The holidays the calculation used, not a count: a reader checks the day's rate against them.
    for (const holiday of HOLIDAYS) {
      expect(wrapper.text()).toContain(holiday.name)
    }

    const mondayToSaturday = wrapper.get('[data-test="standby-WEEKDAY_SATURDAY"]')
    const sundayHoliday = wrapper.get('[data-test="standby-SUNDAY_HOLIDAY"]')

    // A day's rate type decides which MyHR option prices it, so the two groups split on it.
    expect(mondayToSaturday.text()).toContain('05 Jan 2026')
    expect(mondayToSaturday.text()).toContain('07 Jan 2026')
    expect(mondayToSaturday.text()).not.toContain('06 Jan 2026')
    expect(sundayHoliday.text()).toContain('06 Jan 2026')
    expect(sundayHoliday.text()).toContain('Holiday')
    expect(sundayHoliday.text()).not.toContain('05 Jan 2026')
  })

  it('keeps the hours at the calculation’s scale and marks the capped day', async () => {
    installMockBridge({ 'onCallPeriods:getReport': () => success(REPORT) })

    const wrapper = await mountReport()
    const mondayToSaturday = wrapper.get('[data-test="standby-WEEKDAY_SATURDAY"]')

    expect(mondayToSaturday.text()).toContain('7.0000')
    expect(mondayToSaturday.text()).toContain('15.0000')
    expect(wrapper.get('[data-test="standby-SUNDAY_HOLIDAY"]').text()).toContain('24.0000')
    expect(mondayToSaturday.text()).toContain('Capped at 15h')
  })

  it('shows the grouped overtime lines as the MyHR entries they are', async () => {
    installMockBridge({ 'onCallPeriods:getReport': () => success(REPORT) })

    const wrapper = await mountReport()
    const overtime = wrapper.get('[data-test="overtime-lines"]')

    expect(overtime.text()).toContain('07 Jan 2026')
    expect(overtime.text()).toContain('NL Overtime Hours')
    expect(overtime.text()).toContain('Overtime hours')
    expect(overtime.text()).toContain('50% allowance')
    expect(overtime.text()).toContain('2.0000')
    // The line names the incidents it summed, which is what "grouped" answers.
    expect(overtime.text()).toContain(`#${INCIDENT.id}`)
  })

  it('says a period has no overtime rather than showing an empty table', async () => {
    installMockBridge({
      'onCallPeriods:getReport': () => success({ ...REPORT, overtimeLines: [] })
    })

    const wrapper = await mountReport()

    expect(wrapper.get('[data-test="no-overtime"]').text()).toContain('No overtime entries.')
    expect(wrapper.find('[data-test="overtime-lines"]').exists()).toBe(false)
  })

  it('copies the MyHR sheet through the clipboard operation', async () => {
    const write = recording(success(undefined))

    installMockBridge({
      'onCallPeriods:getReport': () => success(REPORT),
      'clipboard:write': write
    })

    const wrapper = await mountReport()

    await wrapper.get('[data-test="copy-report"]').trigger('click')
    await flushPromises()

    expect(write).toHaveBeenCalledTimes(1)

    const [{ text }] = write.mock.calls[0] as [{ text: string }]

    // One tab-separated line per entry, in the plan/option/date/hours order the HR guide walks
    // through: the sheet is pasted into a form whose fields are those four.
    expect(text.split('\n')).toContain(
      'NL Allowances - Standby allowance\tMonday–Saturday\t05/01/2026\t7.0000'
    )
    expect(text.split('\n')).toContain(
      'NL Allowances - Standby allowance\tSunday/Holiday\t06/01/2026\t24.0000'
    )
    expect(text.split('\n')).toContain('NL Overtime Hours\t50% allowance\t07/01/2026\t2.0000')
    expect(text).toContain('Plan\tOption\tDate\tHours')
  })

  it('shows the envelope message when the report is refused', async () => {
    installMockBridge({
      'onCallPeriods:getReport': () => failure('PROFILE_MISSING', 'EngineerProfile not found')
    })

    const wrapper = await mountReport()

    expect(wrapper.text()).toContain('EngineerProfile not found')
    expect(wrapper.find('[data-test="standby-WEEKDAY_SATURDAY"]').exists()).toBe(false)
    // Nothing to copy when there is no report.
    expect(wrapper.find('[data-test="copy-report"]').exists()).toBe(false)
  })

  it('asks for the report of the period in the route', async () => {
    const report = recording(success(REPORT))

    installMockBridge({ 'onCallPeriods:getReport': report })

    await mountReport('/oncall/42/report')

    expect(report).toHaveBeenCalledWith({ id: 42 })
  })
})
