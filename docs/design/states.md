# States

This app has almost no loading, so it says almost nothing about it — and every other non-happy-path
situation gets a named surface and a fixed sentence. Decided by
[#582](https://github.com/marcelorodrigo/duty-tracker/issues/582); the report's action is
[#583](https://github.com/marcelorodrigo/duty-tracker/issues/583)'s correction.

Every read and write but two is an IPC call into an in-process SQLite store — `node:sqlite` on a local
file, opened and migrated in main before the window exists. A page of 20 rows is sub-millisecond.
**Therefore: no skeleton and no spinner anywhere.** A skeleton on a 1 ms read is a lie about what is
coming, and a spinner claims a shape is unknown when it is not.

Surface is `inline` (inside the surface that owns the content), `pane` (a body-level box in the
workspace), `toast`, `modal` (the sheet), `full-window` (before there is a shell) — or **none**, where
the answer is explicitly no state.

## Loading

| Situation | Surface | What it says |
|---|---|---|
| A local first read on any destination | inline | Nothing for 150 ms, then `Loading…` in the 32 px slot where the content lands. No skeleton, no spinner, no full-window state. |
| A re-read of content already on screen | inline | None — the rows stay; a static 2 px `--ink` rule under the workspace header is the whole signal. It is a rule, not a sweep, so `prefers-reduced-motion` has nothing to turn off. It is **not** amber: on this map amber is warning and overtime ([`identity.md`](identity.md)). |
| The next page of the ledger or the incident list | inline | Nothing for 150 ms, then a 32 px last row: `Loading more…`. No pager, no counts. |
| The calendar-feed preview (network) | inline | `Fetching the feed…` under the URL field; `Refresh` disabled; the previous preview stays. |
| An update check or download in progress | **none** | No percentage — main emits `update-ready` and nothing earlier. The first thing said is `1.4.0 ready`, once the build is staged. |

The 150 ms rule is one affordance, not a component: a body draws nothing for the first 150 ms and only
then a single 13 px `--muted` line. Nothing in this vocabulary animates.

## Empty, tier 1 — the destination's whole purpose is missing

| Situation | Surface | What it says |
|---|---|---|
| `Current` with no active or scheduled period | pane | `No on-call period yet` / `Create one and it becomes the current period here. A period is one handover to the next: Monday 14:00 to Monday 14:00.` / `New period`, `Browse periods`. |
| `Periods` with no periods at all | pane | `No on-call periods yet` / `A period is one handover to the next: Monday 14:00 to Monday 14:00. Create one and the ledger starts here.` / `New period`. |
| An address that is not a route | pane | `There is no page at that address` / `It may have moved, or the shortcut may be out of date.` / `Go to Current`. The sidebar survives: this is inside the shell, not a full window. |

## Empty, tier 2 — a normal absence, said once, at the row height

| Situation | Surface | What it says |
|---|---|---|
| A period with no incidents | inline | `No incidents logged for this period.` in the table's body, spanning its columns. |
| A period that has not started | inline | `Incidents can be logged once the period has started.` above the incidents table, and no `Log incident` action. |
| Earnings with no incident hours | inline | `No incidents in this period.` |
| A report with no overtime | inline | `No overtime in this period.`; the group stays. |
| No feed URL saved | inline | `Save a calendar feed URL to preview its events.` No panel and no button — the field above is the action. |
| The feed answers no events | inline | `No upcoming events.` / `No events in the past year.` |

## Empty, tier 3 — explicitly no state

| Situation | Surface | Why |
|---|---|---|
| A rate group with no day at that rate, in the report | **none** | The group is absent, not empty: an empty table would read as a calculation that produced nothing. |
| An allowance slot that pays nothing | **none** | Every cell is drawn; an empty slot is a `+` that opens the add sheet. |
| A period with no holidays | **none** | The ledger's Holidays cell shows `—`; the sheet shows only its add-holiday row. `No holidays for this period` disappears with the section that carried it. |
| A clock tick, a selection, a control's own value | **none** | These are controls, not states. |

## Errors — reads

| Situation | Surface | What it says |
|---|---|---|
| A first read fails (periods, a period, incidents, earnings, report, profile, rate table) | pane | Solid panel: `The periods could not be read` / the store's own sentence / `Try again`. Titles vary by object only. |
| A later page or a re-read fails while rows are on screen | inline | A strip above the surviving rows: `More incidents could not be read` / `Try again`. The rows below are not removed. |
| The clock cannot be read | inline | One strip at the top of the workspace body: `The clock could not be read. Nothing can be labelled until it answers.` / `Try again`. Status badges and clock-derived figures are not drawn; rows, dates and clock-independent figures stay. |
| The feed preview fails | pane | Inside the pane, where the preview was: `The feed could not be read` / the message / `Try again`; the URL field keeps its value. |
| An update check or download fails | inline | In the Settings update line: `Could not check for updates.` / `Try again`. No toast — nothing was lost. |
| Whether setup is finished cannot be read | full-window | `Duty Tracker could not tell whether setup is finished` / the message / `Try again`. No reset offered. Never the wizard as a guess. |

## Errors — writes

| Situation | Surface | What it says |
|---|---|---|
| A write fails and its optimistic value is reverted | toast | Persistent: `Incident was not saved` / the message and what happened to the row / `Dismiss`. One toast per surface; a second failure replaces the first. |
| A failure that names fields (`VALIDATION_FAILED`, or a domain refusal carrying `details`) | inline | The field's own message on the input or row; no toast. A detail keyed to the payload (`''`) is one line above the form's actions. **The existing contract in `app/AGENTS.md`, restated — not changed.** |

## Writes that land, and destructive confirmations

| Situation | Surface | What it says |
|---|---|---|
| The change is visible where it happened (the allowance grid, the profile, an incident saved from the sheet, a period created or edited from its sheet) | **none** | No toast. The changed row or the sheet closing is the confirmation. |
| The change is not visible there (deleting an incident or a period, starting over) | toast, 4 s | `Incident deleted`, `Period deleted`, `The app was reset` — a label, so no full stop. **Three acts, not four**: `Copied for MyHR` no longer exists, because the report is a walk ([`report.md`](report.md)). |
| Deleting a period | modal | `Delete period?` / `This permanently deletes the on-call period from … to …, together with its holidays and incidents. This cannot be undone.` / `Cancel`, `Delete period`. |
| Deleting an incident | modal | `Delete incident?` / `This deletes … — … to … — and the overtime it carries. This cannot be undone.` / `Cancel`, `Delete incident`. |
| Starting over | modal | The existing sheet, unchanged. |
| A confirmation is pending | modal | The destructive button carries the pending state; `Escape` and the backdrop do nothing; no typed phrase, no second step. |

## The update notice and first run

| Situation | Surface | What it says |
|---|---|---|
| A build is staged | inline | The source list's reserved 44 px footer, on all three destinations: `1.4.0 ready`, `Not now`, `Restart`. Dismissal lasts the session — not a settings write, because cache cleanup must not resurrect a notice the person put away. |
| Restarting | inline | The same slot: `Restarting…`, action disabled. |
| First run | **none** | No sidebar, so no notice: a first run has no work to lose. |
| The notice was dismissed or is stale | inline | Settings → Data: `Version 1.3.0` / `Check for updates`, and `1.3.0 is the latest version` only once a check has answered that nothing newer exists. While a build is staged the line reads `1.4.0 is ready` with `Restart to update`, dismissed notice or not: the installed version is not the latest one, and saying so beside a restart action would contradict it. |
| Whether setup is finished has not answered | full-window | The canvas and the 20 px mark; after 150 ms the same `Loading…` line. Never the wizard as a guess. |
| The wizard is due | full-window | The gate and the geometry stand ([`screens.md`](screens.md)); its words and fields are its own ticket. |

## One exception to "no counts"

[#582](https://github.com/marcelorodrigo/duty-tracker/issues/582) refused a count in a header
(`12 of 47`) because `totalElements` invites being read as a priced figure. The walk's eyebrow
`Entry 7 of 16` counts **drawn lines**, not money, so it is allowed. It is written down here so a later
build does not "fix" it back to silence.

## Copy voice

- **Sentence case in the window; Title Case only in the macOS menu.** Controls and headings are
  `New period`, `Log incident`, `Try again`, `Delete period`. The menu is main-process and Apple's
  idiom (`Check for Updates…`), and the split is deliberate — a build must not "fix" one to match the
  other.
- **Errors: what failed, then why, then the one way back.** No `Error:`, no `Oops`, no exclamation
  mark, no contractions, no apology.
- **Empty invitations may address you; errors never do.**
- **Nothing is "just", "simply" or "successfully".**

The dictionary that keeps it consistent: `on-call period` then `period` (never "shift"); `incident`;
`holiday`; `Active` / `Scheduled` / **`Ended`** (not `Past`); `Try again` for a failed read, `Refresh`
only for the feed; `Restart` for an update; `Not now` to dismiss; `1 Dec 2025 14:00` (no leading zero,
24-hour); `01/12/2025` in a holiday row; `€16.08` — the stored exact decimal, dot, no grouping; `7`,
`35%` — no padding; British spelling.

The code consequences of this vocabulary: `statusLabel`'s `Past` → `Ended`; `formatDate` stops padding
the day; the two per-screen clock alerts become one shell strip; `reportSuccess` is called only by the
three acts above; and the eight empty-state and seven read-failure sentences become constants instead
of per-screen literals.

## Refused

- **Skeletons for the tables**, and **a delayed spinner** instead of a line.
- **Keeping the per-screen clock alerts**: one read, one retry, one place.
- **An undo toast instead of delete confirmation**: the store has no undo, so the lane would need a new
  operation and a resurrection state — not a presentation decision.
- **A download percentage**: it would need main-process events that do not exist.
- **A count of periods in the ledger's header.**
