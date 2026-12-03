import { vi } from 'vitest'
import type { OperationName } from '../../../src/contract/operations'
import type { EngineerProfile } from '../../../src/contract/profile'
import type { Result } from '../../../src/contract/result'
import { createBridge } from '../../../src/preload/bridge'

export { SEEDED_PROFILE } from '../../fixtures/profile'

/**
 * Installs a stub for the preload bridge, built by the real `createBridge` so its shape is the
 * contract's: a page that reaches for an operation the bridge does not expose fails to typecheck
 * here as well as in the app. The renderer tests answer `profile:get` and nothing else — every other
 * operation rejects, which is what a page calling one before its screen exists should see.
 */
export function installBridge(answer: () => Promise<Result<EngineerProfile>>): void {
  const bridge = createBridge((channel: OperationName) =>
    channel === 'profile:get'
      ? answer()
      : Promise.reject(new Error(`the renderer stub does not answer ${channel}`))
  )

  vi.stubGlobal('dutyTracker', bridge)
}

/**
 * Installs a stub that answers any operation by name, for a page that drives several of them (the
 * debug route, and the screens that replace it). The bridge is still the real one, so a channel the
 * contract does not declare has no method to call.
 */
export function installOperationsBridge(
  answer: (channel: OperationName, payload: unknown) => Promise<Result<unknown>>
): void {
  vi.stubGlobal(
    'dutyTracker',
    createBridge((channel, payload) => answer(channel, payload))
  )
}
