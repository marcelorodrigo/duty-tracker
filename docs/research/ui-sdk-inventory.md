# @ui-sdk/vue gap inventory (throwaway research note, never merged)

Resolved against `@ui-sdk/vue` / `@ui-sdk/core` `0.1.0-beta.24`, Vue `3.5.47`, Tailwind `4.3.5`.
Ticket: the map's `@ui-sdk/vue gap inventory` research ticket.

## What the library is

70+ entries in `node_modules/@ui-sdk/vue/package.json` `exports`, one module per component, **all
unstyled parts**. Peers: `vue >=3.5` and `@ui-sdk/core`; the Nuxt packages are optional. No runtime
dependencies. Plain Vite works — the Nuxt module only auto-registers parts, so in Vite you import per
entry: `import { Dialog } from "@ui-sdk/vue/dialog"`.

Styling is `data-slot` attributes plus state attributes (`data-open`, `data-pressed`,
`data-starting-style`), read from the DOM or from a `#render` slot's `state`.

## Mapping against the renderer's usage (~170 call sites, 15 files)

| Current | ui-sdk | Kind |
|---|---|---|
| `UButton` (60) | `button` | direct part, unstyled; variants arrive as `data-*` |
| `UInput` (15) | `input` | direct |
| `UFormField` (19) | `field` (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`) | compose; no `error`/`hint` props |
| `USelect` (1) | `select` (Trigger/Value/Content/Item) | compose |
| `UModal` (5) | `dialog` (`Dialog`, `DialogBackdrop`, `DialogContent`, `DialogTitle`, `DialogClose`) | compose; `v-model:open` and `dismissible` map 1:1, but no `title` prop and no `#body`/`#footer` slots |
| `UInputDate` (5) | `date-input` with `granularity="minute"` | partial: `date-picker`/`calendar` are **date-only**, so the popup cannot carry time |
| `UIcon` (22) | — | missing |
| `UAlert` (20), `UBadge` (2), `UCard` (1) | — | missing, build |
| `UApp`, `UHeader`, `UMain`, `UContainer` | — | missing; `UApp` is unnecessary (no providers, no portals) |
| `UColorModeButton` | — | missing; `createColorScheme` + preferences in core |
| — (toast, 10 files) | `createToaster()` + `ToastRegion`, and `toast()` callable outside components | composable from core |

## Token and theming model

No Tailwind plugin, no `@theme` extension, no colour scale. The optional default look is
`@ui-sdk/core/dist/web.css`: plain custom properties inside `@layer ui-sdk` —
`--ui-background`, `--ui-foreground`, `--ui-border`, `--ui-primary`, `--ui-radius`, `--ui-spacing`.
`layer.css` is only `@layer ui-sdk;`, which `assets/css/main.css` already imports first.

Dark mode is its own, by `color-scheme` + `light-dark()` — **not** by class, media query or data
attribute:

```css
:where(:root, :host) { color-scheme: light dark; --ui-background: light-dark(oklch(1 0 0), oklch(0.145 0 0)); }
```

A switch needs its own attribute mapping (`[data-color-scheme="dark"] { color-scheme: dark }`,
`[data-color-scheme="system"] { color-scheme: light dark }`). This is why the token contract has to
own the scheme mapping rather than lean on a `.dark` class.

## Gaps that matter

- **Modal with focus trap** — covered, strictly better than `UModal`: dialogs open in the top layer,
  trap focus, make the page inert; `modal` prop accepts `true | "trap-focus" | false`,
  `close-on-outside-press`, `dismissible` + `@dismiss-attempt`, nested dialogs, `initial-focus` /
  `final-focus`, and controllers (`createDialogController`).
- **Toast** — composable from core. `toast()` works outside components, which matters because the
  app raises failures from `src/renderer/src/queries/`. The call shape changes from
  `toast.add({ title, description, color })` to `toast("…", { description })`.
- **Date *and* time** — `date-input` with `granularity="minute"` emits exactly `"2026-11-02T14:30"`,
  which is the app's stored wall-clock format, so `@internationalized/date` and the `dateTimeOf` /
  `dateOf` adapters in `utils/dates.ts` can go. But `date-picker`/`calendar` are string-only with no
  time and no time zone, so the segments-plus-popup field becomes segments plus a `time-input`, or a
  `DateInput` inside a popover composed by hand.
- **Table with density** — nothing. There is no table or grid export at all; the app already uses
  native `<table>` in `AllowanceTable.vue`, `EarningsPage.vue`, `ReportPage.vue`. Density is a
  concept core models (`createPreference`).
- **Tabs** — covered, but `SettingsLayout.vue` uses `RouterLink` tabs, not `UTabs`, so nothing to
  replace.
- **Sidebar** — no sidebar part. `navigation-menu`, `menubar`, `drawer`, `scroll-area`, `resizable`,
  `tree`, `command` are the composable pieces. `UHeader`/`UMain`/`UContainer` are a `<header>`, a
  `<main>` and a max-width wrapper — a few Tailwind classes.
- **Icons** — none shipped, none expected. Its own chrome icons are inline SVG data URIs in
  `web.css` (`--ui-icon-chevron`, `--ui-icon-check`, `--ui-icon-x`, `--ui-icon-calendar`,
  `--ui-icon-eye`). Its examples import directly: `import { CalendarIcon } from "@lucide/vue"`.

## Integration risks

1. **`pnpm verify`** — `lint`, `build` and `typecheck` all lean on the Nuxt UI Vite plugin.
   `electron.vite.config.mts` and `vitest.config.mts` both call `ui({…})`; that call generates
   `node_modules/.nuxt-ui/ui.css` and `src/renderer/components.d.ts`, and `tsconfig.web.json`
   `include`s the latter. Dropping the plugin means dropping that include and giving all 15 `U*`
   tags real imports (there is no `unplugin-vue-components` resolver for `@ui-sdk/vue`).
2. **Locale** — `App.vue` passes `en_gb` from `@nuxt/ui/locale`; `App.test.ts` asserts
   `button[aria-label^="Switch to "]`, which comes from that locale. ui-sdk has no locale provider
   and reads `lang`; `index.html` says `lang="en"`, so en-GB date order is lost unless passed
   explicitly.
3. **happy-dom** — ui-sdk popups use the native Popover API (`showPopover`/`hidePopover`) and
   explicitly do not shim test DOMs; the docs suggest `HTMLElement.prototype.showPopover ??= () => {}`
   and `Element.prototype.getAnimations ??= () => []`. Five `UModal`s are mounted today.
4. **dependency-cruiser** — unaffected; its rules only constrain `src/main` and `src/contract`.
5. **CSS layers** — no conflict, but a silent one exists today: Nuxt UI's tokens sit in
   `@layer theme`, which precedes `components`, so during coexistence Nuxt UI wins on the only two
   colliding names, `--ui-border` and `--ui-radius`.
6. **Two things to re-add when Nuxt UI goes** — `@custom-variant dark (&:where(.dark, .dark *))`
   (Nuxt UI's stylesheet supplies it; `AppLogo.vue` uses `dark:hidden`), and the `data-color-scheme`
   mapping, because `web.css` sets `color-scheme: light dark` on `:root` and `light-dark()` will
   otherwise resolve light on a light-mode OS.
7. **Unstyled by default** — ~60 `UButton` usages carry `color`/`variant`/`size`/`loading`/`icon`,
   25 carry `to`. Each needs a local wrapper mapping props to classes, and the wrapper must render a
   `RouterLink`.

## Icon decision

Per-icon ESM components instead of string lookup. Bundle-versus-runtime is unchanged — both bundle
at build time and neither fetches at runtime, which `app://` requires — and tree-shaking is cleaner,
since only imported icons ship instead of whatever the client-bundle glob scanned. The cost is
ergonomics: `icon="i-lucide-settings"` becomes an import plus `<SettingsIcon />` at ~80 sites, and a
string-named icon carried as data no longer works.

## Verdict

Viable, better in places (dialog focus and dismiss semantics, `toast()` outside components,
`granularity="minute"` strings removing a dependency), but **not a drop-in**: it is a headless parts
library against ~170 styled call sites. The work is a renderer-local design layer — `AppButton`,
`AppAlert`, `AppBadge`, `AppCard`, `AppIcon`, an app field wrapper, a date-time field built on
`date-input` + `time-input` — plus a token mapping that replaces `--ui-bg`/`--ui-text`/`--ui-border`,
the `dark` custom variant, en-GB locale plumbing, a toaster region at the root, and popover /
`getAnimations` stubs in the vitest setup. Two dependencies become zero plugins, simplifying both
Vite configs and deleting the generated `components.d.ts`.
