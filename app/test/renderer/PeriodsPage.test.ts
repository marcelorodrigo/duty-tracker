import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import PeriodsPage from '~/pages/PeriodsPage.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PERIOD, SCHEDULED_PERIOD } from './support/data'
import {
  failure,
  installMockBridge,
  recording,
  success,
  type BridgeHandler
} from './support/mock-bridge'

/**
 * `Periods` (#611): every period as one ledger under a sticky header, sorted by the `Start ▾` column
 * header, with the row's `…` menu for `Open`, `Edit…` and `Delete…` and no money column.
 *
 * Sorting is the header's, so the suite drives the header's button and reads the sort the operation
 * was asked for; paging is the list's, so the suite asserts the absence of a pager and a count
 * rather than a page size.
 */
async function mountPeriodsPage(extra: Partial<Record<string, BridgeHandler>> = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/periods')
  await router.isReady()

  installMockBridge({
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    ...extra
  })

  const wrapper = mount(PeriodsPage, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return { wrapper, router }
}

function rowOf(wrapper: Awaited<ReturnType<typeof mountPeriodsPage>>['wrapper'], id: number) {
  return wrapper.get(`a[href="/oncall/${id}"]`).element.closest('tr')
}

/** A menu item lives in the popup, which the part renders in the top layer. */
function menuItem(label: string): HTMLElement | undefined {
  return [...document.body.querySelectorAll<HTMLElement>('[data-slot="menu-item"]')].find(
    (item) => item.textContent?.trim() === label
  )
}

async function openRowMenu(
  wrapper: Awaited<ReturnType<typeof mountPeriodsPage>>['wrapper'],
  periodId: number
) {
  const trigger = wrapper
    .findAll('[data-slot="menu-trigger"]')
    .find((button) => button.attributes('aria-label')?.includes(rowOfPeriod(wrapper, periodId)))
  expect(trigger).toBeDefined()
  await trigger?.trigger('click')
  await flushPromises()
}

/** The start label the row's menu names itself with. */
function rowOfPeriod(
  wrapper: Awaited<ReturnType<typeof mountPeriodsPage>>['wrapper'],
  periodId: number
): string {
  return wrapper.get(`a[href="/oncall/${periodId}"]`).text()
}

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('the ledger', () => {
  it('lists scheduled, active and ended periods as one table, newest first', async () => {
    const { wrapper } = await mountPeriodsPage()
    const rows = wrapper.findAll('tbody tr')

    expect(rows).toHaveLength(3)
    // The last header is the row actions' unnamed 44 px column.
    expect(wrapper.findAll('thead th').slice(0, 4).map((head) => head.text())).toEqual([
      'Start',
      'End',
      'Status',
      'Holidays'
    ])

    // The row's range is the link, and its Start cell carries the whole handover timestamp.
    expect(wrapper.get('a[href="/oncall/1"]').text()).toBe('5 Jan 2026 14:00')
    expect(rowOf(wrapper, 1)?.textContent).toContain('12 Jan 2026 14:00')
    expect(rowOf(wrapper, 1)?.textContent).toContain('Active')
    expect(rowOf(wrapper, 1)?.textContent).toContain('Epiphany, Company day')
    // A period with no holiday prints the em dash, never an empty box.
    expect(rowOf(wrapper, SCHEDULED_PERIOD.id)?.textContent).toContain('—')
  })

  it('prints no money column', async () => {
    const { wrapper } = await mountPeriodsPage()

    expect(wrapper.findAll('thead th').map((head) => head.text())).not.toContain('Earnings')
    expect(wrapper.text()).not.toContain('€')
  })

  it('sorts from the Start header, and has no sort control above the table', async () => {
    const list = recording(success(HISTORY_PAGE))

    const { wrapper } = await mountPeriodsPage({ 'onCallPeriods:list': list })

    expect(list.mock.calls[0]?.[0]).toMatchObject({ page: 0, sort: '-startDateTime' })
    expect(wrapper.find('select').exists()).toBe(false)

    const start = wrapper.get('thead th')
    const control = wrapper.get('[data-test="sort-startLabel"]')

    expect(start.attributes('aria-sort')).toBe('descending')
    expect(control.text()).toContain('Start')

    await control.trigger('click')
    await flushPromises()

    // The header asks the screen, and the screen asks the operation in the operation's own syntax.
    expect(list.mock.calls.at(-1)?.[0]).toMatchObject({ page: 0, sort: 'startDateTime' })
    expect(wrapper.get('thead th').attributes('aria-sort')).toBe('ascending')
  })

  it('never paginates on its own: no pager, no page count and no “12 of 47”', async () => {
    const { wrapper } = await mountPeriodsPage()

    expect(wrapper.text()).not.toMatch(/of \d+/)
    expect(wrapper.text()).not.toMatch(/\d+ periods/)
    expect(wrapper.findAll('button').filter((button) => /next|previous|page/i.test(button.text())))
      .toHaveLength(0)
    // The header stays put over a list that scrolls: it is the table's own sticky `thead`.
    expect(wrapper.find('thead').exists()).toBe(true)
  })

  it('shows the envelope message and offers the read again when the page cannot be read', async () => {
    const list: BridgeHandler = () => failure('INTERNAL', 'The periods could not be read')

    const { wrapper } = await mountPeriodsPage({ 'onCallPeriods:list': list })

    expect(wrapper.get('[data-test="periods-error"]').text()).toContain(
      'The periods could not be read'
    )
    expect(wrapper.text()).toContain('Try again')
  })

  it('names the empty state instead of drawing a blank table', async () => {
    const { wrapper } = await mountPeriodsPage({
      'onCallPeriods:list': () =>
        success({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 })
    })
    const empty = wrapper.get('[data-test="no-periods"]')

    expect(empty.text()).toContain('No on-call periods yet')
    expect(empty.text()).toContain(
      'A period is one handover to the next: Monday 14:00 to Monday 14:00. Create one and the ledger starts here.'
    )
    expect(wrapper.find('.app-data-display').exists()).toBe(false)
  })

  it('keeps the rows and drops the badges when the clock cannot be read', async () => {
    let clock = 0

    const { wrapper } = await mountPeriodsPage({
      'clock:now': () => {
        clock++

        return failure('INTERNAL', 'The clock is unavailable')
      }
    })

    expect(wrapper.get('[data-test="clock-error"]').text()).toContain('The clock could not be read')
    // The rows and their dates are clock-independent, so they stay; the state is not guessed.
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    expect(wrapper.find('a[href="/oncall/1"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Active')

    await wrapper.get('[data-test="clock-error"] button').trigger('click')
    await flushPromises()

    expect(clock).toBe(2)
  })

  it('opens the period sheet from the row’s Edit… so the correction keeps the ledger', async () => {
    const { wrapper, router } = await mountPeriodsPage()

    await openRowMenu(wrapper, PERIOD.id)
    menuItem('Edit…')?.click()
    await flushPromises()

    // The sheet is the window's, mounted once in `App`; the ledger asks for the stored period.
    const sheet = usePeriodSheet()

    expect(sheet.open.value).toBe(true)
    expect(sheet.period.value?.id).toBe(PERIOD.id)
    expect(router.currentRoute.value.path).toBe('/periods')

    sheet.close()
  })

  it('asks before deleting a row, and reloads the ledger after it lands', async () => {
    let deletions = 0

    const { wrapper, router } = await mountPeriodsPage({
      'onCallPeriods:list': () =>
        success(
          deletions === 0
            ? HISTORY_PAGE
            : {
                ...HISTORY_PAGE,
                content: HISTORY_PAGE.content.filter((period) => period.id !== PERIOD.id),
                totalElements: HISTORY_PAGE.totalElements - 1
              }
        ),
      'onCallPeriods:delete': () => {
        deletions++

        return success(undefined)
      }
    })

    await openRowMenu(wrapper, PERIOD.id)
    menuItem('Delete…')?.click()
    await flushPromises()

    expect(document.querySelector('.app-dialog__title')?.textContent).toBe('Delete period?')
    expect(deletions).toBe(0)

    document
      .querySelector<HTMLElement>('[data-test="period-delete-confirm"]')
      ?.click()
    await flushPromises()

    expect(deletions).toBe(1)
    expect(router.currentRoute.value.path).toBe('/periods')
    expect(wrapper.find('a[href="/oncall/1"]').exists()).toBe(false)
  })

  it('opens the row’s period from the same menu', async () => {
    const { wrapper, router } = await mountPeriodsPage()

    await openRowMenu(wrapper, PERIOD.id)
    menuItem('Open')?.click()
    await flushPromises()

    expect(router.currentRoute.value.path).toBe(`/oncall/${PERIOD.id}`)
  })
})
