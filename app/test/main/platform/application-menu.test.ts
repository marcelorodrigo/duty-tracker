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

interface BuiltMenuItem {
  label?: string
  role?: string
  click?: () => void
  submenu?: BuiltMenuItem[]
}

/** A row of the Help menu, read off the template the installer handed to Electron. */
function helpItem(label: string): BuiltMenuItem | undefined {
  const built = buildFromTemplate.mock.results.at(-1)?.value as { template: BuiltMenuItem[] }
  const help = built.template.find((item) => item.role === 'help')

  return help?.submenu?.find((item) => item.label === label)
}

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

    helpItem('Duty Tracker on GitHub')?.click?.()

    expect(openExternal).toHaveBeenCalledWith('https://github.com/marcelorodrigo/duty-tracker')
  })
})
