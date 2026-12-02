import type Decimal from 'decimal.js'
import { isSameLocalDate, type LocalDate } from './local-date'
import type { LocalDateTime } from './local-date-time'
import { hoursAsDouble, type LocalTime } from './local-time'
import { fromJavaDouble, roundHours } from './money'

/**
 * The standby-hours calculation, ported from
 * `CalculateOnCallDayEntriesUseCase.computeRawHours` expression for expression, because the port
 * has to round to the same four decimals and that depends on the exact `double` Java produced.
 *
 * The rules it implements (`doc/on-call-compensation.md`): a full interior day is 24 hours; a period
 * that starts on a day covers what is left of it (the hours outside the work window on a working
 * day, the whole rest of the day otherwise); a period that ends on a day covers what came before it;
 * and a period inside one day is simply the elapsed hours. The 15-hour cap on working days belongs
 * to the caller (#494), because Java applied it to this result before rounding.
 *
 * Time is wall-clock throughout: a day here is 24 hours of the Amsterdam clock, including the March
 * day that lasts 23 real hours and the October day that lasts 25. That is not a bug to be fixed
 * later — it is what the Java app paid, and what the golden fixtures assert.
 */

/** The hours the profile counts as work; standby outside them is claimable. */
export interface WorkWindow {
  readonly start: LocalTime
  readonly end: LocalTime
}

export interface StandbyPeriod {
  readonly start: LocalDateTime
  readonly end: LocalDateTime
}

/**
 * The raw hours for one day of a period, as the `double` Java computed. `workingDay` is already
 * resolved: the date is one of the profile's working days *and* not a stored holiday.
 */
export function rawStandbyHours(
  period: StandbyPeriod,
  day: LocalDate,
  workingDay: boolean,
  window: WorkWindow
): number {
  const { start, end } = period
  const isStart = isSameLocalDate(day, start.date)
  const isEnd = isSameLocalDate(day, end.date)

  if (isStart && isEnd) {
    const startMinutes = start.time.hour * 60 + start.time.minute
    const endMinutes = end.time.hour * 60 + end.time.minute

    return (endMinutes - startMinutes) / 60.0
  }

  if (isStart) {
    if (!workingDay) {
      return 24.0 - start.time.hour - start.time.minute / 60.0
    }

    const workStart = hoursAsDouble(window.start)
    const workEnd = hoursAsDouble(window.end)
    const onCallStart = start.time.hour + start.time.minute / 60.0
    const preWork = Math.max(0.0, workStart - onCallStart)
    const postWork = Math.max(0.0, 24.0 - Math.max(onCallStart, workEnd))

    return preWork + postWork
  }

  if (isEnd) {
    if (!workingDay) {
      return end.time.hour + end.time.minute / 60.0
    }

    const workStart = hoursAsDouble(window.start)
    const workEnd = hoursAsDouble(window.end)
    const onCallEnd = end.time.hour + end.time.minute / 60.0
    const preWork = Math.min(onCallEnd, workStart)
    const postWork = Math.max(0.0, onCallEnd - workEnd)

    return preWork + postWork
  }

  return 24.0
}

/**
 * `BigDecimal.valueOf(rawHours).setScale(4, RoundingMode.HALF_UP)`, the step that turns the `double`
 * into the stored `'7.0000'` / `'14.8333'`. Call it with the raw hours after the cap, as Java did.
 */
export function standbyHours(rawHours: number): Decimal {
  return roundHours(fromJavaDouble(rawHours))
}
