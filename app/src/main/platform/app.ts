import { app, BrowserWindow } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { registerOperations } from '../ipc'
import { createHandlers } from '../ipc/handlers'
import { openStore } from '../store'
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

    const store = openStore({ file: join(userDataDirectory(), 'duty-tracker.db') })

    app.once('will-quit', () => store.close())
    registerOperations(electronRegistrar(), createHandlers(store))
    createMainWindow()
  })
}

/** Electron hands out the userData path before the directory exists, and SQLite will not create it. */
function userDataDirectory(): string {
  const directory = app.getPath('userData')
  mkdirSync(directory, { recursive: true })

  return directory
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
