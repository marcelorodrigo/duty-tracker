# Golden fixtures

The parity oracle for the desktop port. Once the Java tree is deleted there is no other source of
truth for the compensation rules, so every rule the port must reproduce is captured here as input
plus the exact response the Java build produced, and
[`GoldenOracleTest`](../../backend/src/test/java/com/github/marcelorodrigo/dutytracker/golden/GoldenOracleTest.java)
replays each one against the real HTTP API on a real PostgreSQL.

The goldens describe the code of the final Java release. `backend/src/main` is unchanged since the
`java-1.0.0` tag (`git diff java-1.0.0 HEAD -- backend/src/main` is empty), so these responses are
what that tagged build emits — the tag itself predates the harness, which is why the capture runs on
`master`.

## What a fixture is

One file per case, self-contained: the state to seed, the request to make, and the response the
build produced.

```json
{
  "description": "What rule this fixture protects, in one sentence.",
  "given": {
    "profile": { "workingDays": ["MONDAY"], "workStartTime": "09:00", "workEndTime": "17:00",
                 "hourlyRate": 10.00, "standbyWeekdaySaturdayPercentage": 0.06700,
                 "standbyWeekdaySundayHolidayPercentage": 0.08400 },
    "onCallPeriods": [
      { "startDateTime": "2025-12-01T14:00", "endDateTime": "2025-12-08T14:00",
        "holidays": [ { "date": "2025-12-02", "name": "Company day" } ],
        "incidents": [ { "name": "INC-1981 …", "startDateTime": "…", "endDateTime": "…" } ] }
    ]
  },
  "request": { "method": "GET", "path": "/api/v1/oncall-periods/1/report" },
  "expected": { "status": 200, "body": { } }
}
```

- `given` is seeded through the public API in a fixed order — profile (`PUT /api/v1/profile`), then
  each period (`POST /api/v1/oncall-periods`), its holidays (`PUT …/{id}/holidays`) and its incidents
  (`POST /api/v1/incidents`). Incidents take their `onCallPeriodId` from the period they sit under, so
  ids are implied by position and are always 1, 2, 3… — the harness truncates the user tables and
  restarts their identities before every fixture.
- The compensation rate table is not part of a fixture: it is the reference data Flyway seeds
  (`V2__seed_data.sql`). Changing that seed changes the allowance percentages every fixture sees.
- `expected` is written by the capture, never by hand. Numbers keep the scale the build emitted
  (`15.0000`, `0.06700`), so a port that calculates with floats fails on `15.0` even though the
  values are equal, and the file's keys are sorted so regenerating an unchanged build rewrites the
  same bytes.

## What is covered

| Fixture | Rule it protects |
|---|---|
| `standby-full-week-mon-to-fri` | 15-hour cap on a working day, 24 hours on a non-working day, Saturday and Sunday rates, the 7- and 9-hour partial first and last days |
| `standby-holiday-removes-the-15-hour-cap` | A holiday on a working day is 24 hours at the Sunday/Holiday rate, uncapped |
| `standby-saturday-holiday-and-sunday` | A Saturday that is a holiday takes the Sunday/Holiday rate; Sunday keeps it |
| `standby-part-time-tuesday-to-saturday` | Profile whose working days are not Monday–Friday: Saturday is capped at 15 |
| `standby-weekend-shift-worker` | Non-working Monday–Friday are 24 hours, still on the Monday–Saturday rate |
| `standby-part-time-wednesday-off` | A single non-working weekday among working ones is a 24-hour day |
| `standby-single-day-period` | A period that starts and ends on one day is the elapsed hours |
| `overtime-weekday-before-working-hours` | Work outside 09:00–17:00 in the 50% weekday slot, one line per rate row |
| `overtime-saturday-two-allowance-slots` | One base and one allowance line per rate slot (50%, then 75%) |
| `overtime-rounds-up-to-whole-hours` | 1h15m rounds up to `2.0000` claimable hours, four decimals intact |
| `overtime-crosses-midnight` | Split at midnight; the rate follows the day the incident started, the second block is dated the next day |
| `overtime-during-working-hours-is-refused` | An incident entirely inside working hours is a 409 problem detail |
| `report-full-week-with-holiday-and-incidents` | Full report: standby lines, holidays, grouped overtime across 35%, 100% and midnight-crossing slots |
| `report-merges-overtime-lines-of-the-same-slot` | Two incidents in one slot merge into one line listing both ids |
| `earnings-standby-plus-overtime` | Money: standby priced with the 160-hour factor, incident base and allowance, grand total |
| `earnings-sunday-only-period` | A Sunday-only period: one Sunday/Holiday standby line, no incidents |

## Regenerating

One command, from `backend/`:

```bash
./mvnw test -Dtest=GoldenOracleTest -Dgolden.update=true
```

It seeds each fixture, calls the API and rewrites `expected` (and the rest of the file, in the
canonical layout above). Regenerating an unchanged build produces no diff. Review the diff before
committing: a changed number here means the Java behaviour changed, which should never happen
without a deliberate decision.

Without `-Dgolden.update=true` the same test only compares, and a mismatch fails with the JSON path
that differs:

```
standby-full-week-mon-to-fri no longer matches this build: A Monday 14:00 to Monday 14:00 week …
expected.entries[1].hours: golden value 15.0000 but the build produced 24.0000
```

The test needs Docker (Testcontainers PostgreSQL), like the other integration tests in `backend/`.
Where Docker is unavailable it is skipped rather than failed — so verify a regeneration by running it
again without the flag, not by the absence of an error.

`backend-ci.yml` runs it on every change under `backend/**` or `fixtures/**`.
