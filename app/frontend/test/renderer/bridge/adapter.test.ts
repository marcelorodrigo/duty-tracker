import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  clockNow: vi.fn(),
  profileCreate: vi.fn(),
  profileGet: vi.fn(),
  profileUpdate: vi.fn(),
  profileDelete: vi.fn(),
  setupStatus: vi.fn(),
  setupComplete: vi.fn(),
  setupReset: vi.fn(),
  themeGet: vi.fn(),
  themeSet: vi.fn(),
  sidebarSet: vi.fn(),
  externalOpen: vi.fn(),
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
    ClockService: { Now: mocks.clockNow },
    ProfileService: {
      Create: mocks.profileCreate,
      Get: mocks.profileGet,
      Update: mocks.profileUpdate,
      Delete: mocks.profileDelete
    },
    SetupService: {
      Status: mocks.setupStatus,
      Complete: mocks.setupComplete,
      Reset: mocks.setupReset
    },
    ThemeService: { Get: mocks.themeGet, Set: mocks.themeSet },
    SidebarService: { Set: mocks.sidebarSet }
  })
)

vi.mock(
  '../../../bindings/github.com/marcelorodrigo/duty-tracker/app/internal/desktop/index.js',
  () => ({
    ExternalService: { Open: mocks.externalOpen }
  })
)

const { createWailsBridge, installBridge } = await import('~/bridge')

const INTERNAL_ENVELOPE = {
  ok: false,
  error: { code: 'INTERNAL', message: 'The operation failed unexpectedly.' }
}

const PROFILE = {
  id: 1,
  workingDays: ['MONDAY'],
  workStartTime: '09:00:00',
  workEndTime: '17:00:00',
  hourlyRate: '1.00',
  standbyWeekdaySaturdayPercentage: '0.06700',
  standbyWeekdaySundayHolidayPercentage: '0.08400',
  calendarFeedUrl: null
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
  for (const mock of Object.values(mocks)) {
    mock.mockReset()
  }
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the Wails bridge adapter', () => {
  it('exposes only the mapped namespaces and methods, frozen, with no generic invoke', () => {
    const bridge = createWailsBridge()

    expect(Object.keys(bridge).sort()).toEqual([
      'clock',
      'commands',
      'external',
      'profile',
      'setup',
      'sidebar',
      'theme'
    ])
    expect(Object.keys(bridge.clock)).toEqual(['now'])
    expect(Object.keys(bridge.profile).sort()).toEqual(['create', 'delete', 'get', 'update'])
    expect(Object.keys(bridge.setup).sort()).toEqual(['complete', 'reset', 'status'])
    expect(Object.keys(bridge.theme).sort()).toEqual(['get', 'set'])
    expect(Object.keys(bridge.sidebar)).toEqual(['set'])
    expect(Object.keys(bridge.external)).toEqual(['open'])
    expect(Object.keys(bridge.commands)).toEqual(['on'])
    expect(Object.keys(bridge)).not.toContain('invoke')
    expect(Object.isFrozen(bridge)).toBe(true)
    expect(Object.isFrozen(bridge.clock)).toBe(true)
    expect(Object.isFrozen(bridge.profile)).toBe(true)
    expect(Object.isFrozen(bridge.setup)).toBe(true)
    expect(Object.isFrozen(bridge.theme)).toBe(true)
    expect(Object.isFrozen(bridge.sidebar)).toBe(true)
    expect(Object.isFrozen(bridge.external)).toBe(true)
    expect(Object.isFrozen(bridge.commands)).toBe(true)
  })

  it('maps a resolved binding call into the {ok,data} envelope', async () => {
    mocks.clockNow.mockResolvedValue({ now: '2026-01-05T00:30' })
    const bridge = createWailsBridge()

    await expect(bridge.clock.now()).resolves.toEqual({
      ok: true,
      data: { now: '2026-01-05T00:30' }
    })
    expect(mocks.clockNow).toHaveBeenCalledTimes(1)
  })

  it('maps profile, setup, theme, sidebar and external operations to their generated bindings', async () => {
    mocks.profileGet.mockResolvedValue(PROFILE)
    mocks.profileCreate.mockResolvedValue(PROFILE)
    mocks.profileUpdate.mockResolvedValue(PROFILE)
    mocks.profileDelete.mockResolvedValue(undefined)
    mocks.setupStatus.mockResolvedValue({ completed: true, completedAt: null })
    mocks.setupComplete.mockResolvedValue({ completed: true, completedAt: '2026-01-05T14:00' })
    mocks.setupReset.mockResolvedValue({ completed: false, completedAt: null })
    mocks.themeGet.mockResolvedValue({ preference: 'system' })
    mocks.themeSet.mockResolvedValue({ preference: 'dark' })
    mocks.sidebarSet.mockResolvedValue(undefined)
    mocks.externalOpen.mockResolvedValue(undefined)
    const bridge = createWailsBridge()
    const profileInput = { workingDays: ['MONDAY'], workStartTime: '09:00:00', workEndTime: '17:00:00' }

    await expect(bridge.profile.get()).resolves.toEqual({ ok: true, data: PROFILE })
    await expect(bridge.profile.create(profileInput)).resolves.toEqual({ ok: true, data: PROFILE })
    await expect(bridge.profile.update(profileInput)).resolves.toEqual({ ok: true, data: PROFILE })
    await expect(bridge.profile.delete()).resolves.toEqual({ ok: true, data: undefined })
    await expect(bridge.setup.status()).resolves.toEqual({
      ok: true,
      data: { completed: true, completedAt: null }
    })
    await expect(bridge.setup.complete()).resolves.toEqual({
      ok: true,
      data: { completed: true, completedAt: '2026-01-05T14:00' }
    })
    await expect(bridge.setup.reset()).resolves.toEqual({
      ok: true,
      data: { completed: false, completedAt: null }
    })
    await expect(bridge.theme.get()).resolves.toEqual({
      ok: true,
      data: { preference: 'system' }
    })
    await expect(bridge.theme.set({ preference: 'dark' })).resolves.toEqual({
      ok: true,
      data: { preference: 'dark' }
    })
    await expect(bridge.sidebar.set({ open: true })).resolves.toEqual({
      ok: true,
      data: undefined
    })
    await expect(bridge.external.open({ url: 'https://example.com/' })).resolves.toEqual({
      ok: true,
      data: undefined
    })

    expect(mocks.profileGet).toHaveBeenCalledTimes(1)
    expect(mocks.profileCreate).toHaveBeenCalledWith(profileInput)
    expect(mocks.profileUpdate).toHaveBeenCalledWith(profileInput)
    expect(mocks.profileDelete).toHaveBeenCalledTimes(1)
    expect(mocks.setupStatus).toHaveBeenCalledTimes(1)
    expect(mocks.setupComplete).toHaveBeenCalledTimes(1)
    expect(mocks.setupReset).toHaveBeenCalledTimes(1)
    expect(mocks.themeGet).toHaveBeenCalledTimes(1)
    expect(mocks.themeSet).toHaveBeenCalledWith({ preference: 'dark' })
    expect(mocks.sidebarSet).toHaveBeenCalledWith({ open: true })
    expect(mocks.externalOpen).toHaveBeenCalledWith({ url: 'https://example.com/' })
  })

  it('maps a profile refusal cause into {ok:false,error} with details', async () => {
    mocks.profileGet.mockRejectedValue({
      cause: {
        code: 'INVALID_PROFILE',
        message: 'At least one working day must be specified',
        details: [{ field: 'workingDays', message: 'At least one working day must be specified' }]
      }
    })
    const bridge = createWailsBridge()

    await expect(bridge.profile.get()).resolves.toEqual({
      ok: false,
      error: {
        code: 'INVALID_PROFILE',
        message: 'At least one working day must be specified',
        details: [{ field: 'workingDays', message: 'At least one working day must be specified' }]
      }
    })
  })

  it('decodes an object rejection cause into {ok:false,error} with details', async () => {
    mocks.clockNow.mockRejectedValue({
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
    mocks.clockNow.mockRejectedValue({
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
    mocks.clockNow.mockRejectedValue(new Error('SQLITE_ERROR /Users/me/app.db'))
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

    mocks.clockNow.mockRejectedValue({ cause: { code: 'NOT_A_CODE', message: 'raw leak' } })
    await expect(bridge.clock.now()).resolves.toEqual(INTERNAL_ENVELOPE)

    mocks.clockNow.mockRejectedValue({
      cause: { code: 'PROFILE_MISSING', message: 'bad details', details: 'nope' }
    })
    await expect(bridge.clock.now()).resolves.toEqual(INTERNAL_ENVELOPE)

    mocks.clockNow.mockRejectedValue({ cause: [] })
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
