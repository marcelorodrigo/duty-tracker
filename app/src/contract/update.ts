import { z } from 'zod'

/**
 * What Settings → Data needs from the updater (#612): the version this build is, the version a
 * staged bundle would install, and the answer to a check asked for from the window.
 *
 * The staged version is `null` while nothing waits, so the pane can name a build without guessing
 * from a check it did not run: a background check may have staged one before the pane opened.
 */
export const updateStatusSchema = z.object({
  version: z.string().min(1),
  staged: z.string().min(1).nullable()
})

export type UpdateStatus = z.infer<typeof updateStatusSchema>

/**
 * The three answers the pane can print. `refused`, `offline`, `invalid` and `failed` are one kind
 * here because the pane says the same sentence for each — `Could not check for updates.` — and the
 * message below it is the reason. A check that found nothing newer is not a failure: it is the
 * `1.3.0 is the latest version` line.
 */
export const updateCheckResultSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('up-to-date'), version: z.string().min(1) }),
  z.object({ kind: z.literal('ready'), version: z.string().min(1) }),
  z.object({ kind: z.literal('failed'), message: z.string().min(1) })
])

export type UpdateCheckResult = z.infer<typeof updateCheckResultSchema>
