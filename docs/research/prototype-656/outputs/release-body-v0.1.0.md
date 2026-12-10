# Duty Tracker 0.1.0

<!-- PROTOTYPE (#656): what app-release.yml would publish as the GitHub
     Release body if preparation had gone through git-cliff. Curated blocks
     are TODO placeholders; only the generated section is real output. -->

TODO curated intro: one paragraph on what this release is, in the voice of
v0.0.2's opening. The install command closes the opening, before any `##`:

```bash
curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
```

## What you get

TODO curated highlights (human-written; the tool cannot write these).

## What this release leaves out

TODO curated omissions and why.

## Updating

TODO curated updating guidance. Standing honesty rule applies: until the
cross-version updater proof has run, no release note may claim the updater
is verified (docs/releases/README.md step 7).

<!-- BEGIN GENERATED CHANGELOG -->
## [0.1.0] - 2026-12-10

### Added
- carry the theme preference through the spine (#597) (#622)
- the dial at fourteen hundred, in the tray, the Dock and the window (#598) (#623)
- commit Plex and fonts.css without importing it (#624)
- the icon vocabulary behind AppIcon (#625)
- AppButton, AppField, AppAlert and AppBadge (#601) (#626)
- AppDialog (#602) (#627)
- AppDateTimeField (#628)
- AppDataDisplay (#629)
- createToaster() and ToastRegion (#605) (#630)
- the stylesheet flips and base.css is authored (#607) (#632)
- the shell and the window chrome (#608) (#633)
- the route map and the two sheets (#609) (#634)
- the period workspace's three segments (#635)
- Current and the periods ledger (#636)
- Settings' four panes and the wizard gate (#612) (#638)
- the report walk and the date library's exit (#639)
- the menu, the shortcuts and About (#640)
- integrate and verify the rewrite (#617) (#644)
<!-- END GENERATED CHANGELOG -->

## Uninstall

Quit the app, delete it, and decide whether the history goes with it:

```bash
rm -rf ~/Applications/Duty\ Tracker.app
rm -rf ~/Library/Application\ Support/Duty\ Tracker   # optional: this deletes the data
```

## Limits to know before you install

- **Apple silicon macOS only.** No Intel build.
- The updater is built to update in place and is not yet verified against a
  published release. <!-- template-owned standing sentence (#655) -->

## Links

- TODO curated links (previous notes, plans)
