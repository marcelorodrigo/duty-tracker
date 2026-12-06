# Legacy export fixtures

Real export documents produced by the final Java/Docker release. They are the input the desktop
app's importer is built and tested against, and `LegacyExportFixtureTest` kept that application honest
about still emitting the shape they describe — it went with the Java tree in #512, so read it with
`git show fb009a4:backend/src/test/java/com/github/marcelorodrigo/dutytracker/legacyexport/LegacyExportFixtureTest.java`.
[`legacy-export.test.ts`](../../app/test/main/golden/legacy-export.test.ts)
imports `java-1.0.0.json` into a real store and exports it again, asserting the two documents are
byte-identical — the acceptance side of the milestone-1 definition of done.

| File | Contents |
|---|---|
| `java-1.0.0.json` | A full history: profile, the 75-row rate table, three on-call periods, five incidents and one holiday |

The data is the sample set `feed.sh` created at the `java-1.0.0` tag, so the periods sit around the date the fixture was
taken. `exportedAt` is the only field that changes between two exports of unchanged state, and it is
minute-precision, so a re-run on the same minute is byte-identical.

## How it was produced

Nothing here was hand-written, and none of it was produced by the desktop app:

```bash
git clone --branch java-1.0.0 https://github.com/marcelorodrigo/duty-tracker.git
cd duty-tracker
docker compose -f docker-compose.release.yml up -d    # published images, nothing built
./feed.sh                                             # seed on-call periods, holidays, incidents
curl -fsS http://localhost:8080/api/v1/export -o fixtures/legacy-export/java-1.0.0.json
```

Regenerating means repeating exactly that against the `java-1.0.0` images, from a clone of that tag
— not against `master`, which after #512 no longer carries the Java tree or the compose file.
