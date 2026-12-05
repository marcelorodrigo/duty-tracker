import { describe, expect, it, vi } from 'vitest'

const { setAboutPanelOptions, setApplicationMenu, buildFromTemplate, openExternal, getVersion } =
  vi.hoisted(() => ({
    setAboutPanelOptions: vi.fn(),
    setApplicationMenu: vi.fn(),
    buildFromTemplate: vi.fn((template: unknown) => ({ template })),
    openExternal: vi.fn(async () => {}),
    getVersion: vi.fn(() => '1.4.2')
  }))

vi.mock('electron', () => ({
  app: { getVersion, setAboutPanelOptions },
  Menu: { setApplicationMenu, buildFromTemplate },
  shell: { openExternal }
}))

const { installApplicationMenu } = await import('../../../src/main/platform/application-menu')

describe('installApplicationMenu', () => {
  it('names the running version in the About panel', () => {
    installApplicationMenu({ isPackaged: true, checkForUpdates: vi.fn() })

    expect(setAboutPanelOptions).toHaveBeenCalledWith({
      applicationName: 'Duty Tracker',
      applicationVersion: '1.4.2',
      version: '1.4.2'
    })
  })

  it('installs the built template as the application menu', () => {
    installApplicationMenu({ isPackaged: true, checkForUpdates: vi.fn() })

    expect(buildFromTemplate).toHaveBeenCalledOnce()
    expect(setApplicationMenu).toHaveBeenCalledWith(buildFromTemplate.mock.results[0]?.value)
  })

  it('opens the repository in the browser rather than inside the window', () => {
    installApplicationMenu({ isPackaged: true, checkForUpdates: vi.fn() })

    const template = (buildFromTemplate.mock.results.at(-1)?.value as {
      template: { role?: string; submenu?: { label?: string; click?: () => void }[] }[]
    }).template
    const help = template.find((item) => item.role === 'help')

    help?.submenu?.[0]?.click?.()

    expect(openExternal).toHaveBeenCalledWith('https://github.com/marcelorodrigo/duty-tracker')
  })
})
