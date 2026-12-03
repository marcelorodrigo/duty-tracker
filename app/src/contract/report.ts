import { z } from 'zod'
import { onCallDayEntrySchema } from './earnings'
import { holidaySchema } from './on-call-period'
import { apiTimestamp, decimalString, localDateString } from './values'

/**
 * The MyHR report as the window sees it: the Java `OnCallPeriodReportResponse` and its
 * `GroupedOvertimeEntryResponse`, field for field. One response carries the whole period — its
 * standby lines, its holidays and the overtime lines grouped the way the MyHR sheet wants them — so
 * a report screen makes one call, and a golden fixture compares against the shape the Java build
 * answered with.
 *
 * Grouping happens in the main process, not on the screen: the Java use case merged the lines before
 * they left the API, and the fixtures pin both the aggregate and the order it arrived in.
 */

/**
 * `GroupedOvertimeEntryResponse`: every segment that shares a date, an option and an allowance
 * percentage, summed and named by the incidents that contributed to it.
 *
 * `hours` is the sum of the already-rounded per-segment hours, never a re-rounding of the merged
 * total — two half-hour segments claim two hours, not one (`doc/` and the Java use case agree).
 */
export const groupedOvertimeEntrySchema = z.object({
  /** `'YYYY-MM-DD'`, the day the segments started on. */
  date: localDateString,
  /** False on the base line, true on the allowance line it prices. */
  isAllowanceEntry: z.boolean(),
  /** Set on an allowance line at the rate column's scale, `'50.0000'`; null on the base line. */
  allowancePercentage: decimalString.nullable(),
  /** The summed hours at scale 4: `'3.0000'`. */
  hours: decimalString,
  /** The incidents contributing to the line, in the order their segments arrived, each once. */
  incidentIds: z.array(z.int())
})

export type GroupedOvertimeEntry = z.infer<typeof groupedOvertimeEntrySchema>

/** `OnCallPeriodReportResponse`: the whole period in one body, as the Java API answered it. */
export const onCallPeriodReportSchema = z.object({
  periodId: z.int(),
  /** `'YYYY-MM-DDTHH:MM:SS'`: the Java API's text, formatted from the store's minute. */
  periodStart: apiTimestamp,
  periodEnd: apiTimestamp,
  /** The incidents of the period, as `incidentIds.length` — Java counted them, it did not group them. */
  incidentCount: z.int(),
  incidentIds: z.array(z.int()),
  holidays: z.array(holidaySchema),
  /** One entry per date, exactly as `onCallPeriods:calculate` answers them. */
  standbyLines: z.array(onCallDayEntrySchema),
  /** The grouped MyHR overtime lines: base lines and allowance lines, in first-seen order. */
  overtimeLines: z.array(groupedOvertimeEntrySchema)
})

export type OnCallPeriodReport = z.infer<typeof onCallPeriodReportSchema>
