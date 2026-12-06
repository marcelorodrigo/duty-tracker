# Moving from the Docker version to the desktop app

`java-1.0.0` is the last version of the Spring Boot + PostgreSQL + Docker application. The desktop
app replaces it. This guide moves your history from one to the other:

1. Start the final Docker version on the data you already have.
2. Export that history to one JSON file.
3. Import the file into the desktop app.

> **Status.** The Docker side of this guide is final. The desktop app is
> [Duty Tracker 1.0.0 for macOS](https://github.com/marcelorodrigo/duty-tracker/releases/tag/v1.0.0),
> installed with one command (see *Installing and updating the app*). The desktop side describes the
> build in this repository as it behaves today, including the wording of every screen it names. Do
> steps 1 and 2 before you install, and keep the file.

Do not delete the Docker volume until the import has succeeded and you have compared the numbers.
The export file is your copy of the history if the volume is lost.

The app links this guide itself: **Help → Migration Guide** in the menu bar, and a **migration guide**
link on the wizard's import step.

## Before you start

You need:

- Docker with Compose;
- the Docker volume that holds your current history;
- the desktop app for step 3, installed with the one-liner in
  *[Installing and updating the app](#installing-and-updating-the-app)*;
- the `duty-tracker-export.json` file you create in step 2.

The export needs the final Docker version because earlier versions do not have `GET /api/v1/export`.
Starting `java-1.0.0` on top of your existing volume keeps your data. It does not delete or re-create
it.

## Step 1: Start the final Docker version on your existing data

Stop the stack you have running, without deleting its volume. Run this in the directory you started
it from, with the same compose file:

```bash
docker compose down
```

If you started the stack with `-f <file>`, pass the same `-f` to `down`. `down` removes containers and
the network. It keeps the named volume. Do not use `down -v`; that deletes the volume.

Find the volume:

```bash
docker volume ls --format '{{.Name}}' | grep postgres_data
```

If the command prints nothing, or prints more than one name, identify the volume your current stack
uses before you start a new one. The final release pins the project name to `duty-tracker`, so it
uses `duty-tracker_postgres_data` by default. If your volume has a different name (for example
because you cloned the repository into another directory), tell the release compose file which one
to use.

Check out the tag and start the published images:

```bash
git clone --branch java-1.0.0 https://github.com/marcelorodrigo/duty-tracker.git duty-tracker-java
cd duty-tracker-java
docker compose -f docker-compose.release.yml up -d
```

If `docker volume ls` printed a name other than `duty-tracker_postgres_data`, include it:

```bash
DUTY_TRACKER_DB_VOLUME=<your-volume-name> docker compose -f docker-compose.release.yml up -d
```

Open <http://localhost:3000> and check that your periods and incidents are there. If the app is
empty, the stack is using a different volume. Stop it with
`docker compose -f docker-compose.release.yml down` and start again with the correct
`DUTY_TRACKER_DB_VOLUME`. Do not export an empty history.

If your history lives in a bind mount instead of a named volume, point the release compose file at
the same directory before you continue. The goal is the same either way: the final version must read
the data you have been using.

## Step 2: Export your history

```bash
curl -fsS --retry 30 --retry-delay 2 --retry-all-errors \
  http://localhost:8080/api/v1/export -o duty-tracker-export.json
```

The retry flags wait for the backend to finish starting after `up -d`. `-f` makes `curl` fail instead
of writing an error page when the request fails. If no file appears, the export did not succeed.

On Windows, from PowerShell:

```powershell
Invoke-WebRequest http://localhost:8080/api/v1/export -OutFile duty-tracker-export.json
```

If PowerShell reports that the connection was refused, the backend is still starting. Wait a few
seconds and run the command again.

Check that the file is the export and not an HTML error page:

```bash
head -c 80 duty-tracker-export.json
```

The output must start with:

```json
{"formatVersion":1,
```

Windows equivalent:

```powershell
(Get-Content .\duty-tracker-export.json -Raw).Substring(0, 80)
```

The file holds:

- your profile: working days, work start and end, hourly rate, standby percentages, calendar feed
  URL;
- the compensation rate table, including any percentages you changed;
- every on-call period;
- every holiday, attached to its period;
- every incident, attached to its period;
- ids and creation timestamps.

Money and percentages are JSON strings so they keep the exact scale they were stored with.
`formatVersion` is `1`. `exportedAt` records when you made the export and is not part of your
history.

Copy the file somewhere safe and keep it. Do not edit it. The importer validates the whole document;
a hand edit can make an otherwise good history fail.

## Step 3: Import into the desktop app

The importer is specified in [#498](https://github.com/marcelorodrigo/duty-tracker/issues/498) and the
first-run flow in [#504](https://github.com/marcelorodrigo/duty-tracker/issues/504). The screens below
are from this build, importing this repository's copy of the `java-1.0.0` export — your file will have
its own name, dates and counts.

![The first-run wizard: Start from scratch, or Import from the Docker version](images/import-wizard.png)

1. Install and open the app. The first run shows **Welcome to Duty Tracker**. Choose **Import from the
   Docker version**, then **Import a file**. (The other card, **Start from scratch**, sets up a profile
   without history.)
2. Press **Choose file** and pick `duty-tracker-export.json`. The file's name appears beside the
   button and **Import** becomes clickable.
3. Press **Import**. The app validates the whole document, then writes the profile, rate table,
   periods, holidays and incidents in one transaction.

![The import step, with the export file chosen](images/import-step.png)

4. **What arrived** lists the export's timestamp and one count per table: export written, profile,
   compensation rates, on-call periods, holidays, incidents. **Holidays to review** lists the stored
   dates the removed suggester should not have proposed (see below); when it reads *Holidays to
   review (0)*, every stored holiday is one the CAO has.
5. Press **Continue**. The wizard closes and the home screen lists the imported periods.
6. Open a recent period and compare its report with the report in the Docker app. Check the standby
   lines, overtime lines, allowance percentages, holidays and totals.

![What the import reports: one count per table, and the holidays to review](images/import-result.png)

When the numbers match, the migration is done. Keep the export file. You can stop the Docker stack,
and you can delete the volume after you are sure.

![The home screen after the import, with the imported periods](images/import-home.png)

The import stays reachable afterwards: **Settings → Data** shows the same panel under **Import from
the Docker version**, with **Start over** below it. The app already holds history by then, so the
import refuses the file until you reset (see [What if the import fails](#what-if-the-import-fails)).

![Settings → Data: the same import panel, with Start over below it](images/settings-data.png)

An import is all-or-nothing. A failure anywhere leaves the store unchanged, so you can fix the cause
and try the same file again. You do not get a partial history.

### What the app refuses, and what it says

The panel shows a red **Nothing was imported** alert with one of these messages, and writes nothing.

| What the file or the app is | The message under **Nothing was imported** |
|---|---|
| Empty | *The file is empty. Choose the export file the Docker version wrote.* |
| Written by a newer export format | *This file was written with export format version N, and this app reads version 1. Update the app; if it is current, export the file again from java-1.0.0.* |
| Not JSON at all | *This is not a Duty Tracker export: the file is not valid JSON. Export it again from java-1.0.0 and do not edit it.* |
| JSON, but not an object (an array, a bare string) | *This is not a Duty Tracker export: the document is not a JSON object.* |
| JSON, but no `formatVersion` | *This is not a Duty Tracker export: it does not carry a formatVersion.* |
| The wrong shape, or hand-edited tables | *This is not a valid Duty Tracker export: the document does not have the shape the importer reads. Export it again from java-1.0.0 and do not edit it.* |
| Rows that do not fit together: a duplicated id, a holiday or incident pointing at a period that is not in the file, the same holiday date twice in a period, a rate slot out of place | *This is not a valid Duty Tracker export: its tables do not fit together. Export it again from java-1.0.0 and do not edit it.* |
| Imported into an app that already has history | *This app already contains data, and the import only writes into an empty store: it preserves ids, so two histories cannot be merged. Import into a fresh install instead.* |

## Installing and updating the app

Installation is one command, which installs the latest release into `~/Applications` and launches it
(#508). `v1.0.0` is the first release it has:

```bash
curl -fsSL https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/install.sh | sh
```

From then on the app updates itself: it checks for a release, verifies it, stages it, and offers
**Restart to update**. Choosing that quits the app, replaces the bundle and starts the new version; an
ordinary quit throws the staged update away, and the next launch checks again. The swap was measured on
macOS 27.2.1 with two local builds of the app in `~/Applications` (#510): macOS raised no *App
Management* prompt, the new bundle launched, and it carried no quarantine attribute. No other macOS
version could be tested.

Your history is not part of an update. It lives in
`~/Library/Application Support/Duty Tracker/duty-tracker.db`, and neither the app's swap nor the
installer touches it.

If an update does not take effect — the app comes back on the old version, or it does not come back
at all — run the one-liner again. A swap that fails puts the old bundle back, so the app is still
there to install over, and re-running the installer is always enough to move forward. If a macOS
version blocks the in-app swap with an *App Management* prompt, the same command is the way past it;
the app itself does not detect that case.

## What changes in the desktop app

| Change | What it means |
|---|---|
| Holiday suggestions are removed | The app no longer fills a period's holiday list from a Dutch holiday calendar. You add holidays to each period yourself. |
| Holidays still drive the rate | A stored holiday still makes that day use the Sunday/Holiday rate and removes the 15-hour standby cap. |
| Calculations and reports | Must be identical to `java-1.0.0`. The golden fixtures captured from that release are the test ([#483](https://github.com/marcelorodrigo/duty-tracker/issues/483)). |
| Storage and access | One SQLite file in the app's data directory instead of PostgreSQL in Docker, and a desktop window instead of <http://localhost:3000>. |

### Holiday suggestions are removed and holidays are entered per period

The Docker version asked a Dutch public holiday calendar (jollyday) for the dates of the period and
merged the answers into the period's holiday list. The desktop app has no holiday calendar. A new
period starts with no holidays. An imported period starts with the holidays stored for it. You add
any missing date yourself, with an optional name. An empty list is valid.

The removal is deliberate. jollyday's Dutch calendar did not match this CAO: it returned Good Friday
every year, and the CAO has no Good Friday; it returned Liberation Day every year, and the CAO treats
Liberation Day as a holiday only every five years. Porting that rule set would have preserved known
wrong suggestions, so holidays became manual entry per period.

A missed holiday entry understates pay for that day. The period report lists the holidays it used, so
you can see which days received the Sunday/Holiday rate before you submit.

### Stored holidays are preserved and listed for review

Every holiday stored in the Docker version is in the export and is imported. The app does not remove
or rewrite any of them. A holiday that the old suggester added still affects the rate for its date,
exactly as it did before.

The import result lists the stored holidays that the removed suggester should not have proposed
under the CAO: Good Friday, and Liberation Day in a year that is not a multiple of five. That list is
for review, not an error. For each date, decide whether it is a holiday for you. Keep it if it is.
Remove it from the period if it is not, then check the period's report again because the rate for
that day changes.

## What if the import fails

The import writes nothing when it fails, so your previous data and the export file are both intact.
Fix the cause and try again.

| What you see | Likely cause | What to do |
|---|---|---|
| *This file was written with export format version N, and this app reads version 1.* | `formatVersion` is not 1, or the app is older than the file | Update the app. If it is current, export again from `java-1.0.0` and do not edit the file. |
| *This app already contains data, and the import only writes into an empty store…* | The app is not empty: it is set up, or something was created in it | The importer preserves ids, so it only imports into an empty store. Open **Settings → Data**, press **Reset this app…**, confirm, and import again. Do not reset until you know what the app holds: the reset cannot be undone. |
| *This is not valid JSON* / *is not a JSON object* / *does not carry a formatVersion* / *does not have the shape the importer reads* / *its tables do not fit together* / *The file is empty* | The document is empty, invalid, truncated or hand-edited | Export again from `java-1.0.0`. Do not hand-edit the JSON. |
| **Holidays to review** lists dates | The old suggester added dates the CAO does not treat as holidays | Review them as described above. This is not an import failure. |
| A period's holidays are missing, or a new period suggests none | The app has no holiday calendar: the suggester was removed, so holidays are entered per period. An imported period carries only the holidays the export held | Add the dates yourself on the period. A missed holiday understates pay for that day — see [Holiday suggestions are removed](#holiday-suggestions-are-removed-and-holidays-are-entered-per-period). |
| No `duty-tracker-export.json` appears | The Docker backend was not ready, or the export failed | Check <http://localhost:3000> shows your data, then run the export command again. |
| macOS refuses to open the app after you downloaded the `.zip` in a browser | macOS quarantines what a browser downloads, and this build is ad-hoc signed, so Gatekeeper asks before it will run it | Use the one-liner in [Installing and updating the app](#installing-and-updating-the-app): it is the supported path, and a `curl` download carries no quarantine mark, so a first launch shows no dialog at all. A browser download can still be opened once through **Open Anyway** in the dialog, or from **System Settings → Privacy & Security**. |

When you open an issue, include:

- the exact error message or code, and a screenshot if the app shows one;
- the desktop app version (**Duty Tracker → About Duty Tracker**) and your operating system version;
- whether the store was empty or already had data;
- the command or screen you used;
- the export file, if you are willing to share it. It contains your profile, rate table, periods,
  holidays and incidents. If you cannot share the whole file, send the first 200 characters and the
  number of entries in each array.

Open issues at <https://github.com/marcelorodrigo/duty-tracker/issues>. Do not send your database
file; the export is the input the importer rejected.

## Going back to the Docker version

The `java-1.0.0` tag, its release notes and its two container images stay published. If you kept the
Docker volume, you can start that version again with the command in step 1. Stop it with:

```bash
docker compose -f docker-compose.release.yml down
```

Do not add `-v` unless you intend to delete the volume and your history with it.

The export file is a portable backup. You can import the same file again into a fresh desktop store.
It is not a restore path into the Docker version: the Docker version has no import endpoint, so the
volume is the only way back for it.

## Related

- [Release notes for java-1.0.0](../releases/java-1.0.0.md)
- [Decision record](https://github.com/marcelorodrigo/duty-tracker/issues/473)
- [Migration epic](https://github.com/marcelorodrigo/duty-tracker/issues/479)
