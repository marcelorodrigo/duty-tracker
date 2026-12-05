import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Store } from '../../../src/main/store'
import type { StoreState } from '../../../src/main/store/state'
import { TempStore } from './temp-store'

const PERIOD = {
  id: 4,
  startDateTime: '2026-11-30T14:00',
  endDateTime: '2026-12-07T14:00',
  createdAt: '2026-12-01T15:36:57.717183'
}

const RATE = {
  id: 76,
  rateCategory: 'OVERTIME_ALLOWANCE',
  overtimeDayType: 'WEEKDAY',
  label: 'Weekday 22:00-23:00',
  timeFrom: '22:00:00',
  timeTo: '23:00:00',
  percentage: '50.0000'
} as const

const HOLIDAY = { id: 9, onCallPeriodId: PERIOD.id, date: '2026-12-02', name: 'Company day' }

const INCIDENT = {
  id: 11,
  onCallPeriodId: PERIOD.id,
  name: 'Pager storm',
  startDateTime: '2026-12-02T22:00',
  endDateTime: '2026-12-02T23:30',
  createdAt: '2026-12-01T15:36:57.806552'
}

/** One of each row, with ids the seed did not use, so `replaceAll` cannot pass by accident. */
const STATE: StoreState = {
  profile: {
    id: 2,
    workingDays: 'MONDAY,TUESDAY',
    workStartTime: '08:00:00',
    workEndTime: '16:00:00',
    hourlyRate: '1.00',
    standbyWeekdaySaturdayPct: '0.06700',
    standbySundayHolidayPct: '0.08400',
    calendarFeedUrl: null,
    createdAt: '2026-11-30T10:00'
  },
  compensationRates: [RATE],
  onCallPeriods: [PERIOD],
  holidays: [HOLIDAY],
  incidents: [INCIDENT]
}

describe('the whole-state repository', () => {
  let temp: TempStore
  let store: Store

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
  })

  afterEach(() => {
    temp.dispose()
  })

  it('reads all five tables in id order, which is the export’s order', () => {
    const state = store.state.read()

    expect(state.profile?.id).toBe(1)
    expect(state.profile?.createdAt).toBe('1970-01-01T00:00')
    expect(state.compensationRates.map((rate) => rate.id)).toEqual(
      Array.from({ length: 75 }, (_, index) => index + 1)
    )
    expect(state.onCallPeriods).toEqual([])
    expect(state.holidays).toEqual([])
    expect(state.incidents).toEqual([])
  })

  it('calls a freshly migrated store seed-only, and every row the user writes ends that', () => {
    expect(store.state.holdsOnlySeed()).toBe(true)

    store.periods.create({
      startDateTime: '2026-11-30T14:00',
      endDateTime: '2026-12-07T14:00',
      createdAt: '2026-12-01T15:36:57'
    })

    expect(store.state.holdsOnlySeed()).toBe(false)
  })

  it('treats an edited seed row as data the import may not replace', () => {
    // A count or a "has any row" check would call this store empty; the comparison with the migrations
    // does not, which is the point of comparing instead of counting.
    expect(store.state.holdsOnlySeed()).toBe(true)

    store.rates.update(4, { label: 'Weekday 00:00-01:00', percentage: '60.0000' })

    expect(store.state.holdsOnlySeed()).toBe(false)
  })

  it('writes all five tables with the ids and foreign keys it was given', () => {
    store.state.replaceAll(STATE)

    expect(store.state.read()).toEqual(STATE)
  })

  it('empties the tables the new state does not carry, seed included', () => {
    store.state.replaceAll({
      profile: null,
      compensationRates: [RATE],
      onCallPeriods: [PERIOD],
      holidays: [],
      incidents: []
    })

    const state = store.state.read()

    expect(state.profile).toBeNull()
    expect(state.compensationRates).toEqual([RATE])
    expect(state.holidays).toEqual([])
    expect(state.incidents).toEqual([])
    // The imported rows are not the seed, so a second import is refused.
    expect(store.state.holdsOnlySeed()).toBe(false)
  })

  it('rolls back a state that fails halfway, leaving the store exactly as it was', () => {
    const before = store.state.read()
    const repeated = [
      { id: 1, onCallPeriodId: PERIOD.id, date: '2026-12-02', name: 'Company day' },
      { id: 2, onCallPeriodId: PERIOD.id, date: '2026-12-02', name: 'The same day again' }
    ]

    // The unique column answers the second holiday, after the seed has been deleted and the imported
    // period and first holiday inserted: without one transaction the store would be half imported.
    expect(() =>
      store.state.replaceAll({
        ...STATE,
        holidays: repeated
      })
    ).toThrow(/UNIQUE/)

    expect(store.state.read()).toEqual(before)
    expect(store.state.holdsOnlySeed()).toBe(true)
  })

  it('puts back exactly what the migrations left, which is the first-run state', () => {
    store.state.replaceAll(STATE)

    store.state.resetToSeed()

    const state = store.state.read()

    // The reference rows the seed writes, not the state that was there a moment ago.
    expect(state.profile?.id).toBe(1)
    expect(state.profile?.workingDays).toBe('FRIDAY,MONDAY,THURSDAY,TUESDAY,WEDNESDAY')
    expect(state.profile?.hourlyRate).toBe('1.00')
    expect(state.profile?.createdAt).toBe('1970-01-01T00:00')
    expect(state.compensationRates).toHaveLength(75)
    expect(state.compensationRates[3]?.percentage).toBe('50.0000')
    expect(state.onCallPeriods).toEqual([])
    expect(state.holidays).toEqual([])
    expect(state.incidents).toEqual([])
    expect(store.state.holdsOnlySeed()).toBe(true)
  })

  it('empties a table a later migration added, without being told about it', () => {
    // `app_setting` is the first of them (#504). A reset reaches every table, so a migration that adds
    // one does not also have to be remembered here.
    store.database.exec('CREATE TABLE later_migration (id INTEGER PRIMARY KEY, value TEXT NOT NULL)')
    store.database.run('INSERT INTO later_migration (value) VALUES (?)', 'written by the user')

    store.state.resetToSeed()

    expect(store.database.all('SELECT * FROM later_migration')).toEqual([])
  })
})
