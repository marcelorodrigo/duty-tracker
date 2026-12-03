import type { PageQuery } from '../pagination'

/**
 * The payloads the incident operations accept, one per channel in `contract/operations.ts`. The
 * boundary already parsed and checked their formats, so these are the payload shapes and nothing
 * more: every timestamp is the store's wall-clock text (`'YYYY-MM-DDTHH:MM'`), never a Date.
 */

export interface IncidentId {
  readonly id: number
}

/** `LogIncidentRequest`: the period the incident belongs to is part of the payload. */
export interface NewIncident {
  readonly onCallPeriodId: number
  readonly name: string
  readonly startDateTime: string
  readonly endDateTime: string
}

/** `UpdateIncidentBody` plus the id the path carried; the period is not editable. */
export interface IncidentUpdate {
  readonly id: number
  readonly name: string
  readonly startDateTime: string
  readonly endDateTime: string
}

/** `ListIncidentsRequest`: the page, plus the optional period the list is narrowed to. */
export interface IncidentListQuery extends PageQuery {
  readonly onCallPeriodId?: number | null
}
