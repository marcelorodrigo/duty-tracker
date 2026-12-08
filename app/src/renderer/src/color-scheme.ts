import { api, call } from '~/api'

/**
 * The renderer's one appearance reader (#597). It asks main for the stored preference and writes it
 * onto `<html data-color-scheme>`, which is the switch `tokens.css` keys `color-scheme` and
 * `light-dark()` on. It computes nothing: `system` stays `system`, and main already resolved the
 * native chrome before the window existed, so this read never decides the first frame.
 */
export async function readColorScheme(root: HTMLElement = document.documentElement): Promise<void> {
  const { preference } = await call(() => api().theme.get())

  root.dataset.colorScheme = preference
}
