import { z } from 'zod'
import { decimalString } from './values'

/**
 * The compensation-rate table as the window sees it: the Java `CompensationRateResponse` and its
 * `CompensationRateTableResponse`, field for field, so a golden fixture compares against the same
 * shape the port answers with.
 *
 * Two spellings are the port's own, both recorded in `fixtures/golden/README.md`:
 *
 * - a slot boundary is `HH:mm`. The store keeps `HH:MM:SS` (every time column does) and the Java API
 *   wrote the seconds; the port answers the minute form the settings screen edits, so a slot travels
 *   in and out unchanged. A stored slot with a non-zero second would not fit this form, which is why
 *   the import (#498) has to normalise the export's times rather than drop the digits here.
 * - a percentage is the exact decimal its column keeps (`50.0000`), never a number.
 */

/** The `RateCategory` names, the same strings the Java enum serialised and the column holds. */
export const RATE_CATEGORIES = [
  'ONCALL_WEEKDAY_SATURDAY',
  'ONCALL_SUNDAY_HOLIDAY',
  'OVERTIME_BASE',
  'OVERTIME_ALLOWANCE'
] as const

export type RateCategory = (typeof RATE_CATEGORIES)[number]

/** The `OvertimeDayType` names; the three base rates have no day type at all. */
export const OVERTIME_DAY_TYPES = ['WEEKDAY', 'SATURDAY', 'SUNDAY_HOLIDAY'] as const

export type OvertimeDayType = (typeof OVERTIME_DAY_TYPES)[number]

/** A slot boundary: `'00:00'`, `'22:45'`. Whole minutes, as every seeded row is. */
export const slotTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')

export const compensationRateSchema = z.object({
  id: z.int(),
  rateCategory: z.enum(RATE_CATEGORIES),
  /** `null` on the three base rates, which cover the whole day. */
  overtimeDayType: z.enum(OVERTIME_DAY_TYPES).nullable(),
  label: z.string(),
  /** `null` on the base rates; a slot boundary on every allowance row. */
  timeFrom: slotTime.nullable(),
  timeTo: slotTime.nullable(),
  /** The exact decimal at the column's scale, `NUMERIC(10,4)`: `50.0000`. */
  percentage: decimalString
})

export type CompensationRate = z.infer<typeof compensationRateSchema>

/** `CompensationRateTableResponse`: one page of rates plus the arithmetic that produced it. */
export const compensationRateListSchema = z.object({
  content: z.array(compensationRateSchema),
  /** Zero-based, as Spring Data and the Java `PageResult` have it. */
  page: z.int().min(0),
  size: z.int().min(1),
  totalElements: z.int().min(0),
  /** `0` for an empty table, as `Page.getTotalPages()` answers. */
  totalPages: z.int().min(0)
})

export type CompensationRateList = z.infer<typeof compensationRateListSchema>

/**
 * What `compensationRates:create` accepts: the Java `CreateCompensationRateRequest`. The category is
 * not a field because the Java use case hardcoded `OVERTIME_ALLOWANCE` — a create is always a slot.
 *
 * `overtimeDayType` and the two times are nullable because the Java record let them be null and its
 * validator, not the binding, refused them (`domain/compensation-rate.ts` keeps the order and the
 * messages). The label and the percentage are required: Java let them reach the NOT NULL columns,
 * which is a database error, not a rule.
 */
export const compensationRateInputSchema = z.object({
  overtimeDayType: z.enum(OVERTIME_DAY_TYPES).nullish(),
  label: z.string(),
  timeFrom: slotTime.nullish(),
  timeTo: slotTime.nullish(),
  percentage: decimalString
})

export type CompensationRateInput = z.infer<typeof compensationRateInputSchema>

/**
 * What `compensationRates:update` accepts: the Java `UpdateCompensationRateRequest` plus the id the
 * path carried. Only these two values are editable — the category, day type and window are what the
 * row is.
 */
export const compensationRateEditSchema = z.object({
  id: z.int(),
  label: z.string(),
  percentage: decimalString
})

export type CompensationRateEdit = z.infer<typeof compensationRateEditSchema>
