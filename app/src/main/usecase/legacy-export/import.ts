import type {
  LegacyImportInput,
  LegacyImportResult,
  LegacyExport,
  LegacyExportRate
} from '../../../contract/legacy-export'
import { LegacyImportStoreNotEmptyError } from '../../domain/errors'
import { holidaysForReview, parseLegacyExportDocument } from '../../domain/legacy-export'
import { formatLocalDateTime, parseLocalDateTime } from '../../domain/local-date-time'
import { formatLocalTime, parseLocalTime } from '../../domain/local-time'
import { storeWorkingDays } from '../../domain/working-days'
import type { LegacyStateRows } from './rows'

export interface LegacyImportTarget {
  /** False when the store holds more than the migrations' seed; the import then refuses. */
  holdsOnlySeed(): boolean

  /** Empties the five tables and writes `state` in one transaction. */
  replaceAll(state: LegacyStateRows): void
}

/**
 * The Java app's missing half (#498): the legacy export document, validated whole, written
 * all-or-nothing, ids and timestamps preserved.
 *
 * The order is the point. The file is parsed and every table is checked before the store is touched,
 * so a corrupt document is refused with a field path and no write. The store must then hold only the
 * seed, because an import keeps the ids it was given and cannot merge two histories. Only then does
 * the single transaction open; a failure inside it rolls everything back, so a half import is not a
 * state this app can be in.
 *
 * Nothing the Java validators decided on the way in is re-decided here: a short period, an incident
 * whose window leaves its period, a holiday the suggester put outside its period are rows the Docker
 * version stored, and the user's history arrives as it was. The holidays that deserve a second look
 * are reported by `holidaysForReview`, not rewritten.
 */
export function importLegacyExport(target: LegacyImportTarget) {
  return ({ document }: LegacyImportInput): LegacyImportResult => {
    const parsed = parseLegacyExportDocument(document)

    if (!target.holdsOnlySeed()) {
      throw new LegacyImportStoreNotEmptyError()
    }

    target.replaceAll(toStateRows(parsed))

    return {
      exportedAt: parsed.exportedAt,
      counts: {
        profile: parsed.profile === null ? 0 : 1,
        compensationRates: parsed.compensationRates.length,
        onCallPeriods: parsed.onCallPeriods.length,
        holidays: parsed.holidays.length,
        incidents: parsed.incidents.length
      },
      holidaysForReview: holidaysForReview(parsed.holidays)
    }
  }
}

/**
 * The document in the strings the columns keep. The export's times are the minute form (`'09:00'`)
 * and the columns are `'HH:MM:SS'`, so they are normalised rather than left for the rate screen to
 * drop; timestamps keep their sub-minute part, which is why an imported `createdAt` survives a
 * re-export unchanged. Working days come back as the column's alphabetical CSV, and every decimal
 * stays at the scale the document carried.
 */
function toStateRows(document: LegacyExport): LegacyStateRows {
  return {
    profile:
      document.profile === null
        ? null
        : {
            id: document.profile.id,
            workingDays: storeWorkingDays(document.profile.workingDays),
            workStartTime: storedTime(document.profile.workStartTime),
            workEndTime: storedTime(document.profile.workEndTime),
            hourlyRate: document.profile.hourlyRate,
            standbyWeekdaySaturdayPct: document.profile.standbyWeekdaySaturdayPercentage,
            standbySundayHolidayPct: document.profile.standbyWeekdaySundayHolidayPercentage,
            calendarFeedUrl: document.profile.calendarFeedUrl,
            createdAt: storedTimestamp(document.profile.createdAt)
          },
    compensationRates: document.compensationRates.map((rate) => ({
      id: rate.id,
      rateCategory: rate.rateCategory,
      overtimeDayType: rate.overtimeDayType,
      label: rate.label,
      timeFrom: slotOf(rate, 'timeFrom'),
      timeTo: slotOf(rate, 'timeTo'),
      percentage: rate.percentage
    })),
    onCallPeriods: document.onCallPeriods.map((period) => ({
      id: period.id,
      startDateTime: storedTimestamp(period.startDateTime),
      endDateTime: storedTimestamp(period.endDateTime),
      createdAt: storedTimestamp(period.createdAt)
    })),
    holidays: document.holidays.map((holiday) => ({
      id: holiday.id,
      onCallPeriodId: holiday.onCallPeriodId,
      date: holiday.date,
      name: holiday.name
    })),
    incidents: document.incidents.map((incident) => ({
      id: incident.id,
      onCallPeriodId: incident.onCallPeriodId,
      name: incident.name,
      startDateTime: storedTimestamp(incident.startDateTime),
      endDateTime: storedTimestamp(incident.endDateTime),
      createdAt: storedTimestamp(incident.createdAt)
    }))
  }
}

function slotOf(rate: LegacyExportRate, field: 'timeFrom' | 'timeTo'): string | null {
  const value = rate[field]

  return value === null ? null : storedTime(value)
}

function storedTime(value: string): string {
  return formatLocalTime(parseLocalTime(value), { withSeconds: true })
}

function storedTimestamp(value: string): string {
  return formatLocalDateTime(parseLocalDateTime(value))
}
