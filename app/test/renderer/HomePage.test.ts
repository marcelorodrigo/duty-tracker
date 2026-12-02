import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomePage from '@/pages/HomePage.vue'
import { installBridge, SEEDED_PROFILE } from './support/bridge'

async function mountHomePage() {
  const wrapper = mount(HomePage, { global: { plugins: [ui] } })

  await flushPromises()

  return wrapper
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomePage', () => {
  it('renders the profile the main process hands back through the bridge', async () => {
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
})
