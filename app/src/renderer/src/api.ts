import type { DutyTrackerBridge } from '../../contract/bridge'

export type { EngineerProfile } from '../../contract/profile'
export type { Failure, Result, Success } from '../../contract/result'

/**
 * The renderer's only door to the main process: the preload bridge, typed by the shared contract.
 * Read through a function rather than captured once, so a test can install a stub bridge before
 * the first call.
 */
export function api(): DutyTrackerBridge {
  return window.dutyTracker
}
