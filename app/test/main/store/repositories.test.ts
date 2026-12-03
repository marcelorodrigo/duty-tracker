import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Store } from '../../../src/main/store'
import { TempStore } from './temp-store'

const PERIOD = {
  startDateTime: '2026-04-27T00:00',
  endDateTime: '2026-05-04T00:00',
  createdAt: '2026-04-20T10:00'
}

describe('repositories', () => {
  let temp: TempStore
  let store: Store

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
  })

  afterEach(() => {
    temp.dispose()
  })

  describe('profile', () => {
    it('reads the seeded profile back in the format the columns store', () => {
      expect(store.profile.find()).toMatchObject({
        workingDays: 'FRIDAY,MONDAY,THURSDAY,TUESDAY,WEDNESDAY',
        hourlyRate: '1.00',
        standbyWeekdaySaturdayPct: '0.06700'
      })
    })

    it('updates every editable column and keeps the row’s creation time', () => {
      const existing = store.profile.find()
      expect(existing).toBeDefined()

      const { id, createdAt } = existing!

      expect(
        store.profile.update(id, {
          workingDays: 'SATURDAY,SUNDAY',
          workStartTime: '07:30:00',
          workEndTime: '19:45:00',
          hourlyRate: '42.50',
          standbyWeekdaySaturdayPct: '0.07000',
          standbySundayHolidayPct: '0.09000',
          calendarFeedUrl: 'https://example.test/feed.ics'
        })
      ).toBe(true)

      expect(store.profile.find()).toMatchObject({
        workingDays: 'SATURDAY,SUNDAY',
        workStartTime: '07:30:00',
        workEndTime: '19:45:00',
        hourlyRate: '42.50',
        standbyWeekdaySaturdayPct: '0.07000',
        standbySundayHolidayPct: '0.09000',
        calendarFeedUrl: 'https://example.test/feed.ics',
        createdAt
      })
    })

    it('reports false when there is no profile with that id', () => {
      expect(
        store.profile.update(999, {
          workingDays: 'MONDAY',
          workStartTime: '09:00:00',
          workEndTime: '17:00:00',
          hourlyRate: '1.00',
          standbyWeekdaySaturdayPct: '0.06700',
          standbySundayHolidayPct: '0.08400',
          calendarFeedUrl: null
        })
      ).toBe(false)
    })

    it('creates a profile and returns it as stored, with the id the database assigned', () => {
      store.database.run('DELETE FROM engineer_profile')

      const created = store.profile.create({
        workingDays: 'FRIDAY,MONDAY',
        workStartTime: '09:00:00',
        workEndTime: '17:00:00',
        hourlyRate: '1.00',
        standbyWeekdaySaturdayPct: '0.06700',
        standbySundayHolidayPct: '0.08400',
        calendarFeedUrl: null,
        createdAt: '2026-04-20T10:00'
      })

      expect(created).toEqual({
        id: 1,
        workingDays: 'FRIDAY,MONDAY',
        workStartTime: '09:00:00',
        workEndTime: '17:00:00',
        hourlyRate: '1.00',
        standbyWeekdaySaturdayPct: '0.06700',
        standbySundayHolidayPct: '0.08400',
        calendarFeedUrl: null,
        createdAt: '2026-04-20T10:00'
      })
      expect(store.profile.find()).toEqual(created)
    })

    it('deletes the profile and reports whether anything was deleted', () => {
      expect(store.profile.deleteById(1)).toBe(true)
      expect(store.profile.find()).toBeUndefined()
      expect(store.profile.deleteById(1)).toBe(false)
    })
  })

  describe('compensation rates', () => {
    it('reads the seeded table in clock order per day type', () => {
      const allowance = store.rates.findByCategory('OVERTIME_ALLOWANCE')

      expect(allowance).toHaveLength(72)
      expect(allowance[0]).toMatchObject({
        overtimeDayType: 'WEEKDAY',
        timeFrom: '00:00:00',
        timeTo: '01:00:00',
        percentage: '50.0000'
      })
      expect(allowance.at(-1)).toMatchObject({
        overtimeDayType: 'SUNDAY_HOLIDAY',
        timeFrom: '23:00:00'
      })
    })

    it('changes one percentage and keeps the scale the caller wrote', () => {
      const [rate] = store.rates.findByCategory('OVERTIME_ALLOWANCE')

      expect(store.rates.updatePercentage(rate.id, '62.5000')).toBe(true)
      expect(store.rates.findAll().find((row) => row.id === rate.id)?.percentage).toBe('62.5000')
    })

    it('reports false when there is no rate with that id', () => {
      expect(store.rates.updatePercentage(999, '50.0000')).toBe(false)
    })
  })

  describe('on-call periods', () => {
    it('creates a period, returns it as stored and lists it', () => {
      const created = store.periods.create(PERIOD)

      expect(created).toEqual({ id: created.id, ...PERIOD })
      expect(store.periods.findById(created.id)).toEqual(created)
      expect(store.periods.findAll()).toEqual([created])
    })

    it('orders the list by start date', () => {
      const later = store.periods.create({
        startDateTime: '2026-05-04T00:00',
        endDateTime: '2026-05-11T00:00',
        createdAt: '2026-04-20T10:00'
      })
      const earlier = store.periods.create(PERIOD)

      expect(store.periods.findAll().map((period) => period.id)).toEqual([earlier.id, later.id])
    })

    it('deletes a period and reports whether anything was deleted', () => {
      const period = store.periods.create(PERIOD)

      expect(store.periods.deleteById(period.id)).toBe(true)
      expect(store.periods.findById(period.id)).toBeUndefined()
      expect(store.periods.deleteById(period.id)).toBe(false)
    })

    it('deletes the period’s holidays and incidents through the cascade', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, name: 'Koningsdag', date: '2026-04-27' })
      store.incidents.create({
        onCallPeriodId: period.id,
        name: 'INC-1 Database failover',
        startDateTime: '2026-04-28T02:00',
        endDateTime: '2026-04-28T04:00',
        createdAt: '2026-04-28T05:00'
      })

      store.periods.deleteById(period.id)

      expect(store.holidays.findByPeriodId(period.id)).toEqual([])
      expect(store.incidents.findByPeriodId(period.id)).toEqual([])
    })

    it('rewrites the range and leaves the creation time alone', () => {
      const period = store.periods.create(PERIOD)

      expect(
        store.periods.update(period.id, {
          startDateTime: '2026-04-28T00:00',
          endDateTime: '2026-05-05T00:00'
        })
      ).toBe(true)

      expect(store.periods.findById(period.id)).toEqual({
        id: period.id,
        startDateTime: '2026-04-28T00:00',
        endDateTime: '2026-05-05T00:00',
        createdAt: PERIOD.createdAt
      })
    })

    it('reports false when there is no period with that id', () => {
      expect(
        store.periods.update(999, { startDateTime: PERIOD.startDateTime, endDateTime: PERIOD.endDateTime })
      ).toBe(false)
    })

    it('counts every period, not just the ones on a page', () => {
      expect(store.periods.count()).toBe(0)

      store.periods.create(PERIOD)
      store.periods.create({
        startDateTime: '2026-05-04T00:00',
        endDateTime: '2026-05-11T00:00',
        createdAt: '2026-04-20T10:00'
      })

      expect(store.periods.count()).toBe(2)
    })

    it('pages in the order it is asked for, and only that order', () => {
      const first = store.periods.create(PERIOD)
      const second = store.periods.create({
        startDateTime: '2026-05-04T00:00',
        endDateTime: '2026-05-11T00:00',
        createdAt: '2026-04-20T10:00'
      })
      const third = store.periods.create({
        startDateTime: '2026-05-11T00:00',
        endDateTime: '2026-05-18T00:00',
        createdAt: '2026-04-20T10:00'
      })

      // Every createdAt is the same, so only the tie-breaker can order these rows.
      const page = store.periods.findPage({
        limit: 2,
        offset: 0,
        sorts: [
          { field: 'createdAt', direction: 'DESC' },
          { field: 'id', direction: 'ASC' }
        ]
      })

      expect(page.map((period) => period.id)).toEqual([first.id, second.id])

      const rest = store.periods.findPage({
        limit: 2,
        offset: 2,
        sorts: [{ field: 'startDateTime', direction: 'ASC' }]
      })

      expect(rest.map((period) => period.id)).toEqual([third.id])
    })

    it('refuses a sort field it has no column for, rather than interpolating it', () => {
      expect(() =>
        store.periods.findPage({
          limit: 20,
          offset: 0,
          sorts: [{ field: 'id; DROP TABLE on_call_period', direction: 'ASC' }]
        })
      ).toThrow(/cannot sort on id; DROP TABLE on_call_period/)
    })

    it('treats periods that only touch at the boundary as not overlapping', () => {
      const period = store.periods.create(PERIOD)

      expect(
        store.periods.existsOverlapping(PERIOD.endDateTime, '2026-05-11T00:00', null)
      ).toBe(false)
      expect(
        store.periods.existsOverlapping('2026-04-20T00:00', PERIOD.startDateTime, null)
      ).toBe(false)
      expect(store.periods.existsOverlapping('2026-04-27T00:00', '2026-04-27T01:00', null)).toBe(
        true
      )
      expect(
        store.periods.existsOverlapping('2026-04-20T00:00', '2026-05-11T00:00', period.id)
      ).toBe(false)
    })
  })

  describe('holidays', () => {
    it('adds a holiday and lists the period’s holidays by date', () => {
      const period = store.periods.create(PERIOD)

      store.holidays.create({ onCallPeriodId: period.id, name: 'Hemelvaartsdag', date: '2026-05-14' })
      store.holidays.create({ onCallPeriodId: period.id, name: 'Koningsdag', date: '2026-04-27' })

      expect(store.holidays.findByPeriodId(period.id).map((holiday) => holiday.date)).toEqual([
        '2026-04-27',
        '2026-05-14'
      ])
    })

    it('rejects the same date twice for one period', () => {
      const period = store.periods.create(PERIOD)

      store.holidays.create({ onCallPeriodId: period.id, name: 'Koningsdag', date: '2026-04-27' })

      expect(() =>
        store.holidays.create({ onCallPeriodId: period.id, name: 'Koningsdag again', date: '2026-04-27' })
      ).toThrow(/UNIQUE constraint failed/)
    })

    it('reads the holidays of several periods in one query', () => {
      const first = store.periods.create(PERIOD)
      const second = store.periods.create({
        startDateTime: '2026-05-04T00:00',
        endDateTime: '2026-05-11T00:00',
        createdAt: '2026-04-20T10:00'
      })

      store.holidays.create({ onCallPeriodId: first.id, name: 'Koningsdag', date: '2026-04-27' })
      store.holidays.create({ onCallPeriodId: second.id, name: 'Bevrijdingsdag', date: '2026-05-05' })

      expect(store.holidays.findByPeriodIds([first.id, second.id])).toEqual([
        expect.objectContaining({ onCallPeriodId: first.id, date: '2026-04-27' }),
        expect.objectContaining({ onCallPeriodId: second.id, date: '2026-05-05' })
      ])
      expect(store.holidays.findByPeriodIds([])).toEqual([])
    })

    it('drops the holidays outside the range an update leaves behind', () => {
      const period = store.periods.create(PERIOD)

      store.holidays.create({ onCallPeriodId: period.id, name: 'Before', date: '2026-04-26' })
      store.holidays.create({ onCallPeriodId: period.id, name: 'First day', date: '2026-04-27' })
      store.holidays.create({ onCallPeriodId: period.id, name: 'After', date: '2026-05-05' })

      // Both ends are inclusive: a holiday on the first or the last day of the range survives.
      store.holidays.deleteOutOfRange(period.id, '2026-04-27', '2026-05-04')

      expect(store.holidays.findByPeriodId(period.id).map((holiday) => holiday.name)).toEqual([
        'First day'
      ])
    })

    it('replaces the whole set for a period', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, name: 'Koningsdag', date: '2026-04-27' })

      const replaced = store.holidays.replaceForPeriod(period.id, [
        { name: 'Bevrijdingsdag', date: '2026-05-05' },
        { name: 'Hemelvaartsdag', date: '2026-05-14' }
      ])

      expect(replaced.map((holiday) => holiday.name)).toEqual(['Bevrijdingsdag', 'Hemelvaartsdag'])
    })

    it('leaves the old set in place when the new one is rejected', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, name: 'Koningsdag', date: '2026-04-27' })

      // The same date twice: the second insert breaks the unique constraint. Without one
      // transaction around the delete and the inserts, the period would be left with no holiday.
      expect(() =>
        store.holidays.replaceForPeriod(period.id, [
          { name: 'First', date: '2026-05-05' },
          { name: 'Second', date: '2026-05-05' }
        ])
      ).toThrow(/UNIQUE constraint failed/)

      expect(store.holidays.findByPeriodId(period.id).map((holiday) => holiday.name)).toEqual([
        'Koningsdag'
      ])
    })
  })

  describe('incidents', () => {
    it('creates an incident and lists it with its period', () => {
      const period = store.periods.create(PERIOD)
      const incident = {
        onCallPeriodId: period.id,
        name: 'INC-1 Database failover',
        startDateTime: '2026-04-28T02:00',
        endDateTime: '2026-04-28T04:00',
        createdAt: '2026-04-28T05:00'
      }

      const created = store.incidents.create(incident)

      expect(created).toEqual({ id: created.id, ...incident })
      expect(store.incidents.findById(created.id)).toEqual(created)
      expect(store.incidents.findByPeriodId(period.id)).toEqual([created])
    })

    it('updates the name and window but not the creation time', () => {
      const period = store.periods.create(PERIOD)
      const incident = store.incidents.create({
        onCallPeriodId: period.id,
        name: 'INC-1 Database failover',
        startDateTime: '2026-04-28T02:00',
        endDateTime: '2026-04-28T04:00',
        createdAt: '2026-04-28T05:00'
      })

      expect(
        store.incidents.update(incident.id, {
          name: 'INC-1 Database failover (escalated)',
          startDateTime: '2026-04-28T01:30',
          endDateTime: '2026-04-28T04:30'
        })
      ).toBe(true)

      expect(store.incidents.findById(incident.id)).toEqual({
        ...incident,
        name: 'INC-1 Database failover (escalated)',
        startDateTime: '2026-04-28T01:30',
        endDateTime: '2026-04-28T04:30'
      })
    })

    it('deletes an incident and reports whether anything was deleted', () => {
      const period = store.periods.create(PERIOD)
      const incident = store.incidents.create({
        onCallPeriodId: period.id,
        name: 'INC-1 Database failover',
        startDateTime: '2026-04-28T02:00',
        endDateTime: '2026-04-28T04:00',
        createdAt: '2026-04-28T05:00'
      })

      expect(store.incidents.deleteById(incident.id)).toBe(true)
      expect(store.incidents.findByPeriodId(period.id)).toEqual([])
      expect(store.incidents.deleteById(incident.id)).toBe(false)
    })
  })

  describe('the file', () => {
    it('keeps the rows when the store is closed and opened again', () => {
      const period = store.periods.create(PERIOD)
      store.incidents.create({
        onCallPeriodId: period.id,
        name: 'INC-1 Database failover',
        startDateTime: '2026-04-28T02:00',
        endDateTime: '2026-04-28T04:00',
        createdAt: '2026-04-28T05:00'
      })

      temp.close()
      const reopened = temp.open()

      expect(reopened.periods.findAll()).toHaveLength(1)
      expect(reopened.incidents.findByPeriodId(period.id)).toHaveLength(1)
    })
  })
})
