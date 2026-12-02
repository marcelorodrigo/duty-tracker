import type { OperationHandlers } from '.'
import type { Store } from '../store'
import { createGetProfile } from '../usecase/get-profile'

/**
 * The operations this build answers, each wired to the use case that implements it. `OperationHandlers`
 * makes the compiler reject a missing operation, and the registry only ever listens on the contract's
 * channel names.
 */
export function createHandlers(store: Store): OperationHandlers {
  return {
    'profile:get': createGetProfile(store.profile)
  }
}
