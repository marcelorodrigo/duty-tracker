import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { Earnings, OnCallDayEntries } from '../../src/contract/earnings'
import type { OperationName } from '../../src/contract/operations'
import EarningsDebugPage from '@/pages/EarningsDebugPage.vue'
import { installOperationsBridge } from './support/bridge'

const DAY_ENTRIES: OnCallDayEntries = {
  periodId: 1,
  entries: [
    {
      date: '2025-12-01',
      dayLabel: 'Monday',
      hours: '7.0000',
      rateType: 'WEEKDAY_SATURDAY',
      capped: false
    },
    {
      date: '2025-12-02',
      dayLabel: 'Tuesday',
      hours: '15.0000',
      rateType: 'WEEKDAY_SATURDAY',
      capped: true
    }
  ]
}

const EARNINGS: Earnings = {
  periodId: 1,
  periodStart: '2025-12-01T14:00:00',
  periodEnd: '2025-12-08T14:00:00',
  standbyLines: [
    {
      date: '2025-12-01',
      dayLabel: 'Monday',
      compensationLabel: 'On-call Monday–Saturday',
      hours: '7.0000',
      amount: '7.50',
      capped: false
    }
  ],
  incidentLines: [
    {
      incidentId: 1,
      incidentName: 'INC-1981 Users cannot order picanha',
      hoursSummary: '2h overtime + 2h 50% allowance',
      subtotal: '30.00'
    }
  ],
  grandTotal: '37.50'
}

interface Call {
  readonly channel: OperationName
  readonly payload: unknown
}

async function mountPage(): Promise<{ calls: Call[]; wrapper: Awaited<ReturnType<typeof mount>> }> {
  const calls: Call[] = []

  installOperationsBridge(async (channel, payload) => {
    calls.push({ channel, payload })

    return channel === 'onCallPeriods:calculate'
      ? { ok: true, data: DAY_ENTRIES }
      : { ok: true, data: EARNINGS }
  })

  const wrapper = mount(EarningsDebugPage, { global: { plugins: [ui] } })

  await flushPromises()

  return { calls, wrapper }
}

function button(wrapper: Awaited<ReturnType<typeof mount>>, label: string) {
  return wrapper.findAll('button').find((candidate) => candidate.text() === label)
}

describe('EarningsDebugPage', () => {
  it('reads the day entries and the earnings of the period on mount', async () => {
    const { calls, wrapper } = await mountPage()

    expect(calls).toEqual([
      { channel: 'onCallPeriods:calculate', payload: { id: 1 } },
      { channel: 'onCallPeriods:getEarnings', payload: { id: 1 } }
    ])
    expect(wrapper.get('[data-test="day-2025-12-02"]').text()).toContain('capped')
    expect(wrapper.get('[data-test="standby-2025-12-01"]').text()).toContain('7.50')
    expect(wrapper.get('[data-test="incident-1"]').text()).toContain('2h overtime + 2h 50% allowance')
    expect(wrapper.get('[data-test="grand-total"]').text()).toContain('37.50')
  })

  it('drives both operations again for the period id in the form', async () => {
    const { calls, wrapper } = await mountPage()

    await wrapper.get('#on-call-period-id').setValue('7')
    await button(wrapper, 'Calculate day entries')?.trigger('click')
    await button(wrapper, 'Earnings')?.trigger('click')
    await flushPromises()

    expect(calls.slice(2)).toEqual([
      { channel: 'onCallPeriods:calculate', payload: { id: 7 } },
      { channel: 'onCallPeriods:getEarnings', payload: { id: 7 } }
    ])
  })

  it('clears the previous period’s numbers when a read is refused', async () => {
    let refuse = false
    const calls: Call[] = []

    installOperationsBridge(async (channel, payload) => {
      calls.push({ channel, payload })

      if (refuse) {
        return {
          ok: false,
          error: { code: 'ON_CALL_PERIOD_MISSING', message: 'On-call period not found: 7' }
        }
      }

      return channel === 'onCallPeriods:calculate'
        ? { ok: true, data: DAY_ENTRIES }
        : { ok: true, data: EARNINGS }
    })

    const wrapper = mount(EarningsDebugPage, { global: { plugins: [ui] } })

    await flushPromises()

    expect(wrapper.find('[data-test="day-entries"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="standby-lines"]').exists()).toBe(true)

    await wrapper.get('#on-call-period-id').setValue('7')
    refuse = true

    await button(wrapper, 'Earnings')?.trigger('click')
    await flushPromises()

    // Only the earnings half is cleared; the day entries still belong to the id that answered them.
    expect(wrapper.find('[data-test="standby-lines"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="day-entries"]').exists()).toBe(true)

    await button(wrapper, 'Calculate day entries')?.trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="day-entries"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="answer"]').text()).toContain('ON_CALL_PERIOD_MISSING')
    expect(calls.slice(-2)).toEqual([
      { channel: 'onCallPeriods:getEarnings', payload: { id: 7 } },
      { channel: 'onCallPeriods:calculate', payload: { id: 7 } }
    ])
  })

  it('shows a refused read’s envelope instead of a table', async () => {
    installOperationsBridge(async () => ({
      ok: false,
      error: { code: 'ON_CALL_PERIOD_MISSING', message: 'On-call period not found: 42' }
    }))

    const wrapper = mount(EarningsDebugPage, { global: { plugins: [ui] } })

    await flushPromises()

    expect(wrapper.text()).toContain('On-call period not found: 42')
    expect(wrapper.find('[data-test="day-entries"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="standby-lines"]').exists()).toBe(false)
  })
})
