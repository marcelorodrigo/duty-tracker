import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  LegacyImportStoreNotEmptyError,
  UnknownLegacyExportFormatVersionError
} from '../../../src/main/domain/errors'
import { parseLegacyExportDocument } from '../../../src/main/domain/legacy-export'

/**
 * The migration guide quotes every refusal an import can produce (#511), because a user holding a
 * file the app rejected needs to find their message on the page they were sent to. That quote is
 * duplication, and a message reworded in `domain/` would leave the guide describing a screen that no
 * longer exists — so this suite is the link between the two: the guide is read, and the message the
 * code actually throws has to be in it, character for character.
 *
 * Reading `docs/` from `app/` is the second such read the app makes (the first is the golden fixtures'
 * replay), and it is legitimate for the same reason: the guide outlives this build, and a change to it
 * is what this suite is about. `app/AGENTS.md` says so, and `app-ci.yml` filters `docs/**` so a guide
 * edit runs this suite.
 */
const GUIDE = readFileSync(
  new URL('../../../../docs/migration/docker-to-desktop.md', import.meta.url),
  'utf8'
)

/** The message the operation throws for a document, which is what the panel under the alert prints. */
function refusalFor(document: string): string {
  try {
    parseLegacyExportDocument(document)
  } catch (error) {
    return (error as Error).message
  }

  throw new Error(`the importer accepted ${JSON.stringify(document)}, which it must refuse`)
}

/**
 * The export this repository ships, with one incident's id repeated (#511's review). The schema allows
 * it — an id is a number, and nothing about one row says another cannot share it — so this document is
 * the only way to reach `assertTables`, whose refusal is worded differently from the schema's.
 */
function withDuplicateIncidentId(): string {
  const document = JSON.parse(
    readFileSync(new URL('../../../../fixtures/legacy-export/java-1.0.0.json', import.meta.url), 'utf8')
  ) as { incidents: Record<string, unknown>[] }
  const [first] = document.incidents

  if (first === undefined) {
    throw new Error('the committed export has no incidents, so this case cannot be built')
  }

  document.incidents = [...document.incidents, { ...first }]

  return JSON.stringify(document)
}

/**
 * The guide names the format version the file carries as `N`, because the message interpolates
 * whatever the file says; the example here is version 2, so the one substitution is stated rather
 * than hidden.
 */
const NEWER_FORMAT = new UnknownLegacyExportFormatVersionError(2)
  .message
  .replace('version 2', 'version N')

const DUPLICATE_ID = withDuplicateIncidentId()

describe('the messages the migration guide quotes', () => {
  it.each([
    ['an empty file', '', refusalFor('')],
    ['a file that is not JSON', 'not json', refusalFor('not json')],
    ['JSON that is not an object', '[]', refusalFor('[]')],
    ['an object with no formatVersion', '{}', refusalFor('{}')],
    ['a newer format version', '{"formatVersion":2}', NEWER_FORMAT],
    ['a document of the wrong shape', '{"formatVersion":1}', refusalFor('{"formatVersion":1}')],
    ['tables that do not fit together', 'the committed export with one incident id repeated', refusalFor(DUPLICATE_ID)],
    [
      'a store that already holds history',
      undefined,
      new LegacyImportStoreNotEmptyError().message
    ]
  ])('quotes the refusal for %s exactly', (_case, _document, message) => {
    expect(GUIDE).toContain(message)
  })
})
