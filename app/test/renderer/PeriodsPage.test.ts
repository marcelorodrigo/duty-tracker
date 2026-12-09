import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriodList } from '../../src/contract/on-call-period'
import PeriodsPage from '~/pages/PeriodsPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PERIOD } from './support/data'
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
  it('lists the ended periods and leaves the current ones out', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const wrapper = await mountPeriodsPage()

    expect(wrapper.text()).toContain('29 Dec 2025 14:00')
    expect(wrapper.find('a[href="/oncall/2"]').exists()).toBe(true)
    // The period in progress and the one scheduled are current, not past.
    expect(wrapper.find('a[href="/oncall/1"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/oncall/3"]').exists()).toBe(false)
  })

  it('offers the two orders', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    expect((await mountPeriodsPage()).text()).toContain('Newest first')
  })

  it('shows the empty state only when no page holds a past period', async () => {
    installMockBridge(
      answer({ ...HISTORY_PAGE, content: [PERIOD], totalElements: 1 })
    )

    const wrapper = await mountPeriodsPage()

    expect(wrapper.get('[data-testid="no-past-periods"]').text()).toContain(
      'No past on-call periods'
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

    // Nothing can be classified as past without the clock, so the empty state is not claimed.
    expect(wrapper.get('[data-testid="clock-error"]').text()).toContain(
      'The clock could not be read'
    )
    expect(wrapper.find('[data-testid="no-past-periods"]').exists()).toBe(false)

    await wrapper.get('[data-testid="clock-error"] button').trigger('click')
    await flushPromises()

    expect(clock).toBe(2)
  })
})
