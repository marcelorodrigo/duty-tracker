import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Incident } from '../../src/contract/incident'
import type { OperationName } from '../../src/contract/operations'
import IncidentsDebugPage from '@/pages/IncidentsDebugPage.vue'
import { installOperationsBridge } from './support/bridge'

const FAILOVER: Incident = {
  id: 1,
  onCallPeriodId: 1,
  name: 'INC-1981 Database failover',
  startDateTime: '2025-12-01T02:00:00',
  endDateTime: '2025-12-01T04:00:00',
  createdAt: '2026-01-05T14:00:00'
}

const CHECKOUT: Incident = {
  id: 2,
  onCallPeriodId: 1,
  name: 'INC-1982 Checkout is down',
  startDateTime: '2025-12-01T20:00:00',
  endDateTime: '2025-12-01T22:00:00',
  createdAt: '2026-01-05T14:00:00'
}

const PAGE = {
  content: [FAILOVER, CHECKOUT],
  page: 0,
  size: 20,
  totalElements: 2,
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
      case 'incidents:list':
        return { ok: true, data: PAGE }
      case 'incidents:delete':
        // The delete declares no output, so its envelope carries no data.
        return { ok: true, data: undefined }
      default:
        return { ok: true, data: FAILOVER }
    }
  })

  const wrapper = mount(IncidentsDebugPage, { global: { plugins: [ui] } })

  await flushPromises()

  return { calls, wrapper }
}

function button(wrapper: Awaited<ReturnType<typeof mount>>, label: string) {
  return wrapper.findAll('button').find((candidate) => candidate.text() === label)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('IncidentsDebugPage', () => {
  it('reads the period’s list on mount and renders the rows the main process hands back', async () => {
    const { calls, wrapper } = await mountPage()

    expect(calls).toEqual([
      {
        channel: 'incidents:list',
        payload: {
          onCallPeriodId: 1,
          page: 0,
          size: 20,
          sort: undefined
        }
      }
    ])

    const text = wrapper.get('[data-test="incidents"]').text()

    expect(text).toContain('INC-1981 Database failover')
    expect(text).toContain('2025-12-01T02:00:00')
    expect(wrapper.get('[data-test="incident-2"]').text()).toContain('INC-1982 Checkout is down')
  })

  it('drives log, get, update and delete over the same form and shows each envelope', async () => {
    const { calls, wrapper } = await mountPage()

    await wrapper.get('#name').setValue('INC-1983 Renamed')
    await button(wrapper, 'Log')?.trigger('click')
    await flushPromises()

    expect(calls.at(-1)).toEqual({
      channel: 'incidents:list',
      payload: { onCallPeriodId: 1, page: 0, size: 20, sort: undefined }
    })
    expect(calls.at(-2)).toEqual({
      channel: 'incidents:log',
      payload: {
        onCallPeriodId: 1,
        name: 'INC-1983 Renamed',
        startDateTime: '2025-12-01T02:00',
        endDateTime: '2025-12-01T04:00'
      }
    })

    await button(wrapper, 'Read one')?.trigger('click')
    await button(wrapper, 'Update')?.trigger('click')
    await button(wrapper, 'Delete')?.trigger('click')
    await flushPromises()

    expect(calls.filter(({ channel }) => channel !== 'incidents:list')).toEqual([
      {
        channel: 'incidents:log',
        payload: {
          onCallPeriodId: 1,
          name: 'INC-1983 Renamed',
          startDateTime: '2025-12-01T02:00',
          endDateTime: '2025-12-01T04:00'
        }
      },
      { channel: 'incidents:get', payload: { id: 1 } },
      {
        channel: 'incidents:update',
        payload: {
          id: 1,
          name: 'INC-1983 Renamed',
          startDateTime: '2025-12-01T02:00',
          endDateTime: '2025-12-01T04:00'
        }
      },
      { channel: 'incidents:delete', payload: { id: 1 } }
    ])

    // Each successful mutation re-reads the page, and the envelope on screen stays that mutation's:
    // the refresh does not replace the answer with a list envelope.
    expect(calls.filter(({ channel }) => channel === 'incidents:list')).toHaveLength(5)
    expect(JSON.parse(wrapper.get('[data-test="answer"]').text())).toEqual({ ok: true })
  })

  it('shows the overlap refusal and keeps the rows the last read answered', async () => {
    const calls: Call[] = []

    installOperationsBridge(async (channel, payload) => {
      calls.push({ channel, payload })

      return channel === 'incidents:list'
        ? { ok: true, data: PAGE }
        : {
            ok: false,
            error: {
              code: 'INCIDENT_OVERLAP',
              message: 'Incident overlaps with an existing incident in the same on-call period'
            }
          }
    })

    const wrapper = mount(IncidentsDebugPage, { global: { plugins: [ui] } })

    await flushPromises()
    await button(wrapper, 'Log')?.trigger('click')
    await flushPromises()

    // A refused mutation is not followed by a refresh: the rows on screen are still the ones the
    // last successful read answered.
    expect(calls.map(({ channel }) => channel)).toEqual(['incidents:list', 'incidents:log'])
    expect(wrapper.find('[data-test="incident-1"]').exists()).toBe(true)
    expect(wrapper.get('[data-test="answer"]').text()).toContain('INCIDENT_OVERLAP')
  })

  it('shows the envelope a refused read carries instead of an empty table', async () => {
    installOperationsBridge(async () => ({
      ok: false,
      error: { code: 'INVALID_INCIDENT', message: 'Period not found' }
    }))

    const wrapper = mount(IncidentsDebugPage, { global: { plugins: [ui] } })

    await flushPromises()

    expect(wrapper.text()).toContain('Period not found')
    expect(wrapper.find('[data-test="incidents"]').exists()).toBe(false)
  })
})
