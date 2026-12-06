# Duty Tracker desktop app

The Electron application that replaces the Spring Boot + PostgreSQL + Docker stack. Today it is the
shell, the store and the IPC spine: a hardened window that renders Vue over `app://`, on top of a
local SQLite database that carries the ported Java schema and its seed, reachable from the renderer
only through named, validated operations. The domain core — money, clock, temporal value objects and
the Java error set — arrived with #488, the on-call period's five operations and its holiday read
and replace with #491 and #492, the profile's four with #489, the compensation-rate table's four with
#490, the incident's five with #493, the standby day entries and earnings with #494, the incident
overtime operation with #495, the MyHR period report with #496, the calendar-feed preview with #497
and the legacy export's import and export with #498. The renderer's foundation — the twelve routes,
the shell, the typed client over the preload bridge and the Pinia Colada query layer — arrived with
#499, and the primary workflow screens with #500: the current period on the home screen, the paged
and ordered past list, the period detail, and the create/edit/delete forms with their holiday
editor. The incident screens arrived with #501: logging, editing and deleting an incident from the
period that owns it, and each row's calculated overtime. The money screens arrived with #502: the
earnings breakdown of a period, the MyHR report grouped the way the contribution form asks for it,
and the copy that puts the report on the clipboard. The first run arrived with #504: a wizard that sets
the profile up from scratch or imports the Docker version's export, the data screen that keeps the
import reachable afterwards, and the reset that makes the wizard due again. The error set is Java's, plus the one holiday refusal #492 adds
(`HOLIDAY_DATE_OUT_OF_PERIOD`) and the three import refusals #498 adds. See the epics (#475, #476)
and the decision record (#473).

## Commands

Run from `app/`.

```bash
pnpm install         # also fetches the Electron binary (~120 MB)
pnpm dev             # window over app://, HMR from the Vite dev server
pnpm verify          # the gate: lint → arch → build → typecheck → test --run → parity
pnpm test:e2e        # Playwright against the packaged app; needs `pnpm package` first (macOS)
pnpm screenshots     # rewrites the migration guide's images from the packaged app (macOS)
pnpm build           # out/{main,preload,renderer}; also generates components.d.ts
pnpm typecheck       # main + preload (tsc) and renderer (vue-tsc)
pnpm lint            # eslint, including the "no Node in the renderer" rule
pnpm arch            # dependency-cruiser layer rules
pnpm test            # both vitest projects (watch; add --run for one shot)
pnpm test:main       # node environment
pnpm test:renderer   # happy-dom
pnpm parity          # Java↔TypeScript decimal probe; skips without a JDK
pnpm updater:keygen  # writes a signing pair once; refuses to overwrite an existing one
pnpm updater:sign    # signs a release archive into latest.json (needs the private key)
pnpm package         # electron-builder: dist/DutyTracker-<version>-arm64.zip (macOS, arm64)
pnpm package:dir     # the same bundle in dist/mac-arm64, without the zip
```

`pnpm verify` is the same sequence `app-ci.yml` runs, in the same order, so a green local run and a
green CI run mean the same thing. The build comes before the typecheck because it generates
`components.d.ts`; the parity probe is last because it needs a JDK, which CI does not install — there
it reports that it skipped.

`pnpm package` runs only on macOS: it signs the bundle with `codesign`, which no other host has. The
configuration is `electron-builder.json` and the signing entitlements are
`build/entitlements.mac.plist`; the `package` script passes `--publish never` because the release
workflow publishes with `gh`, not with electron-builder's own publishers.

`pnpm test:e2e` is outside `pnpm verify` because it drives the packaged bundle: it needs macOS and a
`pnpm package` run first. It launches `dist/mac-arm64/Duty Tracker.app` on a throwaway user-data
directory and walks the first run — the wizard, a period, an incident and the earnings total — so a
bundle that cannot open, migrate or write is caught before the release workflow publishes it. Set
`DUTY_TRACKER_E2E_APP` to drive another bundle; `e2e/` holds the spec and its fixtures.

`pnpm screenshots` is the same bundle for a different purpose (#511): it imports
`fixtures/legacy-export/java-1.0.0.json` through the first run and writes the five images the
migration guide shows into `../docs/migration/images/`. It is a separate Playwright config
(`playwright.screenshots.config.ts`) so that a documentation pass never runs as a side effect of
`pnpm test:e2e` or of CI, and it changes the guide's images only when a person asks it to.

To open the built bundle the way `pnpm dev` opens the dev one:

```bash
pnpm build && npx electron .
```

## Installing, updating and uninstalling

The install path #508 builds is one command, which puts the latest release in `~/Applications` and
launches it. It is the supported path from
[v1.0.0](https://github.com/marcelorodrigo/duty-tracker/releases/tag/v1.0.0), the first `v*` release.

```bash
curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
```

`scripts/install.sh` is that script, and CI publishes it as a release asset. It reads `latest.json`
— the same manifest the updater reads — refuses anything but an arm64 macOS host, checks the
archive's size and SHA-256 before unpacking it with `ditto`, replaces an existing install instead of
nesting one, and launches the result. It needs no `sudo`, and it shows no Gatekeeper dialog: the app
is written to a folder the account owns, and a `curl` download carries no `com.apple.quarantine`
attribute, so there is nothing for Gatekeeper to assess. A `.zip` fetched in a browser is the other
path, and macOS quarantines that one, so its first launch goes through *Open Anyway*.

The installer checks the download against the manifest; unlike the updater it cannot verify the
manifest's ed25519 signature (that needs the compiled-in public key), so TLS to the release host is
what authenticates a first install. The installer is safe to re-run; that is also the fallback when
an update cannot replace the bundle (see *The self-updater* below). Updates are otherwise the app's
own job. `docs/releases/README.md` has the end-to-end check a release runs on a machine that never
had the app.

To uninstall, quit the app, delete it, and decide about the database:

```bash
rm -rf ~/Applications/Duty\ Tracker.app
rm -rf ~/Library/Application\ Support/Duty\ Tracker   # optional: this deletes the data
```

The app's data lives in `~/Library/Application Support/Duty Tracker/` (`productName`, so a packaged
build and a development build share it): `duty-tracker.db` is every period, incident and setting.
Deleting only the `.app` keeps the data for a reinstall later. **Settings → Data** cannot export in
this build — `migration:export` exists in main, but no screen calls it — so the portable backup is the
folder: quit the app and copy `~/Library/Application Support/Duty Tracker/`, which matters because in
WAL mode the last writes sit in `duty-tracker.db-wal` until it closes. Deleting the folder as well is
what makes the next launch a first run. A checkout from before #508 set no `productName`, so its
development build kept the database under `…/Application Support/duty-tracker`; move that folder (or
import its export once the button exists) to carry it over.

## Verifying the app by hand

CI runs the tests, the linters, the architecture rules and the build, and none of them opens a window.
A ticket whose definition of done is "the window renders", "the profile comes back over IPC" or "the
screen shows the earnings" is proven by driving the real app. The first run's path to a period total
is now automated: `pnpm test:e2e` after `pnpm package` launches the signed bundle on a throwaway
profile, finishes the wizard, creates a period, logs an incident and asserts the earnings total
(#509). The recipe below remains for the screens that test does not visit.

One caveat before you start: started from an agent's shell, the launch can stall before the app is
ready. Chromium initialises (the DevTools line appears) but `app.whenReady()` never runs: the main
thread blocks in `-[NSApplication _handleAEOpenEvent:]`, `/json/list` stays `[]`, and no
`duty-tracker.db` appears. Launch it from Terminal.app, or ask the user to launch while you drive the
debug port.

Build once to completion, then launch that bundle against a throwaway profile on a debug port:

```bash
pnpm build
TMP=$(mktemp -d)
npx electron . --user-data-dir="$TMP" --remote-debugging-port=9222 &
until curl -sf http://127.0.0.1:9222/json/list > /dev/null; do sleep 0.2; done   # wait for the page
curl -s http://127.0.0.1:9222/json/list   # url, title and webSocketDebuggerUrl of the page
```

`--user-data-dir` moves `app.getPath('userData')` with it, so `$TMP/duty-tracker.db` is the store this
launch created and your own profile is untouched. Three readers answer what a DoD asks: the bridge over
the debug port, the screen it renders, and the file through `node:sqlite`. Save each snippet as the
file named in its first comment, and run the `node` command under it.

```js
// page-check.mjs — the page: the IPC answer, and the screen that renders it
const [page] = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const ws = new WebSocket(page.webSocketDebuggerUrl) // Node 26 ships a global WebSocket
await new Promise((open) => ws.addEventListener('open', open))

function evaluate(expression) {
  const id = Math.floor(Math.random() * 1e9)
  ws.send(
    JSON.stringify({
      id,
      method: 'Runtime.evaluate',
      params: { expression, awaitPromise: true, returnByValue: true }
    })
  )

  return new Promise((resolve) => {
    const onMessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id !== id) return
      ws.removeEventListener('message', onMessage)
      resolve(message.result.result.value)
    }

    ws.addEventListener('message', onMessage)
  })
}

console.log(JSON.stringify(await evaluate('window.api.profile.get()'))) // the IPC bridge
console.log(await evaluate('document.body.innerText')) // what the window actually shows
process.exit(0)
```

```bash
node page-check.mjs
```

```js
// store-check.mjs — the store: what the migrations wrote, read-only while the app holds it in WAL
import { DatabaseSync } from 'node:sqlite'

const db = new DatabaseSync(process.argv[2], { readOnly: true })
const rows = (sql) => JSON.stringify(db.prepare(sql).all())

console.log(rows('select rate_category, count(*) c from compensation_rate group by 1'))
console.log(
  rows(`select rate_category, percentage from compensation_rate
        where overtime_day_type is null order by rate_category`)
)
```

```bash
node store-check.mjs "$TMP/duty-tracker.db"
```

That launch created a new profile, so the first-run wizard comes before the shell: the second
`page-check` line shows `Welcome to Duty Tracker`, its two paths and the Skip button, and no header. Read
that wizard, then press **Skip for now** — or finish the fresh setup — and read the page again: the
`setup:complete` write it makes is what lets the shell render. On those two paths the window counts as
rendered when the second `page-check` line shows the `Duty Tracker` heading and the home screen's `No
on-call period yet` empty state, which a throwaway profile has because it holds no history. A bridge that
answers into a blank window passes the first line and fails this one; the seed's values are checked on
the profile screen below. The import path is the exception — it puts the fixture's three periods in the
store, so the same line shows the fixture's current period while the clock is inside its
`2026-11-30T14:00`–`2026-12-07T14:00` window, and the empty state above a **Past periods** list once that
window has passed.

The first `store-check` line counts what the seed wrote: one `ONCALL_WEEKDAY_SATURDAY`, one
`ONCALL_SUNDAY_HOLIDAY`, one `OVERTIME_BASE` and 72 `OVERTIME_ALLOWANCE` rows. A count cannot tell a
correct seed from 75 rows of the wrong percentages, so the second line reads the three base rates —
`0.0000`, `0.0000`, `100.0000` — the values `002-seed.sql` ships.

The profile and the allowance table have no debug route any more: #503 replaced them with the two
settings screens, which are the way to see those operations by hand. **Settings** (`#/settings`, which
redirects to `#/settings/profile`) edits the one profile — the working days, the work window, the
hourly rate, both standby percentages and the calendar-feed URL. The work window, both standby
percentages and the feed URL are still the seed's: `09:00`–`17:00`, `0.06700`, `0.08400` and an empty
URL. The rate and the working days depend on the setup: a launch whose wizard was skipped (or an import,
whose fixture profile matches the seed) reads back `1.00` and Monday–Friday, while a finished fresh setup
reads back what you entered, such as `42.50`, and the days you left pressed. **Allowance** lists the 72
slots the table holds, one row per slot and one column per day type. Edit a percentage, press Enter, and
the screen confirms with a toast and prices every cached calculation again; add a slot the table is
missing from the form under the table, where a slot that already exists is refused by name.

```js
await evaluate(`location.hash = '#/settings/profile'`)
await evaluate(`location.hash = '#/settings/allowance'`)
```

The calculations have no debug route any more: #502 replaced it with the period's own screens, which
are the way to see those figures by hand. Open a period, then **My Earnings** (`#/oncall/<id>/earnings`)
for the standby hours, the incident subtotals and the grand total, or **Generate Report**
(`#/oncall/<id>/report`) for the day entries, the grouped overtime lines, the holidays the
calculation priced and the copied MyHR sheet. A period has to exist first, and an incident wholly
inside 09:00–17:00 is absent from the earnings lines rather than priced at zero.

The calendar feed has a screen of its own, `#/calendar-feed` (#505): it pre-fills the profile's feed
URL, saves a new one and previews the events the app would propose, split into what is upcoming and
what happened in the past year. Pick a finished event and **Add incident** logs it against the
active period at the store's minute precision; the operation refuses a window outside that period or one that
overlaps, and its toast says so. All-day events and hourly, minutely and secondly recurrences are
absent because the parser drops them. The preview is the one operation that needs a network, and it
says which failure it met: a feed that refused the URL is not the same as one that could not be
fetched.

```js
await evaluate(`location.hash = '#/calendar-feed'`)
```

The legacy import has a screen of its own, `#/settings/data` (#504): the same `LegacyImportPanel` the
wizard offers, with the reset under it. Import into a store that still holds only the seed, and what
decides that is the stored values, not which path finished the wizard: a launch whose wizard was skipped
qualifies, and so does a fresh setup that kept the seed's `1.00` rate and Monday–Friday working days. A
profile or rate-table value that differs from the seed, a hand-made period, or an earlier import does
not qualify. Choose `fixtures/legacy-export/java-1.0.0.json` and press **Import**: the panel reprints
what arrived — the export's `2026-12-01T16:37`, 1 profile, 75 compensation rates, 3 on-call periods, 1
holiday and 5 incidents — and then the holidays to review, which for this fixture is an empty list, so it
says every stored holiday is one the CAO has. A launch whose store holds anything else answers
`IMPORT_STORE_NOT_EMPTY` — the rule working, not a bug — and **Reset this app…** on the same screen is
what makes the import possible again.

```js
await evaluate(`location.hash = '#/settings/data'`)
```

Once every reader prints what is described above, stop the window this recipe launched and delete
its profile:

```bash
pkill -f -- "--user-data-dir=$TMP"   # only the window launched above carries that argument
rm -rf "$TMP"
```

A launch that renders is not the same claim as a launch that seeds: read every line, and paste the
output into the epic when you close it. The definition of done is the one gate no CI job can see.

## Layout

```
src/
├── contract/               # the shared language; imports neither Electron nor Node
│   ├── operations.ts       # one entry per operation: channel name + Zod input + Zod output
│   ├── names.ts            # the channel list the preload builds its bridge from
│   ├── values.ts           # the stored text formats every schema shares (decimal, time, date)
│   ├── pagination.ts       # the page/size/sort query every paginated operation takes
│   ├── profile.ts          # the engineer-profile schema and the day-of-week names
│   ├── on-call-period.ts   # the period, its holidays, one page of them, and the list query
│   ├── compensation-rate.ts # the rate table's schemas, its enums and the HH:mm slot boundary
│   ├── incident.ts         # the incident, one page of them, and the log/update/edit payloads
│   ├── earnings.ts         # day entries, standby lines, incident lines and the grand total
│   ├── report.ts           # the MyHR report: standby lines, holidays and grouped overtime lines
│   ├── calendar-feed.ts    # the preview: one event schema and the two lists it answers
│   ├── legacy-export.ts    # the export document: envelope, five table schemas, the import result
│   ├── commands.ts         # the main→window commands (#506): one channel, one Zod union
│   ├── bridge.ts           # the `window.api` type: the operations plus the command subscription
│   └── result.ts           # ErrorCode, the Result envelope, AppError
├── main/
│   ├── index.ts            # composition root: calls start()
│   ├── ipc/                # Electron-free: parse input, run the use case, parse output
│   │   ├── index.ts        # registerOperations: one listener per declared operation
│   │   └── handlers.ts     # the operations this build answers; use cases, plus the updater's restart
│   ├── usecase/            # the business operations; no store, no Electron
│   │   ├── pagination.ts   # PaginationSupport, ported: defaults, bounds and the sort whitelist
│   │   ├── profile/        # the four profile operations (#489): create, get, update, delete
│   │   ├── on-call-period/ # the period's operations: create, get, list, update, delete (#491),
│   │   │                   #   the holiday read and replace (#492), the day entries and the
│   │   │                   #   earnings (#494), then the report (#496)
│   │   ├── compensation-rate/ # the four rate operations (#490): list, create, update, delete
│   │   ├── incident/       # the five incident operations (#493): log, list, get, update, delete
│   │   ├── calendar-feed/  # the preview (#497): the profile's URL, fetched, parsed and split
│   │   └── legacy-export/  # the document (#498): written from the whole state, read back whole
│   ├── domain/             # the rules, with no I/O: money, clock, temporal values, errors
│   │   ├── money.ts        # Decimal helpers: stored decimals, HALF_UP 2/4/5, exactness assertion
│   │   ├── clock.ts        # the Clock port fixed to Europe/Amsterdam, system and fixed clocks
│   │   ├── local-date.ts   # LocalDate: 'YYYY-MM-DD', civil-day arithmetic, day of week
│   │   ├── local-time.ts   # LocalTime: 'HH:MM[:SS[.fff]]', toMinutes/toHours as Java had them
│   │   ├── local-date-time.ts  # LocalDateTime: the Amsterdam wall-clock text every column holds
│   │   ├── api-timestamp.ts   # the same value in the API's text: the seconds Java wrote
│   │   ├── working-days.ts    # the day set: alphabetical in the column, calendar order in a response
│   │   ├── engineer-profile.ts # the profile's validators, defaults and column scales
│   │   ├── calendar-feed-url.ts # CalendarFeedUrlValidator: HTTPS, app.incident.io, no local host
│   │   ├── calendar-feed.ts    # the ICS parser: the window, the drops, the 1000-event cap (#497)
│   │   ├── on-call-period.ts  # the period's two rules: end after start, at least one hour
│   │   ├── holiday.ts        # a holiday inside the period, and no repeated date in one set
│   │   ├── incident.ts       # the incident's field rules, then its window inside the period
│   │   ├── compensation-rate.ts # the rate validators, the slot spellings and the column's scale
│   │   ├── standby-hours.ts    # raw hours per day, the day entries, and the double-then-decimal path
│   │   ├── overtime.ts         # the overtime segments, their allowance slots and the midnight split
│   │   ├── grouped-overtime.ts # the MyHR grouping: one line per date, option and percentage
│   │   ├── overtime-hours.ts   # claimable hours per overtime segment (the UNNECESSARY call site)
│   │   ├── legacy-export.ts    # the document's rules: version, ids, references, the review list
│   │   └── errors.ts       # one class per Java exception, each with its ErrorCode
│   ├── gateway/            # the adapters that leave the process
│   │   ├── calendar-feed.ts # the ICS fetch: status codes, no redirect, 1 MB cap, 5 s connect / 10 s read
│   │   └── update.ts       # the release manifest and archive fetch, HTTPS only, size-capped
│   ├── updater/            # the self-update rules (#507), with no Electron
│   │   ├── manifest.ts     # latest.json schema, the signed payload, the SHA-256 and size checks
│   │   ├── check.ts        # the check order: signature, version, size, checksum, then stage
│   │   ├── install.ts      # ditto unpack, bundle discovery, the detached replacement script
│   │   ├── public-key.ts   # the ed25519 trust anchor compiled into the binary
│   │   └── service.ts      # the UpdateService the menu, tray and IPC share
│   ├── platform/           # the only place Electron is imported
│   │   ├── app.ts          # single-instance lock, lifecycle, store + IPC + tray + menu wiring
│   │   ├── ipc.ts          # ipcMain.handle behind the registrar interface
│   │   ├── window.ts       # the window controller: create, show, toggle, send a command
│   │   ├── tray.ts         # the menu-bar icon: template image, GUID, clicks, refresh (#506)
│   │   ├── tray-menu.ts    # pure: the tray's rows, their enablement and the status line
│   │   ├── application-menu.ts             # installs the menu and the About panel (#506)
│   │   ├── application-menu-template.ts    # pure: the macOS menu structure
│   │   ├── updates.ts      # the signed check, staging, dialogs and the swap/relaunch (#507)
│   │   ├── security.ts     # window-open, will-navigate and webview guards
│   │   ├── protocol.ts     # app:// handler (dev proxy, production files, CSP header)
│   │   ├── protocol-rules.ts   # pure: path containment, CSP string
│   │   ├── navigation-policy.ts # pure: internal vs external URLs
│   │   └── permissions.ts  # denies every renderer permission request
│   └── store/              # the only place the SQLite driver is imported
│       ├── index.ts        # openStore({ file }): migrations, then the repositories
│       ├── database.ts     # the seam: prepare, run, all, get, exec, transaction
│       ├── sqlite.ts       # the one implementation, over node:sqlite
│       ├── migrations.ts   # user_version runner + the list of migrations
│       ├── backup.ts       # copies the .db (after a WAL checkpoint) before migrating
│       ├── migrations/     # 001-schema.sql, 002-seed.sql
│       ├── state.ts        # the whole state in id order, the seed comparison, one-transaction replace
│       └── repositories/   # one per table in records.ts: profile, rates, periods, holidays, incidents
├── preload/
│   ├── index.ts            # contextBridge: exactly the declared operations and one subscription
│   ├── bridge.ts           # builds the nested bridge; frozen, no generic invoke
│   └── commands.ts         # forwards app:command payloads; the renderer parses them
└── renderer/
    ├── index.html
    └── src/
        ├── main.ts             # createApp + Pinia + Pinia Colada + the router + Nuxt UI
        ├── App.vue             # the shell: header, settings link, colour-mode toggle, <RouterView>
        ├── router.ts           # the screens over hash history; no debug routes remain
        ├── api/                # the typed client: api() over the preload bridge, call() unwraps (#499)
        ├── queries/            # defineQueryOptions / defineMutation per operation, and keys.ts
        ├── composables/        # thin use* wrappers: data/pending/error, never useQuery in a page;
        │                       #   useAppCommands turns a tray command into a route (#506);
        │                       #   useUpdateReady turns an update-ready command into a banner (#507)
        ├── components/         # AppLogo, the period card, badge, delete modal and form
        │                       #   (#500), the incident section, dialog, delete modal and
        │                       #   overtime summary (#501), the capped-day badge both money
        │                       #   screens use (#502), the profile form with the allowance
        │                       #   table and its cells (#503), and the update banner (#507)
        ├── pages/              # home, past, calendar-feed, oncall/new, oncall/:id, its
        │                       #   edit/earnings/report, settings/{profile,allowance,data},
        │                       #   and the 404
        ├── utils/              # mutationGuard, the allowance pivot rows and slot text (#503),
        │                       #   dates/status, overtime, and the MyHR sheet the report
        │                       #   copies (#502)
        ├── types/              # Page<Item>
        └── assets/             # css and the two logos
resources/tray/                # the menu-bar template icon and its @2x (#506)
build/entitlements.mac.plist   # the ad-hoc signature's disable-library-validation entitlement (#508)
electron-builder.json          # the macOS package (#508): one arm64 zip, no dmg, no hardened runtime
scripts/install.sh             # the one-liner installer (#508), published as a release asset
scripts/make-tray-icons.mjs    # `pnpm icons:tray`: draws those two PNGs from code
scripts/updater-keygen.mjs     # `pnpm updater:keygen`: the ed25519 pair, private half outside the tree
scripts/sign-manifest.mjs      # `pnpm updater:sign`: size, SHA-256 and signature into latest.json
```

## The domain core

`src/main/domain/` holds the rules and no I/O: it may not import the store, the platform layer or
Electron, and dependency-cruiser enforces that (`test/main/architecture.test.ts` proves the rule
bites). These pieces arrived with #488 and every use case sits on them.

- **Money.** `decimal.js`, never a float. `roundMoney` is `setScale(2, HALF_UP)`, `roundHours` is
  `setScale(4, HALF_UP)`, and `exactlyAtScale` is `setScale(scale, UNNECESSARY)`: it throws instead
  of rounding, in the place the Java overtime split asserted its whole hours. A stored `'0.06700'`
  is read at its own scale and emitted with `formatDecimal`, so `15` comes out `'15.0000'`, never
  `'15'` — the fixtures compare those strings.
- **The `double` path.** `fromJavaDouble(raw)` is `new Decimal(String(raw))`, which is what
  `BigDecimal.valueOf(double)` does through `Double.toString`. The standby-hours calculation is a
  port of the Java `double` arithmetic (including the order of `+`/`-`/`Math.max`) and only then goes
  through that string, so a handover at 09:10 rounds to `14.8333` for the same reason Java did.
- **The clock.** `Clock` answers `now()` (`LocalDateTime`, to the minute, which is the store's
  precision), `today()` and `nowInstant()`, always in `Europe/Amsterdam`; `fixedClock` freezes it in
  tests. The composition root injects it into the use cases that read time, which is why `createHandlers`
  takes the clock as an argument rather than defaulting it. Nothing else in `src/` may call `new Date()`
  or `Date.now()` — `eslint.config.mjs` fails the build on it, with `clock.ts` as the one exception.
- **Temporal values.** `LocalDate`, `LocalTime` and `LocalDateTime` are the stored strings with a
  parser and a formatter; they never become an instant. `addDays` and `daysBetween` walk the civil
  calendar with integer arithmetic, so the March day that lasts 23 real hours and the October day
  that lasts 25 are both whole compensation days, exactly as Java's `LocalDate` treated them. The
  sub-minute part of a timestamp (`…T15:36:37.527185`, which the legacy export carries) is preserved
  rather than truncated.
- **Two forms of one timestamp.** The store keeps a minute (`'2025-12-15T14:00'`) and the operations
  answer what the Java API answered, seconds included (`'2025-12-15T14:00:00'`), because the golden
  fixtures compare that text. `domain/api-timestamp.ts` is the only place that bridges them, and every
  operation that echoes a timestamp formats through it.
- **The contract checks values, not just shapes.** `contract/values.ts` refuses `'2026-02-30T10:00'` and
  `'2025-12-01T25:00'` in the schema, so a form gets `VALIDATION_FAILED` with the field path instead of
  a `RangeError` the boundary can only answer as `INTERNAL`. The leap-year rule is restated there: the
  renderer compiles against `contract/` and must not pull `src/main/domain` into its program.
- **Errors.** `domain/errors.ts` has one class per Java exception, minus the holiday-suggestion one
  that went with its endpoint (#473) and plus the one holiday refusal the Java API did not have
  (`HolidayDateOutOfPeriodError`, #492), each an `AppError` with its `ErrorCode` and the Java message.
  The IPC registry therefore carries them across the boundary as their own codes instead of
  `INTERNAL`. A validation failure also carries the field it came from (`details`), which the Java
  problem detail could not say; the message stays Java's.
- **Working days are a set with two orders.** `domain/working-days.ts` reads the column's
  alphabetical CSV (`'FRIDAY,MONDAY,…'`, what Java's `DayOfWeekSetConverter` wrote) and answers
  `DayOfWeek.getValue()` order (`'MONDAY,…'`, what its use cases sorted). A duplicate collapses on
  the way in, and the response's order never comes from the request's.
- **The profile's rules.** `domain/engineer-profile.ts` is the two Java validators in their order —
  a non-empty day set, a work window that advances, a rate above 1, both standby percentages at
  least 0.001, an incident.io feed URL — then the use-case defaults (`1.00`, `0.06700`, `0.08400`)
  and the columns' scales. `domain/calendar-feed-url.ts` is `CalendarFeedUrlValidator`'s host and
  private-address rules, message for message.
- **The rate table's rules.** `domain/compensation-rate.ts` is `CreateCompensationRateValidator`'s
  order — a day type, then both slot boundaries — plus the duplicate message the Java exception
  carried, the `LocalTime` comparison that makes `'18:00'` and `'18:00:00'` one slot, and the two
  spellings of a slot: `'HH:mm'` over the boundary, `'HH:MM:SS'` in the column. A percentage is
  written at `NUMERIC(10,4)` (`roundRatePercentage` in `money.ts`), one digit shorter than the
  profile's standby percentages, and refused once rounding would reach a million — the width that
  column cannot hold, which Postgres answered with a 500 and this table has to make a field rule.

### The profile's operations

The four operations #489 adds are `profile:create`, `get`, `update`, `delete`, ported from
`CreateEngineerProfileUseCase` and its three siblings. The behaviour a reader has to know:

- **Create** takes a set of days in any order and a work window; the rate, both percentages and the
  feed URL are optional, and the Java defaults fill in what is missing. It refuses a second profile
  with `PROFILE_ALREADY_EXISTS`, after the field rules, as the Java validator ordered them.
- **Update** writes the whole profile. A rate or percentage the request omits keeps the stored one,
  because that is the fallback `UpdateEngineerProfileUseCase` applied; an absent `calendarFeedUrl`
  keeps the stored URL, a blank one clears it. No profile is `PROFILE_MISSING`.
- **Delete** answers nothing (the Java 204) and is not idempotent the way the period delete is:
  Java threw on a store with no profile, so the port answers `PROFILE_MISSING` too.
- **The response** is the Java `EngineerProfileResponse` field for field, and that response never had
  a `createdAt`: the column is the store's own history. A golden fixture captures the Java body, so a
  port that added the field would have an answer the fixture does not describe.

### The calculations

`onCallPeriods:calculate` is `CalculateOnCallDayEntriesUseCase`, `onCallPeriods:getEarnings` is
`CalculateEarningsUseCase` (#494) and `onCallPeriods:getReport` is
`GenerateOnCallPeriodReportUseCase` (#496). The rules themselves are in `domain/`; the use cases read
the period, its holidays, the one profile, its incidents and the rate table, and write nothing.

- **Day entries.** One per date from the start date to the end date, inclusive. A boundary day is the
  part of the day outside the work window when it is a working day and the rest of the day when it is
  not; an interior day is 24 hours; a period inside one day is the elapsed hours. A working day in the
  middle is capped at 15 with `capped: true`. A stored holiday is not a working day, so it is 24
  uncapped hours; its label is `Holiday` and its rate type `SUNDAY_HOLIDAY`, as Sunday's always is.
  Every hour goes through the Java `double` expression first, then `BigDecimal.valueOf`, then
  `HALF_UP` at scale 4 — the path `standby-hours.test.ts` and the parity probe pin.
- **Earnings.** Each standby line is hours × hourly rate × 160 × the day's percentage ÷ 100, rounded
  at scale 2. Each incident line is its overtime entries priced at the base rate or their allowance
  percentage; an incident wholly inside working hours is absent, because the calculation refuses it
  rather than pricing zero. The grand total is the two sums added, rounded once more at scale 2. The
  `hoursSummary` text groups the allowance hours by percentage, highest first, exactly as Java built
  it.
- **Overtime.** `domain/overtime.ts` is #495's subject pulled forward because earnings need it: the
  segments outside the work window, the allowance slots inside each, the midnight split, and one
  claimable hour floor per sub-segment. The rate type follows the day the incident started. The
  `incidents:calculate` operation that exposes it on its own, and the query-count proof that
  `loadContext` reads the period only once, arrived with #495.
- **Report.** `onCallPeriods:getReport` is the day entries, the period's holidays and the grouped
  overtime lines in one body: the standby half is `standbyEntriesFor` unchanged, the overtime half is
  every incident's segments tagged with its id. `domain/grouped-overtime.ts` is
  `GroupOvertimeLinesUseCase`: segments group by date, option and allowance percentage, the hours are
  summed as claimed (never re-rounded), each incident is named once per line, and the lines keep the
  order their keys first appeared in. An incident wholly inside working hours is absent, as it is
  from earnings; an empty period is a valid report with zero incidents and no overtime lines. The
  body has no grand total — Java's record does not carry one — so the report reconciles through its
  lines: the standby half equals `onCallPeriods:calculate` and the grouped hours equal the
  `incidents:calculate` claims, which `calculations.test.ts` asserts.

### The calendar feed

`calendarFeed:preview` is `PreviewCalendarFeedUseCase` (#497), and it is the one operation that leaves
the machine: Java's backend fetched the ICS and parsed it, and a desktop app does the same in the main
process, where there is no CORS rule to work around. The three layers are separate because each one
has a failure of its own:

- **The gateway** (`main/gateway/calendar-feed.ts`) runs `CalendarFeedUrlValidator` again before the
  request, refuses a redirect rather than following one, answers `401`/`403`/`404` as
  `CALENDAR_FEED_AUTHENTICATION` and every other `4xx`/`5xx` as `CALENDAR_FEED_FETCH`, and caps the
  body at 1 MB both from `Content-Length` and as the bytes arrive. The numbers are Java's — 5 seconds
  to connect, 10 to read — though `fetch` turns them into deadlines: the 5 covers connect, TLS and
  headers where Java timed the TCP connect alone, and the 10 covers the whole body where Java timed
  each read. `fetch` is injected, so the suite proves the status mapping without a socket.
- **The parser** (`domain/calendar-feed.ts`) is `Ical4jCalendarFeedParser`: all-day events and
  `SECONDLY`/`MINUTELY`/`HOURLY` recurrences are dropped before expansion, every other recurrence is
  expanded over `now − 1 year … now + 10 years` (the bound `ical.js` does not take), the occurrences
  are capped at a thousand in feed order, and each time is the Europe/Amsterdam wall clock with its
  seconds — an instant when the ICS named a zone, the written wall clock when it floated. The window
  is compared on that wall clock for both kinds, where Java compared instants for a zoned occurrence
  and wall-clock values for a floating one; the two orderings agree outside the hour Amsterdam
  repeats in October. A `RECURRENCE-ID` override that shares the master's UID replaces its
  occurrence's start, end and summary, and one from another series is ignored — Java's `ical4j`
  applied no override at all, and `ical.js` relates siblings by recurrence id alone.
- **The use case** (`usecase/calendar-feed/preview.ts`) reads the one profile, refuses a missing one
  or a missing URL with `CALENDAR_FEED_NOT_CONFIGURED` before any work, then answers two lists of at
  most a hundred: `upcoming` soonest-first from now on, `past` most-recent-first inside the last
  twelve months. An event starting exactly now is upcoming, and the comparison is on `LocalDateTime`
  values, not their text.

The parser's tests are the Java `Ical4jCalendarFeedParserTest` cases, with the calendars stored under
`test/fixtures/calendar-feed/` instead of inline strings: the feed is the input, and a `.ics` file is
what a reader can compare against a real one.

### The legacy export

`migration:export` and `migration:import` (#498) are the two halves of the document the final Java
release emits (`GET /api/v1/export`, captured in `fixtures/legacy-export/java-1.0.0.json`). The
format is frozen: money and percentages are strings at their stored scale, times are `HH:mm`, and
timestamps are Europe/Amsterdam wall clock at the precision the row held — the minute, or ISO with
seconds and a fraction (`2026-12-01T15:36:37.527185`). Ids travel with the rows, so a holiday and an
incident still name their period after the trip.

- **The document.** `contract/legacy-export.ts` is the envelope's one description: `formatVersion` is
  `1`, `exportedAt` is minute precision, the profile may be `null` (an export from an app with no
  data), and the five tables sit in the order `ExportDataResponse` serialised them. Everything is
  parsed against it, so a hand-edited value fails with `IMPORT_INVALID_DOCUMENT` and the field path.
- **Export.** `exportLegacyExport` reads the whole state in one store transaction
  (`store.state.read()`), sorts each table by id — the order Java's `findAll` emitted and the
  committed fixture records — and serialises it with `JSON.stringify`, so the bytes are exactly the
  fixture's: no whitespace, no trailing newline. `exportedAt` is the injected clock's minute, which
  is why two exports in one minute are identical. Times leave as `HH:mm` and timestamps in the
  export's two forms, the rules `ExportResponseMapper` applied.
- **Validation.** The file is parsed and every table is checked before the store is touched: ids are
  unique per table, every holiday and incident names a period in the same document, one holiday per
  period and date (the column was unique), one rate per slot compared by value (`'00:00'` and
  `'00:00:00'` are one slot), and a rate slot is a whole minute (the rate screen cannot show one
  with seconds). The refusals carry the offending rows in `details`.
- **The store rule.** An import writes only into a store that holds nothing but the migrations' seed:
  `store.state.holdsOnlySeed()` compares the five tables with an in-memory database migrated by the
  same files, so an edited seed row is user data too. Anything else answers `IMPORT_STORE_NOT_EMPTY`,
  because the import preserves ids and two histories cannot be merged.
- **The write.** `store.state.replaceAll` empties the five tables and inserts the document's rows in
  one transaction (`incidents`, `holidays`, `periods`, then `compensation_rate`, `engineer_profile`),
  ids included. A failure anywhere — the unique holiday date, the unique slot, a foreign key — rolls
  the whole thing back, which `state.test.ts` proves with a deliberately repeated holiday.
- **What is not re-validated.** Rows the Docker version stored are history, not input: a holiday
  outside its period, a short period, an incident whose window leaves its period all arrive as they
  were. The import is not the holidays endpoint and does not apply its new rules retroactively.
- **What changed in the text.** An import normalises the export's `HH:mm` to the columns'
  `HH:MM:SS` and the working-day array back to the alphabetical CSV; timestamps keep their
  sub-minute part. Exporting the fixture after importing it therefore reproduces it byte for byte,
  which `test/main/golden/legacy-export.test.ts` asserts against the file itself.
- **The review list.** The import result carries the counts per table and the stored holidays the
  removed suggester should not have proposed under this CAO: Good Friday (computed from Easter
  Sunday) and Liberation Day in a year that is not a multiple of five. The rows are imported anyway;
  the list is what the first-run screen (#504) shows so the user can decide.

### The parity probe

`pnpm parity` runs `scripts/parity/RoundingProbe.java` under the local JDK, compares every
standby-path `double` it emits with `money.ts`'s rounding, and fails on the first disagreement —
12,959 values today, every handover hour and minute plus every within-day elapsed time. The golden
fixtures cannot cover this: none of them produces a value that is inexactly representable in binary.
The probe skips rather than fails when no JDK is on `PATH`, the way the Java build's Dockerless tests
skipped, because without Java there is nothing to prove.

### The golden fixtures

`test/main/golden/` replays the fixtures in `../fixtures/golden/` — the responses the Java build
produced, committed at the repository root because they outlive it — through the real store, use
cases, schemas and envelope, and compares the answer field for field. That directory is the one place
`app/` reads outside itself; `app/AGENTS.md` says why that is legitimate and `app-ci.yml` runs on
`fixtures/**` because of it.

What the replay proves is the boundary and, where a fixture reaches one, the calculation itself: the
list and detail bodies of #491, the holiday read and replace of #492, the profile's four operations
(#489), the compensation-rate table's read and mutations (#490), the day entries and earnings of
#494, the overtime operation of #495 and the report of #496, the timestamps, the holiday order, the
decimals at their columns' scale, and the message each refusal carries. The calculations are replayed
rather than mirrored: the fixtures price the same hours the Java build priced, through the same
slots, and the answer is compared line for line. A fixture whose request this replay does not route
fails loudly rather than passing quietly, and a test asserts that every `period-*.json`,
`holiday-*.json`, `profile-*.json`, `rates-*.json`, `standby-*.json`, `earnings-*.json` and
`report-*.json` file is in its case table — a fixture nobody replays is not an oracle.

Every fixture now seeds through the operations the app answers: the profile through `profile:create`
(the capture truncates the table and does the same), each period through `onCallPeriods:create`, and
each period's holidays through `onCallPeriods:replaceHolidays` (the capture's
`PUT …/{id}/holidays`). That is why "this matches Java" covers the holidays a later calculation
reads, not only the body in front of the assertion — #494's earnings fixtures enter through it,
and `holiday-list-keeps-the-stored-set` is the December week those fixtures price.

One bridge is explicit. Java serialised each `BigDecimal` at whatever scale it held: the column's on a
read (`12.50`), the request's own on a create or update (`15.5`, `0.071`), because those use cases
answered the value before it was written back. The port answers every decimal at its column's scale
(#488), so `profile-parity.test.ts` restores the fixture's numbers to scale 2 and 5 before comparing.
The value is what the fixture proves; the spelling is the port's documented difference. The rate
fixtures have the same bridge at `NUMERIC(10,4)`, plus one more: a slot boundary leaves the Java API
as `'00:00:00'` and the port as `'00:00'`, because the table is edited in minutes
(`rates-parity.test.ts`). The standby, earnings and report fixtures have it too: their hours are
captured as numbers (`15.0000` parses as 15) and come back at scale 4, their money at scale 2, so
`standby-parity.test.ts`, `earnings-parity.test.ts` and `report-parity.test.ts` restore the scale
before comparing — and a report line's allowance percentage is restored at the rate column's scale,
`'35.0000'`.

## The IPC spine

The renderer has one route to the main process: a named operation. There is no `ipcRenderer` and no
`invoke(channel, payload)` in the window, so a channel the app did not declare cannot be reached at
all.

- **The contract.** One entry per operation in `src/contract/operations.ts`: the key is the channel
  name, the value is the Zod schema of its input and of its output. The preload nests the name, so
  `profile:get` is `window.api.profile.get()`. The directory imports neither Electron nor
  Node, because the renderer compiles against it; dependency-cruiser fails the build if that changes.
- **The registry.** `registerOperations` listens on exactly the declared channel names and, per
  call, parses the payload, runs the use case and parses the result. A channel that is not in the
  contract gets no listener; invoking one fails the way Electron fails, with `No handler registered`.
- **The envelope.** Every call answers `{ ok: true, data }` or
  `{ ok: false, error: { code, message, details? } }`. Nothing thrown crosses the boundary:
  Electron's IPC copies little more than an error's message, so a code cannot survive as a thrown
  field. `ErrorCode` is a closed union: one code per domain error (`errors.ts`), plus
  `VALIDATION_FAILED` for a payload Zod rejected and `INTERNAL` for a bug. A use case throws
  `AppError` to choose one, and anything else becomes `INTERNAL` with a fixed message — the real
  error, stack and all, stays in the main process's log.
- **Validation failures** carry `details: [{ field, message }]`, where `field` is the dotted path Zod
  reported (`''` for the payload as a whole), so a form can point at the input that failed.
- **The bridge.** `src/preload/bridge.ts` builds one method per entry in `operationNames`, then
  freezes the object. The list is written out separately so the preload does not ship Zod, and a test
  fails the moment it and `operations` disagree.
- **What this build answers.** The four profile operations (#489) — `profile:create`, `get`,
  `update`, `delete` — the five on-call period operations (#491): `onCallPeriods:list`, `get`,
  `create`, `update`, `delete`, the period's holiday read and replace (#492):
  `onCallPeriods:getHolidays`, `replaceHolidays`, the three calculations: the day entries and
  earnings (#494) and the report (#496): `onCallPeriods:calculate`, `getEarnings`, `getReport`, the
  compensation-rate table's four (#490): `compensationRates:list`, `create`, `update`, `delete`, and
  the incident's five (#493): `incidents:log`, `list`, `get`, `update`, `delete`, plus its overtime
  calculation (#495): `incidents:calculate`, and the calendar feed's preview (#497):
  `calendarFeed:preview`, the legacy export's two (#498): `migration:export` (the document as text)
and `migration:import` (the same text, validated whole and written in one transaction), whose three
refusals are `IMPORT_UNKNOWN_FORMAT_VERSION`, `IMPORT_STORE_NOT_EMPTY` and `IMPORT_INVALID_DOCUMENT`,
  and the window's one clipboard write (#502): `clipboard:write`.
The profile's rules are above; its days
  answer in calendar order whichever order the request used. Pagination is the Java
  `PaginationSupport` ported — `page`/`size` with the same defaults and bounds, `sort` as `field`,
  `-field`, `field,asc|desc` or several joined with `;`. The period list appends `id ASC` as its
  tie-breaker, as its controller did; the rate list and the incident list do not, because those
  controllers did not. A sort
  field outside a whitelist answers `INVALID_PAGINATION` with the Java message; it is never ignored.
  `delete` answers with no data, the way the Java endpoint answered 204, and the period `update` runs
  its save and the holiday prune in one transaction — what Java's `@Transactional` bought — so a
  failure between them leaves neither.
- **The holidays.** `onCallPeriods:getHolidays` answers the stored set in date order;
  `replaceHolidays` replaces it whole, in one transaction (`store.holidays.replaceForPeriod`), so a
  failed write leaves the previous set intact, and answers the submitted set in the request's own
  order — what Java's `saveAll` echoed. An empty array is a value: it clears the holidays. Two
  refusals the Java API did not have carry the offending row's path so a form can mark it: a date
  outside the period is `HOLIDAY_DATE_OUT_OF_PERIOD` with `holidays.<n>.date`, and a repeated date is
  `HOLIDAY_ALREADY_REGISTERED` — the Java exception for it, which the unique column used to turn into
  a 500 — at the row that repeats the date. The period's dates are inclusive at both ends, as the
  prune on `update` is.
- **The incidents.** `incidents:log` runs Java's validator order — name and window first, then the
  period, then the window inside it, then the overlap — so a request that is wrong twice answers the
  field rule, and a missing period is `INVALID_INCIDENT` with Java's `Period not found` (a 400, not
  the 404 the period's own operations answer). A window wholly inside working hours is accepted: the
  row is valid, and `INCIDENT_DURING_WORKING_HOURS` is the overtime calculation's refusal (#495),
  which is why `overtime-during-working-hours-is-refused` and
  `incident-log-accepts-an-incident-inside-working-hours` are the two halves of one rule. The overlap
  query is strict on both sides, so incidents that share a boundary do not collide, and `update`
  excludes the row it is writing — an incident may keep its own range while it is renamed. `delete`
  is Java's, validator included: a repeated delete answers `INCIDENT_MISSING` rather than the quiet
  204 a repeated period delete gets, because the Java incident delete looked the row up first and
  answered 404. The `log` response is the stored row; the `update` response is the stored row too,
  where the Java build answered `createdAt: null` because its mapper dropped the audit field on a
  merge — `incident-parity.test.ts` records that bridge.
- **The rate table.** `compensationRates:create` is always an `OVERTIME_ALLOWANCE` slot, as the Java
  use case hardcoded it; the duplicate lookup compares times as values, so `'18:00'` collides with
  the stored `'18:00:00'`, and the table's unique index is the same rule as a backstop rather than an
  `INTERNAL`. `update` writes the label and the percentage only, and `delete` refuses the three base
  rates with `PROTECTED_COMPENSATION_RATE`. A delete of an id that is not there answers
  `COMPENSATION_RATE_MISSING`: Java's `deleteById` threw out of Spring Data into a 500, which is not a
  status worth preserving. A slot travels as `'HH:mm'` over the boundary and sits in the column as
  `'HH:MM:SS'`; the percentage leaves at `NUMERIC(10,4)`.

- **The clock.** `clock:now` (#500) answers the business wall clock to the minute, `'YYYY-MM-DDTHH:MM'`
  — the stored form — through the injected `Clock`. It is a channel of its own because the renderer
  may not read the clock (see *The domain core*): the home, past and detail screens ask what "now" is
  to label a period scheduled, active or past, and the answer compares as text. `useNow` re-reads it
  once a minute while a screen is open (`CLOCK_REFRESH_INTERVAL_MS`), so a screen left open across a
  handover relabels its periods, and it exposes the read's error and a retry, because a screen that
  cannot read the clock can label nothing.
- **The first run.** `setup:status`, `setup:complete` and `setup:reset` (#504) are the wizard's three:
  the status says whether the shell should show the wizard, the write records the minute it was finished
  or skipped, and the reset puts the store back to its seed. The status is the store's answer rather than
  a remembered flag, and it is two things at once: the record (`setup_completed_at`) and
  `state.holdsOnlySeed()`. Either one means the wizard is behind us, so a store upgraded from a build
  without a wizard — one with periods in it and no record — is never asked to set itself up again, and a
  reset (which clears both) makes the wizard due without a second thing to keep in step. All three take
  no input: the one thing a caller could say, "skip", is the same write as finishing, because the
  migrations' seed is already a working default.
- **The clipboard.** `clipboard:write` (#502) puts one string on the OS clipboard, and that is all it
  does: the report screen sends the MyHR sheet's text, unchanged. It is an operation rather than a
  `navigator.clipboard` call because the renderer holds no permission (`permissions.ts` denies every
  request and check) and cannot import Electron, so the clipboard is a main-process capability like
  the clock. `main/gateway/clipboard.ts` declares the writer, `platform/clipboard.ts` is the only
  implementation, and `createHandlers` takes it as a parameter for the reason it takes the clock — so
  a suite proves the channel without a window. The port is asynchronous because Electron's is
  (`clipboard.writeText` answers a promise): a write that does not land answers `INTERNAL` and the
  window toasts it, where a dropped promise would have the screen report a copy that never happened.

Adding an operation is therefore: schemas in `operations`, the name in `operationNames`, a handler in
`handlers.ts`, and — when it needs one — a use case under `src/main/usecase/`.

## The store

SQLite, one file, opened through `openStore({ file })`. The caller chooses the path —
`platform/app.ts` passes `app.getPath('userData')/duty-tracker.db` — and the store decides what is in
it. If the file cannot be opened or upgraded, the app says so in a native dialog and quits, rather
than running with no window and no message: a corrupt store is fatal, and repairing one is not what
the first-run flow (#504) does.

- **The seam.** `Database` has `prepare`, `run`, `all`, `get`, `exec` and `transaction`. `sqlite.ts`
  is the only module in the app that imports `node:sqlite`, and dependency-cruiser enforces it, so
  swapping the driver is one file.
- **Pragmas.** `journal_mode = WAL` and `foreign_keys = ON` are set on the connection as it opens.
  Foreign keys are off by default in SQLite, and a cascade that is not enforced silently leaves
  orphaned holidays and incidents behind when a period is deleted.
- **Every value as `TEXT`.** Money and percentages keep their stored scale (`'0.06700'`), times are
  `'HH:MM:SS'`, dates `'YYYY-MM-DD'`, timestamps Europe/Amsterdam wall-clock `'YYYY-MM-DDTHH:MM'`.
  There is no `REAL` column and no `created_at DEFAULT`: SQLite's `now()` is UTC, so the caller
  writes the business clock's value instead. The seed writes the epoch, because a seeded row is not
  a user action and a UTC "now" would be a wrong instant rather than an honest placeholder.
- **Migrations.** `001-schema.sql` is the Java V1 schema plus V3's column; `002-seed.sql` is V2;
  `003-rate-label.sql` corrects the one label the seed's port wrote differently from the Java seed
  (an en dash), for a store that was migrated before the fixtures compared it. The
  runner applies everything above the file's `PRAGMA user_version` in a single transaction and bumps
  the version inside it, so an upgrade lands whole or not at all. The file is copied to
  `<file>.v<version>.bak` first, after a `wal_checkpoint(TRUNCATE)`: without the checkpoint the copy
  can miss committed pages that are still in the WAL, so a checkpoint that reports `busy` (a reader
  holds an older snapshot) aborts the upgrade instead of writing a stale copy. A file from a newer
  build is refused rather than opened.
- **The unique index.** Postgres had `UNIQUE NULLS NOT DISTINCT`; SQLite compares NULLs as different
  values, so the index folds them to `''` — `COALESCE(overtime_day_type, ''), COALESCE(time_from, ''),
  COALESCE(time_to, '')` — which keeps the three base rates unique against a second copy of
  themselves.
- **The app's own bookkeeping.** `004-setup.sql` adds one table the Java schema did not have,
  `app_setting` (`key`, `value`), because the first-run wizard has to record that it ran (#504) and that
  record belongs beside the data it describes — a settings file would survive a store that did not.
  `store.setup` reads and rewrites `setup_completed_at`; the five ported tables and the legacy export
  never see it. `store.state.resetToSeed()` is the one call that puts both back: in one transaction it
  empties *every* table the schema holds — read from `sqlite_master`, so a table a later migration adds is
  cleared without being listed — and writes the seed's five back. That is exactly what a fresh install
  holds, which is why the wizard is due again after a reset.
- **Rows stay strings.** `records.ts` describes what a table hands back; turning `'0.06700'` into
  money or `'2026-04-27T09:00'` into a wall-clock value is the domain's job (`domain/money.ts`,
  `domain/local-date-time.ts`), so a repository never makes that decision on its own.

## Loading the renderer over `app://`

`file://` has an opaque origin, so it cannot be a CSP `'self'` and every asset request looks foreign.
The app therefore registers `app` as a privileged, standard, secure scheme and handles it:

- production: `appPathFor()` maps the request path into `out/renderer` and refuses anything that
  resolves outside it (`/../../etc/passwd`, percent-encoded or not);
- development: the same handler proxies to the Vite dev server, so the window origin is
  `app://bundle` in both modes and the CSP does not change shape between them;
- the CSP is a response header set by the handler. Development adds the HMR socket to
  `connect-src`; nothing adds `'unsafe-eval'`.

Routing is hash-based (`createWebHashHistory`): under `app://` there is no server-side fallback, so
`/periods` would be a request for a file that does not exist.

The dev server port is pinned to 5173 with `strictPort`. The page origin is `app://bundle`, so Vite's
HMR client cannot infer the dev server from `location`; both sides have to be told the address.

Nuxt UI is wired for Vite, not for Nuxt: `ui({ root: __dirname })` in `electron.vite.config.mts`
must point at the app root. Nuxt UI writes its generated theme templates to
`<root>/node_modules/.nuxt-ui`, and pointing `root` at `src/renderer` leaves Tailwind unable to scan
them, so the components render without their theme classes.

## The menu-bar extra and the application menu

The tray (#506) is why this is a desktop app and not a browser tab. It lives entirely in
`src/main/platform/`: `tray-menu.ts` builds the rows as data, `tray.ts` owns the `Tray` and
`application-menu.ts` owns the menu bar. The window's side is one contract channel.

- **The icon.** `resources/tray/dutyTemplate.png` and its `@2x`: an alpha-only clock face, so macOS
  paints it black on a light menu bar and white on a dark one. Both files are drawn by
  `pnpm icons:tray` (`scripts/make-tray-icons.mjs`), which is a plain Node script with its own PNG
  encoder — the assets are reviewable source, not opaque binaries. Rename one, and
  `test/main/platform/tray-assets.test.ts` reads it back.
- **The position.** `new Tray(icon, TRAY_ID)` passes a fixed GUID. Electron hands that to the status
  item's `autosaveName`, which is what makes macOS remember where the user dragged the icon; a
  generated identifier would drop it back in the middle of the menu bar on every launch.
- **The clicks.** On macOS the tray does not use `setContextMenu` — that would turn the left click
  into a menu and take the toggle away. Left-click hides a visible window and brings a hidden one
  forward; a new window is shown on `ready-to-show`, and a click that hides it before then cancels
  that show. Right-click pops the menu, built on the spot from the store. On Windows and Linux,
  where the OS opens the menu itself, the menu is installed and refreshed instead.
- **The status.** `currentOnCall` (a use case, not the platform) picks the period the clock is inside,
  else the next handover, with the same half-open range the domain's overlap rule uses. The first row
  says `On call until 12 Jan 14:00`, `On call from 05 Jan 14:00` or `No on-call period`; it is
  recomputed every minute and whenever the window gains focus. "Log incident" is enabled only for a
  period in progress, because the domain refuses an incident in a future window.
- **The commands.** The tray cannot navigate the window, so main sends `app:command` — a declared,
  Zod-validated discriminated union in `src/contract/commands.ts`, with its channel constant in the
  zod-free `names.ts` so the preload can import the channel without loading a validator — and the
  window subscribes through `window.api.commands.on`. The route stays in the renderer, which is the only side that knows the
  router: `log-incident` opens `/oncall/:id?incident=new`, the detail screen opens its dialog and
  clears the query; `open-report` opens `/oncall/:id/report`. A malformed command is ignored.
- **The menu bar.** The application menu keeps the macOS shape (app, Edit, View, Window, Help) with
  About naming `app.getVersion()` through the native About panel, Check for Updates beside it, and
  Reload/Developer Tools only in an unpackaged build. `pnpm dev` shows them; a packaged build does
  not. Help carries the two addresses the app sends a browser to — **Migration Guide** and **Duty
  Tracker on GitHub** (#511) — from `src/contract/links.ts`, because the wizard's import step links
  the same guide and two spellings of one address is how a link rots on one screen and not the other.
  About stays the version-only native panel: a menu item can be clicked and the panel's credits
  cannot, so the links live beside it rather than inside it.
- **Closing is not quitting.** While a tray exists, `window-all-closed` leaves the app running and
  the tray brings the window back — creating it again if it was closed. A platform whose status bar
  refused the icon still starts, and then closing the last window quits as it always did.
- **Updates.** Check for Updates calls the same `UpdateService` the launch timer does, and the tray
  keeps its row. The updater itself is the section below.

## The self-updater

The app updates itself without an Apple Developer ID (#507, #473). It checks
`releases/latest/download/latest.json` on GitHub, verifies what it downloaded, and replaces its own
`.app` as one unit.

- **The manifest is signed, not trusted.** `latest.json` carries `version`, `url`, `size`, `sha256`
  and an ed25519 `signature` over `JSON.stringify([version, url, size, sha256])`. The public key is
  compiled in (`updater/public-key.ts`); the private key is not in the repository and reaches the
  release script through `DUTY_TRACKER_SIGNING_KEY` (or `--key`). `scripts/sign-manifest.mjs` writes
  the file, and `test/main/updater/release-script.test.ts` runs the script and verifies its output
  with the app's own verifier, so the two payload definitions cannot drift.
- **Nothing unverified touches the disk as an app.** `updater/check.ts` fixes the order: parse the
  manifest, verify its signature, refuse an older version, then download. The archive's size and
  SHA-256 are checked before `ditto` sees it. A failure returns an outcome and only `ready` names a
  staged bundle; the platform reports a discard and the staged directory is never installed.
- **`ditto -x -k`, not `unzip`.** Plain `unzip` loses the symlinks and extended attributes a bundle
  carries, which breaks the ad-hoc code signature. `updater/install.ts` writes the archive, unpacks
  it into a temporary directory with `ditto`, and requires exactly one `.app`.
- **The swap happens after the app quits.** A running process cannot reliably replace the bundle it
  is executing from, so `restart` writes a small detached shell script that waits for the pid to
  disappear, moves the old bundle to `.updating`, moves the staged one into place, restores the old
  one if that fails, and relaunches with `open`.
- **App Management does not prompt for that swap.** Measured on macOS 27.2.1 (Apple silicon, #510)
  with two builds of this app sharing one bundle identifier, the older installed in `~/Applications`
  and started by LaunchServices. The older build wrote the swap script, spawned it detached and
  quit; the script moved the bundles and `open`ed the new one. It finished about a second after the
  old process exited, no *App Management* prompt appeared, and the unified log records no
  `kTCCServiceSystemPolicyAppBundles` request for the bundle. The bundle in place afterwards carries
  no `com.apple.quarantine` attribute (only `com.apple.provenance`), passes
  `codesign --verify --deep --strict`, and the relaunched app opens its store. The design explains
  that result rather than the log proving it: the folder belongs to the account, and the script is
  started by the app being replaced, not by an unrelated process. Window and tray state needed no
  restoring: the app stores no window geometry, so a relaunched app shows no window, exactly like a
  normal launch, and the tray is recreated with the same fixed identifier, which macOS uses as the
  status item's autosave name. A macOS version that does prompt stays the one case the app cannot
  handle — nothing in it detects a blocked swap — so the recovery there is the one-liner in
  *Installing, updating and uninstalling*; the data folder is untouched by either path.
- **A read-only install disables the updater with an explanation.** `updateEligibility` refuses a
  development build, a platform the updater does not handle yet, and a bundle in a folder the
  account cannot write to — and the last one names the folder and says to move the app to
  `~/Applications`, rather than failing silently.
- **Checks run on launch and every 24 hours.** A background check stays silent unless it stages an
  update; then main sends `update-ready` and the window shows a non-blocking banner with
  "Restart to update" and "Not now". The restart dialog's default and cancel button is *Later*, so a
  stray Return or Escape never quits an app with a half-filled form. Checking from the menu while an
  update is staged offers the restart without downloading again.
- **The key pair.** `pnpm updater:keygen` writes `.secrets/updater-signing-key.pem` (git-ignored) and
  `src/main/updater/public-key.ts`. Store the private half as the `DUTY_TRACKER_SIGNING_KEY` secret;
  losing it means the next release needs a new trust anchor. It refuses to overwrite either half, so
  rotating the key is deliberate: remove the old pair first, or pass new `--private`/`--public`
  paths.

## The renderer

The renderer kept the Nuxt frontend's architecture and lost the framework. What that means in code:

- **The routes, hash history.** `router.ts` lists the screens the Nuxt tree had — home, the past
  list, `oncall/new`, `oncall/:id` with its `edit`, `earnings` and `report` children, the settings
  tabs with their index redirect, and the 404 catch-all — plus the two screens this port adds: the
  calendar-feed preview (#505) and the data tab (#504). The milestone-3 debug routes are gone with the
  last of them. `test/renderer/Router.test.ts` visits every screen, follows `/settings` to
  `/settings/profile` and lands the unknown path on the catch-all. The first-run wizard is not one of
  them: it is a gate, not a screen (see *The first run* below).
- **The shell.** `App.vue` is `UApp` → `SetupGate` → `UHeader` (the logo, the settings link,
  `UColorModeButton`) → `UMain` → `<RouterView>`, which is the header and the container the Nuxt
  `app.vue` rendered, behind the first-run decision #504 adds. `UpdateBanner` sits outside the gate so
  its subscription exists while the wizard is up; otherwise an update staged before the banner
  mounted would be lost. The colour mode comes from Nuxt UI's Vue
  plugin, and `AppLogo` picks its light or dark asset with Tailwind's `dark:` variant rather than
  reading the mode itself.
- **The typed client.** `api()` returns `window.api`, typed by the shared contract;
  there is no `$fetch`, no `useRuntimeConfig` and no second bridge. `call()` is the one place the
  result envelope is unwrapped: `ok: true` becomes data, `ok: false` becomes an `ApiError` carrying
  the code, the message and its `details`. `fieldErrors()` keys those details by the dotted field a
  form marked, and `rethrowFieldFailure()` is the rule that a failure naming a field — the contract's
  `VALIDATION_FAILED` or a domain refusal with `details` — belongs to the form while every other
  refusal was already toasted.
- **The query layer.** `queries/` holds the `defineQueryOptions`/`defineMutation` definitions for
  the cached reads and every write, plus the paged fetchers a list composable needs, keyed by
  `queries/keys.ts`; `composables/` wraps them with `data`/`pending`/`error` so a component never
  calls `useQuery` or `useMutation`. The transport is the only thing that changed: a query is
  `call(() => api().profile.get())` instead of a `$fetch` to the Spring backend. Pinia Colada owns
  caching and invalidation; the optimistic writes and the generation guard are the frontend's, now
  in `utils/mutationGuard.ts` (`reconcileWrite` refuses to let a stale write overwrite a newer one),
  and the layering convention is the one `state-management.md` described in the Nuxt project before
  #512 (`git show java-1.0.0:frontend/docs/state-management.md`).
- **The period screens (#500).** `useOnCallPeriods` pages the list through `useInfiniteList` and
  splits it with `clock:now` into the period in progress (or the next handover), the scheduled ones
  and the ended ones; the past screen re-asks from page 0 when its order changes and keeps loading
  while no ended period has turned up, but only once the clock has answered, because nothing can be
  classified as ended before it does. `useOnCallPeriodForm` owns the create and edit form's range,
  holiday rows and inline complaints: a failure that names a field (`startDateTime`, or a holiday's
  `holidays.<n>.date`) is shown on that input or row, and `reportFailure` stays quiet for it; every
  other refusal is a toast. The holidays are replaced whole, as the operation is, and a created
  period's id is remembered so a rejected holiday set is retried against that period rather than
  creating a second one. A save that does not move the displayed minute range sends no range update
  at all, so the sub-minute part an imported row carries survives an edit that only changed its
  holidays and a re-export still reproduces the imported document. Dates are `UInputDate` with
  `granularity="minute"`, rendered `dd/mm/yyyy` by the `en_gb`
  locale `UApp` installs, and `utils/dates.ts` formats the wall-clock text without building a
  `Date`.
- **The incident screens (#501).** `IncidentSection.vue` is the period detail's incident list: it
  pages through `useInfiniteList` like the past list, keeps the log/edit dialog and the delete
  confirmation, and prints each row's overtime from `incidents:calculate` (`useIncidentOvertime`),
  summarised in the earnings summary's wording by `utils/overtime.ts`. `useIncidentForm` is the dialog's
  state and rules — a name, both ends, the end after the start, a window in the past and inside the
  period — mirroring the domain's validator in the order it applied them, so a mistake is marked on
  the input rather than toasted after the dialog accepted it. A scheduled period offers no log
  button, because every window inside it is in the future; an incident wholly inside working hours
  is a valid row the calculation refuses, and its row says why instead of showing a figure.
- **The money screens (#502).** `EarningsPage.vue` prints `onCallPeriods:getEarnings` as it answers
  it — each standby line's hours at scale 4 and amount at scale 2, each incident's overtime summary
  and subtotal, and the grand total — and adds no figure of its own: the standby and incident
  subtotals the Nuxt screen summed in floats are not part of the answer, so a ported screen showing
  them could show a number the calculation never rounded. `ReportPage.vue` prints
  `onCallPeriods:getReport`: the day entries under one heading per **rate type** (the option MyHR
  prices the day with, `WEEKDAY_SATURDAY` → *Monday-Saturday*, `SUNDAY_HOLIDAY` → *Sunday/Holiday*),
  the grouped overtime lines with the incidents each summed, and the holidays the calculation used.
  A day the 15-hour cap shortened carries `CappedDayMark` — *Capped at 15h* in the warning colour —
  because its hours would otherwise read as a short day rather than a clipped one. **Copy for MyHR**
  hands `utils/myhr.ts`'s sheet to `clipboard:write` through `useReportCopy`, and the mutation
  confirms or toasts the way every write does. The sheet is one tab-separated `Plan, Option, Date,
  Hours` line per entry — the four fields the contribution form asks for, with the standby options in
  the form's own spelling (`Monday-Saturday`, `Sunday/Holiday`) because that is a cell a reader
  matches against a dropdown. An allowance line keeps the screen's `50% allowance`, because MyHR
  offers two option names for a bracket and the report does not know which one a reader's form shows.
- **The settings screens (#503).** `ProfileForm` edits the one profile and `useProfileForm` holds its
  state: the days as toggles, the window as two `type="time"` inputs, the three decimals as text so
  they stay exact, and the feed URL as typed. The rules that need a value — the window advancing, the
  rate above one, the standby floor, the `https://app.incident.io/` host — are the operation's, and
  its `details` land on the input they name; the form adds only what cannot leave the window (a
  missing time, a value that is not a number, no working day) and the confirmation a rate above 200
  asks for. A window whose minute the form did not move is sent as the stored text, so an imported
  `09:00:05` survives opening and saving the screen. `AllowanceTable` pivots the 72 rows into 24 slots
  by three day types — a slot with only some of its day types stays a row, and its empty cell offers
  the add form — and `AllowanceCell` is an explicit `idle`/`editing`/`saving` machine, because the
  Nuxt cell's four flags could cancel or double-trigger a save when blur and a key arrived together
  (#189). The add form is the create: the screen's one path to the table's unique index, whose
  duplicate names the day type and the slot rather than a field, so it is printed under the form.
  Either write reconciles its `QUERY_KEYS` entry and invalidates `earnings`, `onCallPeriodReport` and
  `incidents` — a percentage prices the hours those screens show — and a profile save invalidates the
  calendar feed's preview too, because the preview reads the profile's URL.
- **The calendar feed (#505).** `CalendarFeedPage` is the URL field and the two event lists, with
  `useCalendarFeed` holding the preview query and the one write. The URL is the profile's own field,
  so saving it sends `profile:update` with that field alone; the save's `details` land under the
  input, and a landed save flips the query's `enabled` so the preview runs — entering a URL is the
  whole preview action. The screen's states are distinct on purpose: reading, empty, authentication
  refused, fetch failed, parse failed and not configured each say what happened
  (`utils/calendarFeed.ts` maps the codes), because the four a person can fix need different actions.
  **Add incident** sends `incidents:log` with the summary as the name and both ends cut to the
  store's minute; the operation still decides whether the window fits the current period, and a
  refusal is the mutation's toast. The action is offered only once an event has finished and an
  active period exists — an incident may neither end in the future nor belong to a period that has
  not begun — and the screen says which of the two it is waiting for.
- **The first run (#504).** `SetupGate` is what the window shows before anything else: it reads
  `setup:status` and renders the wizard or the app, with the header inside the gate so a wizard is never
  framed by navigation into an app that is not set up. `SetupWizard` offers the two paths and the skip:
  *fresh setup* writes the profile through `profile:update` with the rate and the working days only —
  the operation keeps every value the request omits, so the shipped rate table and the seed's window are
  untouched — and *import* is the `LegacyImportPanel` the data screen also mounts, which reads the
  chosen file's text (the renderer's only access to the disk), sends it to `migration:import`, and prints
  the counts per table and the holidays the removed suggester would have proposed. Each path ends with
  `setup:complete`; the wizard is not a route, so a completed app cannot navigate back to it. The gate
  keeps the wizard up after an import lands — the store already counts as set up then — until the
  summary has been read and Continue says so.
  The wizard's import step links the migration guide (#511) — the file it asks for comes from a
  version of the app this one replaces, so the step that requires the export has to say how to get it
  — and `src/contract/links.ts` holds that address once, for the Help menu too.
  `/settings/data` is where the import stays: the same panel, the store rule stated beside it (an import
  writes only into an app that holds no history), and *Start over*, the reset behind a confirmation that
  names everything it deletes. That reset is also the path a suite walks to see the wizard again without
  deleting the database file, which is what #504's "a reset path for testing" means.
- **No Nuxt auto-imports.** Vue's APIs, the router, the composables and the app's own components are
  imported where they are used; `autoImport: false` turns off Nuxt UI's composable injection too.
  Nuxt UI's components are still resolved by its Vite plugin — that is the integration, and
  `components.d.ts` is generated from it — and `~/` is the one source alias, configured in
  `electron.vite.config.mts`, `vitest.config.mts` and `tsconfig.web.json`.
- **Components and icons are local.** `components.d.ts` is generated at the renderer root, because
  that is electron-vite's Vite root, and both tsconfigs include it from there. The icon collections
  are bundled through `icon.clientBundle.scan`, so the handful of `i-lucide-*` names the components
  mention are in the built JavaScript; the build never asks Iconify for one at runtime.

## Renderer hardening

| Guard | Where |
|---|---|
| `contextIsolation`, `sandbox`, no `nodeIntegration` / `nodeIntegrationInWorker` / `nodeIntegrationInSubFrames` | `platform/window.ts` |
| `webviewTag` off, and `will-attach-webview` prevented | `window.ts`, `security.ts` |
| Window-open denied; `http`/`https`/`mailto` handed to `shell.openExternal`, every other scheme dropped | `security.ts`, `navigation-policy.ts` |
| `will-navigate` limited to the `app://bundle` origin | `security.ts` |
| Every permission request and check denied | `permissions.ts` |
| The clipboard written by the main process only, through `clipboard:write` | `platform/clipboard.ts`, `ipc/handlers.ts` |
| CSP header on every `app://` response | `protocol-rules.ts` |
| Single-instance lock that focuses the existing window | `platform/app.ts` |
| A frozen `window.api` with one method per declared operation, and no generic `invoke` | `src/preload/bridge.ts` |
| No `node:*`/builtin or `electron` import, static or `import(...)` | `eslint.config.mjs` (renderer block) |

## TypeScript programs

| Config | Covers | Node types |
|---|---|---|
| `tsconfig.node.json` | main, preload, contract, config files, `test/main` | yes |
| `tsconfig.web.json` | `src/renderer`, `src/contract` | `types: []`, no Vite client types |
| `tsconfig.test.json` | `test/renderer` | yes (Vitest is a Node tool) |

`src/renderer/src/env.d.ts` declares the asset modules by hand: `vite/client` drags Vite's Node-side
typings into the renderer program.

That is also why the compile-time half of "no Node in the renderer" is not airtight. `import fs` in a
component still typechecks, and the cause is specific: `en_gb` is typed through
`Locale<Messages>`, whose type module (`@nuxt/ui/dist/runtime/types/index.d.ts`) re-exports every
component, and those component types import `@nuxt/schema`, which references Vite and Node. Any
Nuxt UI component in the program brings `@types/node` with it (`vue-tsc -p tsconfig.web.json
--listFiles` shows 83 such files). The enforceable guard is therefore the ESLint block: no `node:*`,
no bare builtin, no `electron`/`electron/*`, and no `import(...)` of any of them in a component.

## Architecture rules

`.dependency-cruiser.cjs` encodes five rules, and `pnpm arch` fails on a violation:

1. `domain` and `usecase` may not import `store`, `platform` or `electron` (including Electron's
   own subpaths, `electron/main` and friends);
2. only `store` may import the SQLite driver (`node:sqlite`);
3. only `platform` may import `electron` (the preload bridge is outside `src/main` and is the one
   other place that touches Electron);
4. `contract` may not import Electron;
5. `contract` may not import a Node core module.

Rules 4 and 5 exist because the contract is what all three sides compile against: an Electron or
`node:fs` import there would put a platform inside the sandboxed renderer by proxy. Note
`tsconfig.web.json` includes `src/contract`, so those files also compile without Node typings.

`test/main/architecture.test.ts` runs the same config over `test/fixtures/depcruise/`, which holds
one deliberate violation per rule plus the two allowed imports, and asserts both the exact violation
list and the non-zero exit status CI depends on.

## Tests

| Project | Location | Environment |
|---|---|---|
| `main` | `test/main/**/*.{test,spec}.ts` | node |
| `renderer` | `test/renderer/**/*.{test,spec}.ts` | happy-dom |

The renderer tests mount `App.vue` with the real router, Pinia, Pinia Colada and Nuxt UI plugin, so
a broken component, query or theme wiring fails them; the profile the home screen shows comes from a
stub bridge built by the real `createBridge`, and the theme classes are asserted against the built
component. `Router.test.ts` covers the twelve screens and the settings redirect, and
`envelope.test.ts` pins the envelope-to-error and envelope-to-toast mapping, field details included.
The money screens' suites are the ticket's evidence that their figures are the calculation's:
`earnings.test.ts` and `report.test.ts` mount the two screens with a stub bridge and assert the
figures at the scale the operations answer them, `myhr-sheet.test.ts` holds the copied sheet's fields
and standby option names against `doc/hr-submission-guide.md`, and `test/main/ipc/clipboard.test.ts`
proves the copy's text reaches the writer unchanged with no window.
The first-run suites are #504's: `setup.test.ts` mounts `App` with a store that is due, walks all three
ways out — skip, fresh setup and import — and pins what each operation received and what the window
showed; `settings-data.test.ts` proves the import stays reachable in Settings and that the reset hands
the window back to the wizard. `test/main/ipc/setup.test.ts` proves the three channels against a real
store, and `test/main/store/setup.test.ts` the record that outlives a reopen. Every screen suite mounts
through `App`, so `support/mock-bridge.ts` exports `SET_UP` — the status of a store that has already been
set up — and only the wizard's own suite answers anything else.
The menu-bar suites are #506's: `test/main/platform/tray-menu.test.ts` and
`application-menu-template.test.ts` pin every row and its enablement, `application-menu.test.ts` pins
the versioned About panel,
`tray.test.ts` proves the click handlers, the stable GUID and the minute refresh with Electron mocked,
`app.test.ts` proves a closed window does not quit while a tray exists, and `app-commands.test.ts`
mounts the shell and asserts the two commands land on the right screens (with the log dialog open and
the one-shot query already cleared). `tray-assets.test.ts` reads the template PNGs back rather than
trusting the script.
The settings screens' suites are #503's evidence: `settings-profile.test.ts` and
`settings-allowance.test.ts` mount the two screens in the shell — the toaster a save confirms through
included — and assert what they send, from the whole profile and one cell's percentage at the column's
scale to the add form's derived label, with the duplicate the unique index refuses printed under the
form rather than on an input.
`test/fixtures/` holds inputs, not test code: the dependency-cruiser violation tree, and the seeded
profile that the main and renderer suites compare against.

The store tests open a real `.db` file in a temporary directory (`test/main/store/temp-store.ts`),
because WAL, the pre-migration backup and "does it survive a reopen" do not exist in `:memory:`.
They cover the pragmas, the cascade, the CHECK constraints, the NULL-folding unique index, the seed,
the single-transaction runner, the backup copy, the refusal of a newer file, and each repository.

The store tests also cover the whole-state repository: the five tables in id order, the seed
comparison behind the import's empty-store rule, and the one transaction that a failing write rolls
back. The legacy export's suite reads `fixtures/legacy-export/` (the one fixture directory outside
`fixtures/golden/` that outlives the Java tree) and imports the tagged release's document into a real
store, then exports it again for the byte comparison.

The domain tests (`test/main/domain/`) need no store and no window: they pin the `BigDecimal`
behaviours (`test/main/domain/money.test.ts`), the `double`-then-decimal standby path and its DST
spring-forward and autumn-back days, the day entries' cap, labels and rate types
(`standby-hours.test.ts`), the overtime segmentation and midnight split (`overtime.test.ts`), the
calendar feed parser's stored `.ics` cases (`calendar-feed.test.ts`, `test/fixtures/calendar-feed/`),
the clock's answer on both sides of each DST change, the temporal parsers' rejections, and the error-code
table one row per Java exception.

The IPC tests register the real operations against a fake registrar
(`test/main/ipc/fake-registrar.ts`), so what they prove is the boundary itself — a payload the
schema rejects, an error that must not cross, a result that does not match its schema, a channel
nobody registered — without a running Electron. `profile-get.test.ts` adds a real SQLite file and the
real preload bridge, so the seeded profile travels the whole way from the store to a
`bridge.profile.get()` call, and `calendar-feed.test.ts` does the same for the feed with a fake
gateway and a stored `.ics` document; `platform/ipc.test.ts` mocks Electron to prove `ipcMain.handle`
receives each channel and the event is dropped. What is left for #509 is the window itself.
