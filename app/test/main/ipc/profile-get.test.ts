import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { registerOperations } from '../../../src/main/ipc'
import { createHandlers } from '../../../src/main/ipc/handlers'
import type { Store } from '../../../src/main/store'
import { TempStore } from '../store/temp-store'
import { FakeRegistrar } from './fake-registrar'

/** The seeded profile, as the columns hold it: hand-copied from `002-seed.sql`. */
const SEEDED_PROFILE = {
  id: expect.any(Number),
  workingDays: ['FRIDAY', 'MONDAY', 'THURSDAY', 'TUESDAY', 'WEDNESDAY'],
  workStartTime: '09:00:00',
  workEndTime: '17:00:00',
  hourlyRate: '1.00',
  standbyWeekdaySaturdayPercentage: '0.06700',
  standbyWeekdaySundayHolidayPercentage: '0.08400',
  calendarFeedUrl: null,
  createdAt: '1970-01-01T00:00'
}

describe('the profile:get operation', () => {
  let temp: TempStore
  let store: Store
  let registrar: FakeRegistrar

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
    registrar = new FakeRegistrar()

    registerOperations(registrar, createHandlers(store))
  })

  afterEach(() => {
    temp.dispose()
  })

  it('reads the seeded profile from a real store, through the validated channel', async () => {
    await expect(registrar.invoke('profile:get')).resolves.toEqual({
      ok: true,
      data: SEEDED_PROFILE
    })
  })

  it('returns the days sorted, whatever order the column was written in', async () => {
    // Rejects an implementation that hands back the CSV split in storage order.
    store.database.run("UPDATE engineer_profile SET working_days = 'WEDNESDAY,MONDAY,FRIDAY'")

    await expect(registrar.invoke('profile:get')).resolves.toEqual({
      ok: true,
      data: { ...SEEDED_PROFILE, workingDays: ['FRIDAY', 'MONDAY', 'WEDNESDAY'] }
    })
  })

  it('reports PROFILE_MISSING when the row is gone, rather than failing to serialise', async () => {
    store.database.run('DELETE FROM engineer_profile')

    await expect(registrar.invoke('profile:get')).resolves.toEqual({
      ok: false,
      error: { code: 'PROFILE_MISSING', message: 'There is no engineer profile yet.' }
    })
  })
})
