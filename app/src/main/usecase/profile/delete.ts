import { ProfileNotFoundError } from '../../domain/errors'
import type { ProfileRow } from './response'

export interface ProfileDeleter {
  find(): ProfileRow | undefined

  /** Returns whether a row was removed. */
  deleteById(id: number): boolean
}

/**
 * `DeleteEngineerProfileUseCase` (#489). Java's endpoint answered 204, so the operation returns
 * nothing; a store with no profile answers `PROFILE_MISSING` because that is what Java's
 * `Optional.orElseThrow` did, and a delete is the one operation where "nothing to delete" is worth
 * saying out loud over the boundary.
 */
export function deleteProfile(profiles: ProfileDeleter) {
  return (): void => {
    const profile = profiles.find()

    if (profile === undefined) {
      throw new ProfileNotFoundError()
    }

    profiles.deleteById(profile.id)
  }
}
