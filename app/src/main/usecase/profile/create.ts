import type { EngineerProfile } from '../../../contract/profile'
import type { Clock } from '../../domain/clock'
import type { ProfileInput } from '../../domain/engineer-profile'
import {
  resolveProfileValues,
  validateProfileInput
} from '../../domain/engineer-profile'
import { ProfileAlreadyExistsError } from '../../domain/errors'
import { formatLocalDateTime } from '../../domain/local-date-time'
import {
  toProfileColumns,
  toProfileResponse,
  type ProfileColumns,
  type ProfileRow
} from './response'

/** What the store's `profile` repository offers this use case. */
export interface ProfileCreator {
  find(): ProfileRow | undefined

  create(values: ProfileColumns & { readonly createdAt: string }): ProfileRow
}

/**
 * `CreateEngineerProfileUseCase` (#489): one profile, created with the Java defaults for whatever the
 * request leaves out.
 *
 * The existence check comes last, after every field rule, because that is where Java's validator ran
 * it: a payload that is both invalid and a second profile answers the invalid field, not the
 * conflict. There is no `@CreatedDate` here — the row is stamped with the business clock the
 * composition root injects.
 */
export function createProfile(profiles: ProfileCreator, clock: Clock) {
  return (input: ProfileInput): EngineerProfile => {
    const validated = validateProfileInput(input)

    if (profiles.find() !== undefined) {
      throw new ProfileAlreadyExistsError('An engineer profile already exists')
    }

    const created = profiles.create({
      ...toProfileColumns(resolveProfileValues(validated)),
      createdAt: formatLocalDateTime(clock.now())
    })

    return toProfileResponse(created)
  }
}
