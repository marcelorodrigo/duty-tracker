/**
 * The renderer's formatting, over the wall-clock text the app means: the operations answer
 * `'YYYY-MM-DDTHH:MM:SS'` and `clock:now` answers `'YYYY-MM-DDTHH:MM'`.
 *
 * Nothing here builds a `Date`. The text is already the Europe/Amsterdam wall clock, so formatting
 * is a slice and a month name, and the machine's zone can never shift a period into the wrong day.
 * The forms bind wall-clock text and `AppDateTimeField` owns the two controls that write it.
 */

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
] as const

const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
] as const

/** Monday-first short weekday names, matching the calendar's week. */
const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

/** A period's status, read from the clock the main process answers (#500). */
export type PeriodStatus = 'scheduled' | 'active' | 'past'

/** `'2025-12-01'` out of `'2025-12-01T14:00:00'` — the day the value falls on. */
export function dayPart(timestamp: string): string {
  return timestamp.slice(0, 10)
}

/** `'2025-12-01T14:00'`: the minute precision the store keeps and a comparison can use. */
export function minutePart(timestamp: string): string {
  return timestamp.slice(0, 16)
}

/**
 * Days since 1970-01-01 for a civil date, using Howard Hinnant's arithmetic so the week and day
 * differences need no `Date` and cannot be shifted by the machine's zone. 1970-01-01 is day 0.
 */
function daysFromCivil(year: number, month: number, day: number): number {
  const y = year - (month <= 2 ? 1 : 0)
  const era = Math.floor((y >= 0 ? y : y - 399) / 400)
  const yearOfEra = y - era * 400
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear

  return era * 146097 + dayOfEra - 719468
}

function civilDateOf(timestamp: string): [year: number, month: number, day: number] {
  const [year, month, day] = dayPart(timestamp).split('-').map(Number)

  return [year ?? 0, month ?? 0, day ?? 0]
}

/**
 * Whole wall-clock days from one date to another, ignoring the time of day. Negative when `to` is
 * before `from`; the comparison is on civil dates, never on instants.
 */
export function daysBetween(fromTimestamp: string, toTimestamp: string): number {
  const [fromYear, fromMonth, fromDay] = civilDateOf(fromTimestamp)
  const [toYear, toMonth, toDay] = civilDateOf(toTimestamp)

  return daysFromCivil(toYear, toMonth, toDay) - daysFromCivil(fromYear, fromMonth, fromDay)
}

/** `'Wed'`: the short weekday the timeline's date block draws, Monday first. */
export function formatDateBlock(timestamp: string): {
  weekday: string
  day: number
  month: string
} {
  const [year, month, day] = civilDateOf(timestamp)
  // 1970-01-01 was a Thursday: Monday-first index 3, so off-by-three from day 0.
  const weekdayIndex = (((daysFromCivil(year, month, day) + 3) % 7) + 7) % 7

  return {
    weekday: WEEKDAYS_SHORT[weekdayIndex] ?? '',
    day,
    month: MONTHS[month - 1] ?? ''
  }
}

/** `'January 2026'`: the month heading a group of periods shares. */
export function formatMonthYear(timestamp: string): string {
  const [year, month] = civilDateOf(timestamp)

  return `${MONTHS_LONG[month - 1] ?? ''} ${year}`
}

/** `'YYYY-MM-DDTHH:MM'` back to the operation's `'YYYY-MM-DDTHH:MM:SS'`. */
export function apiTimestampOf(wallClock: string): string {
  return wallClock.length === 16 ? `${wallClock}:00` : wallClock
}

/** `'2 Jun 2025'`: no leading zero, as the copy vocabulary writes a date. */
export function formatDate(timestamp: string): string {
  return formattedDay(timestamp, MONTHS)
}

/** `'2 June 2025'`: the month spelled out, for a sentence a screen reader announces. */
export function formatDateLong(timestamp: string): string {
  return formattedDay(timestamp, MONTHS_LONG)
}

function formattedDay(timestamp: string, months: readonly string[]): string {
  const [year, month, day] = dayPart(timestamp).split('-')

  return `${Number(day)} ${months[Number(month) - 1]} ${year}`
}

/** `'02/06/2025'`, for the holiday rows and the compact lists. */
export function formatDateShort(timestamp: string): string {
  const [year, month, day] = dayPart(timestamp).split('-')

  return `${day}/${month}/${year}`
}

/** `'2 Jun 2025 14:00'`. */
export function formatDateTime(timestamp: string): string {
  return `${formatDate(timestamp)} ${minutePart(timestamp).slice(11)}`
}

/**
 * Which of the three states a period is in. Compared on the minute and as text: a wall-clock
 * timestamp sorts lexicographically, and comparing instants would need the zone this app never
 * converts into. The end is exclusive, as the domain's range is: at the handover the next period is
 * active and this one has ended.
 */
export function periodStatus(
  startDateTime: string,
  endDateTime: string,
  now: string
): PeriodStatus {
  const current = minutePart(now)

  if (current < minutePart(startDateTime)) {
    return 'scheduled'
  }

  if (current < minutePart(endDateTime)) {
    return 'active'
  }

  return 'past'
}

export function statusLabel(status: PeriodStatus): string {
  switch (status) {
    case 'active':
      return 'Active'
    case 'scheduled':
      return 'Scheduled'
    default:
      return 'Ended'
  }
}
