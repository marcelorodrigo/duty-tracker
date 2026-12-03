import {
  LEGACY_EXPORT_FORMAT_VERSION,
  legacyExportSchema,
  type LegacyExport,
  type LegacyExportHoliday,
  type LegacyExportRate,
  type LegacyHolidayReview,
  type LegacyHolidayReviewReason
} from '../../contract/legacy-export'
import type { FieldIssue } from '../../contract/result'
import {
  InvalidLegacyExportError,
  UnknownLegacyExportFormatVersionError
} from './errors'
import { addDays, localDate, parseLocalDate, type LocalDate } from './local-date'
import { formatLocalTime, parseLocalTime } from './local-time'

/**
 * The legacy export document's rules, ported from what the Java database already guaranteed: one
 * envelope version, ids unique per table, a child row's period present in the same document, one
 * holiday per period and date (the column was unique), and one rate per slot (the unique index).
 *
 * Nothing here re-validates what the Java validators enforced on the way in — an incident's window,
 * a period's length, a holiday inside its period. Those rows were stored by the old app, and the
 * migration's promise is that they arrive unchanged: a holiday the suggester put outside its period
 * is kept and listed for review, not refused. The one addition is the rate slot's minute precision,
 * which this app's rate table cannot represent otherwise.
 */
export function parseLegacyExportDocument(document: string): LegacyExport {
  if (document.trim() === '') {
    throw new InvalidLegacyExportError('The file is empty. Choose the export file the Docker version wrote.')
  }

  let value: unknown

  try {
    value = JSON.parse(document)
  } catch (error) {
    throw new InvalidLegacyExportError(
      'This is not a Duty Tracker export: the file is not valid JSON. Export it again from java-1.0.0 and do not edit it.',
      undefined,
      error
    )
  }

  if (!isRecord(value)) {
    throw new InvalidLegacyExportError(
      'This is not a Duty Tracker export: the document is not a JSON object.'
    )
  }

  const version = value.formatVersion

  if (version === undefined) {
    throw new InvalidLegacyExportError(
      'This is not a Duty Tracker export: it does not carry a formatVersion.'
    )
  }

  if (version !== LEGACY_EXPORT_FORMAT_VERSION) {
    throw new UnknownLegacyExportFormatVersionError(version)
  }

  const parsed = legacyExportSchema.safeParse(value)

  if (!parsed.success) {
    throw new InvalidLegacyExportError(
      'This is not a valid Duty Tracker export: the document does not have the shape the importer reads. Export it again from java-1.0.0 and do not edit it.',
      parsed.error.issues.map((issue) => ({
        field: issue.path.map(String).join('.'),
        message: issue.message
      }))
    )
  }

  assertTables(parsed.data)

  return parsed.data
}

/**
 * The holidays the removed jollyday suggester should not have proposed under this CAO: Good Friday
 * (which the CAO does not have) and Liberation Day in a year that is not a multiple of five. The rows
 * are already imported; this list is for review, so the user can decide, not an error.
 */
export function holidaysForReview(
  holidays: readonly Pick<LegacyExportHoliday, 'onCallPeriodId' | 'date' | 'name'>[]
): LegacyHolidayReview[] {
  return holidays.flatMap((holiday) => {
    const date = parseLocalDate(holiday.date)
    const reason = reviewReason(date)

    return reason === undefined
      ? []
      : [{ onCallPeriodId: holiday.onCallPeriodId, date: holiday.date, name: holiday.name, reason }]
  })
}

/**
 * Easter Sunday in the proleptic Gregorian calendar (the anonymous Gregorian algorithm), from which
 * Good Friday is two days back. It is the only calculation the review list needs, and it is exact for
 * every year the app can store.
 */
export function easterSunday(year: number): LocalDate {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1

  return localDate(year, month, day)
}

export function goodFriday(year: number): LocalDate {
  return addDays(easterSunday(year), -2)
}

/** The CAO's Liberation Day: 5 April, but a holiday only in years that are a multiple of five. */
export function isLiberationDay(date: LocalDate): boolean {
  return date.month === 4 && date.day === 5 && date.year % 5 !== 0
}

function reviewReason(date: LocalDate): LegacyHolidayReviewReason | undefined {
  const friday = goodFriday(date.year)

  if (friday.month === date.month && friday.day === date.day) {
    return 'GOOD_FRIDAY'
  }

  return isLiberationDay(date) ? 'LIBERATION_DAY' : undefined
}

/**
 * The uniqueness and reference rules the Postgres schema enforced, checked together so one refusal
 * lists every row that has to change. A duplicate would otherwise surface as a SQLite constraint
 * error after the transaction had already begun, which the boundary can only answer as `INTERNAL`.
 */
function assertTables(document: LegacyExport): void {
  const issues: FieldIssue[] = [
    ...duplicateIds(document.compensationRates, 'compensationRates'),
    ...duplicateIds(document.onCallPeriods, 'onCallPeriods'),
    ...duplicateIds(document.holidays, 'holidays'),
    ...duplicateIds(document.incidents, 'incidents'),
    ...danglingReferences(document.onCallPeriods, document.holidays, 'holidays'),
    ...danglingReferences(document.onCallPeriods, document.incidents, 'incidents'),
    ...repeatedHolidayDates(document.holidays),
    ...rateSlotIssues(document.compensationRates)
  ]

  if (issues.length > 0) {
    throw new InvalidLegacyExportError(
      'This is not a valid Duty Tracker export: its tables do not fit together. Export it again from java-1.0.0 and do not edit it.',
      issues
    )
  }
}

function duplicateIds(
  rows: readonly { readonly id: number }[],
  table: string
): FieldIssue[] {
  const seen = new Set<number>()

  return rows.flatMap((row, index) => {
    if (seen.has(row.id)) {
      return [{ field: `${table}.${index}.id`, message: `Two rows share the id ${row.id}` }]
    }

    seen.add(row.id)

    return []
  })
}

function danglingReferences(
  periods: readonly { readonly id: number }[],
  children: readonly { readonly onCallPeriodId: number }[],
  table: string
): FieldIssue[] {
  const periodIds = new Set(periods.map((period) => period.id))

  return children.flatMap((child, index) =>
    periodIds.has(child.onCallPeriodId)
      ? []
      : [
          {
            field: `${table}.${index}.onCallPeriodId`,
            message: `No on-call period with the id ${child.onCallPeriodId} in this document`
          }
        ]
  )
}

function repeatedHolidayDates(holidays: readonly LegacyExportHoliday[]): FieldIssue[] {
  const seen = new Set<string>()

  return holidays.flatMap((holiday, index) => {
    const key = `${holiday.onCallPeriodId}|${holiday.date}`

    if (seen.has(key)) {
      return [
        {
          field: `holidays.${index}.date`,
          message: `Holiday ${holiday.date} is already registered for on-call period ${holiday.onCallPeriodId}`
        }
      ]
    }

    seen.add(key)

    return []
  })
}

/**
 * The rate table's unique index compares slot times as values (`'18:00'` and `'18:00:00'` are one
 * slot), and a slot is edited in whole minutes — `compensationRateSchema` answers `HH:mm`, so a
 * stored second would be a row the rate screen cannot show.
 */
function rateSlotIssues(rates: readonly LegacyExportRate[]): FieldIssue[] {
  const seen = new Set<string>()
  const issues: FieldIssue[] = []

  rates.forEach((rate, index) => {
    for (const field of ['timeFrom', 'timeTo'] as const) {
      const value = rate[field]

      if (value === null) {
        continue
      }

      const time = parseLocalTime(value)

      if (time.second !== 0 || time.fraction !== '') {
        issues.push({
          field: `compensationRates.${index}.${field}`,
          message: `Rate slot ${value} is not a whole minute, which this app's rate table cannot hold`
        })
      }
    }

    const key = [
      rate.rateCategory,
      rate.overtimeDayType ?? '',
      slotKey(rate.timeFrom),
      slotKey(rate.timeTo)
    ].join('|')

    if (seen.has(key)) {
      issues.push({
        field: `compensationRates.${index}.id`,
        message: `Rate ${rate.id} repeats a slot another row already has`
      })
    }

    seen.add(key)
  })

  return issues
}

function slotKey(value: string | null): string {
  return value === null ? '' : formatLocalTime(parseLocalTime(value), { withSeconds: true })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
