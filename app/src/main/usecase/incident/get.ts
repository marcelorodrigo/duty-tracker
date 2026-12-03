import type { Incident } from '../../../contract/incident'
import { IncidentNotFoundError, InvalidIncidentError } from '../../domain/errors'
import type { IncidentId } from './inputs'
import { toIncidentResponse, type IncidentRow } from './response'

export interface IncidentFinder {
  findById(id: number): IncidentRow | undefined
}

/**
 * `GetIncidentUseCase` (#493) and `GetIncidentValidator`: the id has to be positive before the row is
 * looked for, so an id of `0` is a 400 naming the rule rather than a 404 saying it is missing — the
 * Java validator answered it that way, and a fixture records it.
 */
export function getIncident(incidents: IncidentFinder) {
  return (input: IncidentId): Incident => {
    if (!Number.isInteger(input.id) || input.id <= 0) {
      throw new InvalidIncidentError('Incident id must be a positive number')
    }

    const incident = incidents.findById(input.id)

    if (incident === undefined) {
      throw new IncidentNotFoundError(input.id)
    }

    return toIncidentResponse(incident)
  }
}
