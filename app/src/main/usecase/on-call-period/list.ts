import type { OnCallPeriodList } from '../../../contract/on-call-period'
import {
  toPageRequest,
  withIdTieBreaker,
  type PageQuery,
  type SortOrder
} from '../pagination'
import {
  toPeriodResponse,
  type HolidayRow,
  type PeriodHolidayRow,
  type PeriodRow
} from './response'

/**
 * Exactly the whitelist the Java controller declared: `OnCallPeriodController.SORTABLE_FIELDS`. A
 * field that is not here is refused by `pagination.ts`, never silently dropped.
 */
export const SORTABLE_FIELDS = ['id', 'startDateTime', 'endDateTime', 'createdAt'] as const

/** `OnCallPeriodController.DEFAULT_SORT`: newest period first. */
export const DEFAULT_SORT: readonly SortOrder[] = [{ field: 'startDateTime', direction: 'DESC' }]

export interface PeriodPager {
  findPage(query: {
    readonly limit: number
    readonly offset: number
    readonly sorts: readonly SortOrder[]
  }): PeriodRow[]

  count(): number
}

export interface PageHolidayReader {
  findByPeriodIds(periodIds: readonly number[]): PeriodHolidayRow[]
}

/**
 * `ListOnCallPeriodsUseCase` (#491), which the Java controller wrapped in
 * `withIdTieBreaker` before calling.
 *
 * The holidays of the whole page arrive in one query and are grouped here, rather than one query per
 * period: the Java case did the same (`findByOnCallPeriodIds`), and a page of twenty periods should
 * not cost twenty round trips.
 */
export function listOnCallPeriods(periods: PeriodPager, holidays: PageHolidayReader) {
  return (input: PageQuery): OnCallPeriodList => {
    const request = withIdTieBreaker(
      toPageRequest(input, { sortableFields: SORTABLE_FIELDS, defaultSort: DEFAULT_SORT })
    )

    const totalElements = periods.count()
    const page = periods.findPage({
      limit: request.size,
      offset: request.page * request.size,
      sorts: request.sorts
    })

    const holidaysByPeriod = groupByPeriod(
      page.length === 0 ? [] : holidays.findByPeriodIds(page.map((period) => period.id))
    )

    return {
      content: page.map((period) =>
        toPeriodResponse(period, holidaysByPeriod.get(period.id) ?? [])
      ),
      page: request.page,
      size: request.size,
      totalElements,
      // Spring Data's `Page.getTotalPages()`, which is 0 for an empty table rather than 1.
      totalPages: Math.ceil(totalElements / request.size)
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
