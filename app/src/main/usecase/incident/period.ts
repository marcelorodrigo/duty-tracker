import type { PeriodWindow } from '../../domain/incident'
import { parseLocalDateTime } from '../../domain/local-date-time'

/**
 * The period an incident is logged against or updated in, as the store answers it: the wall-clock
 * text of its range, not a parsed value. The use case parses, so no repository ever has to know what
 * a `LocalDateTime` is.
 *
 * The two incident use cases that need a period share this port rather than each declaring its own,
 * so `store.periods` satisfies one shape and the parse happens in one place.
 */
export interface IncidentPeriodFinder {
  findById(id: number): StoredPeriodWindow | undefined
}

export interface StoredPeriodWindow {
  readonly startDateTime: string
  readonly endDateTime: string
}

/** The stored range, as the wall-clock values the domain's two comparisons take. */
export function toPeriodWindow(period: StoredPeriodWindow): PeriodWindow {
  return {
    startDateTime: parseLocalDateTime(period.startDateTime),
    endDateTime: parseLocalDateTime(period.endDateTime)
  }
}
