import type { Incident } from '../../../contract/incident'
import type { Clock } from '../../domain/clock'
import { IncidentOverlapError, InvalidIncidentError } from '../../domain/errors'
import { validateIncidentFields, validateIncidentWindow } from '../../domain/incident'
import {
  formatLocalDateTime,
  parseLocalDateTime,
  type LocalDateTime
} from '../../domain/local-date-time'
import type { NewIncident } from './inputs'
import { toIncidentResponse, type IncidentRow } from './response'

/** The store verbs `IncidentGateway` offered this use case. */
export interface IncidentLogger {
  create(values: {
    readonly onCallPeriodId: number
    readonly name: string
    readonly startDateTime: string
    readonly endDateTime: string
    readonly createdAt: string
  }): IncidentRow

  existsOverlapping(
    onCallPeriodId: number,
    start: string,
    end: string,
    excludeId: number | null
  ): boolean
}

/**
 * The period as the store answers it: the wall-clock text of its range, not a parsed value. The
 * use case parses, so no repository ever has to know what a `LocalDateTime` is.
 */
export interface IncidentPeriodFinder {
  findById(id: number): StoredPeriodWindow | undefined
}

interface StoredPeriodWindow {
  readonly startDateTime: string
  readonly endDateTime: string
}

/**
 * `LogIncidentUseCase` (#493) and its validator, in the order Java ran them: the period id, the
 * incident's own values, the period lookup, the window inside it, then the overlap question.
 *
 * The order is what a refusal answers with. A blank name on a missing period is `name is required`,
 * not "Period not found", and a window outside its period is refused before any overlap query runs.
 * A missing period is Java's `InvalidIncidentException("Period not found")` — a 400, not the 404 the
 * period's own operations answer — and the port keeps it: this fixture is captured from that build.
 *
 * `createdAt` is the business clock's, read once so the value the validator compared and the value
 * the row keeps are the same minute.
 */
/** The stored range, as the wall-clock values the domain compares. */
function parsed(period: StoredPeriodWindow): { startDateTime: LocalDateTime; endDateTime: LocalDateTime } {
  return {
    startDateTime: parseLocalDateTime(period.startDateTime),
    endDateTime: parseLocalDateTime(period.endDateTime)
  }
}

export function logIncident(
  periods: IncidentPeriodFinder,
  incidents: IncidentLogger,
  clock: Clock
) {
  return (input: NewIncident): Incident => {
    if (!Number.isInteger(input.onCallPeriodId) || input.onCallPeriodId <= 0) {
      throw new InvalidIncidentError('onCallPeriodId must be a positive number')
    }

    const now = clock.now()
    const start = parseLocalDateTime(input.startDateTime)
    const end = parseLocalDateTime(input.endDateTime)

    validateIncidentFields({ name: input.name, startDateTime: start, endDateTime: end }, now)

    const period = periods.findById(input.onCallPeriodId)

    if (period === undefined) {
      throw new InvalidIncidentError('Period not found')
    }

    validateIncidentWindow(start, end, parsed(period))

    if (incidents.existsOverlapping(input.onCallPeriodId, input.startDateTime, input.endDateTime, null)) {
      throw new IncidentOverlapError()
    }

    const created = incidents.create({
      onCallPeriodId: input.onCallPeriodId,
      name: input.name,
      startDateTime: formatLocalDateTime(start),
      endDateTime: formatLocalDateTime(end),
      createdAt: formatLocalDateTime(now)
    })

    return toIncidentResponse(created)
  }
}
