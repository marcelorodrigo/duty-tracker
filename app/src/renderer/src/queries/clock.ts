import { defineQueryOptions } from '@pinia/colada'
import { api, call } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'

/**
 * The business wall clock, `'YYYY-MM-DDTHH:MM'`, answered by the main process (#500).
 *
 * Screens ask for it rather than calling `new Date()`: the renderer may not read the clock
 * (`eslint.config.mjs`), and a wall-clock value in the app is always the Europe/Amsterdam one the
 * store keeps. A cached minute is enough to label a period scheduled, active or past.
 */
export const nowQuery = defineQueryOptions({
  key: QUERY_KEYS.clock.root(),
  query: () => call(() => api().clock.now())
})
