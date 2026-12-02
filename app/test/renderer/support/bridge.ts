import { vi } from 'vitest'
import type { DutyTrackerBridge } from '../../../src/contract/bridge'
import type { EngineerProfile } from '../../../src/contract/profile'
import type { Result } from '../../../src/contract/result'

/** The seeded profile as `profile:get` returns it: working days sorted, values at stored scale. */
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

/**
 * Installs a stub for the preload bridge. The shape is the contract's, so a page that reaches for
 * an operation the bridge does not expose fails to typecheck here as well as in the app.
 */
export function installBridge(answer: () => Promise<Result<EngineerProfile>>): void {
  const bridge: DutyTrackerBridge = { profile: { get: answer } }

  vi.stubGlobal('dutyTracker', bridge)
}
