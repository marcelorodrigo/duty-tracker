import ICAL from 'ical.js'
import { businessWallClockWithSeconds, type Clock } from './clock'
import { CalendarFeedParseError } from './errors'
import { daysInMonth, formatLocalDate, localDate, type LocalDate } from './local-date'
import { parseLocalDateTime } from './local-date-time'
import { formatLocalTime, localTime, type LocalTime } from './local-time'

/**
 * `Ical4jCalendarFeedParser`, ported: an ICS document becomes the events the preview proposes.
 *
 * What the Java parser decided, and this one keeps:
 *
 * - **The recurrence window is the caller's.** `ical.js` has no window parameter, so the expansion
 *   is iterated here and stops at the first occurrence at or past `now + 10 years`; anything before
 *   `now - 1 year` is skipped. That is the `Period` the Java parser handed `calculateRecurrenceSet`.
 * - **All-day events are dropped.** The preview is a set of wall-clock ranges with a time of day, and
 *   a `VALUE=DATE` event has none.
 * - **Sub-daily recurrence rules are dropped before expansion.** `SECONDLY`, `MINUTELY` and `HOURLY`
 *   would each be millions of occurrences inside the window; the rule is refused, not truncated.
 * - **The result is capped at a thousand occurrences**, taking the head of the feed in the order the
 *   components appear. It is a deterministic cut, not a sample.
 * - **Times are the business wall clock at second precision.** A floating time is already wall-clock
 *   and is read as written; a UTC or `TZID` time is an instant, converted through Europe/Amsterdam
 *   the way `ZonedDateTime` was.
 *
 * One deliberate difference, invisible to these tests: the Java window compared instants for a zoned
 * occurrence and wall-clock values for a floating one, because `ical4j` keeps both. This one compares
 * the Amsterdam wall clock for both. The two orderings agree except inside the hour Amsterdam repeats
 * in October, so a boundary inside that hour could fall one occurrence differently.
 */

/** One `VEVENT` occurrence, as the preview answers it: wall clock, seconds always written. */
export interface CalendarFeedEvent {
  readonly summary: string
  /** `'YYYY-MM-DDTHH:MM:SS'`, Europe/Amsterdam wall clock — the text the Java API emitted. */
  readonly startDateTime: string
  readonly endDateTime: string
}

/** `Ical4jCalendarFeedParser.MAX_PARSED_EVENTS`. */
export const MAX_PARSED_EVENTS = 1000

/** `Ical4jCalendarFeedParser.RECURRENCE_YEARS_BACK`. */
export const RECURRENCE_YEARS_BACK = 1

/** `Ical4jCalendarFeedParser.RECURRENCE_YEARS_FORWARD`. */
export const RECURRENCE_YEARS_FORWARD = 10

/** `Frequency` values the Java parser refused to expand. */
const HIGH_FREQUENCY_RULES: readonly string[] = ['SECONDLY', 'MINUTELY', 'HOURLY']

/** `ICAL.Timezone.localTimezone`'s id: a time with no zone relation at all. */
const FLOATING_TZID = 'floating'

export function parseCalendarFeed(ics: string, clock: Clock): CalendarFeedEvent[] {
  const current = clock.now()
  const now = timestampOf(current.date, current.time)
  const windowStart = addWallClockYears(now, -RECURRENCE_YEARS_BACK)
  const windowEnd = addWallClockYears(now, RECURRENCE_YEARS_FORWARD)
  const events: CalendarFeedEvent[] = []

  for (const component of readEvents(ics)) {
    const occurrences = occurrencesOf(component, windowStart, windowEnd)

    if (events.length + occurrences.length > MAX_PARSED_EVENTS) {
      events.push(...occurrences.slice(0, MAX_PARSED_EVENTS - events.length))
      break
    }

    events.push(...occurrences)
  }

  return events
}

/**
 * `LocalDateTime.plusYears`, on the wall-clock text. The day is clamped to the month's last one, as
 * Java's `LocalDate.plusYears` clamps it, so a window that starts on 29 February stays in February.
 * It is exported because the preview's twelve-month cutoff is the same arithmetic.
 */
export function addWallClockYears(text: string, years: number): string {
  const value = parseLocalDateTime(text)
  const year = value.date.year + years
  const date = localDate(
    year,
    value.date.month,
    Math.min(value.date.day, daysInMonth(year, value.date.month))
  )

  return `${formatLocalDate(date)}T${formatLocalTime(value.time, { withSeconds: true })}`
}

function readEvents(ics: string): ICAL.Component[] {
  try {
    return new ICAL.Component(ICAL.parse(ics)).getAllSubcomponents('vevent')
  } catch (error) {
    throw new CalendarFeedParseError(`Failed to parse calendar feed: ${messageOf(error)}`, error)
  }
}

function occurrencesOf(
  component: ICAL.Component,
  windowStart: string,
  windowEnd: string
): CalendarFeedEvent[] {
  const event = new ICAL.Event(component)
  const dtStart = event.startDate as ICAL.Time | null

  // `vevent.getStartDate().orElse(null)` and its two refusals: no DTSTART, or a DTSTART that is a
  // date. `ical.js` reads `VALUE=DATE` into `isDate`, so it needs no separate parameter check.
  if (dtStart === null || dtStart.isDate || hasHighFrequencyRule(component)) {
    return []
  }

  const summary = event.summary ?? ''
  const occurrences: CalendarFeedEvent[] = []
  const expansion = event.iterator()
  let next = expansion.next()

  // `RecurExpansion.next()` answers `undefined` once the series is exhausted, despite what its
  // generated type says, so the loop tests the value rather than `null`.
  while (next !== undefined && next !== null) {
    const startDateTime = wallClockOf(next)

    // The expansion is ordered, so the first occurrence past the window ends it — the bound
    // `ical.js` does not take.
    if (startDateTime >= windowEnd) {
      break
    }

    if (startDateTime >= windowStart) {
      const { endDate } = event.getOccurrenceDetails(next)

      occurrences.push({ summary, startDateTime, endDateTime: wallClockOf(endDate) })
    }

    next = expansion.next()
  }

  return occurrences
}

/** `Ical4jCalendarFeedParser.hasHighFrequencyRecurrence`: the RRULE's frequency, never an RDATE. */
function hasHighFrequencyRule(component: ICAL.Component): boolean {
  const rule = component.getFirstPropertyValue('rrule') as ICAL.Recur | null

  return rule !== null && HIGH_FREQUENCY_RULES.includes(rule.freq)
}

/**
 * `Ical4jCalendarFeedParser.toBusinessLocalDateTime`. A floating value is its own wall clock; a zoned
 * one is an instant, and only `toJSDate()` may convert it — reading its fields directly would answer
 * the time in the zone it was written in.
 */
function wallClockOf(time: ICAL.Time): string {
  if (time.zone.tzid === FLOATING_TZID) {
    return timestampOf(
      localDate(time.year, time.month, time.day),
      localTime(time.hour, time.minute, time.second)
    )
  }

  const value = businessWallClockWithSeconds(time.toJSDate())

  return timestampOf(value.date, value.time)
}

function timestampOf(date: LocalDate, time: LocalTime): string {
  return `${formatLocalDate(date)}T${formatLocalTime(time, { withSeconds: true })}`
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
