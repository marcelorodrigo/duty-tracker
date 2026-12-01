# Coding standards

Rules a review enforces that no linter can decide. Anything mechanical — formatting, imports,
architecture rules, test wiring, commit format — is already a check, and the check wins over this
file. See `AGENTS.md` for the build and layout facts these rules assume.

## Where a test lives

Three kinds, three homes. Pick the home from what the test needs, not from what it tests:

- **No Spring, no DB, no filesystem** → `usecase/<area>/`, mirroring the class under test. The
  defaults are Mockito and plain JUnit.
- **A container** → `gateway/postgres/integration/`, guarded by `DockerAvailableCondition`.
- **A committed artefact as input** → a package named for what it tests (`legacyexport/`), and that
  name is the signal that the test reads something the module does not own. When that suite also needs
  a container or a helper of its own, it keeps both: it lives with the artefact, not with the
  container (`golden/`, whose `FixtureDiff` test stays beside the harness it serves).

A test that needs a database, a container or a file does not belong in `usecase/`. Shared container
wiring goes in `testsupport/`.

## What a test has to catch

A test earns its place by the wrong implementation it would reject, and that implementation is
statable in one sentence: "a port rounding the whole incident instead of each rate row", not
"covers overtime". State it, then make the input decide the outcome.

Golden fixtures are where this bites. Input that cannot separate the correct behaviour from the
plausible wrong one passes either way, so vary it until the rule is the only thing that can produce
the recorded answer — a different work window, a rate row that pays nothing, a boundary on the hour —
and name that wrong implementation in the description.

## What a sub-project may read from outside itself

`backend/` and `frontend/` build alone. A build may read a path outside its own sub-project only
when **the artefact outlives the sub-project** — the legacy export document survives the deletion of
the Java tree, a test fixture does not. Each such read needs three things, in the same commit:

1. a documented exception in `AGENTS.md`;
2. a CI path filter covering the artefact, so a change to it runs the build that reads it;
3. a name that says what it is, rather than a path that says where it sits.

## What a document is allowed to claim

Write only what exists at the version the document describes. A release note saying the parity
fixtures "were captured from this build" was false when it shipped: #483 had not run, and the golden
fixtures did not exist. Link the ticket that will make a future claim true instead of writing it in
the past tense.

## Release artefacts

Files a user fetches by tag are frozen with that tag. A correction goes into the next tag, or into
the GitHub Release body (which is editable and separate from the tag). Never re-point a published
tag — see [`docs/releases/README.md`](../docs/releases/README.md).

## Comments

A comment explains a decision the code cannot: a phase binding that differs from the default, a
platform list that exists because of who runs the image, a unique index that reproduces a Postgres
behaviour. If the code says it, delete the comment.
