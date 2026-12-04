import type { SetupStatus } from '../../../contract/setup'
import type { Clock } from '../../domain/clock'
import { formatLocalDateTime } from '../../domain/local-date-time'
import { toStatus, type SetupReader, type SeedState } from './status'

export interface SetupCompleter extends SetupReader {
  /** Records the minute the wizard was dealt with, replacing an earlier record. */
  complete(completedAt: string): void
}

/**
 * The wizard's last step (#504): record that it ran, stamped with the business clock the way every
 * other row this app writes is. A skip records it too — the default seed is a decision, not unfinished
 * work — which is why this takes no input.
 */
export function completeSetup(setup: SetupCompleter, clock: Clock, state: SeedState) {
  return (): SetupStatus => {
    setup.complete(formatLocalDateTime(clock.now()))

    return toStatus(setup.read().completedAt, state.holdsOnlySeed())
  }
}
