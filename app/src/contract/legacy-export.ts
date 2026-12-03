import { z } from 'zod'
import { OVERTIME_DAY_TYPES, RATE_CATEGORIES } from './compensation-rate'
import { DAYS_OF_WEEK } from './profile'
import {
  decimalString,
  legacyExportTime,
  legacyExportTimestamp,
  localDateString,
  wallClockTimestamp
} from './values'

/**
 * The export document the final Java release emits (`GET /api/v1/export`, captured in
 * `fixtures/legacy-export/java-1.0.0.json`) and the one this app both reads and writes.
 *
 * It is a frozen wire format, not a response body: every decimal travels as a string so its stored
 * scale survives, every timestamp is Europe/Amsterdam wall clock written at the precision the row
 * held (the minute, or ISO with seconds and a fraction when there was one), and ids travel with the
 * rows so holidays and incidents stay attached to their period.
 *
 * `formatVersion` is the envelope's shape. An importer must refuse a version it does not know, so the
 * schema pins the one this build reads and the use case reports the unknown one by name *before* the
 * schema would turn it into a generic invalid document.
 */

/** The envelope shape this build writes and reads. Any other value is refused, nothing is written. */
export const LEGACY_EXPORT_FORMAT_VERSION = 1

/** The profile row, ids and audit timestamp included — unlike `EngineerProfile`, which omits both. */
export const legacyExportProfileSchema = z.object({
  id: z.int(),
  /** Calendar order, as the Java mapper sorted `DayOfWeek.getValue()`. */
  workingDays: z.array(z.enum(DAYS_OF_WEEK)),
  workStartTime: legacyExportTime,
  workEndTime: legacyExportTime,
  hourlyRate: decimalString,
  standbyWeekdaySaturdayPercentage: decimalString,
  standbyWeekdaySundayHolidayPercentage: decimalString,
  calendarFeedUrl: z.string().nullable(),
  createdAt: legacyExportTimestamp
})

export type LegacyExportProfile = z.infer<typeof legacyExportProfileSchema>

/** One compensation-rate row. A base rate has no day type and no slot; an allowance row has both. */
export const legacyExportRateSchema = z.object({
  id: z.int(),
  rateCategory: z.enum(RATE_CATEGORIES),
  overtimeDayType: z.enum(OVERTIME_DAY_TYPES).nullable(),
  label: z.string(),
  timeFrom: legacyExportTime.nullable(),
  timeTo: legacyExportTime.nullable(),
  percentage: decimalString
})

export type LegacyExportRate = z.infer<typeof legacyExportRateSchema>

export const legacyExportPeriodSchema = z.object({
  id: z.int(),
  startDateTime: legacyExportTimestamp,
  endDateTime: legacyExportTimestamp,
  createdAt: legacyExportTimestamp
})

export type LegacyExportPeriod = z.infer<typeof legacyExportPeriodSchema>

/** A holiday belongs to a period, so the id it was stored under travels with it. */
export const legacyExportHolidaySchema = z.object({
  id: z.int(),
  onCallPeriodId: z.int(),
  date: localDateString,
  name: z.string()
})

export type LegacyExportHoliday = z.infer<typeof legacyExportHolidaySchema>

export const legacyExportIncidentSchema = z.object({
  id: z.int(),
  onCallPeriodId: z.int(),
  name: z.string(),
  startDateTime: legacyExportTimestamp,
  endDateTime: legacyExportTimestamp,
  createdAt: legacyExportTimestamp
})

export type LegacyExportIncident = z.infer<typeof legacyExportIncidentSchema>

/** The whole document, field for field what `ExportDataResponse` serialised. */
export const legacyExportSchema = z.object({
  formatVersion: z.literal(LEGACY_EXPORT_FORMAT_VERSION),
  /** When the Docker version wrote the file, to the minute. Export metadata, not history. */
  exportedAt: wallClockTimestamp,
  profile: legacyExportProfileSchema.nullable(),
  compensationRates: z.array(legacyExportRateSchema),
  onCallPeriods: z.array(legacyExportPeriodSchema),
  holidays: z.array(legacyExportHolidaySchema),
  incidents: z.array(legacyExportIncidentSchema)
})

export type LegacyExport = z.infer<typeof legacyExportSchema>

/**
 * Why a stored holiday is listed for review: the removed jollyday suggester proposed it, the CAO does
 * not treat it as a holiday. The import keeps the row — it still drives the Sunday/Holiday rate — and
 * asks the user to decide, so nothing is rewritten silently.
 */
export const LEGACY_HOLIDAY_REVIEW_REASONS = ['GOOD_FRIDAY', 'LIBERATION_DAY'] as const

export type LegacyHolidayReviewReason = (typeof LEGACY_HOLIDAY_REVIEW_REASONS)[number]

/**
 * One stored holiday the user should look at. The period id is part of it because the screen has to
 * say where to find the row: holidays are edited per period, and two periods can hold the same date.
 */
export const legacyHolidayReviewSchema = z.object({
  onCallPeriodId: z.int(),
  date: localDateString,
  name: z.string(),
  reason: z.enum(LEGACY_HOLIDAY_REVIEW_REASONS)
})

export type LegacyHolidayReview = z.infer<typeof legacyHolidayReviewSchema>

/** What arrived, one count per table, so the first-run summary can say it in numbers. */
export const legacyImportCountsSchema = z.object({
  profile: z.int().min(0),
  compensationRates: z.int().min(0),
  onCallPeriods: z.int().min(0),
  holidays: z.int().min(0),
  incidents: z.int().min(0)
})

export type LegacyImportCounts = z.infer<typeof legacyImportCountsSchema>

/** What `migration:import` answers: the export it read, what it wrote, and what to review. */
export const legacyImportResultSchema = z.object({
  exportedAt: wallClockTimestamp,
  counts: legacyImportCountsSchema,
  holidaysForReview: z.array(legacyHolidayReviewSchema)
})

export type LegacyImportResult = z.infer<typeof legacyImportResultSchema>

/**
 * What `migration:import` accepts: the whole file as text. The use case parses it, so a truncated or
 * hand-edited file is reported as `IMPORT_INVALID_DOCUMENT` with a message about the file, not as a
 * `VALIDATION_FAILED` about the payload shape.
 */
export const legacyImportInputSchema = z.object({ document: z.string() })

export type LegacyImportInput = z.infer<typeof legacyImportInputSchema>

/** `migration:export` answers the document as the text the user saves, never a re-serialised object. */
export const legacyExportDocumentSchema = z.object({ document: z.string() })

export type LegacyExportDocument = z.infer<typeof legacyExportDocumentSchema>
