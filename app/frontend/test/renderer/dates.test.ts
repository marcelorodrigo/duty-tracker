import { describe, expect, it } from 'vitest'
import {
  daysBetween,
  formatDateBlock,
  formatDateShort,
  formatMonthYear,
  minutesBetween
} from '~/utils/dates'

describe('daysBetween', () => {
  it('counts whole wall-clock days between two dates', () => {
    expect(daysBetween('2025-12-17T09:00', '2026-01-05T14:00')).toBe(19)
    expect(daysBetween('2026-01-05T14:00', '2025-12-17T09:00')).toBe(-19)
  })

  it('ignores the time of day on both sides', () => {
    expect(daysBetween('2025-12-17T23:59', '2025-12-18T00:00')).toBe(1)
    expect(daysBetween('2025-12-17T00:00', '2025-12-17T23:59')).toBe(0)
  })

  it('crosses month, year and leap-year boundaries', () => {
    expect(daysBetween('2026-01-31T14:00', '2026-02-01T14:00')).toBe(1)
    expect(daysBetween('2025-12-31T14:00', '2026-01-01T14:00')).toBe(1)
    expect(daysBetween('2024-02-28T14:00', '2024-03-01T14:00')).toBe(2)
    expect(daysBetween('2025-02-28T14:00', '2025-03-01T14:00')).toBe(1)
  })
})

describe('minutesBetween', () => {
  it('measures elapsed wall-clock minutes across the time of day and date', () => {
    expect(minutesBetween('2026-01-12T09:00:00', '2026-01-12T17:00:00')).toBe(480)
    expect(minutesBetween('2026-01-12T23:00:00', '2026-01-13T01:00:00')).toBe(120)
    expect(minutesBetween('2026-01-05T14:00:00', '2026-01-12T14:00:00')).toBe(10_080)
    expect(minutesBetween('2026-01-12T17:00:00', '2026-01-12T09:00:00')).toBe(-480)
  })

  it('keeps seconds and fractional seconds until after subtraction, then truncates to minutes', () => {
    expect(minutesBetween('2026-01-12T09:00:59', '2026-01-12T17:00:01')).toBe(479)
    expect(minutesBetween('2026-01-12T09:00:59', '2026-01-12T09:01:00')).toBe(0)
    expect(minutesBetween('2026-01-12T23:59:59.900', '2026-01-13T00:00:00.100')).toBe(0)
    expect(minutesBetween('2026-01-12T10:00:00.100', '2026-01-12T10:01:00.100')).toBe(1)
  })

  it('keeps a period that is one second short of a day below 1,440 minutes', () => {
    expect(minutesBetween('2026-01-12T00:00:59', '2026-01-13T00:00:00')).toBe(1439)
    expect(minutesBetween('2026-01-12T09:00:00', '2026-01-12T09:00:59')).toBe(0)
  })
})

describe('formatDateBlock', () => {
  it('reads the weekday, day number and short month from the wall-clock text', () => {
    expect(formatDateBlock('2025-12-17T09:00')).toEqual({
      weekday: 'Wed',
      day: 17,
      month: 'Dec'
    })
    expect(formatDateBlock('2026-01-05T14:00:00')).toEqual({
      weekday: 'Mon',
      day: 5,
      month: 'Jan'
    })
    expect(formatDateBlock('2026-01-04T14:00:00')).toEqual({
      weekday: 'Sun',
      day: 4,
      month: 'Jan'
    })
  })
})

describe('formatMonthYear', () => {
  it('prints the spelled-out month and the year of the start', () => {
    expect(formatMonthYear('2026-01-12T14:00:00')).toBe('January 2026')
    expect(formatMonthYear('2025-12-29T14:00:00')).toBe('December 2025')
  })
})

describe('formatDateShort', () => {
  it('keeps the zero-padded day and month', () => {
    expect(formatDateShort('2026-01-05T14:00:00')).toBe('05/01/2026')
  })
})
