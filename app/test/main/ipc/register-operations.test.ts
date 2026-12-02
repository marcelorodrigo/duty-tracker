import { afterEach, describe, expect, it, vi } from 'vitest'
import { operationNames } from '../../../src/contract/names'
import type { EngineerProfile } from '../../../src/contract/profile'
import { AppError } from '../../../src/contract/result'
import { registerOperations, type OperationHandlers } from '../../../src/main/ipc'
import { FakeRegistrar } from './fake-registrar'

/** The seeded profile, hand-copied from `002-seed.sql`, not read through the store. */
const PROFILE: EngineerProfile = {
  id: 1,
  workingDays: ['FRIDAY', 'MONDAY', 'THURSDAY', 'TUESDAY', 'WEDNESDAY'],
  workStartTime: '09:00:00',
  workEndTime: '17:00:00',
  hourlyRate: '1.00',
  standbyWeekdaySaturdayPercentage: '0.06700',
  standbyWeekdaySundayHolidayPercentage: '0.08400',
  calendarFeedUrl: null,
  createdAt: '1970-01-01T00:00'
}

function registered(overrides: Partial<OperationHandlers> = {}): FakeRegistrar {
  const registrar = new FakeRegistrar()

  registerOperations(registrar, { 'profile:get': () => PROFILE, ...overrides })

  return registrar
}

/** INTERNAL paths log in the main process on purpose; the tests assert that, not the noise. */
const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => undefined)

afterEach(() => {
  vi.restoreAllMocks()
})

describe('registerOperations', () => {
  it('listens on exactly the declared channels, so an undeclared one is unreachable', async () => {
    const registrar = registered()

    expect([...registrar.listeners.keys()].sort()).toEqual([...operationNames].sort())
    await expect(registrar.invoke('engineer/delete')).rejects.toThrow(
      "No handler registered for 'engineer/delete'"
    )
  })

  it('rejects a payload the operation does not accept, before the use case runs', async () => {
    const handler = vi.fn(() => PROFILE)
    const registrar = registered({ 'profile:get': handler })

    const result = await registrar.invoke('profile:get', { id: 1 })

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'VALIDATION_FAILED',
        message: expect.any(String),
        details: [{ field: '', message: expect.any(String) }]
      }
    })
    expect(handler).not.toHaveBeenCalled()
  })

  it("answers with the use case's result inside the envelope", async () => {
    await expect(registered().invoke('profile:get')).resolves.toEqual({ ok: true, data: PROFILE })
  })

  it("keeps an AppError's own code instead of flattening it to INTERNAL", async () => {
    const registrar = registered({
      'profile:get': () => {
        throw new AppError('PROFILE_MISSING', 'There is no engineer profile yet.')
      }
    })

    await expect(registrar.invoke('profile:get')).resolves.toEqual({
      ok: false,
      error: { code: 'PROFILE_MISSING', message: 'There is no engineer profile yet.' }
    })
  })

  it('resolves an unexpected throw to INTERNAL, keeping its message out of the envelope', async () => {
    const log = quiet()
    const registrar = registered({
      'profile:get': () => {
        throw new Error('SQLITE_ERROR: no such table: engineer_profile (at /Users/me/app.db)')
      }
    })

    const result = await registrar.invoke('profile:get')

    expect(result).toEqual({ ok: false, error: { code: 'INTERNAL', message: expect.any(String) } })
    expect(JSON.stringify(result)).not.toContain('SQLITE_ERROR')
    expect(JSON.stringify(result)).not.toContain('/Users/me')
    expect(log).toHaveBeenCalled()
  })

  it('does the same for something thrown that is not an Error', async () => {
    quiet()

    const registrar = registered({
      'profile:get': () => {
        // A thrown string is the classic way an error escapes a promise chain unshaped.
        throw 'boom'
      }
    })

    await expect(registrar.invoke('profile:get')).resolves.toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: expect.any(String) }
    })
  })

  it("refuses data that does not match the operation's output schema", async () => {
    quiet()

    // '1' instead of '1.00': the scale is gone, which is the bug the pre-formatted decimals exist
    // to prevent. The renderer must get a code, never the malformed profile.
    const registrar = registered({ 'profile:get': () => ({ ...PROFILE, hourlyRate: '1' }) })

    await expect(registrar.invoke('profile:get')).resolves.toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: expect.any(String) }
    })
  })
})
