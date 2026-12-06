import Decimal from 'decimal.js'
import type { StandbyRateType } from '../../../contract/earnings'
import type { GroupedOvertimeEntry, OnCallPeriodReport } from '../../../contract/report'
import { formatDateShort, formatDateTime } from './dates'
import { plainDecimal } from './decimal'

/**
 * The MyHR contribution sheet, built from the report the main process answered (#502).
 *
 * The report is a screen of tables; MyHR is a form a reader fills in entry by entry, so the
 * copyable half is a plain-text sheet rather than a picture of the tables: one line per entry with
 * the plan, the option, the date and the hours — the four fields the contribution form asks for, tab
 * separated so it lands in a spreadsheet and reads as columns on the clipboard.
 *
 * The wording is chosen for the form, not for the screen:
 *
 * - **A standby option is named as MyHR names it** (`doc/hr-submission-guide.md`). That is the one
 *   cell the reader has to match against a dropdown, so it is the form's spelling — a hyphen, and the
 *   slash — not the en dash the seed's compensation label carries.
 * - **An allowance line says `<n>% allowance`**, the sentence the implemented screen already prints. MyHR
 *   offers two option names for an allowance bracket (`Extra Hours <n>%` and `Hours overtime all
 *   <n>%`) and the report does not know which one a reader's form shows, so the sheet names the
 *   bracket and lets them pick rather than inventing one of the two.
 *
 * Two rules the sheet inherits from the report, because a second spelling of one figure reads as a
 * second figure:
 *
 * - **Hours are the report's own text**, at the scale the calculation wrote them (`'15.0000'`).
 *   MyHR takes the number the calculation produced, and a float would print `15`.
 * - **The lines keep the report's order.** Standby days first, in date order, then the grouped
 *   overtime lines as they were grouped. Re-sorting here would answer an order the main process never
 *   promised, and the form does not care.
 *
 * A percentage loses the rate column's padding (`'50.0000'` is `50`): it is a rate, not money at two
 * decimals or hours at four, and `50.0000%` is a figure nobody writes on the form.
 */

/** The two plan labels the contribution form offers, verbatim. */
export const STANDBY_PLAN = 'NL Allowances - Standby allowance'

export const OVERTIME_PLAN = 'NL Overtime Hours'

/** The form's standby options, in the guide's spelling, keyed by the rate type that earns them. */
const STANDBY_OPTIONS = {
  WEEKDAY_SATURDAY: 'Monday-Saturday',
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

  return `${plainDecimal(new Decimal(line.allowancePercentage))}% allowance`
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
