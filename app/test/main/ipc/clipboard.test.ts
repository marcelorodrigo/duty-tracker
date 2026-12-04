import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixedClock } from '../../../src/main/domain/clock'
import { registerOperations } from '../../../src/main/ipc'
import { createHandlers } from '../../../src/main/ipc/handlers'
import type { Store } from '../../../src/main/store'
import { TempStore } from '../store/temp-store'
import { unavailableCalendarFeed } from '../support/calendar-feed'
import { recordingClipboard } from '../support/clipboard'
import { FakeRegistrar } from './fake-registrar'

/**
 * `clipboard:write` (#502) is how the window puts the MyHR sheet on the clipboard. The renderer has
 * no clipboard of its own — every renderer permission is denied, and `electron` is importable only
 * under `platform/` — so the copy is an operation like any other, and this suite proves the two
 * things the boundary owns: the text arrives unchanged, and a payload the contract refuses never
 * reaches the writer.
 */
describe('the clipboard operation', () => {
  let temp: TempStore
  let store: Store
  let registrar: FakeRegistrar
  let clipboard: ReturnType<typeof recordingClipboard>

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
    registrar = new FakeRegistrar()
    clipboard = recordingClipboard()

    registerOperations(
      registrar,
      createHandlers(store, fixedClock('2026-01-05T14:00:00Z'), unavailableCalendarFeed, clipboard.writer)
    )
  })

  afterEach(() => {
    temp.dispose()
  })

  it('writes the text it was given, byte for byte', async () => {
    // Tabs and the en dash survive: the sheet is pasted into another program, so the text is the
    // payload, not something the main process re-forms.
    const sheet = 'Plan\tOption\tDate\tHours\nNL Overtime Hours\tOvertime hours\t05/01/2026\t15.0000'

    const result = await registrar.invoke('clipboard:write', { text: sheet })

    expect(result.ok).toBe(true)
    expect(clipboard.written).toEqual([sheet])
  })

  it('refuses a payload with no text, and writes nothing', async () => {
    const result = await registrar.invoke('clipboard:write', {})

    expect(result.ok).toBe(false)
    expect(!result.ok && result.error.code).toBe('VALIDATION_FAILED')
    expect(clipboard.written).toEqual([])
  })

  it('refuses an empty string: a copy of nothing is not a copy', async () => {
    const result = await registrar.invoke('clipboard:write', { text: '' })

    expect(result.ok).toBe(false)
    expect(!result.ok && result.error.code).toBe('VALIDATION_FAILED')
    expect(clipboard.written).toEqual([])
  })

  it('answers INTERNAL when the write fails, and logs the real error in this process', async () => {
    // Electron's writer answers a promise, so a failed write is a rejection rather than a throw. The
    // boundary owns turning it into an envelope: an unhandled promise would reach the window as
    // nothing at all, and the screen would say it copied.
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failing = new FakeRegistrar()

    registerOperations(
      failing,
      createHandlers(store, fixedClock('2026-01-05T14:00:00Z'), unavailableCalendarFeed, () =>
        Promise.reject(new Error('the clipboard is unavailable'))
      )
    )

    const result = await failing.invoke('clipboard:write', { text: 'anything' })

    expect(result).toEqual({
      ok: false,
      error: { code: 'INTERNAL', message: 'The operation failed unexpectedly.' }
    })
    expect(logged).toHaveBeenCalled()

    logged.mockRestore()
  })
})
