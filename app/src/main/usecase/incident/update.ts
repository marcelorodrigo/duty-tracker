import type { Incident } from '../../../contract/incident'
import type { Clock } from '../../domain/clock'
import {
  IncidentNotFoundError,
  IncidentOverlapError,
  InvalidIncidentError
} from '../../domain/errors'
import { validateIncidentFields, validateIncidentWindow } from '../../domain/incident'
import {
  formatLocalDateTime,
  parseLocalDateTime,
  type LocalDateTime
} from '../../domain/local-date-time'
import type { IncidentUpdate } from './inputs'
import { toIncidentResponse, type IncidentRow } from './response'

export interface IncidentUpdater {
  findById(id: number): IncidentRow | undefined

  update(
    id: number,
    values: { readonly name: string; readonly startDateTime: string; readonly endDateTime: string }
  ): boolean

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
 * `UpdateIncidentUseCase` (#493) and its validator, in Java's order: the id, the row it names, the
 * values, the period that row belongs to, the window inside it, then the overlap question with the
 * row itself excluded.
 *
 * That exclusion is what lets an update keep its own range while changing the name. It also means
 * the period is read from the *stored* row, not from the payload: an incident cannot move between
 * periods through an update, as the Java request had no field for it either.
 */
/** The stored range, as the wall-clock values the domain compares. */
function parsed(period: StoredPeriodWindow): { startDateTime: LocalDateTime; endDateTime: LocalDateTime } {
  return {
    startDateTime: parseLocalDateTime(period.startDateTime),
    endDateTime: parseLocalDateTime(period.endDateTime)
  }
}

export function updateIncident(
  incidents: IncidentUpdater,
  periods: IncidentPeriodFinder,
  clock: Clock
) {
  return (input: IncidentUpdate): Incident => {
    if (!Number.isInteger(input.id) || input.id <= 0) {
      throw new InvalidIncidentError('Incident id must be a positive number')
    }

    const existing = incidents.findById(input.id)

    if (existing === undefined) {
      throw new IncidentNotFoundError(input.id)
    }

    const start = parseLocalDateTime(input.startDateTime)
    const end = parseLocalDateTime(input.endDateTime)

    validateIncidentFields({ name: input.name, startDateTime: start, endDateTime: end }, clock.now())

    const period = periods.findById(existing.onCallPeriodId)

    if (period === undefined) {
      throw new InvalidIncidentError('On-call period not found')
    }

    validateIncidentWindow(start, end, parsed(period))

    if (
      incidents.existsOverlapping(existing.onCallPeriodId, input.startDateTime, input.endDateTime, existing.id)
    ) {
      throw new IncidentOverlapError()
    }

    incidents.update(existing.id, {
      name: input.name,
      startDateTime: formatLocalDateTime(start),
      endDateTime: formatLocalDateTime(end)
    })

    const saved = incidents.findById(existing.id)

    if (saved === undefined) {
      throw new Error(`incident ${existing.id} is missing right after it was updated`)
    }

    return toIncidentResponse(saved)
  }
}
