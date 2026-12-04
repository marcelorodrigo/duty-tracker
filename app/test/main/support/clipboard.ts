import type { ClipboardWriter } from '../../../src/main/gateway/clipboard'

/**
 * The clipboard as a Node suite sees it: a recorder, so a test can assert what the main process put
 * there without a window. `createHandlers` takes the writer as a parameter — the real one is
 * Electron's, and only `platform/clipboard.ts` may import that — so every other suite passes
 * `noopClipboard`.
 */
export function recordingClipboard(): { readonly written: string[], readonly writer: ClipboardWriter } {
  const written: string[] = []

  return {
    written,
    writer: async (text: string) => {
      written.push(text)
    }
  }
}

/** For the suites that answer every channel but do not copy anything. */
export const noopClipboard: ClipboardWriter = () => Promise.resolve()
