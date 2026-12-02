/**
 * The shapes the five tables hand back and take in. Dates, times, timestamps and money stay the
 * strings the database stores: turning '0.06700' into money for a calculation is the domain's job
 * (`domain/money.ts`), and turning '2026-04-27T09:00' into a wall-clock value is the same job
 * (`domain/local-date-time.ts`). A repository that parsed them here would give the domain two ways
 * to interpret the same column.
 */

/** `compensation_rate.rate_category`, mirroring the Java enum and the column's CHECK constraint. */
export type RateCategory =
  | 'ONCALL_WEEKDAY_SATURDAY'
  | 'ONCALL_SUNDAY_HOLIDAY'
  | 'OVERTIME_BASE'
  | 'OVERTIME_ALLOWANCE'

/** `compensation_rate.overtime_day_type`. NULL on the three base rates, set on every allowance row. */
export type OvertimeDayType = 'WEEKDAY' | 'SATURDAY' | 'SUNDAY_HOLIDAY'

export interface EngineerProfileRecord {
  readonly id: number
  /** Comma-separated, sorted `DayOfWeek` names: `FRIDAY,MONDAY,THURSDAY,TUESDAY,WEDNESDAY`. */
  readonly workingDays: string
  /** `'HH:MM:SS'`, Europe/Amsterdam wall-clock. */
  readonly workStartTime: string
  readonly workEndTime: string
  /** Exact decimal at its stored scale: `'1.00'`. */
  readonly hourlyRate: string
  readonly standbyWeekdaySaturdayPct: string
  readonly standbySundayHolidayPct: string
  readonly calendarFeedUrl: string | null
  /** `'YYYY-MM-DDTHH:MM'`, Europe/Amsterdam wall-clock. */
  readonly createdAt: string
}

/** Everything an update may write; `createdAt` is the row's own history, not an editable value. */
export type EngineerProfileValues = Omit<EngineerProfileRecord, 'id' | 'createdAt'>

/** Everything a create writes; the id is the database's, the creation time the business clock's. */
export type EngineerProfileInsert = Omit<EngineerProfileRecord, 'id'>

export interface CompensationRateRecord {
  readonly id: number
  readonly rateCategory: RateCategory
  readonly overtimeDayType: OvertimeDayType | null
  readonly label: string
  /** `'HH:MM:SS'`, or null for a rate that covers the whole day. */
  readonly timeFrom: string | null
  readonly timeTo: string | null
  /** Exact decimal at its stored scale: `'0.0000'` … `'100.0000'`. */
  readonly percentage: string
}

export interface OnCallPeriodRecord {
  readonly id: number
  /** `'YYYY-MM-DDTHH:MM'`, Europe/Amsterdam wall-clock. */
  readonly startDateTime: string
  readonly endDateTime: string
  readonly createdAt: string
}

export type OnCallPeriodValues = Omit<OnCallPeriodRecord, 'id'>

export interface HolidayRecord {
  readonly id: number
  readonly onCallPeriodId: number
  /** `'YYYY-MM-DD'`. */
  readonly date: string
  readonly name: string
}

export type HolidayValues = Omit<HolidayRecord, 'id'>

export interface IncidentRecord {
  readonly id: number
  readonly onCallPeriodId: number
  readonly name: string
  /** `'YYYY-MM-DDTHH:MM'`, Europe/Amsterdam wall-clock. */
  readonly startDateTime: string
  readonly endDateTime: string
  readonly createdAt: string
}

/** Everything an update may write; `createdAt` and the period a row belongs to stay put. */
export type IncidentValues = Pick<IncidentRecord, 'name' | 'startDateTime' | 'endDateTime'>
