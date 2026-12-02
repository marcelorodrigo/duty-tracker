import { formatLocalDate } from './local-date'
import { parseLocalDateTime } from './local-date-time'
import { formatLocalTime } from './local-time'

/**
 * The text the Java API answered with for a `LocalDateTime`: `'2025-12-15T14:00:00'`, seconds
 * always written, and a fraction only when the stored value had one.
 *
 * The store keeps the same value to the minute (`clock.ts`), so this is the one place the two forms
 * meet: every operation that echoes a timestamp formats it here, and no repository or schema has to
 * know that the wire carries seconds the database does not.
 */
export function formatApiTimestamp(stored: string): string {
  const value = parseLocalDateTime(stored)
  const time = formatLocalTime(value.time, { withSeconds: true })

  return `${formatLocalDate(value.date)}T${time}`
}
