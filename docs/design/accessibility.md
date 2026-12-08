# Accessibility baseline

The map left this open — "clear that it matters, not yet clear where the boundary sits". This is the
boundary: the small set of rules a build must satisfy, and the two it must not spend time on because
the parts already own them. It adds no new design decision; every rule below follows from
[`tokens.md`](tokens.md), [`states.md`](states.md), [`screens.md`](screens.md) and
[`report.md`](report.md).

## Contrast

- **Text: 4.5 : 1.** `--ink` and `--muted` on `--canvas`, `--panel` and `--field`; a badge label on its
  own wash; `--ink` on `--hover`. These are the measured pairs in [`tokens.md`](tokens.md); the guard
  test that pins them lands with the cutover ([#586](https://github.com/marcelorodrigo/duty-tracker/issues/586)),
  so today they are documented, not enforced.
- **Non-text: 3 : 1.** `--rule-strong` for every control edge, `--focus` for the focus ring and the
  boundary of a non-text indicator. `--rule` is a divider, not a control.
- **A figure and its label clear 4.5 : 1**, including an `--attention` overtime figure on `--canvas`
  (4.91 : 1 light, 8.82 : 1 dark).
- **Colour is never the only carrier.** A status badge has its word; a capped day says `Capped at 15h`;
  an overtime figure sits under `Overtime`; an error says what failed. Remove every colour and the
  screen still reads.

## Focus and keyboard

- **A visible focus ring on every focusable thing**: 2 px `--focus`, 2 px offset. It is never removed,
  never replaced by the accent, and never suppressed because a pointer also works.
- **DOM order is reading order**, and the title-bar band contains nothing focusable, so the first Tab
  lands in the source list.
- **Tab reaches:** every destination row, the workspace's actions, the segment control, a table's
  header sort and its rows' links and row actions, every field, and the pinned total's label. A row's
  actions appear on hover **and** focus-within, so a keyboard never has to guess where they are.
- **The full keyboard map:** `⌘1..3` destinations, `⌘N` new period, `⌘,` Settings, `⌘K` quick open,
  `⌘W` close, `⌘Q` quit, `Tab`/`Shift+Tab`, `Enter`/`Space` to activate, `Escape` to close a sheet,
  `←`/`→` and `↑`/`↓` inside a part that owns them (segments, selects, the calendar), and the walk's
  `Enter`/`→` and `←`. Those accelerators are menu accelerators over `APP_COMMAND_CHANNEL` — there is
  no renderer `keydown` for an app shortcut ([`shell.md`](shell.md)).
- **A sheet traps focus and returns it** to the control that opened it. `Escape` and the backdrop close
  a non-destructive sheet; a pending destructive confirmation ignores both.
- **A toast is dismissable without a pointer.** The persistent failure toast carries a `Dismiss`
  button, Tab-reachable; the 4 s success toast carries no action at all and times out, so there is
  nothing to dismiss with either a pointer or a key ([`wrappers.md`](wrappers.md#the-toaster--createtoaster--toastregion)).
  The toast region does not steal focus.
- **A `Try again` is a real button** in the strip or panel, not a click target on a row.

## Names and semantics

- **Every icon-only control has an accessible name**, from the icon vocabulary's concept
  ([`wrappers.md`](wrappers.md#the-icon-vocabulary)): `AppIcon`'s `label`, or `aria-label` on the
  control. In the 64 px rail the row's tooltip and its accessible name are the same words.
- **A field's label is a `<label for>`** through `AppField`'s `name`, and its message is linked with
  `aria-describedby`; an invalid field sets `aria-invalid="true"`. A placeholder is never the label.
- **A table is a table**: `thead`/`tbody`/`tfoot`, `scope="col"`, no role overrides. A figure's column
  header is the header, not a visual-only caption.
- **The segment control is one control with three choices**, announced as such, not three links.
- **Live regions are deliberate, not everywhere:**
  - The walk's entry change is announced politely, once: `Entry 7 of 16. NL Allowances - Standby
    allowance. Sunday/Holiday. 4 December 2025. 24 hours.`
  - A failure strip and a failure toast are announced assertively; a loading line and a success toast
    are announced politely, or not at all where the change is visible.
  - The 150 ms `Loading…` line is a status message, not a spinner announcement.
- **The update notice's arrival is announced politely** in the reserved footer; it does not move focus.

## What a build must not do

- Do not add a skip link: there is one navigation landmark and the band has nothing focusable.
- Do not add a focus outline to a region that is not focusable, and do not make a row a link.
- Do not ship a hover-only affordance, a colour-only state, or a tooltip that carries the only copy of
  a value.
- Do not animate anything under `prefers-reduced-motion: reduce`; `base.css` resets it and there is no
  spinner to excuse.
- Do not reimplement what a ui-sdk part already does: the focus trap, inert background, `Escape`
  handling, select and calendar keyboard behaviour, and the disabled semantics come from the parts
  behind [`wrappers.md`](wrappers.md). A voiceover on the parts' internals is how a wrapper breaks them.

## Not covered here

The macOS shell's native surfaces — the menu, the traffic lights, the About panel — are AppKit's and
are not ours to label. Their placement and their reach are in [`shell.md`](shell.md).
