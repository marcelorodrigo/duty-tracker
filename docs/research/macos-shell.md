# macOS shell chrome: what the design contract can bind to

Research for [#578](https://github.com/marcelorodrigo/duty-tracker/issues/578), part of the map
[#576](https://github.com/marcelorodrigo/duty-tracker/issues/576). It answers the window-chrome, menu,
shortcut, About-panel and theme questions from primary sources only: Electron **45.6.1** as installed
(`app/node_modules/electron/electron.d.ts`), Electron's `v45.6.1` sources, Electron's own docs, and
this app's main process. What Electron does not document is gathered in
[§9](#9-not-answerable-from-the-sources-measure-once) instead of being guessed.

This is a contract input, not a tutorial: each section states what must be true and names the
mechanism that makes it true, so the contract can quote it as a constraint.

## 1. The baseline the contract replaces

| Fact | Where | Why the contract cares |
| --- | --- | --- |
| `show: false` + `ready-to-show`, shown only when a show was requested | `app/src/main/platform/window.ts` (`open()`) | Already the flash-free show path; do not replace it with an immediate `show()`. |
| `backgroundColor: '#ffffff'` | `window.ts:132` | The white flash in dark mode. `#FFF` is also Electron's default (`electron.d.ts:4306`). |
| No `titleBarStyle`, no `titleBarOverlay`, no `trafficLightPosition` | `window.ts` | The window is a page in a native frame — the whole ticket. |
| `title: 'Duty Tracker'`, and `<title>Duty Tracker</title>` in `src/renderer/index.html` | `window.ts`, `index.html` | The `<title>` wins over the option (`electron.d.ts:4490-4496`), so the window title is a renderer string. |
| Menu: custom app menu, `editMenu`/`windowMenu`/`help` roles, custom View, no File menu | `src/main/platform/application-menu-template.ts` | Where `⌘N`, `⌘,`, `⌘K`, `⌘1..4` and `⌘W` have to go. |
| About: `applicationName`, `applicationVersion` **and** `version` all set to `app.getVersion()` | `src/main/platform/application-menu.ts` | `version` is documented as *the build version number* (`electron.d.ts:21628-21633`), not a second copy of the release number. |
| `productName: 'Duty Tracker'`; no `app.setName` call | `app/package.json` | Already correct — and `setName` must stay uncalled (§7). |
| CSP arrives as a response header from the `app://` handler, `script-src 'self'` | `src/main/platform/security.ts`, `protocol-rules.ts` | No inline `<script>` can run, so no pre-paint theme script (§4). |
| `mac.target: zip/arm64`, `hardenedRuntime: false`, no `mac.icon` | `app/electron-builder.json` | macOS is the only target; the About panel's icon is the bundle icon, which is currently Electron's. |

## 2. `hiddenInset`: the band, the insets, the drag region

**What the option does.** `titleBarStyle: 'hiddenInset'` is macOS-only and yields "a hidden title bar
with an alternative look where the traffic light buttons are slightly more inset from the window
edge" (Electron docs, BaseWindowConstructorOptions). Mechanically it sets
`has_frame_ = frame && titleBarStyle === 'normal'` to **false**
(`shell/browser/native_window.cc:105`), which is what makes the full-size content view,
`setTitlebarAppearsTransparent(YES)` and the traffic-light proxy run
(`shell/browser/native_window_mac.mm:252-271`).

**The inset, exactly.** From `native_window_mac.mm:259-266` and
`shell/browser/ui/cocoa/window_buttons_proxy.mm` (`redraw`, `getCurrentMargin`):

- default `hiddenInset` margin is `gfx::Point(12, 11)` — Electron's own comment says this "does not
  match official macOS apps like Safari or Notes";
- the native title-bar container is `buttonHeight + 2 × margin.y` tall, and the lights are laid out
  from `x = margin.x`;
- `titleBarOverlay.height` overrides that height (`setHeight(titlebar_overlay_height())`) when it is
  larger than `buttonHeight + 2 × defaultMargin.y` (`useCustomHeight`) and then vertically centres the
  group: `y = (height - buttonHeight) / 2`, `x` stays `12`.

That is the whole inset maths, and it means the app does not need `trafficLightPosition` at all:

```text
hiddenInset alone                → band = buttonHeight + 22, lights at (12, 11)
hiddenInset + titleBarOverlay:H  → band = H,                 lights at (12, (H - buttonHeight) / 2)
```

**The window options the contract fixes.**

```ts
// app/src/main/platform/window.ts — the shell's one window
const TITLEBAR_HEIGHT = 52 // the contract's header height, in points == CSS px

new BrowserWindow({
  // … the existing width/height/minWidth/minHeight/show/title and the four webPreferences …
  titleBarStyle: 'hiddenInset',
  // Sizes the native title-bar container to the app's own header and centres the lights in it.
  titleBarOverlay: { height: TITLEBAR_HEIGHT },
  backgroundColor: canvasFor(nativeTheme.shouldUseDarkColors) // §4
})
```

Refuse `frame: false`: it removes the lights, and `setWindowButtonVisibility(true)` then re-adds them
as an overlay the app has to position itself — the opposite of the ticket's goal.

**The drag region.** `app-region: drag` is the only API for moving the window from the page (Electron
docs, Custom Title Bar §"Create a custom title bar"). Two consequences the contract must state:

```css
:root {
  --titlebar-height: 52px;      /* must equal TITLEBAR_HEIGHT in main */
  --traffic-light-inset: 12px;  /* hiddenInset: native_window_mac.mm */
  --traffic-light-width: 68px;  /* not exposed by Electron — measured once, see §9 */
}

/* The band: drag only. No controls, no text selection. */
.shell__band {
  height: var(--titlebar-height);
  -webkit-app-region: drag;
  user-select: none;
  padding-left: calc(var(--traffic-light-inset) + var(--traffic-light-width));
}

/* Anything interactive that has to live inside a drag region opts out. */
.shell__band :is(button, input, a, [role='button']) { -webkit-app-region: no-drag; }
```

A drag region swallows clicks, text selection and the context menu; the contract should therefore
make the band **empty** and put every control on the row below it. That rule is also the only safe
one given §9.

**Double-click to zoom.** Electron documents no API and no behaviour for double-clicking a custom drag
region, and `electron.d.ts` has no `doubleClick`/`zoom` window event. The system's setting
(Desktop & Dock → "Double-click a window's title bar to…") acts on the native title-bar container,
which is why `titleBarOverlay: { height: H }` is worth setting beyond centring: it makes the native
band and the visual band the same rectangle. The contract must not promise double-click behaviour; it
should say "the band is native title bar, so it follows that system preference".

**Full screen.** Electron emits `enter-full-screen` / `leave-full-screen` on the window
(`electron.d.ts:4838`, `4894`). Under native macOS full screen AppKit hides the
title-bar container and its buttons, so the `--titlebar-height` inset has to be dropped — and no CSS
media query reports this. The window state therefore has to travel over the existing command channel,
which is a contract decision:

```ts
// app/src/contract/commands.ts — one union, one channel (APP_COMMAND_CHANNEL)
z.object({ type: z.literal('window-state'), fullscreen: z.boolean() })
```

```ts
// app/src/main/platform/window.ts
win.on('enter-full-screen', () => send({ type: 'window-state', fullscreen: true }))
win.on('leave-full-screen', () => send({ type: 'window-state', fullscreen: false }))
```

The alternative — keep the inset in full screen and accept dead space under the menu bar — is
legitimate and cheaper, but then the contract must say so, because the visuals differ.

**Traffic lights over a dark sidebar.** The lights are AppKit controls drawn in the window's
appearance; they are not colour-settable from CSS. `nativeTheme.themeSource = 'dark'` is documented to
make "any UI the OS renders on macOS including menus, window frames, etc." use the dark UI
(`electron.d.ts:10820-10830`). So the lights follow the *effective scheme*, which is exactly the
scheme the sidebar paints — provided the sidebar takes its colours from `prefers-color-scheme` (which
`themeSource` drives) and never from a class or a stored string (§4, §7).

Leave `zoomToPageWidth` (default `false`) and `simpleFullscreen` (default `false`) alone: both change
what the green button and `⌃⌘F` do, and neither is part of the design.

## 3. Vibrancy and transparency: refused, deliberately

`vibrancy` is macOS-only with a fixed material list (`electron.d.ts:4534-4541`); the implementation
attaches an `NSVisualEffectView` with `NSVisualEffectBlendingModeBehindWindow` under all other views
(`native_window_mac.mm:1437-1446`), i.e. the desktop bleeds through the window. `visualEffectState`
picks whether that backdrop follows window activity (`electron.d.ts:4543-4548`).

Refuse it, and record why:

1. **The colours stop being the contract's.** A `behind-window` blend puts an uncontrolled wallpaper
   behind every row; the palette's contrast targets and the amber-means-overtime rule can no longer be
   asserted against a known background. This app is a dense table, not a sidebar-shaped utility.
2. **Accessibility has a duty attached.** `nativeTheme.prefersReducedTransparency`
   (`electron.d.ts:10766-10769`) exists precisely because some users ask the OS for opaque windows; an
   app that ships vibrancy owes them a fallback, so the solid design has to exist anyway.
3. **`transparent: true` costs more than it buys.** Electron's own docs list the limits: on macOS the
   native window shadow is not shown, the window is not reliably resizable, and it is not transparent
   with DevTools open (Custom Window Styles §Limitations). Alpha in `backgroundColor` only works when
   `transparent: true` (`electron.d.ts:4300-4306`).
4. **`backgroundMaterial` is Windows-only** (`electron.d.ts:4314`), so there is no macOS equivalent to
   reach for by accident.

The contract therefore specifies one opaque canvas colour per scheme, with **no** `vibrancy`,
`transparent`, `visualEffectState` or rounded-corner tricks, and gets its macOS-ness from the band,
the traffic lights and the typography instead of from a material.

## 4. First paint: one stored preference, resolved before the page exists

The white flash has two independent causes, and only fixing both removes it:

1. `backgroundColor` is `#ffffff` regardless of scheme;
2. the renderer's own CSS can only know the scheme after the first style resolution, and the CSP
   (`script-src 'self'`, `protocol-rules.ts`) forbids the usual FOUC-blocking inline script.

Electron's guidance is to keep `ready-to-show` **and** set `backgroundColor`
(BrowserWindow docs, "Showing the window gracefully": "even for apps that use `ready-to-show` event, it
is still recommended to set `backgroundColor`"). The app already does the first half.

**The order the app already has is the load-bearing part.** `start()` opens the store inside
`app.whenReady()` and only then calls `windows.show()`, which is the first moment a `BrowserWindow`
exists (`app.ts`, `window.ts`). So the stored preference is readable *before* the window is created —
no IPC round-trip, no renderer involvement, no flash:

```ts
// app/src/main/platform/app.ts — after the store opens, before windows.show()
nativeTheme.themeSource = store.settings.theme.read() // 'system' | 'light' | 'dark' (TEXT in SQLite)

// app/src/main/platform/window.ts — the window is created with the resolved scheme
backgroundColor: canvasFor(nativeTheme.shouldUseDarkColors)

// …and the preference is applied again in the handler that writes it, in the same turn:
nativeTheme.themeSource = next // 'system' | 'light' | 'dark'
```

`themeSource` is the only lever needed. Per `electron.d.ts:10810-10847` it
(a) overrides what Chromium chooses, (b) makes `prefers-color-scheme` match, (c) makes the OS-drawn
chrome on macOS match, and (d) emits `updated`. That last point matters because `backgroundColor` is
**not** repainted on a scheme change:

```ts
// app/src/main/platform/app.ts — a scheme change while a window exists
nativeTheme.on('updated', () => {
  win?.setBackgroundColor(canvasFor(nativeTheme.shouldUseDarkColors))
})
```

`setBackgroundColor` takes any CSS colour string (`electron.d.ts:4638`), so `canvasFor` is one
main-process module holding **two** hex values — the two canvas colours the CSS `@theme` also holds.
That duplication is unavoidable (main cannot read the stylesheet) and must be pinned: the contract
declares the pair as the single source, and a `test/main/` suite reads the stylesheet and asserts
equality, in the shape of the existing `test/main/docs/release-notes.test.ts` artefact test.

What the contract must **not** specify: a `.dark`/`.light` class on `<html>`, a `localStorage` cache, or
a `theme` value pushed to the renderer for styling. CSS says `:root { color-scheme: light dark }` and
`light-dark()` everywhere; Chromium answers from `themeSource`. The stored preference reaches the
renderer only as the *selected option* the Settings control shows, through an operation.

## 5. The application menu and the shortcuts

**Shape.** Electron's roles are the native behaviour; app items are `label` + `accelerator` + `click`.
The documented rule that decides most of the template: on macOS a role item ignores everything except
`label` and `accelerator` ("When specifying a `role` on macOS, `label` and `accelerator` are the only
options that will affect the menu item"), so a role can never carry a `click`. The first submenu is the
app menu (Electron's Keyboard Shortcuts guide: "The first submenu needs to be the app menu on macOS").

```ts
// app/src/main/platform/application-menu-template.ts — the shape the contract fixes
[
  { label: app.getName(), submenu: [          // 'Duty Tracker', from productName — not a literal
      { role: 'about', label: 'About Duty Tracker' },
      { label: 'Settings…', accelerator: 'CmdOrCtrl+,', click: () => windows.show({ type: 'navigate', section: 'settings' }) },
      { label: 'Check for Updates…', click: () => context.checkForUpdates() },
      { type: 'separator' }, { role: 'services' }, { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' },
      { role: 'quit' }                        // ⌘Q
  ] },
  { label: 'File', submenu: [                 // new: ⌘N had no home
      { label: 'New Period…', accelerator: 'CmdOrCtrl+N', click: () => windows.show({ type: 'navigate', section: 'period-new' }) },
      { role: 'close' }                       // ⌘W — closes the window, does not quit (§5.3)
  ] },
  { role: 'editMenu' },
  { label: 'View', submenu: [
      { label: 'Quick Open…', accelerator: 'CmdOrCtrl+K', click: () => windows.show({ type: 'navigate', section: 'quick-open' }) },
      { type: 'separator' },
      { label: 'Current', accelerator: 'CmdOrCtrl+1', click: () => windows.show({ type: 'navigate', section: 'current' }) },
      { label: 'Periods', accelerator: 'CmdOrCtrl+2', click: () => windows.show({ type: 'navigate', section: 'periods' }) },
      { label: 'Settings', accelerator: 'CmdOrCtrl+3', click: () => windows.show({ type: 'navigate', section: 'settings' }) },
      { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      ...debugItemsWhen(!context.isPackaged),
      { type: 'separator' }, { role: 'togglefullscreen' }
  ] },
  { role: 'windowMenu' },
  { role: 'help', submenu: [ { label: 'Duty Tracker on GitHub', click: () => context.openHelp() } ] }
]
```

Four facts that constrain the design, not the code:

1. **There is no `settings`/`preferences` role.** The full role list in `electron.d.ts:23457` runs from
   `undo` to `windowMenu` and contains neither; `⌘,` has to be an app item.
2. **Accelerators are local shortcuts, not global ones.** They fire "only when the application is
   focused" and are declared as menu `accelerator`s (Keyboard Shortcuts guide). `globalShortcut` is the
   wrong tool and must not appear. On macOS `acceleratorWorksWhenHidden` defaults to `true`
   (`electron.d.ts:23491`); `registerAccelerator` is Windows/Linux-only (`electron.d.ts:23506`).
3. **`⌘W` is `role: 'close'`, `⌘Q` is `role: 'quit'`** — with different meaning here. Closing the
   window keeps the app alive in the tray (`app.ts` only quits on `window-all-closed` when the tray
   failed to create), so `⌘W` must not be pressed into service as quit, and the View/File menus must not
   grow a third "Quit" that behaves like close.
4. **`⌘1..4` must match the sidebar's destinations, not the router's paths.** `AppCommand`'s
   documented rule is that "the command names a screen, not a renderer route"; the sections come from
   the map's shell decision (`Current` | `Periods` | `Settings`). The ticket names four accelerators and
   the map's source list has three rows, so the contract has to say which: `⌘4` needs a named
   destination (the period detail's segment is the obvious candidate) or it does not exist — an
   accelerator with nothing behind it is a bug, not a spare.

**How a menu item reaches the renderer.** It does not call a `BrowserWindow`. A menu item's click
handler receives `window: BaseWindow | undefined` — "This will not be defined if no window is open"
(`electron.d.ts:23443`, MenuItem docs) — and this app lets the window close while staying alive in the
tray. The one correct path is the existing controller:

```ts
// the only route from a menu item to the page
click: () => windows.show({ type: 'navigate', section: 'settings' })
//        ^ MainWindowController.show: creates the window if closed, then delivers on did-finish-load
```

`windows.show()` → `sendWhenLoaded()` → `webContents.send(APP_COMMAND_CHANNEL, command)` →
`appCommandSchema` parse in `useAppCommands.ts`. `APP_COMMAND_CHANNEL` stays the only main→renderer
channel (`app/src/contract/names.ts:49`); the contract adds **commands** to `appCommandSchema`, never a
second channel and never a second IPC pattern. The `navigate` command is the one new vocabulary the
shortcuts need:

```ts
z.object({ type: z.literal('navigate'), section: z.enum(['current', 'periods', 'settings', 'quick-open', 'period-new']) })
```

Checked/radio states are a separate decision: a `type: 'radio'` section menu reflecting the active
section requires the renderer to tell main where it is (a new operation) and main to update
`menuItem.checked`. The cheaper contract — accelerators navigate, nothing is checked — is the one to
write unless the design explicitly wants the tick.

Do **not** add a renderer `keydown` handler for these keys: it would fire twice with the accelerator
and would not work while the window is closed, which is the case the menu exists for.

## 6. About panel and the name

The About panel is native AppKit; only its **content** is specifiable (`app.setAboutPanelOptions`,
`electron.d.ts:1764`, options at `21614`). Keep it:

- `applicationName: 'Duty Tracker'` — must equal the bundle name, or About and the menu disagree;
- `applicationVersion: app.getVersion()` — "the app's version"; this is the number the release workflow
  already forces to equal the tag;
- **drop `version`** — it is documented as "the app's build version number"
  (`electron.d.ts:21628-21633`), so passing the release number twice describes a build number that does
  not exist; leave it unset until there is one;
- `copyright` — already in the bundle config, so the panel can read it from the `.plist` and the option
  may stay unset;
- leave `credits` empty. The repository link lives in **Help**, where it is clickable; the panel's
  credits area is not.

`iconPath` is Linux/Windows only (`electron.d.ts:21658`), so the panel's icon is the bundle icon: the
identity ticket's app icon has to arrive as electron-builder's `mac.icon`, not as an option here.

**The name.** `app.getName()` already prefers `productName` (`'Duty Tracker'`, documented on
`app.getName`) — so the menu label is `app.getName()`, not a string literal. Never call
`app.setName`: it is documented to "override the name used internally by Electron" and the name
"is used to construct the default `userData` directory" — renaming would move `duty-tracker.db` and
open an empty store. Keep the default activation policy (`regular`): `accessory` "doesn't appear in
the Dock and doesn't have a menu bar" (`electron.d.ts:1814`), which would delete the menu this ticket
is about.

## 7. `nativeTheme` must be synchronised — in one direction only

Yes, and the direction is the whole answer: **SQLite → main → Chromium → CSS**, never the reverse.

- The stored three-state value is the source of truth (`system` | `light` | `dark`, TEXT in the
  settings table, written through the IPC spine).
- The only writer is the main-process operation handler that persists it; it sets
  `nativeTheme.themeSource` in the same turn, so the stored value and the live theme cannot drift.
- The renderer never computes a scheme. It reads `prefers-color-scheme` implicitly (via `light-dark()`)
  and asks for the *preference* only to render the Settings control.
- Startup applies the stored value before the first window exists (§4); if the store cannot be read,
  `themeSource` stays `system`, which is the documented default, not a special case.
- When the user picks `system`, do not resolve and store the resolved `light`/`dark` — store `system`.
  A resolved value would freeze the app at the scheme the user happened to be in, and `nativeTheme`'s
  `updated` event would then be ignored, leaving the native chrome and the page out of step.
- `nativeTheme.on('updated')` is still needed, for the window background (§4) and for the tray glyph
  (the menu-bar template already relies on the OS repainting it).

## 8. The contract's checklist

1. `titleBarStyle: 'hiddenInset'` + `titleBarOverlay: { height: TITLEBAR_HEIGHT }`; no
   `trafficLightPosition`, no `frame: false`, no `transparent`.
2. One header height constant, exposed to CSS as `--titlebar-height`, and a leading pocket of
   `12px + traffic-light width` inside the band.
3. The band is drag-only (`-webkit-app-region: drag`), empty of controls; anything interactive inside a
   drag region opts out with `no-drag`.
4. Full screen drops the band inset, driven by a `window-state` command, or is documented as keeping it.
5. No interaction is promised on traffic lights: they are AppKit's, they follow the effective
   appearance, and they are not styled by the design.
6. Vibrancy, transparency and `visualEffectState` are refused, with the reduced-transparency duty and
   the dense-table contrast argument recorded.
7. Two canvas colours live in one main-process module and mirror the stylesheet's two canvas tokens; a
   test reads the stylesheet and fails when they drift.
8. `backgroundColor` is set from the resolved scheme at creation and repainted on `nativeTheme`
   `updated`.
9. The renderer themes with `color-scheme` + `light-dark()` only: no theme class, no theme script, no
   scheme in `localStorage`.
10. The menu keeps the app menu, adds File (`⌘N`, `⌘W`) and section accelerators (`⌘1..n`) to View, and
    places Settings `⌘,` in the app menu; every item routes through `MainWindowController.show()`,
    none through a `BrowserWindow`.
11. `APP_COMMAND_CHANNEL` gains `navigate` (and `window-state` if §8.4 needs it); no second channel, no
    renderer `keydown` duplicates, no `globalShortcut`.
12. About carries name, `applicationVersion` and nothing else; `version` stays unset; the panel's icon
    is the bundle icon.

## 9. Not answerable from the sources — measure once

Three things are not in Electron 45's typings or docs, and the contract should treat them as
prototype measurements rather than constants to argue about:

1. **The traffic-light group's width.** `getButtonsBounds()` is internal; `getWindowButtonPosition()`
   returns `null` while the position is default, and there is no public width. Measure one real window
   at `TITLEBAR_HEIGHT` and freeze the number as `--traffic-light-width`.
2. **Whether clicks in the native band reach the page.** AppKit's title-bar container overlays the
   content view in a `hiddenInset` window, but neither Electron nor Apple documents hit-testing for the
   empty part of it. §8.3's "the band has no controls" rule is correct under either answer, which is
   why it is the rule.
3. **Double-click semantics on a CSS drag region.** Undocumented (§2). Verify once on the packaged
   bundle; do not put a promise in the contract.

## Sources

Electron 45.6.1 as installed, and Electron's `v45.6.1` tree (paths as in that tag):

- `app/node_modules/electron/electron.d.ts` — `titleBarStyle`/`trafficLightPosition` (4509, 4515),
  `titleBarOverlay` (4505), `backgroundColor` (4306), `transparent` (4522), `vibrancy`/`visualEffectState`
  (4541, 4548), `setBackgroundColor` (4638), `setWindowButtonPosition`/`getWindowButtonPosition` (6119,
  3331), menu roles (23457), `click` (23443), `acceleratorWorksWhenHidden` (23491),
  `registerAccelerator` (23506), `nativeTheme` (10751-10847), `setAboutPanelOptions` (1764),
  `AboutPanelOptionsOptions` (21614), `setActivationPolicy` (1814), `paintWhenInitiallyHidden` (7145).
- `shell/browser/native_window.cc:105,151-154` — `has_frame_`, `titleBarOverlay` → height.
- `shell/browser/native_window_mac.mm:252-271,1437-1446,1500-1523` — the buttons proxy, the
  `hiddenInset` margin `(12, 11)`, `NSVisualEffectBlendingModeBehindWindow`, full-screen.
- `shell/browser/ui/cocoa/window_buttons_proxy.mm` — `redraw`, `useCustomHeight`, `getCurrentMargin`.

Electron docs (v45):

- [BaseWindowConstructorOptions](https://www.electronjs.org/docs/latest/api/structures/base-window-options)
- [Custom Title Bar](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar) — drag regions,
  traffic-light position, `customButtonsOnHover`
- [Custom Window Styles](https://www.electronjs.org/docs/latest/tutorial/custom-window-styles) —
  transparent-window limitations
- [BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window) — "Showing the window
  gracefully", events
- [nativeTheme](https://www.electronjs.org/docs/latest/api/native-theme) and
  [Dark Mode](https://www.electronjs.org/docs/latest/tutorial/dark-mode) — `themeSource` and
  `prefers-color-scheme`
- [Menus](https://www.electronjs.org/docs/latest/tutorial/menus) — roles, macOS `role` semantics, item
  positioning
- [Keyboard Shortcuts](https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts) — local vs
  global, the app menu requirement
- [App](https://www.electronjs.org/docs/latest/api/app) — `getName`/`setName`,
  `setAboutPanelOptions`, `setActivationPolicy`
- [MenuItem](https://www.electronjs.org/docs/latest/api/menu-item) — `click`'s possibly-undefined
  window

This app, for the baseline: `app/src/main/platform/{window,app,application-menu,application-menu-template,security,protocol-rules,tray}.ts`,
`app/src/contract/{names,commands}.ts`, `app/src/renderer/src/composables/useAppCommands.ts`,
`app/electron-builder.json`, `app/package.json`.
