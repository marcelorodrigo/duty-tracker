import { IncidentNotFoundError } from '../../domain/errors'
import { requirePositiveIncidentId } from '../../domain/incident'
import type { IncidentId } from './inputs'
import type { IncidentRow } from './response'

export interface IncidentDeleter {
  findById(id: number): IncidentRow | undefined
  deleteById(id: number): boolean
}

/**
 * Deletes an incident (#493). The id is checked first, then the row is looked up, so deleting an
 * incident that is not there answers `INCIDENT_MISSING` rather than the quiet 204 a repeated period
 * delete gets (#491). `INCIDENT_MISSING` is what the screen shows, and the operation answers nothing
 * on success.
 */
export function deleteIncident(incidents: IncidentDeleter) {
  return (input: IncidentId): void => {
    requirePositiveIncidentId(input.id)

    if (incidents.findById(input.id) === undefined) {
      throw new IncidentNotFoundError(input.id)
    }

    incidents.deleteById(input.id)
  }
}
