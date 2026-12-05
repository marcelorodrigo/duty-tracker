import type { Locator, Page } from '@playwright/test'

/** The segments one `UInputDate` shows, in the order the field advances through them. */
const SEGMENTS = ['day', 'month', 'year', 'hour', 'minute'] as const

export type DateSegment = (typeof SEGMENTS)[number]

export type WallClock = Partial<Record<DateSegment, string>>

/**
 * Types a wall-clock value into a `UInputDate`, one segment at a time.
 *
 * The field is Reka UI's segmented date input: each segment is a focusable `contenteditable`
 * with `role="spinbutton"`, and typing the segment's own width moves focus to the next one. A
 * single `fill()` cannot express that, and clicking each segment first keeps the order explicit —
 * the typed strings are what a user would type, so the test exercises the same input path.
 */
export async function fillDateField(
  page: Page,
  field: Locator,
  value: WallClock
): Promise<void> {
  for (const segment of SEGMENTS) {
    const text = value[segment]

    if (text === undefined) {
      continue
    }

    await field.locator(`[role="spinbutton"][data-segment="${segment}"]`).click()
    await page.keyboard.type(text)
  }
}
