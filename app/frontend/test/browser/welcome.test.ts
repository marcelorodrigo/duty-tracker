import '~/assets/css/main.css'
import { page, userEvent } from 'vitest/browser'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCHEDULED_PERIOD } from '../renderer/support/data'
import { success } from '../renderer/support/mock-bridge'
import {
  installDefaultBridge,
  mountApp,
  type MountedRenderer
} from './support/renderer'

/**
 * The off-call welcome page at the app's starting window size. The Go window options and this
 * viewport must agree on the 1080 px width; the Go parity test pins that, and these checks hold the
 * layout to it: the capped page fills the default sidebar's workspace and stays centered when the
 * sidebar is hidden rather than leaving a one-sided right gap.
 */
let mounted: MountedRenderer | undefined

function installOffCallBridge(): void {
  installDefaultBridge({
    'onCallPeriods:list': () =>
      success({
        content: [SCHEDULED_PERIOD],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1
      }),
    'onCallPeriods:get': () => success(SCHEDULED_PERIOD)
  })
}

function box(selector: string): DOMRect {
  const element = document.querySelector<HTMLElement>(selector)

  expect(element).not.toBeNull()

  return element!.getBoundingClientRect()
}

beforeEach(async () => {
  await page.viewport(1080, 800)
  window.localStorage.clear()
})

afterEach(async () => {
  mounted?.unmount()
  mounted = undefined
  await page.viewport(1280, 800)
})

describe('the off-call welcome page at the starting window size', () => {
  it('fills the default sidebar workspace at 1080 px', async () => {
    installOffCallBridge()
    mounted = await mountApp('/')

    expect(document.querySelector('h1')?.textContent?.trim()).toBe('Off call')

    const welcome = box('.app-welcome')
    const welcomePage = box('.app-welcome__page')

    expect(Math.abs(welcomePage.left - welcome.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(welcomePage.right - welcome.right)).toBeLessThanOrEqual(1)
  })

  it('balances the margins when the sidebar is hidden', async () => {
    installOffCallBridge()
    mounted = await mountApp('/')

    await userEvent.click(document.querySelector<HTMLElement>('[data-test="sidebar-collapse"]')!)
    await vi.waitFor(() => {
      expect(document.querySelector('[data-test="sidebar-expand"]')).not.toBeNull()
    })

    await vi.waitFor(() => {
      const welcome = box('.app-welcome')
      const welcomePage = box('.app-welcome__page')
      const leftGap = welcomePage.left - welcome.left
      const rightGap = welcome.right - welcomePage.right

      expect(leftGap).toBeGreaterThan(0)
      expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(1)
    })
  })
})
