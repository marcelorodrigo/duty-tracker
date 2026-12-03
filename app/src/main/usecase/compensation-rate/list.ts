import type { CompensationRateList } from '../../../contract/compensation-rate'
import {
  readPage,
  toPageRequest,
  type PageQuery,
  type Pager,
  type SortOrder
} from '../pagination'
import { toRateResponse, type RateRow } from './response'

/**
 * Exactly the whitelist the Java controller declared: `CompensationRateController.SORTABLE_FIELDS`.
 * A field that is not here is refused by `pagination.ts`, never silently dropped.
 */
export const SORTABLE_FIELDS = [
  'id',
  'rateCategory',
  'overtimeDayType',
  'label',
  'timeFrom',
  'timeTo',
  'percentage'
] as const

/** `CompensationRateController.DEFAULT_SORT`: the seed's own order, the base rates first. */
export const DEFAULT_SORT: readonly SortOrder[] = [{ field: 'id', direction: 'ASC' }]

/**
 * `GetCompensationRateTableUseCase` (#490).
 *
 * Unlike the period list, this one gets no `id ASC` tie-breaker: the Java controller never added
 * one here, so a page sorted on a column with ties is ordered however the store answers. A fixture
 * that wants a stable order has to name the second key in its `sort`, as the goldens do.
 */
export function listCompensationRates(rates: Pager<RateRow>) {
  return (input: PageQuery): CompensationRateList => {
    const request = toPageRequest(input, {
      sortableFields: SORTABLE_FIELDS,
      defaultSort: DEFAULT_SORT
    })
    const { rows, ...page } = readPage(rates, request)

    return { content: rows.map(toRateResponse), ...page }
  }
}
