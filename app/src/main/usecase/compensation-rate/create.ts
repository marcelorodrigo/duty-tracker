import type { CompensationRate, OvertimeDayType, RateCategory } from '../../../contract/compensation-rate'
import {
  CREATED_RATE_CATEGORY,
  duplicateRateError,
  isSameSlot,
  storedSlot,
  validateRateInput,
  type RateInput
} from '../../domain/compensation-rate'
import { toRateResponse, type RateColumns, type RateRow } from './response'

export interface RateCreator {
  findByCategoryAndOvertimeDayType(
    category: RateCategory,
    overtimeDayType: OvertimeDayType
  ): RateRow[]

  create(values: RateColumns): RateRow
}

/**
 * `CreateCompensationRateUseCase` (#490), which is its own validator plus the unique column's
 * backstop.
 *
 * The payload's rules run first (`domain/compensation-rate.ts`), then the duplicate lookup the Java
 * validator ran — compared as `LocalTime` values, so a request's `'18:00'` collides with the column's
 * `'18:00:00'`. The insert is guarded as well: the table's `UNIQUE` index folds NULLs so it refuses
 * exactly the rows the lookup does, and a collision that got past the lookup (a second window
 * creating at the same time) has to answer the same refusal rather than escape as `INTERNAL` with a
 * database error in it.
 */
export function createCompensationRate(rates: RateCreator) {
  return (input: RateInput): CompensationRate => {
    const validated = validateRateInput(input)

    const existing = rates.findByCategoryAndOvertimeDayType(
      CREATED_RATE_CATEGORY,
      validated.overtimeDayType
    )
    const refuseDuplicate = () =>
      duplicateRateError(validated.overtimeDayType, validated.timeFrom, validated.timeTo)

    if (existing.some((row) => isSameSlot(row, validated.timeFrom, validated.timeTo))) {
      throw refuseDuplicate()
    }

    const values: RateColumns = {
      rateCategory: CREATED_RATE_CATEGORY,
      overtimeDayType: validated.overtimeDayType,
      label: validated.label,
      timeFrom: storedSlot(validated.timeFrom),
      timeTo: storedSlot(validated.timeTo),
      percentage: validated.percentage
    }

    let created: RateRow

    try {
      created = rates.create(values)
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw refuseDuplicate()
      }

      throw error
    }

    return toRateResponse(created)
  }
}

/**
 * The driver's message for the table's unique index, which is the only constraint a create can hit.
 * SQLite names either the table's columns or the index itself, and both carry the table's name.
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes('UNIQUE constraint failed') &&
    error.message.includes('compensation_rate')
  )
}
