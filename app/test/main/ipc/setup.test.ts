import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { fixedClock } from '../../../src/main/domain/clock'
import { registerOperations } from '../../../src/main/ipc'
import { createHandlers } from '../../../src/main/ipc/handlers'
import type { Store } from '../../../src/main/store'
import { TempStore } from '../store/temp-store'
import { FakeRegistrar } from './fake-registrar'
import { unavailableCalendarFeed } from '../support/calendar-feed'
import { noopClipboard } from '../support/clipboard'

/** 13:00Z is 14:00 in Amsterdam, the minute every row this app writes is stamped with. */
const STAMP = '2026-01-05T14:00'

const FIRST_RUN = { ok: true, data: { completed: false, completedAt: null } }

const SET_UP = { ok: true, data: { completed: true, completedAt: STAMP } }

describe('the setup operations', () => {
  let temp: TempStore
  let store: Store
  let registrar: FakeRegistrar

  const invoke = (channel: string, payload?: unknown) => registrar.invoke(channel, payload)

  const createPeriod = (): void => {
    store.periods.create({
      startDateTime: '2026-01-05T14:00',
      endDateTime: '2026-01-12T14:00',
      createdAt: STAMP
    })
  }

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
    registrar = new FakeRegistrar()

    registerOperations(
      registrar,
      createHandlers(
        store,
        fixedClock('2026-01-05T13:00:00Z'),
        unavailableCalendarFeed,
        noopClipboard
      )
    )
  })

  afterEach(() => {
    temp.dispose()
  })

  it('asks a store the migrations just seeded for the first run', async () => {
    await expect(invoke('setup:status')).resolves.toEqual(FIRST_RUN)
  })

  it('records the minute the wizard was dealt with, and stops asking', async () => {
    await expect(invoke('setup:complete')).resolves.toEqual(SET_UP)
    await expect(invoke('setup:status')).resolves.toEqual(SET_UP)

    expect(store.setup.read()).toEqual({ completedAt: STAMP })
  })

  it('calls a store that already holds history set up, record or no record', async () => {
    // Upgraded from a build without this screen: the rows are the answer, not a missing minute.
    createPeriod()

    await expect(invoke('setup:status')).resolves.toEqual({
      ok: true,
      data: { completed: true, completedAt: null }
    })
  })

  it('leaves the Java seed in place for a first run to keep', async () => {
    // "Fresh setup" writes the profile and nothing else: the three base rates and the 72 allowance rows
    // the Java app seeds are already the store's, and skipping keeps them.
    await invoke('setup:complete')

    const state = store.state.read()
    const allowance = state.compensationRates.filter(
      (rate) => rate.rateCategory === 'OVERTIME_ALLOWANCE'
    )

    expect(state.profile).not.toBeNull()
    expect(state.compensationRates).toHaveLength(75)
    expect(allowance).toHaveLength(72)
    expect(state.compensationRates.filter((rate) => rate.rateCategory !== 'OVERTIME_ALLOWANCE'))
      .toHaveLength(3)
  })

  it('takes the record and the history back to the seed on reset', async () => {
    createPeriod()
    await invoke('setup:complete')

    await expect(invoke('setup:reset')).resolves.toEqual(FIRST_RUN)

    expect(store.setup.read()).toEqual({ completedAt: null })
    expect(store.periods.findAll()).toEqual([])
    expect(store.state.holdsOnlySeed()).toBe(true)
  })

  it('takes no payload, because there is nothing a caller could say to it', async () => {
    const result = await invoke('setup:complete', { completedAt: STAMP })

    expect(result).toEqual({
      ok: false,
      error: {
        code: 'VALIDATION_FAILED',
        message: expect.any(String),
        details: [{ field: '', message: expect.any(String) }]
      }
    })
    expect(store.setup.read()).toEqual({ completedAt: null })
  })
})
