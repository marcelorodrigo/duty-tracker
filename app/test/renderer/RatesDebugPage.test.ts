import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CompensationRate } from '../../src/contract/compensation-rate'
import type { OperationName } from '../../src/contract/operations'
import RatesDebugPage from '~/pages/RatesDebugPage.vue'
import { installOperationsBridge } from './support/bridge'

const BASE: CompensationRate = {
  id: 1,
  rateCategory: 'ONCALL_WEEKDAY_SATURDAY',
  overtimeDayType: null,
  label: 'On-call Monday–Saturday',
  timeFrom: null,
  timeTo: null,
  percentage: '0.0000'
}

const SLOT: CompensationRate = {
  id: 4,
  rateCategory: 'OVERTIME_ALLOWANCE',
  overtimeDayType: 'WEEKDAY',
  label: 'Weekday 00:00-01:00',
  timeFrom: '00:00',
  timeTo: '01:00',
  percentage: '50.0000'
}

const PAGE = {
  content: [BASE, SLOT],
  page: 0,
  size: 100,
  totalElements: 75,
  totalPages: 1
}

interface Call {
  readonly channel: OperationName
  readonly payload: unknown
}

/** Mounts the page with a bridge that records what the page asked for and answers each operation. */
async function mountPage(): Promise<{ calls: Call[]; wrapper: Awaited<ReturnType<typeof mount>> }> {
  const calls: Call[] = []

  installOperationsBridge(async (channel, payload) => {
    calls.push({ channel, payload })

    switch (channel) {
      case 'compensationRates:list':
        return { ok: true, data: PAGE }
      case 'compensationRates:delete':
        // The delete declares no output, so its envelope carries no data.
        return { ok: true, data: undefined }
      default:
        return { ok: true, data: SLOT }
    }
  })

  const wrapper = mount(RatesDebugPage, { global: { plugins: [ui] } })

  await flushPromises()

  return { calls, wrapper }
}

function button(wrapper: Awaited<ReturnType<typeof mount>>, label: string) {
  return wrapper.findAll('button').find((candidate) => candidate.text() === label)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('RatesDebugPage', () => {
  it('reads the table on mount and renders the rows the main process hands back', async () => {
    const { calls, wrapper } = await mountPage()

    expect(calls).toEqual([
      {
        channel: 'compensationRates:list',
        payload: { page: 0, size: 100, sort: 'id' }
      }
    ])

    const text = wrapper.get('[data-test="rates"]').text()

    expect(text).toContain('On-call Monday–Saturday')
    expect(text).toContain('00:00–01:00')
    expect(text).toContain('50.0000')
    // The base row has no slot, and the page says so rather than printing an empty cell.
    expect(wrapper.get('[data-test="rate-1"]').text()).toContain('—')
  })

  it('sends create, update and delete over the same form and shows each envelope', async () => {
    const { calls, wrapper } = await mountPage()

    await wrapper.get('#label').setValue('Edited slot')
    await button(wrapper, 'Create')?.trigger('click')
    await flushPromises()

    expect(calls.at(-2)).toEqual({
      channel: 'compensationRates:create',
      payload: {
        overtimeDayType: 'WEEKDAY',
        label: 'Edited slot',
        timeFrom: '22:30',
        timeTo: '22:45',
        percentage: '62.5000'
      }
    })

    await button(wrapper, 'Update')?.trigger('click')
    await button(wrapper, 'Delete')?.trigger('click')
    await flushPromises()

    expect(calls.filter(({ channel }) => channel !== 'compensationRates:list')).toEqual([
      {
        channel: 'compensationRates:create',
        payload: {
          overtimeDayType: 'WEEKDAY',
          label: 'Edited slot',
          timeFrom: '22:30',
          timeTo: '22:45',
          percentage: '62.5000'
        }
      },
      {
        channel: 'compensationRates:update',
        payload: { id: 4, label: 'Edited slot', percentage: '62.5000' }
      },
      { channel: 'compensationRates:delete', payload: { id: 4 } }
    ])

    // Each successful mutation re-reads the page, and the envelope on screen stays that mutation's:
    // the refresh does not replace the answer with a list envelope.
    expect(calls.filter(({ channel }) => channel === 'compensationRates:list')).toHaveLength(4)
    expect(JSON.parse(wrapper.get('[data-test="answer"]').text())).toEqual({ ok: true })
  })

  it('keeps the table and shows the refusal when a mutation is refused', async () => {
    const calls: Call[] = []

    installOperationsBridge(async (channel, payload) => {
      calls.push({ channel, payload })

      return channel === 'compensationRates:list'
        ? { ok: true, data: PAGE }
        : {
            ok: false,
            error: {
              code: 'PROTECTED_COMPENSATION_RATE',
              message: 'Compensation rate 1 is protected and cannot be deleted'
            }
          }
    })

    const wrapper = mount(RatesDebugPage, { global: { plugins: [ui] } })

    await flushPromises()
    await wrapper.get('#rate-id').setValue('1')
    await button(wrapper, 'Delete')?.trigger('click')
    await flushPromises()

    // A refused mutation is not followed by a refresh: the rows the screen shows are still the ones
    // the last successful read answered.
    expect(calls.map(({ channel }) => channel)).toEqual([
      'compensationRates:list',
      'compensationRates:delete'
    ])
    expect(wrapper.find('[data-test="rate-1"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="answer"]').text()).toContain('PROTECTED_COMPENSATION_RATE')
  })

  it('shows the envelope a refusal carries instead of an empty answer', async () => {
    installOperationsBridge(async (channel) =>
      channel === 'compensationRates:list'
        ? {
            ok: false,
            error: {
              code: 'PROTECTED_COMPENSATION_RATE',
              message: 'Compensation rate 1 is protected and cannot be deleted'
            }
          }
        : { ok: false, error: { code: 'INTERNAL', message: 'not used' } }
    )

    const wrapper = mount(RatesDebugPage, { global: { plugins: [ui] } })

    await flushPromises()

    expect(wrapper.text()).toContain('Compensation rate 1 is protected and cannot be deleted')
    expect(wrapper.find('[data-test="rates"]').exists()).toBe(false)
  })
})
