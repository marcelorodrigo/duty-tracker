# Design contract

The handoff-ready design for the rewrite of `app/src/renderer`: identity, tokens, the `App*` layer,
the screens, the state vocabulary and the report's exit. It is assembled from the tickets the
wayfinder map closed — [#576](https://github.com/marcelorodrigo/duty-tracker/issues/576) is the map,
and every document here names the ticket that decided its content.

This contract binds the build. Where it and the running app disagree, the app is wrong: the rewrite
implements this, and [`docs/cutover.md`](../cutover.md) is the order the cutover happens in
([#586](https://github.com/marcelorodrigo/duty-tracker/issues/586)). Where it and `doc/` disagree
about **compensation** — hours, allowances,
overtime, report content — `doc/` wins and the disagreement is a defect in this contract.
`CODING_STANDARDS.md` governs what any document may claim; these documents therefore describe the
contract the rewrite implements, never the behaviour of Nuxt UI screens that are about to be deleted.

## Read in this order

| Document | What it settles |
|---|---|
| [`identity.md`](identity.md) | The mark, the palette, the typeface, and every asset the bundle ships, with path and size. |
| [`tokens.md`](tokens.md) | The token contract as CSS: three tiers, the scheme switch, the import order, the contrast pairs, the `--ui-*` bridge. |
| [`density.md`](density.md) | The one density: sizes, the 4 px rhythm, radii, motion, the type rules. |
| [`wrappers.md`](wrappers.md) | The `App*` wrapper inventory, each prop surface, the variants, and the icon vocabulary. |
| [`screens.md`](screens.md) | The source list, the workspace, Settings, the sheets, the route map, and every page in `app/src/renderer/src/pages/` accounted for. |
| [`data-display.md`](data-display.md) | The table that replaces table chrome: anatomy, columns, widths, the sticky header, the pinned total. |
| [`states.md`](states.md) | The state table: loading, empty, errors, confirmations, the update notice, the copy voice. |
| [`report.md`](report.md) | The `Report` segment and the walk that replaces every form of export. |
| [`shell.md`](shell.md) | The macOS shell: window chrome, title-bar band, application menu, shortcuts, About, the theme before first paint. |
| [`accessibility.md`](accessibility.md) | The baseline: focus order, keyboard, names, contrast, announcements, reduced motion. |

`docs/adr/` holds the six decisions that are hard to reverse, in the repo's ADR format. Read those
before proposing a different shape; the contract above is the detail behind them.

## Sources

| Ticket | Decision it recorded |
|---|---|
| [#577](https://github.com/marcelorodrigo/duty-tracker/issues/577) | `@ui-sdk/vue` is headless parts; ~170 call sites collapse into about eight `App*` wrappers; the data display, icon map and date-time field are built, not adopted. |
| [#578](https://github.com/marcelorodrigo/duty-tracker/issues/578) | `hiddenInset` + `titleBarOverlay`, vibrancy refused, theme resolved in main before the window exists, every shortcut a menu accelerator over `APP_COMMAND_CHANNEL`. |
| [#579](https://github.com/marcelorodrigo/duty-tracker/issues/579) | The mark is the dial at fourteen hundred; tray, Dock icon and lockup are one drawing. |
| [#580](https://github.com/marcelorodrigo/duty-tracker/issues/580) | Beacon, set in IBM Plex Sans with IBM Plex Mono; decided on the figures. |
| [#581](https://github.com/marcelorodrigo/duty-tracker/issues/581) | Three stateless source-list destinations, one workspace with three segments, one designed table, `⌘4` dropped. |
| [#582](https://github.com/marcelorodrigo/duty-tracker/issues/582) | The state table, the 150 ms rule, two toasts, the copy voice. |
| [#583](https://github.com/marcelorodrigo/duty-tracker/issues/583) | The report is a walk with no state and no export. |
| [#584](https://github.com/marcelorodrigo/duty-tracker/issues/584) | One stylesheet, three tiers, `color-scheme` + `light-dark()`, `web.css` rethemed, six ADRs. |
| [#585](https://github.com/marcelorodrigo/duty-tracker/issues/585) | This contract, the tokens stylesheet and the ADRs. |
| [#588](https://github.com/marcelorodrigo/duty-tracker/issues/588) | Part 1 is a summary: the spec is amended, the report answer does not grow. |

The prototype sheets those tickets link live on throwaway branches (`prototype/identity-sheet`,
`prototype/palette-type-sheet`, `prototype/screen-ia`, `prototype/state-vocabulary`,
`prototype/report-walk`, `prototype/token-sheet`), never merged. They are evidence, not assets: no
path under `app/` reads them. The `.html` files under `docs/prototypes/` on those branches are the
sheets' source and are greppable; the `.png` files are renders of them.

## Outside this contract

- Any change to compensation rules, calculation output or the report's **content** — `doc/` binds it.
- The cutover itself and the test/CI fallout: decided separately, in
  [`docs/cutover.md`](../cutover.md) for [#586](https://github.com/marcelorodrigo/duty-tracker/issues/586).
- The first-run wizard's words and fields: its own ticket (#504 decided the screen; this contract
  fixes only the geometry — a 560 px column, the mark, no sidebar).
- The report's per-incident Part 1 against `doc/spec.md` § 6.2: resolved by amending the spec — the
  `Incidents` and `Earnings` segments are the per-incident view. See
  [`report.md`](report.md#the-spec-deviation-resolved) and
  [#588](https://github.com/marcelorodrigo/duty-tracker/issues/588).
- Windows and Linux: the bundle is `mac arm64` only.
- User-selectable palettes, accents, fonts or densities. One curated system ships.
- A design-tool pipeline: no Figma round-trip and no design-token JSON. `tokens.css` is the machine
  truth; these documents carry the rules tokens cannot.
