import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriod } from '../../src/contract/on-call-period'
import type { OperationName } from '../../src/contract/operations'
import PeriodWorkspacePage from '~/pages/PeriodWorkspacePage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { INCIDENT, INCIDENT_OVERTIME, INCIDENT_PAGE, NOW, PERIOD, SCHEDULED_PERIOD } from './support/data'
import {
  failure,
  installMockBridge,
  recording,
  success,
  type BridgeHandler
} from './support/mock-bridge'

/** A period with no incidents: what the screens that are not about incidents answer. */
const NO_INCIDENTS = {
  content: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0
} as const

/** The bridge every screen of the detail page needs, with one answer per test overridden. */
function answers(
  period: OnCallPeriod = PERIOD,
  extra: Partial<Record<OperationName, BridgeHandler>> = {}
) {
  return {
    'clock:now': () => success(NOW),
    'onCallPeriods:get': () => success(period),
    'incidents:list': () => success(NO_INCIDENTS),
    ...extra
  }
}

async function mountPeriodPage(path = `/oncall/${PERIOD.id}`) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(PeriodWorkspacePage, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
}

/** A modal renders outside the page, so its body is read from the document. */
function inModal(selector: string): HTMLElement | null {
  return document.body.querySelector(selector)
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('PeriodWorkspacePage', () => {
  it('shows the period, its status, its holidays and the links to its screens', async () => {
    installMockBridge(answers())

    const wrapper = await mountPeriodPage()

    expect(wrapper.find('h1').text()).toBe('On-call period')
    expect(wrapper.text()).toContain('Active')
    expect(wrapper.text()).toContain('05 Jan 2026 14:00')
    expect(wrapper.text()).toContain('Epiphany')
    expect(wrapper.text()).toContain('06/01/2026')
    expect(wrapper.find('a[href="/oncall/1/earnings"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/1/report"]').exists()).toBe(true)
    // `Edit` is the period sheet, not a route: there is no `/oncall/:id/edit` to link to.
    expect(wrapper.find('a[href="/oncall/1/edit"]').exists()).toBe(false)
    expect(wrapper.findAll('button').some((button) => button.text() === 'Edit')).toBe(true)
  })

  it('calls a period that has not started scheduled', async () => {
    installMockBridge(answers(SCHEDULED_PERIOD))

    const wrapper = await mountPeriodPage(`/oncall/${SCHEDULED_PERIOD.id}`)

    expect(wrapper.text()).toContain('Scheduled')
    expect(wrapper.text()).toContain('No holidays for this period.')
  })

  it('shows the envelope message when the period cannot be read', async () => {
    installMockBridge(
      answers(PERIOD, {
        'onCallPeriods:get': () => failure('ON_CALL_PERIOD_MISSING', 'On-call period not found')
      })
    )

    expect((await mountPeriodPage()).text()).toContain('On-call period not found')
  })
})

describe('the period’s incidents', () => {
  const calculate = recording(success(INCIDENT_OVERTIME))

  it('lists them with their computed overtime summary', async () => {
    installMockBridge(
      answers(PERIOD, {
        'incidents:list': () => success(INCIDENT_PAGE),
        'incidents:calculate': calculate
      })
    )

    const wrapper = await mountPeriodPage()
    const row = wrapper.get(`[data-test="incident-row-${INCIDENT.id}"]`)

    expect(row.text()).toContain(INCIDENT.name)
    expect(row.text()).toContain('07 Jan 2026 02:00–07 Jan 2026 04:00')
    expect(row.get('[data-test="incident-overtime"]').text()).toBe(
      '2h overtime + 2h 50% allowance'
    )

    // The summary is the operation's answer for this incident, not a figure the window derived.
    expect(calculate).toHaveBeenCalledWith({ id: INCIDENT.id })
  })

  it('explains an incident inside working hours instead of showing a figure', async () => {
    installMockBridge(
      answers(PERIOD, {
        'incidents:list': () => success(INCIDENT_PAGE),
        'incidents:calculate': () =>
          failure('INCIDENT_DURING_WORKING_HOURS', 'All hours fall within working hours')
      })
    )

    const row = (await mountPeriodPage()).get(`[data-test="incident-row-${INCIDENT.id}"]`)

    // The row is still there: the incident is logged, the calculation is what refuses to price it.
    expect(row.text()).toContain(INCIDENT.name)
    expect(row.get('[data-test="incident-overtime"]').text()).toBe(
      'No overtime: every hour of this incident falls inside working hours.'
    )
  })

  it('says a period has no incidents rather than showing an empty list', async () => {
    installMockBridge(answers())

    const wrapper = await mountPeriodPage()

    expect(wrapper.get('[data-test="no-incidents"]').text()).toContain(
      'No incidents logged for this period.'
    )
    expect(wrapper.find(`[data-test="incident-row-${INCIDENT.id}"]`).exists()).toBe(false)
  })

  it('offers no log button on a period that has not started', async () => {
    // Every window inside a scheduled period is in the future, which the domain refuses, so the
    // button would only produce that refusal.
    installMockBridge(answers(SCHEDULED_PERIOD))

    const wrapper = await mountPeriodPage(`/oncall/${SCHEDULED_PERIOD.id}`)

    expect(wrapper.find('[data-test="log-incident"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="incidents-scheduled"]').text()).toContain(
      'Incidents can be logged once the on-call period has started.'
    )
  })

  it('validates the log dialog on its inputs before a payload leaves', async () => {
    const log = recording(success(INCIDENT))

    installMockBridge(answers(PERIOD, { 'incidents:log': log }))

    const wrapper = await mountPeriodPage()

    await wrapper.get('[data-test="log-incident"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Log incident')
    inModal('[data-test="incident-save"]')?.click()
    await flushPromises()

    const text = document.body.textContent

    expect(text).toContain('Enter the incident’s name.')
    expect(text).toContain('Choose the start date and time.')
    expect(text).toContain('Choose the end date and time.')
    expect(log).not.toHaveBeenCalled()
  })

  it('opens the edit dialog from the stored incident', async () => {
    installMockBridge(
      answers(PERIOD, {
        'incidents:list': () => success(INCIDENT_PAGE),
        'incidents:calculate': calculate
      })
    )

    const wrapper = await mountPeriodPage()

    await wrapper.get(`[aria-label="Edit ${INCIDENT.name}"]`).trigger('click')
    await flushPromises()

    const name = inModal('[data-test="incident-name"]') as HTMLInputElement | null

    expect(document.body.textContent).toContain('Edit incident')
    expect(name?.value).toBe(INCIDENT.name)
  })

  it('saves an edit through the update operation, with the row it opened', async () => {
    const update = recording(success({ ...INCIDENT, name: 'Disk almost full' }))

    installMockBridge(
      answers(PERIOD, {
        'incidents:list': () => success(INCIDENT_PAGE),
        'incidents:calculate': calculate,
        'incidents:update': update
      })
    )

    const wrapper = await mountPeriodPage()

    await wrapper.get(`[aria-label="Edit ${INCIDENT.name}"]`).trigger('click')
    await flushPromises()

    const name = inModal('[data-test="incident-name"]') as HTMLInputElement | null

    if (name === null) {
      throw new Error('the edit dialog did not render its name input')
    }

    name.value = 'Disk almost full'
    name.dispatchEvent(new Event('input'))
    await flushPromises()

    inModal('[data-test="incident-save"]')?.click()
    await flushPromises()

    // The dialog's window is the stored minute, and the update carries the id of the row it opened.
    expect(update).toHaveBeenCalledWith({
      id: INCIDENT.id,
      name: 'Disk almost full',
      startDateTime: '2026-01-07T02:00',
      endDateTime: '2026-01-07T04:00'
    })
  })

  it('deletes only after the confirmation, then re-reads the page', async () => {
    const remove = recording(success(undefined))
    const list = recording(success(INCIDENT_PAGE))

    installMockBridge(
      answers(PERIOD, {
        'incidents:list': list,
        'incidents:calculate': calculate,
        'incidents:delete': remove
      })
    )

    const wrapper = await mountPeriodPage()

    await wrapper.get(`[aria-label="Delete ${INCIDENT.name}"]`).trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Delete incident')
    expect(remove).not.toHaveBeenCalled()

    const readsBefore = list.mock.calls.length

    inModal('[data-test="incident-delete-confirm"]')?.click()
    await flushPromises()

    expect(remove).toHaveBeenCalledWith({ id: INCIDENT.id })
    // The row is gone, so the page it was on is asked for again.
    expect(list.mock.calls).toHaveLength(readsBefore + 1)
  })
})
