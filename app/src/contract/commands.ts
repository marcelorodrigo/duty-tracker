import { z } from 'zod'

/**
 * The one channel that travels the other way (#506): commands the main process sends to the window
 * when the user acts in the tray or the application menu. Operations are request/answer; this is a
 * notification, so it has its own small schema rather than a fake operation name.
 *
 * Like the rest of `contract/`, this file imports neither Electron nor Node.
 */
export const APP_COMMAND_CHANNEL = 'app:command'

/**
 * What a menu-bar click asks the window to do. The command names a screen, not a renderer route:
 * the router's paths are the renderer's business, and this list is the part main and renderer agree
 * on.
 */
export const appCommandSchema = z.discriminatedUnion('type', [
  /** Open a period's screen with its log-incident dialog waiting. */
  z.object({ type: z.literal('log-incident'), periodId: z.int().positive() }),
  /** Open a period's report. */
  z.object({ type: z.literal('open-report'), periodId: z.int().positive() })
])

export type AppCommand = z.infer<typeof appCommandSchema>
