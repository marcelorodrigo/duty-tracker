import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  discardPendingUpdate,
  readPendingUpdate,
  writePendingUpdate
} from '../../../src/main/updater/pending'
import { signingPayload, type UpdateManifest } from '../../../src/main/updater/manifest'

const keyPair = generateKeyPairSync('ed25519')
const stranger = generateKeyPairSync('ed25519')
const publicKey = keyPair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64')

const ARCHIVE = Buffer.from('the pending archive bytes')

const directories: string[] = []

function directory(): string {
  const created = mkdtempSync(join(tmpdir(), 'duty-tracker-pending-test-'))

  directories.push(created)

  return created
}

afterEach(() => {
  for (const created of directories.splice(0)) {
    rmSync(created, { recursive: true, force: true })
  }
})

function manifest(overrides: Partial<UpdateManifest> = {}, signingKey = keyPair.privateKey) {
  const unsigned = {
    version: '1.1.0',
    url: 'https://example.test/app.zip',
    size: ARCHIVE.byteLength,
    sha256: createHash('sha256').update(ARCHIVE).digest('hex'),
    ...overrides
  }

  return {
    ...unsigned,
    signature: sign(null, signingPayload({ ...unsigned, signature: '' }), signingKey).toString(
      'base64'
    )
  }
}

/** A staged directory as the platform stage leaves it: archive, one unpacked bundle, marker. */
function staged(
  overrides: Partial<UpdateManifest> = {},
  signingKey = keyPair.privateKey,
  archive: Buffer = ARCHIVE
): string {
  const created = directory()

  mkdirSync(join(created, 'unpacked', 'Duty Tracker.app'), { recursive: true })
  writeFileSync(join(created, 'update.zip'), archive)
  writePendingUpdate(created, manifest(overrides, signingKey))

  return created
}

describe('the pending update cache', () => {
  it('restores a staged update the marker, archive and bundle all vouch for', () => {
    const created = staged()

    expect(readPendingUpdate(created, { currentVersion: '1.0.0', publicKey })).toEqual({
      version: '1.1.0',
      bundle: join(created, 'unpacked', 'Duty Tracker.app')
    })
    expect(existsSync(created)).toBe(true)
  })

  it('answers null without touching a directory that was never staged', () => {
    const created = directory()

    writeFileSync(join(created, 'update.zip'), ARCHIVE)

    expect(readPendingUpdate(created, { currentVersion: '1.0.0', publicKey })).toBeNull()
    expect(existsSync(join(created, 'update.zip'))).toBe(true)
  })

  it('discards a pending update whose archive no longer matches its manifest', () => {
    const created = staged({}, keyPair.privateKey, Buffer.from('tampered bytes here!'))

    expect(readPendingUpdate(created, { currentVersion: '1.0.0', publicKey })).toBeNull()
    expect(existsSync(created)).toBe(false)
  })

  it('discards a pending manifest nobody trusted signed', () => {
    const created = staged({}, stranger.privateKey)

    expect(readPendingUpdate(created, { currentVersion: '1.0.0', publicKey })).toBeNull()
    expect(existsSync(created)).toBe(false)
  })

  it('discards a pending update the running build is already on', () => {
    const created = staged({ version: '1.0.0' })

    expect(readPendingUpdate(created, { currentVersion: '1.0.0', publicKey })).toBeNull()
    expect(existsSync(created)).toBe(false)
  })

  it('discards a pending update whose bundle is gone', () => {
    const created = staged()

    rmSync(join(created, 'unpacked'), { recursive: true, force: true })

    expect(readPendingUpdate(created, { currentVersion: '1.0.0', publicKey })).toBeNull()
    expect(existsSync(created)).toBe(false)
  })

  it('discards the whole directory when asked, marker and all', () => {
    const created = staged()

    discardPendingUpdate(created)

    expect(existsSync(created)).toBe(false)
  })
})
