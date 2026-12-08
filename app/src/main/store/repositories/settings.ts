import type { ThemePreference } from '../../../contract/theme'
import { isThemePreference } from '../../../contract/theme'
import type { Database } from '../database'

/**
 * The app's own settings, in `app_setting` (#504, #597). They are bookkeeping, not the engineer's
 * data: the first-run record lives here too (`repositories/setup.ts`), and a reset clears the whole
 * table.
 */
export interface SettingsRepository {
  /**
   * The stored appearance preference. A store that has never recorded one answers `system`, which
   * is also the value a fresh install uses; text this build does not recognise answers the same
   * default rather than handing the renderer an attribute CSS cannot use.
   */
  readTheme(): ThemePreference

  /** Records the preference, replacing an earlier one. The string is the whole value. */
  writeTheme(preference: ThemePreference): void
}

/** The key this build reads. A second setting is a second constant, not a shape change. */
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
      // The same upsert as the setup record: a preference can be rewritten, and a primary-key
      // collision would answer an INTERNAL where the newest value is the whole answer.
      database.run(
        `INSERT INTO app_setting (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        THEME,
        preference
      )
    }
  }
}
