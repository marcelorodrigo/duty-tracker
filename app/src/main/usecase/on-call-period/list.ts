import type { OnCallPeriodList } from '../../../contract/on-call-period'
import {
  readPage,
  toPageRequest,
  withIdTieBreaker,
  type PageQuery,
  type Pager,
  type SortOrder
} from '../pagination'
import {
  toPeriodResponse,
  type HolidayRow,
  type PeriodHolidayRow,
  type PeriodRow
} from './response'

/**
 * The sortable-field whitelist. A field
 * field that is not here is refused by `pagination.ts`, never silently dropped.
 */
export const SORTABLE_FIELDS = ['id', 'startDateTime', 'endDateTime', 'createdAt'] as const

/** The default order is newest period first. */
export const DEFAULT_SORT: readonly SortOrder[] = [{ field: 'startDateTime', direction: 'DESC' }]

export interface PageHolidayReader {
  findByPeriodIds(periodIds: readonly number[]): PeriodHolidayRow[]
}

/**
 * `listOnCallPeriods` (#491) applies `withIdTieBreaker` to its request.
 *
 * The holidays of the whole page arrive in one query and are grouped here, rather than one query per
 * period: a page of twenty periods should
 * not cost twenty round trips.
 */
export function listOnCallPeriods(periods: Pager<PeriodRow>, holidays: PageHolidayReader) {
  return (input: PageQuery): OnCallPeriodList => {
    const request = withIdTieBreaker(
      toPageRequest(input, { sortableFields: SORTABLE_FIELDS, defaultSort: DEFAULT_SORT })
    )
    const { rows: page, ...rest } = readPage(periods, request)

    const holidaysByPeriod = groupByPeriod(
      page.length === 0 ? [] : holidays.findByPeriodIds(page.map((period) => period.id))
    )

    return {
      content: page.map((period) =>
        toPeriodResponse(period, holidaysByPeriod.get(period.id) ?? [])
      ),
      ...rest
    }
  }
}

function groupByPeriod(rows: readonly PeriodHolidayRow[]): Map<number, HolidayRow[]> {
  const byPeriod = new Map<number, HolidayRow[]>()

  for (const row of rows) {
    const forThisPeriod = byPeriod.get(row.onCallPeriodId) ?? []

    forThisPeriod.push({ date: row.date, name: row.name })
    byPeriod.set(row.onCallPeriodId, forThisPeriod)
  }

  return byPeriod
}
