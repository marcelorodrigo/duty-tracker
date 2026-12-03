import type { CompensationRate } from '../../../contract/compensation-rate'

/** One day type's cell in the allowance table: the row that is edited and what it says. */
export interface DayTypeCell {
  id: number
  /** The exact decimal at the rate column's scale, `'50.0000'`. */
  percentage: string
  label: string
}

/** One slot of the allowance table, with a cell per day type. */
export interface PivotRow {
  /** `'09:00–17:00'`, the slot as the settings table shows it. */
  slot: string
  timeFrom: string
  weekday: DayTypeCell
  saturday: DayTypeCell
  sundayHoliday: DayTypeCell
}

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':')

  return Number(hours ?? 0) * 60 + Number(minutes ?? 0)
}

/**
 * Turns the flat rate table into the settings screen's slots: one row per `timeFrom`, one cell per
 * overtime day type. A row whose day type or boundaries are missing is not an allowance slot and is
 * skipped, rather than producing a row with an empty cell.
 */
export function buildPivotRows(rates: readonly CompensationRate[]): PivotRow[] {
  const slots = new Map<
    string,
    {
      timeTo: string
      WEEKDAY?: DayTypeCell
      SATURDAY?: DayTypeCell
      SUNDAY_HOLIDAY?: DayTypeCell
    }
  >()

  for (const rate of rates) {
    if (rate.rateCategory !== 'OVERTIME_ALLOWANCE') {
      continue
    }

    if (rate.timeFrom === null || rate.timeTo === null || rate.overtimeDayType === null) {
      continue
    }

    const entry = slots.get(rate.timeFrom) ?? { timeTo: rate.timeTo }
    slots.set(rate.timeFrom, entry)

    entry[rate.overtimeDayType] = {
      id: rate.id,
      percentage: rate.percentage,
      label: rate.label
    }
  }

  const rows: PivotRow[] = []

  for (const [timeFrom, entry] of slots) {
    // A slot with a missing day-type cell is not a table row: the settings table has nowhere to put
    // an empty cell, and the row's three percentages are what the columns edit.
    if (entry.WEEKDAY === undefined || entry.SATURDAY === undefined || entry.SUNDAY_HOLIDAY === undefined) {
      continue
    }

    rows.push({
      slot: `${timeFrom}–${entry.timeTo}`,
      timeFrom,
      weekday: entry.WEEKDAY,
      saturday: entry.SATURDAY,
      sundayHoliday: entry.SUNDAY_HOLIDAY
    })
  }

  return rows.sort((a, b) => timeToMinutes(a.timeFrom) - timeToMinutes(b.timeFrom))
}
