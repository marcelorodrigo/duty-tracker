import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

async function mountApp(path = '/') {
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
    'onCallPeriods:list': () => success(HISTORY_PAGE)
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('renders the home route inside the UApp shell', async () => {
    const { wrapper } = await mountApp()

    expect(wrapper.find('h1').text()).toBe('Duty Tracker')
    expect(wrapper.get('header').text()).toContain('Duty Tracker')
  })

  it('offers the settings link and the dark-mode toggle in the header', async () => {
    const { wrapper } = await mountApp()

    expect(wrapper.get('a[aria-label="Settings"]').attributes('href')).toBe('/settings')
    expect(wrapper.find('button[aria-label^="Switch to "]').exists()).toBe(true)
  })

  it('draws the mark as one inline SVG rather than a light and a dark asset', async () => {
    const { wrapper } = await mountApp()
    const mark = wrapper.get('a[href="/"] svg')

    expect(mark.attributes('viewBox')).toBe('0 0 64 64')
    expect(mark.get('circle').attributes()).toMatchObject({ cx: '32', cy: '32', r: '16.5' })
    expect(mark.get('path').attributes('d')).toBe('M32 32 L40.2 27.3')
    expect(wrapper.find('a[href="/"] img').exists()).toBe(false)
  })
})
