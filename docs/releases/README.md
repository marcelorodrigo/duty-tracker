# Cutting a release

Two release lines share this repository:

| Tag | What it is | Where it is built |
|---|---|---|
| `java-<semver>` (e.g. `java-1.0.0`) | the Spring Boot + Docker application, ending at `java-1.0.0` | `.github/workflows/release.yml` |
| `v<semver>` | the Electron desktop application | not yet — see #479 |

## One rule that outranks the rest

**A published tag is immutable.** Everything a user is told to fetch comes from the tag, not from
`master`: `raw.githubusercontent.com/marcelorodrigo/duty-tracker/<tag>/docker-compose.release.yml`,
the notes in `docs/releases/<tag>.md`, and the images. So:

- a mistake in the **notes** is fixed with `gh release edit <tag> --notes-file docs/releases/<tag>.md`;
- a mistake in a **file** needs a new tag, because the old one is already pointing at it;
- a tag is never re-pointed. `java-1.0.0` was moved twice while it was seconds old and unreferenced;
  that was two times too many. If it is published, it is published.

## Checklist for a `java-*` release

1. `backend/pom.xml` version equals the tag's number (`java-1.0.0` → `1.0.0`).
2. `docs/releases/<tag>.md` exists and every command in it is one a user can paste: one `curl` to
   start the stack, one `curl -o <path>` to fetch the export.
3. The commit contains **no behaviour change** — version, workflows, docs and the export fixture
   only. Calculation output must be identical to the previous release; anything else belongs in a
   different commit under a different tag.
4. `git tag -a java-x.y.z -m "..."` and `git push origin java-x.y.z`. Pushing the tag is the publish
   trigger; the branch does not have to be pushed first.
5. Wait for `Release` to go green, then verify what a user actually gets — both architectures, no
   credentials:
   ```bash
   docker logout ghcr.io
   docker manifest inspect ghcr.io/marcelorodrigo/duty-tracker-backend:java-x.y.z | grep architecture
   docker compose -f docker-compose.release.yml up -d   # from a clean checkout of the tag
   curl -fsS --retry 30 --retry-delay 2 --retry-all-errors \
     http://localhost:8080/api/v1/export -o /tmp/export.json
   ```
   The first `release.yml` publish was amd64-only and could not be pulled on Apple Silicon; step 5
   is what catches that class of mistake.
6. `gh release create java-x.y.z --verify-tag --title "..." --notes-file docs/releases/<tag>.md`.

## What the workflow does not do

It publishes the two images and nothing else: no GitHub Release, no `latest` tag (the docker line is
frozen, so a floating tag would move users onto a build no release note describes). Creating the
release, and keeping its body in sync with `docs/releases/<tag>.md`, is step 6 plus a `gh release edit`.
