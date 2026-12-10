# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`app/README.md`**: "The domain core" and "The calculations" sections are normative for
  standby hours, overtime, allowances and report output — read the relevant section before
  touching calculation behaviour; this is normative, not background reading.
  **`app/AGENTS.md`** is binding for work inside `app/`.
- **`GLOSSARY.md`** at the repo root.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in.

If `GLOSSARY.md` or `docs/adr/` don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

Single-context repo. This is the layout the skills read and maintain, not a description of the
current tree: `docs/`, `fixtures/` and the one application, `app/`, exist. `GLOSSARY.md` and
`docs/adr/` appear lazily, on the first resolved term or accepted decision.

```
/
├── GLOSSARY.md          ← created on the first resolved term
├── docs/
│   ├── adr/             ← created on the first accepted decision
│   │   ├── 0001-<title>.md   (illustrative filename, not a real file)
│   │   └── 0002-<title>.md   (illustrative filename, not a real file)
│   └── agents/          ← the files in this directory
├── fixtures/            ← artefacts outliving the build (the goldens)
└── app/                 ← the one application (`app/AGENTS.md`)
```

There is no `GLOSSARY-MAP.md`; if one ever appears, this becomes a multi-context repo and
`src/<context>/docs/adr/` becomes in-scope too.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md` (and `app/README.md`). Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
