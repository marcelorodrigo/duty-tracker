import { describe, expect, it, vi } from 'vitest'

const { showMessageBox, getVersion } = vi.hoisted(() => ({
  showMessageBox: vi.fn(async () => ({ response: 0 })),
  getVersion: vi.fn(() => '0.4.0')
}))

vi.mock('electron', () => ({ app: { getVersion }, dialog: { showMessageBox } }))

const { unavailableUpdateCheck } = await import('../../../src/main/platform/updates')

describe('the placeholder update check', () => {
  it('answers a user who asked, naming the running version', () => {
    unavailableUpdateCheck().check({ interactive: true })

    expect(showMessageBox).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Check for Updates',
        message: 'Duty Tracker 0.4.0'
      })
    )
  })

  it('stays silent in the background, because it has nothing to offer', () => {
    unavailableUpdateCheck().check({ interactive: false })

    expect(showMessageBox).not.toHaveBeenCalled()
  })
})
