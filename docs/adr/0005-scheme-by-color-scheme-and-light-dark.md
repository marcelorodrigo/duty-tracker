# The colour scheme is `color-scheme` + `light-dark()`, keyed on `data-color-scheme`

The scheme is switched by `color-scheme` with every primitive written as a `light-dark()` pair, and
`<html data-color-scheme="system|light|dark">` — written by the renderer from the preference it reads
over IPC — selects between the two, kept in step with main's `nativeTheme.themeSource`.

## Considered options

A `.dark` class was the alternative, and it resolves *light* on a light-mode OS: the class is absent
until script adds it, so the first frame is wrong and a `system` preference cannot be expressed at all.
The attribute plus `color-scheme` is the only switch that is correct before first paint and for an OS
that changes underneath the app.
