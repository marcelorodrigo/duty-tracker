import Decimal from 'decimal.js'

/**
 * Money and hours arithmetic, reproducing the Java `BigDecimal` rules the compensation maths is
 * defined by. Two Java behaviours are reproduced deliberately rather than approximated (#473):
 *
 * - `setScale(scale, RoundingMode.HALF_UP)` — half away from zero, on an exact decimal. Never a
 *   binary float: `0.1 + 0.2` is not money.
 * - `setScale(scale, RoundingMode.UNNECESSARY)` — an assertion that the value already fits the
 *   scale, which throws instead of rounding. `exactlyAtScale` is where the Java overtime split used
 *   it; a value that silently rounded there would report hours nobody worked.
 *
 * Runtime precision is left at Decimal's default (20 significant digits) and every rounding step
 * names its own mode, so nothing here depends on a global setting another module might change.
 * Division is the caller's job to scale, exactly as the Java code wrote explicit
 * `divide(divisor, scale, mode)` rather than relying on a default.
 */

/** The scale money is reported at: `15.00`, `0.06700` stays at its stored scale when only read. */
export const MONEY_SCALE = 2

/** The scale standby and allowance hours are reported at: `15.0000`, `2.0000`. */
export const HOURS_SCALE = 4

/** The scale the percentage columns keep — Java's `NUMERIC(10,5)`: `0.06700`, `100.00000`. */
export const PERCENTAGE_SCALE = 5

/**
 * The scale `compensation_rate.percentage` keeps — Java's `NUMERIC(10,4)`: `50.0000`. The allowance
 * table's own column is one digit shorter than the profile's standby percentages, so it has its own
 * scale rather than borrowing either neighbour's name.
 */
export const RATE_PERCENTAGE_SCALE = 4

/** What Java threw from `setScale(scale, RoundingMode.UNNECESSARY)`: an `ArithmeticException`. */
export class InexactDecimalError extends Error {
  readonly value: string

  readonly scale: number

  constructor(value: string, scale: number) {
    super(`rounding necessary: ${value} does not fit ${scale} decimal places`)
    this.name = 'InexactDecimalError'
    this.value = value
    this.scale = scale
  }
}

/**
 * A value read from the store, exactly as its TEXT column holds it. `'0.06700'` is 0.06700 and not
 * a float that happens to print the same: the stored scale is part of the value the app emits.
 */
export function fromStoredDecimal(text: string): Decimal {
  return new Decimal(text)
}

/**
 * `BigDecimal.valueOf(double)`, which is `BigDecimal(Double.toString(value))`. JavaScript's
 * `String(number)` is the same shortest round-tripping representation (both follow the
 * "shortest that parses back to this double" rule), so the standby-hours path takes the string, not
 * the number, and rounds the decimal Java rounded.
 */
export function fromJavaDouble(raw: number): Decimal {
  return new Decimal(String(raw))
}

/** `setScale(2, RoundingMode.HALF_UP)`: money, and every total the app reports. */
export function roundMoney(value: Decimal): Decimal {
  return value.toDecimalPlaces(MONEY_SCALE, Decimal.ROUND_HALF_UP)
}

/** `setScale(4, RoundingMode.HALF_UP)`: standby hours and overtime hours. */
export function roundHours(value: Decimal): Decimal {
  return value.toDecimalPlaces(HOURS_SCALE, Decimal.ROUND_HALF_UP)
}

/**
 * `setScale(5, RoundingMode.HALF_UP)`, which is what Postgres did to a percentage written to
 * `NUMERIC(10,5)`: `0.07` reads back as `0.07000`, and a sixth decimal rounds away from zero.
 */
export function roundPercentage(value: Decimal): Decimal {
  return value.toDecimalPlaces(PERCENTAGE_SCALE, Decimal.ROUND_HALF_UP)
}

/** `setScale(4, RoundingMode.HALF_UP)`, which is what Postgres did to a rate written to `NUMERIC(10,4)`. */
export function roundRatePercentage(value: Decimal): Decimal {
  return value.toDecimalPlaces(RATE_PERCENTAGE_SCALE, Decimal.ROUND_HALF_UP)
}

/**
 * `setScale(scale, RoundingMode.UNNECESSARY)`: returns the value untouched when it already fits the
 * scale and throws where Java threw, instead of rounding away a difference somebody would have to
 * explain. Trailing zeros are not a difference — `1.5000` fits scale 4 and `1.5` fits it too, as in
 * Java, whose `UNNECESSARY` only objects to *significant* digits beyond the scale.
 */
export function exactlyAtScale(value: Decimal, scale: number): Decimal {
  const truncated = value.toDecimalPlaces(scale, Decimal.ROUND_DOWN)

  if (!truncated.equals(value)) {
    throw new InexactDecimalError(value.toString(), scale)
  }

  return value
}

/**
 * The text a value is stored and emitted as: `toFixed(scale)`, so `15` becomes `'15.0000'` and never
 * `'15'`. The parity fixtures compare these strings, so the scale is not cosmetic.
 */
export function formatDecimal(value: Decimal, scale: number): string {
  return value.toFixed(scale)
}
