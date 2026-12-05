import { beforeEach, describe, expect, it, vi } from 'vitest'

class FakeWindow {
  static instances: FakeWindow[] = []
  static loadingNext = false

  visible = false
  focused = false
  minimized = false
  destroyed = false
  loading = false
  readonly sent: unknown[] = []
  readonly handlers = new Map<string, () => void>()
  readonly webContents = {
    setWindowOpenHandler: vi.fn(),
    on: vi.fn(),
    once: (event: string, listener: () => void) => {
      this.handlers.set(`webContents:${event}`, listener)
    },
    isLoading: () => this.loading,
    send: (_channel: string, payload: unknown) => {
      this.sent.push(payload)
    }
  }

  constructor() {
    this.loading = FakeWindow.loadingNext
    FakeWindow.instances.push(this)
  }

  once(event: string, listener: () => void): this {
    this.handlers.set(event, listener)

    return this
  }

  isVisible(): boolean {
    return this.visible
  }

  isFocused(): boolean {
    return this.focused
  }

  isMinimized(): boolean {
    return this.minimized
  }

  show(): void {
    this.visible = true
    this.focused = true
  }

  focus(): void {
    this.focused = true
  }

  restore(): void {
    this.minimized = false
  }

  hide(): void {
    this.visible = false
    this.focused = false
  }

  async loadURL(): Promise<void> {}

  close(): void {
    this.destroyed = true
    this.handlers.get('closed')?.()
  }
}

vi.mock('electron', () => ({
  BrowserWindow: FakeWindow,
  shell: { openExternal: vi.fn(async () => {}) }
}))

vi.mock('../../../src/main/platform/security', () => ({ hardenWindow: vi.fn() }))

const { createMainWindowController } = await import('../../../src/main/platform/window')

beforeEach(() => {
  FakeWindow.instances = []
  FakeWindow.loadingNext = false
})

describe('the main window controller', () => {
  it('creates the window and shows it when the page is ready', () => {
    const controller = createMainWindowController()

    controller.show()

    expect(FakeWindow.instances).toHaveLength(1)

    FakeWindow.instances[0]?.handlers.get('ready-to-show')?.()

    expect(FakeWindow.instances[0]?.visible).toBe(true)
    expect(FakeWindow.instances[0]?.focused).toBe(true)
  })

  it('reuses the window it already has', () => {
    const controller = createMainWindowController()

    controller.show()
    controller.show()

    expect(FakeWindow.instances).toHaveLength(1)
  })

  it('hides a visible window on toggle', () => {
    const controller = createMainWindowController()

    controller.show()
    FakeWindow.instances[0]?.handlers.get('ready-to-show')?.()
    controller.toggle()

    expect(FakeWindow.instances[0]?.visible).toBe(false)
  })

  it('brings a hidden window forward instead of hiding it', () => {
    const controller = createMainWindowController()

    controller.show()
    FakeWindow.instances[0]?.handlers.get('ready-to-show')?.()
    FakeWindow.instances[0]?.hide()
    controller.toggle()

    expect(FakeWindow.instances[0]?.visible).toBe(true)
    expect(FakeWindow.instances[0]?.focused).toBe(true)
  })

  it('creates a fresh window after the last one was closed', () => {
    const controller = createMainWindowController()

    controller.show()
    FakeWindow.instances[0]?.handlers.get('ready-to-show')?.()
    FakeWindow.instances[0]?.close()
    controller.show()
    FakeWindow.instances[1]?.handlers.get('ready-to-show')?.()

    expect(FakeWindow.instances).toHaveLength(2)
    expect(FakeWindow.instances[1]?.visible).toBe(true)
  })

  it('does not show a window the user hid before it was ready', () => {
    const controller = createMainWindowController()

    controller.show()
    // Visible is false until `ready-to-show`, so this goes through `open`; then the user hides.
    FakeWindow.instances[0]?.handlers.get('ready-to-show')?.()
    controller.toggle()
    FakeWindow.instances[0]?.handlers.get('ready-to-show')?.()

    expect(FakeWindow.instances[0]?.visible).toBe(false)
  })

  it('delivers a command to a loaded page immediately', () => {
    const controller = createMainWindowController()

    controller.show({ type: 'log-incident', periodId: 7 })

    expect(FakeWindow.instances[0]?.sent).toEqual([{ type: 'log-incident', periodId: 7 }])
  })

  it('waits for the page to load before delivering a command to a new window', () => {
    FakeWindow.loadingNext = true

    const controller = createMainWindowController()

    controller.show({ type: 'open-report', periodId: 3 })

    const window = FakeWindow.instances[0]

    if (window === undefined) {
      throw new Error('no window was created')
    }

    expect(window.sent).toEqual([])

    window.handlers.get('webContents:did-finish-load')?.()

    expect(window.sent).toEqual([{ type: 'open-report', periodId: 3 }])
  })
})

describe('the commands main sends on its own (#507)', () => {
  it('does not create a window just because an update became ready', () => {
    const controller = createMainWindowController()

    controller.send({ type: 'update-ready', version: '1.1.0' })

    expect(FakeWindow.instances).toHaveLength(0)
  })

  it('delivers a staged update to the window when one opens, so the banner survives a close', () => {
    const controller = createMainWindowController()

    controller.send({ type: 'update-ready', version: '1.1.0' })
    controller.show()

    expect(FakeWindow.instances[0]?.sent).toContainEqual({ type: 'update-ready', version: '1.1.0' })
  })

  it('does not replay a dismissed update when an existing window is simply reshown', () => {
    const controller = createMainWindowController()

    controller.show()
    controller.send({ type: 'update-ready', version: '1.1.0' })
    controller.toggle()
    controller.toggle()

    expect(FakeWindow.instances[0]?.sent).toEqual([{ type: 'update-ready', version: '1.1.0' }])
  })
})
