import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes, createAppRouter, routes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PERIOD, PROFILE, RATE_PAGE } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

/**
 * The screen list the Nuxt tree had, as paths and the heading each one renders today. The heading
 * changes as #500–#505 fill the screens in; the route does not. The settings tabs share the layout's
 * heading, so they name a line of their own screen instead.
 */
const SCREENS: readonly { path: string, heading: string, text?: string }[] = [
  { path: '/', heading: 'Duty Tracker' },
  { path: '/past', heading: 'Past on-call periods' },
  { path: '/calendar-feed', heading: 'Calendar feed' },
  // `/settings` is the index redirect, not a screen of its own.
  { path: '/settings', heading: 'Settings', text: 'Working days' },
  { path: '/settings/profile', heading: 'Settings', text: 'Working days' },
  { path: '/settings/allowance', heading: 'Settings', text: 'Time slot' },
  { path: '/settings/data', heading: 'Settings', text: 'Import from the Docker version' },
  { path: '/oncall/new', heading: 'New on-call period' },
  { path: '/oncall/1', heading: 'On-call period' },
  { path: '/oncall/1/edit', heading: 'Edit on-call period' },
  { path: '/oncall/1/earnings', heading: 'My Earnings' },
  { path: '/oncall/1/report', heading: 'On-call Period Report' },
  { path: '/does-not-exist', heading: 'Page not found' }
]

async function mountAt(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, { global: { plugins: appPlugins([router]) } })
  await flushPromises()

  return { wrapper, router }
}

beforeEach(() => {
  installMockBridge({
    'setup:status': () => SET_UP,
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    'onCallPeriods:get': () => success(PERIOD),
    'profile:get': () => success(PROFILE),
    'compensationRates:list': () => success(RATE_PAGE)
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('router', () => {
  it('builds the same routes for the window and the tests', () => {
    const router = createAppRouter()

    expect(router.options.routes).toEqual(routes)
    expect(router.getRoutes().some((route) => route.name === 'oncall-detail')).toBe(true)
  })

  it('defines the routes the Nuxt tree had, plus the calendar feed and data screens', () => {
    const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

    // Two of them are the settings parent and its index redirect, and one is the catch-all; the
    // screen list below covers the navigable ones.
    expect(router.getRoutes()).toHaveLength(14)
  })

  it('redirects /settings to the profile tab', async () => {
    const { router } = await mountAt('/settings')

    expect(router.currentRoute.value.path).toBe('/settings/profile')
  })

  it.each(SCREENS)('navigates to $path and renders "$heading"', async ({ path, heading, text }) => {
    const { wrapper } = await mountAt(path)

    // `/settings` renders the tab layout's heading and the tab's own; the screen is the last.
    expect(wrapper.findAll('h1').at(-1)?.text()).toBe(heading)

    if (text !== undefined) {
      expect(wrapper.text()).toContain(text)
    }
  })
})
