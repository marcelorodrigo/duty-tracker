/**
 * `java.time.LocalTime`, as the `'HH:MM:SS'` text a column holds and nothing else.
 *
 * Wall-clock time of day: no offset, no zone, no instant. A time is what the stored string says, so
 * parsing it can never shift it by an hour across a daylight-saving boundary. `fraction` keeps the
 * digits after the second exactly as written, because a timestamp imported from the Java export can
 * carry microseconds (`2026-12-01T15:36:37.527185`) and re-exporting it must not round them away.
 */
export interface LocalTime {
  readonly hour: number
  readonly minute: number
  readonly second: number
  /** Digits after the decimal point of the second, exactly as stored: `''` or `'527185'`. */
  readonly fraction: string
}

/** Java's `LocalTime` holds nanoseconds, so a fraction never has more than nine digits. */
const NANOSECOND_DIGITS = 9

/** Builds a time of day, rejecting `24:00` and `09:60` rather than normalising them. */
export function localTime(
  hour: number,
  minute: number,
  second = 0,
  fraction = ''
): LocalTime {
  requireInteger(hour, 0, 23, 'hour')
  requireInteger(minute, 0, 59, 'minute')
  requireInteger(second, 0, 59, 'second')

  if (!/^\d{1,9}$/.test(fraction) && fraction !== '') {
    throw new RangeError(`fraction must be 1 to 9 digits: ${JSON.stringify(fraction)}`)
  }

  return { hour, minute, second, fraction }
}

/** Parses `'HH:MM'`, `'HH:MM:SS'`, or `'HH:MM:SS.fffffffff'` — the three forms the store and the export use. */
export function parseLocalTime(text: string): LocalTime {
  const match = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/.exec(text)

  if (match === null) {
    throw new RangeError(`not an ISO local time: ${JSON.stringify(text)}`)
  }

  return localTime(Number(match[1]), Number(match[2]), Number(match[3] ?? 0), match[4] ?? '')
}

/**
 * `LocalTime.toString()`: `'HH:MM'` when the value has no seconds, `'HH:MM:SS.fff'` when it has.
 * `withSeconds` always writes the seconds, which is the form the time columns store.
 */
export function formatLocalTime(time: LocalTime, options: { withSeconds?: boolean } = {}): string {
  const base = `${pad(time.hour)}:${pad(time.minute)}`

  if (!options.withSeconds && time.second === 0 && time.fraction === '') {
    return base
  }

  return `${base}:${pad(time.second)}${time.fraction === '' ? '' : `.${time.fraction}`}`
}

/** `LocalTime.toSecondOfDay` without the seconds part: what the Java overtime split compares. */
export function minutesOfDay(time: LocalTime): number {
  return time.hour * 60 + time.minute
}

/**
 * The Java helper `CalculateOnCallDayEntriesUseCase.toHours`, kept as the same `double` expression
 * (`hour + minute / 60.0`) so the standby-hours path rounds identically. Seconds are ignored, as
 * they were in Java.
 */
export function hoursAsDouble(time: LocalTime): number {
  return time.hour + time.minute / 60.0
}

/**
 * `LocalTime.compareTo`. The fraction is compared at the precision Java compares it — nanoseconds —
 * because Java stores seconds and nanos, so `.5`, `.50` and `.500000000` are one value. The digits
 * are kept as written for formatting, so they are padded here instead of normalised.
 */
export function compareLocalTimes(left: LocalTime, right: LocalTime): number {
  return (
    left.hour - right.hour ||
    left.minute - right.minute ||
    left.second - right.second ||
    compareFractions(left.fraction, right.fraction)
  )
}

function compareFractions(left: string, right: string): number {
  const paddedLeft = left.padEnd(NANOSECOND_DIGITS, '0')
  const paddedRight = right.padEnd(NANOSECOND_DIGITS, '0')

  return paddedLeft < paddedRight ? -1 : paddedLeft > paddedRight ? 1 : 0
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function requireInteger(value: number, minimum: number, maximum: number, name: string): void {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new RangeError(`${name} must be an integer between ${minimum} and ${maximum}: ${value}`)
  }
}
