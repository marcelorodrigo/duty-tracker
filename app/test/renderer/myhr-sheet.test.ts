import { describe, expect, it } from 'vitest'
import type { OnCallPeriodReport } from '../../src/contract/report'
import { myhrSheet, overtimeOptionLabel, standbyOptionLabel } from '~/utils/myhr'

/**
 * The report's copyable half: the sheet a reader pastes into MyHR. The expected text is the shape
 * `doc/hr-submission-guide.md` describes — one line per entry, with the plan, the option, the date
 * and the hours the form asks for — so the assertion comes from the guide, not from this module.
 *
 * The report below is one short period: three standby days in both rate types, one of them capped,
 * and three overtime lines — a base line, an allowance line in the same date, and a base line of
 * another date.
 */
const REPORT: OnCallPeriodReport = {
  periodId: 1,
  periodStart: '2025-12-01T14:00:00',
  periodEnd: '2025-12-08T14:00:00',
  incidentCount: 2,
  incidentIds: [1, 2],
  holidays: [{ date: '2025-12-04', name: 'Company day' }],
  standbyLines: [
    {
      date: '2025-12-01',
      dayLabel: 'Monday',
      hours: '7.0000',
      rateType: 'WEEKDAY_SATURDAY',
      capped: false
    },
    {
      date: '2025-12-02',
      dayLabel: 'Tuesday',
      hours: '15.0000',
      rateType: 'WEEKDAY_SATURDAY',
      capped: true
    },
    {
      date: '2025-12-07',
      dayLabel: 'Sunday',
      hours: '24.0000',
      rateType: 'SUNDAY_HOLIDAY',
      capped: false
    }
  ],
  overtimeLines: [
    {
      date: '2025-12-02',
      isAllowanceEntry: false,
      allowancePercentage: null,
      hours: '2.0000',
      incidentIds: [1]
    },
    {
      date: '2025-12-02',
      isAllowanceEntry: true,
      allowancePercentage: '50.0000',
      hours: '1.0000',
      incidentIds: [1]
    },
    {
      date: '2025-12-03',
      isAllowanceEntry: false,
      allowancePercentage: null,
      hours: '1.0000',
      incidentIds: [2]
    }
  ]
}

describe('the MyHR sheet', () => {
  it('writes a header, then one tab-separated line per MyHR entry', () => {
    expect(myhrSheet(REPORT)).toBe(
      [
        'Duty Tracker — 01 Dec 2025 14:00 → 08 Dec 2025 14:00',
        '',
        'Plan\tOption\tDate\tHours',
        'NL Allowances - Standby allowance\tMonday–Saturday\t01/12/2025\t7.0000',
        'NL Allowances - Standby allowance\tMonday–Saturday\t02/12/2025\t15.0000',
        'NL Allowances - Standby allowance\tSunday/Holiday\t07/12/2025\t24.0000',
        'NL Overtime Hours\tOvertime hours\t02/12/2025\t2.0000',
        'NL Overtime Hours\t50% allowance\t02/12/2025\t1.0000',
        'NL Overtime Hours\tOvertime hours\t03/12/2025\t1.0000'
      ].join('\n')
    )
  })

  it('keeps the hours at the scale the report answered them in, never as a float', () => {
    // The guide's own example: a working day is 15 hours and a Sunday is 24, and MyHR takes the
    // figure the calculation produced. `Number('15.0000')` would print 15 here.
    const lines = myhrSheet(REPORT).split('\n')

    // Header, blank line and headings come first, then the standby days in date order.
    expect(lines[4]).toContain('\t15.0000')
    expect(lines[5]).toContain('\t24.0000')
  })

  it('prices a day by its rate type, which is the option MyHR asks for', () => {
    expect(standbyOptionLabel('WEEKDAY_SATURDAY')).toBe('Monday–Saturday')
    expect(standbyOptionLabel('SUNDAY_HOLIDAY')).toBe('Sunday/Holiday')
  })

  it('names an allowance line by its percentage, without the rate column’s padding', () => {
    expect(overtimeOptionLabel(REPORT.overtimeLines[0]!)).toBe('Overtime hours')
    expect(overtimeOptionLabel(REPORT.overtimeLines[1]!)).toBe('50% allowance')
  })

  it('writes only the header for a period with no days and no overtime', () => {
    // A period always has at least one date, but the sheet's shape must not depend on that: an
    // empty report is three lines, not an exception.
    const empty: OnCallPeriodReport = {
      ...REPORT,
      standbyLines: [],
      overtimeLines: [],
      incidentCount: 0,
      incidentIds: []
    }

    expect(myhrSheet(empty).split('\n')).toHaveLength(3)
  })
})
