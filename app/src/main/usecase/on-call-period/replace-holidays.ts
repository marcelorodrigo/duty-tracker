import type { Holiday } from '../../../contract/on-call-period'
import { OnCallPeriodNotFoundError } from '../../domain/errors'
import { validateHolidays, type HolidayInput } from '../../domain/holiday'
import { parseLocalDateTime } from '../../domain/local-date-time'
import type { PeriodFinder } from './get'
import type { HolidaySet } from './inputs'
import { toHolidayResponse } from './response'

export interface HolidayReplacer {
  /**
   * `HolidayGateway.deleteByOnCallPeriodId` followed by `saveAll`, in one transaction:
   * `store.holidays.replaceForPeriod` is where the two halves land together or not at all.
   */
  replaceForPeriod(periodId: number, holidays: readonly HolidayInput[]): void
}

/**
 * `UpdateHolidaysUseCase` (#492): the period has to exist, the set has to be one the period can
 * hold, and then the stored set is replaced whole.
 *
 * Order matters twice. The existence check runs first, exactly as Java ordered it (its validator
 * was empty and the use case looked the period up before the delete), and the field rules run
 * before the transaction, so a refused set never opens one: the previous holidays are not deleted
 * and re-inserted, they are simply left alone.
 *
 * The answer is the submitted set in the request's own order, which is what Java's `saveAll`
 * echoed back. The read is the operation that answers date order, so the two differ on purpose and
 * as the Java API did; `holiday-replace-writes-the-new-set` submits its dates out of order to keep
 * that visible.
 */
export function replaceHolidays(periods: PeriodFinder, holidays: HolidayReplacer) {
  return (input: HolidaySet): Holiday[] => {
    const period = periods.findById(input.id)

    if (period === undefined) {
      throw new OnCallPeriodNotFoundError(input.id)
    }

    validateHolidays(input.holidays, {
      start: parseLocalDateTime(period.startDateTime).date,
      end: parseLocalDateTime(period.endDateTime).date
    })

    holidays.replaceForPeriod(period.id, input.holidays)

    return input.holidays.map(toHolidayResponse)
  }
}
