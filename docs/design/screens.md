# Screens

Three source-list destinations, one workspace, one Settings destination, one sheet shape. Nothing on
a source-list row carries state. Decided by
[#581](https://github.com/marcelorodrigo/duty-tracker/issues/581), corrected by
[#582](https://github.com/marcelorodrigo/duty-tracker/issues/582) and
[#583](https://github.com/marcelorodrigo/duty-tracker/issues/583).

## The shell

```
┌──────────────────┬─────────────────────────────────────────────────────────┐
│ mark + lockup    │  title-bar band: 44 px, empty, draggable                │
│                  │  (--titlebar-height; the traffic lights lead)           │
├──────────────────┼─────────────────────────────────────────────────────────┤
│ Current      ⌘1  │  workspace header: range, handover, badge, actions      │
│ Periods      ⌘2  │  segment control: Incidents | Earnings | Report         │
│ Settings     ⌘3  │                                                         │
│                  │  a display: 28 px sticky header, 32 px rows             │
│                  │                                                         │
│                  │  [ Earnings only: the pinned total, 40 px ]             │
│ update notice    │                                                         │
└──────────────────┴─────────────────────────────────────────────────────────┘
   source list                          workspace, capped at 1100 px
   220 px (64 px rail below 1080 px)
```

The window is 1280 × 800 by default, 960 × 640 at its minimum. The title-bar band is
`--titlebar-height` (44 px) and stays **empty of controls** — no documented hit-testing exists for a
native band, and a CSS drag region swallows clicks. The details are in [`shell.md`](shell.md).

## The source list

Three rows, no status:

- **`Current`** (`/`) — the workspace of the active period, or of the one that starts next; with
  neither, the empty state ([`states.md`](states.md)). `/` draws that workspace itself, with
  `Incidents` selected: choosing another segment pushes `/oncall/:id/<segment>`, because that is the
  address a reload, the tray and a deep link land on.
- **`Periods`** (`/periods`) — every period, scheduled, active and ended, as one ledger, newest first.
  `Start ▾` in the header sorts; there is no sort select above the table. The row's range is the link;
  the row's `…` holds `Open`, `Edit…`, `Delete…`. No money column.
- **`Settings`** (`/settings`) — a destination, not a second sidebar: four panes under a segment
  control, `Profile` | `Allowance` | `Calendar feed` | `Data`.

Nothing on a row but the row itself: no progress ring on the current period, no unread dot, no count.
The app has no background read that could make an unread marker true, and the one incomplete state it
can have (a skipped first run) is not knowable once the skip is recorded. The period's state lives in
the workspace header, where it is read.

The source list is 220 px wide — 1200 − 932 − 48 in #581's own measurements — and becomes a
**64 px icon rail** below 1080 px, in place: same rows, 16 px glyphs, tooltips and accessible
names. There is no drawer, no hamburger, no hover-reveal and no
toggle — the width is a function of the window, so there is no third state and no `⌥⌘S`. The
breakpoint's rule is "the source list collapses before the table has to"; the number is confirmed
against the real traffic-light group during the build.

The footer of the source list is reserved for one app-level notice — today the staged update — a 44 px
row on all three destinations. Its states and copy are in [`states.md`](states.md).

## The period workspace

`/oncall/:id` is one workspace with a segment control, not nested screens behind back buttons. The
header holds the range (title), the exact handover (muted line), the one state badge and three actions
in this order: `Log incident` (Incidents only), `Enter in MyHR` (Report only, primary) and `Edit`. Under
it, `Incidents` | `Earnings` | `Report` is the only navigation. The routes stay child routes, so a
reload, the tray and a deep link land on a segment, but no segment has its own header and none has a
back button.

- **Incidents** — the incidents display. `Log incident` opens the incident sheet.
- **Earnings** — the standby display, the incident subtotals, and the pinned total. The total lives in
  **one place: one 40 px row at the workspace's bottom edge, in this segment only.** Hairline above,
  label at 11 px, figure at 15 px on the amount column's right edge. It does not scroll. The Incidents
  and Report segments print none: an earnings figure under an incidents table reads as that table's
  total, and it is not. Only the operation's own subtotals are printed — each incident's `Subtotal`,
  the grand total — never a figure a screen summed.
- **Report** — the report display and the walk; see [`report.md`](report.md).

`New` and `Edit` are **one sheet**, not a route: 560 px, under the title-bar band, the rest of the
window dimmed. The footer is `Cancel` + `Create period` on a create, `Delete…` + `Save changes` on an
edit, with the delete confirmation a dialog on top. The incident sheet is the same surface at 480 px.
`/oncall/new` and `/oncall/:id/edit` are deleted; `?edit` and `?incident=new` are the deep links, the
pattern the tray already uses: the workspace reads the flag, opens the sheet and clears the query so a
reload does not reopen it.

## Settings

`/settings` is a destination with four panes and no second sidebar. The routes survive; the feed URL
leaves Profile for the pane named after it, and the allowance pane's inline add form becomes a sheet.

- **Profile** — the engineer profile form, with an `Appearance` section above it holding the
  three-state theme control. Profile is the personal pane and the four-pane segment control is settled
  (#581), so the theme does not get a fifth pane: one preference does not earn a destination. The
  control writes `system` | `light` | `dark` through the IPC spine; nothing in the renderer computes a
  scheme ([`tokens.md`](tokens.md)).
- **Allowance** — the compensation-rate grid, one row per rate, editing a percentage in a cell; an
  empty slot is a `+` that opens the add sheet.
- **Calendar feed** — the feed URL and its preview; `Refresh` is the only `Refresh` in the app.
- **Data** — as it is today, plus the update line (`Version 1.3.0`, `Check for updates`, and
  `1.4.0 is ready` / `Restart to update` while a build is staged) and `Start over`.

## The first run

`SetupGate` decides before any route renders, so the wizard has **no route** and cannot be linked to;
the shell never mounts under it. The wizard takes the whole window: no sidebar, no segment control, no
band controls, a 560 px column with the mark at the top. Its words and fields are its own ticket; this
contract fixes its geometry and that it stays a gate.

## The route map

Hash history stays, and `(\d+)` stays on `:id`, so a non-numeric id still falls to `not-found`.
`?edit` and `?incident=new` are query flags on `period`. Deleted means the route is gone, not aliased.

| Today | After | Name | What changed |
|---|---|---|---|
| `/` | `/` | `current` | The active-or-next period's workspace, or the empty state. The recent-past strip and the Calendar feed button leave. |
| `/past` | `/periods` | `periods` | Every period, newest first, sorted by the column header. |
| `/calendar-feed` | `/settings/feed` | `settings-feed` | Moved into Settings; the top-level route is deleted. |
| `/oncall/new` | — | — | Deleted. `New period` and `⌘N` open the period sheet. |
| `/oncall/:id` | `/oncall/:id(\d+)` | `period` | The workspace, `Incidents` selected (child route with an empty path). |
| `/oncall/:id/earnings` | `/oncall/:id(\d+)/earnings` | `period-earnings` | Same URL, now a child of the workspace: no own header, no back button, the pinned total. |
| `/oncall/:id/report` | `/oncall/:id(\d+)/report` | `period-report` | Same URL, now the `Report` segment. |
| `/oncall/:id/edit` | — | — | Deleted. `Edit` opens the period sheet; `/oncall/:id?edit` is the deep link. |
| `/settings` | `/settings` | `settings` | Kept; the index still redirects to `profile`. |
| `/settings/profile` | `/settings/profile` | `settings-profile` | Kept; the feed URL leaves the form. |
| `/settings/allowance` | `/settings/allowance` | `settings-allowance` | Kept; the inline add form becomes a sheet. |
| `/settings/data` | `/settings/data` | `settings-data` | Kept as it is. |
| — | `/settings/feed` | `settings-feed` | New: the calendar feed. |
| `/:pathMatch(.*)*` | `/:pathMatch(.*)*` | `not-found` | Kept, rendered inside the shell so the sidebar survives a dead address. |
| `SetupWizard` | no route | — | Unchanged: `SetupGate` decides before any route renders. |

## Every page in `app/src/renderer/src/pages/`

| File today | Disposition | Where it lives now |
|---|---|---|
| `HomePage.vue` | Split | `CurrentPage` (`/`) + the Periods list |
| `PastPage.vue` | Merged | `PeriodsPage` (`/periods`) |
| `OnCallPeriodPage.vue` | Kept, rewritten | `PeriodWorkspacePage` (`/oncall/:id`) |
| `EarningsPage.vue` | Merged into the workspace | `PeriodEarningsSegment` |
| `ReportPage.vue` | Merged into the workspace | `PeriodReportSegment` |
| `NewOnCallPeriodPage.vue` | Deleted route | the period sheet, mode `create` |
| `EditOnCallPeriodPage.vue` | Deleted route | the period sheet, mode `edit` (with `Delete…`) |
| `CalendarFeedPage.vue` | Moved into Settings | `SettingsFeedPage` (`/settings/feed`) |
| `SettingsLayout.vue` | Kept, rewritten | `SettingsPage` (`/settings`) with the four-way segment control |
| `SettingsProfilePage.vue` | Kept | `/settings/profile` |
| `SettingsAllowancePage.vue` | Kept, tightened | `/settings/allowance` |
| `SettingsDataPage.vue` | Kept | `/settings/data` |
| `NotFoundPage.vue` | Kept, rehoused | inside the shell, as a workspace panel |

Deleted outright, with nothing replacing them: the header's settings icon, the header's theme button
(the three-state preference is a Settings control), the three period screens' back buttons, the
duplicate "Edit the period and its holidays" link, `HomePage`'s recent-past strip, and
`NotFoundPage`'s promise of a "Dashboard".

## Full screen and the window's narrowest

- **Narrow (below 1080 px):** the 64 px rail replaces the source list in place. No drawer.
- **Full screen:** the band goes. AppKit hides the title bar and the lights, so the 44 px band and its
  12 px leading pocket collapse to zero; the shell takes a `window-state` command on
  `APP_COMMAND_CHANNEL` and swaps `--titlebar-height`.
- **Nothing runs before first paint.** The theme is resolved in main before the window exists; no
  screen computes a colour in script.
- **The display stops growing at 1100 px.** At full screen the window adds canvas, not column width.
  The header, the segment row and the pinned total share the cap.
