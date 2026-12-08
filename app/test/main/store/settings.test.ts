import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Store } from '../../../src/main/store'
import { TempStore } from './temp-store'

/** The appearance preference is app state in `app_setting`, not renderer memory (#597). */
describe('the settings repository', () => {
  let temp: TempStore
  let store: Store

  beforeEach(() => {
    temp = new TempStore()
    store = temp.open()
  })

  afterEach(() => {
    temp.dispose()
  })

  it('answers system for a store that has never recorded a preference', () => {
    expect(store.settings.readTheme()).toBe('system')
  })

  it('stores the preference as text and reads it back across a reopen', () => {
    store.settings.writeTheme('dark')

    temp.close()
    store = temp.open()

    expect(store.settings.readTheme()).toBe('dark')
    expect(
      store.database.get<{ value: string }>(
        "SELECT value FROM app_setting WHERE key = 'theme_preference'"
      )
    ).toEqual({ value: 'dark' })
  })

  it('replaces an earlier preference rather than colliding on the key', () => {
    store.settings.writeTheme('dark')
    store.settings.writeTheme('light')

    expect(store.settings.readTheme()).toBe('light')
  })

  it('keeps system as system, never the scheme it currently resolves to', () => {
    store.settings.writeTheme('dark')
    store.settings.writeTheme('system')

    expect(store.settings.readTheme()).toBe('system')
  })

  it('forgets the preference when the store is reset to its first-run state', () => {
    store.settings.writeTheme('dark')

    store.state.resetToSeed()

    expect(store.settings.readTheme()).toBe('system')
  })

  it('answers the default for text this build does not know', () => {
    // An older or newer build could have left a value here; an unknown attribute would leave CSS
    // on no scheme at all, so the read falls back to the same default a fresh store uses.
    store.database.run(
      "INSERT INTO app_setting (key, value) VALUES ('theme_preference', 'sepia')"
    )

    expect(store.settings.readTheme()).toBe('system')
  })
})
