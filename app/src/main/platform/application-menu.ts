import { app, Menu, shell } from 'electron'
import { applicationMenuTemplate } from './application-menu-template'

const REPOSITORY_URL = 'https://github.com/marcelorodrigo/duty-tracker'

export interface ApplicationMenuOptions {
  isPackaged: boolean
  checkForUpdates(): void
}

/**
 * Installs the application menu and the About panel it opens (#506). The panel reads the version
 * from the running app, so About and the bundle a user downloaded cannot disagree.
 */
export function installApplicationMenu(options: ApplicationMenuOptions): void {
  const version = app.getVersion()

  app.setAboutPanelOptions({
    applicationName: 'Duty Tracker',
    applicationVersion: version,
    // macOS shows `applicationVersion` and, when a build number exists, `version` beside it; this
    // build has one number, so both say it.
    version
  })

  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      applicationMenuTemplate({
        isPackaged: options.isPackaged,
        checkForUpdates: options.checkForUpdates,
        openHelp: () => {
          void shell.openExternal(REPOSITORY_URL)
        }
      })
    )
  )
}
