import type { CalendarFeedEvent, CalendarFeedPreview } from '../../../contract/calendar-feed'
import { formatApiTimestamp } from '../../domain/api-timestamp'
import { addWallClockYears, type CalendarFeedEvent as ParsedEvent } from '../../domain/calendar-feed'
import { validateCalendarFeedUrl } from '../../domain/calendar-feed-url'
import type { Clock } from '../../domain/clock'
import { CalendarFeedNotConfiguredError } from '../../domain/errors'
import { formatLocalDateTime } from '../../domain/local-date-time'
import type { CalendarFeedGateway } from '../../gateway/calendar-feed'

/**
 * `PreviewCalendarFeedUseCase`, ported: the profile's feed URL, fetched, parsed and split into the
 * events still to come and the ones of the past year.
 *
 * The order of the refusals is Java's. A store with no profile, or a profile with no URL, is
 * `CALENDAR_FEED_NOT_CONFIGURED` before anything is validated or fetched; then the URL rule runs
 * (the gateway runs it again before its request); then the feed's own failures surface with the code
 * the gateway or the parser raised. Nothing here invents a message: the Java messages travel with
 * the errors, because a screen shows them.
 *
 * An event that starts exactly now is upcoming: Java's filter was `!start.isBefore(now)` for the one
 * list and `isBefore(now)` for the other.
 */

/** `PreviewCalendarFeedUseCase.MAX_EVENTS`: the limit each of the two lists answers with. */
export const MAX_PREVIEW_EVENTS = 100

/**
 * `PreviewCalendarFeedUseCase.PAST_MONTHS`, as years: twelve months is the year before now, and Java's
 * `minusMonths(12)` clamps a 29 February to the 28th exactly as `minusYears(1)` does.
 */
export const PAST_YEARS = 1

/** The one profile field the preview reads; `store.profile` satisfies it. */
export interface CalendarFeedProfileReader {
  find(): { readonly calendarFeedUrl: string | null } | undefined
}

/** The parser as a port, so a use-case test can answer events instead of an ICS document. */
export type CalendarFeedParser = (ics: string, clock: Clock) => readonly ParsedEvent[]

export function previewCalendarFeed(
  profiles: CalendarFeedProfileReader,
  clock: Clock,
  feed: CalendarFeedGateway,
  parse: CalendarFeedParser
) {
  return async (): Promise<CalendarFeedPreview> => {
    const url = profiles.find()?.calendarFeedUrl ?? null

    if (url === null) {
      throw new CalendarFeedNotConfiguredError()
    }

    validateCalendarFeedUrl(url)

    const events = parse(await feed.fetch(url), clock)
    const now = formatApiTimestamp(formatLocalDateTime(clock.now()))
    const pastCutoff = addWallClockYears(now, -PAST_YEARS)

    return {
      upcoming: events
        .filter((event) => event.startDateTime >= now)
        .sort(byStart)
        .slice(0, MAX_PREVIEW_EVENTS)
        .map(toResponse),
      past: events
        .filter((event) => event.startDateTime < now && event.startDateTime >= pastCutoff)
        .sort((left, right) => byStart(right, left))
        .slice(0, MAX_PREVIEW_EVENTS)
        .map(toResponse)
    }
  }
}

/** The strings are fixed-width ISO wall-clock values, so comparing them compares the instants. */
function byStart(left: ParsedEvent, right: ParsedEvent): number {
  if (left.startDateTime < right.startDateTime) {
    return -1
  }

  return left.startDateTime > right.startDateTime ? 1 : 0
}

function toResponse(event: ParsedEvent): CalendarFeedEvent {
  return {
    startDateTime: event.startDateTime,
    endDateTime: event.endDateTime,
    summary: event.summary
  }
}
