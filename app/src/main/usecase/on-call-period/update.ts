import type { OnCallPeriod } from '../../../contract/on-call-period'
import { OnCallPeriodNotFoundError, OnCallPeriodOverlapError } from '../../domain/errors'
import { formatLocalDate } from '../../domain/local-date'
import { formatLocalDateTime, parseLocalDateTime } from '../../domain/local-date-time'
import { validateOnCallPeriod } from '../../domain/on-call-period'
import type { OnCallPeriodUpdate } from './inputs'
import { toPeriodResponse, type HolidayRow, type PeriodRow } from './response'

export interface PeriodUpdater {
  findById(id: number): PeriodRow | undefined

  update(
    id: number,
    values: { readonly startDateTime: string; readonly endDateTime: string }
  ): boolean

  existsOverlapping(start: string, end: string, excludeId: number | null): boolean
}

export interface UpdateHolidayStore {
  findByPeriodId(periodId: number): HolidayRow[]

  /** `HolidayGateway.deleteOutOfRange`: a date the new range no longer covers stops being a holiday. */
  deleteOutOfRange(periodId: number, startDate: string, endDate: string): void
}

/** What the store's `transaction` (§`main/store/database.ts`) offers a use case that needs one. */
export interface TransactionRunner {
  transaction<Result>(work: () => Result): Result
}

/**
 * `UpdateOnCallPeriodUseCase` (#491).
 *
 * Two things about the order are deliberate. The range is validated and the overlap is asked about
 * before the row is looked up, because that is the order Java ran them in: an overlapping range on an
 * id that does not exist answers overlap, not "not found". And the holidays outside the new range are
 * pruned after the save, in the same call, so shortening a period cannot leave a holiday stranded on a
 * day it no longer covers.
 *
 * The save and the prune run inside one transaction, which is what Java's `@Transactional` bought: a
 * failure between them would otherwise leave the new range stored and the holidays that fall outside
 * it still attached.
 */
export function updateOnCallPeriod(
  periods: PeriodUpdater,
  holidays: UpdateHolidayStore,
  transactions: TransactionRunner
) {
  return (input: OnCallPeriodUpdate): OnCallPeriod => {
    const start = parseLocalDateTime(input.startDateTime)
    const end = parseLocalDateTime(input.endDateTime)

    validateOnCallPeriod(start, end)

    if (periods.existsOverlapping(input.startDateTime, input.endDateTime, input.id)) {
      throw new OnCallPeriodOverlapError()
    }

    return transactions.transaction(() => {
      const existing = periods.findById(input.id)

      if (existing === undefined) {
        throw new OnCallPeriodNotFoundError(input.id)
      }

      periods.update(existing.id, {
        startDateTime: formatLocalDateTime(start),
        endDateTime: formatLocalDateTime(end)
      })

      const saved = periods.findById(existing.id)

      if (saved === undefined) {
        throw new Error(`on-call period ${existing.id} is missing right after it was updated`)
      }

      holidays.deleteOutOfRange(saved.id, formatLocalDate(start.date), formatLocalDate(end.date))

      return toPeriodResponse(saved, holidays.findByPeriodId(saved.id))
    })
  }
}
