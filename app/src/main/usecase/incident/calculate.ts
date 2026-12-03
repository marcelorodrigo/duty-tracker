import type { RateCategory } from '../../../contract/compensation-rate'
import type { OvertimeEntries } from '../../../contract/overtime'
import { IncidentNotFoundError, IncidentDuringWorkingHoursError } from '../../domain/errors'
import { requirePositiveIncidentId } from '../../domain/incident'
import { formatLocalDate } from '../../domain/local-date'
import { parseLocalDateTime } from '../../domain/local-date-time'
import { formatLocalTime, localTime, parseLocalTime } from '../../domain/local-time'
import { HOURS_SCALE, RATE_PERCENTAGE_SCALE, formatDecimal } from '../../domain/money'
import {
  calculateOvertimeEntries,
  type AllowanceRateSlot,
  type OvertimeContext,
  type OvertimeEntry
} from '../../domain/overtime'
import { parseWorkingDays } from '../../domain/working-days'
import type { RateRow } from '../compensation-rate/response'
import type { PeriodHolidayReader } from '../on-call-period/get'
import type { HolidayRow } from '../on-call-period/response'
import type { ProfileRow } from '../profile/response'
import type { IncidentFinder } from './get'
import type { IncidentId } from './inputs'
import type { IncidentRow } from './response'

/**
 * `CalculateOvertimeEntriesUseCase` and its validator (#495): an incident's overtime segments, priced
 * by the allowance table. The rules live in `domain/overtime.ts`; this module is the reads, the two
 * refusals and the response mapping.
 *
 * The calculation worked without a profile in Java — `buildContext` fell back to a 09:00–17:00
 * Monday–Friday week — while the earnings calculation refused a missing profile. The port keeps both
 * behaviours, because a fixture captured each: `overtime-during-working-hours-is-refused` has a
 * profile, and `overtime-without-a-profile` has none and still prices an incident.
 */

/** Java's `DEFAULT_WORK_START`, `DEFAULT_WORK_END` and `DEFAULT_WORKING_DAYS`, verbatim. */
const DEFAULT_WORK_START = localTime(9, 0)
const DEFAULT_WORK_END = localTime(17, 0)
const DEFAULT_WORKING_DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY'
] as const

/** The one profile row the calculation reads; `store.profile` satisfies it. */
export interface OvertimeProfileReader {
  find(): ProfileRow | undefined
}

/** The compensation-rate table's category lookup; `store.rates` satisfies it. */
export interface CalculationRateReader {
  findByCategory(category: RateCategory): readonly RateRow[]
}

/**
 * Java's `loadContext(profile, periodId)`: the period-constant inputs — the profile's window and
 * working days, the period's holiday dates and the allowance table — read once so a batch caller can
 * calculate every incident of the period without repeating a query per incident.
 */
export function loadOvertimeContext(
  profile: ProfileRow | undefined,
  periodId: number,
  holidays: PeriodHolidayReader,
  rates: CalculationRateReader
): OvertimeContext {
  return buildOvertimeContext(profile, holidays.findByPeriodId(periodId), rates)
}

/**
 * Java's private `buildContext(profileOpt, holidayDates, allowanceRates)`: the same context from
 * holiday rows the caller already read, which is earnings' case — it reads them once for the standby
 * lines and hands the same rows over, rather than asking the store for them twice.
 *
 * The allowance table is read whole and narrowed to the incident's day type in the domain, unlike
 * Java's single-incident path which asked for one day type. It is one query either way, and it is the
 * same query {@link loadOvertimeContext} makes for a batch.
 */
export function buildOvertimeContext(
  profile: ProfileRow | undefined,
  holidayRows: readonly HolidayRow[],
  rates: CalculationRateReader
): OvertimeContext {
  const allowanceRates: AllowanceRateSlot[] = rates
    .findByCategory('OVERTIME_ALLOWANCE')
    .map((rate) => ({
      overtimeDayType: rate.overtimeDayType,
      timeFrom: rate.timeFrom,
      timeTo: rate.timeTo,
      percentage: rate.percentage
    }))

  return {
    workStart: profile === undefined ? DEFAULT_WORK_START : parseLocalTime(profile.workStartTime),
    workEnd: profile === undefined ? DEFAULT_WORK_END : parseLocalTime(profile.workEndTime),
    workingDays:
      profile === undefined ? DEFAULT_WORKING_DAYS : parseWorkingDays(profile.workingDays),
    holidayDates: new Set(holidayRows.map((holiday) => holiday.date)),
    allowanceRates
  }
}

/**
 * Java's `calculate(incident, context)`: one incident against a context already loaded for its
 * period. The domain refuses an incident wholly inside working hours, and that refusal is the
 * caller's to handle — earnings and the report skip it, the standalone operation answers with it.
 */
export function overtimeEntriesFor(
  incident: IncidentRow,
  context: OvertimeContext
): OvertimeEntry[] {
  return calculateOvertimeEntries(
    {
      start: parseLocalDateTime(incident.startDateTime),
      end: parseLocalDateTime(incident.endDateTime)
    },
    context
  )
}

/** One incident and the overtime segments it contributes, in the order the calculation emitted them. */
export interface IncidentOvertime {
  readonly incident: IncidentRow
  readonly entries: readonly OvertimeEntry[]
}

/**
 * The per-incident loop two use cases share — earnings and the report both walk a period's incidents
 * and drop the one that falls wholly inside working hours. The skip belongs with the calculation
 * that refuses it, so neither caller restates the catch; the incident itself is kept in the pair
 * because each caller still needs its id and name.
 */
export function incidentsWithOvertime(
  incidentRows: readonly IncidentRow[],
  context: OvertimeContext
): IncidentOvertime[] {
  const calculated: IncidentOvertime[] = []

  for (const incident of incidentRows) {
    try {
      calculated.push({ incident, entries: overtimeEntriesFor(incident, context) })
    } catch (error) {
      if (error instanceof IncidentDuringWorkingHoursError) {
        continue
      }

      throw error
    }
  }

  return calculated
}

/**
 * `OvertimeEntriesResponse`, field for field. Hours leave at scale 4 and the allowance percentage at
 * the rate column's scale, which is what the fixtures compare: `'2.0000'`, `'50.0000'`.
 */
export function toOvertimeEntriesResponse(
  incidentId: number,
  entries: readonly OvertimeEntry[]
): OvertimeEntries {
  return {
    incidentId,
    entries: entries.map((entry) => ({
      incidentId,
      overtimeHours: entry.overtimeHours === null ? null : formatDecimal(entry.overtimeHours, HOURS_SCALE),
      allowanceHours:
        entry.allowanceHours === null ? null : formatDecimal(entry.allowanceHours, HOURS_SCALE),
      allowancePercentage:
        entry.allowancePercentage === null
          ? null
          : formatDecimal(entry.allowancePercentage, RATE_PERCENTAGE_SCALE),
      date: formatLocalDate(entry.date),
      timeFrom: formatLocalTime(entry.timeFrom, { withSeconds: true }),
      timeTo: formatLocalTime(entry.timeTo, { withSeconds: true }),
      isAllowanceEntry: entry.isAllowanceEntry
    }))
  }
}

/**
 * `CalculateOvertimeEntriesUseCase.execute` and `CalculateOvertimeEntriesValidator`: the id has to be
 * positive before the row is looked for, a missing row is `INCIDENT_MISSING`, and then the
 * period-constant inputs are read for the incident's own period.
 */
export function calculateIncidentOvertime(
  incidents: IncidentFinder,
  profiles: OvertimeProfileReader,
  holidays: PeriodHolidayReader,
  rates: CalculationRateReader
) {
  return (input: IncidentId): OvertimeEntries => {
    requirePositiveIncidentId(input.id)

    const incident = incidents.findById(input.id)

    if (incident === undefined) {
      throw new IncidentNotFoundError(input.id)
    }

    const context = loadOvertimeContext(
      profiles.find(),
      incident.onCallPeriodId,
      holidays,
      rates
    )

    return toOvertimeEntriesResponse(incident.id, overtimeEntriesFor(incident, context))
  }
}
