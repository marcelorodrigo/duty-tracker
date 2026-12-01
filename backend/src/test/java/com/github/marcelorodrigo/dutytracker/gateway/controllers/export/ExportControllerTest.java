package com.github.marcelorodrigo.dutytracker.gateway.controllers.export;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;

import com.github.marcelorodrigo.dutytracker.domain.OvertimeDayType;
import com.github.marcelorodrigo.dutytracker.domain.RateCategory;
import com.github.marcelorodrigo.dutytracker.gateway.controllers.GlobalExceptionHandler;
import com.github.marcelorodrigo.dutytracker.infrastructure.config.AppProperties;
import com.github.marcelorodrigo.dutytracker.usecase.exportdata.ExportDataUseCase;
import com.github.marcelorodrigo.dutytracker.usecase.request.exportdata.ExportDataRequest;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportCompensationRateResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportHolidayResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportIncidentResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportOnCallPeriodResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportProfileResponse;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@WebMvcTest(ExportController.class)
@Import(GlobalExceptionHandler.class)
@EnableConfigurationProperties(AppProperties.class)
class ExportControllerTest {

    private final MockMvcTester mvc;

    @MockitoBean
    private ExportDataUseCase exportData;

    @Autowired
    ExportControllerTest(MockMvcTester mvc) {
        this.mvc = mvc;
    }

    private static ExportProfileResponse seededProfile() {
        return new ExportProfileResponse(
                1L,
                List.of("MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"),
                "09:00",
                "17:00",
                "1.00",
                "0.06700",
                "0.08400",
                null,
                "2025-12-01T09:30");
    }

    @Test
    @DisplayName("should export only the seeded profile when no periods exist yet")
    void shouldExportOnlySeededProfileWhenNoPeriodsExist() {
        // given
        given(exportData.execute(any(ExportDataRequest.class)))
                .willReturn(new ExportDataResponse(
                        1, "2026-01-05T14:00", seededProfile(), List.of(), List.of(), List.of(), List.of()));

        // when / then
        assertThat(mvc.get().uri("/api/v1/export"))
                .hasStatus(HttpStatus.OK)
                .hasContentType(MediaType.APPLICATION_JSON)
                .bodyJson()
                .isStrictlyEqualTo("""
                        {
                          "formatVersion": 1,
                          "exportedAt": "2026-01-05T14:00",
                          "profile": {
                            "id": 1,
                            "workingDays": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
                            "workStartTime": "09:00",
                            "workEndTime": "17:00",
                            "hourlyRate": "1.00",
                            "standbyWeekdaySaturdayPercentage": "0.06700",
                            "standbyWeekdaySundayHolidayPercentage": "0.08400",
                            "calendarFeedUrl": null,
                            "createdAt": "2025-12-01T09:30"
                          },
                          "compensationRates": [],
                          "onCallPeriods": [],
                          "holidays": [],
                          "incidents": []
                        }
                        """);
    }

    @Test
    @DisplayName("should export decimals as strings and temporals as wall-clock when data is present")
    void shouldExportDecimalsAsStringsAndTemporalsAsWallClock() {
        // given
        var response = new ExportDataResponse(
                1,
                "2026-01-05T14:00",
                seededProfile(),
                List.of(new ExportCompensationRateResponse(
                        2L,
                        RateCategory.OVERTIME_ALLOWANCE,
                        OvertimeDayType.WEEKDAY,
                        "Weekday 09:00-10:00",
                        "09:00",
                        "10:00",
                        "0.0000")),
                List.of(new ExportOnCallPeriodResponse(3L, "2026-01-05T00:00", "2026-01-11T23:59", "2026-01-02T10:15")),
                List.of(new ExportHolidayResponse(9L, 3L, "2026-01-06", "Epiphany")),
                List.of(new ExportIncidentResponse(
                        11L, 3L, "Pager storm", "2026-01-05T14:00", "2026-01-05T15:30", "2026-01-05T14:05")));
        given(exportData.execute(any(ExportDataRequest.class))).willReturn(response);

        // when / then
        assertThat(mvc.get().uri("/api/v1/export"))
                .hasStatus(HttpStatus.OK)
                .hasContentType(MediaType.APPLICATION_JSON)
                .bodyJson()
                .isStrictlyEqualTo("""
                        {
                          "formatVersion": 1,
                          "exportedAt": "2026-01-05T14:00",
                          "profile": {
                            "id": 1,
                            "workingDays": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
                            "workStartTime": "09:00",
                            "workEndTime": "17:00",
                            "hourlyRate": "1.00",
                            "standbyWeekdaySaturdayPercentage": "0.06700",
                            "standbyWeekdaySundayHolidayPercentage": "0.08400",
                            "calendarFeedUrl": null,
                            "createdAt": "2025-12-01T09:30"
                          },
                          "compensationRates": [
                            {
                              "id": 2,
                              "rateCategory": "OVERTIME_ALLOWANCE",
                              "overtimeDayType": "WEEKDAY",
                              "label": "Weekday 09:00-10:00",
                              "timeFrom": "09:00",
                              "timeTo": "10:00",
                              "percentage": "0.0000"
                            }
                          ],
                          "onCallPeriods": [
                            {
                              "id": 3,
                              "startDateTime": "2026-01-05T00:00",
                              "endDateTime": "2026-01-11T23:59",
                              "createdAt": "2026-01-02T10:15"
                            }
                          ],
                          "holidays": [
                            {
                              "id": 9,
                              "onCallPeriodId": 3,
                              "date": "2026-01-06",
                              "name": "Epiphany"
                            }
                          ],
                          "incidents": [
                            {
                              "id": 11,
                              "onCallPeriodId": 3,
                              "name": "Pager storm",
                              "startDateTime": "2026-01-05T14:00",
                              "endDateTime": "2026-01-05T15:30",
                              "createdAt": "2026-01-05T14:05"
                            }
                          ]
                        }
                        """);
    }
}
