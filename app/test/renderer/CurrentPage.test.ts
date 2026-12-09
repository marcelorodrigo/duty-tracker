import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriodList } from '../../src/contract/on-call-period'
import CurrentPage from '~/pages/CurrentPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PAST_PERIOD, SCHEDULED_PERIOD } from './support/data'
import { failure, installMockBridge, success } from './support/mock-bridge'

async function mountCurrentPage() {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })
  await router.push('/')
  await router.isReady()

  const wrapper = mount(CurrentPage, { global: { plugins: appPlugins([router]) } })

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

describe('CurrentPage', () => {
  it('shows the period in progress with its status and the links into its three screens', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const { wrapper } = await mountCurrentPage()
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

    const current = (await mountCurrentPage()).wrapper.get('[data-testid="current-period"]')

    expect(current.text()).toContain('Scheduled')
    expect(current.text()).toContain('12 Jan 2026 14:00')
  })

  it('lists the ended periods only, newest first, with a link to the full history', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const { wrapper } = await mountCurrentPage()

    // The past section carries the ended period and not the one in progress or the one scheduled.
    expect(wrapper.text()).toContain('Past periods')
    expect(wrapper.text()).toContain('29 Dec 2025 14:00')
    expect(wrapper.find('a[href="/periods"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/3"]').exists()).toBe(false)
  })

  it('offers to create the first period when there is none', async () => {
    installMockBridge(
      answer({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
    )

    const { wrapper } = await mountCurrentPage()

    expect(wrapper.get('[data-testid="no-current-period"]').text()).toContain(
      'No on-call period yet'
    )
  })

  it('shows the envelope message when the list cannot be read', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:list': () => failure('INTERNAL', 'The periods could not be read')
    })

    const { wrapper } = await mountCurrentPage()

    expect(wrapper.text()).toContain('The periods could not be read')
    expect(wrapper.find('[data-testid="current-period"]').exists()).toBe(false)
  })

  it('does not navigate anywhere when a card\'s delete button is clicked', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const { wrapper, router } = await mountCurrentPage()
    const remove = wrapper.get('[aria-label="Delete the period from 29/12/2025"]')

    // The action is the card's sibling, never a button inside its link.
    expect(remove.element.closest('a')).toBeNull()

    await remove.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.path).toBe('/')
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

    const { wrapper } = await mountCurrentPage()

    // Nothing can be labelled without the clock, so the screen says why rather than showing an empty
    // page, and offers the read again.
    expect(wrapper.get('[data-testid="clock-error"]').text()).toContain(
      'The clock could not be read'
    )
    expect(wrapper.find('[data-testid="current-period"]').exists()).toBe(false)

    await wrapper.get('[data-testid="clock-error"] button').trigger('click')
    await flushPromises()

    expect(clock).toBe(2)
  })

  it('counts the current period\'s holidays and names the past ones', async () => {
    installMockBridge(answer(HISTORY_PAGE))

    const text = (await mountCurrentPage()).wrapper.text()

    expect(text).toContain('2 holidays')
    expect(text).toContain(PAST_PERIOD.holidays[0]!.name)
  })
})
