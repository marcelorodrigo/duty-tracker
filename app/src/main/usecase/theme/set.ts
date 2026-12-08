import type { ThemePreference, ThemeSettings } from '../../../contract/theme'
import type { ThemeReader } from './get'

export interface ThemeWriter extends ThemeReader {
  writeTheme(preference: ThemePreference): void
}

export type ThemeApplier = (preference: ThemePreference) => void

export function setTheme(settings: ThemeWriter, apply: ThemeApplier) {
  return ({ preference }: ThemeSettings): ThemeSettings => {
    settings.writeTheme(preference)
    apply(preference)

    return { preference }
  }
}
