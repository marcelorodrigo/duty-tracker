import { z } from 'zod'

/**
 * The appearance preference (#597, ADR-0002): stored as TEXT, and `system` stays `system` rather
 * than the scheme it currently resolves to.
 */
export const themePreferenceSchema = z.enum(['system', 'light', 'dark'])

export type ThemePreference = z.infer<typeof themePreferenceSchema>

export const themeSettingsSchema = z.object({ preference: themePreferenceSchema })

export type ThemeSettings = z.infer<typeof themeSettingsSchema>

export function isThemePreference(value: string | undefined): value is ThemePreference {
  return value !== undefined && themePreferenceSchema.safeParse(value).success
}
