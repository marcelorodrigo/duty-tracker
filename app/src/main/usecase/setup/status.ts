import type { SetupStatus } from '../../../contract/setup'

/**
 * The two reads the first-run rule needs, declared here rather than imported from the store so the
 * use-case layer cannot reach the database (the #473 dependency rules). `store.setup` and
 * `store.state` satisfy them structurally.
 */
export interface SetupReader {
  read(): { readonly completedAt: string | null }
}

export interface SeedState {
  /** False once the store holds more than the migrations' seed — see `state.holdsOnlySeed`. */
  holdsOnlySeed(): boolean
}

/**
 * `GET /setup` in spirit (#504): whether the window should show the first-run wizard instead of the
 * shell. Read, not remembered — the answer is the store's, so a reset (which empties it) is due again
 * without a second flag to keep in step.
 */
export function setupStatus(setup: SetupReader, state: SeedState) {
  return (): SetupStatus => currentStatus(setup, state)
}

/**
 * The status the store answers right now. The three use cases end with it, so what "set up" means is
 * written once: a recorded minute, or a store the seed alone does not explain.
 */
export function currentStatus(setup: SetupReader, state: SeedState): SetupStatus {
  return toStatus(setup.read().completedAt, state.holdsOnlySeed())
}

/**
 * The record and the store's contents in one answer. Both mean "setup is behind us": the recorded
 * minute says the wizard ran, and content the seed alone does not explain says the app was used — a
 * store upgraded from a build without a wizard has the second and not the first.
 */
export function toStatus(completedAt: string | null, holdsOnlySeed: boolean): SetupStatus {
  return { completedAt, completed: completedAt !== null || !holdsOnlySeed }
}
