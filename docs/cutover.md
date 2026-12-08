# The renderer cutover order

In what order the renderer is rewritten, and what has to be true before `@nuxt/ui` leaves
`package.json`. Decided by [#586](https://github.com/marcelorodrigo/duty-tracker/issues/586), the
cutover ticket of the design-contract map
([#576](https://github.com/marcelorodrigo/duty-tracker/issues/576)); the contract it builds to is
[`docs/design/`](design/README.md).

## The constraint that fixes the shape

Two facts make the order nearly forced.

- **No stylesheet serves both renderers.** `tokens.css` clears `--color-*`, `--text-*`, `--radius-*`
  and `--font-*` and declares the attribute-based `dark` variant; `@nuxt/ui` declares the same
  namespaces and the class-based variant. Imported together, one silently breaks the other
  ([`design/tokens.md`](design/tokens.md#files-and-the-import-order)). So the stylesheet cannot be
  flipped while one old screen remains, and it cannot stay while the new shell renders.
- **The shell and the route map change together.** The source list replaces the header, `/past`
  becomes `/periods`, the feed moves into Settings, and two form routes become sheets
  ([`design/screens.md`](design/screens.md#the-route-map)). A screen cannot be ported into a route
  tree that does not exist yet, and the tree cannot exist before the shell does.

Together they mean **the renderer is rewritten in one change**, not screen by screen. What *can* be
ordered is everything around it: the test harness, the pure deletions, the main-process work, the
assets, and the wrapper layer. That is the plan below.

**Merge policy.** Steps 1–5 and step 7 are ordinary pull requests to `master` and replace no screen.
Step 6 is the rewrite; it is the change that replaces the window, and it is the only step that has to
wait for a visual pass. No `v*` tag is cut while step 6 is unmerged.

## The order

| # | Step | What it proves | What it deletes |
|---|---|---|---|
| 1 | The test DOM learns the Popover API is absent | ui-sdk's documented stubs are the only shim; `src/` has none | — |
| 2 | The clipboard chain leaves | the IPC surface shrinks and the goldens do not move | the whole `clipboard:write` chain, `myhrSheet()` and the `Copy for MyHR` action |
| 3 | The theme preference joins the spine | SQLite → main → Chromium, resolved before the first window exists | the fixed `backgroundColor: '#ffffff'` |
| 4 | Identity, type and the icon vocabulary | one drawing family across tray, Dock and window; every icon is a named concept | `engineer-{light,dark}.svg` and the string-named icon convention |
| 5 | The `App*` layer exists | each wrapper's contract, testable without a look | nothing yet; the form models keep `@internationalized/date` until step 6 adopts the date field |
| 6 | **The rewrite** — shell, routes, screens, the walk, the stylesheet | the token contract compiles and every screen renders against it | every Nuxt UI screen, three routes, the date adapter layer, the e2e selectors |
| 7 | `@nuxt/ui` leaves | the build produces the stylesheet without its Vite plugin and loses no rule | the dependency, the plugin call, the icon client bundle, `components.d.ts` and its includes |

Rows 3–5 are contract prerequisites rather than hazards in the issue: step 6 cannot be built without
the theme preference, the assets or the wrappers. They are in the order because they unblock the
rewrite, not because the issue names them.

---

### Step 1 — The test DOM learns the Popover API is absent

`@ui-sdk/vue` popups use the native Popover API (`showPopover`/`hidePopover`, the top layer).
happy-dom 21 does not implement it, the library will not shim it, and a real browser is the only
place the native path can be exercised.

- Add `test/renderer/support/environment.ts`, the renderer project's `setupFiles` entry in
  `vitest.config.mts`, carrying the four stubs ui-sdk documents for framework tests:
  `HTMLElement.prototype.showPopover ??= () => {}`, `hidePopover ??= () => {}`,
  `Element.prototype.getAnimations ??= () => []`, and the `[popover] { display: block !important }`
  style. The `??=` form means a happy-dom release that implements the API takes over automatically.
- Nothing in `src/` may define either method. The stubs are a test environment artefact, like
  `support/mock-bridge.ts`, and they are never imported by the build.

**Proves:** the stub is a test-only artefact and the renderer suite can mount a popup part. The first
real exercise is the dialog suite in step 5, which mounts `AppDialog` in happy-dom. The native
behaviours — focus trap, inert background, Escape, backdrop, focus return — are not asserted here;
they move to `e2e/` in step 6 where a real Chromium provides them. **Deletes:** nothing.

### Step 2 — The clipboard chain leaves

[#583](https://github.com/marcelorodrigo/duty-tracker/issues/583) decided the app has no clipboard
write; the code still carries the chain from #502, so this step deletes it. It is a deletion, not a
port, so it can land while the old report screen is still on Nuxt UI.

- Delete `clipboard:write` from `src/contract/operations.ts` and `src/contract/names.ts`. The
  preload method is generated from `operationNames` (`src/preload/bridge.ts`), so it disappears with
  the contract entry; there is no preload file to edit and no second `invoke`.
- Delete its wiring in `src/main/ipc/handlers.ts` — the `createHandlers` parameter and the handler —
  `src/main/gateway/clipboard.ts`, `src/main/platform/clipboard.ts`, and the writer argument in
  `src/main/platform/app.ts`.
- Delete `src/renderer/src/queries/clipboard.ts`, `src/renderer/src/composables/useReportCopy.ts`,
  and `myhrSheet()` from `src/renderer/src/utils/myhr.ts`, together with that function's
  `formatDateShort`/`formatDateTime` imports and the module doc block that describes the sheet.
  `STANDBY_PLAN`, `OVERTIME_PLAN`, `standbyOptionLabel` and `overtimeOptionLabel` stay; the walk
  prints them in step 6.
- Delete `test/renderer/myhr-sheet.test.ts`, the copy case in `test/renderer/report.test.ts`, the
  copy case in `test/renderer/composables.test.ts`, `test/main/ipc/clipboard.test.ts`,
  `test/main/support/clipboard.ts`, the `noopClipboard` argument at every `createHandlers(...)` call
  (`test/main/golden/replay.ts` and the nine `test/main/ipc/*.test.ts` suites that construct
  handlers), and the `platform/clipboard` mock in `test/main/platform/app.test.ts`.
- Remove the `Copy for MyHR` button from `src/renderer/src/pages/ReportPage.vue`, with the
  `useReportCopy` import and its `copyReport` handler. The action slot stays empty until step 6 puts
  `Enter in MyHR` there.

**Proves:** `pnpm arch`, typecheck and the goldens are untouched by an operation's removal, and a
grep for `clipboard` under `app/src/` and `app/test/` returns nothing. **Deletes a user-visible
button:** from this step until step 6 the report has no action in its slot. The walk's `Enter in
MyHR` takes the slot in step 6; the cutover accepts the gap because the replacement needs the sheet
that does not exist yet, and the deletion is worth reviewing on its own.

### Step 3 — The theme preference joins the spine

[ADR-0002](adr/0002-theme-preference-in-sqlite.md) decided the three-state preference lives in the
store as `TEXT`. Nothing reads or writes it today.

- Add the preference to the settings records and its read/write operation to the contract, as
  `system` | `light` | `dark` text. The main process applies it to `nativeTheme.themeSource` in the
  same turn as the write, and reads it in `whenReady()` **before** the first `BrowserWindow` exists.
- Derive `backgroundColor` from `nativeTheme.shouldUseDarkColors` in
  `src/main/platform/window.ts`, repaint it on the `updated` event, and keep the two canvas values in
  one main-process module with a test that reads them from `tokens.css`.
- The renderer gets one reader that writes `<html data-color-scheme>`; it computes nothing. Until
  step 6 the attribute is inert, and the existing `UColorModeButton` still owns the visible toggle.

**Proves:** the one-way sync the contract promises — SQLite → main → Chromium → CSS — including the
case that matters, a launch with a stored `dark`. **Deletes** the hard-coded `#ffffff` background and
the idea that the renderer resolves a scheme.

### Step 4 — Identity, type and the icon vocabulary

The assets [`design/identity.md`](design/identity.md) names do not exist yet. They can arrive before
the look that uses them, because the current header and tray keep working with them.

- Change the `HANDS` array in `scripts/make-tray-icons.mjs` to the two-o'clock hand
  (`{ x2: 11.46, y2: 6.0, width: 1.5 }`, one entry instead of today's two); `RADIUS = 6.4`,
  `STROKE = 1.5` and the rasteriser already match. Commit the regenerated `resources/tray/*.png`.
- Add `build/icon.png` (1024 × 1024, full-bleed). electron-builder 26 discovers
  `<buildResources>/icon.png` and writes the `.icns`, so the Dock stops showing Electron's icon and
  `electron-builder.json` needs no change.
- Replace `AppLogo.vue` with the one inline 20 px SVG; delete `assets/engineer-light.svg` and
  `assets/engineer-dark.svg`.
- Add `@lucide/vue` and the authored icon map behind `AppIcon`: `name` is a key of the vocabulary, so
  a concept without a glyph is a type or build error and a glyph without a concept does not exist.
- Add `assets/fonts/` (Plex Sans, Plex Mono 400/500, `OFL-IBM-Plex.txt`) and `assets/css/fonts.css`
  with its `@font-face` rules. The file is committed but not imported until step 6, the same way
  `tokens.css` was committed in #585.

**Proves:** `pnpm icons:tray` reproduces the committed PNGs byte for byte, the icon map is total, and
the packaged bundle carries the new icon. **Deletes** the two stock SVGs and the `i-lucide-*`
convention inside components (the icon client bundle itself survives until step 7).

### Step 5 — The `App*` layer exists

[`design/wrappers.md`](design/wrappers.md) defines eight wrappers and a toaster. Step 4 added
`AppIcon`; build the other seven here, behind the old screens, each with its own suite.

- `AppButton`, `AppField`, `AppAlert`, `AppBadge`, `AppDialog`, `AppDateTimeField`, `AppDataDisplay`,
  and `createToaster()` + `ToastRegion`. Classes live in `assets/css/app.css`, which is committed but
  not imported until step 6.
- `AppDateTimeField` joins a `DateInput` at day granularity with a `TimeInput` at minute granularity
  into the stored `YYYY-MM-DDTHH:MM`; it keeps the time when the date changes. It renders the two
  parts with `locale="en-GB"` and a 24-hour `hour-cycle` — internal detail, not new wrapper props
  — which is where the date order now lives, and a test pins the order and the twenty-four-hour
  clock. Either composition lets `@internationalized/date` go, because both parts bind strings; the
  contract chooses two controls because that is what the reader types.
- `AppIcon` replaces every string-named icon passed as data.

**Proves:** the wrapper contracts — `disabled` versus `loading`, `to` rendering a router link, the
inline field error, the display's `thead`/`tbody`/`tfoot`, the dialog's `v-model:open` and footer
slots, the date/time join. Styling is not provable yet, because the wrappers' semantic classes do not
compile until step 6. **Deletes nothing:** the old `UInputDate` fields keep their
`@internationalized/date` models until step 6 adopts the wrapper.

### Step 6 — The rewrite (the risky step)

One pull request that flips the stylesheet and lands the window, the routes and every screen against
it. Internal order, each commit green:

1. **The stylesheet.** `main.css` becomes
   `layer.css`, `tailwindcss`, `web.css layer(components)`, `fonts.css`, `tokens.css`, `base.css`,
   `app.css`, and loses `@import "@nuxt/ui"`. `base.css` is authored here; `fonts.css` and
   `app.css` were committed in steps 4 and 5 and are imported here for the first time. `tailwindcss`
   still compiles through the Nuxt UI Vite plugin, which step 7 replaces.
2. **The shell.** `App.vue` loses `UApp`, `UHeader`, `UMain`, `UColorModeButton` and `en_gb`; the
   source list, the 44 px band, the update notice footer and the toaster take their place. The theme
   control moves into Settings → Profile's `Appearance` section.
3. **Main.** `hiddenInset` + `titleBarOverlay`, `TITLEBAR_HEIGHT` in `src/contract/window.ts` so
   main and the guard test share one number without importing Electron, the app menu's `Settings…`
   (`⌘,`), `File`'s `New Period…` (`⌘N`), `Quick Open…` (`⌘K`) and `⌘1..3`, the `window-state`
   command added to `src/contract/commands.ts` and `useAppCommands.ts` for full screen, and the
   About options.
4. **Routes and screens.** `router.ts` takes the [#581](https://github.com/marcelorodrigo/duty-tracker/issues/581)
   map: `PastPage.vue` → `PeriodsPage.vue`, `HomePage.vue` → `CurrentPage.vue`,
   `EarningsPage.vue`/`ReportPage.vue` → workspace segments, `CalendarFeedPage.vue` →
   `SettingsFeedPage.vue`, `NewOnCallPeriodPage.vue`/`EditOnCallPeriodPage.vue` deleted for the one
   period sheet. Every remaining screen consumes `App*` only.
5. **The walk.** `Enter in MyHR` opens the 560 px sheet over the report, one entry at a time, in the
   form's order. This is the step where `@internationalized/date` leaves and the two form
   composables' models become wall-clock strings.
6. **The guard test.** `test/renderer/design/tokens.test.ts` lands with the title-bar constant it
   needs: no primitive outside `assets/css/**`, no raw colour outside `assets/css/**`, every
   `--color-*` aliases a primitive that exists, every documented contrast pair meets its number, and
   `--titlebar-height` equals `TITLEBAR_HEIGHT`.
7. **The e2e.** `e2e/smoke.spec.ts` is rewritten to the new labels, testids and segments, and gains
   the two things happy-dom cannot prove: the period sheet opening and closing through the native
   Popover API, and one walk step.

**Deletes:** every `U*` call site and its `@nuxt/ui` import, `en_gb`, the header's settings and theme
buttons, the recent-past strip, the three routes the map removes (`/calendar-feed`, `/oncall/new`,
`/oncall/:id/edit`) with the two form-route pages deleted outright, while `HomePage`, `PastPage`,
`EarningsPage` and `ReportPage` are split or merged rather than dropped,
`@internationalized/date` and the `dateTimeOf`/`dateOf`/`wallClockOf`/`dayOf` adapters in
`utils/dates.ts`, and the e2e selectors of the old screens.

### Step 7 — `@nuxt/ui` leaves

The last step removes what step 6 left installed but unused.

- `package.json`: remove `@nuxt/ui` and `@iconify-json/lucide`; add `@tailwindcss/vite` as a direct
  dev dependency.
- `electron.vite.config.mts` and `vitest.config.mts`: remove `ui({...})` including `root`,
  `autoImport`, `components`, `theme`, `ui` and `icon.clientBundle`; call `tailwindcss()` in the
  renderer plugin list instead.
- `src/renderer/src/main.ts` and `test/renderer/support/app.ts`: remove `@nuxt/ui/vue-plugin` and
  `app.use(ui)`. `appPlugins()` keeps Pinia and Pinia Colada.
- Delete the generated `src/renderer/components.d.ts`; remove it from `tsconfig.web.json` and
  `tsconfig.test.json`'s `include`, from `vitest.config.mts`'s coverage `exclude`, and from
  `sonar-project.properties`'s `sonar.coverage.exclusions`.
- `.dependency-cruiser.cjs`: delete the now-dead `node_modules/.nuxt-ui/` exclude. The five rules
  stay unchanged.
- Correct every document that claims a Nuxt UI fact: `app/AGENTS.md` (the auto-import paragraph, the
  `components.d.ts` include, the `import fs` paragraph, the icon-client-bundle paragraph), and
  `app/README.md`'s Nuxt UI sections. `pnpm verify`'s build-before-typecheck order stays as an early
  failure, but its stated reason — that the build generates `components.d.ts` — is corrected.

**Proves:** a clean `pnpm install && pnpm verify` with no Nuxt UI, and `pnpm build` writes no
`components.d.ts`. **Deletes:** the dependency, the Vite plugin, the icon client bundle, the
generated declaration file and its includes.

## The risky step, and how it is caught before merge

**Step 6.** It is the only step where the window changes, the only one where the stylesheet's
contract is exercised rather than parsed, and the only one that can be green in CI while looking
wrong — because neither Vitest nor SonarCloud sees a colour, a 44 px band or a focus trap.

It is caught by six gates before merge:

1. `pnpm verify` on the branch: the build must compile the flipped import list, and the guard test
   must pin every documented contrast pair from the file that is now actually loaded.
2. `pnpm package && pnpm test:e2e` — the `e2e` job in `app-ci.yml` runs exactly this on `macos-26`
   for every `app/**` change, but it is outside `pnpm verify` and outside the `check` job, so a local
   run on the packaged bundle is how a step-6 defect is found before the PR is opened, not after. It
   is also the only place the native Popover path, the packaged Dock icon and the shell menu are
   real.
3. A visual pass on the packaged bundle against the prototype sheets: light and dark, at
   `1280 × 800`, at the `960 × 640` minimum where the source list becomes the rail, and in full
   screen where the band collapses.
4. A `main.css` import-order read against `design/tokens.md`, because a wrong layer order produces a
   plausible-looking window with the wrong cascade.
5. A grep under `src/renderer` for `<U[A-Z]` (component call sites only) and for `from '@nuxt/ui/`
   finds no screen and no locale import left. The two `@nuxt/ui/vue-plugin` registrations in
   `main.ts` and `test/renderer/support/app.ts` are expected to survive step 6 and are step 7's
   removal, so the grep excludes exactly that path.
6. Every entry in `design/screens.md`'s route map walked by hand, including `?edit` and
   `?incident=new`, and a deep link to a segment.

## What has to be true before `@nuxt/ui` leaves `package.json`

Step 7's exit criteria, in the order they are checked:

1. No file under `src/` or `test/` imports `@nuxt/ui`; no `<U*>` tag remains; `en_gb` has gone with
   `App.vue`'s `UApp`.
2. `main.css` imports the decided order and nothing else; `fonts.css`, `tokens.css`, `base.css` and
   `app.css` all exist and are imported once.
3. `@tailwindcss/vite` is a direct dev dependency and both Vite configs call `tailwindcss()`; the
   `ui()` call is gone from both, so no generated theme templates are scanned and no `i-lucide-*`
   bundle is produced.
4. `@iconify-json/lucide` is gone and no `i-lucide-*` string exists; `AppIcon` is the only way to
   draw an icon.
5. `components.d.ts` is deleted and named nowhere — not in either tsconfig, not in the coverage
   exclude, not in `sonar.coverage.exclusions`.
6. The renderer suite mounts no Nuxt UI plugin.
7. The rendered stylesheet loses no rule in the plugin swap: build on the step-6 head, build on the
   step-7 head, diff the emitted renderer CSS. The diff should be Nuxt UI's dead output shrinking
   (or disappearing); any lost token, mask or wrapper class is a defect.
8. `pnpm verify` passes from a clean `node_modules`, and `pnpm package && pnpm test:e2e` passes.
9. The documents that claimed Nuxt UI facts are corrected in the same commit.

Only then is the dependency deleted.

## The hazards the ticket listed, decided

| Hazard | Decision | Step |
|---|---|---|
| `components.d.ts` generated by the plugin and included by both tsconfigs | Keep it generated while the plugin runs; delete it and every entry that names it with the plugin | 7 |
| `en_gb` and the `Switch to …` assertion | No locale provider. The accessible name belongs to the Settings theme control, an app string; `App.test.ts` asserts the shell, the control's suite its name | 6 |
| The en-GB date order | Owned inside `AppDateTimeField` by `locale="en-GB"` and a 24-hour clock; no wrapper prop and no provider | 5, wired 6 |
| Five `UModal`s and no native Popover in happy-dom | ui-sdk's documented stubs in a renderer `setupFiles`; no shim in `src/`; the native behaviours move to `e2e/` | 1, 6 |
| `e2e/` drives labels and text | Rewritten once, in step 6, because every selector it uses changes there except the wizard's | 6 |
| `@internationalized/date` and `utils/dates.ts` adapters | Deleted with the last `UInputDate`; `AppDateTimeField` binds strings, so no adapter survives | 6 |
| `.dependency-cruiser.cjs` and `test/main/architecture.test.ts` | Rules and fixtures untouched; the theme operation keeps `contract/` free of Electron and Node; the only config edit removes the dead `.nuxt-ui` exclude | 3, 7 |
| The clipboard chain | A deletion in its own PR before the rewrite; the report's action slot is empty until the walk fills it | 2 |

## Out of scope

- The first-run wizard's words and fields: the contract fixes its geometry only (#504), and the e2e
  keeps its current selectors.
- The report's per-incident Part 1: resolved before the cutover by amending `doc/spec.md` § 6.2, so the
  report answer and its golden fixtures do not change ([#588](https://github.com/marcelorodrigo/duty-tracker/issues/588)).
- Any compensation rule, calculation or stored-value format. The golden fixtures are inputs to this
  cutover and do not change.
- Windows and Linux: the bundle is `mac arm64` only.
