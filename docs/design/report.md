# The report

The report is a screen you read and then **a walk you follow**. Nothing leaves the app: no clipboard,
no rich text, no print stylesheet, no PDF. Decided by
[#583](https://github.com/marcelorodrigo/duty-tracker/issues/583).

The reason is that the second life of a report — the document someone pastes — was fiction. There is
no automated consumer on the other side: `doc/hr-submission-guide.md` is a procedure a person follows
in Okta, picking a plan and an option from two dropdowns and typing a date and an hours figure. What
the reader actually does, sixteen times, is: read one entry → type three or four fields into a browser
form → next. That loop is the surface.

## The `Report` segment

`/oncall/:id/report`, a segment of the workspace like the other two — no own header, no back button.

- The body is a designed display ([`data-display.md`](data-display.md)): a **minimal summary** — range,
  exact handover, incident count, holidays — then the standby lines grouped by rate type, then the
  overtime lines in the answer's order.
- The action slot holds **`Enter in MyHR`**, primary, before `Edit`. It replaces `Copy for MyHR`.
- Under the summary, **one note line** satisfies `doc/spec.md` § 6.2's "notes for days that trigger
  time-for-time instead of overtime": `A day off, or a part-time day, is time-for-time, not overtime —
  discuss it with your manager.` It is fixed copy from `doc/edge-cases.md`, not a computed row: the
  answer cannot tell a day off from a working day, and a holiday's overtime is claimable like any
  other, so no per-day note is invented.
- There is no tick, no progress, no stored position and no completion claim anywhere on the segment.
- The segment prints no total: the earnings figure belongs to the `Earnings` segment.

## The walk

`Enter in MyHR` opens a 560 px sheet — the period sheet's geometry, under the title-bar band, the rest
of the window dimmed — that shows **one entry at a time**. The report behind it stays visible and
untouched.

```
┌────────────────────────────────────────────────────────────┐
│  Entry 7 of 16                    1 Dec 2025 14:00 → 8 Dec  │  ← eyebrow 11 px, period beside it
│                                                            │
│  Plan      NL Allowances - Standby allowance               │  ← 13 px, labelled rows
│  Option    Sunday/Holiday · Company day                    │
│  ────────────────────────────────────────────────────────  │  ← --rule
│  4 Dec 2025                   24                           │  ← 20 px, Plex Mono
│                                                            │
│  [ Back ]                                        [ Next ]  │
└────────────────────────────────────────────────────────────┘
```

- **Two chosen values above the rule**: plan and option, the strings MyHR's dropdowns show, at 13 px.
  A holiday is named on the option line, because the option is how the form prices it; an allowance
  line names the bracket and both dropdown strings MyHR may show under it (`Extra Hours 35% · Hours
  overtime all 35%`).
- **Two typed values below the rule**: date and hours, at 20 px in Plex Mono, because they are what the
  reader types.
- **The foot never changes width**: `Back` is disabled rather than absent on entry 1, and the last
  entry's primary button is `Done`.
- **The count is drawn lines**, `standbyLines.length + overtimeLines.length` — the report's own answer,
  not a new read. The eyebrow is rebuilt by navigation, so position is a function of where you are.
- **Hours are the answer's figures with the store's scale dropped**: `7.0000` draws as `7`. That is the
  rule every figure follows.

### The order

The form's, not the report's grouping: **standby grouped by rate type, then by date**, because MyHR
makes you set the option dropdown before a day can be entered; then **the overtime lines in the
answer's order**.

For `fixtures/golden/report-full-week-with-holiday-and-incidents.json` that is sixteen entries:

| # | Plan | Option | Date | Hours |
|---|---|---|---|---|
| 1–6 | `NL Allowances - Standby allowance` | `Monday-Saturday` | 1, 2, 3, 5, 6, 8 Dec 2025 | 7, 15, 15, 15, 24, 9 |
| 7 | `NL Allowances - Standby allowance` | `Sunday/Holiday` (Company day) | 4 Dec 2025 | 24 |
| 8 | `NL Allowances - Standby allowance` | `Sunday/Holiday` | 7 Dec 2025 | 24 |
| 9–16 | `NL Overtime Hours` | `Overtime hours` on each base line; `Extra Hours 35% · Hours overtime all 35%`, then `Extra Hours 100% · Hours overtime all 100%`, then `Extra Hours 50% · Hours overtime all 50%` (twice) on the allowance lines | 1, 1, 4, 4, 5, 5, 6, 6 Dec 2025 | 3, 3, 1, 1, 1, 1, 1, 1 |

An allowance line names both strings because MyHR shows one of two options for the same bracket and
the report cannot know which; the base line is the one option MyHR always has, `Overtime hours`.

## No state

There is no tick, no struck row, no stored position and no completion claim, and this is the
substantive decision in this document. **A tick is a shadow record that can disagree with MyHR**:
sixteen struck rows leave the app claiming "entered" when only the HR system can verify it, and a
mis-clicked or addled tick makes the report lie — a missed or duplicate contribution is a real HR
problem, not a UI annoyance. A walk cannot lie: it holds nothing, so nothing can be stale, and it can
only ever be on one entry. Closing the sheet — `Escape`, the backdrop, the close button — loses
nothing that pressing `Next` cannot rebuild, and the report behind it is unchanged after a walk.

## Behaviour

- `Enter` activates the control that has focus — `Back`, `Next`/`Done`, or the sheet's close — and so
  advances only while the primary button holds focus, which is where focus starts; `→` advances
  whatever has focus; `←` goes back; `Escape` closes; the backdrop closes too, because nothing is
  at stake.
- Focus starts on the primary button and is trapped while the sheet is open; focus returns to
  `Enter in MyHR` on close.
- Each entry change is announced politely: `Entry 7 of 16. NL Allowances - Standby allowance.
  Sunday/Holiday. 4 December 2025. 24 hours.` The close button has an accessible name.
- The sheet reads the one report answer the segment already holds. It opens no second read, writes
  nothing, and closing it is the whole teardown.

## Refused

- **Ticks and struck rows** — the shadow-ledger argument above.
- **Clipboard as plain text, as rich text, as a print stylesheet, as a PDF** — each is a second artefact
  to keep true to a calculation the reader never reads from a file, and a web form flattens rich text
  anyway.
- **A second `BrowserWindow`** — its own theme resolution before paint, preload, menu, close behaviour
  and route tree, for a window the reader is not looking at.
- **A full-window walk or a kiosk mode** — the list behind is the list being walked, not something to
  hide.
- **A completion panel or toast** (`All 16 entries entered`) — a claim only MyHR can verify.
- **Per-entry copy buttons, copyable cells, a "what you'll paste" preview** — nothing is copied.
- **Workflow commentary in the sheet** — the two-entries-per-bracket rule, manager approval and the
  time-for-time wording are the guide's words, and `doc/`'s; the report body carries the one note
  above and the sheet stays free of commentary.
- **A "no entries" walk state** — every period prices at least one standby day, so the walk always has
  at least one entry.

## What the walk deletes, for the cutover

| Surface | What happens |
|---|---|
| `ReportPage.vue` | Kept, rewritten as `PeriodReportSegment`: the display, the minimal summary, `Enter in MyHR` in the action slot. |
| The walk sheet | New component: eyebrow with the period, two chosen values, two typed values, `Back`/`Next`/`Done`; the sheet surface, a focus trap and a live region. |
| `Enter in MyHR` | New action, keyboard-first. |
| `clipboard:write` | **Deleted**: `contract/operations.ts`, `contract/names.ts`, the `ipc/handlers.ts` wiring, `main/gateway/clipboard.ts`, `main/platform/clipboard.ts`, the preload method and the composition root's parameter. Native Edit roles still copy a selection. |
| `queries/clipboard.ts`, `composables/useReportCopy.ts` | **Deleted**. |
| `utils/myhr.ts` | Shrinks: `myhrSheet()` goes and **its `formatDateShort`/`formatDateTime` imports go with it**, while `plainDecimal` stays — `overtimeOptionLabel` still calls it. The two plan constants and the two option-label functions stay, because the walk and the group headings print the form's own spelling, and `overtimeOptionLabel` returns `Overtime hours` on a base line and both dropdown strings on an allowance line (`Extra Hours 35% · Hours overtime all 35%`). |
| `test/renderer/myhr-sheet.test.ts` | Deleted; `report.test.ts`'s copy assertion goes; the segment's suite gains the walk's order, the entry count, both allowance names and the holiday line. |
| The success-toast vocabulary | `Copied for MyHR` removed — four acts become three ([`states.md`](states.md)). |

## The spec deviation, resolved

`doc/spec.md` § 6.2 Part 1 asked for a per-incident breakdown in the report. The report answer has never
carried incident names or per-incident hours, and `doc/` binds the code. [#588](https://github.com/marcelorodrigo/duty-tracker/issues/588)
resolved it by **amending the spec, not the answer**: § 6.2 now asks the summary for what this document
draws and says in as many words that Part 1 carries no per-incident breakdown and no hours total, because
the `Incidents` and `Earnings` segments are the per-incident view and the overtime calculation already
produces the figures there. The reason it is not grown instead is in the resolution: a per-incident
total hours after rounding is a new main-process figure nobody walks with, and it would have changed
the report's golden fixtures, which the cutover states do not change.
