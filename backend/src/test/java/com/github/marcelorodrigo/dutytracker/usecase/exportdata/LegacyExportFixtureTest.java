package com.github.marcelorodrigo.dutytracker.usecase.exportdata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Guards the export document committed under {@code fixtures/legacy-export/}.
 *
 * <p>That file is a real export taken from the final Java release, and it is the input the desktop
 * app's importer is built and tested against. It therefore has to keep describing what this
 * application emits: the envelope version, the tables it carries, and the rule that money and
 * percentages travel as strings rather than JSON numbers, because a number would lose the stored
 * scale before the importer reads it.
 */
@DisplayName("Committed legacy export fixture")
class LegacyExportFixtureTest {

    /** Surefire runs with {@code backend/} as the working directory. */
    private static final Path FIXTURE_DIRECTORY = Path.of("..", "fixtures", "legacy-export");

    private static final Set<String> DECIMAL_FIELDS = Set.of(
            "hourlyRate", "standbyWeekdaySaturdayPercentage", "standbyWeekdaySundayHolidayPercentage", "percentage");

    /** Stored temporal values keep their sub-minute part when they have one; {@code exportedAt} never does. */
    private static final DateTimeFormatter ISO_DATE_TIME = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    private static final DateTimeFormatter MINUTE_DATE_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    private final JsonMapper jsonMapper = JsonMapper.builder().build();

    @Test
    @DisplayName("parses as the export envelope and carries every table")
    void parsesAsTheExportEnvelope() throws IOException {
        assertThat(fixtures())
                .as("committed legacy exports, so #482 shipped a fixture for the importer")
                .isNotEmpty();

        for (var fixture : fixtures()) {
            var document = Files.readString(fixture);
            var export = jsonMapper.readValue(document, ExportDataResponse.class);

            assertThat(export.formatVersion())
                    .as("%s envelope version", fixture.getFileName())
                    .isEqualTo(ExportDataResponse.FORMAT_VERSION);
            assertThat(export.profile()).as("profile in %s", fixture).isNotNull();
            assertThat(export.compensationRates())
                    .as("compensation rates in %s", fixture)
                    .isNotEmpty();
            assertThat(export.onCallPeriods())
                    .as("on-call periods in %s", fixture)
                    .isNotEmpty();
            assertThat(export.holidays()).as("holidays in %s", fixture).isNotEmpty();
            assertThat(export.incidents()).as("incidents in %s", fixture).isNotEmpty();
        }
    }

    @Test
    @DisplayName("keeps money and percentages as strings, so scale survives the importer")
    void keepsMoneyAndPercentagesAsStrings() throws IOException {
        for (var fixture : fixtures()) {
            assertDecimalsAreStrings(jsonMapper.readTree(Files.readString(fixture)), "");
        }
    }

    @Test
    @DisplayName("carries temporals the importer can parse and references that hold")
    void carriesParseableTemporalsAndHoldingReferences() throws IOException {
        for (var fixture : fixtures()) {
            var export = jsonMapper.readValue(Files.readString(fixture), ExportDataResponse.class);

            assertThatCode(() -> MINUTE_DATE_TIME.parse(export.exportedAt()))
                    .as("%s exportedAt is always minute precision", fixture)
                    .doesNotThrowAnyException();

            export.onCallPeriods().forEach(period -> {
                assertThat(parseDateTime(period.startDateTime())).isBefore(parseDateTime(period.endDateTime()));
                parseDateTime(period.createdAt());
            });
            export.incidents().forEach(incident -> {
                assertThat(parseDateTime(incident.startDateTime()))
                        .isBeforeOrEqualTo(parseDateTime(incident.endDateTime()));
                parseDateTime(incident.createdAt());
            });
            export.holidays().forEach(holiday -> LocalDate.parse(holiday.date()));

            var periodIds =
                    export.onCallPeriods().stream().map(period -> period.id()).toList();
            assertThat(export.holidays().stream().map(holiday -> holiday.onCallPeriodId()))
                    .as("every holiday belongs to a period in the same document (%s)", fixture)
                    .allMatch(periodIds::contains);
            assertThat(export.incidents().stream().map(incident -> incident.onCallPeriodId()))
                    .as("every incident belongs to a period in the same document (%s)", fixture)
                    .allMatch(periodIds::contains);
        }
    }

    private void assertDecimalsAreStrings(JsonNode node, String path) {
        if (node.isObject()) {
            for (var property : node.properties()) {
                var name = property.getKey();
                var value = property.getValue();
                var location = path.isEmpty() ? name : path + "." + name;
                if (DECIMAL_FIELDS.contains(name)) {
                    assertThat(value.isString())
                            .as("%s must be a JSON string, not a number", location)
                            .isTrue();
                    assertThat(value.asString())
                            .as("%s keeps its scale", location)
                            .matches("-?\\d+\\.\\d+");
                }
                assertDecimalsAreStrings(value, location);
            }
            return;
        }
        if (node.isArray()) {
            for (var index = 0; index < node.size(); index++) {
                assertDecimalsAreStrings(node.get(index), path + "[" + index + "]");
            }
        }
    }

    private static LocalDateTime parseDateTime(String value) {
        return LocalDateTime.parse(value, ISO_DATE_TIME);
    }

    private static List<Path> fixtures() throws IOException {
        assertThat(FIXTURE_DIRECTORY)
                .as("fixture directory %s (expected relative to backend/)", FIXTURE_DIRECTORY.toAbsolutePath())
                .isDirectory();
        try (Stream<Path> files = Files.list(FIXTURE_DIRECTORY)) {
            return files.filter(file -> file.getFileName().toString().endsWith(".json"))
                    .sorted()
                    .toList();
        }
    }
}
