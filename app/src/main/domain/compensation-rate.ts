import Decimal from 'decimal.js'
import type { OvertimeDayType, RateCategory } from '../../contract/compensation-rate'
import {
  DuplicateCompensationRateError,
  InvalidCompensationRateError
} from './errors'
import { compareLocalTimes, formatLocalTime, parseLocalTime } from './local-time'
import {
  RATE_PERCENTAGE_SCALE,
  formatDecimal,
  fromStoredDecimal,
  roundRatePercentage
} from './money'

/**
 * The rate table's rules: `CreateCompensationRateValidator` and `UpdateCompensationRateValidator`,
 * which checked the fields in the order written here, plus the two spellings the table keeps — a
 * slot as `'HH:MM:SS'` in the column and `'HH:mm'` over the boundary, and a percentage at
 * `NUMERIC(10,4)`.
 *
 * The duplicate lookup needs the store, so it stays in `usecase/compensation-rate/create.ts`, after
 * these checks, where the Java validator ran it.
 */

/** The editable values of a create, as the boundary parsed them. */
export interface RateInput {
  readonly overtimeDayType?: OvertimeDayType | null
  readonly label: string
  readonly timeFrom?: string | null
  readonly timeTo?: string | null
  readonly percentage: string
}

/** What a validated payload carries: the fields the Java validator demanded are present. */
export interface ValidatedRateInput {
  readonly overtimeDayType: OvertimeDayType
  readonly label: string
  /** `'HH:mm'`, whatever form the payload used. */
  readonly timeFrom: string
  readonly timeTo: string
  /** The exact decimal at the column's scale: `'62.5000'`. */
  readonly percentage: string
}

/** The largest value `NUMERIC(10,4)` holds: ten digits, four of them after the point. */
const MAX_RATE_PERCENTAGE = new Decimal(1_000_000)

/** `CreateCompensationRateValidator`, first rule first. */
export function validateRateInput(input: RateInput): ValidatedRateInput {
  if (input.overtimeDayType === undefined || input.overtimeDayType === null) {
    throw new InvalidCompensationRateError('overtimeDayType is required', 'overtimeDayType')
  }

  if (
    input.timeFrom === undefined ||
    input.timeFrom === null ||
    input.timeTo === undefined ||
    input.timeTo === null
  ) {
    throw new InvalidCompensationRateError(
      'timeFrom and timeTo are required',
      'timeFrom'
    )
  }

  return {
    overtimeDayType: input.overtimeDayType,
    label: input.label,
    timeFrom: boundarySlot(input.timeFrom),
    timeTo: boundarySlot(input.timeTo),
    percentage: ratePercentage(input.percentage)
  }
}

/**
 * `UpdateCompensationRateValidator`'s one field rule: a percentage may be zero but not negative. The
 * boundary's `decimalString` already refuses a sign, so this is reachable only by a caller inside the
 * app — the rule is ported anyway, because it is what the Java validator did.
 */
export function validateRatePercentage(text: string): string {
  if (fromStoredDecimal(text).isNegative()) {
    throw new InvalidCompensationRateError('percentage must be >= 0', 'percentage')
  }

  return ratePercentage(text)
}

/**
 * `setScale(4, HALF_UP)`, which is what the column did to a percentage written to it, and the range
 * `NUMERIC(10,4)` holds: six integer digits, so anything below one million.
 *
 * Postgres refused a value wider than the column and the API turned that into a 500. This table is
 * TEXT, so the column's width has to be a rule here instead; the check runs on the rounded value,
 * because `999999.99995` is the million it rounds to rather than the value it was sent as.
 */
export function ratePercentage(text: string): string {
  const rounded = roundRatePercentage(fromStoredDecimal(text))

  if (rounded.abs().greaterThanOrEqualTo(MAX_RATE_PERCENTAGE)) {
    throw new InvalidCompensationRateError(
      'percentage must be less than 1000000',
      'percentage'
    )
  }

  return formatDecimal(rounded, RATE_PERCENTAGE_SCALE)
}

/** A slot in the text the column holds: `'22:30'` becomes `'22:30:00'`. */
export function storedSlot(text: string): string {
  return formatLocalTime(parseLocalTime(text), { withSeconds: true })
}

/**
 * A slot in the text the boundary carries: the column's `'22:30:00'` and a request's `'22:30'` both
 * become `'22:30'`, which is also `LocalTime.toString()`'s form for a minute-precision time.
 */
export function boundarySlot(text: string): string {
  return formatLocalTime(parseLocalTime(text))
}

/**
 * Whether a stored row is the slot a payload names. Java compared `LocalTime` values, so the column's
 * `'18:00:00'` and a request's `'18:00'` are one slot; comparing the text would accept the duplicate
 * and leave the unique index to refuse it.
 */
export function isSameSlot(
  row: { readonly timeFrom: string | null; readonly timeTo: string | null },
  from: string,
  to: string
): boolean {
  return (
    row.timeFrom !== null &&
    row.timeTo !== null &&
    compareLocalTimes(parseLocalTime(row.timeFrom), parseLocalTime(from)) === 0 &&
    compareLocalTimes(parseLocalTime(row.timeTo), parseLocalTime(to)) === 0
  )
}

/**
 * `DuplicateCompensationRateException`'s message, with `LocalTime.toString()`'s spelling: a slot with
 * no seconds prints `'18:00'`, which is also the text the boundary carries.
 */
export function duplicateRateError(
  overtimeDayType: OvertimeDayType,
  timeFrom: string,
  timeTo: string
): DuplicateCompensationRateError {
  return new DuplicateCompensationRateError(
    `An OVERTIME_ALLOWANCE rate already exists for overtimeDayType=${overtimeDayType}` +
      ` timeFrom=${boundarySlot(timeFrom)} timeTo=${boundarySlot(timeTo)}`
  )
}

/** The category every create writes, as the Java use case hardcoded it. */
export const CREATED_RATE_CATEGORY: RateCategory = 'OVERTIME_ALLOWANCE'
