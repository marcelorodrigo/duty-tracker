import Decimal from 'decimal.js'
import { formatLocalDate, type LocalDate } from './local-date'
import type { OvertimeEntry } from './overtime'

/**
 * `GroupOvertimeLinesUseCase`, as a function over the overtime segments the calculation produces.
 *
 * The MyHR sheet wants one row per *option*: the base line of a date, and one allowance line per
 * percentage. So segments are grouped by three things — the date, whether the line is an allowance
 * line, and the allowance percentage (`null` on the base line) — and the group's hours are summed.
 * Java merged into a `LinkedHashMap`, so the answer keeps the order the keys first appeared in: a
 * date's base line before its allowance lines, and the next date after them.
 *
 * Two rules hide in that sum:
 *
 * - **Sum the claimed hours, never re-round them.** Each segment was already rounded up to whole
 *   hours on its own by the overtime calculation; two one-hour segments are two hours. Re-deriving
 *   the hours from the times would shrink them (`GroupedOvertimeEntryResponse.hours` is additive).
 * - **An incident is named once per line.** A 21:00–23:00 incident contributes two segments to one
 *   slot, and the line still lists its id once.
 */

/** One segment of one incident: the incident is what the grouped line names, the entry what it sums. */
export interface ReportOvertimeSegment {
  readonly incidentId: number
  readonly entry: OvertimeEntry
}

/**
 * One grouped line: the accumulator while the segments are walked, and the answer afterwards. The
 * decimals stay exact; the response mapper does the formatting.
 */
export interface GroupedOvertimeLine {
  readonly date: LocalDate
  readonly isAllowanceEntry: boolean
  readonly allowancePercentage: Decimal | null
  hours: Decimal
  incidentIds: number[]
}

/**
 * The grouping itself. Java's key was a record of the date, the flag and the percentage, compared
 * with `BigDecimal.equals` — scale-sensitive, so `50.0` and `50.0000` would have been two lines. The
 * port keys by the percentage's value, which is the same thing for every value this table produces:
 * each line's percentage comes from one `NUMERIC(10,4)` row, so the texts agree on their scale.
 * `hoursSummary` in `earnings.ts` has the same value-based choice for the same reason.
 */
export function groupOvertimeLines(
  segments: readonly ReportOvertimeSegment[]
): GroupedOvertimeLine[] {
  const groups = new Map<string, GroupedOvertimeLine>()

  for (const segment of segments) {
    const entry = segment.entry
    const key = groupKey(entry)
    let group = groups.get(key)

    if (group === undefined) {
      group = {
        date: entry.date,
        isAllowanceEntry: entry.isAllowanceEntry,
        allowancePercentage: entry.allowancePercentage,
        hours: new Decimal(0),
        incidentIds: []
      }
      groups.set(key, group)
    }

    group.hours = group.hours.plus(claimedHours(entry))

    if (!group.incidentIds.includes(segment.incidentId)) {
      group.incidentIds.push(segment.incidentId)
    }
  }

  return [...groups.values()]
}

function groupKey(entry: OvertimeEntry): string {
  const percentage = entry.allowancePercentage === null ? '' : entry.allowancePercentage.toString()

  return `${formatLocalDate(entry.date)}|${entry.isAllowanceEntry}|${percentage}`
}

/**
 * The hours the line claims: the base hours on a base line, the allowance hours on the allowance
 * line it prices. The calculation writes exactly one of the two, which is the invariant the entry
 * type expresses through `isAllowanceEntry`.
 */
function claimedHours(entry: OvertimeEntry): Decimal {
  const hours = entry.isAllowanceEntry ? entry.allowanceHours : entry.overtimeHours

  if (hours === null) {
    throw new Error(
      `Overtime entry for ${formatLocalDate(entry.date)} has no ${entry.isAllowanceEntry ? 'allowance' : 'overtime'} hours`
    )
  }

  return hours
}
