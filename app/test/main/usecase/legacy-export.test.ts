import { describe, expect, it } from 'vitest'
import type { LegacyImportInput } from '../../../src/contract/legacy-export'
import type { AppError } from '../../../src/contract/result'
import { fixedClock } from '../../../src/main/domain/clock'
import { exportLegacyExport } from '../../../src/main/usecase/legacy-export/export'
import { importLegacyExport } from '../../../src/main/usecase/legacy-export/import'
import type { LegacyStateRows } from '../../../src/main/usecase/legacy-export/rows'

const PROFILE = {
  id: 7,
  workingDays: ['FRIDAY', 'MONDAY'],
  workStartTime: '09:00',
  workEndTime: '17:00',
  hourlyRate: '1.00',
  standbyWeekdaySaturdayPercentage: '0.06700',
  standbyWeekdaySundayHolidayPercentage: '0.08400',
  calendarFeedUrl: null,
  createdAt: '2026-12-01T15:36:37.527185'
}

const PERIOD = {
  id: 3,
  startDateTime: '2026-11-02T14:00',
  endDateTime: '2026-11-09T14:00',
  createdAt: '2026-12-01T15:36:57.859508'
}

const RATE = {
  id: 4,
  rateCategory: 'OVERTIME_ALLOWANCE',
  overtimeDayType: 'WEEKDAY',
  label: 'Weekday 00:00-01:00',
  timeFrom: '00:00',
  timeTo: '01:00',
  percentage: '50.0000'
}

const INCIDENT = {
  id: 5,
  onCallPeriodId: 3,
  name: 'Pager storm',
  startDateTime: '2026-11-03T03:00',
  endDateTime: '2026-11-03T04:30',
  createdAt: '2026-12-01T15:36:57.899379'
}

function documentValue(
  overrides: {
    readonly profile?: typeof PROFILE | null
    readonly holidays?: readonly { id: number; onCallPeriodId: number; date: string; name: string }[]
    readonly incidents?: readonly (typeof INCIDENT)[]
    readonly exportedAt?: string
  } = {}
): Record<string, unknown> {
  return {
    formatVersion: 1,
    exportedAt: '2026-12-01T16:37',
    profile: PROFILE,
    compensationRates: [RATE],
    onCallPeriods: [PERIOD],
    holidays: [],
    incidents: [INCIDENT],
    ...overrides
  }
}

function inputOf(value: Record<string, unknown> = documentValue()): LegacyImportInput {
  return { document: JSON.stringify(value) }
}

/** The rows the use case handed the store, which also proves a refusal wrote nothing. */
function target(pristine = true): {
  target: {
    holdsOnlySeed: () => boolean
    replaceAll: (state: LegacyStateRows) => void
  }
  written: LegacyStateRows[]
} {
  const written: LegacyStateRows[] = []

  return {
    target: {
      holdsOnlySeed: () => pristine,
      replaceAll: (state) => {
        written.push(state)
      }
    },
    written
  }
}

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

describe('importLegacyExport', () => {
  it('writes every table in the store’s own text, keeping the ids and the audit timestamps', () => {
    // The export's times are `HH:mm` and the columns are `HH:MM:SS`; the export's timestamps may
    // carry microseconds and the column keeps the text. Both normalisations happen here, so the
    // export can render the same document back.
    const { target: store, written } = target()

    importLegacyExport(store)(inputOf())

    expect(written).toEqual([{
      profile: {
        id: 7,
        workingDays: 'FRIDAY,MONDAY',
        workStartTime: '09:00:00',
        workEndTime: '17:00:00',
        hourlyRate: '1.00',
        standbyWeekdaySaturdayPct: '0.06700',
        standbySundayHolidayPct: '0.08400',
        calendarFeedUrl: null,
        createdAt: '2026-12-01T15:36:37.527185'
      },
      compensationRates: [
        {
          id: 4,
          rateCategory: 'OVERTIME_ALLOWANCE',
          overtimeDayType: 'WEEKDAY',
          label: 'Weekday 00:00-01:00',
          timeFrom: '00:00:00',
          timeTo: '01:00:00',
          percentage: '50.0000'
        }
      ],
      onCallPeriods: [
        {
          id: 3,
          startDateTime: '2026-11-02T14:00',
          endDateTime: '2026-11-09T14:00',
          createdAt: '2026-12-01T15:36:57.859508'
        }
      ],
      holidays: [],
      incidents: [
        {
          id: 5,
          onCallPeriodId: 3,
          name: 'Pager storm',
          startDateTime: '2026-11-03T03:00',
          endDateTime: '2026-11-03T04:30',
          createdAt: '2026-12-01T15:36:57.899379'
        }
      ]
    }])
  })

  it('answers what arrived, and the export it read', () => {
    const { target: store } = target()

    const result = importLegacyExport(store)(
      inputOf(
        documentValue({
          holidays: [
            { id: 1, onCallPeriodId: 3, date: '2026-11-05', name: 'Holiday Override' },
            { id: 2, onCallPeriodId: 3, date: '2026-11-06', name: 'Company day' }
          ]
        })
      )
    )

    expect(result).toEqual({
      exportedAt: '2026-12-01T16:37',
      counts: {
        profile: 1,
        compensationRates: 1,
        onCallPeriods: 1,
        holidays: 2,
        incidents: 1
      },
      holidaysForReview: []
    })
  })

  it('lists the stored holidays the CAO does not have, for review rather than rewriting them', () => {
    const { target: store, written } = target()

    const result = importLegacyExport(store)(
      inputOf(
        documentValue({
          holidays: [
            { id: 1, onCallPeriodId: 3, date: '2026-04-03', name: 'Good Friday' },
            { id: 2, onCallPeriodId: 3, date: '2026-04-05', name: 'Liberation Day' }
          ]
        })
      )
    )

    expect(result.holidaysForReview).toEqual([
      { onCallPeriodId: 3, date: '2026-04-03', name: 'Good Friday', reason: 'GOOD_FRIDAY' },
      { onCallPeriodId: 3, date: '2026-04-05', name: 'Liberation Day', reason: 'LIBERATION_DAY' }
    ])
    // The rows are still written: the list is advice, not a filter.
    expect(written[0]?.holidays).toEqual([
      { id: 1, onCallPeriodId: 3, date: '2026-04-03', name: 'Good Friday' },
      { id: 2, onCallPeriodId: 3, date: '2026-04-05', name: 'Liberation Day' }
    ])
  })

  it('accepts a document with no profile, as an export from an app that had no data does', () => {
    const { target: store } = target()

    expect(
      importLegacyExport(store)(
        inputOf(documentValue({ profile: null, incidents: [], holidays: [] }))
      )
    ).toMatchObject({ counts: { profile: 0 } })
  })

  it('refuses a store that already holds more than the seed, before writing anything', () => {
    const { target: store, written } = target(false)
    const error = refusal(() => importLegacyExport(store)(inputOf()))

    expect(error.code).toBe('IMPORT_STORE_NOT_EMPTY')
    expect(error.message).toContain('fresh install')
    expect(written).toEqual([])
  })

  it('refuses an unknown version and an unreadable file without touching the store', () => {
    const { target: store, written } = target()

    expect(
      refusal(() =>
        importLegacyExport(store)({
          document: JSON.stringify({ ...documentValue(), formatVersion: 2 })
        })
      ).code
    ).toBe('IMPORT_UNKNOWN_FORMAT_VERSION')
    expect(refusal(() => importLegacyExport(store)({ document: '{' })).code).toBe(
      'IMPORT_INVALID_DOCUMENT'
    )
    expect(written).toEqual([])
  })
})

describe('exportLegacyExport', () => {
  const CLOCK = fixedClock('2026-12-01T15:37:00Z')

  it('serialises an empty store as a document with no profile and five empty tables', () => {
    // Java allowed this: a migrated database always had a seeded profile, but its own round-trip test
    // covered an export with none, and the importer accepts it too.
    const exported = exportLegacyExport(
      {
        read: () => ({
          profile: null,
          compensationRates: [],
          onCallPeriods: [],
          holidays: [],
          incidents: []
        })
      },
      CLOCK
    )()

    expect(exported.document).toBe(
      '{"formatVersion":1,"exportedAt":"2026-12-01T16:37","profile":null,' +
        '"compensationRates":[],"onCallPeriods":[],"holidays":[],"incidents":[]}'
    )
  })

  it('writes the minute forms the Java mapper wrote, and keeps a stored fraction', () => {
    const exported = exportLegacyExport(
      {
        read: () => ({
          profile: {
            id: 1,
            workingDays: 'FRIDAY,MONDAY',
            workStartTime: '09:00:00',
            workEndTime: '17:00:00',
            hourlyRate: '1.00',
            standbyWeekdaySaturdayPct: '0.06700',
            standbySundayHolidayPct: '0.08400',
            calendarFeedUrl: null,
            createdAt: '2026-12-01T15:36:37.527185'
          },
          compensationRates: [],
          onCallPeriods: [],
          holidays: [],
          incidents: []
        })
      },
      CLOCK
    )()

    expect(JSON.parse(exported.document)).toMatchObject({
      profile: {
        workingDays: ['MONDAY', 'FRIDAY'],
        workStartTime: '09:00',
        workEndTime: '17:00',
        createdAt: '2026-12-01T15:36:37.527185'
      }
    })
  })
})
