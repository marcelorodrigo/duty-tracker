/**
 * The renderer suite's happy-dom gap: the Popover API.
 *
 * `@ui-sdk/vue` places its popovers, dialogs, menus and selects in the top layer with the native
 * Popover API, and it deliberately does not shim it. happy-dom 21 does not implement the API, and
 * `@ui-sdk/core`'s capability check (`supportsTopLayer`) reads
 * `HTMLElement.prototype.showPopover`, so without these stubs every popup part in a test would take
 * the library's fallback path instead of the path a real Chromium takes.
 *
 * The four entries are the ones ui-sdk documents for framework tests. They are `??=` rather than
 * plain assignments because they are a stand-in, not an override: a happy-dom release that
 * implements the API takes over by itself. Nothing here is imported by the build — this file is a
 * test artefact, like `support/mock-bridge.ts`. The native behaviour (the top layer, the focus trap,
 * the inert background, Escape, the backdrop and focus return) is not emulated and is asserted in
 * `e2e/` against a real Chromium instead.
 */
HTMLElement.prototype.showPopover ??= function showPopover(): void {}
HTMLElement.prototype.hidePopover ??= function hidePopover(): void {}
Element.prototype.getAnimations ??= function getAnimations(): Animation[] {
  return []
}

document.head.append(
  Object.assign(document.createElement('style'), {
    // happy-dom applies its own `[popover]` rule from the HTML user-agent sheet, and a popup that is
    // not in the top layer would otherwise stay `display: none`.
    textContent: '[popover] { display: block !important }'
  })
)
