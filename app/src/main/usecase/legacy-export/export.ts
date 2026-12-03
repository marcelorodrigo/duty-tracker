import type { Clock } from '../../domain/clock'
import {
  LEGACY_EXPORT_FORMAT_VERSION,
  type LegacyExport,
  type LegacyExportDocument
} from '../../../contract/legacy-export'
import { formatLocalDateTime, parseLocalDateTime, type LocalDateTime } from '../../domain/local-date-time'
import { formatLocalTime, parseLocalTime } from '../../domain/local-time'
import { calendarOrder, parseWorkingDays } from '../../domain/working-days'
import type { LegacyStateRows } from './rows'

export interface LegacyStateReader {
  /** Every row of all five tables, in id order — the order the export writes them in. */
  read(): LegacyStateRows
}

/**
 * `ExportDataUseCase` (#498's other half): the whole state as the legacy export document, so the
 * desktop app can hand its history to a future version — and so the import has something to prove
 * itself against. The Java release wrote this shape; the port writes it byte for byte or the
 * round-trip fixtures fail.
 *
 * Two things make the bytes predictable. The rows are sorted by id here rather than trusting the
 * read's order, because Java's `findAll` emitted insertion order and the committed fixture records
 * it. And the document is serialised by hand (`JSON.stringify` on an object built in the mapper's
 * field order), never by a pretty-printer: the fixture has no whitespace and no trailing newline, and
 * `exportedAt` is the only value that changes between two exports in the same minute.
 */
export function exportLegacyExport(state: LegacyStateReader, clock: Clock) {
  return (): LegacyExportDocument => ({
    document: JSON.stringify(documentOf(state.read(), clock.now()))
  })
}

function documentOf(state: LegacyStateRows, now: LocalDateTime): LegacyExport {
  return {
    formatVersion: LEGACY_EXPORT_FORMAT_VERSION,
    exportedAt: formatLocalDateTime(now),
    profile:
      state.profile === null
        ? null
        : {
            id: state.profile.id,
            workingDays: calendarOrder(parseWorkingDays(state.profile.workingDays)),
            workStartTime: exportedTime(state.profile.workStartTime),
            workEndTime: exportedTime(state.profile.workEndTime),
            hourlyRate: state.profile.hourlyRate,
            standbyWeekdaySaturdayPercentage: state.profile.standbyWeekdaySaturdayPct,
            standbyWeekdaySundayHolidayPercentage: state.profile.standbySundayHolidayPct,
            calendarFeedUrl: state.profile.calendarFeedUrl,
            createdAt: exportedTimestamp(state.profile.createdAt)
          },
    compensationRates: byId(state.compensationRates).map((rate) => ({
      id: rate.id,
      rateCategory: rate.rateCategory,
      overtimeDayType: rate.overtimeDayType,
      label: rate.label,
      timeFrom: rate.timeFrom === null ? null : exportedTime(rate.timeFrom),
      timeTo: rate.timeTo === null ? null : exportedTime(rate.timeTo),
      percentage: rate.percentage
    })),
    onCallPeriods: byId(state.onCallPeriods).map((period) => ({
      id: period.id,
      startDateTime: exportedTimestamp(period.startDateTime),
      endDateTime: exportedTimestamp(period.endDateTime),
      createdAt: exportedTimestamp(period.createdAt)
    })),
    holidays: byId(state.holidays).map((holiday) => ({
      id: holiday.id,
      onCallPeriodId: holiday.onCallPeriodId,
      date: holiday.date,
      name: holiday.name
    })),
    incidents: byId(state.incidents).map((incident) => ({
      id: incident.id,
      onCallPeriodId: incident.onCallPeriodId,
      name: incident.name,
      startDateTime: exportedTimestamp(incident.startDateTime),
      endDateTime: exportedTimestamp(incident.endDateTime),
      createdAt: exportedTimestamp(incident.createdAt)
    }))
  }
}

function byId<Row extends { readonly id: number }>(rows: readonly Row[]): Row[] {
  return [...rows].sort((left, right) => left.id - right.id)
}

/**
 * `ExportResponseMapper.dateTime`: the minute form when the stored value has no sub-minute part, the
 * ISO form with seconds and a fraction when it does. `formatLocalDateTime` is exactly that rule, so
 * an imported `2026-12-01T15:36:37.527185` leaves the way it arrived.
 */
function exportedTimestamp(stored: string): string {
  return formatLocalDateTime(parseLocalDateTime(stored))
}

/** `ExportResponseMapper.time`: `'09:00'`, or the ISO form when the stored value has seconds. */
function exportedTime(stored: string): string {
  return formatLocalTime(parseLocalTime(stored))
}
