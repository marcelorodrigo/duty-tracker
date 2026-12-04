import Decimal from 'decimal.js'
import { describe, expect, it } from 'vitest'
import type { OvertimeEntry as ContractEntry } from '../../../src/contract/overtime'
import { parseLocalDate } from '../../../src/main/domain/local-date'
import { parseLocalTime } from '../../../src/main/domain/local-time'
import type { OvertimeEntry } from '../../../src/main/domain/overtime'
import { hoursSummary } from '../../../src/main/usecase/on-call-period/earnings'
import { OVERTIME_SUMMARY_CASES } from '../../fixtures/overtime-summary'

/**
 * The same sentence the period detail builds in the window, from the entries the calculation
 * produced. The two copies share `test/fixtures/overtime-summary.ts` so neither can drift alone: a
 * change to the grouping, the sort or the join fails here, or in the renderer's suite.
 */
function domainEntry(entry: ContractEntry): OvertimeEntry {
  return {
    date: parseLocalDate(entry.date),
    timeFrom: parseLocalTime(entry.timeFrom),
    timeTo: parseLocalTime(entry.timeTo),
    overtimeHours: entry.overtimeHours === null ? null : new Decimal(entry.overtimeHours),
    allowanceHours: entry.allowanceHours === null ? null : new Decimal(entry.allowanceHours),
    allowancePercentage:
      entry.allowancePercentage === null ? null : new Decimal(entry.allowancePercentage),
    isAllowanceEntry: entry.isAllowanceEntry
  }
}

describe('hoursSummary', () => {
  it.each(OVERTIME_SUMMARY_CASES)('builds the shared sentence: $name', ({ entries, summary }) => {
    expect(hoursSummary(entries.map(domainEntry))).toBe(summary)
  })
})
