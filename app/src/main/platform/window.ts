import { BrowserWindow } from 'electron'
import { join } from 'node:path'
import { APP_ENTRY_URL } from './protocol-rules'
import { hardenWindow } from './security'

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
