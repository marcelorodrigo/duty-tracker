# The data display

Every list is a designed table: a data display, not `<table>` chrome. Column rhythm, tabular
numerals, right-aligned figures, a sticky header, a hover wash and a total row — and still a real
table semantically, because the report's copy target and screen readers depend on it.

Decided by [#581](https://github.com/marcelorodrigo/duty-tracker/issues/581); implemented by
`AppDataDisplay` ([`wrappers.md`](wrappers.md)).

## Anatomy

| Part | Height | Type and tokens |
|---|---|---|
| Header | 28 px, sticky, opaque `--panel` | 11 px / 500, `--muted`, `tracking-label`, `scope="col"`, a `--rule` bottom edge |
| Group heading | 24 px | 11 px / 500, `--muted`, spans all columns; the only second row height in the system |
| Row | 32 px, one line, never wraps | 13 px `--ink` in text cells; 12 px Plex Mono tabular figures in figure cells |
| Total row | 40 px, `tfoot` or an equivalent footer | label 11 px `--muted`, figure 15 px `--ink` at weight 500, a `--rule` top edge |
| Row actions | 44 px column | one 24 px compact control, visible on hover **and** focus-within |

- A `--rule` hairline sits below every row; there is no zebra striping, no card border and no shadow.
- The hover wash is `--hover`, the whole row, and it is the only hover.
- **Figures are right-aligned and tabular**, in Plex Mono, so a column never loses its alignment. An
  overtime figure is `--attention`; every other figure is `--ink`.
- **Text truncates with a tooltip; it never wraps.** A row is 32 px, always.
- A capped day prints `Capped at 15h` as an `AppBadge` on `attention` in the cell that carries the
  hours, beside the figure on the same line, because a day the 15-hour cap shortened must not look
  like a short day. The Hours column is dimensioned for the pair — `15` and the badge — not for the
  figure alone.
- A cell that has no value prints `—`. It never prints an empty box: a blank cell reads as something
  the calculation forgot.

## Column widths

The 960 px floor is dimensioned for, not degraded to. The rail is 64 px and the workspace padding
24 px each side, leaving **848 px**; at 1280 px the workspace is 928 px and at 1200 px it is 932 px.
Every display is built from one flexible text column and fixed figure columns on the 4 px grid.

| Display | Fixed columns | Flexible | Fits at 848 |
|---|---|---|---|
| Periods ledger | Start 150, End 150, Status 110, actions 44 = **454** | Holidays 394 | yes |
| Standby (Earnings) | Date 96, Day 88, Hours 132, Rate 88, Amount 96 = **500** | Text 348 (432 at 932) | yes |
| Incidents | Window 200, actions 44 = **244** | Name and hours summary split the remaining **604** | yes |
| Report | the standby set above | the rate-type groups' own text | yes |

`static` widths are content widths, not percentages: a figure column does not grow because the window
did. **The display stops growing at 1100 px** — beyond that the window adds canvas, and the amount
column does not drift two screen-widths from the day it prices.

Hours is **132**, not the 112 this table carried before the rewrite's visual pass (#617). The
sentence below dimensions the column for the figure *and* the `Capped at 15h` badge. Measured in the
packaged window: the pair is 112 px wide, and the cell's own `padding: 0 8px` takes 16 more, so a
112 px column holds 96 and drew the badge as `15 …`. 128 holds the pair exactly; the column takes one
step of the 4 px grid beyond it so that the cell's `text-overflow: ellipsis` never sits on the
measurement.

There is no responsive mode and no horizontal scroll: a column that does not fit is a column that was
dimensioned wrong, and the fix is the dimension.

## Semantics

A native `<table>` with `thead`, `tbody`, `tfoot` where there is a total, `scope="col"` on every
header, and no `role` overrides. A row's primary link is the range/name cell; the row's actions live in
their own cell and are reachable by Tab, not only by hover. A row is not a link: clicking the wash does
nothing, because a data display is read, not navigated by accident.

## Empty and failing bodies

A body with nothing to show keeps its **header** and says one line at row height — `No incidents
logged for this period.`, `No incidents in this period.`, `No overtime in this period.` — spanning the
columns. A failed first read replaces the whole display with a panel, and a failed next page adds a
strip above the rows that survived. Both are in [`states.md`](states.md).

## Long lists

A display never paginates, virtualises or filters on its own. The lists that can grow are the
Periods ledger and the incidents list; both load in pages the screen asks for (`useInfiniteList`), so a
long list is a scroll under a sticky header with `Loading more…` as its 32 px last row. No pager, no
counts, no "12 of 47" — a period count invites being read as a figure the calculations produce.
