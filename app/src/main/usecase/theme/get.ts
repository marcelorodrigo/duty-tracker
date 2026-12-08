import type { ThemePreference, ThemeSettings } from '../../../contract/theme'

export interface ThemeReader {
  readTheme(): ThemePreference
}

export function getTheme(settings: ThemeReader) {
  return (): ThemeSettings => ({ preference: settings.readTheme() })
}
