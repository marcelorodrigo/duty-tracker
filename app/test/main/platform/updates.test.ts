import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { UpdateManifest } from '../../../src/main/updater/manifest'
import { signingPayload } from '../../../src/main/updater/manifest'

const { app, showMessageBox } = vi.hoisted(() => {
  const fakeApp = {
    isPackaged: true,
    getVersion: () => '1.0.0',
    getPath: (name: string) => (name === 'exe' ? '/Applications/Duty Tracker.app/Contents/MacOS/Duty Tracker' : '/tmp'),
    quit: vi.fn()
  }

  return { app: fakeApp, showMessageBox: vi.fn(async () => ({ response: 1, checkboxChecked: false })) }
})

vi.mock('electron', () => ({ app, dialog: { showMessageBox } }))

const { createUpdateChecker, updateEligibility, bundlePathFromExecutable, UPDATE_CHECK_INTERVAL_MS } =
  await import('../../../src/main/platform/updates')

const keyPair = generateKeyPairSync('ed25519')
const publicKey = keyPair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
const ARCHIVE = Buffer.from('the archive')
const digest = createHash('sha256').update(ARCHIVE).digest('hex')

function manifest(overrides: Partial<UpdateManifest> = {}): UpdateManifest {
  const unsigned = {
    version: '1.1.0',
    url: 'https://example.test/app.zip',
    size: ARCHIVE.byteLength,
    sha256: digest,
    ...overrides
  }

  return {
    ...unsigned,
    signature: sign(null, signingPayload({ ...unsigned, signature: '' }), keyPair.privateKey).toString(
      'base64'
    )
  }
}

interface Harness {
  readonly checker: ReturnType<typeof createUpdateChecker>
  readonly notifyReady: ReturnType<typeof vi.fn>
  readonly install: ReturnType<typeof vi.fn>
  readonly fetchManifest: ReturnType<typeof vi.fn>
  readonly download: ReturnType<typeof vi.fn>
  readonly stage: ReturnType<typeof vi.fn>
  readonly schedule: ReturnType<typeof vi.fn>
  readonly unschedule: ReturnType<typeof vi.fn>
  readonly show: ReturnType<typeof vi.fn>
}

function harness(
  overrides: {
    eligibility?: ReturnType<typeof updateEligibility> | { eligible: true }
    manifest?: UpdateManifest
    downloadError?: Error
  } = {}
): Harness {
  const notifyReady = vi.fn()
  const install = vi.fn()
  const fetchManifest = vi.fn(async () => overrides.manifest ?? manifest())
  const download = vi.fn(async () => {
    if (overrides.downloadError !== undefined) {
      throw overrides.downloadError
    }

    return ARCHIVE
  })
  const stage = vi.fn(async () => '/tmp/staged/Duty Tracker.app')
  const schedule = vi.fn(() => ({ unref: vi.fn() }) as unknown as ReturnType<typeof setInterval>)
  const unschedule = vi.fn()
  const show = vi.fn(async () => ({ response: 1, checkboxChecked: false }))

  return {
    notifyReady,
    install,
    fetchManifest,
    download,
    stage,
    schedule,
    unschedule,
    show,
    checker: createUpdateChecker({
      currentVersion: '1.0.0',
      eligibility: overrides.eligibility ?? { eligible: true },
      source: { fetchManifest, download },
      publicKey,
      stage,
      notifyReady,
      install,
      showMessageBox: show,
      setInterval: schedule,
      clearInterval: unschedule,
      log: vi.fn()
    })
  }
}

describe('the update checker', () => {
  it('stages a signed update in the background and tells the window, without a dialog', async () => {
    const test = harness()

    test.checker.check({ interactive: false })

    await vi.waitFor(() => expect(test.notifyReady).toHaveBeenCalledWith('1.1.0'))
    expect(test.stage).toHaveBeenCalledOnce()
    expect(test.show).not.toHaveBeenCalled()
  })

  it('offers a restart but makes Later the default, so no form is lost to a stray Return', async () => {
    const test = harness()

    test.checker.check({ interactive: true })

    await vi.waitFor(() => expect(test.show).toHaveBeenCalled())
    expect(test.show).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Update ready',
        buttons: ['Restart to update', 'Later'],
        defaultId: 1,
        cancelId: 1
      })
    )
    // The harness answers "Later": nothing is swapped under the user.
    expect(test.install).not.toHaveBeenCalled()
  })

  it('installs when the user picks Restart', async () => {
    const test = harness()

    test.show.mockResolvedValue({ response: 0, checkboxChecked: false })
    test.checker.check({ interactive: true })

    await vi.waitFor(() => expect(test.install).toHaveBeenCalledWith('/tmp/staged/Duty Tracker.app'))
  })

  it('restart() is the banner’s path to the staged bundle', async () => {
    const test = harness()

    test.checker.check({ interactive: false })
    await vi.waitFor(() => expect(test.notifyReady).toHaveBeenCalled())

    expect(test.install).not.toHaveBeenCalled()

    test.checker.restart()

    expect(test.install).toHaveBeenCalledWith('/tmp/staged/Duty Tracker.app')
  })

  it('keeps one restart dialog while the launch check and a menu click overlap', async () => {
    const test = harness()
    let answer: ((value: { response: number; checkboxChecked: boolean }) => void) | undefined

    test.show.mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve
        })
    )

    test.checker.check({ interactive: true })
    await vi.waitFor(() => expect(test.show).toHaveBeenCalledOnce())

    test.checker.check({ interactive: true })
    await Promise.resolve()

    expect(test.show).toHaveBeenCalledOnce()

    answer?.({ response: 1, checkboxChecked: false })
    test.show.mockImplementation(async () => ({ response: 1, checkboxChecked: false }))

    // Once the dialog has resolved the next check is allowed to offer the update again.
    await vi.waitFor(() => {
      test.checker.check({ interactive: true })
      expect(test.show).toHaveBeenCalledTimes(2)
    })
  })

  it('starts the swap once, even when the menu and the banner both ask', async () => {
    const test = harness()

    test.checker.check({ interactive: false })
    await vi.waitFor(() => expect(test.notifyReady).toHaveBeenCalled())

    test.checker.restart()
    test.checker.restart()

    expect(test.install).toHaveBeenCalledOnce()
  })

  it('allows a retry when the installer fails to start', async () => {
    const test = harness()

    test.checker.check({ interactive: false })
    await vi.waitFor(() => expect(test.notifyReady).toHaveBeenCalled())

    test.install.mockImplementationOnce(() => {
      throw new Error('the replacement script could not be written')
    })

    expect(() => test.checker.restart()).toThrow('the replacement script could not be written')

    test.checker.restart()

    expect(test.install).toHaveBeenCalledTimes(2)
  })

  it('does not download the update again when a second check arrives while one is staged', async () => {
    const test = harness()

    test.checker.check({ interactive: false })
    await vi.waitFor(() => expect(test.notifyReady).toHaveBeenCalled())

    test.checker.check({ interactive: false })

    await vi.waitFor(() => expect(test.show).not.toHaveBeenCalled())
    expect(test.fetchManifest).toHaveBeenCalledOnce()
    expect(test.download).toHaveBeenCalledOnce()
  })

  it('explains a non-writable install instead of failing silently', async () => {
    const test = harness({
      eligibility: {
        eligible: false,
        reason: 'read-only',
        detail: 'Move Duty Tracker.app to ~/Applications'
      }
    })

    test.checker.check({ interactive: true })

    await vi.waitFor(() => expect(test.show).toHaveBeenCalled())
    expect(test.show).toHaveBeenCalledWith(
      expect.objectContaining({ detail: 'Move Duty Tracker.app to ~/Applications' })
    )
    expect(test.fetchManifest).not.toHaveBeenCalled()
  })

  it('stays quiet about an ineligible install in the background', async () => {
    const test = harness({
      eligibility: { eligible: false, reason: 'development', detail: 'development build' }
    })

    test.checker.check({ interactive: false })

    await vi.waitFor(() => expect(test.fetchManifest).not.toHaveBeenCalled())
    expect(test.show).not.toHaveBeenCalled()
  })

  it('reports an unreachable update source when the user asked, and never installs', async () => {
    const test = harness()
    test.fetchManifest.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'))

    test.checker.check({ interactive: true })

    await vi.waitFor(() =>
      expect(test.show).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Check for Updates',
          message: 'Duty Tracker could not check for updates'
        })
      )
    )
    expect(test.install).not.toHaveBeenCalled()
  })

  it('reports a discarded update when the user asked, and never installs', async () => {
    const stranger = generateKeyPairSync('ed25519')
    const forged = manifest()
    const strangerSignature = sign(
      null,
      signingPayload(forged),
      stranger.privateKey
    ).toString('base64')
    const test = harness({ manifest: { ...forged, signature: strangerSignature } })

    test.checker.check({ interactive: true })

    await vi.waitFor(() =>
      expect(test.show).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Update discarded' })
      )
    )
    expect(test.stage).not.toHaveBeenCalled()
    expect(test.notifyReady).not.toHaveBeenCalled()
  })

  it('tells an interactive user that a downgrade was refused', async () => {
    const test = harness({ manifest: manifest({ version: '0.9.0' }) })

    test.checker.check({ interactive: true })

    await vi.waitFor(() =>
      expect(test.show).toHaveBeenCalledWith(
        expect.objectContaining({ detail: expect.stringContaining('will not downgrade') })
      )
    )
  })

  it('answers the running version and, once staged, the version waiting', async () => {
    const test = harness()

    expect(test.checker.status()).toEqual({ version: '1.0.0', staged: null })

    await test.checker.check({ interactive: false })

    // The pane says `1.1.0 is ready` from this, even when it never saw the notification.
    expect(test.checker.status()).toEqual({ version: '1.0.0', staged: '1.1.0' })
  })

  it('answers a quiet check with its outcome, so a caller can print it', async () => {
    const test = harness({ manifest: manifest({ version: '1.0.0' }) })

    await expect(test.checker.check({ interactive: false })).resolves.toEqual({
      kind: 'up-to-date',
      version: '1.0.0'
    })
    expect(test.show).not.toHaveBeenCalled()
  })

  it('checks on launch and every 24 hours, and stops when disposed', async () => {
    const test = harness({ manifest: manifest({ version: '1.0.0' }) })

    test.checker.start()

    await vi.waitFor(() => expect(test.fetchManifest).toHaveBeenCalledOnce())
    expect(test.schedule).toHaveBeenCalledWith(expect.any(Function), UPDATE_CHECK_INTERVAL_MS)

    const scheduled = test.schedule.mock.calls[0]?.[0] as () => void

    // Poll the scheduled callback rather than sleeping: a check already in flight is shared by
    // design, so the first attempts may not reach the source until the launch check has finished.
    await vi.waitFor(() => {
      scheduled()
      expect(test.fetchManifest).toHaveBeenCalledTimes(2)
    })

    test.checker.dispose()

    expect(test.unschedule).toHaveBeenCalled()
  })
})

describe('update eligibility', () => {
  const writable = () => true
  const readOnly = () => false

  it('is unavailable in a development build, where there is no bundle to replace', () => {
    const result = updateEligibility({
      isPackaged: false,
      platform: 'darwin',
      bundlePath: '/Applications/Duty Tracker.app',
      canWrite: writable
    })

    expect(result).toMatchObject({ eligible: false, reason: 'development' })
  })

  it('is unavailable on a platform the updater does not handle yet', () => {
    const result = updateEligibility({
      isPackaged: true,
      platform: 'win32',
      bundlePath: 'C:\\Applications\\Duty Tracker',
      canWrite: writable
    })

    expect(result).toMatchObject({ eligible: false, reason: 'unsupported-platform' })
  })

  it('names the folder and the fix when the install location is read-only', () => {
    const result = updateEligibility({
      isPackaged: true,
      platform: 'darwin',
      bundlePath: '/Applications/Duty Tracker.app',
      canWrite: readOnly
    })

    expect(result).toMatchObject({ eligible: false, reason: 'read-only' })

    if (!result.eligible) {
      expect(result.detail).toContain('/Applications')
      expect(result.detail).toContain('~/Applications')
    }
  })

  it('is eligible when the bundle sits in a folder the account owns', () => {
    expect(
      updateEligibility({
        isPackaged: true,
        platform: 'darwin',
        bundlePath: '/Users/someone/Applications/Duty Tracker.app',
        canWrite: writable
      })
    ).toEqual({ eligible: true })
  })

  it('finds the .app around the executable macOS launches', () => {
    expect(
      bundlePathFromExecutable(
        '/Users/someone/Applications/Duty Tracker.app/Contents/MacOS/Duty Tracker'
      )
    ).toBe('/Users/someone/Applications/Duty Tracker.app')
  })
})
