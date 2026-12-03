import type { IncidentList } from '../../../contract/incident'
import { readPage, toPageRequest, type Pager, type SortOrder } from '../pagination'
import type { IncidentListQuery } from './inputs'
import { toIncidentResponse, type IncidentRow } from './response'

/**
 * Exactly the whitelist the Java controller declared: `IncidentController.SORTABLE_FIELDS`. A field
 * that is not here is refused by `pagination.ts`, never silently dropped.
 */
export const SORTABLE_FIELDS = [
  'id',
  'onCallPeriodId',
  'name',
  'startDateTime',
  'endDateTime',
  'createdAt'
] as const

/**
 * `IncidentController.DEFAULT_SORT`: the earliest incident first. Note what is *not* here — the
 * period controller wrapped its request in `withIdTieBreaker`, and the incident controller did not,
 * so two incidents starting in the same minute are ordered however the store answers. Adding the
 * tie-breaker would be a difference from the Java build, not a fix.
 */
export const DEFAULT_SORT: readonly SortOrder[] = [{ field: 'startDateTime', direction: 'ASC' }]

/** One page of rows, narrowed to a period when the query named one. */
export interface IncidentPageReader {
  findPage(page: {
    readonly limit: number
    readonly offset: number
    readonly sorts: readonly SortOrder[]
    readonly onCallPeriodId: number | null
  }): IncidentRow[]

  count(onCallPeriodId: number | null): number
}

/**
 * `ListIncidentsUseCase` (#493) and the Java controller's `onCallPeriodId` filter.
 *
 * The filter is part of the page, not a second query: the count has to describe the same set the
 * rows came from, or `totalPages` would describe the whole table. `null` is the filter's absence,
 * which is how the Java query parameter arrived when the window listed every incident.
 */
export function listIncidents(incidents: IncidentPageReader) {
  return (input: IncidentListQuery): IncidentList => {
    const onCallPeriodId = input.onCallPeriodId ?? null
    const request = toPageRequest(input, {
      sortableFields: SORTABLE_FIELDS,
      defaultSort: DEFAULT_SORT
    })
    const pager: Pager<IncidentRow> = {
      findPage: (page) => incidents.findPage({ ...page, onCallPeriodId }),
      count: () => incidents.count(onCallPeriodId)
    }
    const { rows, ...page } = readPage(pager, request)

    return { content: rows.map(toIncidentResponse), ...page }
  }
}
