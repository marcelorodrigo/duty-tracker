import type { OnCallPeriod } from '../../../contract/on-call-period'
import { OnCallPeriodNotFoundError } from '../../domain/errors'
import type { PeriodId } from './inputs'
import { toPeriodResponse, type HolidayRow, type PeriodRow } from './response'

export interface PeriodFinder {
  findById(id: number): PeriodRow | undefined
}

export interface PeriodHolidayReader {
  findByPeriodId(periodId: number): readonly HolidayRow[]
}

/** `GetOnCallPeriodUseCase` (#491): the period with its holidays, or `ON_CALL_PERIOD_MISSING`. */
export function getOnCallPeriod(periods: PeriodFinder, holidays: PeriodHolidayReader) {
  return (input: PeriodId): OnCallPeriod => {
    const period = periods.findById(input.id)

    if (period === undefined) {
      throw new OnCallPeriodNotFoundError(input.id)
    }

    return toPeriodResponse(period, holidays.findByPeriodId(period.id))
  }
}
