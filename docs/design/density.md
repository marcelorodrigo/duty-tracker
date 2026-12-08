# Density and type rules

One density, one rhythm, one motion budget. A density toggle is a web-era setting and does not ship;
a second row height is a new decision, not a local convenience. Decided by
[#581](https://github.com/marcelorodrigo/duty-tracker/issues/581) and
[#584](https://github.com/marcelorodrigo/duty-tracker/issues/584); the values are tokens in
[`tokens.md`](tokens.md).

## Sizes

| Thing | Value | Notes |
|---|---|---|
| Control height | 28 px | Every button, input, select and date-time field. |
| Compact control | 24 px | The one local exception, for a control inside a 32 px table row. |
| Table row | 32 px | One line, never wraps. |
| Group heading | 24 px | The only other row height, inside a table. |
| Table header | 28 px | Sticky, opaque `--panel`. |
| Pinned total row | 40 px | Hairline above, label 11 px, figure 15 px. |
| Sidebar footer notice | 44 px | Reserved on every destination; see [`states.md`](states.md). |
| Title-bar band | 44 px | `--titlebar-height`, equal to the constant main passes to `titleBarOverlay`. |
| Period sheet | 560 px wide | Under the band, rest of the window dimmed. |
| Incident sheet | 480 px wide | The same surface. |
| Source list | 220 px | A 64 px icon rail below 1080 px. |
| Workspace padding | 24 px each side | Leaves 848 px at the 960 px floor with the rail. |
| Content cap | 1100 px | A display adds canvas beyond it, never column width. |
| Spacing rhythm | 4 px | `--spacing` is Tailwind's `0.25rem`; every gap, inset and column width is a multiple of 4. |
| Radii | 6 / 10 / 14 px | `--radius-sm` controls, `--radius-md` panels and fields, `--radius-lg` sheets. |

No shadows. A surface is separated by a hairline (`--rule`) or by a scrim, never by elevation. A
sheet is `--panel` on `--scrim`, radius 14, a 1 px `--rule` edge.

## Interaction states

The same four states on every interactive surface, so a build never invents a fifth:

| State | Expression |
|---|---|
| Rest | The variant's own fill and edge. |
| Hover | Fill `--hover` (or `{severity}-wash` for a destructive action), no transform, no shadow. |
| Press | The hover fill, held. No scale, no offset, no ripple. |
| Focus-visible | A 2 px `--focus` outline with a 2 px offset. Never the accent, never removed, and never suppressed because a pointer also works. |
| Disabled | Text and edge `--muted`, no hover, `cursor: not-allowed`. A disabled control takes the part's native semantics: `disabled`, so it leaves the Tab order, cannot be activated and is skipped by form submission. `aria-disabled` is not a second state — where a control's absence needs explaining, the sentence says it in the surface, never a tooltip on a control a keyboard cannot reach. |
| Invalid | Edge `--err`, message at 11 px in `--err` under the field; the focus ring stays `--focus`. |

A row's actions appear on hover **and** on focus-within, so a keyboard never has to guess where they
are. The current source-list destination is `--ink` at weight 500 on `--panel` — weight, not a wash.

## Motion

| Transition | Duration |
|---|---|
| A state change (hover, focus, press, a disabled control) | 120 ms |
| Something entering (a sheet, a toast, a strip) | 160 ms |
| Everything, under `prefers-reduced-motion: reduce` | none — `base.css` resets it |

Nothing in the state vocabulary animates: a loading line, an empty panel and an error strip appear,
they do not fade in. A spinner does not exist, so there is no rotation to reduce.

## Figures

Every figure that can change is tabular and set in Plex Mono:

- **Money** keeps the stored exact decimal: `€16.08`, dot, no grouping, two places.
- **Hours** keep the answer's scale dropped to its significant text — `7.0000` draws as `7` — and a
  percentage loses the rate column's padding: `50.0000` draws as `50%`. This is the rule the report
  and the walk share, and the one the old clipboard sheet got wrong.
- **Dates** in prose and headings are `1 Dec 2025 14:00` (no leading zero, 24-hour). A holiday row
  uses `01/12/2025`.
- **Percentages and counts** are unpadded: `7`, `35%`.

Right-aligned in a column, left-aligned in a sentence. A stored value is never re-rounded for display:
the calculation's scale is the truth, and a figure the app recomputed on screen would be a number the
calculation did not produce.

## Type

The ramp and its assignments are in [`identity.md`](identity.md#type-rules). One rule sits on top: a
label is 11 px and tracked `0.01em`; a figure is never 11 px.
