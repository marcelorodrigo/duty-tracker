# Duty Tracker 1.0.0 — final Java/Docker release

> **Superseded, not withdrawn.** The desktop app is published as
> [Duty Tracker 1.0.0 for macOS](https://github.com/marcelorodrigo/duty-tracker/releases/tag/v1.0.0).
> This release is still the way to export the history you already have, and its tag is never deleted
> or re-pointed — it is also the way back if the desktop app does not suit you. Start here, export,
> then follow [the migration guide](https://github.com/marcelorodrigo/duty-tracker/blob/master/docs/migration/docker-to-desktop.md).

This is the last release of the Spring Boot + PostgreSQL + Docker version of Duty Tracker. Its only
new feature is the export you migrate with.

Duty Tracker is becoming one desktop application: no Docker, no database server, a single app you
install once. The compensation rules do not change. The reasoning, the measured evidence and the
rejected alternatives are in [the decision record](https://github.com/marcelorodrigo/duty-tracker/issues/473).

## Do this first

1. Start this version (below) on top of your existing data.
2. Export your data with one command (below).
3. Keep the file. It is your history, and it is your backup.

Do not delete the Docker volume until you have imported that file into the desktop app and checked
the numbers. The full walkthrough, including how the desktop importer behaves and what changes, is in
[the migration guide](https://github.com/marcelorodrigo/duty-tracker/blob/master/docs/migration/docker-to-desktop.md).

## Start it

```bash
curl -fsSLO https://raw.githubusercontent.com/marcelorodrigo/duty-tracker/java-1.0.0/docker-compose.release.yml
docker compose -f docker-compose.release.yml up -d
```

Then open <http://localhost:3000>. The images are published, so nothing is built.

Your data lives in a Docker volume, not in this file. The compose file pins the project name to
`duty-tracker` so the volume `duty-tracker_postgres_data` is reused whatever directory you run from.
If you cloned the repository under a different name, find your volume with `docker volume ls` and
pass it through:

```bash
DUTY_TRACKER_DB_VOLUME=<your-volume-name> docker compose -f docker-compose.release.yml up -d
```

To build from source instead, check out the tag and use the regular file:

```bash
git clone --branch java-1.0.0 https://github.com/marcelorodrigo/duty-tracker.git
cd duty-tracker && docker compose up -d --build
```

## Export your data

```bash
curl -fsS --retry 30 --retry-delay 2 --retry-all-errors \
  http://localhost:8080/api/v1/export -o duty-tracker-export.json
```

One command, one file. The retry flags cover the backend's ~20 seconds of startup after `up -d`;
the file appears only when the export succeeds. It holds your profile, the compensation rate table,
and every on-call period, holiday and incident, with their ids and timestamps. Money and percentages
are written as strings so they keep the exact scale they were stored with.

The desktop app imports that file all-or-nothing into an empty store: it refuses a store that already
has data and refuses a `formatVersion` it does not know. `formatVersion` here is `1`.

The Windows and Linux equivalent of the one-liner, from PowerShell:

```powershell
Invoke-WebRequest http://localhost:8080/api/v1/export -OutFile duty-tracker-export.json
```

## What changed

- Added `GET /api/v1/export`, returning the whole application state as one versioned JSON document.
- Nothing else. Calculation behaviour is byte-for-byte what it was: every standby day, overtime
  segment, allowance percentage and report line is produced by the same code as the previous
  release. The parity fixtures the desktop app is measured against are captured from this build as
  a separate step of the port, tracked in [#483](https://github.com/marcelorodrigo/duty-tracker/issues/483).

## What's next

The desktop app ships as v1.0 for macOS, then Windows and Linux. Its release notes lead with how to
migrate an export like yours. This release and this tag stay published and are never deleted, so the
Docker version remains available if you kept its volume.

- [Duty Tracker 1.0.0 for macOS](https://github.com/marcelorodrigo/duty-tracker/releases/tag/v1.0.0)
  — the desktop app, and the first place to look
- [Decision record](https://github.com/marcelorodrigo/duty-tracker/issues/473)
- [Release plan and epics](https://github.com/marcelorodrigo/duty-tracker/issues/479)
