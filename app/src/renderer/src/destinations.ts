import type { IconName } from '~/icons'

/** One row of the source list: a stateless destination, its path and its icon concept. */
export interface Destination {
  readonly to: string
  readonly label: string
  readonly icon: IconName
}

/**
 * The three destinations the window navigates between (`docs/design/screens.md` § The source list).
 *
 * Nothing here carries state: no count, no unread dot, no progress ring. A row is a name, a path and
 * a glyph, and the list is the contract's three rows rather than a place to hang a badge.
 */
export const DESTINATIONS: readonly Destination[] = [
  { to: '/', label: 'Current', icon: 'currentPeriod' },
  { to: '/periods', label: 'Periods', icon: 'periods' },
  { to: '/settings', label: 'Settings', icon: 'settings' }
]
