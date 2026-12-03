import type { OnCallPeriodReport } from '../../../contract/report'
import { formatApiTimestamp } from '../../domain/api-timestamp'
import {
  IncidentDuringWorkingHoursError,
  OnCallPeriodNotFoundError,
  ProfileNotFoundError
} from '../../domain/errors'
import { groupOvertimeLines, type ReportOvertimeSegment } from '../../domain/grouped-overtime'
import { formatLocalDate } from '../../domain/local-date'
import { HOURS_SCALE, RATE_PERCENTAGE_SCALE, formatDecimal } from '../../domain/money'
import type { OvertimeContext } from '../../domain/overtime'
import {
  buildOvertimeContext,
  overtimeEntriesFor,
  type CalculationRateReader
} from '../incident/calculate'
import type { IncidentRow } from '../incident/response'
import { standbyEntriesFor, toDayEntryResponse, type CalculationProfileReader } from './day-entries'
import type { CalculationIncidentReader } from './earnings'
import type { PeriodFinder, PeriodHolidayReader } from './get'
import type { PeriodId } from './inputs'
import { toHolidayResponse } from './response'

/**
 * `GenerateOnCallPeriodReportUseCase` (#496): the MyHR report for one period. It is the day entries
 * (#494) and the overtime calculation (#495) in one body, with the overtime segments grouped the way
 * `GroupOvertimeLinesUseCase` grouped them (`domain/grouped-overtime.ts`).
 *
 * The report is read-only and composes the two calculations rather than restating them: the standby
 * lines are `standbyEntriesFor`, the overtime comes from `overtimeEntriesFor` against one context
 * loaded for the period. Two behaviours a reader has to know:
 *
 * - **A missing profile is `PROFILE_MISSING`, before any incident is read.** Java calculated the day
 *   entries first, and that calculation refused a profile-less store; the report inherits the
 *   refusal even for a period with no incidents.
 * - **An incident wholly inside working hours is absent**, not a line of zero hours. The overtime
 *   calculation throws, exactly as earnings' loop swallowed it, and the report keeps the other
 *   incidents.
 *
 * An empty period — no incidents, no holidays — is a valid report with zero incidents and no
 * overtime lines; only its standby lines remain, because those come from the period's dates alone.
 */
export function generatePeriodReport(
  periods: PeriodFinder,
  holidays: PeriodHolidayReader,
  profiles: CalculationProfileReader,
  incidents: CalculationIncidentReader,
  rates: CalculationRateReader
) {
  return (input: PeriodId): OnCallPeriodReport => {
    const period = periods.findById(input.id)

    if (period === undefined) {
      throw new OnCallPeriodNotFoundError(input.id)
    }

    const profile = profiles.find()

    if (profile === undefined) {
      throw new ProfileNotFoundError('EngineerProfile not found')
    }

    // One read of the holiday rows serves three answers: the standby calculation, the overtime
    // context and the report's own holiday list. Java read them once per caller too, and the rows
    // are the same either way.
    const holidayRows = holidays.findByPeriodId(period.id)
    const incidentRows = incidents.findByPeriodId(period.id)
    const context = buildOvertimeContext(profile, holidayRows, rates)

    return {
      periodId: period.id,
      periodStart: formatApiTimestamp(period.startDateTime),
      periodEnd: formatApiTimestamp(period.endDateTime),
      incidentCount: incidentRows.length,
      incidentIds: incidentRows.map((incident) => incident.id),
      holidays: holidayRows.map(toHolidayResponse),
      standbyLines: standbyEntriesFor(period, profile, holidayRows).map(toDayEntryResponse),
      overtimeLines: groupOvertimeLines(reportSegments(incidentRows, context)).map((line) => ({
        date: formatLocalDate(line.date),
        isAllowanceEntry: line.isAllowanceEntry,
        allowancePercentage:
          line.allowancePercentage === null
            ? null
            : formatDecimal(line.allowancePercentage, RATE_PERCENTAGE_SCALE),
        hours: formatDecimal(line.hours, HOURS_SCALE),
        incidentIds: [...line.incidentIds]
      }))
    }
  }
}

/**
 * Java's incident loop: every incident's segments tagged with the incident that produced them, with
 * the working-hours refusal skipped. The context is built once, so the loop is arithmetic only.
 */
function reportSegments(
  incidentRows: readonly IncidentRow[],
  context: OvertimeContext
): ReportOvertimeSegment[] {
  const segments: ReportOvertimeSegment[] = []

  for (const incident of incidentRows) {
    try {
      for (const entry of overtimeEntriesFor(incident, context)) {
        segments.push({ incidentId: incident.id, entry })
      }
    } catch (error) {
      if (error instanceof IncidentDuringWorkingHoursError) {
        continue
      }

      throw error
    }
  }

  return segments
}
