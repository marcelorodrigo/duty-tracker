import type { EngineerProfile } from '../../../contract/profile'
import { ProfileNotFoundError } from '../../domain/errors'
import { toProfileResponse, type ProfileRow } from './response'

export interface ProfileReader {
  find(): ProfileRow | undefined
}

/**
 * `GetEngineerProfileUseCase` (#489): the profile, or the documented `PROFILE_MISSING` code. Nothing
 * to read is a refusal the window can show, never a crash and never an empty object.
 */
export function getProfile(profiles: ProfileReader): () => EngineerProfile {
  return () => {
    const row = profiles.find()

    if (row === undefined) {
      throw new ProfileNotFoundError()
    }

    return toProfileResponse(row)
  }
}
