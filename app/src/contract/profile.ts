import { z } from 'zod'
import { decimalString, timeOfDay, wallClockTimestamp } from './values'

/** The `DayOfWeek` names, the same strings the Java enum serialised and the store column holds. */
export const DAYS_OF_WEEK = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY'
] as const

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number]

// Every value is TEXT in the store, so each schema checks the format the columns promise
// (`contract/values.ts`). None of these parse anything: turning '1.00' into money is the domain's job
// (#488).
export const engineerProfileSchema = z.object({
  id: z.int(),
  workingDays: z.array(z.enum(DAYS_OF_WEEK)),
  workStartTime: timeOfDay,
  workEndTime: timeOfDay,
  hourlyRate: decimalString,
  standbyWeekdaySaturdayPercentage: decimalString,
  standbyWeekdaySundayHolidayPercentage: decimalString,
  calendarFeedUrl: z.string().nullable(),
  /** `'YYYY-MM-DDTHH:MM'`, Europe/Amsterdam wall-clock. */
  createdAt: wallClockTimestamp
})

export type EngineerProfile = z.infer<typeof engineerProfileSchema>
