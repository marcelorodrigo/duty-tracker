# Duty Tracker

The glossary for this repo's domain and release language. Terms are canonical: use them as
defined here in issues, documents, and test names.

## Language

**Release**:
One published `v*` version of the app, built from the commit its tag points at and fetched by
users from that tag. A release begins when the maintainer pushes the tag and not before.
_Avoid_: deployment, rollout (for the act of publishing one version)

**Grouped release**:
A **release** whose version covers every releasable PR merged since the previous release
tag, up to the commit the new tag points at. The maintainer chooses that commit, so grouping
is decided at tagging time.
_Avoid_: batch (for the set of PRs in one version)

**Release trigger**:
The event that starts a release: the maintainer pushing an annotated `v*` tag. Automation
may prepare a release but never triggers one.
_Avoid_: publish workflow, auto-release (for a release no human decided to cut)
