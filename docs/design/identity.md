# Identity

The mark, the palette, the typeface, and every asset the bundle ships. The token values live in
[`tokens.md`](tokens.md) and in `app/src/renderer/src/assets/css/tokens.css`; this document carries
what those cannot — the drawing, the reasoning and the file list.

Decided by [#579](https://github.com/marcelorodrigo/duty-tracker/issues/579) (the mark) and
[#580](https://github.com/marcelorodrigo/duty-tracker/issues/580) (palette and typeface).

## The name

`Duty Tracker`. It is `productName` in `app/package.json`, it is the menu label (`app.getName()`), it
is the About panel's `applicationName`, and it is never changed at runtime: `app.setName` builds the
default `userData` directory, so a rename moves `duty-tracker.db`. The bundle is
`Duty Tracker.app`.

## The mark: the dial at fourteen hundred

A ring with one hand at two o'clock. The domain's spine is Monday 14:00 → Monday 14:00, and a dial
that is not 10:10 is ownable: at 16 px it reads as a gauge — measured time — rather than as a generic
clock, which is the tray tooltip's job.

One drawing, three placements. The drawing is the same two strokes at every size; only the grid
changes.

| Placement | Grid | Geometry |
|---|---|---|
| Menu-bar template | 16-point grid | `<circle cx="8" cy="8" r="6.4" stroke-width="1.5"/>` and `<path d="M8 8 L11.46 6" stroke-width="1.5" stroke-linecap="round"/>` |
| Bundle icon (1024) and in-app mark | 64-point grid | `<circle cx="32" cy="32" r="16.5" stroke-width="6"/>` and `<path d="M32 32 L40.2 27.3" stroke-width="6" stroke-linecap="round"/>` |
| In-app mark, drawn | 64-point grid at 20 px | the same two elements, `currentColor`, stroke scaled by the viewBox |

Rules that hold at every size:

- **No fill inside the ring.** The hand stops short of the ring's inner edge — 1.05 units on the
  64-grid, 0.91 on the tray grid — so it reads as a needle in a dial, not as a stroke welded to a
  circle. The empty inside is also why the drawing survives a mask and a tint.
- **One hand.** The shipped tray icon has hands at 12 and 4; the mark has the 2 o'clock hand only, and
  it is 4 units long and no thinner than the 12 o'clock hand it replaces.
- **One artwork for the bundle icon.** A full-bleed field with the dial drawn in ink, centred in the
  central 600 of 1024 so it never comes near the macOS squircle's mask. It is not appearance-specific:
  the same artwork is legible on a light and a dark desktop. Whether macOS 26 wants per-appearance
  artwork (Icon Composer, `Assets.car`) is a question for one packaged build, not a drawing decision.
- **The field colour is the palette's, not the mark's.** The Dock icon's field is `--canvas` and the
  dial `--ink`, both in their **light** values, because the artwork does not follow the window's
  scheme. The in-app mark and the wordmark draw in `currentColor` and take the token under them.
- **No amber in the mark.** On this map amber means warning and overtime; an accent in the identity
  would give it a second meaning.

Refused at 16 px, recorded so they are not re-proposed: **the lamp left on** (its cord and rays become
one grey mass at 16 px, and its tray drawing is not its mark — a filled shade the tray rasteriser
cannot draw) and **the bracket** (crisp at every size, semantically empty: it reads as a prompt,
a select-all or a chip). The current `engineer-{light,dark}.svg` — a stock SVGrepo illustration of a
person with a lightbulb — is discarded with them.

## The palette: Beacon

Beacon is a warm signal on a cool bench: amber accent, cool graphite neutrals. Linen, the warm-stone
alternative, lost on hue separation — its neutrals sit 6–8° from the amber's hue, so its accent is
the same colour made stronger, where Beacon's sit ~174° away and the amber is a different colour.

The rules that sit above the values:

- **Exactly three severities** — `ok`, `attention`, `err` — and no fourth. Every state in
  [`states.md`](states.md) maps onto one of them, and a fourth is a new decision, not a token.
- **`--attention` is the only amber.** Overtime hours, the capped-day mark and an inline warning strip
  take it; nothing else does. The accent is never a primary fill: a primary button is `--ink` on
  `--canvas`, which is why the scheduled state of the period badge moves off amber and onto the ink.
- **Red stays error and green stays done.** They are wash-backed badges and alerts, never text on the
  canvas.
- **The light amber is not the dark amber.** `--attention` in the light scheme is a darker,
  lower-chroma value (`oklch(0.535 0.125 74)`) than the fill the ticket named: the fill is 1.89 : 1 on
  the light canvas and cannot carry text. "Same amber" holds as a hue, not as a value.
- **A wash is chosen so its own ink clears 4.5 : 1 at 11 px.** The first tint tried left the amber at
  4.25 : 1; the shipped wash is lighter.
- **A hairline divides; a control edge does not.** `--rule` divides rows and sections. Anything a
  pointer or a Tab key can act on takes `--rule-strong`, which carries the 3 : 1 that WCAG 1.4.11 and
  ui-sdk's `styles.md` both ask of a control edge.

The sixteen semantics, their two values and their measured ratios are in [`tokens.md`](tokens.md).

## The typeface: IBM Plex Sans, with IBM Plex Mono for figures

Beacon's instrument voice needs a face that holds at 11 px and whose figures do not move. IBM Plex
Sans and IBM Plex Mono won on the figures: ten digits at 13 px are 78.00 px with or without
`tabular-nums`, where SF Pro goes 77.94 → 81.13 and Geist 74.42 → 78. In Plex the money column cannot
lose its alignment because a component dropped a class. It also carries the largest 11 px header ink
and the narrowest incident name of the three. Inter is deliberately out: it is the face of every web
app, which is what this rewrite leaves behind.

- `--font-sans`: `"Plex Sans", system-ui, sans-serif`.
- `--font-mono`: `"Plex Mono", ui-monospace, monospace`.
- **Every figure that can change is tabular and set in Plex Mono**: table figures, the walk's typed
  values, the pinned total, percentages, dates in a column. Prose, labels and names are Plex Sans.
- **Weights are 400, 500 and 600.** 400 body, 500 labels, column headers, the total row and the
  wordmark, 600 titles.
- The cost is 60,312 bytes of font and an OFL notice in the bundle, where a native face would cost
  nothing. That is the one place the typeface spends something, and it was taken knowingly.

## Type rules

One ramp, six steps, and every surface uses it — no `text-sm`, `text-lg` or arbitrary sizes exist
because the token contract clears them.

| Step | Line height | Used for |
|---|---|---|
| 11 | 14 | Column headers, field messages, eyebrow counts, footer notices, the total's label. Tracking `0.01em` (`tracking-label`). |
| 12 | 16 | Table cells and figures inside a display, allowance-grid values. |
| 13 | 18 | Body: prose, labels, controls, form values, toast text, the walk's chosen values. |
| 15 | 20 | Section headings, the pinned total's figure, the wordmark. |
| 20 | 26 | The workspace title and the first-run wizard's heading, weight 600. The walk's typed date and hours. |
| 28 | 34 | The ramp's ceiling. No drawn surface uses it; a surface that takes it is a new decision. |

Titles carry the sheets' −0.015 em tracking and section headings −0.01 em; it is a component class in
`app.css`, not a token.

## Assets the bundle must produce

Paths are relative to `app/`. Byte counts are the files the prototype branches carry; a build copies
them, it does not regenerate them.

| Asset | Path | Size / format | Produced by | Consumed by |
|---|---|---|---|---|
| Bundle icon source | `build/icon.png` | 1024 × 1024 PNG, full-bleed | new artwork; electron-builder 26 discovers `<buildResources>/icon.png` and writes the `.icns` | the Dock, Finder, the About panel |
| Menu-bar template, 1× | `resources/tray/dutyTemplate.png` | 16 × 16 PNG, RGBA, pure alpha | `pnpm icons:tray` (`scripts/make-tray-icons.mjs`) | `src/main/platform/tray.ts`, `setTemplateImage(true)` |
| Menu-bar template, 2× | `resources/tray/dutyTemplate@2x.png` | 32 × 32 PNG, RGBA, pure alpha | the same script, the same grid | the same |
| In-app mark | no asset file — one inline `<svg>` in `src/renderer/src/components/AppLogo.vue` | 20 × 20, `viewBox="0 0 64 64"`, `currentColor` | the renderer | the sidebar lockup |
| Plex Sans | `src/renderer/src/assets/fonts/ibm-plex-sans.woff2` | 40,240 B, variable 100–700, latin subset | copied from the `#580` sheet | `assets/css/fonts.css` |
| Plex Mono 400 | `src/renderer/src/assets/fonts/ibm-plex-mono-400.woff2` | 10,016 B, static 400, latin subset | the same | the same |
| Plex Mono 500 | `src/renderer/src/assets/fonts/ibm-plex-mono-500.woff2` | 10,056 B, static 500, latin subset | the same | the same |
| Plex licence | `src/renderer/src/assets/fonts/OFL-IBM-Plex.txt` | 4,363 B | the same | the bundle's notice |

The tray redraw is four lines in `scripts/make-tray-icons.mjs` and nothing else:

```js
const HANDS = [
  // Two o'clock: 14:00, the hour a period hands over.
  { x1: CENTER, y1: CENTER, x2: 11.46, y2: 6.0, width: 1.5 }
]
```

`templatePng()`, the supersampling loop, `resources/tray` filenames, `electron-builder.json`'s
`extraResources` entry and `test/main/packaging/builder-config.test.ts` are untouched.

The lockup is the 20 px mark plus `Duty Tracker` in Plex Sans 15 px, weight 500, `--ink`. The current
`AppLogo.vue`'s two 56 px `<img>` assets and `assets/engineer-{light,dark}.svg` are deleted with it.

The rest of the icon set — in-app, never the app icon — is lucide; see
[`wrappers.md`](wrappers.md#the-icon-vocabulary).
