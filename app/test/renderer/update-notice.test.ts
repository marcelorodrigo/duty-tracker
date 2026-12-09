import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { emitAppCommand } from './support/bridge'
import { HISTORY_PAGE, NOW, PERIOD, SCHEDULED_PERIOD } from './support/data'
import { SET_UP, failure, installMockBridge, recording, success } from './support/mock-bridge'

const EMPTY_INCIDENTS = {
  content: [],
  page: 0,
  size: 20,
  totalElements: 0,
  totalPages: 0
} as const

const APP_READS = {
  'setup:status': () => SET_UP,
  'clock:now': () => success(NOW),
  'onCallPeriods:list': () => success(HISTORY_PAGE),
  'onCallPeriods:get': (payload: unknown) =>
    success((payload as { id: number }).id === SCHEDULED_PERIOD.id ? SCHEDULED_PERIOD : PERIOD),
  'incidents:list': () => success(EMPTY_INCIDENTS)
}

async function mountApp() {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/')
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
}

function notice(): Element | null {
  return document.body.querySelector('[data-test="update-notice"]')
}

beforeEach(() => {
  installMockBridge(APP_READS)
})

afterEach(() => {
  document.body.innerHTML = ''
})

/**
 * The reserved footer notice (#608, `docs/design/states.md`): the source list's one app-level
 * surface. It names the staged version and nothing earlier — main emits `update-ready` once a build
 * is on disk — and dismissal lasts the session.
 */
describe('the update notice', () => {
  it('stays away until an update has been staged', async () => {
    await mountApp()

    expect(notice()).toBeNull()
  })

  it('names the staged version in the source list footer without blocking the screen', async () => {
    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    expect(notice()?.textContent).toContain('1.1.0 ready')
    expect(notice()?.textContent).toContain('Restart')
    expect(notice()?.closest('[data-test="source-list-footer"]')).not.toBeNull()
    // The screen behind it still renders: this is a notice, not a sheet.
    expect(document.body.querySelector('.app-shell__workspace')).not.toBeNull()
  })

  it('asks main to swap the bundle when the user restarts', async () => {
    const restart = recording(success(undefined))

    installMockBridge({ ...APP_READS, 'update:restart': restart })

    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-restart"]')
      ?.click()
    await flushPromises()

    expect(restart).toHaveBeenCalledOnce()
  })

  it('keeps the notice when the restart is refused, so the user can try again', async () => {
    installMockBridge({
      ...APP_READS,
      'update:restart': () => failure('INTERNAL', 'The swap could not start.')
    })

    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-restart"]')
      ?.click()
    await flushPromises()

    expect(notice()).not.toBeNull()
  })

  it('says Restarting… while the swap starts and blocks a second press', async () => {
    installMockBridge({
      ...APP_READS,
      'update:restart': () => new Promise<never>(() => {})
    })

    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-restart"]')
      ?.click()
    await flushPromises()

    const restart = document.body.querySelector<HTMLButtonElement>('[data-test="update-restart"]')

    expect(restart?.textContent).toContain('Restarting…')
    expect(restart?.disabled).toBe(true)
  })

  it('keeps an icon-only restart for the 64 px rail, named for a reader', async () => {
    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    const rail = document.body.querySelector('[data-test="update-restart-rail"]')

    expect(rail?.getAttribute('aria-label')).toBe('Restart to update')
    // Icon only: the glyph carries the meaning, so the control has no readable text of its own.
    expect(rail?.textContent?.trim()).toBe('')
  })

  it('can be dismissed for the session without touching the staged update', async () => {
    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-dismiss"]')
      ?.click()
    await flushPromises()

    expect(notice()).toBeNull()
  })
})
