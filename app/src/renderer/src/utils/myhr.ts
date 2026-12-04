import Decimal from 'decimal.js'
import type { StandbyRateType } from '../../../contract/earnings'
import type { GroupedOvertimeEntry, OnCallPeriodReport } from '../../../contract/report'
import { formatDateShort, formatDateTime } from './dates'

/**
 * The MyHR contribution sheet, built from the report the main process answered (#502).
 *
 * The report is a screen of tables; MyHR is a form a reader fills in entry by entry, so the
 * copyable half is a plain-text sheet rather than a picture of the tables: one line per entry, in
 * the plan, option, date, hours order `doc/hr-submission-guide.md` walks through, tab separated so
 * it lands in a spreadsheet and reads as columns on the clipboard.
 *
 * Two rules the sheet inherits from the report, because a second spelling of one figure reads as a
 * second figure:
 *
 * - **Hours are the report's own text**, at the scale the calculation wrote them (`'15.0000'`).
 *   MyHR takes the number the calculation produced, and a float would print `15`.
 * - **The lines keep the report's order.** Standby days first, in date order, then the grouped
 *   overtime lines as they were grouped. Re-sorting here would answer an order the main process
 *   never promised, and the MyHR form does not care.
 *
 * An allowance line's percentage loses the rate column's padding (`'50.0000'` is `50`): a
 * percentage is a rate, not money at two decimals or hours at four, and `50.0000%` is a figure
 * nobody writes on the form.
 */

/** The two plan labels the contribution form offers, verbatim. */
const STANDBY_PLAN = 'NL Allowances - Standby allowance'

export const OVERTIME_PLAN = 'NL Overtime Hours'

/** The two standby options the form offers, keyed by the rate type that earns them. */
const STANDBY_OPTIONS = {
  WEEKDAY_SATURDAY: 'Monday–Saturday',
  SUNDAY_HOLIDAY: 'Sunday/Holiday'
} as const

export function standbyOptionLabel(rateType: StandbyRateType): string {
  return STANDBY_OPTIONS[rateType]
}

/** `'Overtime hours'` on the base line, `'50% allowance'` on the allowance line that prices it. */
export function overtimeOptionLabel(line: GroupedOvertimeEntry): string {
  if (!line.isAllowanceEntry || line.allowancePercentage === null) {
    return 'Overtime hours'
  }

  return `${new Decimal(line.allowancePercentage).toFixed()}% allowance`
}

/**
 * The whole sheet as one string: a line naming the period, a blank line, the column headings, then
 * one line per entry. The heading line exists because a clipboard holds no context — the reader
 * pastes it beside a MyHR form that names no period.
 */
export function myhrSheet(report: OnCallPeriodReport): string {
  const lines = [
    `Duty Tracker — ${formatDateTime(report.periodStart)} → ${formatDateTime(report.periodEnd)}`,
    '',
    'Plan\tOption\tDate\tHours'
  ]

  for (const line of report.standbyLines) {
    lines.push(
      [STANDBY_PLAN, standbyOptionLabel(line.rateType), formatDateShort(line.date), line.hours].join(
        '\t'
      )
    )
  }

  for (const line of report.overtimeLines) {
    lines.push(
      [OVERTIME_PLAN, overtimeOptionLabel(line), formatDateShort(line.date), line.hours].join('\t')
    )
  }

  return lines.join('\n')
}
