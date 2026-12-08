/**
 * The two canvas colours main paints the window with (#597). Electron's `backgroundColor` takes a
 * colour string, not `light-dark()`, and main cannot read the stylesheet, so the values live here
 * and `test/main/platform/window-canvas.test.ts` reads `tokens.css` and fails if either drifts.
 *
 * The hexes are the sRGB form of the stylesheet's two `--canvas` OKLCH values, rounded to 8 bits.
 */
export const WINDOW_CANVAS = {
  light: '#f5f7f9',
  dark: '#171b1f'
} as const

/** The canvas matching `nativeTheme.shouldUseDarkColors`. */
export function windowCanvas(dark: boolean): string {
  return dark ? WINDOW_CANVAS.dark : WINDOW_CANVAS.light
}
