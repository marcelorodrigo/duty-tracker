import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PERIOD } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

/**
 * The period sheet (#609): `New` and `Edit` are one surface, mounted through the shell the way the
 * window mounts it. The date fields name `en-GB` and the 24-hour clock themselves: the shell has no
 * locale provider (#608), so a sheet mounted without it must still answer in `dd/mm/yyyy`.
 */
async function mountApp(path: string) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return { wrapper, router }
}

enableAutoUnmount(afterEach)

/** The sheet's own element: the part renders it as a popover in the top layer. */
function sheet() {
  return document.querySelector<HTMLElement>('[data-slot="dialog-content"]')
}

async function openSheet(path: string, label: string) {
  const host = await mountApp(path)
  const control = host.wrapper.findAll('button').find((button) => button.text() === label)

  expect(control).toBeDefined()
  await control?.trigger('click')
  await flushPromises()

  return host
}

function answerPeriods() {
  return {
    'setup:status': () => SET_UP,
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    'onCallPeriods:get': () => success(PERIOD),
    'incidents:list': () => success({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
  }
}

afterEach(() => {
  // The sheet's state belongs to the window, so a suite that leaves it open leaves it open for the
  // next mount; closing is the reset.
  usePeriodSheet().close()
  vi.unstubAllGlobals()
})

describe('the period sheet', () => {
  it('renders the create form with two minute-precision date fields in dd/mm/yyyy', async () => {
    installMockBridge(answerPeriods())

    await openSheet('/', 'New on-call')

    const text = sheet()?.textContent ?? ''

    expect(sheet()?.querySelector('.app-dialog__title')?.textContent).toBe('New on-call period')
    expect(text).toContain('Start')
    expect(text).toContain('End')
    // The two range fields carry a time as well as the day: `granularity="minute"`.
    expect(text.match(/dd\/mm\/yyyy,\s*––:––/g)).toHaveLength(2)
    // The holiday row's date is a day: no time segments.
    expect(text).toContain('dd/mm/yyyy')
    expect(text).toContain('Create period')
    expect(text).toContain('Cancel')
  })

  it('renders the edit form from the stored period, holidays included', async () => {
    installMockBridge(answerPeriods())

    await openSheet(`/oncall/${PERIOD.id}`, 'Edit')

    const text = sheet()?.textContent ?? ''

    expect(sheet()?.querySelector('.app-dialog__title')?.textContent).toBe('Edit on-call period')
    expect(text).toContain('06/01/2026')
    expect(text).toContain('07/01/2026')
    expect(text).toContain('Delete…')
    expect(text).toContain('Save changes')

    // The holiday names are input values, so they are read off the inputs rather than the text.
    const values = [...(sheet()?.querySelectorAll('input') ?? [])].map(
      (input) => (input as HTMLInputElement).value
    )

    expect(values).toContain('Epiphany')
    expect(values).toContain('Company day')
  })

  it('keeps the sheet up when the form refuses the save, with the complaint on the input', async () => {
    installMockBridge(answerPeriods())

    await openSheet('/', 'New on-call')

    ;(sheet()?.querySelector('[data-test="period-save"]') as HTMLElement | null)?.click()
    await flushPromises()

    expect(sheet()).not.toBeNull()
    expect(sheet()?.textContent).toContain('Choose the start date and time.')
  })

  it('closes on Cancel without writing anything', async () => {
    installMockBridge(answerPeriods())

    await openSheet('/', 'New on-call')

    const cancel = [...(sheet()?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === 'Cancel'
    )

    cancel?.click()
    await flushPromises()

    expect(sheet()).toBeNull()
  })
})
