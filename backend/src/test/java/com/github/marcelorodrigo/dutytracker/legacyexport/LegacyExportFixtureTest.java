package com.github.marcelorodrigo.dutytracker.legacyexport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Guards the export document committed under {@code fixtures/legacy-export/}.
 *
 * <p>That file is a real export taken from the final Java release and the input the desktop app's
 * importer is built and tested against, so it has to keep describing what this application emits:
 * the envelope version, the tables it carries, and the rule that money and percentages travel as
 * strings rather than JSON numbers, because a number would lose the stored scale before the
 * importer reads it.
 *
 * <p>It is the one test in this module that reads a file from outside it. The fixture outlives the
 * Java tree, so it lives at the repository root rather than inside {@code backend/}; see
 * {@code AGENTS.md} and the {@code fixtures/legacy-export/README.md}.
 */
@DisplayName("Committed legacy export fixture")
class LegacyExportFixtureTest {

    /** Surefire runs with {@code backend/} as the working directory. */
    private static final Path FIXTURE = Path.of("..", "fixtures", "legacy-export", "java-1.0.0.json");

    private static final Set<String> DECIMAL_FIELDS = Set.of(
            "hourlyRate", "standbyWeekdaySaturdayPercentage", "standbyWeekdaySundayHolidayPercentage", "percentage");

    /** Stored values keep their sub-minute part when they have one; {@code exportedAt} never does. */
    private static final DateTimeFormatter STORED_DATE_TIME = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    private static final DateTimeFormatter EXPORTED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    private final JsonMapper jsonMapper = JsonMapper.builder().build();

    @Test
    @DisplayName("parses as the export envelope and carries every table")
    void carriesTheExportEnvelope() {
        var export = readExport();

        assertThat(export.formatVersion()).isEqualTo(ExportDataResponse.FORMAT_VERSION);
        assertThat(export.profile()).isNotNull();
        assertThat(export.compensationRates()).isNotEmpty();
        assertThat(export.onCallPeriods()).isNotEmpty();
        assertThat(export.holidays()).isNotEmpty();
        assertThat(export.incidents()).isNotEmpty();
    }

    @Test
    @DisplayName("keeps money and percentages as strings, so scale survives the importer")
    void keepsMoneyAndPercentagesAsStrings() {
        assertDecimalsAreStrings(readTree(), "");
    }

    @Test
    @DisplayName("carries temporals the importer can parse")
    void carriesParseableTemporals() {
        var export = readExport();

        assertThatCode(() -> EXPORTED_AT.parse(export.exportedAt()))
                .as("exportedAt is always minute precision")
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
    }

    @Test
    @DisplayName("carries holidays and incidents that reference a period in the same document")
    void carriesHoldingReferences() {
        var export = readExport();
        List<Long> periodIds =
                export.onCallPeriods().stream().map(period -> period.id()).toList();

        assertThat(export.holidays().stream().map(holiday -> holiday.onCallPeriodId()))
                .allMatch(periodIds::contains);
        assertThat(export.incidents().stream().map(incident -> incident.onCallPeriodId()))
                .allMatch(periodIds::contains);
    }

    private ExportDataResponse readExport() {
        return jsonMapper.readValue(document(), ExportDataResponse.class);
    }

    private JsonNode readTree() {
        return jsonMapper.readTree(document());
    }

    private static String document() {
        try {
            return Files.readString(FIXTURE);
        } catch (IOException e) {
            throw new UncheckedIOException("unreadable legacy export fixture at " + FIXTURE.toAbsolutePath(), e);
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
        return LocalDateTime.parse(value, STORED_DATE_TIME);
    }
}
