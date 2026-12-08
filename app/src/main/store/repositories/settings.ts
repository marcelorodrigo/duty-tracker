import type { ThemePreference } from '../../../contract/theme'
import { isThemePreference } from '../../../contract/theme'
import type { Database } from '../database'

export interface SettingsRepository {
  /** The stored preference; a missing or unknown value answers `system`. */
  readTheme(): ThemePreference

  writeTheme(preference: ThemePreference): void
}

const THEME = 'theme_preference'

const DEFAULT_THEME: ThemePreference = 'system'

export function createSettingsRepository(database: Database): SettingsRepository {
  return {
    readTheme: () => {
      const stored = database.get<{ value: string }>(
        'SELECT value FROM app_setting WHERE key = ?',
        THEME
      )?.value

      return isThemePreference(stored) ? stored : DEFAULT_THEME
    },

    writeTheme(preference) {
      // A preference can be rewritten, so the insert updates rather than colliding on the key.
      database.run(
        `INSERT INTO app_setting (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        THEME,
        preference
      )
    }
  }
}
