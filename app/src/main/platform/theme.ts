import { nativeTheme } from 'electron'
import type { ThemePreference } from '../../contract/theme'
import { windowCanvas } from './window-canvas'

export function applyThemePreference(preference: ThemePreference): void {
  nativeTheme.themeSource = preference
}

export function currentWindowCanvas(): string {
  return windowCanvas(nativeTheme.shouldUseDarkColors)
}

/**
 * Electron does not repaint the native window background after construction, so `updated` is the
 * only signal that follows a preference write or an OS appearance change. Returns the unsubscribe.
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
