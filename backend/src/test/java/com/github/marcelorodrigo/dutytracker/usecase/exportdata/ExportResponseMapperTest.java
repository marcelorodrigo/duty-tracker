package com.github.marcelorodrigo.dutytracker.usecase.exportdata;

import static org.assertj.core.api.Assertions.assertThat;

import com.github.marcelorodrigo.dutytracker.domain.CompensationRate;
import com.github.marcelorodrigo.dutytracker.domain.EngineerProfile;
import com.github.marcelorodrigo.dutytracker.domain.Holiday;
import com.github.marcelorodrigo.dutytracker.domain.Incident;
import com.github.marcelorodrigo.dutytracker.domain.OnCallPeriod;
import com.github.marcelorodrigo.dutytracker.domain.OvertimeDayType;
import com.github.marcelorodrigo.dutytracker.domain.RateCategory;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ExportResponseMapperTest {

    private final ExportResponseMapper mapper = new ExportResponseMapperImpl();

    private static EngineerProfile aProfile(Set<DayOfWeek> workingDays) {
        return new EngineerProfile(
                1L,
                workingDays,
                LocalTime.of(8, 45),
                LocalTime.of(17, 30),
                new BigDecimal("27.50"),
                new BigDecimal("0.06700"),
                new BigDecimal("0.08400"),
                null,
                LocalDateTime.of(2025, 12, 1, 9, 30));
    }

    @Test
    @DisplayName("should order working days Monday to Sunday as day names")
    void shouldOrderWorkingDaysMondayToSundayAsDayNames() {
        // given
        var profile = aProfile(Set.of(DayOfWeek.SUNDAY, DayOfWeek.WEDNESDAY, DayOfWeek.MONDAY, DayOfWeek.SATURDAY));

        // when
        var result = mapper.toProfileResponse(profile);

        // then
        assertThat(result.workingDays()).containsExactly("MONDAY", "WEDNESDAY", "SATURDAY", "SUNDAY");
    }

    @Test
    @DisplayName("should format whole-minute timestamps without seconds")
    void shouldFormatWholeMinuteTimestampsWithoutSeconds() {
        // given
        var value = LocalDateTime.of(2026, 1, 5, 14, 0);

        // when
        var result = mapper.dateTime(value);

        // then
        assertThat(result).isEqualTo("2026-01-05T14:00");
    }

    @Test
    @DisplayName("should keep seconds and fractions so createdAt is never truncated")
    void shouldKeepSecondsAndFractionsSoCreatedAtIsNeverTruncated() {
        // given
        var value = LocalDateTime.of(2026, 12, 1, 13, 26, 59, 462_140_000);

        // when
        var result = mapper.dateTime(value);

        // then
        assertThat(result).isEqualTo("2026-12-01T13:26:59.46214");
    }

    @Test
    @DisplayName("should format times as hours and minutes and dates as ISO dates")
    void shouldFormatTimesAsHoursAndMinutesAndDatesAsIsoDates() {
        // when
        var time = mapper.time(LocalTime.of(9, 5));
        var timeWithSeconds = mapper.time(LocalTime.of(23, 59, 30, 250_000_000));
        var date = mapper.date(LocalDate.of(2026, 1, 6));

        // then
        assertThat(time).isEqualTo("09:05");
        assertThat(timeWithSeconds).isEqualTo("23:59:30.25");
        assertThat(date).isEqualTo("2026-01-06");
    }

    @Test
    @DisplayName("should keep the stored decimal scale instead of switching to scientific notation")
    void shouldKeepStoredDecimalScaleInsteadOfScientificNotation() {
        // when
        var percentage = mapper.decimal(new BigDecimal("100.0000"));
        var smallPercentage = mapper.decimal(new BigDecimal("0.06700"));

        // then
        assertThat(percentage).isEqualTo("100.0000");
        assertThat(smallPercentage).isEqualTo("0.06700");
    }

    @Test
    @DisplayName("should map compensation rates with nullable day type and time range")
    void shouldMapCompensationRatesWithNullableDayTypeAndTimeRange() {
        // given
        var baseRate = new CompensationRate(
                1L,
                RateCategory.ONCALL_WEEKDAY_SATURDAY,
                null,
                "On-call Monday–Saturday",
                null,
                null,
                new BigDecimal("0.0000"));
        var allowance = new CompensationRate(
                2L,
                RateCategory.OVERTIME_ALLOWANCE,
                OvertimeDayType.SATURDAY,
                "Saturday 22:00-23:00",
                LocalTime.of(22, 0),
                LocalTime.of(23, 0),
                new BigDecimal("75.0000"));

        // when
        var baseResult = mapper.toCompensationRateResponse(baseRate);
        var allowanceResult = mapper.toCompensationRateResponse(allowance);

        // then
        assertThat(baseResult.overtimeDayType()).isNull();
        assertThat(baseResult.timeFrom()).isNull();
        assertThat(baseResult.timeTo()).isNull();
        assertThat(baseResult.percentage()).isEqualTo("0.0000");
        assertThat(allowanceResult.overtimeDayType()).isEqualTo(OvertimeDayType.SATURDAY);
        assertThat(allowanceResult.timeFrom()).isEqualTo("22:00");
        assertThat(allowanceResult.timeTo()).isEqualTo("23:00");
        assertThat(allowanceResult.percentage()).isEqualTo("75.0000");
    }

    @Test
    @DisplayName("should map periods, holidays and incidents keeping ids and relationships")
    void shouldMapPeriodsHolidaysAndIncidentsKeepingIdsAndRelationships() {
        // given
        var period = new OnCallPeriod(
                3L,
                LocalDateTime.of(2026, 1, 5, 0, 0),
                LocalDateTime.of(2026, 1, 11, 23, 59, 30),
                LocalDateTime.of(2026, 1, 2, 10, 15));
        var holiday = new Holiday(9L, 3L, LocalDate.of(2026, 1, 6), "Epiphany");
        var incident = new Incident(
                11L,
                3L,
                "Pager storm",
                LocalDateTime.of(2026, 1, 5, 14, 0),
                LocalDateTime.of(2026, 1, 5, 15, 30),
                LocalDateTime.of(2026, 1, 5, 14, 5));

        // when
        var periodResult = mapper.toOnCallPeriodResponse(period);
        var holidayResult = mapper.toHolidayResponse(holiday);
        var incidentResult = mapper.toIncidentResponse(incident);

        // then
        assertThat(periodResult.id()).isEqualTo(3L);
        assertThat(periodResult.startDateTime()).isEqualTo("2026-01-05T00:00");
        assertThat(periodResult.endDateTime()).isEqualTo("2026-01-11T23:59:30");
        assertThat(periodResult.createdAt()).isEqualTo("2026-01-02T10:15");
        assertThat(holidayResult.id()).isEqualTo(9L);
        assertThat(holidayResult.onCallPeriodId()).isEqualTo(3L);
        assertThat(holidayResult.date()).isEqualTo("2026-01-06");
        assertThat(incidentResult.id()).isEqualTo(11L);
        assertThat(incidentResult.onCallPeriodId()).isEqualTo(3L);
        assertThat(incidentResult.createdAt()).isEqualTo("2026-01-05T14:05");
    }

    @Test
    @DisplayName("should map a profile without working days or calendar feed to an empty list and null")
    void shouldMapProfileWithoutWorkingDaysOrCalendarFeed() {
        // given
        var profile = aProfile(Set.of());

        // when
        var result = mapper.toProfileResponse(profile);

        // then
        assertThat(result.workingDays()).isEqualTo(List.of());
        assertThat(result.calendarFeedUrl()).isNull();
        assertThat(result.hourlyRate()).isEqualTo("27.50");
    }
}
