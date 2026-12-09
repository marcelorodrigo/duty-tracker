import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { emitAppCommand } from './support/bridge'
import { HISTORY_PAGE, PERIOD, SCHEDULED_PERIOD } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

const EMPTY_INCIDENTS = {
  content: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0
} as const


async function mountApp() {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/')
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return { wrapper, router }
}

beforeEach(() => {
  installMockBridge({
    'setup:status': () => SET_UP,
    'clock:now': () => success({ now: '2026-01-07T09:00' }),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    'onCallPeriods:get': (payload) =>
      success((payload as { id: number }).id === SCHEDULED_PERIOD.id ? SCHEDULED_PERIOD : PERIOD),
    'incidents:list': () => success(EMPTY_INCIDENTS)
  })
})

afterEach(() => {
  document.body.innerHTML = ''
  document.documentElement.style.removeProperty('--titlebar-height')
  vi.unstubAllGlobals()
})

describe('the commands the menu bar sends', () => {
  it('opens the period screen with the log-incident dialog waiting', async () => {
    const { router } = await mountApp()

    emitAppCommand({ type: 'log-incident', periodId: PERIOD.id })
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('period')
    expect(router.currentRoute.value.params.id).toBe(String(PERIOD.id))
    // The dialog itself is open, and the one-shot query that asked for it is gone so a reload is
    // quiet.
    const dialog = document.body.querySelector('[role="dialog"]')

    expect(dialog).not.toBeNull()
    expect(dialog?.querySelector('[data-test="incident-name"]')).not.toBeNull()
    expect(router.currentRoute.value.query.incident).toBeUndefined()
  })

  it('consumes the one-shot request even when the period cannot hold an incident yet', async () => {
    const { router } = await mountApp()

    emitAppCommand({ type: 'log-incident', periodId: SCHEDULED_PERIOD.id })
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('period')
    // No dialog: the domain refuses a window in the future. But the query is gone, so a reload does
    // not fire the request again.
    expect(router.currentRoute.value.query.incident).toBeUndefined()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(document.body.textContent).toContain('Incidents can be logged once')
  })

  it('opens the current period’s report', async () => {
    const { router } = await mountApp()

    emitAppCommand({ type: 'open-report', periodId: PERIOD.id })
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('period-report')
    expect(router.currentRoute.value.params.id).toBe(String(PERIOD.id))
  })

  it('ignores a command that does not match the contract', async () => {
    const { router } = await mountApp()

    // What a stale main process or a bug would send; `useAppCommands` parses before navigating.
    emitAppCommand({ type: 'open-report', periodId: 'seven' } as never)
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('current')
  })
})

describe('the menu accelerators (#614)', () => {
  it('navigates to each of the three destinations', async () => {
    const { router } = await mountApp()

    emitAppCommand({ type: 'navigate', destination: 'periods' })
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('periods')

    emitAppCommand({ type: 'navigate', destination: 'settings' })
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('settings-profile')

    emitAppCommand({ type: 'navigate', destination: 'current' })
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('current')
  })

  it('opens the period sheet in create mode on ⌘N', async () => {
    await mountApp()

    emitAppCommand({ type: 'new-period' })
    await flushPromises()

    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain(
      'New on-call period'
    )
  })

  it('opens Quick Open on ⌘K', async () => {
    await mountApp()

    emitAppCommand({ type: 'quick-open' })
    await flushPromises()

    expect(document.body.textContent).toContain('Quick open')
    expect(document.body.querySelector('[data-test="quick-open-search"]')).not.toBeNull()
  })

  it('collapses the title-bar band in full screen and restores it on the way out', async () => {
    await mountApp()

    emitAppCommand({ type: 'window-state', fullscreen: true })
    await flushPromises()

    expect(
      document.documentElement.style.getPropertyValue('--titlebar-height')
    ).toBe('0px')

    emitAppCommand({ type: 'window-state', fullscreen: false })
    await flushPromises()

    expect(
      document.documentElement.style.getPropertyValue('--titlebar-height')
    ).toBe('44px')
  })
})
