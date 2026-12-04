import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fixedClock } from '../../../src/main/domain/clock'
import { registerOperations } from '../../../src/main/ipc'
import { createHandlers } from '../../../src/main/ipc/handlers'
import type { Store } from '../../../src/main/store'
import { FakeRegistrar } from '../ipc/fake-registrar'
import { TempStore } from '../store/temp-store'
import { unavailableCalendarFeed } from '../support/calendar-feed'
import { noopClipboard } from '../support/clipboard'

/**
 * The import built against the file it is built for: a real `GET /api/v1/export` body from the tagged
 * Java release, committed at the repository root because it outlives that tree
 * (`fixtures/legacy-export/README.md`). `app/AGENTS.md` documents why this suite may read outside
 * `app/`; `app-ci.yml` runs on `fixtures/**` because it does.
 */
const FIXTURE = fileURLToPath(
  new URL('../../../../fixtures/legacy-export/java-1.0.0.json', import.meta.url)
)

/**
 * A document that is valid JSON and the envelope's shape, but whose incident names a period the
 * document does not carry. The importer must refuse it before the store is touched, which is what
 * "validates the whole document" means.
 */
const CORRUPT_FIXTURE = fileURLToPath(
  new URL('../../fixtures/legacy-export/corrupt-dangling-incident.json', import.meta.url)
)

/**
 * `2026-12-01T16:37`, the instant the fixture's `exportedAt` records. A re-export is byte-identical
 * only when the clock answers in the same minute, which is what the fixture's own README says about
 * producing it.
 */
const EXPORTED_AT = fixedClock('2026-12-01T15:37:00Z')

const document = (file = FIXTURE): string => readFileSync(file, 'utf8')

function open(): { registrar: FakeRegistrar; store: Store; temp: TempStore } {
  const temp = new TempStore()
  const store = temp.open()
  const registrar = new FakeRegistrar()

  registerOperations(registrar, createHandlers(store, EXPORTED_AT, unavailableCalendarFeed, noopClipboard))

  return { registrar, store, temp }
}

describe('the legacy export import', () => {
  it('imports the java-1.0.0 export and says what arrived', async () => {
    const { registrar, temp } = open()

    try {
      const imported = await registrar.invoke('migration:import', { document: document() })

      expect(imported).toEqual({
        ok: true,
        data: {
          exportedAt: '2026-12-01T16:37',
          counts: {
            profile: 1,
            compensationRates: 75,
            onCallPeriods: 3,
            holidays: 1,
            incidents: 5
          },
          // The fixture's one holiday is an ordinary Thursday the user entered: nothing to review.
          holidaysForReview: []
        }
      })
    } finally {
      temp.dispose()
    }
  })

  it('re-exports the document byte for byte', async () => {
    const { registrar, temp } = open()

    try {
      const imported = await registrar.invoke('migration:import', { document: document() })
      expect(imported.ok).toBe(true)

      const exported = await registrar.invoke('migration:export')

      expect(exported).toEqual({ ok: true, data: { document: document() } })
    } finally {
      temp.dispose()
    }
  })

  it('preserves ids and createdAt, and keeps holidays and incidents on their periods', async () => {
    const { registrar, store, temp } = open()

    try {
      await registrar.invoke('migration:import', { document: document() })

      const state = store.state.read()

      // The fixture's sub-minute audit timestamps are the part the store's minute precision would
      // lose if the importer formatted them through the clock instead of keeping the text.
      expect(state.profile?.createdAt).toBe('2026-12-01T15:36:37.527185')
      expect(state.onCallPeriods.map((period) => period.id)).toEqual([1, 2, 3])
      expect(state.onCallPeriods.map((period) => period.createdAt)).toEqual([
        '2026-12-01T15:36:57.717183',
        '2026-12-01T15:36:57.761508',
        '2026-12-01T15:36:57.859508'
      ])
      expect(state.holidays).toEqual([
        { id: 1, onCallPeriodId: 3, date: '2026-11-05', name: 'Holiday Override' }
      ])
      expect(state.incidents.map((incident) => incident.id)).toEqual([1, 2, 3, 4, 5])
      expect(state.incidents.map((incident) => incident.onCallPeriodId)).toEqual([2, 2, 3, 3, 3])

      // The operations answer from the same rows: period 3's holiday, and incident 1 with its period.
      const holidays = await registrar.invoke('onCallPeriods:getHolidays', { id: 3 })
      expect(holidays).toEqual({
        ok: true,
        data: [{ date: '2026-11-05', name: 'Holiday Override' }]
      })

      const incident = await registrar.invoke('incidents:get', { id: 1 })
      expect(incident).toMatchObject({
        ok: true,
        data: {
          id: 1,
          onCallPeriodId: 2,
          name: 'Database Backup Failure',
          createdAt: '2026-12-01T15:36:57.806552'
        }
      })
    } finally {
      temp.dispose()
    }
  })

  it('refuses a format version it does not know, and leaves the store seed-only', async () => {
    const { registrar, store, temp } = open()
    const before = store.state.read()

    try {
      const newer = document().replace('"formatVersion":1', '"formatVersion":2')
      const imported = await registrar.invoke('migration:import', { document: newer })

      expect(imported).toEqual({
        ok: false,
        error: expect.objectContaining({
          code: 'IMPORT_UNKNOWN_FORMAT_VERSION',
          message: expect.stringContaining('version 2')
        })
      })
      expect(store.state.read()).toEqual(before)
      expect(store.state.holdsOnlySeed()).toBe(true)
    } finally {
      temp.dispose()
    }
  })

  it('refuses a deliberately corrupt document, and writes nothing it validated', async () => {
    const { registrar, store, temp } = open()
    const before = store.state.read()

    try {
      const imported = await registrar.invoke('migration:import', {
        document: document(CORRUPT_FIXTURE)
      })

      expect(imported).toEqual({
        ok: false,
        error: {
          code: 'IMPORT_INVALID_DOCUMENT',
          message: expect.stringContaining('tables do not fit together'),
          details: [
            {
              field: 'incidents.0.onCallPeriodId',
              message: 'No on-call period with the id 2 in this document'
            }
          ]
        }
      })
      expect(store.state.read()).toEqual(before)
      expect(store.state.holdsOnlySeed()).toBe(true)
    } finally {
      temp.dispose()
    }
  })

  it('refuses a store that already holds a history, leaving it exactly as it was', async () => {
    const { registrar, store, temp } = open()

    try {
      expect((await registrar.invoke('migration:import', { document: document() })).ok).toBe(true)

      const imported = store.state.read()
      const again = await registrar.invoke('migration:import', { document: document() })

      expect(again).toEqual({
        ok: false,
        error: expect.objectContaining({
          code: 'IMPORT_STORE_NOT_EMPTY',
          message: expect.stringContaining('fresh install')
        })
      })
      expect(store.state.read()).toEqual(imported)
    } finally {
      temp.dispose()
    }
  })
})
