import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriodList } from '../../src/contract/on-call-period'
import PeriodsPage from '~/pages/PeriodsPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW } from './support/data'
import { failure, installMockBridge, success } from './support/mock-bridge'

async function mountPeriodsPage() {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/periods')
  await router.isReady()

  const wrapper = mount(PeriodsPage, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return wrapper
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

describe('PeriodsPage', () => {
  it('lists every period, scheduled, active and ended', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const wrapper = await mountPeriodsPage()

    expect(wrapper.text()).toContain('29 Dec 2025 14:00')
    expect(wrapper.find('a[href="/oncall/1"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/2"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/3"]').exists()).toBe(true)
  })

  it('offers the two orders', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    expect((await mountPeriodsPage()).text()).toContain('Newest first')
  })

  it('shows the empty state only when no page holds a period', async () => {
    installMockBridge(
      answer({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
    )

    const wrapper = await mountPeriodsPage()

    expect(wrapper.get('[data-testid="no-past-periods"]').text()).toContain(
      'No on-call periods'
    )
  })

  it('shows the envelope message when the list cannot be read', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:list': () => failure('INTERNAL', 'The page could not be read')
    })

    expect((await mountPeriodsPage()).text()).toContain('The page could not be read')
  })

  it('says the clock could not be read, and reads it again on request', async () => {
    let clock = 0

    installMockBridge({
      'clock:now': () => {
        clock++

        return failure('INTERNAL', 'The clock is unavailable')
      },
      'onCallPeriods:list': () => success(HISTORY_PAGE)
    })

    const wrapper = await mountPeriodsPage()

    // The clock decides the rows' states, so without it the screen says why instead of claiming
    // the list is empty.
    expect(wrapper.get('[data-testid="clock-error"]').text()).toContain(
      'The clock could not be read'
    )
    expect(wrapper.find('[data-testid="no-past-periods"]').exists()).toBe(false)

    await wrapper.get('[data-testid="clock-error"] button').trigger('click')
    await flushPromises()

    expect(clock).toBe(2)
  })
})
