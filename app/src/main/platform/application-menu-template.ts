import type { MenuItemConstructorOptions } from 'electron'

/**
 * The application menu (#506): the standard macOS shape — app, Edit, View, Window, Help — with
 * About naming the running version and Check for Updates where a Mac user looks for it. Built as
 * data for the same reason the tray menu is: a suite can assert the structure without an app.
 */
export interface ApplicationMenuContext {
  /** Whether this is a packaged build; only then are the debugging items absent. */
  readonly isPackaged: boolean
  checkForUpdates(): void
  openHelp(): void
  /** The migration guide (#511), from Help; the first-run wizard links the same address. */
  openMigrationGuide(): void
}

/** The Edit and Window menus are Electron's own roles, so Quit, copy/paste and Minimize stay native. */
export function applicationMenuTemplate(
  context: ApplicationMenuContext
): MenuItemConstructorOptions[] {
  return [
    {
      label: 'Duty Tracker',
      submenu: [
        { role: 'about', label: 'About Duty Tracker' },
        { label: 'Check for Updates…', click: () => context.checkForUpdates() },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit Duty Tracker' }
      ]
    },
    { role: 'editMenu' },
    {
      // Not `viewMenu`: its Reload and Toggle Developer Tools items are a production app's
      // debugging back door. The zoom and full-screen roles stay, and the two development items
      // exist only in an unpackaged build.
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        ...(context.isPackaged
          ? []
          : [
              { type: 'separator' as const },
              { role: 'reload' as const },
              { role: 'toggleDevTools' as const }
            ]),
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: 'Migration Guide', click: () => context.openMigrationGuide() },
        { label: 'Duty Tracker on GitHub', click: () => context.openHelp() }
      ]
    }
  ]
}
