import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OperationName } from '../../src/contract/operations'
import type { Result } from '../../src/contract/result'
import CalendarFeedDebugPage from '@/pages/CalendarFeedDebugPage.vue'
import { installOperationsBridge, SEEDED_PROFILE } from './support/bridge'

interface Call {
  readonly channel: OperationName
  readonly payload: unknown
}

const PREVIEW = {
  upcoming: [
    {
      startDateTime: '2026-02-01T09:00:00',
      endDateTime: '2026-02-08T09:00:00',
      summary: 'On-call'
    }
  ],
  past: []
}

/** Mounts the page with a bridge that answers the profile and the preview, recording both calls. */
async function mountPage(
  answer: (channel: OperationName, payload: unknown) => Result<unknown> = (channel) =>
    channel === 'profile:get'
      ? { ok: true, data: { ...SEEDED_PROFILE, calendarFeedUrl: 'https://app.incident.io/feed.ics' } }
      : { ok: true, data: PREVIEW }
): Promise<{ calls: Call[]; wrapper: Awaited<ReturnType<typeof mount>> }> {
  const calls: Call[] = []

  installOperationsBridge(async (channel, payload) => {
    calls.push({ channel, payload })

    return answer(channel, payload)
  })

  const wrapper = mount(CalendarFeedDebugPage, { global: { plugins: [ui] } })

  await flushPromises()

  return { calls, wrapper }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('CalendarFeedDebugPage', () => {
  it('reads the feed URL off the profile when it opens', async () => {
    const { calls, wrapper } = await mountPage()

    expect(calls).toEqual([{ channel: 'profile:get', payload: undefined }])
    expect(wrapper.get('[data-test="feed-url"]').text()).toBe('https://app.incident.io/feed.ics')
  })

  it('calls the preview operation and renders both lists', async () => {
    const { calls, wrapper } = await mountPage()

    await wrapper.get('[data-test="preview"]').trigger('click')
    await flushPromises()

    expect(calls[1]).toEqual({ channel: 'calendarFeed:preview', payload: undefined })
    expect(wrapper.get('[data-test="events-upcoming"]').text()).toContain('On-call')
    expect(wrapper.get('[data-test="empty-past"]').text()).toBe('Nothing in this list.')
    expect(wrapper.get('[data-test="answer"]').text()).toContain('"ok": true')
  })

  it('shows the refusal envelope instead of a list when the feed cannot be read', async () => {
    const { wrapper } = await mountPage((channel) =>
      channel === 'profile:get'
        ? { ok: true, data: { ...SEEDED_PROFILE, calendarFeedUrl: null } }
        : {
            ok: false,
            error: {
              code: 'CALENDAR_FEED_NOT_CONFIGURED',
              message: 'No calendar feed URL is configured in the engineer profile'
            }
          }
    )

    await wrapper.get('[data-test="preview"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="feed-url"]').text()).toBe('No feed URL configured')
    expect(wrapper.find('[data-test="events-upcoming"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="answer"]').text()).toContain('CALENDAR_FEED_NOT_CONFIGURED')
  })
})
