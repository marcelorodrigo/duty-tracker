# Tokens

The token contract, as CSS. `app/src/renderer/src/assets/css/tokens.css` is the machine truth; this
document carries the rules around it. Decided by
[#584](https://github.com/marcelorodrigo/duty-tracker/issues/584).

One stylesheet, three tiers, and `color-scheme` + `light-dark()` as the only scheme switch.

## The three tiers

| Tier | Where it lives | What it generates | Who may touch it |
|---|---|---|---|
| Primitive | `:root` in `tokens.css` | nothing — a bare custom property (`--canvas`) | `tokens.css` only |
| Semantic | `@theme inline` → `--color-*` | utilities: `bg-canvas`, `text-ink`, `border-rule`, … | screens and wrappers |
| Component | `app.css` | wrapper classes | `App*` wrappers only |

Two mechanisms make that true rather than aspirational:

- **`--color-*: initial`** clears Tailwind's palette, so `bg-amber-600` and `bg-red-500` do not
  compile. `--color-transparent` and `--color-current` are re-declared because they are keywords, not
  palette. `--text-*` and `--radius-*` are cleared for the same reason: `text-3xl` and `rounded-xl` do
  not exist. `--spacing` stays at Tailwind's `0.25rem` — that is the 4 px rhythm.
- **The guard test** (`test/renderer/design/tokens.test.ts`) parses `tokens.css` and pins, each
  against the implementation it rejects: no primitive name outside `assets/css/**`; no raw `oklch(`,
  `#` or `rgb(` outside `assets/css/**`; every `--color-*` aliases a primitive that exists; every
  documented contrast pair meets its number; the bridge names exist and point at semantics; and
  `--titlebar-height` equals the main-process constant the window's overlay uses. It touches no
  component, but it lands with the cutover ([#586](https://github.com/marcelorodrigo/duty-tracker/issues/586))
  because its title-bar assertion needs the main-process constant that ticket adds.

## The scheme switch

- **The attribute is the switch.** `<html data-color-scheme="system|light|dark">`. The renderer's
  entry writes it from the preference it reads over IPC, and nothing else writes it.
- **Main stays the source of truth for the chrome.** SQLite → `nativeTheme.themeSource`, set before
  the window exists, so the traffic lights, the window frame and `backgroundColor` agree. The
  attribute can never be load-bearing for first paint.
- **No `.dark` class.** A class resolves *light* on a light-mode OS; the attribute and `color-scheme`
  cannot.
- **`@custom-variant dark` is re-added in ui-sdk's two-branch form** — `:root[data-color-scheme="dark"]`
  and a `system` that resolves dark — because that is the only form correct for both. Nuxt UI's
  class-based variant leaves with Nuxt UI.
- **Every attribute rule is scoped to `:root`.** The attribute lives on `<html>`, so a bare
  `[data-color-scheme]` match is an unscoped attribute selector; `:root[data-color-scheme="…"]` says the
  same thing about the same element and is the form a static analyser accepts.
- **`@theme inline`** carries the aliases. Without `inline`, a utility resolves `var(--canvas)` in the
  theme declaration's scope rather than the element's.
- **The renderer never computes a scheme.** It themes with `color-scheme` + `light-dark()` and reads
  the *preference* only to render the Settings control.

The mapping in `tokens.css` is a floor plus the switch:

```css
:root { color-scheme: light dark; }                /* the floor, in the same block as the primitives */
:root[data-color-scheme="system"] { color-scheme: light dark; }
:root[data-color-scheme="light"]  { color-scheme: light; }
:root[data-color-scheme="dark"]   { color-scheme: dark; }
```

## Files and the import order

```
app/src/renderer/src/assets/
  css/main.css          ← the only import list
  css/fonts.css         ← @font-face for the Plex files, latin subset
  css/tokens.css        ← the only file allowed a colour literal
  css/base.css          ← @layer base: html/body, ::selection, :focus-visible, scrollbars,
                          the prefers-reduced-motion reset
  css/app.css           ← the App* component classes
  fonts/ibm-plex-sans.woff2, ibm-plex-mono-400.woff2, ibm-plex-mono-500.woff2, OFL-IBM-Plex.txt
```

```css
/* main.css */
@import "@ui-sdk/core/layer.css";                 /* first: declares @layer ui-sdk */
@import "tailwindcss";
@import "@ui-sdk/core/web.css" layer(components); /* the parts' default look, rethemed by the bridge */
@import "./fonts.css";
@import "./tokens.css";
@import "./base.css";
@import "./app.css";
```

`base.css` is the only one of the four authored files that declares a layer; everything else is
unlayered, so `tokens.css` and `app.css` win over `components.ui-sdk` and over `ui-sdk` without an
`!important` in the retheme. The one `!important` in the tree is `base.css`'s reduced-motion reset,
which cannot be replaced by a layer edge: it has to switch off a transition `app.css` declares in the
unlayered part of the cascade.

**Landing order.** The import list above is the rewrite's first commit, on
`integration/renderer-rewrite` ([#607](https://github.com/marcelorodrigo/duty-tracker/issues/607)),
because the flip cannot share a window with one old screen: `@nuxt/ui`'s class-based
`@custom-variant dark` would replace the attribute-based one, and its theme owns the `--color-*` and
`--text-*` namespaces `tokens.css` clears. Loading both would leave `dark:` utilities inert and drop
the size utilities the old screens use, which is why the flip is one step of
[`docs/cutover.md`](../cutover.md) step 6 and not an earlier one. `tokens.css` was committed but
unimported ([#585](https://github.com/marcelorodrigo/duty-tracker/issues/585)), as were `fonts.css`
(step 4) and `app.css` (step 5); #607 imports all four once, authors `base.css`, and names the order
in `main.css` so the order is readable where it is applied. Step 6 is complete only when every screen
renders against it (#617); until then the window is half-flipped by design. Tailwind still compiles
through the UI library's Vite plugin until step 7 replaces it with `@tailwindcss/vite`.

## The primitives, both schemes

Every value is one `light-dark()` pair. The ratios are measured from these values and are the
numbers the guard test pins. `--canvas` is the one pair written as sRGB hex because main's
`BrowserWindow.backgroundColor` cannot read `light-dark()` or OKLCH; `#f5f7f9` and `#171b1f` are
the sRGB forms of `oklch(0.975 0.003 250)` and `oklch(0.22 0.01 250)`, so the ratios do not change.

| Token | Light | Dark | On canvas (light / dark) |
|---|---|---|---|
| `--canvas` | `#f5f7f9` | `#171b1f` | — |
| `--panel` | `oklch(1 0 0)` | `oklch(0.26 0.011 250)` | 1.07 / 1.11 |
| `--field` | `oklch(0.985 0.002 250)` | `oklch(0.3 0.012 250)` | 1.03 / 1.27 |
| `--rule` | `oklch(0.9 0.005 250)` | `oklch(0.35 0.012 250)` | 1.25 / 1.53 — hairline, not a control edge |
| `--rule-strong` | `oklch(0.64 0.012 250)` | `oklch(0.58 0.012 250)` | **3.13 / 4.04** |
| `--ink` | `oklch(0.25 0.012 250)` | `oklch(0.95 0.004 250)` | 14.88 / 14.96 |
| `--muted` | `oklch(0.52 0.012 250)` | `oklch(0.73 0.008 250)` | 5.12 / 7.24 |
| `--hover` | `oklch(0.95 0.004 250)` | `oklch(0.28 0.011 250)` | 1.08 / 1.19 — a hover need not carry on its own |
| `--focus` | `oklch(0.25 0.012 250)` | `oklch(0.95 0.004 250)` | 14.88 / 14.96 |
| `--scrim` | `oklch(0.25 0.012 250 / 0.24)` | `oklch(0 0 0 / 0.45)` | — |
| `--attention` | `oklch(0.535 0.125 74)` | `oklch(0.79 0.135 78)` | 4.91 / 8.82 |
| `--attention-wash` | `oklch(0.965 0.02 74)` | `oklch(0.32 0.05 78)` | attention on it: 4.76 / 6.50 |
| `--ok` | `oklch(0.52 0.11 152)` | `oklch(0.8 0.13 155)` | 4.87 / 9.75 |
| `--ok-wash` | `oklch(0.965 0.02 152)` | `oklch(0.32 0.05 155)` | ok on it: 4.76 / 6.99 |
| `--err` | `oklch(0.52 0.18 27)` | `oklch(0.74 0.15 25)` | 5.62 / 7.04 |
| `--err-wash` | `oklch(0.965 0.02 27)` | `oklch(0.33 0.06 25)` | err on it: 5.42 / 5.10 |

The sixteen semantics are `canvas`, `panel`, `field`, `rule`, `rule-strong`, `ink`, `muted`, `hover`,
`focus`, `scrim`, `attention`, `attention-wash`, `ok`, `ok-wash`, `err`, `err-wash`. There is no
`primary` colour: a primary fill is `ink` on `canvas`, which is why the accent never carries two
meanings.

The two canvases also live in one main-process module, because main cannot read the stylesheet, and a
test keeps the two in step.

## The bridge into ui-sdk

`@ui-sdk/core/web.css` is the parts' documented theming surface: theme it by setting its `--ui-*`
tokens on `:root`, or restyle a part on top. It is **rethemed, not replaced**, because keeping it buys
the focus, disabled, backdrop and size affordances the wrappers would otherwise each re-invent. The
bridge is twelve lines and every one points at a semantic:

```css
--ui-background: var(--canvas);       --ui-foreground: var(--ink);
--ui-muted: var(--hover);             --ui-muted-foreground: var(--muted);
--ui-border: var(--rule);             --ui-input: var(--rule-strong);
--ui-primary: var(--ink);             --ui-primary-foreground: var(--canvas);
--ui-destructive: var(--err);         --ui-ring: var(--focus);
--ui-ring-border: var(--focus);       --ui-overlay: var(--scrim);
--ui-radius: 6px;                     --ui-spacing: 0.25rem;
--ui-font-size: 13px;                 --ui-line-height: 1.3846;  /* 13/18 */
--ui-font-sans: var(--font-sans);     --ui-font-mono: var(--font-mono);
```

Three things are reset per ui-sdk's `styles.md` rather than themed: control `height` (28 px, not
`8 × --ui-spacing`), the radii its parts draw, and the `--ui-icon-*` masks.

The ten masks — `chevron`, `check`, `minus`, `plus`, `x`, `eye`, `eye-off`, `calendar`, `pipette`,
`star` — are redrawn from lucide as `url()` masks, so the composed and the stock parts are one family
and each follows the `background-color` under it. They are in `tokens.css`; no other file writes one.

## The pairs the contract promises

The guard test measures each of these, on both schemes, from the primitives above:

- **Text: 4.5 : 1.** `--ink` and `--muted` on `--canvas`, `--panel` and `--field`; each `{severity}`
  on its own wash; `--ink` on `--hover`; `--ink` on `--attention-wash`, `--ok-wash` and `--err-wash`
  where a label sits on one.
- **Control edge and focus: 3 : 1.** `--rule-strong` against `--canvas`, `--panel` and `--field`;
  `--focus` against the same three. The edge's lowest pair is the dark one against `--field`, at
  3.18 : 1; a value that reads comfortably on the dark canvas would not, because a field is lighter
  than the canvas it sits on.
- **A wash is not text.** A severity on its own wash is checked at 4.5 : 1 because the badge label is
  11 px, which is the reason the wash values are lighter than a tint would be.

`--hover` and `--rule` are deliberately below those numbers: a hover is a state that adds to an
already-legible row, and a hairline divides rather than defines a control. The pair table above is the
evidence, and the test is the enforcement.
