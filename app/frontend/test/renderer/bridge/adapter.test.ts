import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  now: vi.fn(),
  on: vi.fn()
}))

vi.mock('@wailsio/runtime', () => ({
  Call: { ByID: vi.fn() },
  Create: { Events: {} },
  CancellablePromise: Promise,
  Events: { On: mocks.on }
}))

vi.mock(
  '../../../bindings/github.com/marcelorodrigo/duty-tracker/app/internal/ipc/index.js',
  () => ({
    ClockService: { Now: mocks.now }
  })
)

const { createWailsBridge, installBridge } = await import('~/bridge')

const INTERNAL_ENVELOPE = {
  ok: false,
  error: { code: 'INTERNAL', message: 'The operation failed unexpectedly.' }
}

function stubCommands() {
  const unsubscribe = vi.fn()
  let dispatch: ((event: { data: unknown }) => void) | undefined
  mocks.on.mockImplementation((_eventName: string, callback: (event: { data: unknown }) => void) => {
    dispatch = callback
    return unsubscribe
  })

  return {
    unsubscribe,
    dispatch(event: { data: unknown }) {
      if (dispatch === undefined) {
        throw new Error('Events.On was not called')
      }
      dispatch(event)
    }
  }
}

beforeEach(() => {
  mocks.now.mockReset()
  mocks.on.mockReset()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the Wails bridge adapter', () => {
  it('exposes only the mapped namespaces and methods, frozen, with no generic invoke', () => {
    const bridge = createWailsBridge()

    expect(Object.keys(bridge).sort()).toEqual(['clock', 'commands'])
    expect(Object.keys(bridge.clock)).toEqual(['now'])
    expect(Object.keys(bridge.commands)).toEqual(['on'])
    expect(Object.keys(bridge)).not.toContain('invoke')
    expect(Object.isFrozen(bridge)).toBe(true)
    expect(Object.isFrozen(bridge.clock)).toBe(true)
    expect(Object.isFrozen(bridge.commands)).toBe(true)
  })

  it('maps a resolved binding call into the {ok,data} envelope', async () => {
    mocks.now.mockResolvedValue({ now: '2026-01-05T00:30' })
    const bridge = createWailsBridge()

    await expect(bridge.clock.now()).resolves.toEqual({
      ok: true,
      data: { now: '2026-01-05T00:30' }
    })
    expect(mocks.now).toHaveBeenCalledTimes(1)
  })

  it('decodes an object rejection cause into {ok:false,error} with details', async () => {
    mocks.now.mockRejectedValue({
      cause: {
        code: 'VALIDATION_FAILED',
        message: 'The request did not pass validation.',
        details: [{ field: 'page', message: 'Page index must be zero or positive.' }]
      }
    })
    const bridge = createWailsBridge()

    await expect(bridge.clock.now()).resolves.toEqual({
      ok: false,
      error: {
        code: 'VALIDATION_FAILED',
        message: 'The request did not pass validation.',
        details: [{ field: 'page', message: 'Page index must be zero or positive.' }]
      }
    })
  })

  it('decodes an array rejection cause as Wails can deliver', async () => {
    mocks.now.mockRejectedValue({
      cause: [{ code: 'PROFILE_MISSING', message: 'No engineer profile found to delete' }]
    })
    const bridge = createWailsBridge()

    await expect(bridge.clock.now()).resolves.toEqual({
      ok: false,
      error: { code: 'PROFILE_MISSING', message: 'No engineer profile found to delete' }
    })
  })

  it('maps an absent cause to a logged INTERNAL without leaking the raw error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mocks.now.mockRejectedValue(new Error('SQLITE_ERROR /Users/me/app.db'))
    const bridge = createWailsBridge()

    const result = await bridge.clock.now()

    expect(result).toEqual(INTERNAL_ENVELOPE)
    expect(JSON.stringify(result)).not.toContain('SQLITE_ERROR')
    expect(JSON.stringify(result)).not.toContain('/Users/me')
    expect(log).toHaveBeenCalled()
  })

  it('maps an unknown code or malformed cause to a logged INTERNAL', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const bridge = createWailsBridge()

    mocks.now.mockRejectedValue({ cause: { code: 'NOT_A_CODE', message: 'raw leak' } })
    await expect(bridge.clock.now()).resolves.toEqual(INTERNAL_ENVELOPE)

    mocks.now.mockRejectedValue({
      cause: { code: 'PROFILE_MISSING', message: 'bad details', details: 'nope' }
    })
    await expect(bridge.clock.now()).resolves.toEqual(INTERNAL_ENVELOPE)

    mocks.now.mockRejectedValue({ cause: [] })
    await expect(bridge.clock.now()).resolves.toEqual(INTERNAL_ENVELOPE)

    expect(log).toHaveBeenCalledTimes(3)
  })

  it('subscribes commands.on on the generated event constant and forwards payloads', () => {
    const { unsubscribe, dispatch } = stubCommands()
    const bridge = createWailsBridge()
    const listener = vi.fn()

    const stop = bridge.commands.on(listener)

    expect(mocks.on).toHaveBeenCalledWith('app:command', expect.any(Function))
    expect(stop).toBe(unsubscribe)

    dispatch({ data: { type: 'log-incident', periodId: 7 } })
    expect(listener).toHaveBeenCalledWith({ type: 'log-incident', periodId: 7 })
  })

  it('installs the frozen adapter as window.api', () => {
    const bridge = installBridge()

    expect(window.api).toBe(bridge)
    expect(Object.isFrozen(window.api)).toBe(true)
    expect(Object.keys(window.api)).not.toContain('invoke')
  })
})
