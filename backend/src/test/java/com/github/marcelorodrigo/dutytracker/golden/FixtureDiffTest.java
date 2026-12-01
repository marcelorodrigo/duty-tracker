package com.github.marcelorodrigo.dutytracker.golden;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.cfg.JsonNodeFeature;
import tools.jackson.databind.json.JsonMapper;

@DisplayName("Golden fixture diff")
class FixtureDiffTest {

    private static final JsonMapper JSON = JsonMapper.builder()
            .enable(JsonNodeFeature.USE_BIG_DECIMAL_FOR_FLOATS)
            .build();

    private static JsonNode json(String text) {
        return JSON.readTree(text);
    }

    @Test
    @DisplayName("should report nothing when the response matches the fixture")
    void shouldReportNothingWhenResponseMatches() {
        var expected = json("""
                {"periodId": 1, "standbyLines": [{"date": "2025-12-01", "hours": 7.0000}]}
                """);

        assertThat(FixtureDiff.between(expected, json("""
                {"standbyLines": [{"hours": 7.0000, "date": "2025-12-01"}], "periodId": 1}
                """))).isEmpty();
    }

    @Test
    @DisplayName("should name the field, its golden value and the value the build produced")
    void shouldNameTheFieldThatDiffers() {
        var expected = json("""
                {"standbyLines": [{"date": "2025-12-02", "hours": 15.0000}]}
                """);

        assertThat(FixtureDiff.between(expected, json("""
                {"standbyLines": [{"date": "2025-12-02", "hours": 24.0000}]}
                """)))
                .containsExactly("expected.standbyLines[0].hours: golden value 15.0000 but the build produced 24.0000");
    }

    @Test
    @DisplayName("should compare numbers as written, so a lost decimal scale is a difference")
    void shouldCompareNumbersAsWritten() {
        assertThat(FixtureDiff.between(json("""
                {"hours": 24.0000}
                """), json("""
                {"hours": 24.0}
                """)))
                .containsExactly("expected.hours: golden value 24.0000 but the build produced 24.0");
    }

    @Test
    @DisplayName("should report a missing and an unexpected field")
    void shouldReportMissingAndUnexpectedFields() {
        var expected = json("""
                {"overtimeLines": [], "incidentCount": 1}
                """);

        assertThat(FixtureDiff.between(expected, json("""
                {"overtimeLines": [], "grandTotal": 13975.60}
                """)))
                .containsExactlyInAnyOrder(
                        "expected.incidentCount: missing from the response",
                        "expected.grandTotal: not present in the golden fixture");
    }

    @Test
    @DisplayName("should report an array whose length changed and still name the entries that differ")
    void shouldReportArrayLengthAndEntries() {
        var expected = json("""
                {"standbyLines": [{"hours": 15.0000}, {"hours": 15.0000}]}
                """);

        assertThat(FixtureDiff.between(expected, json("""
                {"standbyLines": [{"hours": 15.0000}, {"hours": 24.0000}, {"hours": 24.0000}]}
                """)))
                .containsExactly(
                        "expected.standbyLines[1].hours: golden value 15.0000 but the build produced 24.0000",
                        "expected.standbyLines: golden fixture has 2 entries but the build produced 3");
    }

    @Test
    @DisplayName("should report a change of JSON kind without descending into it")
    void shouldReportKindChanges() {
        assertThat(FixtureDiff.between(json("""
                {"profile": null}
                """), json("""
                {"profile": {"id": 1}}
                """)))
                .containsExactly("expected.profile: golden value null but the build produced an object");

        assertThat(FixtureDiff.between(json("""
                {"isAllowanceEntry": true}
                """), json("""
                {"isAllowanceEntry": "true"}
                """)))
                .containsExactly(
                        "expected.isAllowanceEntry: golden value true but the build produced the string \"true\"");
    }
}
