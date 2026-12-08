import { z } from 'zod'

/**
 * The three-state appearance preference (#597, ADR-0002). It is app state, stored as `TEXT` in
 * `app_setting` and read and written through the IPC spine; `system` is stored as itself, never as
 * the scheme it currently resolves to, so an OS change still reaches the app.
 *
 * This directory may not import Electron or Node: main, preload and renderer all compile against it.
 */
export const themePreferences = ['system', 'light', 'dark'] as const

export const themePreferenceSchema = z.enum(themePreferences)

export type ThemePreference = z.infer<typeof themePreferenceSchema>

/** What both theme operations answer, and what the write takes. */
export const themeSettingsSchema = z.object({ preference: themePreferenceSchema })

export type ThemeSettings = z.infer<typeof themeSettingsSchema>

/** Whether text from outside the schema is a preference this build knows. */
export function isThemePreference(value: string | undefined): value is ThemePreference {
  return value !== undefined && (themePreferences as readonly string[]).includes(value)
}
