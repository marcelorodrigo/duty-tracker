import { z } from 'zod'
import { apiTimestamp, localDateString } from './values'

/**
 * The on-call period as the window sees it: the Java `OnCallPeriodResponse` and its
 * `HolidayResponse`, field for field, so a golden fixture compares against the same shape the port
 * answers with.
 *
 * A period carries its holidays and never its incidents: the incidents arrive with #493 and have
 * their own screens.
 */

/** `HolidayResponse`: a calendar day and what it is called. */
export const holidaySchema = z.object({
  /** `'YYYY-MM-DD'`. */
  date: localDateString,
  name: z.string()
})

export type Holiday = z.infer<typeof holidaySchema>

export const onCallPeriodSchema = z.object({
  id: z.int(),
  /** `'YYYY-MM-DDTHH:MM:SS'`: the Java API's text, formatted from the store's minute. */
  startDateTime: apiTimestamp,
  endDateTime: apiTimestamp,
  holidays: z.array(holidaySchema),
  /** When the row was written, at the store's minute precision. */
  createdAt: apiTimestamp
})

export type OnCallPeriod = z.infer<typeof onCallPeriodSchema>

/** `OnCallPeriodListResponse`: one page of periods plus the arithmetic that produced it. */
export const onCallPeriodListSchema = z.object({
  content: z.array(onCallPeriodSchema),
  /** Zero-based, as Spring Data and the Java `PageResult` have it. */
  page: z.int().min(0),
  size: z.int().min(1),
  totalElements: z.int().min(0),
  /** `0` for an empty table, as `Page.getTotalPages()` answers. */
  totalPages: z.int().min(0)
})

export type OnCallPeriodList = z.infer<typeof onCallPeriodListSchema>

/**
 * The list query, as the Java endpoint takes it: `page` and `size` with the binding's bounds
 * (`page >= 0`, `1 <= size <= 100`), and `sort` as the free text `PaginationSupport` parses.
 *
 * The defaults live in the use case, not here, so the whitelist and `size: 20` stay in one place.
 */
export const periodPageQuerySchema = z
  .object({
    page: z.int().min(0).optional(),
    size: z.int().min(1).max(100).optional(),
    sort: z.string().optional()
  })
  .default({})
