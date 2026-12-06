import type { PeriodWindow } from '../../domain/incident'
import { parseLocalDateTime } from '../../domain/local-date-time'

/**
 * The period an incident is logged against or updated in, as the store answers it: the wall-clock
 * text of its range, not a parsed value. The use case parses, so no repository ever has to know what
 * date-time values are.
 *
 * The two incident operations that need a period share this interface rather than declaring their own,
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
