import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import EarningsPage from '~/pages/EarningsPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { EARNINGS, INCIDENT, PERIOD } from './support/data'
import { failure, installMockBridge, recording, success } from './support/mock-bridge'

/**
 * The earnings screen (#502): the money view of one on-call period, read through
 * `onCallPeriods:getEarnings`. The screen adds no figure of its own — the subtotals the Nuxt screen
 * summed in floats are not part of the answer — so what it prints is the operation's lines and the
 * grand total the domain rounded.
 */
async function mountEarnings(path = `/oncall/${PERIOD.id}/earnings`) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(EarningsPage, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return wrapper
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('EarningsPage', () => {
  it('shows the standby lines, the incident lines and the grand total', async () => {
    installMockBridge({ 'onCallPeriods:getEarnings': () => success(EARNINGS) })

    const wrapper = await mountEarnings()
    const standby = wrapper.get('[data-test="standby-lines"]')

    expect(wrapper.find('h1').text()).toBe('My Earnings')
    expect(wrapper.text()).toContain('05 Jan 2026 14:00 → 12 Jan 2026 14:00')
    // Hours at the calculation's scale, money at two decimals, the day and its MyHR compensation.
    expect(wrapper.get('[data-test="standby-2026-01-05"]').text()).toContain('Monday')
    expect(wrapper.get('[data-test="standby-2026-01-05"]').text()).toContain(
      'On-call Monday–Saturday'
    )
    expect(wrapper.get('[data-test="standby-2026-01-05"]').text()).toContain('7.0000')
    expect(wrapper.get('[data-test="standby-2026-01-05"]').text()).toContain('€15.68')
    expect(standby.text()).toContain('On-call Sunday / Holiday')
    expect(standby.text()).toContain('24.0000')

    const incident = wrapper.get(`[data-test="incident-${INCIDENT.id}"]`)

    expect(incident.text()).toContain(INCIDENT.name)
    expect(incident.text()).toContain('2h overtime + 2h 50% allowance')
    expect(incident.text()).toContain('€20.00')

    expect(wrapper.get('[data-test="grand-total"]').text()).toContain('€93.28')
  })

  it('marks a capped day, because its hours are the cap and not the day it held', async () => {
    installMockBridge({ 'onCallPeriods:getEarnings': () => success(EARNINGS) })

    const wrapper = await mountEarnings()

    expect(wrapper.get('[data-test="standby-2026-01-07"]').text()).toContain('Capped at 15h')
    expect(wrapper.get('[data-test="standby-2026-01-05"]').text()).not.toContain('Capped at 15h')
  })

  it('says a period has no incidents rather than showing an empty table', async () => {
    installMockBridge({
      'onCallPeriods:getEarnings': () => success({ ...EARNINGS, incidentLines: [] })
    })

    const wrapper = await mountEarnings()

    expect(wrapper.get('[data-test="no-incidents"]').text()).toContain('No incident entries.')
    expect(wrapper.find('[data-test="incident-lines"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="grand-total"]').text()).toContain('€93.28')
  })

  it('shows the envelope message when the calculation is refused', async () => {
    installMockBridge({
      'onCallPeriods:getEarnings': () =>
        failure('PROFILE_MISSING', 'No engineer profile found to delete')
    })

    const wrapper = await mountEarnings()

    expect(wrapper.text()).toContain('No engineer profile found to delete')
    expect(wrapper.find('[data-test="standby-lines"]').exists()).toBe(false)
  })

  it('asks for the earnings of the period in the route', async () => {
    const earnings = recording(success(EARNINGS))

    installMockBridge({ 'onCallPeriods:getEarnings': earnings })

    await mountEarnings('/oncall/42/earnings')

    expect(earnings).toHaveBeenCalledWith({ id: 42 })
  })
})
