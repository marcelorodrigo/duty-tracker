import type { ThemePreference } from '../../../contract/theme'
import { isThemePreference } from '../../../contract/theme'
import type { Database } from '../database'

export interface SettingsRepository {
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
      database.run(
        `INSERT INTO app_setting (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        THEME,
        preference
      )
    }
  }
}
