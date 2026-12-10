import type { Locator, Page } from '@playwright/test'

/** The segments one `AppDateTimeField` shows, in the order the field advances through them. */
const SEGMENTS = ['day', 'month', 'year', 'hour', 'minute'] as const

export type DateSegment = (typeof SEGMENTS)[number]

export type WallClock = Partial<Record<DateSegment, string>>

/**
 * Types a wall-clock value into an `AppDateTimeField`, one segment at a time.
 *
 * The field is two ui-sdk segmented inputs (`DateInput` beside `TimeInput`): each editable
 * segment is a small `input` carrying `data-type` with the segment's name, and typing the
 * segment's own width moves focus to the next one. A single `fill()` cannot express that, and
 * clicking each segment first keeps the order explicit — the typed strings are what a user
 * would type, so the test exercises the same input path.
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

    await field.locator(`[data-type="${segment}"]`).click()
    await page.keyboard.type(text)
  }
}
