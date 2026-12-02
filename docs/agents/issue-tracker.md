# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **Name the owning ticket in a criterion**: when an acceptance criterion touches behaviour another ticket owns, name that ticket in the criterion — "the assertion only; the segment loop is #495". The implementer then stops at the boundary instead of reading ten bodies to infer it, and does not build the neighbour's ticket by accident.
- **List issues**: `gh issue list --state open --json number,title --jq '.[] | "\(.number) \(.title)"'`, adding `--label` / `--milestone` filters as needed. List cheap, then read the two or three bodies you actually work on: a listing that carries every body and comment costs tens of thousands of tokens before any work starts.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: a ticket is unblocked when every blocker is closed. The edge is a **native GitHub issue dependency**, the only form this repo writes: `gh issue create --blocked-by <n>,<n> ...`, or `gh issue edit <child> --add-blocked-by <blocker>,<blocker>` afterwards. A ticket with no native dependency has no blockers. Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). A `Blocked by:` line in the body is invisible to every query below, so the body carries the acceptance criteria and nothing else; #473–#515 were migrated, and none are left in prose.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary` returns `{blocked_by, total_blocked_by}`: `blocked_by` counts the **open** blockers (0 means startable), `total_blocked_by` includes the closed ones.
- **Frontier**: the tickets whose blockers are all closed and nobody has claimed, in one call:
  ```bash
  gh api --paginate 'repos/<owner>/<repo>/issues?state=open&per_page=100' \
    --jq '.[] | select(.pull_request == null and .issue_dependencies_summary.blocked_by == 0)
          | select(([.labels[].name] | index("epic")) | not)
          | "#\(.number) \(.title)"'
  ```
  Confirmed working on this repo: three tickets, one per open milestone.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: post the explanation with `gh issue comment <number> --body "..."`, then `gh issue close <number>`. On an already-closed issue, `gh issue close --comment` drops the comment and still exits 0.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## This repo

- Project: `marcelorodrigo/duty-tracker`. `gh repo view` prints it from the repo root; if it ever resolves to a different repo (a fork's upstream), confirm the target before the first write of the session.
- Beyond the triage roles (see `triage-labels.md`), the existing label vocabulary is `severity:{critical,high,medium,low}`, `area:*` (e.g. `area:usecase`, `area:components`, `area:desktop`), `epic`, and `migration`. Reuse them rather than inventing new labels.
- Epics are ordinary issues labelled `epic`; child tickets point at them with `Part of #<epic>` or a native sub-issue link.

File issues only into the user's own repo. Never file into `mattpocock/skills` (the repo these skills come from) unless the user owns it. In a fork, `gh` can default to the upstream parent, so before the **first write of any kind** in a session (create, edit, comment, label, close, sub-issue or dependency link — not just `gh issue create`), check the target with `gh repo view --json nameWithOwner`, and either confirm it with the user if it is not their repo or pass the intended repository explicitly (`--repo <owner>/<name>`).

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number>`, then `gh pr view <number> --comments` (off a TTY, `--comments` prints only the comments, not the body), and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.
- **Wait for a review or a merge** without polling: `gh event listen --resource <pr-url> --event com.github.pull_request.review.submitted.v1,com.github.pull_request.state.changed.v1 --timeout 30m` prints the next event and exits (status 8 on timeout). A `gh pr view` polling loop spends one call per tick and learns nothing new.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Create the labels first**: `wayfinder:map` and the four `wayfinder:<type>` labels are not part of
  GitHub's default set, so a fresh repo fails the map create below. Before the first Wayfinder write,
  list what exists (`gh label list --search wayfinder`) and create the missing ones
  (`gh label create wayfinder:map --description "Wayfinder map" --color 5319E7`, then one each for
  `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task`).

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (see **Count open blockers**) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.
