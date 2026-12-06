import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The release notes are the page a stranger lands on before they install anything (#513), so three
 * things about them are mechanical enough to check, and all three cost a user something when they are
 * wrong: the notes for the version in `app/package.json` have to exist, the install command has to
 * come before every section, and the migration, rollback and uninstall paths have to be in the part
 * of the page the reader reaches.
 *
 * The tag is the version: `app-release.yml` refuses a tag that disagrees with `package.json`, and the
 * updater compares `app.getVersion()` with the manifest, so `1.0.0` and `v1.0.0.md` are the same
 * release. Without this suite a version bump is one line and the notes can silently be a release
 * behind — the workflow then falls back to GitHub's generated commit log, which is exactly what #513
 * says the notes must not lead with.
 *
 * Reading `docs/` from `app/` is the same exception `test/main/docs/migration-guide.test.ts` takes:
 * the notes outlive this build (they are the GitHub Release body), `app/AGENTS.md` records the read
 * and `app-ci.yml` filters `docs/**` so editing them runs this suite.
 */
const releases = fileURLToPath(new URL('../../../../docs/releases/', import.meta.url))
const appRoot = fileURLToPath(new URL('../../../', import.meta.url))

const INSTALL = 'https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh'

const version = (
  JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8')) as { version: string }
).version

/** Every `v*` note in the repository, so a patch release cannot be held to a weaker standard. */
function appNotes(): { file: string; notes: string }[] {
  return readdirSync(releases)
    .filter((file) => /^v\d+\.\d+\.\d+\.md$/.test(file))
    .map((file) => ({ file, notes: readFileSync(join(releases, file), 'utf8') }))
}

function notesFor(file: string): string {
  try {
    return readFileSync(join(releases, file), 'utf8')
  } catch {
    throw new Error(
      `docs/releases/${file} is missing. app/package.json says ${version} and the tag has to say the ` +
        'same, so this release would publish a generated changelog instead of the notes #513 asks for.'
    )
  }
}

/** The offset of the first `## ` section, which is where a changelog would start. */
function firstSection(notes: string): number {
  const index = notes.search(/^## /m)

  return index === -1 ? notes.length : index
}

/** Where the install command sits, refusing notes that bury it under a section. */
function installOffset(file: string, notes: string): number {
  const install = notes.indexOf(INSTALL)

  expect(install, `${file} does not carry the install command`).toBeGreaterThan(-1)
  expect(install, `${file} buries the install command under a section`).toBeLessThan(
    firstSection(notes)
  )
  // The URL alone is not the command: the opening has to carry the pipe into `sh`, the way a reader
  // copies it, rather than a later example incidentally containing both.
  expect(notes.slice(install, firstSection(notes)), `${file} never completes the command`).toContain(
    '| sh'
  )

  return install
}

/** One `## ` section, so a claim is checked where the reader would look for it. */
function section(file: string, notes: string, heading: string): string {
  const start = notes.indexOf(`## ${heading}\n`)

  expect(start, `${file} has no "## ${heading}" section`).toBeGreaterThan(-1)

  const end = notes.indexOf('\n## ', start + heading.length + 4)

  return notes.slice(start, end === -1 ? notes.length : end)
}

describe(`docs/releases/v${version}.md`, () => {
  const file = `v${version}.md`
  const notes = notesFor(file)

  it('exists, and is named for the tag the workflow demands', () => {
    expect(version).toMatch(/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/)
    expect(readdirSync(releases)).toContain(file)
  })

  it('leads with the install command, before any section a changelog could start', () => {
    expect(installOffset(file, notes)).toBeGreaterThan(-1)
  })

  it('sends the reader to the migration guide before they install', () => {
    const guide = notes.indexOf(
      `https://github.com/marcelorodrigo/duty-tracker/blob/v${version}/docs/migration/docker-to-desktop.md`
    )

    expect(guide, 'the notes do not link the migration guide at this version').toBeGreaterThan(-1)
    expect(guide, 'the migration guide link sits below a section').toBeLessThan(firstSection(notes))
    // A guide pinned to the tag is only right if the tag carries it; a link to a branch would drift.
    expect(notes).not.toContain('/blob/master/docs/migration/docker-to-desktop.md')
  })

  it('tells the reader how to go back to the Docker version', () => {
    const rollback = section(file, notes, 'If you need to go back')

    // #513: the rollback story is the export file plus the tagged Docker release, and both are
    // named here because neither is discoverable from the app.
    expect(rollback).toContain('java-1.0.0')
    expect(rollback).toContain('duty-tracker-export.json')
  })

  it('tells the reader how to uninstall, data or no data', () => {
    const uninstall = section(file, notes, 'Uninstall')

    // The `rm -rf` a user copies escapes the spaces; the prose above it does not. Accept either.
    expect(uninstall).toMatch(/~\/Applications\/Duty\\? Tracker\.app/)
    expect(uninstall).toMatch(/~\/Library\/Application\\? Support\/Duty\\? Tracker/)
  })
})

describe('every app release note', () => {
  it('has at least one, so the loop below is not passing over an empty directory', () => {
    expect(appNotes().length).toBeGreaterThan(0)
  })

  it('leads with the same install command, so a patch release cannot become a changelog', () => {
    for (const { file, notes } of appNotes()) {
      installOffset(file, notes)
    }
  })
})
