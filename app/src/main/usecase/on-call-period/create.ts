import type { OnCallPeriod } from '../../../contract/on-call-period'
import type { Clock } from '../../domain/clock'
import { OnCallPeriodOverlapError } from '../../domain/errors'
import { formatLocalDateTime, parseLocalDateTime } from '../../domain/local-date-time'
import { validateOnCallPeriod } from '../../domain/on-call-period'
import type { NewOnCallPeriod } from './inputs'
import { toPeriodResponse, type PeriodRow } from './response'

/** The store verbs `OnCallPeriodGateway` offered this use case. */
export interface PeriodCreator {
  create(values: {
    readonly startDateTime: string
    readonly endDateTime: string
    readonly createdAt: string
  }): PeriodRow

  existsOverlapping(start: string, end: string, excludeId: number | null): boolean
}

/**
 * `CreateOnCallPeriodUseCase` (#491): validate the range, refuse an overlap, then stamp and store it.
 *
 * The response carries an empty holiday list, exactly as Java answered — a period that has just been
 * created has no holidays, and the screen learns that without a second call.
 */
export function createOnCallPeriod(periods: PeriodCreator, clock: Clock) {
  return (input: NewOnCallPeriod): OnCallPeriod => {
    const start = parseLocalDateTime(input.startDateTime)
    const end = parseLocalDateTime(input.endDateTime)

    validateOnCallPeriod(start, end)

    if (periods.existsOverlapping(input.startDateTime, input.endDateTime, null)) {
      throw new OnCallPeriodOverlapError()
    }

    const created = periods.create({
      startDateTime: formatLocalDateTime(start),
      endDateTime: formatLocalDateTime(end),
      // The business clock, never the machine's: the row is stamped with the time the app means
      // (`domain/clock.ts`), which is the same clock the Java build injected.
      createdAt: formatLocalDateTime(clock.now())
    })

    return toPeriodResponse(created, [])
  }
}
