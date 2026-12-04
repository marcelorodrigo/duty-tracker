/**
 * The OS clipboard, as the main process reaches it: one call that puts text there (#502).
 *
 * The port is declared here rather than beside its implementation because the real one is
 * Electron's, and only `platform/` may import Electron (`.dependency-cruiser.cjs`). `createHandlers`
 * takes a writer, the composition root passes `platform/clipboard.ts`, and a suite passes a
 * recorder — the same shape the clock and the calendar feed gateway have.
 */
export type ClipboardWriter = (text: string) => void
