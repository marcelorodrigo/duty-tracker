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

/** One grouped line, with the decimals still exact; the response mapper does the formatting. */
export interface GroupedOvertimeLine {
  readonly date: LocalDate
  readonly isAllowanceEntry: boolean
  readonly allowancePercentage: Decimal | null
  readonly hours: Decimal
  readonly incidentIds: readonly number[]
}

interface Group {
  readonly date: LocalDate
  readonly isAllowanceEntry: boolean
  readonly allowancePercentage: Decimal | null
  hours: Decimal
  readonly incidentIds: number[]
}

/**
 * The grouping itself. The key is the date's text, the flag and the percentage's text, which is how
 * Java's record key compared them for values read from one column — every allowance percentage of
 * one line comes from the same `NUMERIC(10,4)` row, so the texts are the column's own scale.
 */
export function groupOvertimeLines(
  segments: readonly ReportOvertimeSegment[]
): GroupedOvertimeLine[] {
  const groups = new Map<string, Group>()

  for (const segment of segments) {
    const entry = segment.entry
    const key = groupKey(entry)
    const hours = entry.isAllowanceEntry ? entry.allowanceHours : entry.overtimeHours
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

    group.hours = group.hours.plus(hours!)

    if (!group.incidentIds.includes(segment.incidentId)) {
      group.incidentIds.push(segment.incidentId)
    }
  }

  return [...groups.values()].map((group) => ({
    date: group.date,
    isAllowanceEntry: group.isAllowanceEntry,
    allowancePercentage: group.allowancePercentage,
    hours: group.hours,
    incidentIds: group.incidentIds
  }))
}

function groupKey(entry: OvertimeEntry): string {
  const percentage = entry.allowancePercentage === null ? '' : entry.allowancePercentage.toString()

  return `${formatLocalDate(entry.date)}|${entry.isAllowanceEntry}|${percentage}`
}
