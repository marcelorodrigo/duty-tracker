import type { CalendarFeedPreview } from '../../../src/contract/calendar-feed'
import type { CompensationRate, CompensationRateList } from '../../../src/contract/compensation-rate'
import type { Earnings } from '../../../src/contract/earnings'
import type {
  Incident,
  IncidentEdit,
  IncidentList,
  IncidentLogInput
} from '../../../src/contract/incident'
import type { Holiday, OnCallPeriod, OnCallPeriodList } from '../../../src/contract/on-call-period'
import type { OnCallPeriodReport } from '../../../src/contract/report'
import { SEEDED_PROFILE } from '../../fixtures/profile'

export { SEEDED_PROFILE }

export const PROFILE = SEEDED_PROFILE

export const HOLIDAYS: Holiday[] = [
  { date: '2026-01-06', name: 'Epiphany' },
  { date: '2026-01-07', name: 'Company day' }
]

export const PERIOD: OnCallPeriod = {
  id: 1,
  startDateTime: '2026-01-05T14:00:00',
  endDateTime: '2026-01-12T14:00:00',
  holidays: HOLIDAYS,
  createdAt: '2026-01-01T10:00:00'
}

export const PERIOD_PAGE: OnCallPeriodList = {
  content: [PERIOD],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1
}

export const INCIDENT: Incident = {
  id: 7,
  onCallPeriodId: PERIOD.id,
  name: 'Disk full',
  startDateTime: '2026-01-07T02:00:00',
  endDateTime: '2026-01-07T04:00:00',
  createdAt: '2026-01-07T04:05:00'
}

export const INCIDENT_PAGE: IncidentList = {
  content: [INCIDENT],
  page: 0,
  size: 20,
  totalElements: 1,
  totalPages: 1
}

export const INCIDENT_LOG: IncidentLogInput = {
  onCallPeriodId: PERIOD.id,
  name: 'Disk full',
  startDateTime: '2026-01-07T02:00',
  endDateTime: '2026-01-07T04:00'
}

export const INCIDENT_EDIT: IncidentEdit = {
  id: INCIDENT.id,
  name: 'Disk almost full',
  startDateTime: '2026-01-07T02:00',
  endDateTime: '2026-01-07T04:00'
}

export const RATES: CompensationRate[] = [
  {
    id: 11,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: 'WEEKDAY',
    label: 'Weekday 50%',
    timeFrom: '18:00',
    timeTo: '20:00',
    percentage: '50.0000'
  },
  {
    id: 12,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: 'SATURDAY',
    label: 'Saturday 50%',
    timeFrom: '18:00',
    timeTo: '20:00',
    percentage: '50.0000'
  },
  {
    id: 13,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: 'SUNDAY_HOLIDAY',
    label: 'Sunday 50%',
    timeFrom: '18:00',
    timeTo: '20:00',
    percentage: '50.0000'
  },
  {
    id: 14,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: 'WEEKDAY',
    label: 'Weekday 35%',
    timeFrom: '20:00',
    timeTo: '22:00',
    percentage: '35.0000'
  },
  {
    id: 16,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: 'SATURDAY',
    label: 'Saturday 35%',
    timeFrom: '20:00',
    timeTo: '22:00',
    percentage: '35.0000'
  },
  {
    id: 17,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: 'SUNDAY_HOLIDAY',
    label: 'Sunday 35%',
    timeFrom: '20:00',
    timeTo: '22:00',
    percentage: '35.0000'
  },
  {
    id: 1,
    rateCategory: 'OVERTIME_BASE',
    overtimeDayType: null,
    label: 'Overtime base',
    timeFrom: null,
    timeTo: null,
    percentage: '100.0000'
  },
  {
    id: 2,
    rateCategory: 'ONCALL_WEEKDAY_SATURDAY',
    overtimeDayType: null,
    label: 'On-call weekday',
    timeFrom: null,
    timeTo: null,
    percentage: '0.06700'
  },
  {
    id: 15,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType: null,
    label: 'Incomplete slot',
    timeFrom: '22:00',
    timeTo: '23:00',
    percentage: '10.0000'
  }
]

export const RATE_PAGE: CompensationRateList = {
  content: RATES,
  page: 0,
  size: 100,
  totalElements: RATES.length,
  totalPages: 1
}

export const EARNINGS: Earnings = {
  periodId: PERIOD.id,
  periodStart: PERIOD.startDateTime,
  periodEnd: PERIOD.endDateTime,
  standbyLines: [
    {
      date: '2026-01-05',
      dayLabel: 'Monday',
      compensationLabel: 'On-call Monday–Saturday',
      hours: '7.0000',
      amount: '15.68',
      capped: false
    }
  ],
  incidentLines: [
    {
      incidentId: INCIDENT.id,
      incidentName: INCIDENT.name,
      hoursSummary: '2h overtime',
      subtotal: '20.00'
    }
  ],
  grandTotal: '35.68'
}

export const REPORT: OnCallPeriodReport = {
  periodId: PERIOD.id,
  periodStart: PERIOD.startDateTime,
  periodEnd: PERIOD.endDateTime,
  incidentCount: 1,
  incidentIds: [INCIDENT.id],
  holidays: HOLIDAYS,
  standbyLines: [
    {
      date: '2026-01-05',
      dayLabel: 'Monday',
      hours: '7.0000',
      rateType: 'WEEKDAY_SATURDAY',
      capped: false
    }
  ],
  overtimeLines: [
    {
      date: '2026-01-07',
      isAllowanceEntry: false,
      allowancePercentage: null,
      hours: '2.0000',
      incidentIds: [INCIDENT.id]
    }
  ]
}

export const CALENDAR_FEED: CalendarFeedPreview = {
  upcoming: [
    {
      startDateTime: '2026-02-02T14:00:00',
      endDateTime: '2026-02-09T14:00:00',
      summary: 'Primary on-call'
    }
  ],
  past: []
}
