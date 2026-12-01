import { app, BrowserWindow } from 'electron'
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
    createMainWindow()
  })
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
