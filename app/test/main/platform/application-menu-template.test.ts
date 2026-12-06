import type { MenuItemConstructorOptions } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { applicationMenuTemplate } from '../../../src/main/platform/application-menu-template'

function context(isPackaged = true) {
  return { isPackaged, checkForUpdates: vi.fn(), openHelp: vi.fn(), openMigrationGuide: vi.fn() }
}

function submenu(item: MenuItemConstructorOptions): MenuItemConstructorOptions[] {
  return (item.submenu ?? []) as MenuItemConstructorOptions[]
}

describe('the application menu', () => {
  it('has the standard macOS shape', () => {
    const template = applicationMenuTemplate(context())

    expect(template.map((item) => item.label ?? item.role)).toEqual([
      'Duty Tracker',
      'editMenu',
      'View',
      'windowMenu',
      'help'
    ])
  })

  it('puts About first and Check for Updates beside it', () => {
    const template = applicationMenuTemplate(context())
    const appMenu = submenu(template[0] ?? {})

    expect(appMenu[0]).toMatchObject({ role: 'about', label: 'About Duty Tracker' })
    expect(appMenu[1]).toMatchObject({ label: 'Check for Updates…' })

    const handlers = context()
    const check = submenu(applicationMenuTemplate(handlers)[0] ?? {})[1]

    check?.click?.({} as never, undefined, {} as never)
    expect(handlers.checkForUpdates).toHaveBeenCalledOnce()
  })

  it('keeps Quit in the app menu, as macOS expects', () => {
    const appMenu = submenu(applicationMenuTemplate(context())[0] ?? {})

    expect(appMenu.at(-1)).toMatchObject({ role: 'quit', label: 'Quit Duty Tracker' })
  })

  it('offers the zoom and full-screen roles in a packaged build, without the debug items', () => {
    const view = submenu(applicationMenuTemplate(context(true))[2] ?? {})
    const roles = view.map((item) => item.role)

    expect(roles).toContain('zoomIn')
    expect(roles).toContain('togglefullscreen')
    expect(roles).not.toContain('reload')
    expect(roles).not.toContain('toggleDevTools')
  })

  it('keeps Reload and Developer Tools for an unpackaged build', () => {
    const roles = submenu(applicationMenuTemplate(context(false))[2] ?? {}).map((item) => item.role)

    expect(roles).toContain('reload')
    expect(roles).toContain('toggleDevTools')
  })

  it('opens the repository from Help', () => {
    const handlers = context()
    const help = submenu(applicationMenuTemplate(handlers)[4] ?? {})
    const link = help.find((item) => item.label === 'Duty Tracker on GitHub')

    link?.click?.({} as never, undefined, {} as never)
    expect(handlers.openHelp).toHaveBeenCalledOnce()
  })

  // The guide is the app's documentation (#511), so Help is where a user looks for it, and it sits
  // above the repository link because the guide answers a user's question and the repository is for
  // someone who already knows the project.
  it('offers the migration guide from Help, above the repository', () => {
    const handlers = context()
    const help = submenu(applicationMenuTemplate(handlers)[4] ?? {})

    expect(help.map((item) => item.label)).toEqual([
      'Migration Guide',
      'Duty Tracker on GitHub'
    ])

    const guide = help[0]

    guide?.click?.({} as never, undefined, {} as never)
    expect(handlers.openMigrationGuide).toHaveBeenCalledOnce()
    expect(handlers.openHelp).not.toHaveBeenCalled()
  })
})
