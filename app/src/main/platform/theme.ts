import { nativeTheme } from 'electron'
import type { ThemePreference } from '../../contract/theme'
import { windowCanvas } from './window-canvas'

/**
 * The one place main touches `nativeTheme` (#597). The stored preference is the source of truth;
 * this module mirrors it outward and nothing reads it back into the store.
 */
export function applyThemePreference(preference: ThemePreference): void {
  nativeTheme.themeSource = preference
}

/**
 * The window's background, derived from what Chromium resolved rather than from the stored string:
 * `system` follows the OS, and an explicit preference resolves to its scheme. Called before the
 * first `BrowserWindow` is constructed and again whenever `nativeTheme` says it changed.
 */
export function currentWindowCanvas(): string {
  return windowCanvas(nativeTheme.shouldUseDarkColors)
}

/**
 * Repaint a window when the resolved scheme changes. Electron does not repaint the native window
 * background for you after construction, so the `updated` event is the only signal that follows a
 * preference write or an OS appearance change. Returns the unsubscribe.
 */
export function onThemeUpdated(listener: (canvas: string) => void): () => void {
  const handler = (): void => {
    listener(currentWindowCanvas())
  }

  nativeTheme.on('updated', handler)

  return () => {
    nativeTheme.off('updated', handler)
  }
}
