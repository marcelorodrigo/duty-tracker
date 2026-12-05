import { app, dialog } from 'electron'

/**
 * The self-updater's seam (#507). The menu and the tray can already offer the command; what they
 * call is this interface, and #507 replaces the placeholder with the real signed check.
 */
export interface UpdateChecker {
  /**
   * `interactive` is a user who chose the menu item and expects an answer even when nothing is due.
   * A background check passes `false`, so it stays quiet unless an update is ready.
   */
  check(options?: { interactive?: boolean }): void
}

/**
 * What this build can honestly say: there is no updater yet. It names the running version so the
 * dialog still answers the question a user opened it for.
 */
export function unavailableUpdateCheck(): UpdateChecker {
  return {
    check({ interactive = true } = {}) {
      if (!interactive) {
        return
      }

      void dialog.showMessageBox({
        type: 'info',
        title: 'Check for Updates',
        message: `Duty Tracker ${app.getVersion()}`,
        detail:
          'This build does not check for updates yet. Download the latest version from the project’s GitHub Releases page.'
      })
    }
  }
}
