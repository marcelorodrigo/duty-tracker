import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The release notes are the page a stranger lands on before they install anything (#513). Three things
 * about them are mechanical enough to check, and all three cost a user something when they are wrong:
 * the notes for the version in `app/package.json` have to exist, the install command has to come
 * before any changelog, and the two things a user needs afterwards — how to migrate and how to go
 * back — have to be in them.
 *
 * The tag is the version: `app-release.yml` refuses a tag that disagrees with `package.json`, and the
 * updater compares `app.getVersion()` with the manifest, so the pair `1.0.0` / `v1.0.0.md` is the
 * release. Without this suite a version bump is one line and the notes can silently be a release
 * behind — the body falls back to GitHub's generated commit log, which is exactly what #513 says the
 * notes must not lead with.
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
      `docs/releases/${file} is missing. app/package.json says ${version}, and the tag has to say the same, ` +
        'so a release without its notes publishes a generated changelog instead of what #513 asks for.'
    )
  }
}

/** The offset of the first `## ` section, which is where a changelog would start. */
function firstSection(notes: string): number {
  const index = notes.search(/^## /m)

  return index === -1 ? notes.length : index
}

describe('the release notes of the version in app/package.json', () => {
  const notes = notesFor(`v${version}.md`)

  it('exists, and is named for the tag the workflow demands', () => {
    expect(version).toMatch(/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/)
    expect(notes.trim().length).toBeGreaterThan(0)
  })

  it('leads with the install command, before any section a changelog could start', () => {
    const install = notes.indexOf(INSTALL)

    expect(install).toBeGreaterThan(-1)
    expect(install).toBeLessThan(firstSection(notes))
    // The installer reads `latest`, so the command works from the first day the release is published.
    expect(notes).toContain('| sh')
  })

  it('sends the reader to the migration guide before they install', () => {
    const guide = notes.indexOf(
      `https://github.com/marcelorodrigo/duty-tracker/blob/v${version}/docs/migration/docker-to-desktop.md`
    )

    expect(guide).toBeGreaterThan(-1)
    expect(guide).toBeLessThan(firstSection(notes))
  })

  it('tells the reader how to go back to the Docker version', () => {
    // #513: the rollback story is the export file plus the tagged Docker release, and both have to be
    // named, because neither is discoverable from the app.
    expect(notes).toMatch(/^## If you need to go back$/m)
    expect(notes).toContain('java-1.0.0')
    expect(notes).toContain('duty-tracker-export.json')
  })

  it('tells the reader how to uninstall, data or no data', () => {
    expect(notes).toMatch(/^## Uninstall$/m)
    // The `rm -rf` a user copies escapes the spaces; the prose above it does not. Accept either.
    expect(notes).toMatch(/~\/Applications\/Duty\\? Tracker\.app/)
    expect(notes).toMatch(/~\/Library\/Application\\? Support\/Duty\\? Tracker/)
  })
})

describe('every app release note', () => {
  it('has at least one, so this suite is not passing over an empty directory', () => {
    expect(appNotes().length).toBeGreaterThan(0)
  })

  it('leads with the same install command, so a patch release cannot become a changelog', () => {
    for (const { file, notes } of appNotes()) {
      const install = notes.indexOf(INSTALL)

      expect(install, `${file} does not carry the install command`).toBeGreaterThan(-1)
      expect(install, `${file} buries the install command under a section`).toBeLessThan(
        firstSection(notes)
      )
    }
  })
})
