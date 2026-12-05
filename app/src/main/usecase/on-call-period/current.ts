import type { Clock } from '../../domain/clock'
import { compareLocalDateTimes, parseLocalDateTime } from '../../domain/local-date-time'
import type { PeriodRow } from './response'

/**
 * Today's answer for the menu bar (#506): the period the handover is in, or — when none is — the
 * next one. The home screen makes the same choice from its newest-first page; overlapping periods
 * are refused, so "earliest" here and "the one the page found" there cannot disagree. The tray
 * cannot ask the renderer, so it asks the store through the same use-case layer the operations use.
 */
export type OnCallStatus = 'active' | 'scheduled' | 'none'

export interface CurrentOnCall {
  readonly status: OnCallStatus
  /** The period in progress or the next one; `null` when neither exists. */
  readonly period: PeriodRow | null
}

export interface PeriodLister {
  findAll(): PeriodRow[]
}

/**
 * The list is read whole rather than paged: a store holds a handful of periods, and the menu bar
 * needs the one the clock is inside, which a newest-first page cannot promise to contain.
 */
export function currentOnCall(periods: PeriodLister, clock: Clock): () => CurrentOnCall {
  return () => {
    const now = clock.now()
    let active: { period: PeriodRow; start: ReturnType<typeof parseLocalDateTime> } | undefined
    let next: { period: PeriodRow; start: ReturnType<typeof parseLocalDateTime> } | undefined

    for (const period of periods.findAll()) {
      const start = parseLocalDateTime(period.startDateTime)
      const end = parseLocalDateTime(period.endDateTime)

      // The range is half-open, as the domain's overlap rule is: at the handover the next period is
      // active and the one that just ended is not.
      if (compareLocalDateTimes(start, now) <= 0 && compareLocalDateTimes(now, end) < 0) {
        if (active === undefined || compareLocalDateTimes(start, active.start) < 0) {
          active = { period, start }
        }
      } else if (
        compareLocalDateTimes(start, now) > 0 &&
        (next === undefined || compareLocalDateTimes(start, next.start) < 0)
      ) {
        next = { period, start }
      }
    }

    if (active !== undefined) {
      return { status: 'active', period: active.period }
    }

    if (next !== undefined) {
      return { status: 'scheduled', period: next.period }
    }

    return { status: 'none', period: null }
  }
}
