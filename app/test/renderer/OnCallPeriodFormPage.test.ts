import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PERIOD } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

/**
 * The two form screens (#500), mounted through the shell the way the window mounts them. Their date
 * fields are the old `UInputDate` pair, so what is pinned here is the field count and the time
 * granularity; the en-GB order is `AppDateTimeField`'s own now (#603), and #609 deletes these screens
 * for the sheets.
 */
async function mountApp(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, { global: { plugins: appPlugins([router]) } })

  await flushPromises()

  return wrapper
}

function answerPeriods() {
  return {
    'setup:status': () => SET_UP,
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    'onCallPeriods:get': () => success(PERIOD)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the period form screens', () => {
  it('renders the create form with two minute-precision date fields in dd/mm/yyyy', async () => {
    installMockBridge(answerPeriods())

    const wrapper = await mountApp('/oncall/new')
    const text = wrapper.text()

    expect(wrapper.find('h1').text()).toBe('New on-call period')
    expect(text).toContain('Start')
    expect(text).toContain('End')
    // The two range fields carry a time as well as the day: `granularity="minute"`.
    expect(text.match(/––:––/g)).toHaveLength(2)
    // Two date-time fields and the holiday row's date-only field: three date placeholders.
    expect(text.match(/\w{2}\/\w{2}\/\w{4}/g)).toHaveLength(3)
    expect(text).toContain('Save')
    expect(text).toContain('Cancel')
  })

  it('renders the edit form from the stored period, holidays included', async () => {
    installMockBridge(answerPeriods())

    const wrapper = await mountApp(`/oncall/${PERIOD.id}/edit`)
    const text = wrapper.text()

    expect(wrapper.find('h1').text()).toBe('Edit on-call period')
    expect(text).toContain('06/01/2026')
    expect(text).toContain('07/01/2026')

    // The holiday names are input values, so they are read off the inputs rather than the text.
    const values = wrapper.findAll('input').map((input) => (input.element as HTMLInputElement).value)

    expect(values).toContain('Epiphany')
    expect(values).toContain('Company day')
  })
})
