import { z } from 'zod'

/**
 * The text formats the store keeps and the contract promises, in one place because every schema
 * shares them: money and percentages at their stored scale, times as `'HH:MM:SS'`, timestamps as
 * Europe/Amsterdam wall clock, dates as `'YYYY-MM-DD'`.
 *
 * None of these parse anything. Turning `'1.00'` into money is the domain's job (`domain/money.ts`),
 * and these schemas only say what the boundary will carry.
 */

/** An exact decimal, never a float: `'1.00'`, `'0.06700'`, `'100.0000'`. */
export const decimalString = z.string().regex(/^\d+\.\d+$/, 'Expected an exact decimal, such as 1.00')

/** A stored time of day: `'09:00:00'`. */
export const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/, 'Expected HH:MM:SS')

/** A stored timestamp: `'2025-12-01T14:00'`, Amsterdam wall clock, to the minute. */
export const wallClockTimestamp = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, 'Expected a wall-clock YYYY-MM-DDTHH:MM')

/** A stored calendar day: `'2025-12-01'`. */
export const localDateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')

/**
 * A timestamp as an operation answers with it: `'2025-12-01T14:00:00'`, which is the text the Java
 * API emitted (`LocalDateTime` serialised with its seconds). The store keeps the same value to the
 * minute — `domain/api-timestamp.ts` is the one place that bridges the two.
 */
export const apiTimestamp = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/, 'Expected a wall-clock YYYY-MM-DDTHH:MM:SS')
