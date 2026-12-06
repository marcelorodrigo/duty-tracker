import type { Incident } from '../../../contract/incident'
import { IncidentNotFoundError } from '../../domain/errors'
import { requirePositiveIncidentId } from '../../domain/incident'
import type { IncidentId } from './inputs'
import { toIncidentResponse, type IncidentRow } from './response'

export interface IncidentFinder {
  findById(id: number): IncidentRow | undefined
}

/**
 * `getIncident` (#493) requires a positive id before the row is
 * looked for, so an id of `0` is a 400 naming the rule rather than a 404 saying it is missing — the
 * looked for; this is the `INVALID_INCIDENT` refusal recorded by the fixture.
 */
export function getIncident(incidents: IncidentFinder) {
  return (input: IncidentId): Incident => {
    requirePositiveIncidentId(input.id)

    const incident = incidents.findById(input.id)

    if (incident === undefined) {
      throw new IncidentNotFoundError(input.id)
    }

    return toIncidentResponse(incident)
  }
}
