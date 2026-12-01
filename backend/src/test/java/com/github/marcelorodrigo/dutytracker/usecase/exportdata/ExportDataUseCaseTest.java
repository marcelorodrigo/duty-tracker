package com.github.marcelorodrigo.dutytracker.usecase.exportdata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.github.marcelorodrigo.dutytracker.configuration.BusinessClock;
import com.github.marcelorodrigo.dutytracker.domain.CompensationRate;
import com.github.marcelorodrigo.dutytracker.domain.EngineerProfile;
import com.github.marcelorodrigo.dutytracker.domain.Holiday;
import com.github.marcelorodrigo.dutytracker.domain.Incident;
import com.github.marcelorodrigo.dutytracker.domain.OnCallPeriod;
import com.github.marcelorodrigo.dutytracker.domain.OvertimeDayType;
import com.github.marcelorodrigo.dutytracker.domain.RateCategory;
import com.github.marcelorodrigo.dutytracker.gateway.compensation.CompensationRateGateway;
import com.github.marcelorodrigo.dutytracker.gateway.incident.IncidentGateway;
import com.github.marcelorodrigo.dutytracker.gateway.oncall.HolidayGateway;
import com.github.marcelorodrigo.dutytracker.gateway.oncall.OnCallPeriodGateway;
import com.github.marcelorodrigo.dutytracker.gateway.profile.EngineerProfileGateway;
import com.github.marcelorodrigo.dutytracker.usecase.request.exportdata.ExportDataRequest;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportCompensationRateResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportHolidayResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportIncidentResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportOnCallPeriodResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportProfileResponse;
import com.github.marcelorodrigo.dutytracker.usecase.validator.exportdata.ExportDataValidator;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ExportDataUseCaseTest {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-01-05T13:00:30.123Z"), BusinessClock.BUSINESS_ZONE);

    @Mock
    private EngineerProfileGateway profileGateway;

    @Mock
    private CompensationRateGateway compensationRateGateway;

    @Mock
    private OnCallPeriodGateway onCallPeriodGateway;

    @Mock
    private HolidayGateway holidayGateway;

    @Mock
    private IncidentGateway incidentGateway;

    private ExportDataUseCase useCase;

    @BeforeEach
    void setUp() {
        useCase = new ExportDataUseCase(
                profileGateway,
                compensationRateGateway,
                onCallPeriodGateway,
                holidayGateway,
                incidentGateway,
                new ExportResponseMapperImpl(),
                new ExportDataValidator(),
                FIXED_CLOCK);
    }

    private static EngineerProfile aProfile() {
        return new EngineerProfile(
                1L,
                Set.of(DayOfWeek.WEDNESDAY, DayOfWeek.MONDAY, DayOfWeek.FRIDAY, DayOfWeek.TUESDAY, DayOfWeek.THURSDAY),
                LocalTime.of(9, 0),
                LocalTime.of(17, 0),
                new BigDecimal("27.50"),
                new BigDecimal("0.06700"),
                new BigDecimal("0.08400"),
                null,
                LocalDateTime.of(2025, 12, 1, 9, 30, 15));
    }

    private static CompensationRate aCompensationRate() {
        return new CompensationRate(
                2L,
                RateCategory.OVERTIME_ALLOWANCE,
                OvertimeDayType.WEEKDAY,
                "Weekday 09:00-10:00",
                LocalTime.of(9, 0),
                LocalTime.of(10, 0),
                new BigDecimal("0.0000"));
    }

    private static OnCallPeriod anOnCallPeriod() {
        return new OnCallPeriod(
                3L,
                LocalDateTime.of(2026, 1, 5, 0, 0),
                LocalDateTime.of(2026, 1, 11, 23, 59),
                LocalDateTime.of(2026, 1, 2, 10, 15, 45));
    }

    private static Holiday aHoliday() {
        return new Holiday(9L, 3L, LocalDate.of(2026, 1, 6), "Epiphany");
    }

    private static Incident anIncident() {
        return new Incident(
                11L,
                3L,
                "Pager storm",
                LocalDateTime.of(2026, 1, 5, 14, 0),
                LocalDateTime.of(2026, 1, 5, 15, 30),
                LocalDateTime.of(2026, 1, 5, 14, 5));
    }

    @Test
    @DisplayName("should export the whole application state with versioned, formatted values")
    void shouldExportWholeApplicationStateWithVersionedFormattedValues() {
        // given
        when(profileGateway.find()).thenReturn(Optional.of(aProfile()));
        when(compensationRateGateway.findAll()).thenReturn(List.of(aCompensationRate()));
        when(onCallPeriodGateway.findAll()).thenReturn(List.of(anOnCallPeriod()));
        when(holidayGateway.findAll()).thenReturn(List.of(aHoliday()));
        when(incidentGateway.findAll()).thenReturn(List.of(anIncident()));

        // when
        var result = useCase.execute(new ExportDataRequest());

        // then
        assertThat(result.formatVersion()).isEqualTo(1);
        assertThat(result.exportedAt()).isEqualTo("2026-01-05T14:00");
        assertThat(result.profile())
                .isEqualTo(new ExportProfileResponse(
                        1L,
                        List.of("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"),
                        "09:00",
                        "17:00",
                        "27.50",
                        "0.06700",
                        "0.08400",
                        null,
                        "2025-12-01T09:30:15"));
        assertThat(result.compensationRates())
                .containsExactly(new ExportCompensationRateResponse(
                        2L,
                        RateCategory.OVERTIME_ALLOWANCE,
                        OvertimeDayType.WEEKDAY,
                        "Weekday 09:00-10:00",
                        "09:00",
                        "10:00",
                        "0.0000"));
        assertThat(result.onCallPeriods())
                .containsExactly(new ExportOnCallPeriodResponse(
                        3L, "2026-01-05T00:00", "2026-01-11T23:59", "2026-01-02T10:15:45"));
        assertThat(result.holidays()).containsExactly(new ExportHolidayResponse(9L, 3L, "2026-01-06", "Epiphany"));
        assertThat(result.incidents())
                .containsExactly(new ExportIncidentResponse(
                        11L, 3L, "Pager storm", "2026-01-05T14:00", "2026-01-05T15:30", "2026-01-05T14:05"));
    }

    @Test
    @DisplayName("should export a null profile when no profile exists")
    void shouldExportNullProfileWhenNoProfileExists() {
        // given
        when(profileGateway.find()).thenReturn(Optional.empty());

        // when
        var result = useCase.execute(new ExportDataRequest());

        // then
        assertThat(result.profile()).isNull();
        assertThat(result.compensationRates()).isEmpty();
        assertThat(result.onCallPeriods()).isEmpty();
        assertThat(result.holidays()).isEmpty();
        assertThat(result.incidents()).isEmpty();
    }
}
