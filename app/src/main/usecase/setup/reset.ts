import type { SetupStatus } from '../../../contract/setup'
import { toStatus, type SetupReader, type SeedState } from './status'

export interface SeedRestore extends SeedState {
  /** Empties the five tables and the recorded settings and writes the migrations' seed back. */
  resetToSeed(): void
}

/**
 * Back to the first run (#504): what `state.resetToSeed` calls a first-run state — the seed's profile
 * and rate table, no periods, holidays or incidents, and no recorded settings — so the wizard is due
 * again and both of its paths work on a store that has been used before.
 *
 * There is no undo, so the only caller is the reset the data screen asks for behind a confirmation.
 * It is also the path a suite walks to prove the wizard without deleting the app's database file.
 */
export function resetSetup(setup: SetupReader, state: SeedRestore) {
  return (): SetupStatus => {
    state.resetToSeed()

    return toStatus(setup.read().completedAt, state.holdsOnlySeed())
  }
}
