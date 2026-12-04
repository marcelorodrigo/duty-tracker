import Decimal from 'decimal.js'
import type { OvertimeEntry } from '../../../contract/overtime'
import { isApiError } from '~/api'

/**
 * The incident's overtime, as one line the period detail can print.
 *
 * The wording is `hoursSummary`'s in `usecase/on-call-period/earnings.ts` — the claimed base hours,
 * then one figure per allowance percentage, highest first, joined with ` + ` — because the report and
 * the earnings screen show the same sentence for the same segments and two spellings of one figure
 * would read as two different answers. The main process builds that string inside the earnings
 * answer; here the window only has the entries `incidents:calculate` returned, so it builds the same
 * one from them.
 *
 * The arithmetic is `Decimal`, not `number`: hours arrive as exact text at scale 4, and a float sum
 * of `0.1` and `0.2` prints `0.30000000000000004`. Percentages group by value, not by spelling, as
 * Java's `TreeMap` compared them.
 */

/** `bigdecimal.stripTrailingZeros().toPlainString()`: `2.0000` is `'2'`, `2.5000` is `'2.5'`. */
function plain(value: Decimal): string {
  return value.toFixed()
}

export function overtimeSummary(entries: readonly OvertimeEntry[]): string {
  let overtimeHours = new Decimal(0)
  const allowanceByPercentage = new Map<string, { percentage: Decimal; hours: Decimal }>()

  for (const entry of entries) {
    // The contract sets one hours field per line kind (`OvertimeEntryResponse`), so the `?? 0` cannot
    // fire on an answer this app produced; it keeps a malformed line from throwing inside a computed.
    if (!entry.isAllowanceEntry) {
      overtimeHours = overtimeHours.plus(entry.overtimeHours ?? 0)

      continue
    }

    const percentage = new Decimal(entry.allowancePercentage ?? 0)
    const key = percentage.toString()
    const group = allowanceByPercentage.get(key)

    if (group === undefined) {
      allowanceByPercentage.set(key, {
        percentage,
        hours: new Decimal(entry.allowanceHours ?? 0)
      })
    } else {
      group.hours = group.hours.plus(entry.allowanceHours ?? 0)
    }
  }

  const parts: string[] = []

  if (overtimeHours.greaterThan(0)) {
    parts.push(`${plain(overtimeHours)}h overtime`)
  }

  const highestFirst = [...allowanceByPercentage.values()].sort((left, right) =>
    right.percentage.comparedTo(left.percentage)
  )

  for (const group of highestFirst) {
    parts.push(`${plain(group.hours)}h ${plain(group.percentage)}% allowance`)
  }

  return parts.join(' + ')
}

/**
 * The one domain refusal the overtime calculation answers with that a reader has to understand: an
 * incident wholly inside the profile's working hours is a valid row the calculation will not price,
 * and `All hours fall within working hours` is the domain's wording, not a sentence for a screen.
 * Every other failure is returned as `null` and the screen reports it with the envelope's message.
 */
export function overtimeRefusal(error: unknown): string | null {
  if (isApiError(error) && error.code === 'INCIDENT_DURING_WORKING_HOURS') {
    return 'No overtime: every hour of this incident falls inside working hours.'
  }

  return null
}
