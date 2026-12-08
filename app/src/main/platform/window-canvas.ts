/**
 * The window's two canvas hexes (#597). Main cannot read `light-dark()`, so `tokens.css` carries
 * the same strings and `test/main/platform/window-canvas.test.ts` keeps the two in step.
 */
export const WINDOW_CANVAS = {
  light: '#f5f7f9',
  dark: '#171b1f'
} as const

export function windowCanvas(dark: boolean): string {
  return dark ? WINDOW_CANVAS.dark : WINDOW_CANVAS.light
}
