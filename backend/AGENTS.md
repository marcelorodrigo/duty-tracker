# backend (Spring Boot + Maven)

Run from `backend/`.

```bash
./mvnw clean package              # compile + tests + Spotless check (fails on unformatted code)
./mvnw package -DskipTests        # skip tests
./mvnw test -Dtest=SomeUseCaseTest
./mvnw test -Dtest=SomeUseCaseTest#methodName
./mvnw spotless:apply             # fix formatting (Palantir Java Format 2.90.0)
./mvnw generate-sources           # regenerate OpenAPI interfaces only
```

## Package root and wiring

Root package is **`com.github.marcelorodrigo.dutytracker`** (not `com.dutytracker`, despite the Maven `groupId`). Layout:

```
configuration/    BusinessClock — business timezone Europe/Amsterdam + Clock bean
                  (all LocalDate/LocalTime/LocalDateTime values are implicitly Amsterdam time)
domain/           records + domain exceptions, no Spring, no I/O
usecase/          one UseCase<Request, Response> class per operation, @Service + @Transactional
  request/        hand-written request records
  response/       hand-written response records (returned straight by controllers)
  validator/      one validator per use case; called as the first line of execute()
gateway/          controllers/, postgres/ (JPA adapters), holiday/, calendarfeed/
infrastructure/   Spring config, converters, CORS, app properties
```

The recurring pattern: a use case invokes its validator, loads/creates domain records through a gateway interface, and returns a response record. Mappers are MapStruct, boilerplate is Lombok (`@RequiredArgsConstructor`) — never hand-write what they generate.

JSON is **Jackson 3**: `tools.jackson.databind.*`, with `isString()`/`asString()` on `JsonNode`. A `com.fasterxml.jackson` import is the old major and will not resolve.

`ArchitectureTest` (ArchUnit) enforces three rules that are easy to break:

- `domain` and `usecase` must not depend on `infrastructure`, `gateway.postgres`, or `gateway.controllers`.
- No field `@Autowired` injection anywhere (constructor injection only).
- `ical4j` is only allowed inside `gateway.calendarfeed`.

## Contract-first API

`src/main/resources/openapi/openapi.yaml` is the single source of truth. Controllers implement interfaces generated from it (`*Api`, e.g. `OnCallPeriodController implements OnCallPeriodsApi`), while request/response types are **hand-written use case records** wired in through the plugin's `importMappings`. Schema names in the YAML must match those records.

When changing the API: edit the YAML → add/rename the `importMapping` if needed → `./mvnw generate-sources` → update the controller. Swagger UI serves this static file at `/swagger-ui.html`.

`GET /api/v1/export` is a frozen contract: it emits the whole application state for the desktop app's importer. Temporal and decimal values are pre-formatted strings inside `ExportResponseMapper`, not Jackson-serialised domain types, and every timestamp keeps its sub-minute part when the stored value has one. Every endpoint, not just the export, emits decimals at their stored scale (`15.0000`, never `15.0`); a Jackson 3 `JsonNode` round trip drops that scale unless `JsonNodeFeature.USE_BIG_DECIMAL_FOR_FLOATS` is enabled, which is why the parity fixtures are read and written through one mapper (`fixtures/golden/README.md`).

Flyway migrations live in `src/main/resources/db/migration/`. Never edit an existing `V*` file; append a new one. `ddl-auto` is `validate`, so entity changes without a migration fail at startup.

## Testing

- Unit tests: Mockito, no Spring context, no DB (`usecase/`, gateway adapters).
- Controller tests: `@WebMvcTest` slices (requires `spring-boot-starter-webmvc-test`, already added).
- Testcontainers is used by `gateway/postgres/integration/` (`PaginationTest`, `ExportRoundTripTest`) and by `golden/` (`GoldenOracleTest`). All are guarded by `testsupport/DockerAvailableCondition` and **silently skip** when Docker is not running, so a green local build does not prove they passed. The image and datasource wiring they share live in `testsupport/PostgresTestSupport`.
- `golden/GoldenOracleTest` replays every fixture in `../fixtures/golden/` through the real HTTP API and compares the response field by field. Regenerate with `./mvnw test -Dtest=GoldenOracleTest -Dgolden.update=true`; see `fixtures/golden/README.md`.
- `legacyexport/LegacyExportFixtureTest` reads `../fixtures/legacy-export/`; with `GoldenOracleTest` these are the only tests that leave the module. `backend-ci.yml` is path-filtered on `fixtures/**` as well as `backend/**`, so a fixture-only change still runs both.
