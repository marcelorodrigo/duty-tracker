import { describe, expect, it } from 'vitest'
import type { OvertimeEntry } from '../../src/contract/overtime'
import { ApiError } from '~/api'
import { overtimeRefusal, overtimeSummary } from '~/utils/overtime'

/** One base line: the hours the calculation claimed for one segment. */
function base(overtimeHours: string): OvertimeEntry {
  return {
    incidentId: 1,
    overtimeHours,
    allowanceHours: null,
    allowancePercentage: null,
    date: '2025-12-06',
    timeFrom: '21:00:00',
    timeTo: '22:00:00',
    isAllowanceEntry: false
  }
}

/** One allowance line: the same hours, priced at one rate slot's percentage. */
function allowance(allowanceHours: string, allowancePercentage: string): OvertimeEntry {
  return {
    incidentId: 1,
    overtimeHours: null,
    allowanceHours,
    allowancePercentage,
    date: '2025-12-06',
    timeFrom: '21:00:00',
    timeTo: '22:00:00',
    isAllowanceEntry: true
  }
}

describe('overtimeSummary', () => {
  it('sums the claimed hours, as `hoursSummary` in the earnings operation does', () => {
    // The `overtime-saturday-two-allowance-slots` fixture: three one-hour segments, priced at 50%
    // and 75%. A summary that re-derived the hours from the times, or that summed the allowance
    // lines as well, would answer a different figure.
    const entries = [
      base('1.0000'),
      allowance('1.0000', '50.0000'),
      base('1.0000'),
      allowance('1.0000', '75.0000'),
      base('1.0000'),
      allowance('1.0000', '75.0000')
    ]

    expect(overtimeSummary(entries)).toBe('3h overtime + 2h 75% allowance + 1h 50% allowance')
  })

  it('adds at scale 4, so three tenths are exactly zero point three', () => {
    // A float sum answers `0.30000000000000004`, and the screen would print it.
    expect(overtimeSummary([base('0.1000'), base('0.2000')])).toBe('0.3h overtime')
  })

  it('keeps the halves and quarters `stripTrailingZeros` keeps', () => {
    expect(overtimeSummary([base('2.5000'), allowance('0.5000', '35.0000')])).toBe(
      '2.5h overtime + 0.5h 35% allowance'
    )
  })

  it('names the hours alone when no rate slot priced them', () => {
    expect(overtimeSummary([base('2.0000')])).toBe('2h overtime')
  })

  it('answers nothing for no entries', () => {
    expect(overtimeSummary([])).toBe('')
  })
})

describe('overtimeRefusal', () => {
  it('explains an incident that falls entirely inside working hours', () => {
    const error = new ApiError({
      code: 'INCIDENT_DURING_WORKING_HOURS',
      message: 'All hours fall within working hours'
    })

    expect(overtimeRefusal(error)).toBe(
      'No overtime: every hour of this incident falls inside working hours.'
    )
  })

  it('leaves every other failure to the screen that reports it', () => {
    const error = new ApiError({ code: 'INCIDENT_MISSING', message: 'Incident not found: 9' })

    expect(overtimeRefusal(error)).toBeNull()
    expect(overtimeRefusal(new Error('boom'))).toBeNull()
    expect(overtimeRefusal(null)).toBeNull()
  })
})
