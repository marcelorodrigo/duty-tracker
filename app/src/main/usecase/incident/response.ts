import type { Incident } from '../../../contract/incident'
import { formatApiTimestamp } from '../../domain/api-timestamp'

/**
 * The row these use cases read, in the strings the store keeps. Declared here rather than imported
 * from the store, so the use-case layer cannot reach the database (the #473 dependency rules);
 * `store.incidents` satisfies it structurally.
 */
export interface IncidentRow {
  readonly id: number
  readonly onCallPeriodId: number
  readonly name: string
  /** `'YYYY-MM-DDTHH:MM'`, the store's minute form. */
  readonly startDateTime: string
  readonly endDateTime: string
  readonly createdAt: string
}

/**
 * `IncidentResponse`, field for field. The timestamps go through `formatApiTimestamp`, because the
 * API wrote seconds that the store does not keep — and a golden fixture compares the text.
 */
export function toIncidentResponse(incident: IncidentRow): Incident {
  return {
    id: incident.id,
    onCallPeriodId: incident.onCallPeriodId,
    name: incident.name,
    startDateTime: formatApiTimestamp(incident.startDateTime),
    endDateTime: formatApiTimestamp(incident.endDateTime),
    createdAt: formatApiTimestamp(incident.createdAt)
  }
}
