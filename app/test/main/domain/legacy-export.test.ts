import { describe, expect, it } from 'vitest'
import type { LegacyExportRate } from '../../../src/contract/legacy-export'
import type { AppError } from '../../../src/contract/result'
import {
  InvalidLegacyExportError,
  UnknownLegacyExportFormatVersionError
} from '../../../src/main/domain/errors'
import {
  easterSunday,
  goodFriday,
  holidaysForReview,
  isLiberationDay,
  parseLegacyExportDocument
} from '../../../src/main/domain/legacy-export'
import { formatLocalDate, parseLocalDate } from '../../../src/main/domain/local-date'

const PERIOD = {
  id: 1,
  startDateTime: '2026-11-30T14:00',
  endDateTime: '2026-12-07T14:00',
  createdAt: '2026-12-01T15:36:57.717183'
}

const PROFILE = {
  id: 1,
  workingDays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'],
  workStartTime: '09:00',
  workEndTime: '17:00',
  hourlyRate: '1.00',
  standbyWeekdaySaturdayPercentage: '0.06700',
  standbyWeekdaySundayHolidayPercentage: '0.08400',
  calendarFeedUrl: null,
  createdAt: '2026-12-01T15:36:37.527185'
}

/** The smallest document the importer accepts, with the tables a case needs. */
function documentValue(
  overrides: {
    readonly compensationRates?: readonly LegacyExportRate[]
    readonly onCallPeriods?: readonly (typeof PERIOD)[]
    readonly holidays?: readonly { id: number; onCallPeriodId: number; date: string; name: string }[]
    readonly incidents?: readonly {
      id: number
      onCallPeriodId: number
      name: string
      startDateTime: string
      endDateTime: string
      createdAt: string
    }[]
  } = {}
): Record<string, unknown> {
  return {
    formatVersion: 1,
    exportedAt: '2026-12-01T16:37',
    profile: PROFILE,
    compensationRates: [],
    onCallPeriods: [PERIOD],
    holidays: [],
    incidents: [],
    ...overrides
  }
}

function documentOf(...arguments_: Parameters<typeof documentValue>): string {
  return JSON.stringify(documentValue(...arguments_))
}

const RATE = (id: number, from: string, to: string): LegacyExportRate => ({
  id,
  rateCategory: 'OVERTIME_ALLOWANCE',
  overtimeDayType: 'WEEKDAY',
  label: `Weekday ${from}-${to}`,
  timeFrom: from,
  timeTo: to,
  percentage: '50.0000'
})

function refusal(run: () => unknown): AppError {
  try {
    run()
  } catch (error) {
    if (error instanceof Error && 'code' in error) {
      return error as AppError
    }

    throw error
  }

  throw new Error('the call answered, but it should have been refused')
}

describe('the legacy export envelope', () => {
  it('reads the document the Java release wrote', () => {
    const parsed = parseLegacyExportDocument(documentOf())

    expect(parsed.formatVersion).toBe(1)
    expect(parsed.profile).toEqual(PROFILE)
    expect(parsed.onCallPeriods).toEqual([PERIOD])
    expect(parsed.exportedAt).toBe('2026-12-01T16:37')
  })

  it('refuses a version it does not know, by name', () => {
    const error = refusal(() =>
      parseLegacyExportDocument(documentOf({}).replace('"formatVersion":1', '"formatVersion":2'))
    )

    expect(error).toBeInstanceOf(UnknownLegacyExportFormatVersionError)
    expect(error.code).toBe('IMPORT_UNKNOWN_FORMAT_VERSION')
    expect(error.message).toContain('version 2')
    expect(error.message).toContain('version 1')
  })

  it('refuses a document that does not name a version at all', () => {
    const withoutVersion = documentValue()

    delete withoutVersion.formatVersion

    expect(refusal(() => parseLegacyExportDocument(JSON.stringify(withoutVersion))).code).toBe(
      'IMPORT_INVALID_DOCUMENT'
    )
  })

  it('refuses a file that is not JSON, a JSON array, and an empty file', () => {
    expect(refusal(() => parseLegacyExportDocument('{"formatVersion":')).code).toBe(
      'IMPORT_INVALID_DOCUMENT'
    )
    expect(refusal(() => parseLegacyExportDocument('[]')).code).toBe('IMPORT_INVALID_DOCUMENT')
    expect(refusal(() => parseLegacyExportDocument('   ')).message).toBe(
      'The file is empty. Choose the export file the Docker version wrote.'
    )
  })

  it('refuses a value the envelope cannot carry, with the field that failed', () => {
    // `'2026-02-30'` has the shape of a date and names none: the schema answers it here, where the
    // envelope has a field path, instead of letting a parser throw an INTERNAL later.
    const error = refusal(() =>
      parseLegacyExportDocument(
        JSON.stringify({
          ...documentValue(),
          holidays: [{ id: 1, onCallPeriodId: 1, date: '2026-02-30', name: 'Never' }]
        })
      )
    )

    expect(error.code).toBe('IMPORT_INVALID_DOCUMENT')
    expect(error.details?.map((issue) => issue.field)).toContain('holidays.0.date')
  })

  it('refuses an incident whose period is not in the document', () => {
    const error = refusal(() =>
      parseLegacyExportDocument(
        documentOf({
          incidents: [
            {
              id: 1,
              onCallPeriodId: 2,
              name: 'Dangling',
              startDateTime: '2026-12-01T22:00',
              endDateTime: '2026-12-01T23:00',
              createdAt: '2026-12-01T15:36:57.806552'
            }
          ]
        })
      )
    )

    expect(error).toBeInstanceOf(InvalidLegacyExportError)
    expect(error.details).toEqual([
      {
        field: 'incidents.0.onCallPeriodId',
        message: 'No on-call period with the id 2 in this document'
      }
    ])
  })

  it('refuses two rows with the same id, in any table', () => {
    const error = refusal(() =>
      parseLegacyExportDocument(
        documentOf({
          compensationRates: [RATE(4, '00:00', '01:00'), RATE(4, '01:00', '02:00')]
        })
      )
    )

    expect(error.details?.map((issue) => issue.field)).toContain('compensationRates.1.id')
  })

  it('refuses one holiday twice for the same period, which the column made unique', () => {
    const holiday = { name: 'Company day', date: '2026-12-02' }
    const error = refusal(() =>
      parseLegacyExportDocument(
        documentOf({
          holidays: [
            { id: 1, onCallPeriodId: 1, ...holiday },
            { id: 2, onCallPeriodId: 1, ...holiday }
          ]
        })
      )
    )

    expect(error.details?.map((issue) => issue.field)).toContain('holidays.1.date')
  })

  it('refuses one slot twice, comparing the times as values the way the unique index did', () => {
    const error = refusal(() =>
      parseLegacyExportDocument(
        documentOf({ compensationRates: [RATE(4, '00:00', '01:00'), RATE(5, '00:00:00', '01:00:00')] })
      )
    )

    expect(error.details?.map((issue) => issue.field)).toContain('compensationRates.1.id')
  })

  it('refuses a rate slot the rate screen could not hold, because it is not a whole minute', () => {
    const error = refusal(() =>
      parseLegacyExportDocument(
        documentOf({ compensationRates: [RATE(4, '00:00:30', '01:00:00')] })
      )
    )

    expect(error.details?.map((issue) => issue.field)).toContain('compensationRates.0.timeFrom')
  })

  it('keeps a holiday dated outside its period, which the Docker version stored and never read', () => {
    // #492 refuses a new holiday outside its period; the import must not, because the row is part of
    // the history the user is migrating and #492's rule is not a reason to drop it.
    const parsed = parseLegacyExportDocument(
      documentOf({
        holidays: [{ id: 1, onCallPeriodId: 1, date: '2026-12-20', name: 'Late entry' }]
      })
    )

    expect(parsed.holidays).toEqual([
      { id: 1, onCallPeriodId: 1, date: '2026-12-20', name: 'Late entry' }
    ])
  })
})

describe('the holidays the removed suggester should not have proposed', () => {
  const holiday = (onCallPeriodId: number, date: string, name = 'Holiday') => ({
    onCallPeriodId,
    date,
    name
  })

  it('computes Good Friday from Easter Sunday, pinned to the real calendar', () => {
    expect(formatLocalDate(easterSunday(2024))).toBe('2024-03-31')
    expect(formatLocalDate(goodFriday(2024))).toBe('2024-03-29')
    expect(formatLocalDate(easterSunday(2025))).toBe('2025-04-20')
    expect(formatLocalDate(goodFriday(2025))).toBe('2025-04-18')
    expect(formatLocalDate(easterSunday(2026))).toBe('2026-04-05')
    expect(formatLocalDate(goodFriday(2026))).toBe('2026-04-03')
    expect(formatLocalDate(easterSunday(2027))).toBe('2027-03-28')
    expect(formatLocalDate(goodFriday(2027))).toBe('2027-03-26')
  })

  it('lists Good Friday every year, whatever the date it falls on', () => {
    expect(holidaysForReview([holiday(1, '2026-04-03', 'Good Friday')])).toEqual([
      {
        onCallPeriodId: 1,
        date: '2026-04-03',
        name: 'Good Friday',
        reason: 'GOOD_FRIDAY'
      }
    ])
  })

  it('lists Liberation Day only outside the years that are a multiple of five', () => {
    expect(isLiberationDay(parseLocalDate('2025-04-05'))).toBe(false)
    expect(isLiberationDay(parseLocalDate('2030-04-05'))).toBe(false)
    expect(isLiberationDay(parseLocalDate('2026-04-05'))).toBe(true)

    expect(holidaysForReview([holiday(2, '2026-04-05', 'Liberation Day')])).toEqual([
      {
        onCallPeriodId: 2,
        date: '2026-04-05',
        name: 'Liberation Day',
        reason: 'LIBERATION_DAY'
      }
    ])
  })

  it('lists nothing for a holiday the CAO does have, or one on another day in April', () => {
    expect(
      holidaysForReview([
        holiday(1, '2026-12-05', 'Sinterklaas'),
        holiday(1, '2025-04-05', 'Liberation Day, a multiple of five'),
        holiday(1, '2026-04-06', 'Easter Monday')
      ])
    ).toEqual([])
  })

  it('reports each stored holiday on the period it belongs to', () => {
    expect(
      holidaysForReview([holiday(3, '2026-04-03'), holiday(3, '2026-04-03', 'Another name')])
    ).toHaveLength(2)
  })
})
