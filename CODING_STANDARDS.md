# Coding standards

Rules a review enforces that no linter can decide. Anything mechanical — formatting, imports,
architecture rules, test wiring, commit format — is already a check, and the check wins over this
file. See the root `AGENTS.md` and `app/AGENTS.md` for the build and layout facts these rules assume.

## Where a test lives

Pick the home from what the test needs, not from what it tests. `app/AGENTS.md` lists the two Vitest
projects and their file patterns; the judgement is which one a new suite belongs to:

- **Renderer code** (a component, a composable, a `queries/` entry) → `test/renderer/`, mounted the
  way `test/renderer/support/app.ts` mounts it. If it touches the bridge, it goes through the mock
  bridge, not a hand-rolled fake.
- **Everything else in the main process** — domain, use cases, IPC, store → `test/main/`.
- **A real `.db` file** (WAL, a copied file, surviving a reopen) → `test/main/store/`, which
  opens a file in a temporary directory because `:memory:` does not have those properties.
- **A committed artefact as input** → a suite named for the artefact (`test/main/golden/`),
  because the name is the signal that the test reads something the app does not own. See the next
  section.
- **A packaged bundle** → `e2e/`, Playwright, outside `pnpm verify`, because it needs a macOS host
  and a completed `pnpm package`.

`test/fixtures/` holds inputs, not test code.

## What a test has to catch

A test earns its place by the wrong implementation it would reject, and that implementation is
statable in one sentence: "an implementation rounding the whole incident instead of each rate row",
not "covers overtime". State it, then make the input decide the outcome.

Golden fixtures are where this bites. Input that cannot separate the correct behaviour from the
plausible wrong one passes either way, so vary it until the rule is the only thing that can produce
the recorded answer — a different work window, a rate row that pays nothing, a boundary on the hour —
and name that wrong implementation in the description.

A test that spawns a script pins the environment the script reads. `...process.env` hands the
caller's `DUTY_TRACKER_*` values to a real installer, so the suite answers differently on a machine
that exports them than in CI; set every variable the script reads explicitly, and spread a per-run
override last.

## What the app may read from outside itself

`app/` builds alone. It may read a path outside itself only when **the artefact outlives the app's
own history** — the golden fixtures — and never another project's source. Each such read needs
three things, in the same commit:

1. a documented exception in `app/AGENTS.md`;
2. a CI path filter covering the artefact, so a change to it runs the build that reads it;
3. a name that says what it is, rather than a path that says where it sits.

There is one today, named for its artefact: `test/main/golden/` (the fixtures). The release-notes
suite (`test/main/docs/`) was the second; it was retired when release-please took over cutting
releases (#662), because no future release produces the curated files it guarded.

## What a document is allowed to claim

Write only what exists at the version the document describes. A release note claiming a feature that
has not shipped is false when it ships; link the ticket that will make a future claim true instead of
writing it in the past tense. A command a document tells a user to run has to work against what that
user has.

## Release artefacts

Files a user fetches by tag are frozen with that tag. A correction goes into the next tag, or into
the GitHub Release body (which is editable and separate from the tag). Never re-point a published
tag — see [`docs/releases/README.md`](docs/releases/README.md).

## Comments

A comment explains a decision the code cannot: a phase binding that differs from the default, a
platform list that exists because of who runs the image, a unique index that exists for a data reason.
If the code says it, delete the comment.

## Calculation fidelity

The app's numbers are the compensation rules made exact. A review of `app/` asks three questions no
linter can answer.

- **Same expression, same number.** A calculation keeps its order of operations, including the steps
  that exist to avoid floating point, and names the rule a comment needs to explain. A reordered
  `preWork + postWork`, a division moved before a subtraction, or an early trip through `Decimal` is a
  different number at scale 4, so it is a defect even when it reads more clearly.
- **Compare the value, not the spelling.** A value object may keep text verbatim so a stored value
  round-trips byte for byte, but its equality and ordering compare the value: `09:00:00.5`,
  `09:00:00.50` and `09:00:00.500000000` are one time. The test names that equivalence, because a
  comparison by spelling passes every single-spelling test.
- **One error per refusal, with a code.** Every domain error maps to its `ErrorCode`; a new code is a
  decision, not a convenience. `ERROR_CODES` and `errors.test.ts` hold the two sides equal.

### Known behaviour the app reproduces

These are deliberate, not review fixes:

- **A window longer than 24 hours.** Incident validation accepts it, and the overtime split prices it
  by time-of-day only, so a 30-hour incident is mis-priced. Correcting the calculation is a deliberate
  deviation, not a review fix.
- **Two messages for one missing profile.** Earnings answers
  `'No engineer profile found to delete'`; day entries answers `'EngineerProfile not found'`. Each
  call site has its own message, so the divergence is intentional.

Changing either takes a deviation row and a follow-up issue, so the answer changes once,
intentionally.

When a claim is about exact behaviour, the evidence is a runnable test or a fixture, not a reading of
the prose.
