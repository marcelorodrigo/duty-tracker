import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { OnCallPeriodNotFoundError } from '../../../src/main/domain/errors'
import type { Store } from '../../../src/main/store'
import { getHolidays } from '../../../src/main/usecase/on-call-period/get-holidays'
import { replaceHolidays } from '../../../src/main/usecase/on-call-period/replace-holidays'
import { TempStore } from '../store/temp-store'

const PERIOD = {
  startDateTime: '2025-12-01T14:00',
  endDateTime: '2025-12-08T14:00',
  createdAt: '2026-01-05T14:00'
}

describe('the holiday use cases', () => {
  let temp: TempStore
  let store: Store

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
  })

  afterEach(() => {
    temp.dispose()
  })

  describe('getHolidays', () => {
    it('answers the stored set in date order, whatever order it was written in', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, date: '2025-12-05', name: 'Sinterklaas' })
      store.holidays.create({ onCallPeriodId: period.id, date: '2025-12-02', name: 'Company day' })

      expect(getHolidays(store.periods, store.holidays)({ id: period.id })).toEqual([
        { date: '2025-12-02', name: 'Company day' },
        { date: '2025-12-05', name: 'Sinterklaas' }
      ])
    })

    it('reports a missing period with its id, rather than an empty list', () => {
      expect(() => getHolidays(store.periods, store.holidays)({ id: 42 })).toThrow(
        new OnCallPeriodNotFoundError(42)
      )
    })
  })

  describe('replaceHolidays', () => {
    it('replaces the whole set and answers it in date order', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, date: '2025-12-02', name: 'Old day' })

      const replaced = replaceHolidays(store.periods, store.holidays)({
        id: period.id,
        holidays: [
          { date: '2025-12-05', name: 'Sinterklaas' },
          { date: '2025-12-03', name: 'Company day' }
        ]
      })

      expect(replaced).toEqual([
        { date: '2025-12-03', name: 'Company day' },
        { date: '2025-12-05', name: 'Sinterklaas' }
      ])
      expect(store.holidays.findByPeriodId(period.id).map((holiday) => holiday.name)).toEqual([
        'Company day',
        'Sinterklaas'
      ])
    })

    it('accepts an empty set and clears the holidays', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, date: '2025-12-02', name: 'Company day' })

      expect(replaceHolidays(store.periods, store.holidays)({ id: period.id, holidays: [] })).toEqual(
        []
      )
      expect(store.holidays.findByPeriodId(period.id)).toEqual([])
    })

    it('leaves the previous set intact when a date is outside the period', () => {
      // The rules run before the delete, so a refusal cannot be the half of a replacement that the
      // transaction had already committed.
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, date: '2025-12-02', name: 'Company day' })

      expect(() =>
        replaceHolidays(store.periods, store.holidays)({
          id: period.id,
          holidays: [{ date: '2025-12-09', name: 'Too late' }]
        })
      ).toThrow('Holiday date must fall within the on-call period 2025-12-01 to 2025-12-08')

      expect(store.holidays.findByPeriodId(period.id).map((holiday) => holiday.name)).toEqual([
        'Company day'
      ])
    })

    it('leaves the previous set intact when the same date is submitted twice', () => {
      const period = store.periods.create(PERIOD)
      store.holidays.create({ onCallPeriodId: period.id, date: '2025-12-02', name: 'Company day' })

      expect(() =>
        replaceHolidays(store.periods, store.holidays)({
          id: period.id,
          holidays: [
            { date: '2025-12-03', name: 'Company day' },
            { date: '2025-12-03', name: 'The same day again' }
          ]
        })
      ).toThrow('Holiday already registered for this date')

      expect(store.holidays.findByPeriodId(period.id).map((holiday) => holiday.name)).toEqual([
        'Company day'
      ])
    })

    it('reports a missing period with its id, before looking at the dates', () => {
      expect(() =>
        replaceHolidays(store.periods, store.holidays)({
          id: 42,
          holidays: [{ date: '2025-12-02', name: 'Company day' }]
        })
      ).toThrow(new OnCallPeriodNotFoundError(42))
    })
  })
})
