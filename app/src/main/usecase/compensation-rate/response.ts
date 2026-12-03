import type {
  CompensationRate,
  OvertimeDayType,
  RateCategory
} from '../../../contract/compensation-rate'
import { boundarySlot } from '../../domain/compensation-rate'

/**
 * The row the rate use cases read, in the strings the store keeps. Declared here rather than
 * imported from the store so the use-case layer cannot reach the database (the #473 dependency
 * rules); `store.rates` satisfies it structurally.
 */
export interface RateRow {
  readonly id: number
  readonly rateCategory: RateCategory
  readonly overtimeDayType: OvertimeDayType | null
  readonly label: string
  /** `'HH:MM:SS'`, or null for a rate that covers the whole day. */
  readonly timeFrom: string | null
  readonly timeTo: string | null
  /** Exact decimal at its stored scale: `'50.0000'`. */
  readonly percentage: string
}

/** The store columns a create writes, in the names `records.ts` gives them. */
export type RateColumns = Omit<RateRow, 'id'>

/**
 * `CompensationRateResponse`, field for field. A slot leaves the column's `'HH:MM:SS'` as the
 * boundary's `'HH:mm'` — the two spellings the port keeps, bridged here and nowhere else — and the
 * percentage leaves at the scale the column keeps.
 */
export function toRateResponse(row: RateRow): CompensationRate {
  return {
    id: row.id,
    rateCategory: row.rateCategory,
    overtimeDayType: row.overtimeDayType,
    label: row.label,
    timeFrom: row.timeFrom === null ? null : boundarySlot(row.timeFrom),
    timeTo: row.timeTo === null ? null : boundarySlot(row.timeTo),
    percentage: row.percentage
  }
}
