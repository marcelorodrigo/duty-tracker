import type { ThemePreference } from '../../../contract/theme'

/**
 * What the store says the appearance preference is (#597). The use-case layer declares its own
 * reader so it never imports the store, the same seam the setup reads use.
 */
export interface ThemeReader {
  readTheme(): ThemePreference
}

/** `theme:get`: the one value the renderer writes onto `<html data-color-scheme>`. */
export function getTheme(settings: ThemeReader) {
  return (): { preference: ThemePreference } => ({ preference: settings.readTheme() })
}
