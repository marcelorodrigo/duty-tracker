import type { EngineerProfile } from '../../src/contract/profile'

/**
 * The seeded engineer profile, hand-copied from `002-seed.sql` rather than read back through the
 * code it tests. One copy, shared by the main and renderer suites: a seed change that leaves any of
 * them behind should fail every one of them.
 */
export const SEEDED_PROFILE: EngineerProfile = {
  id: 1,
  workingDays: ['FRIDAY', 'MONDAY', 'THURSDAY', 'TUESDAY', 'WEDNESDAY'],
  workStartTime: '09:00:00',
  workEndTime: '17:00:00',
  hourlyRate: '1.00',
  standbyWeekdaySaturdayPercentage: '0.06700',
  standbyWeekdaySundayHolidayPercentage: '0.08400',
  calendarFeedUrl: null,
  createdAt: '1970-01-01T00:00'
}
