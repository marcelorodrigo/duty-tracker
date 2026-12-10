# The `App*` layer

`@ui-sdk/vue` is a headless *parts* library, not a component library, so the wrapper layer is not an
optimisation — it is the deliverable. Every screen consumes `App*` wrappers and never a part, a
Tailwind palette utility or a lucide import directly. A gap is filled from `@ui-sdk/core`, never from
a second UI library.

Decided by [#577](https://github.com/marcelorodrigo/duty-tracker/issues/577), with the variants and
their tokens from [#584](https://github.com/marcelorodrigo/duty-tracker/issues/584). Ten wrappers
and one toaster replace ~170 styled call sites across 15 files.

The inventory below is closed over every control a screen names. A screen that names a control it
lacks is a defect in this contract, not an implementation choice: the row's menu and a table's
sortable header are wrappers the way a button is.

Six rules hold for all of them:

- **A wrapper is the only place a component class is written.** Its classes live in `assets/css/app.css`
  and use the semantic tokens only.
- **Props are intent, not styling.** No wrapper takes a colour, a hex, an arbitrary size or a class.
- **`disabled` means disabled; `loading` means busy.** Busy sets `aria-busy="true"`, keeps the label
  and blocks activation; there is **no spinner** — [#582](https://github.com/marcelorodrigo/duty-tracker/issues/582)
  refused a spinner anywhere, which supersedes #577's "spinner + aria-busy".
- **A router link is a button with a `to`.** Twenty-five sites need it; the wrapper renders
  `RouterLink` when `to` is present and a `<button>` otherwise, and never wraps one inside the other.
- **Every icon-only control has an accessible name**, passed as `aria-label` or through `AppIcon`'s
  `label`.
- **A form error is inline; everything else is a toast.** `VALIDATION_FAILED` and a domain refusal
  carrying `details` go to the form through `fieldErrors`/`rethrowFieldFailure`; every other failure
  becomes one toast in the mutation through `reportFailure`. The contract in `app/AGENTS.md` survives
  the redesign unchanged.

## Inventory

### `AppButton` — from the `button` part

| | |
|---|---|
| Props | `variant?: 'primary' \| 'secondary' \| 'ghost' \| 'destructive'` (default `secondary`), `size?: 'default' \| 'compact'` (28 / 24 px), `disabled?`, `loading?`, `to?` (renders `RouterLink`), `icon?` (an `AppIcon` name, leading), `type?` |
| Drops | `color` (collapses to the four intents), `block`, `trailing`, `square` (square is inferred when the button has only an icon and an accessible name) |
| Variants on tokens | `primary`: fill `ink`, text `canvas`. `secondary`: edge `rule-strong`, text `ink`, hover fill `hover`. `ghost`: no edge, text `muted` → `ink`, hover fill `hover`. `destructive`: edge `err`, text `err`, hover `err-wash`. Disabled, all intents: text and edge `muted`, no hover, `cursor: not-allowed`. |

### `AppField` — from the `field` parts

| | |
|---|---|
| Props | `label`, `description?`, `name` (the input's `id`), `invalid?` |
| Slots | default (the control), `#error` (the message) |
| Drops | `error` and `hint` props: `FieldError` is composed, so the wrapper owns the slot and the 11 px `--err` message |
| States | resting edge `rule-strong` → focus `focus` → invalid `err`; fill `field` |

### `AppAlert` — built, no part

| | |
|---|---|
| Props | `tone: 'ok' \| 'attention' \| 'err' \| 'neutral'`, `title`, `description?` |
| Slots | `#actions` |
| Drops | `UAlert`'s icon-per-colour convention: the tone is a 2 px left edge on `panel` in the tone's own ink — `ok`, `attention`, `err` — with title `ink`, body `muted`. `neutral` has no severity ink, so its edge is `rule-strong`, the token already promised 3 : 1 against every surface. No automatic icon. |

### `AppBadge` — built, no part

| | |
|---|---|
| Props | `tone: 'ok' \| 'attention' \| 'err' \| 'neutral'`, `label` or the default slot |
| Variants on tokens | `{severity}` ink on `{severity}-wash`; `neutral` is `muted` on `panel`. Label 11 px, radius 6, padding 4 × 6. |

### `AppSegmentedControl` — from the `segmented-control` parts

| | |
|---|---|
| Props | `items: { value, label }[]`, `value`, `label` (the control's accessible name) |
| Emits | `change` with the chosen value; a choice that is already checked emits nothing |
| Owns | one control with one tab stop, the sliding indicator, the 24 px items in a 28 px track |
| Drops | the caller's markup: a screen names its choices and what choosing one means, never a part |

A segment control is a radio group, not a row of links: `←`/`→` move between choices and `Enter`
activates one. `docs/design/screens.md` makes it the only navigation inside a period workspace and
Settings' shape; both are child routes, so the control pushes the route and the route decides the
checked value.

### `AppDialog` — from the `dialog` parts

| | |
|---|---|
| Props | `open` (`v-model:open`), `dismissible` (default `true`), `title`, `size?: 'default' \| 'compact'` (the sheet's two widths) |
| Slots | default (body), `#footer` |
| Free from the part | focus trap, inert background, `Escape`, the backdrop, focus return |
| Focus | The primary control takes it by carrying `autofocus`; the part tries that attribute before the first focusable, so a body of fields does not take the first stop. The wrapper owns no button, so it cannot mark one itself. |
| Geometry | A sheet: `panel` on `scrim`, radius 14, a 1 px `rule` edge, 560 px for the period sheet (`default`) and 480 px for the incident sheet (`compact`), under the title-bar band with the rest of the window dimmed. Escape and the backdrop do nothing while a destructive confirmation is pending. |

### `AppIcon` — from `@lucide/vue`, per-icon imports

| | |
|---|---|
| Props | `name` (a key of the vocabulary below), `size?: 16 \| 20 \| 24 \| 32` (default 16), `label?` |
| Draws | `currentColor`, lucide, stroke 2. Without `label` it is `aria-hidden="true"`. |
| Consequence | A string-named icon passed as data stops working: Nuxt UI's `i-lucide-*` names and `@iconify-json/lucide`'s client bundle leave with it, and the vocabulary becomes an authored map. |

### `AppDateTimeField` — from the `date-input` and `time-input` parts

| | |
|---|---|
| Props | `modelValue` (`YYYY-MM-DDTHH:MM`, Amsterdam wall clock), `label`, `description?`, `invalid?`, `required?`, `disabled?`, `granularity?: 'day' \| 'minute'` (default `minute`) |
| Slots | `#error` |
| Composition | The calendar popup cannot carry time, so time is a second control beside the date. The date control is a `DateInput` at day granularity and its value is `YYYY-MM-DD`; the time control is a `TimeInput` at minute granularity with a 24-hour `hour-cycle` and its value is `HH:MM`. The wrapper joins them — `date` + `T` + `time` — into the stored `YYYY-MM-DDTHH:MM` wall clock, and keeps the time that is already set when the date changes. (`DateInput` could carry the whole pair at `granularity="minute"`, but a second control is what the reader types: one date, one time.) `granularity="day"` is the same wrapper for the holiday list: no time control, and the stored `YYYY-MM-DD` is the model. |
| Deletes | `@internationalized/date` and the `dateTimeOf`/`dateOf` adapters in `utils/dates.ts` |

### `AppDataDisplay` — built on a native `<table>`

| | |
|---|---|
| Props | `columns: { key, label, width?, align: 'start' \| 'end', figure?, sortable? }[]`, `rows`, `rowKey` (the row property that identifies it), `total?: { label, amount }`, `empty?: string`, `sort?: { key, direction }` |
| Slots | `#cell-{key}` (scoped: the row and the cell's value), `#row-actions` (scoped: the row) |
| Emits | `sort` with the column's key: a sortable header is a request, and the screen owns the order the operation applies |
| Owns | the 28 px sticky opaque header, 32 px rows, a 24 px group heading, hairline rules, truncation with a tooltip (never wrapping), hover wash, row actions on hover and focus-within, right-aligned tabular figures at 12 px, the total row, `empty` as one line at row height, and a sortable header's button and `aria-sort` |
| Does not own | paging, virtualising or filtering: a long list is the screen's, per [`data-display.md`](data-display.md#long-lists) |
| Semantics | a real `thead`/`tbody`/`tfoot` with `scope="col"` and no role overrides — the report's copy target and screen readers depend on it |

A cell the screen does not fill prints the row's own value for that column, and a value that is
missing — `null`, `undefined` or an empty string — prints `—`. A row carrying a `group` string is a
group heading across every column, which is how the report names its rate types. The total's amount
closes the display in the last column, and the row actions, when given, own their 44 px column after
it.

Anatomy, column widths and the degradation rules are in [`data-display.md`](data-display.md).

### `AppMenu` — from the `menu` parts

| | |
|---|---|
| Props | `label` (the icon-only trigger's accessible name), `items: { value, label, destructive? }[]`, `icon?` (default `chevron-right`) |
| Emits | `action` with the chosen item's value |
| Owns | the trigger's compact ghost shape, the popup's surface and the 28 px item rhythm; the part owns focus, arrow keys, typeahead, `Escape` and dismissal |
| Used by | a ledger row's `…`: `Open`, `Edit…`, `Delete…` (#611) |

### The toaster — `createToaster()` + `ToastRegion`

| | |
|---|---|
| API | `toast(message, options)` — callable outside a component; `reportFailure` / `reportSuccess` in `queries/` keep their names and become thin calls |
| Variants | **persistent failure** with a `Dismiss` action, one per surface (a second replaces the first); **4 s success**, label only, no full stop and no action — it times out rather than waiting to be closed |
| Copy | the three success acts are `Incident deleted`, `Period deleted` and the reset's `The app was reset`; `Restart`'s `Restarting…` is the update notice's own inline state, not a toast. There is no `Copied for MyHR` — the report is a walk. |

## The icon vocabulary

One authored map from concept to lucide glyph. `AppIcon`'s `name` is a key of it, so a glyph without
a concept does not exist and a concept without a glyph is a build error. Glyphs already in the app
keep their meaning; the source-list three are the contract's own, because a destination had no icon
before.

| Concept | Glyph | Used by |
|---|---|---|
| The current period | `clock` | source list `Current`, the tray's period label |
| The ledger of periods | `calendar-range` | source list `Periods` |
| Settings | `settings` | source list `Settings`, `⌘,` |
| Create | `plus` | `New period`, `Log incident`, the allowance grid's empty slot |
| Edit | `pencil` | `Edit`, the row's `Edit…` |
| Delete | `trash-2` | `Delete…`, every confirmation's destructive button |
| Retry or refresh | `refresh-cw` | `Try again`, the feed's `Refresh`, `Check for updates` |
| A staged update | `download` | the update notice and Settings → Data |
| Period active | `radio` | the status badge |
| Period scheduled | `calendar-clock` | the status badge |
| Period ended | `history` | the status badge |
| Capped standby day | `triangle-alert` | `Capped at 15h` |
| A holiday | `calendar-off` | the holidays column and the holiday sheet |
| Incident | `file-text` | the `Incidents` segment, the incident sheet |
| Earnings | `coins` | the `Earnings` segment and the pinned total's label |
| Report | `clipboard-list` | the `Report` segment and the walk |
| Information | `info` | an inline informational strip |
| A dead address | `file-question` | the not-found panel |
| Disclosure | `chevron-down`, `chevron-right` | a select, the row's `…` menu |
| Close | `x` | a sheet's close button, a toast's dismiss |
| Back / forward | `arrow-left`, `arrow-right` | the walk's `Back` / `Next`, a row's link |

Not in the vocabulary: `loader-circle` (no spinner exists), `alert-circle` (a failure is a panel or a
strip, never a floating icon), `save` and `shield-check` (a primary action's label carries it),
`clipboard-copy` (nothing is copied). A new concept needs a row here before a component may use it.

## What the layer deletes

`UApp`, `UHeader`, `UMain`, `UContainer`, `UColorModeButton`, the `@nuxt/ui` Vite plugin, its
`components.d.ts` generator (and the two tsconfig `include`s that depend on it), the
`@iconify-json/lucide` client bundle, and the `en_gb` locale provider — the theme control's label and
the en-GB date order need a new owner, which is the contract's dates rule plus `AppDateTimeField`.
The cutover order and the test fallout are
[#586](https://github.com/marcelorodrigo/duty-tracker/issues/586)'s.
