import Decimal from 'decimal.js'
import { HOURS_SCALE, exactlyAtScale } from './money'

/**
 * The claimable hours of one overtime segment, ported from `appendOvertimeEntry` in
 * `CalculateOvertimeEntriesUseCase`:
 *
 * ```java
 * int roundedHours = Math.max(1, (int) Math.ceil(durationMinutes / 60.0));
 * BigDecimal hoursDecimal = BigDecimal.valueOf(roundedHours).setScale(4, RoundingMode.UNNECESSARY);
 * ```
 *
 * Each segment claims at least one hour and is rounded up to whole hours, and the scale is placed
 * with `UNNECESSARY` rather than by rounding: the value is an integer, so the assertion can only
 * fail if something rounded it first, and failing is the point. This is the call site #495 wires into
 * the segment loop; the assertion lives in `money.exactlyAtScale` and this function is why it exists.
 */
export function claimableOvertimeHours(durationMinutes: number): Decimal {
  const wholeHours = Math.max(1, Math.ceil(durationMinutes / 60.0))

  return exactlyAtScale(new Decimal(wholeHours), HOURS_SCALE)
}
