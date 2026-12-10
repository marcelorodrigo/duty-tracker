# Synthetic policy cells (prototype #656)

One commit on top of v0.0.2 in a scratch repo, git-cliff 2.14.2.

## `fix(ci): sonar format`

- git-cliff --bump: `## [v0.0.3]`
- rendered section (heading stripped):
```
    (empty)
```

## `feat(app)!: breaking feat`

- git-cliff --bump: `## [v0.1.0]`
- rendered section (heading stripped):
```
    
    ### Added
    - breaking feat (breaking)
```

## `refactor(app)!: breaking refactor`

- git-cliff --bump: `## [v0.0.3]`
- rendered section (heading stripped):
```
    
    ### Changed
    - breaking refactor (breaking)
```

## `refactor(app): rework the store`

- git-cliff --bump: `## [v0.0.3]`
- rendered section (heading stripped):
```
    
    ### Changed
    - rework the store (breaking)
```

## `fix(app): a fix`

- git-cliff --bump: `## [v0.0.3]`
- rendered section (heading stripped):
```
    
    ### Fixed
    - a fix
```

## `feat(ci): scoped feat`

- git-cliff --bump: `## [v0.1.0]`
- rendered section (heading stripped):
```
    (empty)
```

## `docs: unscoped docs`

- git-cliff --bump: `## [v0.0.3]`
- rendered section (heading stripped):
```
    (empty)
```

