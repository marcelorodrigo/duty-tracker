import { mount } from '@vue/test-utils'
import ui from '@nuxt/ui/vue-plugin'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import HomePage from '@/pages/HomePage.vue'
import { installBridge, SEEDED_PROFILE } from './support/bridge'

async function mountApp() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: HomePage }]
  })

  await router.push('/')
  await router.isReady()

  return mount(App, { global: { plugins: [router, ui] } })
}

beforeEach(() => {
  installBridge(async () => ({ ok: true, data: SEEDED_PROFILE }))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('App', () => {
  it('renders the home route inside the UApp shell', async () => {
    const wrapper = await mountApp()

    expect(wrapper.find('h1').text()).toBe('Duty Tracker')
  })

  it('gives an auto-imported component its theme classes', async () => {
    const wrapper = await mountApp()

    // Rejects a shell where UButton is not resolved or the Nuxt UI theme is not applied: the
    // button then renders either not at all or without the `bg-primary` / `text-inverted` pair.
    expect(wrapper.get('button').classes()).toEqual(
      expect.arrayContaining(['bg-primary', 'text-inverted'])
    )
  })
})
