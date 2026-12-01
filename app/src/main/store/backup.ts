import { copyFileSync, existsSync } from 'node:fs'
import type { Database } from './database'

/**
 * Copies the database file before a migration touches it, and returns the copy's path.
 *
 * The checkpoint comes first: in WAL mode the newest committed pages live in `<file>-wal` until a
 * checkpoint moves them, so copying the `.db` alone can back up a file that is missing the very
 * rows the upgrade is about to rewrite. `TRUNCATE` empties the WAL afterwards, which also keeps the
 * copy self-contained.
 *
 * A database at version 0 holds no data worth keeping, so the first run is not backed up.
 */
export function backUpBeforeMigrating(
  database: Database,
  file: string,
  version: number
): string | undefined {
  if (version === 0 || !existsSync(file)) {
    return undefined
  }

  database.exec('PRAGMA wal_checkpoint(TRUNCATE)')

  const backup = `${file}.v${version}.bak`
  copyFileSync(file, backup)

  return backup
}
