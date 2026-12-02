import { vi } from 'vitest'
import type { DutyTrackerBridge } from '../../../src/contract/bridge'
import type { EngineerProfile } from '../../../src/contract/profile'
import type { Result } from '../../../src/contract/result'

export { SEEDED_PROFILE } from '../../fixtures/profile'

/**
 * Installs a stub for the preload bridge. The shape is the contract's, so a page that reaches for
 * an operation the bridge does not expose fails to typecheck here as well as in the app. What the
 * real bridge does with those calls is covered by `test/main/preload/bridge.test.ts`.
 */
export function installBridge(answer: () => Promise<Result<EngineerProfile>>): void {
  const bridge: DutyTrackerBridge = { profile: { get: answer } }

  vi.stubGlobal('dutyTracker', bridge)
}
