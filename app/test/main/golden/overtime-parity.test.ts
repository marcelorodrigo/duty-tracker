import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../src/main/domain/clock'
import { fixtureNames, readFixture, replayFixture } from './replay'

/** The instant the Java capture pinned, the same one the other golden suites replay with. */
const CAPTURE_CLOCK = fixedClock('2026-01-05T13:00:00Z')

interface GoldenOvertimeEntry {
  readonly overtimeHours: number | null
  readonly allowanceHours: number | null
  readonly allowancePercentage: number | null
  readonly date: string
  readonly timeFrom: string
  readonly timeTo: string
  readonly isAllowanceEntry: boolean
}

interface GoldenOvertimeBody {
  readonly incidentId: number
  readonly entries: readonly GoldenOvertimeEntry[]
}

/** A captured decimal as the port's text: `1` is `'1.0000'`, and an absent value stays `null`. */
function atPortForm(body: unknown): unknown {
  const overtime = body as GoldenOvertimeBody

  return {
    ...overtime,
    entries: overtime.entries.map((entry) => ({
      ...entry,
      overtimeHours: entry.overtimeHours === null ? null : entry.overtimeHours.toFixed(4),
      allowanceHours: entry.allowanceHours === null ? null : entry.allowanceHours.toFixed(4),
      allowancePercentage:
        entry.allowancePercentage === null ? null : entry.allowancePercentage.toFixed(4)
    }))
  }
}

/**
 * The overtime fixtures (#495): the incident calculate endpoint, one case per rule the oracle
 * describes — a per-rate-row split, rounding, the profile's own work window, midnight, a holiday and
 * the refusal.
 */
describe('the overtime golden fixtures', () => {
  const fixtures = fixtureNames('overtime-')

  it('has a fixture for every overtime rule the oracle describes', () => {
    expect(fixtures).toEqual([
      'overtime-crosses-midnight',
      'overtime-during-working-hours-is-refused',
      'overtime-on-a-holiday',
      'overtime-rounds-each-rate-row-up',
      'overtime-rounds-up-to-whole-hours',
      'overtime-saturday-two-allowance-slots',
      'overtime-uses-the-profile-work-window',
      'overtime-weekday-before-working-hours',
      'overtime-without-a-profile'
    ])
  })

  for (const fixture of fixtures) {
    it(`reproduces ${fixture}`, async () => {
      const golden = readFixture(fixture)
      const result = await replayFixture(golden, CAPTURE_CLOCK)

      if (golden.expected.status < 400) {
        expect(result).toEqual({ ok: true, data: atPortForm(golden.expected.body) })

        return
      }

      if (result.ok) {
        throw new Error(
          `${fixture} recorded a refusal, but the operation answered ${JSON.stringify(result.data)}`
        )
      }

      // The problem detail's `detail` is the Java exception's message; the envelope carries the same
      // text, which is what makes the message shape comparable at all.
      expect(result.error).toEqual({
        code: 'INCIDENT_DURING_WORKING_HOURS',
        message: (golden.expected.body as { detail: string }).detail
      })
    })
  }
})
