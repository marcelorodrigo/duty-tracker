import { describe, expect, it } from 'vitest'
import type {
  CompensationRate,
  OvertimeDayType
} from '../../src/contract/compensation-rate'
import {
  buildPivotRows,
  percentageLabel,
  rateLabel,
  ratePercentage
} from '~/utils/compensation'

function slot(
  id: number,
  overtimeDayType: OvertimeDayType,
  timeFrom: string,
  timeTo: string,
  percentage: string
): CompensationRate {
  return {
    id,
    rateCategory: 'OVERTIME_ALLOWANCE',
    overtimeDayType,
    label: rateLabel(overtimeDayType, timeFrom, timeTo),
    timeFrom,
    timeTo,
    percentage
  }
}

const BASE_RATE: CompensationRate = {
  id: 1,
  rateCategory: 'OVERTIME_BASE',
  overtimeDayType: null,
  label: 'Overtime base rate',
  timeFrom: null,
  timeTo: null,
  percentage: '100.0000'
}

describe('buildPivotRows', () => {
  it('puts a slot’s three day types side by side, in the order of the slot’s start', () => {
    const rows = buildPivotRows([
      slot(13, 'SUNDAY_HOLIDAY', '22:00', '23:00', '100.0000'),
      slot(4, 'WEEKDAY', '09:00', '10:00', '0.0000'),
      slot(7, 'SATURDAY', '22:00', '23:00', '75.0000'),
      slot(5, 'SATURDAY', '09:00', '10:00', '50.0000'),
      slot(11, 'WEEKDAY', '22:00', '23:00', '50.0000'),
      slot(6, 'SUNDAY_HOLIDAY', '09:00', '10:00', '100.0000')
    ])

    expect(rows.map((row) => row.slot)).toEqual(['09:00–10:00', '22:00–23:00'])
    expect(rows[0]?.weekday?.id).toBe(4)
    expect(rows[0]?.saturday?.id).toBe(5)
    expect(rows[0]?.sundayHoliday?.id).toBe(6)
    expect(rows[1]?.saturday?.percentage).toBe('75.0000')
  })

  it('keeps a slot that has only some of its day types, with the rest empty', () => {
    // A table imported from the Java export can be missing rows; hiding a half-filled slot would
    // hide exactly the cell the screen's add form exists to fill.
    const rows = buildPivotRows([slot(4, 'WEEKDAY', '18:00', '20:00', '35.0000')])

    expect(rows).toHaveLength(1)
    expect(rows[0]?.weekday?.id).toBe(4)
    expect(rows[0]?.saturday).toBeNull()
    expect(rows[0]?.sundayHoliday).toBeNull()
  })

  it('skips the base rates and the rows that are not a slot', () => {
    const rows = buildPivotRows([
      BASE_RATE,
      { ...slot(15, 'WEEKDAY', '22:00', '23:00', '10.0000'), overtimeDayType: null },
      { ...slot(16, 'WEEKDAY', '22:00', '23:00', '10.0000'), timeFrom: null, timeTo: null }
    ])

    expect(rows).toEqual([])
  })
})

describe('the allowance table’s text', () => {
  it('labels a slot the way the seed does', () => {
    expect(rateLabel('WEEKDAY', '22:00', '23:00')).toBe('Weekday 22:00-23:00')
    expect(rateLabel('SUNDAY_HOLIDAY', '00:00', '01:00')).toBe('Sunday/Holiday 00:00-01:00')
  })

  it('prints a percentage without the column’s padding', () => {
    expect(percentageLabel('50.0000')).toBe('50')
    expect(percentageLabel('62.5000')).toBe('62.5')
    expect(percentageLabel('0.0670')).toBe('0.067')
  })

  it('sends a percentage at the column’s scale', () => {
    expect(ratePercentage('55')).toBe('55.0000')
    expect(ratePercentage('55.5')).toBe('55.5000')
    expect(ratePercentage('0.067')).toBe('0.0670')
  })
})
