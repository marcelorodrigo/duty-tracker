import type { UpdateOutcome } from './check'

/**
 * What the platform layer offers the rest of the app (#507). The menu and the tray call `check`, the
 * window's "Restart to update" button and Settings → Data (#612) read `status`/`check`, and
 * `start`/`dispose` own the launch check and the 24-hour timer.
 *
 * It is an interface here rather than a platform import so the IPC layer and its suites can hold a
 * service without reaching for Electron.
 */
export interface UpdateStatus {
  /** The running build's version, the one the pane's `Version …` line names. */
  readonly version: string
  /** The staged build's version, or `null` while nothing waits to install. */
  readonly staged: string | null
}

export interface UpdateService {
  /**
   * `interactive` is a user who chose the menu item (a dialog may answer); a background check and
   * the settings pane's inline one stay quiet unless ready. The outcome is the answer for a caller
   * that will print it; the menu and tray ignore it.
   */
  check(options?: { interactive?: boolean }): Promise<UpdateOutcome>
  /** The pane's two versions. It never reaches the network, so mounting Settings costs nothing. */
  status(): UpdateStatus
  /** Swaps the staged bundle in and relaunches. A no-op when nothing is staged. */
  restart(): void
  /** The launch check and the 24-hour interval. */
  start(): void
  dispose(): void
}

/** The service suites that are not about updates get: it does nothing and needs no platform. */
export function noUpdateService(): UpdateService {
  return {
    check: async () => ({ kind: 'up-to-date', version: '0.0.0' }),
    status: () => ({ version: '0.0.0', staged: null }),
    restart() {},
    start() {},
    dispose() {}
  }
}
