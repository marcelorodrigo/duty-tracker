import type { CalendarFeedEvent, CalendarFeedPreview } from '../../../contract/calendar-feed'
import { formatApiTimestampOf } from '../../domain/api-timestamp'
import { addWallClockYears, type CalendarFeedEvent as ParsedEvent } from '../../domain/calendar-feed'
import { validateCalendarFeedUrl } from '../../domain/calendar-feed-url'
import { businessWallClockWithSeconds, type Clock } from '../../domain/clock'
import { CalendarFeedNotConfiguredError } from '../../domain/errors'
import { compareLocalDateTimes } from '../../domain/local-date-time'
import type { CalendarFeedGateway } from '../../gateway/calendar-feed'

/**
 * `PreviewCalendarFeedUseCase`, ported: the profile's feed URL, fetched, parsed and split into the
 * events still to come and the ones of the past year.
 *
 * The order of the refusals is Java's. A store with no profile, or a profile with no URL, is
 * `CALENDAR_FEED_NOT_CONFIGURED` before anything is validated or fetched (`Optional.map` of a null
 * URL was empty there too); then the URL rule runs (the gateway runs it again before its request);
 * then the feed's own failures surface with the code the gateway or the parser raised. Nothing here
 * invents a message: the Java messages travel with the errors, because a screen shows them.
 *
 * An event that starts exactly now is upcoming: Java's filter was `!start.isBefore(now)` for the one
 * list and `isBefore(now)` for the other. The comparison is on `LocalDateTime` values, not on their
 * text, and "now" keeps the seconds Java's clock had.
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
    const now = businessWallClockWithSeconds(clock.nowInstant())
    const pastCutoff = addWallClockYears(now, -PAST_YEARS)

    return {
      upcoming: events
        .filter((event) => compareLocalDateTimes(event.startDateTime, now) >= 0)
        .sort(compareStarts)
        .slice(0, MAX_PREVIEW_EVENTS)
        .map(toEventResponse),
      past: events
        .filter(
          (event) =>
            compareLocalDateTimes(event.startDateTime, now) < 0 &&
            compareLocalDateTimes(event.startDateTime, pastCutoff) >= 0
        )
        .sort((left, right) => compareStarts(right, left))
        .slice(0, MAX_PREVIEW_EVENTS)
        .map(toEventResponse)
    }
  }
}

/** `LocalDateTime.compareTo` on the start, which is the order both lists are sorted in. */
function compareStarts(left: ParsedEvent, right: ParsedEvent): number {
  return compareLocalDateTimes(left.startDateTime, right.startDateTime)
}

/** The response's text: the API's timestamp, seconds included, which the store never sees. */
function toEventResponse(event: ParsedEvent): CalendarFeedEvent {
  return {
    startDateTime: formatApiTimestampOf(event.startDateTime),
    endDateTime: formatApiTimestampOf(event.endDateTime),
    summary: event.summary
  }
}
