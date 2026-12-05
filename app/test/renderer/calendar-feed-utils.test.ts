import { describe, expect, it } from 'vitest'
import type { CalendarFeedEvent } from '../../src/contract/calendar-feed'
import type { ErrorCode } from '../../src/contract/result'
import { ApiError } from '~/api'
import { calendarFeedFailure, incidentFrom, UNTITLED_EVENT_NAME } from '~/utils/calendarFeed'

function apiError(code: ErrorCode, message = 'The feed said no'): ApiError {
  return new ApiError({ code, message })
}

describe('calendarFeedFailure', () => {
  it.each([
    ['CALENDAR_FEED_AUTHENTICATION', 'The feed refused the request'],
    ['CALENDAR_FEED_FETCH', 'The feed could not be fetched'],
    ['CALENDAR_FEED_PARSE', 'The feed could not be read'],
    ['CALENDAR_FEED_NOT_CONFIGURED', 'No feed URL is saved'],
    ['INVALID_CALENDAR_FEED_URL', 'The feed URL is not accepted']
  ] as const)('gives %s its own heading', (code, title) => {
    expect(calendarFeedFailure(apiError(code, 'detail')).title).toBe(title)
  })

  it('shows the URL rule\'s own message, which names what is wrong with the URL', () => {
    expect(calendarFeedFailure(apiError('INVALID_CALENDAR_FEED_URL', 'Calendar feed URL must use HTTPS')))
      .toEqual({
        title: 'The feed URL is not accepted',
        description: 'Calendar feed URL must use HTTPS'
      })
  })

  it('falls back to the failure message for a code it has no state for', () => {
    expect(calendarFeedFailure(new Error('A bug in the boundary'))).toEqual({
      title: 'The feed could not be previewed',
      description: 'A bug in the boundary'
    })
  })
})

describe('incidentFrom', () => {
  const event: CalendarFeedEvent = {
    startDateTime: '2026-01-07T02:00:30',
    endDateTime: '2026-01-07T04:00:45',
    summary: 'Primary on-call'
  }

  it('cuts both ends to the store\'s minute', () => {
    expect(incidentFrom(event, 7)).toEqual({
      onCallPeriodId: 7,
      name: 'Primary on-call',
      startDateTime: '2026-01-07T02:00',
      endDateTime: '2026-01-07T04:00'
    })
  })

  it('names an event whose summary is blank, which the incident operation would refuse', () => {
    expect(incidentFrom({ ...event, summary: '   ' }, 7).name).toBe(UNTITLED_EVENT_NAME)
  })
})
