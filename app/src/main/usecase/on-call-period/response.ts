import type { Holiday, OnCallPeriod } from '../../../contract/on-call-period'
import { formatApiTimestamp } from '../../domain/api-timestamp'

/**
 * The rows these use cases read, in the strings the store keeps. Declared here rather than imported
 * from the store, so the use-case layer cannot reach the database (the #473 dependency rules);
 * `store.periods` and `store.holidays` satisfy them structurally.
 */

export interface PeriodRow {
  readonly id: number
  /** `'YYYY-MM-DDTHH:MM'`, the store's minute form. */
  readonly startDateTime: string
  readonly endDateTime: string
  readonly createdAt: string
}

export interface HolidayRow {
  /** `'YYYY-MM-DD'`. */
  readonly date: string
  readonly name: string
}

/** A holiday read for several periods at once, which is how a page is assembled in one query. */
export interface PeriodHolidayRow extends HolidayRow {
  readonly onCallPeriodId: number
}

/** `HolidayResponseMapper`: the row is already the API's shape, so this only drops the foreign key. */
export function toHolidayResponse(holiday: HolidayRow): Holiday {
  return { date: holiday.date, name: holiday.name }
}

/**
 * `OnCallPeriodResponse`, field for field. The timestamps go through `formatApiTimestamp`, because
 * the API wrote seconds that the store does not keep — and a golden fixture compares the text.
 */
export function toPeriodResponse(period: PeriodRow, holidays: readonly HolidayRow[]): OnCallPeriod {
  return {
    id: period.id,
    startDateTime: formatApiTimestamp(period.startDateTime),
    endDateTime: formatApiTimestamp(period.endDateTime),
    holidays: holidays.map(toHolidayResponse),
    createdAt: formatApiTimestamp(period.createdAt)
  }
}
