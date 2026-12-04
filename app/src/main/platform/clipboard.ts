import { clipboard } from 'electron'
import type { ClipboardWriter } from '../gateway/clipboard'

/**
 * The real clipboard (#502): Electron's, which is reachable from the main process only. The renderer
 * cannot write it — every renderer permission is denied and `electron` is a main-process import — so
 * this is the one place the app puts something on the clipboard.
 */
export const writeClipboard: ClipboardWriter = (text: string) => {
  clipboard.writeText(text)
}
