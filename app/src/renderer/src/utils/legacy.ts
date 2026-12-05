import type { LegacyHolidayReviewReason } from '../../../contract/legacy-export'

/**
 * Why an imported holiday is on the review list (#498), in the words the first-run summary uses
 * (#504). The reason is the operation's, the sentence is the screen's, and the map is here so the two
 * screens that show the list cannot word it differently.
 */
export const REVIEW_REASON_LABELS: Record<LegacyHolidayReviewReason, string> = {
  GOOD_FRIDAY: 'Good Friday is not a CAO holiday',
  LIBERATION_DAY: 'Liberation Day is a holiday once every five years'
}
