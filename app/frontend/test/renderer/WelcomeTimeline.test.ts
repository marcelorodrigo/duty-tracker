import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriod } from '~/contract/on-call-period'
import WelcomeTimeline from '~/components/WelcomeTimeline.vue'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import {
  FEBRUARY_PERIOD,
  LATER_PERIOD,
  NOW,
  OLDER_PAST_PERIOD,
  OLDER_PAST_PERIOD_2,
  OLDER_PAST_PERIOD_3,
  PAST_PERIOD,
  SCHEDULED_PERIOD
} from './support/data'

async function mountWelcome(options: {
  now?: string
  upcoming?: readonly OnCallPeriod[]
  past?: readonly OnCallPeriod[]
} = {}) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/')
  await router.isReady()

  const wrapper = mount(WelcomeTimeline, {
    global: { plugins: appPlugins([router]) },
    props: {
      now: options.now ?? NOW.now,
      upcoming: options.upcoming ?? [],
      past: options.past ?? []
    },
    attachTo: document.body
  })

  await flushPromises()

  return { wrapper, router }
}

function buttonsNamed(wrapper: Awaited<ReturnType<typeof mountWelcome>>['wrapper'], label: string) {
  return wrapper.findAll('button').filter((button) => button.text().trim() === label)
}

afterEach(() => {
  usePeriodSheet().close()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('WelcomeTimeline', () => {
  it('shows the off-call header, Today marker and upcoming periods grouped by month', async () => {
    const { wrapper } = await mountWelcome({
      upcoming: [SCHEDULED_PERIOD, LATER_PERIOD, FEBRUARY_PERIOD]
    })

    expect(wrapper.get('h1').text()).toBe('Off call')
    expect(wrapper.text()).toContain(
      'No on-call period is in progress. Next handover 12 Jan 2026 14:00 — in 5 days.'
    )

    const today = wrapper.get('[data-test="welcome-today"]')

    expect(today.text()).toContain('Wed')
    expect(today.text()).toContain('7')
    expect(today.text()).toContain('Jan')
    expect(today.text()).toContain('Today · 7 Jan 2026 09:00')
    expect(today.text()).toContain('5 days off call before the next handover')

    expect(wrapper.findAll('h2').map((heading) => heading.text())).toEqual([
      'January 2026',
      'February 2026'
    ])

    const rows = wrapper.findAll('[data-test="welcome-upcoming-period"]')

    expect(rows.map((row) => row.attributes('href'))).toEqual([
      '/oncall/3',
      '/oncall/4',
      '/oncall/5'
    ])

    const first = rows[0]!

    expect(first.text()).toContain('12 Jan 2026 – 19 Jan 2026')
    expect(first.text()).toContain('Scheduled')
    expect(first.text()).toContain('Next handover')
    expect(first.text()).toContain('12 Jan 2026 14:00 → 19 Jan 2026 14:00')
    expect(first.text()).toContain('7 days')
    expect(first.text()).toContain('Mon')
    expect(first.text()).toContain('12')

    expect(rows[1]!.text()).not.toContain('Next handover')
    expect(rows[1]!.text()).toContain('incident.io')
    expect(rows[2]!.text()).toContain('Company day · 5 Feb 2026')

    // The rows are one link each: no interactive control nested inside an anchor.
    expect(wrapper.findAll('a button')).toHaveLength(0)
  })

  it('opens the period sheet from New period and sends Browse periods to the ledger', async () => {
    const { wrapper } = await mountWelcome({ upcoming: [SCHEDULED_PERIOD] })

    const newPeriod = buttonsNamed(wrapper, 'New period')[0]

    expect(newPeriod).toBeDefined()
    await newPeriod?.trigger('click')
    expect(usePeriodSheet().open.value).toBe(true)

    const browse = wrapper.get('a[href="/periods"]')

    expect(browse.text()).toBe('Browse periods')
    expect(browse.classes()).toEqual(
      expect.arrayContaining(['app-button', 'app-button--secondary'])
    )
    expect(browse.find('svg').exists()).toBe(true)
  })

  it('caps Earlier at three ended periods and links to the ledger for the rest', async () => {
    const { wrapper } = await mountWelcome({
      upcoming: [SCHEDULED_PERIOD],
      past: [PAST_PERIOD, OLDER_PAST_PERIOD, OLDER_PAST_PERIOD_2, OLDER_PAST_PERIOD_3]
    })

    const rows = wrapper.findAll('[data-test="welcome-past-period"]')

    expect(rows.map((row) => row.attributes('href'))).toEqual([
      '/oncall/2',
      '/oncall/6',
      '/oncall/7'
    ])
    expect(rows[0]!.text()).toContain('29 Dec 2025 – 5 Jan 2026')
    expect(rows[0]!.text()).toContain('Ended')
    expect(rows[0]!.text()).toContain('Ended 2 days ago')
    expect(rows[0]!.text()).toContain('7 days')
    expect(rows[0]!.text()).toContain('New Year’s Day · 1 Jan 2026')

    const allPeriods = wrapper.get('[data-test="welcome-all-periods"]')

    expect(allPeriods.attributes('href')).toBe('/periods')
    expect(allPeriods.text()).toContain('All periods')
  })

  it('omits the All periods link when every ended period is already shown', async () => {
    const { wrapper } = await mountWelcome({
      past: [PAST_PERIOD, OLDER_PAST_PERIOD, OLDER_PAST_PERIOD_2]
    })

    expect(wrapper.findAll('[data-test="welcome-past-period"]')).toHaveLength(3)
    expect(wrapper.find('[data-test="welcome-all-periods"]').exists()).toBe(false)
  })

  it('shows the no-upcoming panel and keeps Earlier when only past periods exist', async () => {
    const { wrapper } = await mountWelcome({ past: [PAST_PERIOD] })

    expect(wrapper.get('h1').text()).toBe('Off call')
    expect(wrapper.text()).toContain(
      'No on-call period is in progress. Nothing is scheduled yet.'
    )
    expect(wrapper.get('[data-test="welcome-today"]').text()).toContain('No upcoming handover')

    const empty = wrapper.get('[data-test="welcome-no-upcoming"]')

    expect(empty.text()).toContain('No upcoming periods')
    expect(wrapper.findAll('[data-test="welcome-upcoming-period"]')).toHaveLength(0)
    expect(wrapper.findAll('[data-test="welcome-past-period"]')).toHaveLength(1)
    expect(buttonsNamed(wrapper, 'New period')).toHaveLength(2)
  })

  it('says tomorrow and one day off call when the next handover is one day away', async () => {
    const tomorrow: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 20,
      startDateTime: '2026-01-08T14:00:00',
      endDateTime: '2026-01-15T14:00:00'
    }
    const { wrapper } = await mountWelcome({ upcoming: [tomorrow] })

    expect(wrapper.text()).toContain('Next handover 8 Jan 2026 14:00 — tomorrow.')
    expect(wrapper.get('[data-test="welcome-today"]').text()).toContain(
      '1 day off call before the next handover'
    )
  })

  it('says today and Next handover today when the handover is later the same day', async () => {
    const laterToday: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 21,
      startDateTime: '2026-01-07T14:00:00',
      endDateTime: '2026-01-14T14:00:00'
    }
    const { wrapper } = await mountWelcome({ upcoming: [laterToday] })

    expect(wrapper.text()).toContain('Next handover 7 Jan 2026 14:00 — today.')
    expect(wrapper.get('[data-test="welcome-today"]').text()).toContain('Next handover today')
  })

  it('shows hours, not zero days, for periods shorter than a day', async () => {
    const shortDay: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 22,
      startDateTime: '2026-01-08T09:00:00',
      endDateTime: '2026-01-08T17:00:00'
    }
    const overnight: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 23,
      startDateTime: '2026-01-09T23:00:00',
      endDateTime: '2026-01-10T01:00:00'
    }
    const ninetyMinutes: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 24,
      startDateTime: '2026-01-11T10:00:00',
      endDateTime: '2026-01-11T11:30:00'
    }
    const { wrapper } = await mountWelcome({ upcoming: [shortDay, overnight, ninetyMinutes] })
    const rows = wrapper.findAll('[data-test="welcome-upcoming-period"]')

    expect(rows[0]!.text()).toContain('8 h')
    expect(rows[0]!.text()).not.toContain('0 days')
    expect(rows[1]!.text()).toContain('2 h')
    expect(rows[1]!.text()).not.toContain('1 day')
    expect(rows[2]!.text()).toContain('1 h 30 min')
  })

  it('keeps a period one second short of a day as 23 h 59 min, not 1 day', async () => {
    const almostDay: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 26,
      startDateTime: '2026-01-12T00:00:59',
      endDateTime: '2026-01-13T00:00:00'
    }
    const { wrapper } = await mountWelcome({ upcoming: [almostDay] })
    const row = wrapper.get('[data-test="welcome-upcoming-period"]')

    expect(row.text()).toContain('23 h 59 min')
    expect(row.text()).not.toContain('1 day')
  })

  it('falls back to the date when a holiday has no name', async () => {
    const unnamedHoliday: OnCallPeriod = {
      ...SCHEDULED_PERIOD,
      id: 25,
      holidays: [{ date: '2026-01-15', name: '' }]
    }
    const { wrapper } = await mountWelcome({ upcoming: [unnamedHoliday] })

    expect(wrapper.get('[data-test="welcome-upcoming-period"]').text()).toContain(
      'Holiday 15 Jan 2026'
    )
  })

  it('marks the decorative rail dots and chevrons hidden from assistive technology', async () => {
    const { wrapper } = await mountWelcome({
      upcoming: [SCHEDULED_PERIOD],
      past: [PAST_PERIOD]
    })
    const dots = wrapper.findAll('.app-welcome__dot')
    const chevrons = wrapper.findAll('.app-welcome__chevron')

    expect(dots.length).toBeGreaterThan(0)
    expect(chevrons.length).toBeGreaterThan(0)
    expect(dots.every((dot) => dot.attributes('aria-hidden') === 'true')).toBe(true)
    expect(chevrons.every((chevron) => chevron.attributes('aria-hidden') === 'true')).toBe(true)
  })
})
