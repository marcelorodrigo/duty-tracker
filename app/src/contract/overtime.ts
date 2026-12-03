import { z } from 'zod'
import { decimalString, localDateString, timeOfDay } from './values'

/**
 * The incident overtime calculation as the window sees it: the Java `OvertimeEntriesResponse` and its
 * `OvertimeEntryResponse`, field for field, so a golden fixture compares against the same shape the
 * port answers with.
 *
 * The Java API serialised the entry's `BigDecimal`s at the scale each value carried and its
 * `LocalTime`s with seconds, so the hours are `'1.0000'`, the allowance percentage `'50.0000'` and the
 * times `'04:00:00'`. Every null is a field the other kind of line owns: a base line has the hours,
 * an allowance line has the same hours and its percentage.
 */

/** `OvertimeEntryResponse`: one base or allowance line of an incident's overtime. */
export const overtimeEntrySchema = z.object({
  incidentId: z.int(),
  /** Set on a base line: the claimed hours at scale 4, never zero. */
  overtimeHours: decimalString.nullable(),
  /** Set on an allowance line: the same hours the base line claimed, at scale 4. */
  allowanceHours: decimalString.nullable(),
  /** Set on an allowance line: the slot's percentage at the column's scale, `'50.0000'`. */
  allowancePercentage: decimalString.nullable(),
  /** `'YYYY-MM-DD'`, which moves past midnight while the day type does not. */
  date: localDateString,
  /** `'HH:MM:SS'`: the Java API's text, which always wrote the seconds. */
  timeFrom: timeOfDay,
  timeTo: timeOfDay,
  /** True on the allowance line, false on the base line it prices. */
  isAllowanceEntry: z.boolean()
})

export type OvertimeEntry = z.infer<typeof overtimeEntrySchema>

/** `OvertimeEntriesResponse`: one incident's overtime lines, in the order Java emitted them. */
export const overtimeEntriesSchema = z.object({
  incidentId: z.int(),
  entries: z.array(overtimeEntrySchema)
})

export type OvertimeEntries = z.infer<typeof overtimeEntriesSchema>
