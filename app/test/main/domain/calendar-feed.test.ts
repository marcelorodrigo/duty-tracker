import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../src/main/domain/clock'
import { parseCalendarFeed } from '../../../src/main/domain/calendar-feed'
import { CalendarFeedParseError } from '../../../src/main/domain/errors'

/**
 * `Ical4jCalendarFeedParserTest`, ported case for case (`backend/…/Ical4jCalendarFeedParserTest`),
 * with the calendars stored as `.ics` files instead of inline strings: the feed is the input, so it
 * belongs in `test/fixtures/calendar-feed/` where a reader can diff it against a real one.
 *
 * Every case pins the business zone: the clock is the Java test's instant, `2026-01-15T10:00:00Z`,
 * whose Europe/Amsterdam wall clock is 11:00.
 */

const FIXTURES = fileURLToPath(new URL('../../fixtures/calendar-feed/', import.meta.url))

const clock = fixedClock('2026-01-15T10:00:00Z')

function parse(name: string) {
  return parseCalendarFeed(readFileSync(`${FIXTURES}${name}.ics`, 'utf8'), clock)
}

describe('the calendar feed parser', () => {
  it('reads a UTC event into the business wall clock', () => {
    // 08:00Z on 2026-01-10 is 09:00 in Amsterdam (CET), a week of on-call.
    expect(parse('utc-event')).toEqual([
      {
        summary: 'On-call',
        startDateTime: '2026-01-10T09:00:00',
        endDateTime: '2026-01-17T09:00:00'
      }
    ])
  })

  it('reads a floating event as the wall clock it names', () => {
    // A floating DTSTART has no zone at all: 09:00 means 09:00 in the business zone, not an instant
    // the machine's time zone could shift.
    expect(parse('floating-event')).toEqual([
      { summary: 'Floating', startDateTime: '2026-01-10T09:00:00', endDateTime: '2026-01-10T17:00:00' }
    ])
  })

  it('keeps the seconds an occurrence carries for a floating event', () => {
    expect(parse('floating-with-seconds')[0]?.startDateTime).toBe('2026-01-10T09:00:45')
  })

  it('converts a TZID event through its own zone and daylight saving', () => {
    // 09:00 America/New_York on 2026-07-01 is EDT (UTC−4), so 13:00Z, which is 15:00 in Amsterdam
    // (CEST). A port that read the wall clock as if it were the business zone would answer 09:00.
    expect(parse('zoned-event-with-tzid')).toEqual([
      {
        summary: 'NY On-call',
        startDateTime: '2026-07-01T15:00:00',
        endDateTime: '2026-07-01T23:00:00'
      }
    ])
  })

  it('expands a daily recurrence, keeping the duration of each occurrence', () => {
    expect(parse('daily-recurrence')).toEqual([
      {
        summary: 'Recurring',
        startDateTime: '2026-01-10T09:00:00',
        endDateTime: '2026-01-11T09:00:00'
      },
      {
        summary: 'Recurring',
        startDateTime: '2026-01-11T09:00:00',
        endDateTime: '2026-01-12T09:00:00'
      },
      {
        summary: 'Recurring',
        startDateTime: '2026-01-12T09:00:00',
        endDateTime: '2026-01-13T09:00:00'
      }
    ])
  })

  it('expands a floating recurrence on the wall clock, not through daylight saving', () => {
    expect(parse('floating-daily-recurrence').map((event) => event.startDateTime)).toEqual([
      '2026-01-10T08:00:00',
      '2026-01-11T08:00:00',
      '2026-01-12T08:00:00'
    ])
  })

  it('refuses a body that is not a calendar', () => {
    expect(() => parse('invalid')).toThrow(CalendarFeedParseError)
    expect(() => parse('invalid')).toThrow(/Failed to parse calendar feed/)
  })

  it('answers an empty list for a calendar with no VEVENT', () => {
    expect(parse('empty-calendar')).toEqual([])
  })

  it('caps the parsed occurrences at a thousand, keeping the first ones in order', () => {
    const events = parse('recurrence-cap')

    expect(events).toHaveLength(1000)
    // The feed's first occurrence is 2026-01-01 09:00 (08:00Z, CET) and the thousandth is 999 days
    // later, 2028-09-26 10:00 (08:00Z, CEST): the truncation keeps the head of the series.
    expect(events[0]?.startDateTime).toBe('2026-01-01T09:00:00')
    expect(events[999]?.startDateTime).toBe('2028-09-26T10:00:00')
    expect(events.map((event) => event.startDateTime)).toEqual(
      [...events].map((event) => event.startDateTime).sort()
    )
  })

  it.each(['minutely-recurrence', 'secondly-recurrence', 'hourly-recurrence'])(
    'drops the %s event before expanding it',
    (name) => {
      // A sub-daily rule inside the window is millions of occurrences; the Java parser dropped it
      // rather than trusting the count, and so does this one.
      expect(parse(name)).toEqual([])
    }
  )

  it('drops an all-day event', () => {
    // The store's timestamps are wall-clock values with a time of day, so a `VALUE=DATE` event has
    // no place in the preview.
    expect(parse('all-day-event')).toEqual([])
  })

  it('keeps an event whose DTSTART names VALUE=DATE-TIME', () => {
    expect(parse('value-date-time')).toEqual([
      {
        summary: 'Value date-time',
        startDateTime: '2026-01-10T08:00:00',
        endDateTime: '2026-01-10T16:00:00'
      }
    ])
  })

  it('drops a VEVENT with no DTSTART', () => {
    expect(parse('no-dtstart')).toEqual([])
  })

  it('answers nothing for an event before the window', () => {
    // Java expanded every recurrence into `now − 1 year … now + 10 years`, so a one-off from 2024
    // outside that range was not in the set at all.
    expect(parse('event-before-window')).toEqual([])
  })

  it('answers nothing for an event after the window', () => {
    expect(parse('event-after-window')).toEqual([])
  })

  it('skips a whole series that ends before the window', () => {
    expect(parse('recurrence-before-window')).toEqual([])
  })

  it('keeps an event inside the window', () => {
    // The clock is 2026-01-15 11:00 in Amsterdam and this event starts five days earlier: the past
    // year is inside the window even though the preview's `past` list is the one that shows it.
    expect(parse('utc-event')[0]?.startDateTime).toBe('2026-01-10T09:00:00')
  })
})
