import { DAYS_OF_WEEK, type DayOfWeek } from '../../contract/profile'

/**
 * `workingDays` crosses the boundary as a set of day names in any order — the Java request carried a
 * `Set<DayOfWeek>`, so a duplicate collapsed and the order meant nothing. Two orders leave this
 * module, and they differ on purpose:
 *
 * - the column is the alphabetical CSV `DayOfWeekSetConverter` wrote (`'FRIDAY,MONDAY,…'`);
 * - the response is calendar order, the `Comparator.comparingInt(DayOfWeek::getValue)` the Java use
 *   cases sorted with (`'MONDAY,…,SUNDAY'`).
 *
 * Reading the column back in calendar order would answer the seed's `'FRIDAY,MONDAY,…'` unchanged,
 * which is the bug this module exists to prevent: the Java API never answered that.
 */

/** The column's text as the set of days it means. An unknown name is a corrupt row, not a day. */
export function parseWorkingDays(column: string): DayOfWeek[] {
  return column
    .split(',')
    .filter((name) => name !== '')
    .map(toDayOfWeek)
}

/** The column's text for a set of days: unique, alphabetically sorted, exactly as Java stored it. */
export function storeWorkingDays(days: readonly DayOfWeek[]): string {
  return [...new Set(days)].sort().join(',')
}

/** The response's order: unique, Monday first, the way `DayOfWeek.getValue()` orders 1 through 7. */
export function calendarOrder(days: readonly DayOfWeek[]): DayOfWeek[] {
  return [...new Set(days)].sort((left, right) => value(left) - value(right))
}

function value(day: DayOfWeek): number {
  return DAYS_OF_WEEK.indexOf(day) + 1
}

function toDayOfWeek(name: string): DayOfWeek {
  const day = DAYS_OF_WEEK.find((candidate) => candidate === name)

  if (day === undefined) {
    throw new RangeError(`not a day of the week: ${JSON.stringify(name)}`)
  }

  return day
}
