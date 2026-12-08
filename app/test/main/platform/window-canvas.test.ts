import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WINDOW_CANVAS } from '../../../src/main/platform/window-canvas'

/**
 * The window's two canvas colours, read from the stylesheet main cannot load (#597). Main holds the
 * exact strings `tokens.css` declares, so a change to either side without the other is a window that
 * flashes or frames the wrong colour.
 */
const TOKENS = readFileSync(
  new URL('../../../src/renderer/src/assets/css/tokens.css', import.meta.url),
  'utf8'
)

function canvasPair(css: string): { light: string; dark: string } {
  const match = /--canvas:\s*light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)/i.exec(css)

  if (match === null) {
    throw new Error('tokens.css no longer declares --canvas as one light-dark() pair of hexes')
  }

  return { light: match[1]!, dark: match[2]! }
}

describe('the window canvas colours', () => {
  it('mirrors both --canvas values from tokens.css', () => {
    expect(WINDOW_CANVAS).toEqual(canvasPair(TOKENS))
  })
})
