import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import OnCallPeriodPage from '~/pages/OnCallPeriodPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { NOW, PERIOD, SCHEDULED_PERIOD } from './support/data'
import { failure, installMockBridge, success } from './support/mock-bridge'

async function mountPeriodPage(path = `/oncall/${PERIOD.id}`) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(OnCallPeriodPage, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return wrapper
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OnCallPeriodPage', () => {
  it('shows the period, its status, its holidays and the links to its screens', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:get': () => success(PERIOD)
    })

    const wrapper = await mountPeriodPage()

    expect(wrapper.find('h1').text()).toBe('On-call period')
    expect(wrapper.text()).toContain('Active')
    expect(wrapper.text()).toContain('05 Jan 2026 14:00')
    expect(wrapper.text()).toContain('Epiphany')
    expect(wrapper.text()).toContain('06/01/2026')
    expect(wrapper.find('a[href="/oncall/1/earnings"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/1/report"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/oncall/1/edit"]').exists()).toBe(true)
  })

  it('calls a period that has not started scheduled', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:get': () => success(SCHEDULED_PERIOD)
    })

    const wrapper = await mountPeriodPage(`/oncall/${SCHEDULED_PERIOD.id}`)

    expect(wrapper.text()).toContain('Scheduled')
    expect(wrapper.text()).toContain('No holidays for this period.')
  })

  it('shows the envelope message when the period cannot be read', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:get': () => failure('ON_CALL_PERIOD_MISSING', 'On-call period not found')
    })

    expect((await mountPeriodPage()).text()).toContain('On-call period not found')
  })
})
