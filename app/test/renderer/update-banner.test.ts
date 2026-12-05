import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { emitAppCommand } from './support/bridge'
import { HISTORY_PAGE, PERIOD, SCHEDULED_PERIOD } from './support/data'
import { SET_UP, failure, installMockBridge, recording, success } from './support/mock-bridge'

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

  return wrapper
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
})

describe('the update banner', () => {
  it('stays away until an update has been staged', async () => {
    await mountApp()

    expect(document.body.querySelector('[data-test="update-banner"]')).toBeNull()
  })

  it('names the staged version without blocking the screen', async () => {
    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    const banner = document.body.querySelector('[data-test="update-banner"]')

    expect(banner).not.toBeNull()
    expect(banner?.textContent).toContain('Duty Tracker 1.1.0')
    expect(banner?.textContent).toContain('Restart to update')
    // The screen behind it still renders: this is a banner, not a modal.
    expect(document.body.querySelector('main')).not.toBeNull()
  })

  it('asks main to swap the bundle when the user restarts', async () => {
    const restart = recording(success(undefined))

    installMockBridge({
      'setup:status': () => SET_UP,
      'clock:now': () => success({ now: '2026-01-07T09:00' }),
      'onCallPeriods:list': () => success(HISTORY_PAGE),
      'onCallPeriods:get': () => success(PERIOD),
      'incidents:list': () => success(EMPTY_INCIDENTS),
      'update:restart': restart
    })

    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-restart"]')
      ?.click()
    await flushPromises()

    expect(restart).toHaveBeenCalledOnce()
  })

  it('keeps the banner when the restart is refused, so the user can try again', async () => {
    installMockBridge({
      'setup:status': () => SET_UP,
      'clock:now': () => success({ now: '2026-01-07T09:00' }),
      'onCallPeriods:list': () => success(HISTORY_PAGE),
      'onCallPeriods:get': () => success(PERIOD),
      'incidents:list': () => success(EMPTY_INCIDENTS),
      'update:restart': () => failure('INTERNAL', 'The swap could not start.')
    })

    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-restart"]')
      ?.click()
    await flushPromises()

    expect(document.body.querySelector('[data-test="update-banner"]')).not.toBeNull()
  })

  it('can be dismissed without touching the staged update', async () => {
    await mountApp()

    emitAppCommand({ type: 'update-ready', version: '1.1.0' })
    await flushPromises()

    document.body
      .querySelector<HTMLButtonElement>('[data-test="update-dismiss"]')
      ?.click()
    await flushPromises()

    expect(document.body.querySelector('[data-test="update-banner"]')).toBeNull()
  })
})
