import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import { APP_COMMAND_CHANNEL, type AppCommand } from '../../contract/commands'
import { APP_ENTRY_URL } from './protocol-rules'
import { hardenWindow } from './security'

/**
 * The one window the app keeps (#506). The tray, the application menu and a second launch all need
 * to bring it forward, and after the window is closed they need to be able to create it again — so
 * nobody else holds a `BrowserWindow` reference.
 */
export interface MainWindowController {
  /** Show and focus the window, creating it if it was closed; then deliver the command. */
  show(command?: AppCommand): void
  /** The tray's left click: hide a visible window, bring anything else forward. */
  toggle(): void
}

export function createMainWindowController(): MainWindowController {
  let window: BrowserWindow | null = null

  function open(): BrowserWindow {
    if (window === null) {
      const created = createMainWindow()

      // The window is closed by its own close button while the app stays alive in the tray; the
      // next show has to create a new one rather than call a destroyed object.
      created.once('closed', () => {
        window = null
      })
      window = created
    }

    if (window.isMinimized()) {
      window.restore()
    }

    window.show()
    window.focus()

    return window
  }

  return {
    show(command) {
      const current = open()

      if (command !== undefined) {
        sendWhenLoaded(current, command)
      }
    },

    toggle() {
      if (window !== null && window.isVisible() && window.isFocused()) {
        window.hide()

        return
      }

      open()
    }
  }
}

/**
 * The window is created and the command sent in the same turn, so the page may not have run yet.
 * `did-finish-load` is the point at which the renderer's modules have executed and `App` has
 * subscribed; sending earlier would be a message nobody heard.
 */
function sendWhenLoaded(window: BrowserWindow, command: AppCommand): void {
  const deliver = (): void => {
    window.webContents.send(APP_COMMAND_CHANNEL, command)
  }

  if (window.webContents.isLoading()) {
    window.webContents.once('did-finish-load', deliver)
  } else {
    deliver()
  }
}

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'Duty Tracker',
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // The four that matter: the renderer is untrusted code, and only the preload bridge
      // (#487) gives it a way to reach the main process.
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      webviewTag: false
    }
  })

  hardenWindow(window)

  window.once('ready-to-show', () => {
    window.show()
  })

  void window.loadURL(APP_ENTRY_URL)

  return window
}
