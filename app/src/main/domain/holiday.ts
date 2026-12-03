import type { FieldIssue } from '../../contract/result'
import { HolidayAlreadyRegisteredError, HolidayDateOutOfPeriodError } from './errors'
import {
  compareLocalDates,
  formatLocalDate,
  parseLocalDate,
  type LocalDate
} from './local-date'

/**
 * What a screen may submit as a period's holiday set: the two values `HolidayResponse` carries, in
 * the text the store keeps (`'YYYY-MM-DD'`). The boundary has already checked the shape and that the
 * day exists; these are the rules that need the period to decide.
 */
export interface HolidayInput {
  readonly date: string
  readonly name: string
}

/** The period a holiday has to fall in, as the calendar days its timestamps name. */
export interface HolidayRange {
  readonly start: LocalDate
  readonly end: LocalDate
}

/**
 * `UpdateHolidaysValidator`'s rules, ported as far as it had any — it had none — and then the two
 * the desktop app needs because its screen edits the list rather than one row.
 *
 * The range is inclusive at both ends, as `HolidayGateway.deleteOutOfRange` is: a period runs from
 * one handover to the next, so its end date is half inside it, and the handover fixture stores a
 * holiday on exactly that day. Comparing timestamps instead of dates would refuse it.
 *
 * Both refusals carry field paths (`holidays.<index>.date`), which the Java problem detail could not
 * say: the screen shows the message on the row that has to change.
 *
 * The order is deliberate. A date outside the range is wrong wherever it sits, while a repeat is
 * only wrong once the first row is a holiday the period can hold; and one `Result` carries one code,
 * so the two rules cannot answer together.
 */
export function validateHolidays(holidays: readonly HolidayInput[], range: HolidayRange): void {
  const dates = holidays.map((holiday) => parseLocalDate(holiday.date))
  const message = formatRange(range)

  const outside = dates.flatMap((date, index) =>
    compareLocalDates(date, range.start) < 0 || compareLocalDates(date, range.end) > 0
      ? [dateIssue(index, message)]
      : []
  )

  if (outside.length > 0) {
    throw new HolidayDateOutOfPeriodError(message, outside)
  }

  const seen = new Set<string>()
  const repeated: FieldIssue[] = []

  for (const [index, date] of dates.entries()) {
    const day = formatLocalDate(date)

    if (seen.has(day)) {
      repeated.push(dateIssue(index, 'Holiday already registered for this date'))
    }

    seen.add(day)
  }

  if (repeated.length > 0) {
    throw new HolidayAlreadyRegisteredError(repeated)
  }
}

function dateIssue(index: number, message: string): FieldIssue {
  return { field: `holidays.${index}.date`, message }
}

function formatRange({ start, end }: HolidayRange): string {
  return `Holiday date must fall within the on-call period ${formatLocalDate(start)} to ${formatLocalDate(end)}`
}
