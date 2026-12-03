package com.github.marcelorodrigo.dutytracker.golden;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;
import static org.junit.jupiter.api.DynamicTest.dynamicTest;

import com.github.marcelorodrigo.dutytracker.configuration.BusinessClock;
import com.github.marcelorodrigo.dutytracker.testsupport.DockerAvailableCondition;
import com.github.marcelorodrigo.dutytracker.testsupport.PostgresTestSupport;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestFactory;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.data.auditing.DateTimeProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * The parity oracle for the desktop port: every fixture under {@code fixtures/golden/} is replayed
 * against the real HTTP API on a real PostgreSQL, and the response has to match the one committed
 * with the fixture, field for field.
 *
 * <p>The fixtures are captured from this build and consumed by the TypeScript port after this tree
 * is gone, so they live at the repository root rather than inside {@code backend/}. They outlive
 * the Java implementation, which is the only reason the port has an oracle at all.
 *
 * <p>Capture and verification are the same code path: a fixture's {@code given} is seeded through
 * the public API (profile, on-call periods, holidays, incidents — in that order, so ids are
 * predictable), then its {@code request} is made and the response recorded. With
 * {@code -Dgolden.update=true} the recorded response is written back; without it, any difference
 * fails the fixture by JSON path. See {@code fixtures/golden/README.md}.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ExtendWith(DockerAvailableCondition.class)
@DisplayName("Golden oracle")
class GoldenOracleTest {

    /** Surefire runs with {@code backend/} as the working directory; the fixtures live at the root. */
    private static final Path GOLDEN_DIR = Path.of("..", "fixtures", "golden");

    private static final boolean REGENERATE = Boolean.getBoolean("golden.update");

    private static final String REGENERATE_COMMAND = "./mvnw test -Dtest=GoldenOracleTest -Dgolden.update=true";

    /** Tracks the committed count: losing a fixture has to fail, not quietly shrink the oracle. */
    private static final int MINIMUM_FIXTURES = 74;

    private static final Duration CALL_TIMEOUT = Duration.ofSeconds(30);

    /**
     * Every fixture is dated before this instant. Pinning it keeps the suite independent of the
     * machine clock — incidents may not be logged in the future — and says plainly that the fixtures
     * describe a slice of history, not "now".
     *
     * <p>It is a whole minute because the desktop port keeps timestamps to the minute
     * ({@code app/src/main/domain/clock.ts}): a fixture that carried seconds in a {@code createdAt} would
     * assert a precision the port does not claim, and every response that echoes one would disagree for
     * a reason that has nothing to do with the rule under test. See {@code fixtures/golden/README.md}.
     */
    private static final Instant FIXED_INSTANT = Instant.parse("2026-01-05T13:00:00Z");

    private static final PostgreSQLContainer<?> POSTGRES = PostgresTestSupport.newContainer();

    private final HttpClient http =
            HttpClient.newBuilder().connectTimeout(CALL_TIMEOUT).build();

    private final JdbcTemplate jdbcTemplate;

    /**
     * The reference rows as the migrations seeded them, captured before a fixture can change one.
     * The rate endpoints write this table, so it needs resetting the way the user tables are.
     */
    private List<Map<String, Object>> seededRates;

    @LocalServerPort
    private int port;

    @Autowired
    GoldenOracleTest(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @BeforeAll
    static void startContainer() {
        POSTGRES.start();
    }

    @TestConfiguration
    static class FixedClockConfiguration {

        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(FIXED_INSTANT, BusinessClock.BUSINESS_ZONE);
        }

        /**
         * {@code @CreatedDate} does not read the injected {@link Clock}: Spring Data auditing has its
         * own, the machine's zone and its own "now". Pinning it here is what makes {@code createdAt}
         * reproducible, and it makes the fixture say the same thing the port's business clock does.
         */
        @Bean
        @Primary
        DateTimeProvider fixedDateTimeProvider(Clock clock) {
            return () -> Optional.of(LocalDateTime.now(clock));
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        PostgresTestSupport.registerProperties(registry, POSTGRES);
    }

    @TestFactory
    @DisplayName("reproduces every committed fixture")
    Stream<DynamicTest> reproducesEveryCommittedFixture() {
        return fixtureFiles().stream().map(path -> dynamicTest(fileName(path), () -> replay(path)));
    }

    @Test
    @DisplayName("keeps at least seventy-four fixtures, each documenting what it protects")
    void keepsAtLeastSeventyFourDocumentedFixtures() {
        var files = fixtureFiles();
        assertThat(files).hasSizeGreaterThanOrEqualTo(MINIMUM_FIXTURES);
        assertThat(files)
                .allSatisfy(file -> assertThat(GoldenFixture.read(file).description())
                        .as("%s must describe the rule it protects", fileName(file))
                        .isNotBlank());
    }

    private void replay(Path file) throws IOException, InterruptedException {
        var fixture = GoldenFixture.read(file);

        resetDatabase();
        seedThroughTheApi(fixture);

        var recorded = asExpected(call(fixture.method(), fixture.requestPath(), fixture.requestBody()));
        if (REGENERATE) {
            write(fixture, recorded);
            return;
        }

        var differences = FixtureDiff.between(fixture.expected(), recorded);
        if (!differences.isEmpty()) {
            fail("""
                    %s no longer matches this build: %s
                    %s

                    If the change is intended, regenerate the fixtures with:
                      %s""".formatted(
                            fixture.name(), fixture.description(), String.join("\n", differences), REGENERATE_COMMAND));
        }
    }

    /**
     * Truncates the user-owned tables and restarts their identities, so every fixture starts from
     * the migrated reference data and its own rows are always 1, 2, 3… Every fixture states its own
     * profile, or states that it has none, so nothing is inherited from the fixture before it.
     */
    private void resetDatabase() {
        jdbcTemplate.execute(
                "TRUNCATE TABLE incident, holiday, on_call_period, engineer_profile RESTART IDENTITY CASCADE");
        restoreSeededRates();
    }

    /**
     * Puts the reference table back the way the migrations left it, because the rate fixtures create,
     * edit and delete rows in it and the truncate above deliberately spares it. The id sequence is
     * rewound too, so a create fixture always gets the id after the seed instead of one that depends
     * on how many fixtures ran before it. Times and percentages go back as text and are cast on the
     * way in, so the scale the seed wrote ({@code 50.0000}) is the scale it comes back with.
     */
    private void restoreSeededRates() {
        if (seededRates == null) {
            seededRates = jdbcTemplate.queryForList("""
                    SELECT id, rate_category, overtime_day_type, label,
                           to_char(time_from, 'HH24:MI:SS') AS time_from,
                           to_char(time_to, 'HH24:MI:SS') AS time_to,
                           percentage::text AS percentage
                      FROM compensation_rate
                     ORDER BY id""");
        }

        jdbcTemplate.execute("DELETE FROM compensation_rate");
        for (var row : seededRates) {
            jdbcTemplate.update(
                    """
                    INSERT INTO compensation_rate
                        (id, rate_category, overtime_day_type, label, time_from, time_to, percentage)
                    VALUES (?, ?, ?, ?, CAST(? AS time), CAST(? AS time), CAST(? AS numeric))""",
                    row.get("id"),
                    row.get("rate_category"),
                    row.get("overtime_day_type"),
                    row.get("label"),
                    row.get("time_from"),
                    row.get("time_to"),
                    row.get("percentage"));
        }

        var highestId = seededRates.stream()
                .mapToLong(row -> ((Number) row.get("id")).longValue())
                .max()
                .orElse(0L);
        jdbcTemplate.execute(
                "SELECT setval(pg_get_serial_sequence('compensation_rate', 'id'), " + highestId + ", true)");
    }

    /**
     * Seeds through the public API in a fixed order — the profile, then each period with its holidays
     * and incidents — so the create endpoints the port implements are the ones the fixtures were
     * captured through, and ids are predictable.
     */
    private void seedThroughTheApi(GoldenFixture fixture) throws IOException, InterruptedException {
        var profile = fixture.profile();
        if (profile != null) {
            var created = expectSuccess(call("POST", "/api/v1/profile", profile), "POST /api/v1/profile");
            assertThat(created.get("id").asLong())
                    .as("%s expects profile ids to restart at 1", fixture.name())
                    .isEqualTo(1);
        }

        long periodId = 0;
        for (var period : fixture.periods()) {
            periodId++;
            var created = expectSuccess(
                    call("POST", "/api/v1/oncall-periods", periodDates(period)), "POST /api/v1/oncall-periods");
            assertThat(created.get("id").asLong())
                    .as("%s expects period ids to restart at 1", fixture.name())
                    .isEqualTo(periodId);

            var holidays = period.get("holidays");
            if (holidays != null && !holidays.isEmpty()) {
                expectSuccess(
                        call("PUT", "/api/v1/oncall-periods/" + periodId + "/holidays", holidays),
                        "PUT /api/v1/oncall-periods/" + periodId + "/holidays");
            }

            for (var incident : children(period.get("incidents"))) {
                var body = (ObjectNode) incident.deepCopy();
                body.put("onCallPeriodId", periodId);
                expectSuccess(call("POST", "/api/v1/incidents", body), "POST /api/v1/incidents");
            }
        }
    }

    private static JsonNode periodDates(JsonNode period) {
        var body = FixtureJson.MAPPER.createObjectNode();
        body.set("startDateTime", period.get("startDateTime"));
        body.set("endDateTime", period.get("endDateTime"));
        return body;
    }

    private static List<JsonNode> children(JsonNode array) {
        List<JsonNode> children = new ArrayList<>();
        if (array != null) {
            array.forEach(children::add);
        }
        return children;
    }

    private ApiResponse call(String method, String path, JsonNode body) throws IOException, InterruptedException {
        var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .timeout(CALL_TIMEOUT);
        if (body == null) {
            builder.method(method, BodyPublishers.noBody());
        } else {
            builder.header("Content-Type", "application/json")
                    .method(method, BodyPublishers.ofString(FixtureJson.MAPPER.writeValueAsString(body), UTF_8));
        }
        var response = http.send(builder.build(), BodyHandlers.ofString(UTF_8));
        var text = response.body();
        return new ApiResponse(
                response.statusCode(), text == null || text.isBlank() ? null : FixtureJson.MAPPER.readTree(text));
    }

    private static JsonNode expectSuccess(ApiResponse response, String request) {
        assertThat(response.status())
                .as("%s answered %d: %s", request, response.status(), response.body())
                .isBetween(200, 299);
        return response.body();
    }

    /** The shape a fixture stores: the status the endpoint answered and the body it answered with. */
    private static JsonNode asExpected(ApiResponse response) {
        var expected = FixtureJson.MAPPER.createObjectNode();
        expected.put("status", response.status());
        if (response.body() == null) {
            expected.putNull("body");
        } else {
            expected.set("body", response.body());
        }
        return expected;
    }

    private static void write(GoldenFixture fixture, JsonNode expected) throws IOException {
        var document = (ObjectNode) fixture.document().deepCopy();
        document.set("expected", expected);
        var text = FixtureJson.MAPPER.writerWithDefaultPrettyPrinter().writeValueAsString(document) + "\n";
        if (text.equals(Files.readString(fixture.file()))) {
            return;
        }
        Files.writeString(fixture.file(), text);
    }

    private static List<Path> fixtureFiles() {
        try (var paths = Files.list(GOLDEN_DIR)) {
            return paths.filter(path -> path.getFileName().toString().endsWith(".json"))
                    .sorted(Comparator.comparing(Path::getFileName))
                    .toList();
        } catch (IOException e) {
            throw new IllegalStateException("no golden fixtures at " + GOLDEN_DIR.toAbsolutePath(), e);
        }
    }

    private static String fileName(Path path) {
        return path.getFileName().toString();
    }

    private record ApiResponse(int status, JsonNode body) {}
}
