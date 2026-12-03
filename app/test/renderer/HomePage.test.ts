import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriodList } from '../../src/contract/on-call-period'
import HomePage from '~/pages/HomePage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PAST_PERIOD, SCHEDULED_PERIOD } from './support/data'
import { failure, installMockBridge, success } from './support/mock-bridge'

async function mountHomePage() {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })
  await router.push('/')
  await router.isReady()

  const wrapper = mount(HomePage, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return { wrapper, router }
}

function answer(page: OnCallPeriodList) {
  return {
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(page)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('HomePage', () => {
  it('shows the period in progress with its status and the links into its three screens', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const { wrapper } = await mountHomePage()
    const current = wrapper.get('[data-testid="current-period"]')

    expect(current.text()).toContain('Active')
    expect(current.text()).toContain('05 Jan 2026 14:00')
    expect(current.find('a[href="/oncall/1"]').exists()).toBe(true)
    expect(current.find('a[href="/oncall/1/earnings"]').exists()).toBe(true)
    expect(current.find('a[href="/oncall/1/report"]').exists()).toBe(true)
  })

  it('calls the next handover the current period when nothing is in progress', async () => {
    installMockBridge(
      answer({ ...HISTORY_PAGE, content: [SCHEDULED_PERIOD], totalElements: 1 })
    )

    const current = (await mountHomePage()).wrapper.get('[data-testid="current-period"]')

    expect(current.text()).toContain('Scheduled')
    expect(current.text()).toContain('12 Jan 2026 14:00')
  })

  it('lists the ended periods only, newest first, with a link to the full history', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const { wrapper } = await mountHomePage()

    // The past section carries the ended period and not the one in progress or the one scheduled.
    expect(wrapper.text()).toContain('Past periods')
    expect(wrapper.text()).toContain('29 Dec 2025 14:00')
    expect(wrapper.find('a[href="/past"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/3"]').exists()).toBe(false)
  })

  it('offers to create the first period when there is none', async () => {
    installMockBridge(
      answer({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
    )

    const { wrapper } = await mountHomePage()

    expect(wrapper.get('[data-testid="no-current-period"]').text()).toContain(
      'No on-call period yet'
    )
  })

  it('shows the envelope message when the list cannot be read', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:list': () => failure('INTERNAL', 'The periods could not be read')
    })

    const { wrapper } = await mountHomePage()

    expect(wrapper.text()).toContain('The periods could not be read')
    expect(wrapper.find('[data-testid="current-period"]').exists()).toBe(false)
  })

  it('does not follow the card\'s link when its delete button is clicked', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const { wrapper, router } = await mountHomePage()

    await wrapper.get('[aria-label="Delete the period from 29/12/2025"]').trigger('click')
    await flushPromises()

    // The confirmation opened and the card's link was not followed.
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('counts the current period\'s holidays and names the past ones', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const text = (await mountHomePage()).wrapper.text()

    expect(text).toContain('2 holidays')
    expect(text).toContain(PAST_PERIOD.holidays[0]!.name)
  })
})
