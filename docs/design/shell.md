# The macOS shell

The window has to read as a macOS application rather than a web page in a frame, and the bundle is
`mac arm64` only, so macOS is the whole target. Decided by
[#578](https://github.com/marcelorodrigo/duty-tracker/issues/578). This document is constraints a
build can bind to, not a tutorial.

## Window chrome

```ts
new BrowserWindow({
  width: 1280, height: 800, minWidth: 960, minHeight: 640,
  show: false,
  titleBarStyle: 'hiddenInset',
  titleBarOverlay: { height: TITLEBAR_HEIGHT }   // 44, no trafficLightPosition
})
```

- **`hiddenInset` with an overlay height and no `trafficLightPosition`.** Electron 45 fixes the
  `hiddenInset` margin at `(12, 11)`, and `titleBarOverlay.height` both sizes the native title-bar
  container to the app's own header and vertically centres the lights (`x` stays 12). So the band, the
  drag region and AppKit's double-click and hover behaviour are one rectangle.
- **One height, two places.** `TITLEBAR_HEIGHT = 44` in main and `--titlebar-height: 44px` in
  `tokens.css`, and the guard test keeps them equal. A drift is a visible misalignment of the traffic
  lights, not a cosmetic preference.
- **The band is empty of controls.** `app-region: drag` is the only drag API, a drag region swallows
  clicks, selection and context menus, and nothing documents whether clicks in the native band's empty
  area reach the page. An empty band is the only safe band.
- **The traffic lights sit over the sidebar**, which therefore starts `12px + the traffic-light group`
  in from its leading edge and below the band. The group's exact pixel width is not documented; it is
  measured once against the real window during the build, not argued.
- **Double-click-to-zoom is not an API.** Electron has no window event for it; the system's Desktop &
  Dock preference acts on the native title bar, which is exactly why the overlay height is worth
  setting. The contract promises "the band is the native title bar", never a behaviour.
- **Full screen:** AppKit hides the title-bar container and the lights, and no CSS media query reports
  it. The shell takes a `window-state` command on `APP_COMMAND_CHANNEL` and swaps
  `--titlebar-height` to `0`, collapsing the band and its leading pocket. The minimum window stays
  960 × 640.
- **Vibrancy is refused** — `vibrancy`, `transparent`, `visualEffectState` are all off. A
  `behind-window` blend puts an uncontrolled wallpaper behind a dense table, so the palette's contrast
  targets and the amber-means-overtime rule can no longer be asserted; `prefersReducedTransparency`
  exists, so the solid design is owed anyway; `transparent: true` costs the macOS window shadow and
  reliable resizing; and `backgroundMaterial` is Windows-only, so there is no fallback. The
  macOS-ness comes from the band, the native controls, the menu and the typography.

## Theme before first paint

The CSP (`script-src 'self'`, a header from the `app://` handler) forbids the usual pre-paint inline
script, so the renderer cannot resolve the scheme before first style resolution. Both causes of a white
flash are fixed in main:

1. The store opens inside `whenReady()` **before** the first `BrowserWindow` exists. The three-state
   preference is read there and `nativeTheme.themeSource` is set, so the chrome and the renderer agree
   from the first frame.
2. `backgroundColor` is derived from `nativeTheme.shouldUseDarkColors` — never a fixed `#ffffff` — and
   is repainted on `nativeTheme`'s `updated` event, which Electron does not do for you.

The two canvas hexes live in one main-process module mirroring the stylesheet's two canvas tokens, with
a test that reads the CSS, because main cannot read the stylesheet. `show: false` + `ready-to-show`
stays: a new window is shown only when it has a first paint.

The sync runs one way and only one way: **SQLite → main → Chromium → CSS**. The stored
`system` | `light` | `dark` is the source of truth; the operation handler that writes it also sets
`themeSource` in the same turn; startup applies it before the first window; the renderer never computes
a scheme, it writes `data-color-scheme` from the preference it reads and themes with `color-scheme` +
`light-dark()`. Picking `system` stores `system`, never the resolved scheme, or the app freezes at one
scheme and ignores `updated`.

## The application menu

The shape is app, `File`, `Edit`, `View`, `Window`, `Help`. On macOS a role ignores everything but
`label` and `accelerator`, so a role can never carry a `click`; app items are ordinary items.

| Item | Accelerator | Reaches |
|---|---|---|
| `New Period…` | `⌘N` | `windows.show({ type: 'new-period' })` — a command of its own, because it navigates **and** opens the period sheet, the way `log-incident` opens the incident sheet |
| `Settings…` (in the app menu; there is no `preferences` role) | `⌘,` | `navigate` → `settings` |
| `Quick Open…` | `⌘K` | a command over periods and Settings panes — a command, not a destination |
| `Current` | `⌘1` | `navigate` → `current` |
| `Periods` | `⌘2` | `navigate` → `periods` |
| `Settings` | `⌘3` | `navigate` → `settings` |
| `Close` | `⌘W` | `role: 'close'` — closes the window while the app stays in the tray. Never quit. |
| `Quit Duty Tracker` | `⌘Q` | `role: 'quit'` |
| `About Duty Tracker`, `Check for Updates…` | — | the native About panel, the updater |
| `Duty Tracker on GitHub` | — | Help, where a link is clickable |

**`⌘4` is dropped.** The source list has three rows, and the contract cannot ship an accelerator with
nothing behind it.

Reach is always the same path: `click: () => windows.show(command)` → `sendWhenLoaded()` →
`webContents.send(APP_COMMAND_CHANNEL, command)` → `appCommandSchema` in `useAppCommands.ts`. A
command that only changes destination carries a `navigate` payload — `⌘2` is `navigate` to `periods`
and opens nothing, which is what tells it apart from `⌘N`'s `new-period`. Never the callback's
`window`, which is `undefined` when the window is closed; never `globalShortcut`; never a renderer
`keydown`. The contract may extend the command union (`navigate`, `new-period`, `window-state`); it
never adds a second channel. Accelerators are local to the focused app.

## About, name and version

The About panel is native AppKit, so only its content is specifiable:

```ts
app.setAboutPanelOptions({
  applicationName: 'Duty Tracker',
  applicationVersion: app.getVersion()
})
```

- **`version` is dropped.** It is documented as "the app's build version number", not a second copy of
  the release number, and the current code passes the same string as both.
- `credits` stays empty — the repository link belongs in Help, where it can be clicked. `copyright`
  comes from the bundle.
- `iconPath` is Linux/Windows only: the About icon is the bundle icon, so it arrives as
  electron-builder's `mac.icon` — `build/icon.png` ([`identity.md`](identity.md)).
- `app.getName()` already prefers `productName: 'Duty Tracker'`, so the menu label is
  `app.getName()`, and `app.setName` is never called: the name builds the default `userData`
  directory, so a rename moves `duty-tracker.db`.
- The activation policy stays `regular`; `accessory` has no menu bar at all.

## The Tray

The menu-bar extra is what makes this a desktop app but is not worth refusing to start over: a tray
that cannot be created still leaves the window, and closing that window quits. The tray's glyph is the
mark ([`identity.md`](identity.md)). Its menu is the status line (`On call until 8 Dec 14:00`, or
`No on-call period`), `Open Duty Tracker`, `Log incident` (enabled only while a period is active),
`Open report`, `Check for Updates…` and `Quit Duty Tracker`. Left click toggles visibility.

## Checklist

A build is done with the shell when all of these are true:

1. `titleBarStyle: 'hiddenInset'` and `titleBarOverlay: { height: 44 }`, no `trafficLightPosition`.
2. `TITLEBAR_HEIGHT` equals `--titlebar-height` and a test proves it.
3. The band contains no control and every drag region is the band.
4. Sidebar content clears both the band and the traffic-light pocket.
5. No vibrancy, transparency or `visualEffectState` anywhere.
6. `themeSource` is set from the store before the first window is created.
7. `backgroundColor` is derived, never fixed, and repainted on `updated`.
8. Every shortcut is a menu accelerator over `APP_COMMAND_CHANNEL`; no `globalShortcut`, no renderer
   `keydown`.
9. `⌘W` closes, `⌘Q` quits, and there is no third quit-shaped item.
10. `⌘1..3` name the three destinations and nothing uses `⌘4`.
11. About carries the name and one version number, and `setName` is never called.
12. `build/icon.png` is the bundle icon and the Dock no longer shows Electron's default.

Three things Electron does not document are measured once on the real window rather than argued: the
traffic-light group's pixel width, whether the native band passes clicks through to the page, and what a
double-click on a CSS drag region does. Each has a fallback in the rules above — a measured leading
pocket, an empty band, and no promised double-click behaviour.
