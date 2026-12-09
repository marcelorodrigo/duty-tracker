import {
  parseDate,
  parseDateTime,
  toCalendarDateTime,
  type CalendarDate,
  type CalendarDateTime,
  type DateValue
} from '@internationalized/date'

/**
 * The renderer's formatting, over the wall-clock text the app means: the operations answer
 * `'YYYY-MM-DDTHH:MM:SS'` and `clock:now` answers `'YYYY-MM-DDTHH:MM'`.
 *
 * Nothing here builds a `Date`. The text is already the Europe/Amsterdam wall clock, so formatting
 * is a slice and a month name, and the machine's zone can never shift a period into the wrong day.
 * The values `UInputDate` binds to come from `@internationalized/date`, which is the same library
 * the component models.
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

/** `'YYYY-MM-DDTHH:MM'` back to the operation's `'YYYY-MM-DDTHH:MM:SS'`. */
export function apiTimestampOf(wallClock: string): string {
  return wallClock.length === 16 ? `${wallClock}:00` : wallClock
}

/** `'2 Jun 2025'`: no leading zero, as the copy vocabulary writes a date. */
export function formatDate(timestamp: string): string {
  const [year, month, day] = dayPart(timestamp).split('-')

  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`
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

/** The editable value for a stored timestamp, which is what `UInputDate` binds at minute precision. */
export function dateTimeOf(timestamp: string): CalendarDateTime {
  return parseDateTime(minutePart(timestamp))
}

/** The editable value for a stored day, which is what the holiday rows bind at day precision. */
export function dateOf(day: string): CalendarDate {
  return parseDate(dayPart(day))
}

/** A bound value back to the operation's `'YYYY-MM-DDTHH:MM'`, at minute precision. */
export function wallClockOf(value: DateValue): string {
  const dateTime = toCalendarDateTime(value)

  return `${pad(dateTime.year, 4)}-${pad(dateTime.month)}-${pad(dateTime.day)}T${pad(dateTime.hour)}:${pad(dateTime.minute)}`
}

/** A bound day back to `'YYYY-MM-DD'`. */
export function dayOf(value: DateValue): string {
  return `${pad(value.year, 4)}-${pad(value.month)}-${pad(value.day)}`
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}
