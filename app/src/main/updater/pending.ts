import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { findApplicationBundle } from './install'
import {
  checkArchive,
  compareVersions,
  parseManifest,
  verifyManifestSignature,
  type UpdateManifest
} from './manifest'

/**
 * A staged update that outlives the launch that downloaded it (#507's second half).
 *
 * The staging directory the platform layer picks — the per-user Caches directory, where a
 * downloaded-but-not-yet-installed update belongs: the system may purge it, and a purge is
 * recovered by downloading again, never by installing something half-there. This module is the
 * record of what was staged: `pending.json` holds the full signed manifest the archive was
 * verified against, written only after the archive unpacked. Its presence is the marker that
 * staging finished; a directory without it is a download interrupted mid-way.
 *
 * Restoring trusts nothing in the directory: the manifest is parsed and its signature checked
 * again, the version must still be ahead of the running build, and the kept archive must still
 * match the manifest's size and checksum. Anything short of that discards the whole directory —
 * a cache the system (or a cleaner) emptied partially must not resurrect a bundle nobody verified.
 */

export interface PendingUpdate {
  readonly version: string
  readonly bundle: string
}

export interface PendingReadOptions {
  currentVersion: string
  publicKey: string
}

/** Records a staged archive's manifest; called only once the archive has unpacked. */
export function writePendingUpdate(directory: string, manifest: UpdateManifest): void {
  writeFileSync(join(directory, 'pending.json'), JSON.stringify(manifest))
}

/** Removes the whole staged update: archive, unpacked bundle and marker, whatever survived. */
export function discardPendingUpdate(directory: string): void {
  rmSync(directory, { recursive: true, force: true })
}

/**
 * The staged update in `directory`, re-validated against the running build, or `null` when there
 * is nothing trustworthy to install. A missing marker means nothing was ever staged and the
 * directory is left for the next stage to clear; a marker whose update no longer validates
 * discards the directory as it answers `null`.
 */
export function readPendingUpdate(directory: string, options: PendingReadOptions): PendingUpdate | null {
  if (!existsSync(join(directory, 'pending.json'))) {
    return null
  }

  try {
    const manifest = parseManifest(
      JSON.parse(readFileSync(join(directory, 'pending.json'), 'utf8')) as unknown
    )

    if (!verifyManifestSignature(manifest, options.publicKey)) {
      throw new Error('the pending manifest is not signed by the trusted key')
    }

    if (compareVersions(manifest.version, options.currentVersion) <= 0) {
      throw new Error('the pending update is not ahead of the running build')
    }

    if (checkArchive(readFileSync(join(directory, 'update.zip')), manifest) !== 'ok') {
      throw new Error('the pending archive no longer matches its manifest')
    }

    return { version: manifest.version, bundle: findApplicationBundle(join(directory, 'unpacked')) }
  } catch {
    discardPendingUpdate(directory)

    return null
  }
}
