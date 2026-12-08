import type { ThemePreference } from '../../../contract/theme'
import type { ThemeReader } from './get'

export interface ThemeWriter extends ThemeReader {
  writeTheme(preference: ThemePreference): void
}

/** What main does with the preference: `nativeTheme.themeSource` follows it in the same turn. */
export type ThemeApplier = (preference: ThemePreference) => void

export interface ThemeWrite {
  readonly preference: ThemePreference
}

/**
 * The one write (#597). The store is written first and `nativeTheme` follows in the same turn, so a
 * failure to persist never leaves the chrome and the page disagreeing, and a successful write is
 * already applied when the renderer receives its answer. The renderer does not resolve anything: it
 * stores `system`, `light` or `dark` and lets Chromium and `light-dark()` do the rest.
 */
export function setTheme(settings: ThemeWriter, apply: ThemeApplier) {
  return ({ preference }: ThemeWrite): ThemeWrite => {
    settings.writeTheme(preference)
    apply(preference)

    return { preference }
  }
}
