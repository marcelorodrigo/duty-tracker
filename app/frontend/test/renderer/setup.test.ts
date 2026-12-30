import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { CalendarFeedPreview } from '../../src/contract/calendar-feed'
import type { EngineerProfile } from '../../src/contract/profile'
import type { ThemeSettings } from '../../src/contract/theme'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PROFILE } from './support/data'
import {
  SET_UP,
  failure,
  installMockBridge,
  recording,
  success,
  type BridgeHandler
} from './support/mock-bridge'

/**
 * The first run (#504): a four-step guided deck inside the setup gate.
 *
 * Mounted through `App` because the whole of it is the shell's decision: the wizard appears instead of
 * the home screen, and each way out (`Skip for now`, `Finish and open Duty Tracker`) ends with
 * `setup:complete` and the app in place of the wizard.
 */
const DUE = success({ completed: false, completedAt: null })
const STAMP = '2026-01-05T14:00'
const RECORDED = success({ completed: true, completedAt: STAMP })

const FEED_URL = 'https://app.incident.io/api/schedule_feeds/161e6f2bb1a820d5defe428c.ics'

const THEME: ThemeSettings = { preference: 'system' }

const PREVIEW: CalendarFeedPreview = {
  upcoming: [
    {
      startDateTime: '2026-01-05T09:00:00',
      endDateTime: '2026-01-12T09:00:00',
      summary: 'Primary On-Call (Core Platform)'
    },
    {
      startDateTime: '2026-01-19T09:00:00',
      endDateTime: '2026-01-26T09:00:00',
      summary: 'Primary On-Call (Core Platform)'
    },
    {
      startDateTime: '2026-02-02T09:00:00',
      endDateTime: '2026-02-09T09:00:00',
      summary: 'Primary On-Call (Core Platform)'
    },
    {
      startDateTime: '2026-02-16T09:00:00',
      endDateTime: '2026-02-23T09:00:00',
      summary: 'Fourth shift'
    }
  ],
  past: [
    {
      startDateTime: '2025-12-22T09:00:00',
      endDateTime: '2025-12-29T09:00:00',
      summary: 'Past shift'
    }
  ]
}

/** The screens behind the gate: what the home screen reads once the app, not the wizard, is shown. */
const APP_READS = {
  'clock:now': () => success(NOW),
  'onCallPeriods:list': () => success(HISTORY_PAGE)
}

type Wrapper = Awaited<ReturnType<typeof mount>>
type Answers = Parameters<typeof installMockBridge>[0]

function baseAnswers(extra: Answers = {}): Answers {
  return {
    'setup:status': () => DUE,
    'theme:get': () => success(THEME),
    'profile:get': () => success(PROFILE),
    ...APP_READS,
    ...extra
  }
}

/**
 * A store whose answer changes with the writes the wizard makes, the way the real one does: the record
 * is what the shell re-reads when a write settles.
 */
function storeAnswers() {
  const state = { completed: false }

  return {
    status: () => (state.completed ? RECORDED : DUE),
    complete: () => {
      state.completed = true

      return RECORDED
    }
  }
}

/** A profile store that merges partial updates, as the operation does. */
function profileStore(initial: EngineerProfile = PROFILE) {
  let stored = initial

  return {
    get: () => success(stored),
    update: vi.fn<BridgeHandler>((payload) => {
      const next = { ...stored, ...(payload as Partial<EngineerProfile>) }

      stored = {
        ...next,
        hourlyRate: Number(next.hourlyRate).toFixed(2),
        standbyWeekdaySaturdayPercentage: Number(next.standbyWeekdaySaturdayPercentage).toFixed(5),
        standbyWeekdaySundayHolidayPercentage: Number(
          next.standbyWeekdaySundayHolidayPercentage
        ).toFixed(5)
      }

      return success(stored)
    })
  }
}

async function mountApp(): Promise<Wrapper> {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/')
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
}

function goToStep(wrapper: Wrapper, step: 'appearance' | 'compensation' | 'feed' | 'finish'): Promise<void> {
  return wrapper.get(`[data-test="step-${step}"]`).trigger('click')
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the first-run onboarding wizard', () => {
  it('shows the guided onboarding deck instead of the home screen while setup is due', async () => {
    installMockBridge(baseAnswers())

    const wrapper = await mountApp()

    expect(wrapper.find('[data-test="setup-wizard"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Welcome to Duty Tracker')
    expect(wrapper.text()).toContain('1. Appearance')
    expect(wrapper.text()).toContain('2. Compensation')
    expect(wrapper.text()).toContain('3. incident.io')
    expect(wrapper.text()).toContain('4. Finish')
    expect(wrapper.text()).toContain('Included defaults')
    expect(wrapper.text()).toContain('Jumbo Logistics Works Council Agreement (WCA)')
    expect(wrapper.text()).toContain('local database')
    expect(wrapper.text()).not.toContain('SQLite')

    // No shell around an app that is not set up yet.
    expect(wrapper.find('.app-shell').exists()).toBe(false)
    expect(wrapper.find('.app-shell__sidebar').exists()).toBe(false)

    // The band is reserved so the window can still be dragged, and it holds no control.
    const band = wrapper.get('[data-test="setup-band"]')

    expect(band.text()).toBe('')
    expect(band.findAll('a, button, input, [tabindex]')).toHaveLength(0)
    expect(wrapper.text()).not.toContain('No on-call period yet')
  })

  it('shows the app when the store says setup is already behind it', async () => {
    installMockBridge(baseAnswers({ 'setup:status': () => SET_UP }))

    const wrapper = await mountApp()

    expect(wrapper.get('.app-shell__lockup').text()).toContain('Duty Tracker')
    expect(wrapper.find('[data-test="current-workspace"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="setup-wizard"]').exists()).toBe(false)
  })

  it('applies the appearance choice on the first step', async () => {
    let stored: ThemeSettings = THEME
    const setTheme = vi.fn<BridgeHandler>((payload) => {
      stored = payload as ThemeSettings

      return success(stored)
    })

    installMockBridge(
      baseAnswers({
        'theme:get': () => success(stored),
        'theme:set': setTheme
      })
    )

    const wrapper = await mountApp()

    expect(wrapper.get('[data-test="theme-system"]').attributes('aria-pressed')).toBe('true')

    await wrapper.get('[data-test="theme-dark"]').trigger('click')
    await flushPromises()

    expect(setTheme).toHaveBeenCalledWith({ preference: 'dark' })
    expect(wrapper.get('[data-test="theme-dark"]').attributes('aria-pressed')).toBe('true')
  })

  it('records the setup with the shipped defaults when it is skipped', async () => {
    const store = storeAnswers()
    const complete = vi.fn<BridgeHandler>(store.complete)
    const update = recording(success(PROFILE))

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': complete,
        'profile:update': update
      })
    )

    const wrapper = await mountApp()

    await wrapper.get('[data-test="skip"]').trigger('click')
    await flushPromises()

    expect(complete).toHaveBeenCalledOnce()
    expect(update).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="setup-wizard"]').exists()).toBe(false)
    expect(wrapper.get('.app-shell__lockup').text()).toContain('Duty Tracker')
  })

  it('asks for the hourly rate before writing anything on the compensation step', async () => {
    const store = storeAnswers()
    const update = recording(success(PROFILE))

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': vi.fn<BridgeHandler>(store.complete),
        'profile:update': update
      })
    )

    const wrapper = await mountApp()

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(update).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Enter your hourly rate, such as 42.50.')
    expect(wrapper.text()).toContain('Hourly rate and standby')
  })

  it('saves only the compensation fields when the compensation step advances', async () => {
    const store = storeAnswers()
    const update = recording(success(PROFILE))

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': vi.fn<BridgeHandler>(store.complete),
        'profile:update': update
      })
    )

    const wrapper = await mountApp()

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="standby-weekday"]').element)
      .toHaveProperty('value', '0.06700')
    expect(wrapper.get('[data-test="standby-sunday"]').element)
      .toHaveProperty('value', '0.08400')

    await wrapper.get('[data-test="hourly-rate"]').setValue('42.5')
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({
      hourlyRate: '42.5',
      standbyWeekdaySaturdayPercentage: '0.06700',
      standbyWeekdaySundayHolidayPercentage: '0.08400'
    })
    expect(wrapper.text()).toContain('incident.io calendar')
  })

  it('warns inline about a high hourly rate without blocking the step', async () => {
    const update = recording(success(PROFILE))

    installMockBridge(baseAnswers({ 'profile:update': update }))

    const wrapper = await mountApp()

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="hourly-rate"]').setValue('250')

    expect(wrapper.get('[data-test="high-rate"]').text()).toContain('Confirm €250/h')

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({
      hourlyRate: '250.00',
      standbyWeekdaySaturdayPercentage: '0.06700',
      standbyWeekdaySundayHolidayPercentage: '0.08400'
    })
  })

  it('sends the seeded 1.00 hourly rate so the backend refuses it', async () => {
    const update = vi.fn<BridgeHandler>(() =>
      failure('INVALID_HOURLY_RATE', 'Hourly rate must be greater than 1', [
        { field: 'hourlyRate', message: 'Hourly rate must be greater than 1' }
      ])
    )

    installMockBridge(baseAnswers({ 'profile:update': update }))

    const wrapper = await mountApp()

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="hourly-rate"]').setValue('1.00')
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({
      hourlyRate: '1.00',
      standbyWeekdaySaturdayPercentage: '0.06700',
      standbyWeekdaySundayHolidayPercentage: '0.08400'
    })
    expect(wrapper.text()).toContain('Hourly rate must be greater than 1')
    expect(wrapper.text()).toContain('Hourly rate and standby')
  })

  it('stays on the compensation step when the profile write is refused', async () => {
    const store = storeAnswers()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': complete,
        'profile:update': () =>
          failure('VALIDATION_FAILED', 'The request is invalid', [
            { field: 'hourlyRate', message: 'Hourly rate must be greater than 1.00' }
          ])
      })
    )

    const wrapper = await mountApp()

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="hourly-rate"]').setValue('0.5')
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(complete).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Hourly rate must be greater than 1.00')
    expect(wrapper.text()).toContain('Hourly rate and standby')
    expect(wrapper.find('.app-shell').exists()).toBe(false)
  })

  it('previews a feed URL and shows only the next three upcoming shifts', async () => {
    const profile = profileStore()
    const preview = recording(success(PREVIEW))

    installMockBridge(
      baseAnswers({
        'profile:get': profile.get,
        'profile:update': profile.update,
        'calendarFeed:preview': preview
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()

    const input = wrapper.get('[data-test="feed-url"]')

    await input.setValue(FEED_URL)
    await wrapper.get('[data-test="preview-feed"]').trigger('click')
    await flushPromises()

    expect(profile.update).toHaveBeenCalledWith({ calendarFeedUrl: FEED_URL })
    expect(preview).toHaveBeenCalledOnce()
    expect(wrapper.get('[data-test="feed-verified"]').text()).toContain('Found 4 upcoming shifts ready to sync.')
    expect(wrapper.text()).toContain('Next 3 upcoming shifts (Europe/Amsterdam)')

    const shifts = wrapper.findAll('[data-test="upcoming-shift"]')

    expect(shifts).toHaveLength(3)
    expect(shifts[0]!.text()).toContain('Primary On-Call (Core Platform)')
    expect(shifts[0]!.text()).toContain('5 Jan 2026 09:00 → 12 Jan 2026 09:00')
    expect(wrapper.text()).not.toContain('Fourth shift')
    expect(wrapper.text()).not.toContain('Past shift')
  })

  it('rejects a non-incident.io feed URL under the input', async () => {
    const preview = recording(success(PREVIEW))

    installMockBridge(
      baseAnswers({
        'profile:update': () =>
          failure('VALIDATION_FAILED', 'The request is invalid', [
            { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
          ]),
        'calendarFeed:preview': preview
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="feed-url"]').setValue('https://example.com/feed.ics')
    await wrapper.get('[data-test="preview-feed"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Calendar feed URL host must be app.incident.io')
    expect(preview).not.toHaveBeenCalled()
  })

  it('shows the backend error when an invalid URL blur auto-save is refused', async () => {
    const update = recording(
      failure('INVALID_CALENDAR_FEED_URL', 'Calendar feed URL host must be app.incident.io', [
        { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
      ])
    )

    installMockBridge(baseAnswers({ 'profile:update': update }))

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="feed-url"]').setValue('https://example.com/feed.ics')
    await wrapper.get('[data-test="feed-url"]').trigger('focusout')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({ calendarFeedUrl: 'https://example.com/feed.ics' })
    expect(wrapper.text()).toContain('Calendar feed URL host must be app.incident.io')
  })

  it('lets Clear win when focus leaves the URL field for the Clear button', async () => {
    const OTHER_URL = 'https://app.incident.io/other.ics'
    const profile = profileStore({ ...PROFILE, calendarFeedUrl: FEED_URL })

    installMockBridge(
      baseAnswers({
        'profile:get': profile.get,
        'profile:update': profile.update,
        'calendarFeed:preview': () => success(PREVIEW)
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()

    const input = wrapper.get('[data-test="feed-url"]')
    const clear = wrapper.get('[data-test="clear-feed"]')

    await input.setValue(OTHER_URL)
    await clear.trigger('pointerdown')
    await input.trigger('focusout')
    await clear.trigger('pointerup')
    await clear.trigger('click')
    await flushPromises()

    expect(profile.update).toHaveBeenCalledOnce()
    expect(profile.update).toHaveBeenCalledWith({ calendarFeedUrl: '' })
    expect(wrapper.get('[data-test="feed-url"]').element).toHaveProperty('value', '')
  })

  it('restores the saved URL and keeps Clear available when clearing fails', async () => {
    const update = recording(
      failure('VALIDATION_FAILED', 'The request is invalid', [
        { field: 'calendarFeedUrl', message: 'Could not clear feed URL' }
      ])
    )

    installMockBridge(
      baseAnswers({
        'profile:get': () => success({ ...PROFILE, calendarFeedUrl: FEED_URL }),
        'profile:update': update,
        'calendarFeed:preview': () => success(PREVIEW)
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="clear-feed"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({ calendarFeedUrl: '' })
    expect(wrapper.get('[data-test="feed-url"]').element).toHaveProperty('value', FEED_URL)
    expect(wrapper.find('[data-test="clear-feed"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Could not clear feed URL')
  })

  it('waits for a pending feed save on Next and stays on Step 3 when it fails', async () => {
    const update = recording(
      failure('INVALID_CALENDAR_FEED_URL', 'Calendar feed URL host must be app.incident.io', [
        { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
      ])
    )

    installMockBridge(baseAnswers({ 'profile:update': update }))

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="feed-url"]').setValue('https://example.com/feed.ics')
    await wrapper.get('[data-test="feed-url"]').trigger('focusout')
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({ calendarFeedUrl: 'https://example.com/feed.ics' })
    expect(wrapper.text()).toContain('incident.io calendar')
    expect(wrapper.text()).toContain('Calendar feed URL host must be app.incident.io')

    await wrapper.get('[data-test="skip-feed"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Review and finish')
  })

  it('previews automatically when a valid URL is pasted and keeps focus in the field', async () => {
    const profile = profileStore()
    const preview = recording(success(PREVIEW))

    installMockBridge(
      baseAnswers({
        'profile:get': profile.get,
        'profile:update': profile.update,
        'calendarFeed:preview': preview
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()

    const input = wrapper.get('[data-test="feed-url"]')

    ;(input.element as HTMLInputElement).focus()
    await input.setValue(FEED_URL)
    await input.trigger('paste')

    await vi.waitFor(() => expect(profile.update).toHaveBeenCalledWith({ calendarFeedUrl: FEED_URL }))
    await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce())
    expect(document.activeElement).toBe(input.element)
  })

  it('previews automatically on blur when the feed has not been previewed yet', async () => {
    const profile = profileStore()
    const preview = recording(success(PREVIEW))

    installMockBridge(
      baseAnswers({
        'profile:get': profile.get,
        'profile:update': profile.update,
        'calendarFeed:preview': preview
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()

    const input = wrapper.get('[data-test="feed-url"]')

    await input.setValue(FEED_URL)
    await input.trigger('focusout')

    await vi.waitFor(() => expect(profile.update).toHaveBeenCalledWith({ calendarFeedUrl: FEED_URL }))
    await vi.waitFor(() => expect(preview).toHaveBeenCalledOnce())

    // A second blur must not preview an already previewed URL again.
    await input.trigger('focusout')
    await flushPromises()

    expect(preview).toHaveBeenCalledOnce()
  })

  it('shows a preview failure inline and still allows skipping the feed', async () => {
    const profile = profileStore()

    installMockBridge(
      baseAnswers({
        'profile:get': profile.get,
        'profile:update': profile.update,
        'calendarFeed:preview': () =>
          failure('CALENDAR_FEED_FETCH', 'Failed to fetch calendar feed')
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="feed-url"]').setValue(FEED_URL)
    await wrapper.get('[data-test="preview-feed"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="feed-error"]').text()).toContain(
      'The feed could not be fetched'
    )
    expect(wrapper.find('[data-test="feed-verified"]').exists()).toBe(false)

    await wrapper.get('[data-test="skip-feed"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Review and finish')
  })

  it('reviews a connected feed in the summary before finishing', async () => {
    installMockBridge(
      baseAnswers({
        'profile:get': () => success({ ...PROFILE, calendarFeedUrl: FEED_URL }),
        'calendarFeed:preview': () => success(PREVIEW)
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'finish')
    await flushPromises()

    expect(wrapper.text()).toContain('Connected (4 shifts)')
  })

  it('keeps the saved feed in the summary while a draft URL is unsaved', async () => {
    installMockBridge(
      baseAnswers({
        'profile:get': () => success({ ...PROFILE, calendarFeedUrl: FEED_URL }),
        'calendarFeed:preview': () => success(PREVIEW)
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="feed-url"]').setValue('https://app.incident.io/draft.ics')
    await goToStep(wrapper, 'finish')
    await flushPromises()

    expect(wrapper.text()).toContain('Connected (4 shifts)')
    expect(wrapper.text()).toContain('Draft feed URL not saved.')
    expect(wrapper.text()).not.toContain('Not connected')
  })

  it('reports a saved feed whose preview failed separately in the summary', async () => {
    installMockBridge(
      baseAnswers({
        'profile:get': () => success({ ...PROFILE, calendarFeedUrl: FEED_URL }),
        'calendarFeed:preview': () =>
          failure('CALENDAR_FEED_FETCH', 'Failed to fetch calendar feed')
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'finish')
    await flushPromises()

    expect(wrapper.text()).toContain('Connected')
    expect(wrapper.text()).toContain('Preview failed:')
    expect(wrapper.text()).not.toContain('Not connected')
  })

  it('clears the saved feed URL when Clear is clicked', async () => {
    const profile = profileStore({ ...PROFILE, calendarFeedUrl: FEED_URL })

    installMockBridge(
      baseAnswers({
        'profile:get': profile.get,
        'profile:update': profile.update,
        'calendarFeed:preview': () => success(PREVIEW)
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()
    await wrapper.get('[data-test="clear-feed"]').trigger('click')
    await flushPromises()

    expect(profile.update).toHaveBeenCalledWith({ calendarFeedUrl: '' })
    expect(wrapper.get('[data-test="feed-url"]').element).toHaveProperty('value', '')
    expect(wrapper.find('[data-test="feed-verified"]').exists()).toBe(false)
  })

  it('reviews the configured values and saves unsaved compensation before finishing', async () => {
    const store = storeAnswers()
    const profile = profileStore()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': complete,
        'profile:get': profile.get,
        'profile:update': profile.update
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'compensation')
    await flushPromises()
    await wrapper.get('[data-test="hourly-rate"]').setValue('42.50')

    // Jump straight to Finish using the step tab.
    await goToStep(wrapper, 'finish')
    await flushPromises()

    expect(wrapper.text()).toContain('Review and finish')
    expect(wrapper.text()).toContain('Hourly rate')
    expect(wrapper.text()).toContain('€42.50 / h')
    expect(wrapper.text()).toContain('Not connected')
    expect(wrapper.text()).toContain('local database')

    await wrapper.get('[data-test="finish"]').trigger('click')
    await flushPromises()

    expect(profile.update).toHaveBeenCalledWith({
      hourlyRate: '42.50',
      standbyWeekdaySaturdayPercentage: '0.06700',
      standbyWeekdaySundayHolidayPercentage: '0.08400'
    })
    expect(complete).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-test="setup-wizard"]').exists()).toBe(false)
    expect(wrapper.get('.app-shell__lockup').text()).toContain('Duty Tracker')
  })

  it('does not save the compensation again when Finish follows a successful Step 2 save', async () => {
    const store = storeAnswers()
    const profile = profileStore()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': complete,
        'profile:get': profile.get,
        'profile:update': profile.update
      })
    )

    const wrapper = await mountApp()

    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="hourly-rate"]').setValue('42.5')
    await wrapper.get('[data-test="next"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="skip-feed"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="finish"]').trigger('click')
    await flushPromises()

    expect(profile.update).toHaveBeenCalledOnce()
    expect(complete).toHaveBeenCalledOnce()
  })

  it('returns to the compensation step with errors when Finish is pressed with an invalid rate', async () => {
    const store = storeAnswers()
    const profile = profileStore()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': complete,
        'profile:get': profile.get,
        'profile:update': profile.update
      })
    )

    const wrapper = await mountApp()

    await goToStep(wrapper, 'finish')
    await flushPromises()

    expect(wrapper.text()).toContain('Not set')

    await wrapper.get('[data-test="finish"]').trigger('click')
    await flushPromises()

    expect(profile.update).not.toHaveBeenCalled()
    expect(complete).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Hourly rate and standby')
    expect(wrapper.text()).toContain('Enter your hourly rate, such as 42.50.')
  })

  it('lets Step 3 skip the optional feed and reach Finish', async () => {
    installMockBridge(baseAnswers())

    const wrapper = await mountApp()

    await goToStep(wrapper, 'feed')
    await flushPromises()

    expect(wrapper.find('[data-test="skip-feed"]').exists()).toBe(true)

    await wrapper.get('[data-test="skip-feed"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).toContain('Review and finish')
  })

  it('stays on the wizard when the setup could not be recorded', async () => {
    const store = storeAnswers()

    installMockBridge(
      baseAnswers({
        'setup:status': store.status,
        'setup:complete': () => failure('INTERNAL', 'the store could not be written')
      })
    )

    const wrapper = await mountApp()

    await wrapper.get('[data-test="skip"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-test="setup-wizard"]').exists()).toBe(true)
    expect(wrapper.find('.app-shell').exists()).toBe(false)
  })

  it('says so, and offers the read again, when the status cannot be read', async () => {
    installMockBridge(
      baseAnswers({
        'setup:status': () => failure('INTERNAL', 'the store could not be read')
      })
    )

    const wrapper = await mountApp()

    expect(wrapper.get('[data-test="setup-error"]').text()).toContain(
      'the store could not be read'
    )
    expect(wrapper.text()).toContain('Try again')
  })
})
