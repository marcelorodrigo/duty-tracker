import { app, BrowserWindow, dialog } from 'electron'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { systemClock } from '../domain/clock'
import { createHttpCalendarFeedGateway } from '../gateway/calendar-feed'
import { registerOperations } from '../ipc'
import { createHandlers } from '../ipc/handlers'
import { openStore, type Store } from '../store'
import { writeClipboard } from './clipboard'
import { electronRegistrar } from './ipc'
import { denyPermissions } from './permissions'
import { registerAppProtocol, registerAppScheme } from './protocol'
import { createMainWindow } from './window'

/** Composition root of the main process: every Electron call lives under `platform/`. */
export function start(): void {
  if (!app.requestSingleInstanceLock()) {
    app.quit()

    return
  }

  registerAppScheme()

  app.on('second-instance', focusExistingWindow)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  void app.whenReady().then(() => {
    denyPermissions()
    registerAppProtocol()

    const store = openStoreOrReport()

    if (store === undefined) {
      return
    }

    // Handlers before the window: a page that loads first would call a channel nobody listens on.
    app.once('will-quit', () => store.close())
    registerOperations(
      electronRegistrar(),
      createHandlers(store, systemClock(), createHttpCalendarFeedGateway(), writeClipboard)
    )
    createMainWindow()
  })
}

/**
 * Opens the store, or tells the user why it could not and quits. Letting the rejection escape would
 * leave the app running with no window and no message, and a store that cannot be opened is not
 * something the first-run flow (#504) can reach: it opens an empty or seed-only store, and this is the
 * one that will not open at all.
 */
function openStoreOrReport(): Store | undefined {
  const file = join(app.getPath('userData'), 'duty-tracker.db')

  try {
    // Electron hands out the userData path before the directory exists, and SQLite will not create
    // it.
    mkdirSync(dirname(file), { recursive: true })

    return openStore({ file })
  } catch (error) {
    console.error(`[startup] ${file} could not be opened`, error)

    dialog.showErrorBox(
      'Duty Tracker could not start',
      'Your database could not be opened or upgraded, so Duty Tracker has to close. Restart the app; if it fails again, restore the database from a backup.'
    )
    app.quit()

    return undefined
  }
}

function focusExistingWindow(): void {
  const [existing] = BrowserWindow.getAllWindows()

  if (existing === undefined) {
    // The window was closed but the app is still running (macOS keeps it alive): a second launch
    // has nothing to focus, so open the window the first launch should have produced.
    createMainWindow()

    return
  }

  if (existing.isMinimized()) {
    existing.restore()
  }

  existing.show()
  existing.focus()
}
