import type { UpdateOutcome } from './check'

/**
 * What the platform layer offers the rest of the app (#507). The menu and the tray call `check`, the
 * window's "Restart to update" button calls `restart`, and `start`/`dispose` own the launch check and
 * the 24-hour timer.
 *
 * It is an interface here rather than a platform import so the IPC layer and its suites can hold a
 * service without reaching for Electron.
 */
export interface UpdateService {
  /** `interactive` is a user who chose the menu item; a background check stays quiet unless ready. */
  check(options?: { interactive?: boolean }): void
  /** Swaps the staged bundle in and relaunches. A no-op when nothing is staged. */
  restart(): void
  /** The launch check and the 24-hour interval. */
  start(): void
  dispose(): void
}

/** The service suites that are not about updates get: it does nothing and needs no platform. */
export function noUpdateService(): UpdateService {
  return {
    check() {},
    restart() {},
    start() {},
    dispose() {}
  }
}

/** Exported for the platform tests that assert the outcome wording, not for production use. */
export type { UpdateOutcome }
