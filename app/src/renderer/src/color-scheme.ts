import { api, call } from '~/api'

/**
 * The renderer's one appearance reader (#597): it writes the stored preference onto
 * `<html data-color-scheme>` and computes nothing.
 */
export async function readColorScheme(root: HTMLElement = document.documentElement): Promise<void> {
  const { preference } = await call(() => api().theme.get())

  root.dataset.colorScheme = preference
}
