import { app, Menu, shell } from 'electron'
import { MIGRATION_GUIDE_URL, REPOSITORY_URL } from '../../contract/links'
import { applicationMenuTemplate } from './application-menu-template'

export interface ApplicationMenuOptions {
  isPackaged: boolean
  checkForUpdates(): void
}

/**
 * Installs the application menu and the About panel it opens (#506). The panel reads the version
 * from the running app, so About and the bundle a user downloaded cannot disagree.
 *
 * About stays the native panel and names the version only: the two addresses a user might want are
 * in Help beside it (#511), where they can be clicked, which a menu item can be and the panel's
 * credits cannot.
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
        },
        openMigrationGuide: () => {
          void shell.openExternal(MIGRATION_GUIDE_URL)
        }
      })
    )
  )
}
