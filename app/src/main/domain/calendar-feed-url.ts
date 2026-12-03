import { InvalidCalendarFeedUrlError } from './errors'

/**
 * `CalendarFeedUrlValidator`, ported: the one host an incident.io feed may come from, and no way to
 * point it at the machine it runs on. The messages are Java's, because a golden fixture quotes the
 * problem detail's `detail`, which was the exception message.
 *
 * The two parsers are not identical. Java's `URI.create` refuses a space anywhere and reports a
 * missing scheme as "must use HTTPS"; the URL parser here would accept and percent-encode a space, so
 * whitespace is refused before it can reach a lenient parse, and the scheme is read with Java's rule.
 * A string neither parser can make a URL of answers the same "not a valid URL" both did.
 */

/** `CalendarFeedUrlValidator.MAX_URL_LENGTH`. */
export const MAX_CALENDAR_FEED_URL_LENGTH = 2048

/** The only host the Java validator accepted for a calendar feed. */
export const ALLOWED_CALENDAR_FEED_HOST = 'app.incident.io'

/** The field a profile form has to point at, which is the one input this rule reads. */
const FIELD = 'calendarFeedUrl'

/** Trims nothing: the caller trims first, as the Java validator was called with `trim()`ed input. */
export function validateCalendarFeedUrl(url: string): void {
  if (url.trim() === '') {
    refuse('Calendar feed URL is not configured')
  }

  if (url.length > MAX_CALENDAR_FEED_URL_LENGTH) {
    refuse(`Calendar feed URL must not exceed ${MAX_CALENDAR_FEED_URL_LENGTH} characters`)
  }

  if (/\s/.test(url)) {
    refuse('Calendar feed URL is not a valid URL')
  }

  const scheme = /^([A-Za-z][A-Za-z0-9+.-]*):/.exec(url)?.[1]

  if (scheme === undefined || scheme.toLowerCase() !== 'https') {
    refuse('Calendar feed URL must use HTTPS')
  }

  // `URI.create("https:app.incident.io/feed.ics")` has the scheme and no host — an opaque URI — and
  // Java refused it as "not a valid URL". The URL parser here repairs the missing slashes instead, so
  // the authority form is required before it gets the chance.
  if (!/^https:\/\//i.test(url)) {
    refuse('Calendar feed URL is not a valid URL')
  }

  let parsed: URL

  try {
    parsed = new URL(url)
  } catch {
    refuse('Calendar feed URL is not a valid URL')
  }

  const host = stripBrackets(parsed.hostname)

  if (host === '') {
    refuse('Calendar feed URL is not a valid URL')
  }

  if (isPrivateOrLocalhost(host)) {
    refuse('Calendar feed URL host is not allowed')
  }

  if (host.toLowerCase() !== ALLOWED_CALENDAR_FEED_HOST) {
    refuse(`Calendar feed URL host must be ${ALLOWED_CALENDAR_FEED_HOST}`)
  }
}

/** Java stripped the brackets from an IPv6 literal before looking at it; the URL parser keeps them. */
function stripBrackets(host: string): string {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host
}

/** `CalendarFeedUrlValidator.isPrivateOrLocalhost`, the same addresses and the same order. */
function isPrivateOrLocalhost(host: string): boolean {
  const lower = host.toLowerCase()

  if (lower === 'localhost') {
    return true
  }

  if (/^(127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lower)) {
    return true
  }

  if (lower === '::1' || lower === '0:0:0:0:0:0:0:1') {
    return true
  }

  return /^(fc|fd)[0-9a-f]{2}:/.test(lower) || lower.startsWith('fe80:')
}

function refuse(message: string): never {
  throw new InvalidCalendarFeedUrlError(message, FIELD)
}
