import { userEvent } from 'vitest/browser'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CalendarFeedPreview } from '../../src/contract/calendar-feed'
import type { EngineerProfile } from '../../src/contract/profile'
import { PROFILE } from '../renderer/support/data'
import { success } from '../renderer/support/mock-bridge'
import { installDefaultBridge, mountApp, type MountedRenderer } from './support/renderer'

const FEED_URL =
  'https://app.incident.io/api/schedule_feeds/161e6f2bb1a820d5defe4280c0dbbf1925f876cf326d320a59ec939719e7435d'

const PREVIEW: CalendarFeedPreview = {
  upcoming: [
    {
      startDateTime: '2027-01-11T14:00:00',
      endDateTime: '2027-01-18T14:00:00',
      summary: 'On-call for 24/7 Team Primary Rotation'
    }
  ],
  past: []
}

let mounted: MountedRenderer | undefined

afterEach(() => {
  mounted?.unmount()
  mounted = undefined
})

describe('pasting a calendar feed URL in real Chromium', () => {
  it('saves the pasted URL when Refresh is clicked', async () => {
    let stored: EngineerProfile = { ...PROFILE, calendarFeedUrl: null }
    const updates: unknown[] = []
    let syncs = 0

    installDefaultBridge({
      'profile:get': () => success(stored),
      'profile:update': (payload) => {
        updates.push(payload)
        stored = { ...PROFILE, calendarFeedUrl: FEED_URL }
        return success(stored)
      },
      'calendarFeed:preview': () => success(PREVIEW),
      'calendarFeed:sync': () => {
        syncs++
        return success({ imported: 0, updated: 0, skipped: 0 })
      },
      'calendarFeed:lastRun': () =>
        success({ ranAt: '', imported: 0, updated: 0, skipped: 0 })
    })

    mounted = await mountApp('/settings/feed')

    const input = document.querySelector<HTMLInputElement>('[data-test="feed-url"]')!
    input.value = FEED_URL
    input.dispatchEvent(new Event('input', { bubbles: true }))

    await userEvent.click(document.querySelector<HTMLElement>('[data-test="refresh-feed"]')!)

    await vi.waitFor(() => {
      expect(updates).toEqual([{ calendarFeedUrl: FEED_URL }])
    })
    await vi.waitFor(() => {
      expect(syncs).toBe(1)
    })
    await vi.waitFor(() => {
      expect(document.body.textContent).toContain('On-call for 24/7 Team Primary Rotation')
    })
  })
})
