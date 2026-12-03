import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../src/main/domain/clock'
import { fixtureNames, readFixture, replayFixture } from './replay'

/** The instant the Java capture pinned (`GoldenOracleTest.FIXED_INSTANT`), as `period-parity` reads it. */
const CAPTURE_CLOCK = fixedClock('2026-01-05T13:00:00Z')

/**
 * The holiday operations' fixtures. Every one of them is a success: the two refusals #492 adds — a
 * date outside the period and a repeated date — are the port's own, and Java answered neither with a
 * body a fixture could record (its unique column turned a repeat into a 500). The IPC suite is where
 * those two are pinned.
 */
const CASES = [
  'holiday-list-keeps-the-stored-set',
  'holiday-replace-clears-the-set',
  'holiday-replace-writes-the-new-set'
] as const

describe('the holiday golden fixtures', () => {
  it('replays every holiday fixture in the directory', () => {
    // A fixture nobody replays is not an oracle: adding one to `fixtures/golden/` has to add a line
    // here, and this is what says so.
    expect([...CASES].sort()).toEqual(fixtureNames('holiday-'))
  })

  for (const fixture of CASES) {
    it(`reproduces ${fixture}`, async () => {
      const golden = readFixture(fixture)

      await expect(replayFixture(golden, CAPTURE_CLOCK)).resolves.toEqual({
        ok: true,
        data: golden.expected.body
      })
    })
  }
})
