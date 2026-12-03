import type { Holiday } from '../../../contract/on-call-period'
import { OnCallPeriodNotFoundError } from '../../domain/errors'
import type { PeriodFinder, PeriodHolidayReader } from './get'
import type { PeriodId } from './inputs'
import { toHolidayResponse } from './response'

/**
 * `GetOnCallPeriodHolidaysUseCase` (#492): the missing period is a refusal with its id, as Java's
 * was, and the stored set answers in date order because that is the order the repository reads it
 * in — the screen shows a week's holidays as a calendar, not as the order rows happened to arrive.
 *
 * The ports are `get.ts`'s, because the detail body and this operation read the same two things: a
 * period to prove it exists, and the holidays attached to it.
 */
export function getHolidays(periods: PeriodFinder, holidays: PeriodHolidayReader) {
  return (input: PeriodId): Holiday[] => {
    const period = periods.findById(input.id)

    if (period === undefined) {
      throw new OnCallPeriodNotFoundError(input.id)
    }

    return holidays.findByPeriodId(period.id).map(toHolidayResponse)
  }
}
