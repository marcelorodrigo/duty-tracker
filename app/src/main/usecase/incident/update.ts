import type { Incident } from '../../../contract/incident'
import type { Clock } from '../../domain/clock'
import {
  IncidentNotFoundError,
  IncidentOverlapError,
  InvalidIncidentError
} from '../../domain/errors'
import {
  requirePositiveIncidentId,
  validateIncidentFields,
  validateIncidentWindow
} from '../../domain/incident'
import { formatLocalDateTime, parseLocalDateTime } from '../../domain/local-date-time'
import type { IncidentUpdate } from './inputs'
import { toPeriodWindow, type IncidentPeriodFinder } from './period'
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
 * `UpdateIncidentUseCase` (#493) and its validator, in Java's order: the id, the row it names, the
 * values, the period that row belongs to, the window inside it, then the overlap question with the
 * row itself excluded.
 *
 * That exclusion is what lets an update keep its own range while changing the name. It also means
 * the period is read from the *stored* row, not from the payload: an incident cannot move between
 * periods through an update, as the Java request had no field for it either.
 */
export function updateIncident(
  incidents: IncidentUpdater,
  periods: IncidentPeriodFinder,
  clock: Clock
) {
  return (input: IncidentUpdate): Incident => {
    requirePositiveIncidentId(input.id)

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

    validateIncidentWindow(start, end, toPeriodWindow(period))

    if (
      incidents.existsOverlapping(existing.onCallPeriodId, input.startDateTime, input.endDateTime, existing.id)
    ) {
      throw new IncidentOverlapError()
    }

    incidents.update(existing.id, {
      name: input.name,
      // An imported row can keep a sub-minute part (`2025-12-02T02:00:37.527185`). A window the
      // caller did not move must not be rewritten, or the value erases and a re-export no longer
      // reproduces the document it was imported from (as the period form guards, #500).
      startDateTime: keepsStoredText(existing.startDateTime, input.startDateTime)
        ? existing.startDateTime
        : formatLocalDateTime(start),
      endDateTime: keepsStoredText(existing.endDateTime, input.endDateTime)
        ? existing.endDateTime
        : formatLocalDateTime(end)
    })

    const saved = incidents.findById(existing.id)

    if (saved === undefined) {
      throw new Error(`incident ${existing.id} is missing right after it was updated`)
    }

    return toIncidentResponse(saved)
  }
}

/**
 * Whether the requested minute is the minute the stored text falls on, so the stored text can stand.
 * The window states whole minutes (`wallClockTimestamp`), so the first sixteen characters are the
 * minute the caller saw; the seconds and fraction a row was imported with are not part of it.
 */
function keepsStoredText(stored: string, requested: string): boolean {
  return stored.slice(0, 16) === requested.slice(0, 16)
}
