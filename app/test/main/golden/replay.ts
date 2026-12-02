import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { Result } from '../../../src/contract/result'
import type { Clock } from '../../../src/main/domain/clock'
import { formatLocalDateTime } from '../../../src/main/domain/local-date-time'
import { registerOperations } from '../../../src/main/ipc'
import { createHandlers } from '../../../src/main/ipc/handlers'
import type { Store } from '../../../src/main/store'
import { FakeRegistrar } from '../ipc/fake-registrar'
import { TempStore } from '../store/temp-store'

/**
 * The golden fixtures as `fixtures/golden/README.md` describes them: the state to seed, one request,
 * and the response the Java build produced for it.
 *
 * `app/AGENTS.md` documents why this reads a directory outside `app/`: the fixtures outlive the Java
 * tree, so they are the only oracle for "matches the Java build" once it is gone, and `app-ci.yml`
 * runs on changes under `fixtures/**` for the same reason.
 */

const GOLDEN_DIR = fileURLToPath(new URL('../../../../fixtures/golden/', import.meta.url))

export interface GivenProfile {
  readonly workingDays: readonly string[]
  readonly workStartTime: string
  readonly workEndTime: string
  readonly hourlyRate: number
  readonly standbyWeekdaySaturdayPercentage: number
  readonly standbyWeekdaySundayHolidayPercentage: number
}

export interface GivenPeriod {
  readonly startDateTime: string
  readonly endDateTime: string
  readonly holidays?: readonly { readonly date: string; readonly name: string }[]
  readonly incidents?: readonly {
    readonly name: string
    readonly startDateTime: string
    readonly endDateTime: string
  }[]
}

export interface GoldenFixture {
  readonly name: string
  readonly description: string
  readonly given: {
    readonly profile: GivenProfile
    readonly onCallPeriods: readonly GivenPeriod[]
  }
  readonly request: {
    readonly method: string
    readonly path: string
    readonly body?: unknown
  }
  readonly expected: { readonly status: number; readonly body: unknown }
}

/** The fixture names in the directory that start with `prefix`, so a suite can prove it replays all. */
export function fixtureNames(prefix: string): string[] {
  return readdirSync(GOLDEN_DIR)
    .filter((file) => file.startsWith(prefix) && file.endsWith('.json'))
    .map((file) => file.replace(/\.json$/, ''))
    .sort()
}

export function readFixture(name: string): GoldenFixture {
  const document = JSON.parse(readFileSync(`${GOLDEN_DIR}${name}.json`, 'utf8')) as Omit<
    GoldenFixture,
    'name'
  >

  return { name, ...document }
}

/**
 * Seeds a fresh store the way the capture seeded PostgreSQL and replays the fixture's one request
 * through the real registry: store, use cases, both schemas and the `Result` envelope.
 *
 * Periods go through the create operation, so their ids are 1, 2, 3… as in the fixture. Holidays and
 * incidents are written straight through the repositories, because #492 and #493 are what give them
 * operations of their own — and a period response carries holidays as stored and never an incident.
 */
export async function replayFixture(fixture: GoldenFixture, clock: Clock): Promise<Result<unknown>> {
  const temp = new TempStore()
  const store = temp.open()

  try {
    seedProfile(store, fixture.given.profile)

    const registrar = new FakeRegistrar()
    registerOperations(registrar, createHandlers(store, clock))

    let periodId = 0

    for (const period of fixture.given.onCallPeriods) {
      periodId += 1

      const created = await registrar.invoke('onCallPeriods:create', {
        startDateTime: period.startDateTime,
        endDateTime: period.endDateTime
      })

      if (!created.ok) {
        throw new Error(`${fixture.name} could not seed period ${periodId}: ${created.error.message}`)
      }

      for (const holiday of period.holidays ?? []) {
        store.holidays.create({ onCallPeriodId: periodId, ...holiday })
      }

      for (const incident of period.incidents ?? []) {
        store.incidents.create({
          onCallPeriodId: periodId,
          createdAt: formatLocalDateTime(clock.now()),
          ...incident
        })
      }
    }

    return await registrar.invoke(...request(fixture))
  } finally {
    temp.dispose()
  }
}

/**
 * The fixture's request as the operation and payload the window would send. Only the routes the
 * replayed fixtures use are wired, so a fixture naming another one fails loudly instead of passing.
 */
function request(fixture: GoldenFixture): [string, unknown] {
  const url = new URL(`http://localhost${fixture.request.path}`)
  const periods = url.pathname === '/api/v1/oncall-periods'
  const onePeriod = /^\/api\/v1\/oncall-periods\/(\d+)$/.exec(url.pathname)
  const query = (name: string): number | undefined => {
    const value = url.searchParams.get(name)

    return value === null ? undefined : Number(value)
  }

  if (fixture.request.method === 'GET' && periods) {
    return [
      'onCallPeriods:list',
      {
        page: query('page'),
        size: query('size'),
        sort: url.searchParams.get('sort') ?? undefined
      }
    ]
  }

  if (fixture.request.method === 'GET' && onePeriod !== null) {
    return ['onCallPeriods:get', { id: Number(onePeriod[1]) }]
  }

  if (fixture.request.method === 'POST' && periods) {
    return ['onCallPeriods:create', fixture.request.body]
  }

  throw new Error(
    `${fixture.name} asks for ${fixture.request.method} ${url.pathname}, which this replay does not route`
  )
}

/**
 * The profile the fixture states, in the strings the store keeps. Money is stored at scale 2 and the
 * percentages at scale 5 (`records.ts`); the fixture holds them as JSON numbers, which JavaScript
 * reads as `10`, so the scale is restored here rather than guessed later by a calculation.
 */
function seedProfile(store: Store, profile: GivenProfile): void {
  const existing = store.profile.find()

  if (existing === undefined) {
    throw new Error('the store has no seeded profile row to update')
  }

  store.profile.update(existing.id, {
    workingDays: [...profile.workingDays].sort().join(','),
    workStartTime: withSeconds(profile.workStartTime),
    workEndTime: withSeconds(profile.workEndTime),
    hourlyRate: profile.hourlyRate.toFixed(2),
    standbyWeekdaySaturdayPct: profile.standbyWeekdaySaturdayPercentage.toFixed(5),
    standbySundayHolidayPct: profile.standbyWeekdaySundayHolidayPercentage.toFixed(5),
    calendarFeedUrl: null
  })
}

function withSeconds(time: string): string {
  return time.length === 5 ? `${time}:00` : time
}
