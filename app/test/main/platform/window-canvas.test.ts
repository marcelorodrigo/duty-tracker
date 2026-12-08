import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WINDOW_CANVAS } from '../../../src/main/platform/window-canvas'

/**
 * The window's two canvas colours, read from the stylesheet main cannot load (#597). The module's
 * hexes are the sRGB form of `tokens.css`'s `--canvas` pair; a change to either side without the
 * other is a window that flashes or frames the wrong colour.
 */
const TOKENS = readFileSync(
  new URL('../../../src/renderer/src/assets/css/tokens.css', import.meta.url),
  'utf8'
)

function canvasPair(css: string): { light: string; dark: string } {
  const match = /--canvas:\s*light-dark\(\s*(oklch\([^)]*\))\s*,\s*(oklch\([^)]*\))\s*\)/.exec(css)

  if (match === null) {
    throw new Error('tokens.css no longer declares --canvas as one light-dark() pair')
  }

  return { light: oklchHex(match[1]!), dark: oklchHex(match[2]!) }
}

/** OKLCH → linear sRGB → gamma-encoded sRGB → the 8-bit hex Electron's backgroundColor takes. */
function oklchHex(oklch: string): string {
  const match = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/.exec(oklch)

  if (match === null) {
    throw new Error(`${oklch} is not an OKLCH colour`)
  }

  const [lightness, chroma, hue] = match.slice(1).map(Number) as [number, number, number]
  const radians = (hue * Math.PI) / 180
  const a = chroma * Math.cos(radians)
  const b = chroma * Math.sin(radians)

  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3

  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  ]

  return `#${linear
    .map((channel) => {
      const encoded = channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055

      return Math.min(255, Math.max(0, Math.round(encoded * 255)))
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
}

describe('the window canvas colours', () => {
  it('mirrors both --canvas values from tokens.css', () => {
    expect(WINDOW_CANVAS).toEqual(canvasPair(TOKENS))
  })
})
