import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { CalendarFeedLastRun, CalendarFeedPreview } from '../../src/contract/calendar-feed'
import type { EngineerProfile } from '../../src/contract/profile'
import type { WailsOperationName } from '~/bridge/operationNames'
import type { Result } from '../../src/contract/result'
import SettingsFeedPage from '~/pages/SettingsFeedPage.vue'
import { appRoutes } from '~/router'
import { toast } from '~/toast'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PROFILE, SCHEDULED_PERIOD } from './support/data'
import { failure, recording, success } from './support/mock-bridge'
import { installOperationsBridge } from './support/bridge'

const FEED_URL = 'https://app.incident.io/feed.ics'

const PREVIEW: CalendarFeedPreview = {
  upcoming: [
    {
      startDateTime: '2026-01-07T02:00:30',
      endDateTime: '2026-01-07T04:00:45',
      summary: 'Primary on-call'
    }
  ],
  past: [
    {
      startDateTime: '2026-01-05T16:00:00',
      endDateTime: '2026-01-06T09:00:00',
      summary: 'Backup'
    }
  ]
}

const EMPTY_FEED: CalendarFeedPreview = { upcoming: [], past: [] }
const LAST_RUN: CalendarFeedLastRun = {
  ranAt: '2026-01-05T13:00',
  imported: 2,
  updated: 1,
  skipped: 3
}

/** An answer a test can give, sync or not: the loading state needs one that settles later. */
type Answer = (payload: unknown) => Result<unknown> | Promise<Result<unknown>>

/** The bridge the screen needs, with one answer per test overridden. */
function answers(
  extra: Partial<Record<WailsOperationName, Answer>> = {}
): Partial<Record<WailsOperationName, Answer>> {
  return {
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE),
    'profile:get': () => success({ ...PROFILE, calendarFeedUrl: FEED_URL }),
    'calendarFeed:preview': () => success(PREVIEW),
    'calendarFeed:lastRun': () => success(LAST_RUN),
    ...extra
  }
}

async function mountSettingsFeedPage(
  extra: Partial<Record<WailsOperationName, Answer>> = {}
): Promise<Awaited<ReturnType<typeof mount>>> {
  const handlers = answers(extra)

  installOperationsBridge(async (channel, payload) => {
    const handler = handlers[channel]

    if (handler === undefined) {
      throw new Error(`the renderer stub does not answer ${channel}`)
    }

    return handler(payload)
  })

  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/')
  await router.isReady()

  const wrapper = mount(SettingsFeedPage, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
}

function feedUrlInput(wrapper: Awaited<ReturnType<typeof mount>>) {
  return wrapper.get('[data-test="feed-url"]')
}

/** A memoized promise a test releases by hand, to keep one operation pending. */
function deferredAction(): { promise: Promise<void>; release: () => void } {
  let release: () => void = () => undefined
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })

  return { promise, release }
}

afterEach(() => {
  toast.queue.dismiss()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the calendar feed screen', () => {
  it('pre-fills the profile\'s URL and previews the events by local time', async () => {
    const wrapper = await mountSettingsFeedPage()

    expect((feedUrlInput(wrapper).element as HTMLInputElement).value).toBe(FEED_URL)
    expect(wrapper.text()).toContain('7 Jan 2026 02:00')
    expect(wrapper.text()).toContain('Primary on-call')
    expect(wrapper.text()).toContain('5 Jan 2026 16:00')
    expect(wrapper.text()).toContain('Backup')
  })

  it('shows the last sync summary from the operation', async () => {
    const wrapper = await mountSettingsFeedPage()

    expect(wrapper.get('[data-test="last-sync"]').text()).toBe(
      'Last sync 5 Jan 2026 13:00 · 2 imported · 1 updated · 3 skipped'
    )
  })

  it('shows the never-ran copy when the last-run timestamp is empty', async () => {
    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:lastRun': () => success({ ...LAST_RUN, ranAt: '' })
    })

    expect(wrapper.get('[data-test="last-sync"]').text()).toBe('No sync has run yet.')
  })

  it('re-reads the last sync summary after a successful Refresh', async () => {
    let reads = 0
    const lastRun = vi.fn<Answer>(() => {
      reads++
      return success({ ...LAST_RUN, imported: reads })
    })
    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:lastRun': lastRun,
      'calendarFeed:sync': () => success({ imported: 0, updated: 1, skipped: 0 })
    })
    expect(lastRun).toHaveBeenCalledTimes(1)

    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await vi.waitFor(() => {
      expect(lastRun).toHaveBeenCalledTimes(2)
      expect(wrapper.get('[data-test="last-sync"]').text()).toContain('2 imported')
    })

    expect(wrapper.get('[data-test="last-sync"]').text()).toBe(
      'Last sync 5 Jan 2026 13:00 · 2 imported · 1 updated · 3 skipped'
    )
  })

  it('saves a typed URL when the field is left, which is where the preview reads it', async () => {
    const otherUrl = 'https://app.incident.io/other.ics'
    const update = recording(success<EngineerProfile>({ ...PROFILE, calendarFeedUrl: otherUrl }))
    const wrapper = await mountSettingsFeedPage({ 'profile:update': update })

    await feedUrlInput(wrapper).setValue(otherUrl)
    await feedUrlInput(wrapper).trigger('change')
    await flushPromises()

    // The request is the one field this screen owns; the operation keeps every value it omits.
    expect(update).toHaveBeenCalledWith({ calendarFeedUrl: otherUrl })
  })

  it('shows the operation\'s complaint under the URL input', async () => {
    const wrapper = await mountSettingsFeedPage({
      'profile:update': () =>
        failure('VALIDATION_FAILED', 'The request is invalid', [
          { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
        ])
    })

    await feedUrlInput(wrapper).setValue('https://example.com/feed.ics')
    await feedUrlInput(wrapper).trigger('change')
    await flushPromises()

    expect(wrapper.text()).toContain('Calendar feed URL host must be app.incident.io')
  })

  it('shows a field complaint that names another field instead of dropping it', async () => {
    const wrapper = await mountSettingsFeedPage({
      'profile:update': () =>
        failure('INVALID_PROFILE', 'At least one working day must be specified', [
          { field: 'workingDays', message: 'At least one working day must be specified' }
        ])
    })

    await feedUrlInput(wrapper).setValue('https://app.incident.io/other.ics')
    await feedUrlInput(wrapper).trigger('change')
    await flushPromises()

    expect(wrapper.text()).toContain('At least one working day must be specified')
  })

  it('says it is fetching while the preview is on its way', async () => {
    let release: ((result: Result<unknown>) => void) | undefined

    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:preview': () =>
        new Promise<Result<unknown>>((resolve) => {
          release = resolve
        })
    })

    expect(wrapper.find('[data-test="feed-loading"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="feed-empty"]').exists()).toBe(false)

    release?.({ ok: true, data: PREVIEW })
    await flushPromises()

    expect(wrapper.find('[data-test="feed-loading"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Primary on-call')
  })

  it('re-reads under the URL field, with the previous preview up and Refresh held', async () => {
    let reads = 0
    let release: ((result: Result<unknown>) => void) | undefined
    const sync = recording(success({ imported: 0, skipped: 0 }))

    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:sync': sync,
      'calendarFeed:preview': () => {
        reads++

        // The first answer lands; the re-read is the one a Refresh asks for.
        return reads === 1
          ? success(PREVIEW)
          : new Promise<Result<unknown>>((resolve) => {
            release = resolve
          })
      }
    })

    expect(wrapper.text()).toContain('Primary on-call')

    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    // The line is under the field, the previous preview stays, and the control that asked is held.
    expect(wrapper.get('[data-test="feed-loading"]').text()).toBe('Fetching the feed…')
    expect(wrapper.text()).toContain('Primary on-call')
    expect(wrapper.get('[data-test="refresh-feed"]').attributes('aria-busy')).toBe('true')

    release?.(success(PREVIEW))
    await flushPromises()

    expect(wrapper.find('[data-test="feed-loading"]').exists()).toBe(false)
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('reports one import toast with imported and skipped counts', async () => {
    const list = recording(success(HISTORY_PAGE))
    const wrapper = await mountSettingsFeedPage({
      'onCallPeriods:list': list,
      'calendarFeed:sync': () => success({ imported: 3, skipped: 1 })
    })

    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    expect(toast.queue.toasts()).toEqual([
      expect.objectContaining({
        title: 'Imported 3 on-call periods from incident.io · 1 skipped',
        type: 'success'
      })
    ])
    expect(list.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('keeps a no-op sync silent', async () => {
    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:sync': () => success({ imported: 0, skipped: 3 })
    })

    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    expect(toast.queue.toasts()).toEqual([])
  })

  it('toasts a sync failure and still refetches the preview', async () => {
    let previews = 0
    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:sync': () => Promise.reject(new Error('The sync failed')),
      'calendarFeed:preview': () => {
        previews++

        return success(PREVIEW)
      }
    })

    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    expect(previews).toBe(2)
    expect(toast.queue.toasts()).toEqual([
      expect.objectContaining({
        title: 'Failed to sync the calendar feed',
        description: 'The sync failed',
        type: 'error'
      })
    ])
  })

  it('says both lists are empty in the state vocabulary’s own words', async () => {
    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:preview': () => success(EMPTY_FEED)
    })

    await vi.waitFor(() =>
      expect(wrapper.get('[data-test="feed-empty"]').text()).toBe(
        'No upcoming events. No events in the past year.'
      )
    )
  })

  it('offers `Refresh` exactly once beside the field, and the failure as `Try again`', async () => {
    const wrapper = await mountSettingsFeedPage()
    const refreshes = wrapper.findAll('button').filter((button) => button.text() === 'Refresh')

    expect(refreshes).toHaveLength(1)

    const failed = await mountSettingsFeedPage({
      'calendarFeed:preview': () => failure('CALENDAR_FEED_FETCH', 'Failed to fetch calendar feed')
    })

    await vi.waitFor(() =>
      expect(failed.get('[data-test="retry-feed"]').text()).toBe('Try again')
    )
    // The field's `Refresh` is still the one re-read beside the URL; the alert's way back is
    // `Try again`, the same action in the failure's own words.
    expect(
      failed.findAll('button').filter((button) => button.text() === 'Refresh')
    ).toHaveLength(1)
  })

  it('tells an authentication failure apart from a fetch failure', async () => {
    const refused = await mountSettingsFeedPage({
      'calendarFeed:preview': () =>
        failure('CALENDAR_FEED_AUTHENTICATION', 'Calendar feed authentication failed')
    })

    await vi.waitFor(() =>
      expect(refused.get('[data-test="feed-error"]').text()).toContain(
        'The feed refused the request'
      )
    )

    const unreachable = await mountSettingsFeedPage({
      'calendarFeed:preview': () =>
        failure('CALENDAR_FEED_FETCH', 'Failed to fetch calendar feed')
    })

    await vi.waitFor(() =>
      expect(unreachable.get('[data-test="feed-error"]').text()).toContain(
        'The feed could not be fetched'
      )
    )
  })

  it('creates an incident on the current period at the store\'s minute precision', async () => {
    const log = recording(success({}))
    const wrapper = await mountSettingsFeedPage({ 'incidents:log': log })

    await wrapper.get('[data-test="add-event"]').trigger('click')
    await flushPromises()

    expect(log).toHaveBeenCalledWith({
      onCallPeriodId: 1,
      name: 'Primary on-call',
      startDateTime: '2026-01-07T02:00',
      endDateTime: '2026-01-07T04:00'
    })
  })

  it('cannot add an event when there is no current period to log it against', async () => {
    const log = recording(success({}))
    const wrapper = await mountSettingsFeedPage({
      'onCallPeriods:list': () =>
        success({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
      'incidents:log': log
    })

    expect(wrapper.get('[data-test="no-current-period"]').text()).toContain(
      'no current on-call period'
    )
    expect(wrapper.get('[data-test="add-event"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-test="add-event"]').trigger('click')
    await flushPromises()

    expect(log).not.toHaveBeenCalled()
  })

  it('offers an upcoming event too: there is no future rule', async () => {
    const log = recording(success({}))
    const wrapper = await mountSettingsFeedPage({
      'calendarFeed:preview': () =>
        success({
          upcoming: [
            {
              startDateTime: '2026-01-08T02:00:00',
              endDateTime: '2026-01-08T04:00:00',
              summary: 'Still ahead'
            }
          ],
          past: PREVIEW.past
        }),
      'incidents:log': log
    })

    expect(wrapper.find('[data-test="not-loggable"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="upcoming-event"]').find('[data-test="add-event"]').exists()).toBe(
      true
    )
    expect(wrapper.get('[data-test="past-event"]').find('[data-test="add-event"]').exists()).toBe(
      true
    )
  })

  it('logs an event against a period that has not started', async () => {
    const log = recording(success({}))
    const wrapper = await mountSettingsFeedPage({
      'onCallPeriods:list': () =>
        success({ content: [SCHEDULED_PERIOD], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
      'incidents:log': log
    })

    expect(wrapper.find('[data-test="no-current-period"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="add-event"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-test="add-event"]').trigger('click')
    await flushPromises()

    expect(log).toHaveBeenCalledWith({
      onCallPeriodId: SCHEDULED_PERIOD.id,
      name: 'Primary on-call',
      startDateTime: '2026-01-07T02:00',
      endDateTime: '2026-01-07T04:00'
    })
  })

  it('asks for a feed URL instead of reading one when the profile holds none', async () => {
    const preview = recording(success(PREVIEW))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success({ ...PROFILE, calendarFeedUrl: null }),
      'calendarFeed:preview': preview
    })

    expect(wrapper.get('[data-test="no-feed-url"]').text()).toBe(
      'Save a calendar feed URL to preview its events.'
    )
    expect(preview).not.toHaveBeenCalled()
  })

  it('saves a URL pasted into an empty field when Refresh is clicked', async () => {
    let stored: EngineerProfile = { ...PROFILE, calendarFeedUrl: null }
    const update = recording(success<EngineerProfile>({ ...PROFILE, calendarFeedUrl: FEED_URL }))
    const sync = recording(success({ imported: 0, updated: 0, skipped: 0 }))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success(stored),
      'profile:update': (payload) => {
        stored = {
          ...PROFILE,
          calendarFeedUrl: (payload as { calendarFeedUrl?: string }).calendarFeedUrl ?? null
        }
        return update(payload)
      },
      'calendarFeed:sync': sync
    })

    const input = feedUrlInput(wrapper)
    ;(input.element as HTMLInputElement).value = FEED_URL
    await input.trigger('input')
    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    expect(update).toHaveBeenCalledWith({ calendarFeedUrl: FEED_URL })
    expect(sync).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Primary on-call')
  })

  it('lets Refresh run after the field is changed back to the saved URL', async () => {
    const sync = recording(success({ imported: 0, updated: 0, skipped: 0 }))
    const wrapper = await mountSettingsFeedPage({
      'profile:update': () =>
        failure('VALIDATION_FAILED', 'The request is invalid', [
          { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
        ]),
      'calendarFeed:sync': sync
    })

    await feedUrlInput(wrapper).setValue('https://example.com/feed.ics')
    await flushPromises()
    await feedUrlInput(wrapper).setValue(FEED_URL)
    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain('Calendar feed URL host must be app.incident.io')
    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('does not sync twice when Refresh is clicked twice during a save', async () => {
    let stored: EngineerProfile = { ...PROFILE, calendarFeedUrl: null }
    const update = deferredAction()
    const sync = recording(success({ imported: 0, updated: 0, skipped: 0 }))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success(stored),
      'profile:update': () =>
        update.promise.then(() => {
          stored = { ...PROFILE, calendarFeedUrl: FEED_URL }
          return success(stored)
        }),
      'calendarFeed:sync': sync
    })

    const input = feedUrlInput(wrapper)
    ;(input.element as HTMLInputElement).value = FEED_URL
    await input.trigger('input')
    await input.trigger('change')
    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    update.release()
    await flushPromises()

    expect(sync).toHaveBeenCalledTimes(1)
  })

  it('does nothing when Refresh is clicked with no feed URL', async () => {
    const preview = recording(success(PREVIEW))
    const sync = recording(success({ imported: 0, updated: 0, skipped: 0 }))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success({ ...PROFILE, calendarFeedUrl: null }),
      'calendarFeed:preview': preview,
      'calendarFeed:sync': sync
    })

    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    expect(preview).not.toHaveBeenCalled()
    expect(sync).not.toHaveBeenCalled()
  })

  it('keeps the typed URL and does not preview when the URL is refused', async () => {
    const preview = recording(success(PREVIEW))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success({ ...PROFILE, calendarFeedUrl: null }),
      'profile:update': () =>
        failure('VALIDATION_FAILED', 'The request is invalid', [
          { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
        ]),
      'calendarFeed:preview': preview
    })

    await feedUrlInput(wrapper).setValue('https://example.com/feed.ics')
    await flushPromises()

    expect(preview).not.toHaveBeenCalled()
    expect((feedUrlInput(wrapper).element as HTMLInputElement).value).toBe(
      'https://example.com/feed.ics'
    )
  })

  it('does not preview a refused URL while the profile refetch is still pending', async () => {
    let reads = 0
    const refetch = deferredAction()
    const preview = recording(success(PREVIEW))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => {
        reads++
        if (reads === 1) {
          return success({ ...PROFILE, calendarFeedUrl: null })
        }

        return refetch.promise.then(() => success({ ...PROFILE, calendarFeedUrl: null }))
      },
      'profile:update': () =>
        failure('VALIDATION_FAILED', 'The request is invalid', [
          { field: 'calendarFeedUrl', message: 'Calendar feed URL host must be app.incident.io' }
        ]),
      'calendarFeed:preview': preview
    })

    await feedUrlInput(wrapper).setValue('https://example.com/feed.ics')
    await flushPromises()

    expect(preview).not.toHaveBeenCalled()

    refetch.release()
    await flushPromises()

    expect(preview).not.toHaveBeenCalled()
  })

  it('keeps the typed URL on a save failure without a field error when the profile refetch is slow', async () => {
    const stored: EngineerProfile = { ...PROFILE, calendarFeedUrl: FEED_URL }
    let reads = 0
    const refetch = deferredAction()
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => {
        reads++
        if (reads === 1) {
          return success(stored)
        }

        return refetch.promise.then(() => success(stored))
      },
      'profile:update': () => failure('INTERNAL', 'The operation failed unexpectedly.')
    })

    const otherUrl = 'https://app.incident.io/other.ics'
    await feedUrlInput(wrapper).setValue(otherUrl)
    await flushPromises()

    refetch.release()
    await flushPromises()

    expect((feedUrlInput(wrapper).element as HTMLInputElement).value).toBe(otherUrl)
  })

  it('does not fetch a preview while the typed URL is still being saved', async () => {
    let stored: EngineerProfile = { ...PROFILE, calendarFeedUrl: null }
    const update = deferredAction()
    const preview = recording(success(PREVIEW))
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success(stored),
      'profile:update': () =>
        update.promise.then(() => {
          stored = { ...PROFILE, calendarFeedUrl: FEED_URL }
          return success(stored)
        }),
      'calendarFeed:preview': preview
    })

    const input = feedUrlInput(wrapper)
    ;(input.element as HTMLInputElement).value = FEED_URL
    await input.trigger('input')
    await input.trigger('change')
    await flushPromises()

    expect(preview).not.toHaveBeenCalled()

    update.release()
    await flushPromises()

    expect(preview).toHaveBeenCalledTimes(1)
  })

  it('waits for an in-flight URL save before syncing when Refresh is clicked', async () => {
    let stored: EngineerProfile = { ...PROFILE, calendarFeedUrl: null }
    const events: string[] = []
    const update = deferredAction()
    const wrapper = await mountSettingsFeedPage({
      'profile:get': () => success(stored),
      'profile:update': () => {
        events.push('update:start')
        return update.promise.then(() => {
          stored = { ...PROFILE, calendarFeedUrl: FEED_URL }
          events.push('update:done')
          return success(stored)
        })
      },
      'calendarFeed:sync': () => {
        events.push('sync')
        return success({ imported: 0, updated: 0, skipped: 0 })
      }
    })

    const input = feedUrlInput(wrapper)
    ;(input.element as HTMLInputElement).value = FEED_URL
    await input.trigger('input')
    await input.trigger('change')
    await wrapper.get('[data-test="refresh-feed"]').trigger('click')
    await flushPromises()

    update.release()
    await flushPromises()

    expect(events).toEqual(['update:start', 'update:done', 'sync'])
  })
})
