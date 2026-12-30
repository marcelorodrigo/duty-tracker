import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Incident } from '../../src/contract/incident'
import type { WailsOperationName } from '~/bridge/operationNames'
import IncidentSection from '~/components/IncidentSection.vue'
import { appPlugins } from './support/app'
import { INCIDENT, INCIDENT_OVERTIME, NOW, PERIOD, RUNNING_INCIDENT } from './support/data'
import { failure, installMockBridge, success, type BridgeHandler } from './support/mock-bridge'

/**
 * The section is mounted on its own: the period page's own `<RouterView>` renders the page a second
 * time when the route names it, and this suite is about the list's pagination, not the routing.
 */
const SECOND: Incident = {
  ...INCIDENT,
  id: 8,
  name: 'INC-1982 Pager storm',
  startDateTime: '2026-01-08T02:00:00',
  endDateTime: '2026-01-08T04:00:00'
}

/** The observer `useInfiniteList` creates, under the test's control, so a page can be asked for. */
class FakeIntersectionObserver {
  static readonly instances: FakeIntersectionObserver[] = []

  private readonly callback: (entries: { isIntersecting: boolean }[]) => void

  constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
    this.callback = callback
    FakeIntersectionObserver.instances.push(this)
  }

  observe(): void {}

  disconnect(): void {}

  /** What scrolling the sentinel into view does. */
  intersect(): void {
    this.callback([{ isIntersecting: true }])
  }
}

function page(incidents: readonly Incident[], pageNumber: number, totalPages: number) {
  return {
    content: [...incidents],
    page: pageNumber,
    size: 20,
    totalElements: totalPages * 20,
    totalPages
  }
}

async function mountSection(
  answers: Partial<Record<WailsOperationName, BridgeHandler>>,
  attachToBody = false
) {
  installMockBridge({
    'clock:now': () => success(NOW),
    'incidents:running': () => success(null),
    'incidents:list': () => success(page([INCIDENT], 0, 1)),
    'incidents:calculate': () => success(INCIDENT_OVERTIME),
    ...answers
  })

  const wrapper = mount(IncidentSection, {
    props: { period: PERIOD },
    global: { plugins: appPlugins() },
    attachTo: attachToBody ? document.body : undefined
  })

  await flushPromises()

  return wrapper
}

function observer(): FakeIntersectionObserver {
  const created = FakeIntersectionObserver.instances.at(-1)

  if (created === undefined) {
    throw new Error('the list created no observer, so it cannot be asked for another page')
  }

  return created
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('IncidentSection pagination', () => {
  it('keeps the rows it has when a later page fails, and reads it again on request', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)

    let secondPageFails = true

    const wrapper = await mountSection({
      'incidents:list': (payload) => {
        const { page: pageNumber } = payload as { page: number }

        if (pageNumber === 0) {
          return success(page([INCIDENT], 0, 2))
        }

        return secondPageFails
          ? failure('INTERNAL', 'The page could not be read')
          : success(page([SECOND], 1, 2))
      }
    })

    observer().intersect()
    await flushPromises()

    // The row the first page answered is still on screen: a failed page does not empty the list.
    expect(wrapper.find(`[data-test="incident-row-${INCIDENT.id}"]`).exists()).toBe(true)
    expect(wrapper.get('[data-test="incidents-page-error"]').text()).toContain(
      'The page could not be read'
    )

    secondPageFails = false

    await wrapper.get('[data-test="incidents-retry"]').trigger('click')
    await flushPromises()

    expect(wrapper.find(`[data-test="incident-row-${SECOND.id}"]`).exists()).toBe(true)
    expect(wrapper.find('[data-test="incidents-page-error"]').exists()).toBe(false)
  })

  it('shows only the refusal when the first page is the one that failed', async () => {
    const wrapper = await mountSection({
      'incidents:list': () => failure('INTERNAL', 'The page could not be read')
    })

    expect(wrapper.text()).toContain('The incidents could not be read')
    expect(wrapper.text()).toContain('The page could not be read')
    expect(wrapper.find('[data-test="no-incidents"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="incidents-page-error"]').exists()).toBe(false)
  })
})

describe('IncidentSection card grid', () => {
  it('offers the log action from the grid tile and opens the create sheet', async () => {
    const wrapper = await mountSection({}, true)

    await wrapper.get('.app-incident-add__button').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Log incident')
    expect(document.body.querySelector('[data-test="incident-name"]')).not.toBeNull()
  })

  it('shows the named empty state when the period has no incidents', async () => {
    const wrapper = await mountSection({ 'incidents:list': () => success(page([], 0, 0)) }, true)
    const empty = wrapper.get('[data-test="no-incidents"]')

    expect(empty.text()).toContain('No incidents logged for this period.')
    expect(wrapper.find('.app-incident-grid').exists()).toBe(false)
  })
})

describe('IncidentSection start and stop', () => {
  it('offers Start incident while the period is active and starts it', async () => {
    let rows = [INCIDENT]
    const start = vi.fn(() => {
      rows = [RUNNING_INCIDENT]

      return success(RUNNING_INCIDENT)
    })
    const wrapper = await mountSection({
      'incidents:running': () => success(rows.find((row) => row.endDateTime === null) ?? null),
      'incidents:list': () => success(page(rows, 0, 1)),
      'incidents:start': start
    })

    await wrapper.get('[data-test="start-incident"]').trigger('click')
    await flushPromises()

    expect(start).toHaveBeenCalled()
    expect(wrapper.find('[data-test="stop-incident"]').exists()).toBe(true)
    expect(wrapper.get(`[data-test="incident-row-${RUNNING_INCIDENT.id}"]`).text()).toBe(
      RUNNING_INCIDENT.name
    )
    expect(wrapper.text()).toContain('Running')
  })

  it('hides Start incident outside the active period', async () => {
    const wrapper = await mountSection({
      'clock:now': () => success({ now: '2026-01-20T09:00' })
    })

    expect(wrapper.find('[data-test="start-incident"]').exists()).toBe(false)
  })

  it('hides Start incident while one is already running and pins its card', async () => {
    const wrapper = await mountSection({
      'incidents:running': () => success(RUNNING_INCIDENT),
      'incidents:list': () => success(page([INCIDENT], 0, 1))
    })

    expect(wrapper.find('[data-test="start-incident"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="stop-incident"]').exists()).toBe(true)
    expect(wrapper.find(`[data-test="incident-row-${RUNNING_INCIDENT.id}"]`).exists()).toBe(true)
  })

  it('disables Stop incident while the clock is unavailable', async () => {
    const wrapper = await mountSection({
      'clock:now': () => failure('INTERNAL', 'The clock is unavailable'),
      'incidents:running': () => success(RUNNING_INCIDENT)
    })

    const stop = wrapper.get('[data-test="stop-incident"]').element as HTMLButtonElement
    expect(stop.disabled).toBe(true)
  })

  it('reads the clock again before starting, so a just-ended period does not start', async () => {
    let now = NOW.now
    const start = vi.fn(() => success(RUNNING_INCIDENT))
    const wrapper = await mountSection({
      'clock:now': () => success({ now }),
      'incidents:start': start
    })

    now = '2026-01-20T09:00'
    await wrapper.get('[data-test="start-incident"]').trigger('click')
    await flushPromises()

    expect(start).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="start-incident"]').exists()).toBe(false)
  })

  it('opens the edit sheet prefilled with now when stopping', async () => {
    const update = vi.fn(() => success({ ...RUNNING_INCIDENT, endDateTime: '2026-01-07T09:00:00' }))
    const wrapper = await mountSection(
      {
        'incidents:running': () => success(RUNNING_INCIDENT),
        'incidents:list': () => success(page([RUNNING_INCIDENT], 0, 1)),
        'incidents:update': update
      },
      true
    )

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Edit incident')
    const name = document.body.querySelector('[data-test="incident-name"]') as HTMLInputElement
    expect(name.value).toBe(RUNNING_INCIDENT.name)

    const save = document.body.querySelector('[data-test="incident-save"]') as HTMLButtonElement
    save.click()
    await flushPromises()

    expect(update).toHaveBeenCalled()
    const payload = (update.mock.calls[0] as unknown[])[0] as {
      id: number
      endDateTime: string
    }
    expect(payload.id).toBe(RUNNING_INCIDENT.id)
    expect(payload.endDateTime).toBe('2026-01-07T09:00')
  })

  it('blocks a second Start press while the clock refresh is in flight', async () => {
    const start = vi.fn(() => success(RUNNING_INCIDENT))
    let resolveClock: (() => void) | undefined
    let clockReads = 0
    const wrapper = await mountSection({
      'clock:now': () => {
        clockReads += 1
        if (clockReads === 1) {
          return success(NOW)
        }

        return new Promise((resolve) => {
          resolveClock = () => resolve(success(NOW))
        })
      },
      'incidents:start': start
    })

    const button = wrapper.get('[data-test="start-incident"]')
    await button.trigger('click')
    await button.trigger('click')
    resolveClock?.()
    await flushPromises()

    expect(start).toHaveBeenCalledTimes(1)
  })

  it('keeps the pinned running card and retry alongside a list error', async () => {
    const wrapper = await mountSection({
      'incidents:running': () => success(RUNNING_INCIDENT),
      'incidents:list': () => failure('INTERNAL', 'The incidents could not be read')
    })

    expect(wrapper.text()).toContain('The incidents could not be read')
    expect(wrapper.find('[data-test="incidents-retry"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="stop-incident"]').exists()).toBe(true)
  })

  it('keeps the short-stop prompt open when discarding fails', async () => {
    const justStarted = {
      ...RUNNING_INCIDENT,
      id: 12,
      name: 'Incident on 2026-01-07T09:00',
      startDateTime: '2026-01-07T09:00:00',
      createdAt: '2026-01-07T09:00:00'
    }
    const remove = vi.fn(() => failure('INTERNAL', 'The incident could not be deleted'))
    const wrapper = await mountSection(
      {
        'incidents:running': () => success(justStarted),
        'incidents:list': () => success(page([justStarted], 0, 1)),
        'incidents:delete': remove
      },
      true
    )

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()
    ;(document.body.querySelector('[data-test="incident-discard"]') as HTMLButtonElement).click()
    await flushPromises()

    expect(remove).toHaveBeenCalledWith({ id: justStarted.id })
    expect(document.body.textContent).toContain('Incident too short')
  })

  it('does not open a stop prompt or the edit sheet when the clock refresh fails', async () => {
    const update = vi.fn(() => success(RUNNING_INCIDENT))
    let clockReads = 0
    const wrapper = await mountSection(
      {
        'clock:now': () => {
          clockReads += 1

          return clockReads === 1
            ? success(NOW)
            : failure('INTERNAL', 'The clock is unavailable')
        },
        'incidents:running': () => success(RUNNING_INCIDENT),
        'incidents:list': () => success(page([RUNNING_INCIDENT], 0, 1)),
        'incidents:update': update
      },
      true
    )

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).not.toContain('Edit incident')
    expect(document.body.textContent).not.toContain('Incident too short')
    expect(update).not.toHaveBeenCalled()
  })

  it('reads the clock again before stopping, so a later minute is not too short', async () => {
    const justStarted = {
      ...RUNNING_INCIDENT,
      id: 11,
      name: 'Incident on 2026-01-07T09:00',
      startDateTime: '2026-01-07T09:00:00',
      createdAt: '2026-01-07T09:00:00'
    }
    let clockReads = 0
    const update = vi.fn(() => success({ ...justStarted, endDateTime: '2026-01-07T09:01:00' }))
    const wrapper = await mountSection(
      {
        'clock:now': () => {
          clockReads += 1

          return success({ now: clockReads === 1 ? NOW.now : '2026-01-07T09:01' })
        },
        'incidents:running': () => success(justStarted),
        'incidents:list': () => success(page([justStarted], 0, 1)),
        'incidents:update': update
      },
      true
    )

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).not.toContain('Incident too short')
    expect(document.body.textContent).toContain('Edit incident')
    ;(document.body.querySelector('[data-test="incident-save"]') as HTMLButtonElement).click()
    await flushPromises()

    const payload = (update.mock.calls[0] as unknown[])[0] as { endDateTime: string }
    expect(payload.endDateTime).toBe('2026-01-07T09:01')
  })

  it('clamps the stop end to the period when the clock is past it', async () => {
    const update = vi.fn(() => success({ ...RUNNING_INCIDENT, endDateTime: '2026-01-12T14:00:00' }))
    const wrapper = await mountSection(
      {
        'clock:now': () => success({ now: '2026-01-13T09:00' }),
        'incidents:running': () => success(RUNNING_INCIDENT),
        'incidents:list': () => success(page([RUNNING_INCIDENT], 0, 1)),
        'incidents:update': update
      },
      true
    )

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()
    const save = document.body.querySelector('[data-test="incident-save"]') as HTMLButtonElement
    save.click()
    await flushPromises()

    const payload = (update.mock.calls[0] as unknown[])[0] as { endDateTime: string }
    expect(payload.endDateTime).toBe('2026-01-12T14:00')
  })

  it('asks to keep or discard an incident stopped in the same minute', async () => {
    const justStarted = {
      ...RUNNING_INCIDENT,
      id: 10,
      name: 'Incident on 2026-01-07T09:00',
      startDateTime: '2026-01-07T09:00:00',
      createdAt: '2026-01-07T09:00:00'
    }
    const remove = vi.fn(() => success(undefined))
    const update = vi.fn(() => success(justStarted))
    const wrapper = await mountSection(
      {
        'incidents:running': () => success(justStarted),
        'incidents:list': () => success(page([justStarted], 0, 1)),
        'incidents:delete': remove,
        'incidents:update': update
      },
      true
    )

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()

    expect(document.body.textContent).toContain('Incident too short')
    expect(update).not.toHaveBeenCalled()

    ;(document.body.querySelector('[data-test="incident-keep-running"]') as HTMLButtonElement).click()
    await flushPromises()
    expect(remove).not.toHaveBeenCalled()

    await wrapper.get('[data-test="stop-incident"]').trigger('click')
    await flushPromises()
    ;(document.body.querySelector('[data-test="incident-discard"]') as HTMLButtonElement).click()
    await flushPromises()

    expect(remove).toHaveBeenCalledWith({ id: justStarted.id })
  })
})

describe('IncidentSection incident name', () => {
  it('opens the edit dialog for the incident whose name is clicked', async () => {
    const wrapper = await mountSection({}, true)
    const nameButton = wrapper.get(`[data-test="incident-row-${INCIDENT.id}"]`)

    expect(nameButton.element.tagName).toBe('BUTTON')
    expect(nameButton.attributes('type')).toBe('button')
    expect(nameButton.text()).toBe(INCIDENT.name)

    await nameButton.trigger('click')
    await flushPromises()

    const name = document.body.querySelector('[data-test="incident-name"]') as HTMLInputElement | null

    expect(document.body.textContent).toContain('Edit incident')
    expect(name?.value).toBe(INCIDENT.name)
  })
})
