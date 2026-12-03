import type { EngineerProfile } from '../../../contract/profile'
import { ProfileNotFoundError } from '../../domain/errors'
import type { ProfileInput } from '../../domain/engineer-profile'
import {
  resolveProfileValues,
  validateProfileInput
} from '../../domain/engineer-profile'
import {
  toProfileColumns,
  toProfileResponse,
  toProfileValues,
  type ProfileColumns,
  type ProfileRow
} from './response'

export interface ProfileUpdater {
  find(): ProfileRow | undefined

  update(id: number, values: ProfileColumns): boolean
}

/**
 * `UpdateEngineerProfileUseCase` (#489): the whole profile is written, and the three values a request
 * may omit keep what the row already has — a blank `calendarFeedUrl` clears it, an omitted one keeps
 * it.
 *
 * The field rules run before the row is looked up, as Java ran them: an invalid payload on a store
 * with no profile answers the invalid field, not `PROFILE_MISSING`.
 */
export function updateProfile(profiles: ProfileUpdater) {
  return (input: ProfileInput): EngineerProfile => {
    const validated = validateProfileInput(input)
    const existing = profiles.find()

    if (existing === undefined) {
      throw new ProfileNotFoundError()
    }

    profiles.update(
      existing.id,
      toProfileColumns(resolveProfileValues(validated, toProfileValues(existing)))
    )

    const saved = profiles.find()

    if (saved === undefined) {
      throw new Error(`engineer profile ${existing.id} is missing right after it was updated`)
    }

    return toProfileResponse(saved)
  }
}
