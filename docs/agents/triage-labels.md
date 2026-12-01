# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Role in mattpocock/skills | Label in our tracker | Meaning                                  |
| ------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`            | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`              | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`         | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`         | `ready-for-human`    | Requires human implementation            |
| `wontfix`                 | `wontfix`            | Will not be actioned                     |

Label strings equal the canonical role names, so no translation is needed.

## Category roles

`/triage` also assigns exactly one category role per issue:

| Role          | Label in our tracker |
| ------------- | -------------------- |
| `bug`         | `bug`                |
| `enhancement` | `enhancement`        |

Both already exist as stock GitHub labels.

## What is not a triage role

`severity:*`, `area:*`, `epic`, `migration`, `documentation`, `java` and friends are orthogonal
descriptors. They may be applied during triage, but they don't move an issue through the state
machine and don't satisfy the "one category + one state role" rule.

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from the table above.
