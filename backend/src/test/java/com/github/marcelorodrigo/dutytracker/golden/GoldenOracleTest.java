package com.github.marcelorodrigo.dutytracker.golden;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;
import static org.junit.jupiter.api.DynamicTest.dynamicTest;

import com.github.marcelorodrigo.dutytracker.configuration.BusinessClock;
import com.github.marcelorodrigo.dutytracker.testsupport.DockerAvailableCondition;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.core.util.DefaultIndenter;
import tools.jackson.core.util.DefaultPrettyPrinter;
import tools.jackson.core.util.Separators;
import tools.jackson.core.util.Separators.Spacing;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.cfg.JsonNodeFeature;
import tools.jackson.databind.json.JsonMapper;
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

    private static final int MINIMUM_FIXTURES = 15;

    private static final Duration CALL_TIMEOUT = Duration.ofSeconds(30);

    /**
     * Every fixture is dated before this instant. Pinning it keeps the suite independent of the
     * machine clock — incidents may not be logged in the future — and says plainly that the fixtures
     * describe a slice of history, not "now".
     */
    private static final Instant FIXED_INSTANT = Instant.parse("2026-01-05T13:00:30Z");

    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    /**
     * Reads and writes the fixtures themselves: decimals keep the scale the build emitted
     * ({@code 24.0000}, never {@code 24.0}) and objects come out with sorted keys, so regenerating
     * an unchanged build rewrites the same bytes.
     */
    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(JsonNodeFeature.USE_BIG_DECIMAL_FOR_FLOATS)
            .enable(JsonNodeFeature.WRITE_PROPERTIES_SORTED)
            .defaultPrettyPrinter(fixtureStyle())
            .build();

    private final HttpClient http =
            HttpClient.newBuilder().connectTimeout(CALL_TIMEOUT).build();

    private final JdbcTemplate jdbcTemplate;

    @LocalServerPort
    private int port;

    @Autowired
    GoldenOracleTest(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private static DefaultPrettyPrinter fixtureStyle() {
        var separators = Separators.createDefaultInstance()
                .withObjectNameValueSpacing(Spacing.AFTER)
                .withObjectEntrySpacing(Spacing.NONE)
                .withArrayElementSpacing(Spacing.NONE)
                .withObjectEmptySeparator("")
                .withArrayEmptySeparator("");
        var printer = new DefaultPrettyPrinter(separators);
        printer.indentArraysWith(DefaultIndenter.SYSTEM_LINEFEED_INSTANCE);
        return printer;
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
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
        registry.add("spring.flyway.enabled", () -> "true");
    }

    @TestFactory
    @DisplayName("reproduces every committed fixture")
    Stream<DynamicTest> reproducesEveryCommittedFixture() {
        return fixtureFiles().stream().map(path -> dynamicTest(fileName(path), () -> replay(path)));
    }

    @Test
    @DisplayName("keeps at least fifteen fixtures, each documenting what it protects")
    void keepsAtLeastFifteenDocumentedFixtures() {
        assertThat(fixtureFiles()).hasSizeGreaterThanOrEqualTo(MINIMUM_FIXTURES);
        assertThat(fixtureFiles())
                .allSatisfy(path -> assertThat(GoldenFixture.read(path, JSON).description())
                        .as("%s must describe the rule it protects", fileName(path))
                        .isNotBlank());
    }

    private void replay(Path path) throws IOException, InterruptedException {
        var fixture = GoldenFixture.read(path, JSON);

        resetDatabase();
        seedThroughTheApi(fixture);

        var response = call(
                fixture.request().get("method").asString(),
                fixture.request().get("path").asString(),
                fixture.request().get("body"));

        var recorded = record(response);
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
     * the migrated reference data and its own period and incident ids are always 1, 2, 3…
     */
    private void resetDatabase() {
        jdbcTemplate.execute("TRUNCATE TABLE incident, holiday, on_call_period RESTART IDENTITY CASCADE");
    }

    private void seedThroughTheApi(GoldenFixture fixture) throws IOException, InterruptedException {
        var given = fixture.given();
        var profile = given.get("profile");
        assertThat(profile).as("%s must declare given.profile", fixture.name()).isNotNull();
        expectSuccess(call("PUT", "/api/v1/profile", profile), "PUT /api/v1/profile");

        var periods = given.get("onCallPeriods");
        long periodId = 0;
        for (var period : periods == null ? List.<JsonNode>of() : periods) {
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
        var body = JSON.createObjectNode();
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
                    .method(method, BodyPublishers.ofString(JSON.writeValueAsString(body), UTF_8));
        }
        var response = http.send(builder.build(), BodyHandlers.ofString(UTF_8));
        var text = response.body();
        return new ApiResponse(response.statusCode(), text == null || text.isBlank() ? null : JSON.readTree(text));
    }

    private static JsonNode expectSuccess(ApiResponse response, String request) {
        assertThat(response.status())
                .as("%s answered %d: %s", request, response.status(), response.body())
                .isBetween(200, 299);
        return response.body();
    }

    private static JsonNode record(ApiResponse response) {
        var recorded = JSON.createObjectNode();
        recorded.put("status", response.status());
        if (response.body() == null) {
            recorded.putNull("body");
        } else {
            recorded.set("body", response.body());
        }
        return recorded;
    }

    private static void write(GoldenFixture fixture, JsonNode recorded) throws IOException {
        var document = (ObjectNode) fixture.document().deepCopy();
        document.set("expected", recorded);
        var text = JSON.writerWithDefaultPrettyPrinter().writeValueAsString(document) + "\n";
        if (text.equals(Files.readString(fixture.path()))) {
            return;
        }
        Files.writeString(fixture.path(), text);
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
