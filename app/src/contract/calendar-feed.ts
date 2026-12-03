import { z } from 'zod'
import { apiTimestamp } from './values'

/**
 * `CalendarFeedEventResponse` and `CalendarFeedPreviewResponse`, field for field: the events an ICS
 * feed would propose, split into what is still ahead and what happened during the past year.
 *
 * The timestamps are Europe/Amsterdam wall-clock text with seconds, which is what the Java API wrote
 * for a `LocalDateTime` and what the parser produced from the ICS. Nothing here is stored, so the
 * preview is the one response whose timestamps never went through the store's minute precision
 * (`domain/calendar-feed.ts`).
 */
export const calendarFeedEventSchema = z.object({
  startDateTime: apiTimestamp,
  endDateTime: apiTimestamp,
  summary: z.string()
})

export type CalendarFeedEvent = z.infer<typeof calendarFeedEventSchema>

export interface CalendarFeedPreview {
  readonly upcoming: readonly CalendarFeedEvent[]
  readonly past: readonly CalendarFeedEvent[]
}

export const calendarFeedPreviewSchema: z.ZodType<CalendarFeedPreview> = z.object({
  // Upcoming is soonest-first; past is most-recent-first, the two orders the Java use case sorted
  // into before it limited each list to a hundred.
  upcoming: z.array(calendarFeedEventSchema),
  past: z.array(calendarFeedEventSchema)
})
