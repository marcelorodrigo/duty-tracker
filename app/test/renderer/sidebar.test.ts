import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import {
  clampSidebarWidth,
  sidebarWidthForKey,
  useSidebar
} from '~/composables/useSidebar'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PROFILE, RATE_PAGE } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

const sidebarReports = vi.fn<(payload: unknown) => ReturnType<typeof success>>()

async function mountApp(path = '/') {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return { wrapper, router }
}

beforeEach(() => {
  sidebarReports.mockClear()
  sidebarReports.mockImplementation(() => success(undefined))
  installMockBridge({
    'setup:status': () => SET_UP,
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    'profile:get': () => success(PROFILE),
    'compensationRates:list': () => success(RATE_PAGE),
    'theme:get': () => success({ preference: 'system' }),
    'sidebar:set': (payload) => sidebarReports(payload)
  })
})

afterEach(() => {
  useSidebar().reset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  window.localStorage.clear()
})

describe('sidebar width (#675)', () => {
  it('clamps to the 180–320 range, rounded', () => {
    expect(clampSidebarWidth(100)).toBe(180)
    expect(clampSidebarWidth(500)).toBe(320)
    expect(clampSidebarWidth(213.6)).toBe(214)
    expect(clampSidebarWidth(220)).toBe(220)
  })

  it('steps by arrow keys, swaps in RTL, and answers Home/End', () => {
    expect(sidebarWidthForKey(220, 'ArrowRight', false)).toBe(236)
    expect(sidebarWidthForKey(220, 'ArrowLeft', false)).toBe(204)
    expect(sidebarWidthForKey(220, 'ArrowRight', true)).toBe(204)
    expect(sidebarWidthForKey(220, 'ArrowLeft', true)).toBe(236)
    expect(sidebarWidthForKey(220, 'Home', false)).toBe(180)
    expect(sidebarWidthForKey(220, 'End', false)).toBe(320)
    expect(sidebarWidthForKey(220, 'x', false)).toBeUndefined()
  })
})

describe('the title-bar toggle (#675)', () => {
  it('sits in the band naming the action, expanded state and shortcut', async () => {
    const { wrapper } = await mountApp()
    const toggle = wrapper.get('[data-test="sidebar-collapse"]')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.attributes('aria-controls')).toBe('app-sidebar')
    expect(toggle.attributes('aria-label')).toBe('Hide sidebar')
    expect(toggle.attributes('aria-keyshortcuts')).toBe('Control+Meta+S')
    expect(wrapper.get('#app-sidebar').attributes('inert')).toBeUndefined()
  })

  it('hides the sidebar inert and brings it back', async () => {
    const { wrapper } = await mountApp()

    await wrapper.get('[data-test="sidebar-collapse"]').trigger('click')

    const toggle = wrapper.get('[data-test="sidebar-expand"]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('Show sidebar')
    expect(wrapper.get('#app-sidebar').attributes('inert')).toBeDefined()
    expect(wrapper.get('.app-shell').classes()).toContain('app-shell--sidebar-hidden')
    expect(sidebarReports).toHaveBeenLastCalledWith({ open: false })

    await toggle.trigger('click')

    expect(wrapper.get('[data-test="sidebar-collapse"]').attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('#app-sidebar').attributes('inert')).toBeUndefined()
    expect(sidebarReports).toHaveBeenLastCalledWith({ open: true })
  })

  it('reports no decision while on Settings', async () => {
    const { wrapper, router } = await mountApp('/settings/profile')
    await flushPromises()

    expect(sidebarReports).toHaveBeenLastCalledWith({ open: null })
    expect(wrapper.find('[data-test="sidebar-collapse"]').exists()).toBe(false)

    await router.push('/')
    await flushPromises()

    expect(sidebarReports).toHaveBeenLastCalledWith({ open: true })
  })

  it('peeks on a rested hover over the toggle without undocking', async () => {
    vi.useFakeTimers()
    const { wrapper } = await mountApp()
    const { visible } = useSidebar()

    await wrapper.get('[data-test="sidebar-collapse"]').trigger('click')
    expect(visible.value).toBe(false)

    await wrapper.get('[data-test="sidebar-expand"]').trigger('pointerenter')
    await vi.advanceTimersByTimeAsync(180)

    expect(wrapper.get('#app-sidebar').attributes('inert')).toBeUndefined()
    expect(visible.value).toBe(false)
    expect(wrapper.get('[data-test="sidebar-expand"]').attributes('aria-expanded')).toBe('true')
  })
})
