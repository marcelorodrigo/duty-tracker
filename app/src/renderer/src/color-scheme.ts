import { api, call } from '~/api'

export async function readColorScheme(root: HTMLElement = document.documentElement): Promise<void> {
  const { preference } = await call(() => api().theme.get())

  root.dataset.colorScheme = preference
}
