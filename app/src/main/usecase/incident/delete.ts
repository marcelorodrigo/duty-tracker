import { IncidentNotFoundError, InvalidIncidentError } from '../../domain/errors'
import type { IncidentId } from './inputs'
import type { IncidentRow } from './response'

export interface IncidentDeleter {
  findById(id: number): IncidentRow | undefined
  deleteById(id: number): boolean
}

/**
 * `DeleteIncidentUseCase` (#493) and its validator, which are one refusal: Java looked the row up
 * after the id check, so deleting an incident that is not there answers `INCIDENT_MISSING` rather
 * than the 204 a repeated delete gets for a period (#491).
 *
 * That difference is the Java build's, not the port's: the period delete had no validator and its
 * `deleteById` threw out of Spring Data, so the API answered a 500; the incident delete answered a
 * 404 a fixture records. Keeping it is the parity, and `INCIDENT_MISSING` is what the screen shows.
 *
 * The answer is nothing, because the Java endpoint replied 204.
 */
export function deleteIncident(incidents: IncidentDeleter) {
  return (input: IncidentId): void => {
    if (!Number.isInteger(input.id) || input.id <= 0) {
      throw new InvalidIncidentError('Incident id must be a positive number')
    }

    if (incidents.findById(input.id) === undefined) {
      throw new IncidentNotFoundError(input.id)
    }

    incidents.deleteById(input.id)
  }
}
