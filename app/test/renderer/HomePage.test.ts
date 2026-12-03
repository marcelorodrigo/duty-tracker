import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import HomePage from '~/pages/HomePage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { installBridge, SEEDED_PROFILE } from './support/bridge'

async function mountHomePage() {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })
  await router.push('/')
  await router.isReady()

  const wrapper = mount(HomePage, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return wrapper
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomePage', () => {
  it('renders the profile the main process hands back over the bridge', async () => {
    installBridge(async () => ({ ok: true, data: SEEDED_PROFILE }))

    const text = (await mountHomePage()).text()

    expect(text).toContain('MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY')
    expect(text).toContain('09:00:00 – 17:00:00')
    expect(text).toContain('1.00')
    expect(text).toContain('0.06700')
    expect(text).toContain('0.08400')
    expect(text).toContain('None')
  })

  it('shows the envelope message when the profile cannot be read, instead of an empty page', async () => {
    installBridge(async () => ({
      ok: false,
      error: { code: 'PROFILE_MISSING', message: 'No engineer profile found to delete' }
    }))

    const wrapper = await mountHomePage()

    expect(wrapper.text()).toContain('No engineer profile found to delete')
    expect(wrapper.text()).not.toContain('Reading the profile…')
  })

  it('gives a Nuxt UI component its theme classes in a plain Vite build', async () => {
    installBridge(async () => ({ ok: true, data: SEEDED_PROFILE }))

    const wrapper = await mountHomePage()

    // Rejects a build where Nuxt UI's components do not resolve or its theme templates are not
    // scanned: the button then renders without the `bg-primary` / `text-inverted` pair.
    expect(wrapper.get('a[href="/oncall/new"]').classes()).toEqual(
      expect.arrayContaining(['bg-primary', 'text-inverted'])
    )
  })
})
