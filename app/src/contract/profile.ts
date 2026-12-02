import { z } from 'zod'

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

// Every value is TEXT in the store, so each schema checks the format the columns promise. None of
// these parse anything: turning '1.00' into money is the domain's job (#488).
const decimal = z.string().regex(/^\d+\.\d+$/, 'Expected an exact decimal, such as 1.00')
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/, 'Expected HH:MM:SS')
const timestamp = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Expected a wall-clock YYYY-MM-DDTHH:MM')

export const engineerProfileSchema = z.object({
  id: z.int(),
  workingDays: z.array(z.enum(DAYS_OF_WEEK)),
  workStartTime: time,
  workEndTime: time,
  hourlyRate: decimal,
  standbyWeekdaySaturdayPercentage: decimal,
  standbyWeekdaySundayHolidayPercentage: decimal,
  calendarFeedUrl: z.string().nullable(),
  /** Europe/Amsterdam wall-clock, written by the business clock. */
  createdAt: timestamp
})

export type EngineerProfile = z.infer<typeof engineerProfileSchema>
