package com.github.marcelorodrigo.dutytracker.gateway.postgres.integration;

import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportCompensationRateResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportHolidayResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportIncidentResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportOnCallPeriodResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportProfileResponse;
import java.math.BigDecimal;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.ObjectMapper;

/**
 * Test-only importer for the export envelope.
 *
 * <p>The Java application only ever exports; importing is the desktop app's job. This helper exists
 * so a round-trip test can prove the envelope carries everything needed to rebuild the five tables:
 * it wipes the schema and re-inserts every row with its original id and timestamp.
 */
class ExportDocumentImporter {

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    ExportDocumentImporter(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    void importInto(String document) {
        var export = objectMapper.readValue(document, ExportDataResponse.class);
        truncateAll();
        if (export.profile() != null) {
            insertProfile(export.profile());
        }
        export.compensationRates().forEach(this::insertCompensationRate);
        export.onCallPeriods().forEach(this::insertOnCallPeriod);
        export.holidays().forEach(this::insertHoliday);
        export.incidents().forEach(this::insertIncident);
    }

    private void truncateAll() {
        jdbc.execute("TRUNCATE TABLE incident, holiday, on_call_period, compensation_rate, engineer_profile");
    }

    private void insertProfile(ExportProfileResponse profile) {
        jdbc.update("""
                INSERT INTO engineer_profile (id, working_days, work_start_time, work_end_time, hourly_rate,
                                              standby_weekday_saturday_pct, standby_sunday_holiday_pct,
                                              calendar_feed_url, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, ps -> {
            ps.setLong(1, profile.id());
            ps.setString(2, String.join(",", profile.workingDays()));
            setTime(ps, 3, profile.workStartTime());
            setTime(ps, 4, profile.workEndTime());
            ps.setBigDecimal(5, new BigDecimal(profile.hourlyRate()));
            ps.setBigDecimal(6, new BigDecimal(profile.standbyWeekdaySaturdayPercentage()));
            ps.setBigDecimal(7, new BigDecimal(profile.standbyWeekdaySundayHolidayPercentage()));
            ps.setString(8, profile.calendarFeedUrl());
            setDateTime(ps, 9, profile.createdAt());
        });
    }

    private void insertCompensationRate(ExportCompensationRateResponse rate) {
        jdbc.update("""
                INSERT INTO compensation_rate
                    (id, rate_category, overtime_day_type, label, time_from, time_to, percentage)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, ps -> {
            ps.setLong(1, rate.id());
            ps.setString(2, rate.rateCategory().name());
            ps.setString(
                    3,
                    rate.overtimeDayType() == null
                            ? null
                            : rate.overtimeDayType().name());
            ps.setString(4, rate.label());
            setTime(ps, 5, rate.timeFrom());
            setTime(ps, 6, rate.timeTo());
            ps.setBigDecimal(7, new BigDecimal(rate.percentage()));
        });
    }

    private void insertOnCallPeriod(ExportOnCallPeriodResponse period) {
        jdbc.update(
                "INSERT INTO on_call_period (id, start_date_time, end_date_time, created_at) VALUES (?, ?, ?, ?)",
                ps -> {
                    ps.setLong(1, period.id());
                    setDateTime(ps, 2, period.startDateTime());
                    setDateTime(ps, 3, period.endDateTime());
                    setDateTime(ps, 4, period.createdAt());
                });
    }

    private void insertHoliday(ExportHolidayResponse holiday) {
        jdbc.update("INSERT INTO holiday (id, on_call_period_id, date, name) VALUES (?, ?, ?, ?)", ps -> {
            ps.setLong(1, holiday.id());
            ps.setLong(2, holiday.onCallPeriodId());
            ps.setObject(3, LocalDate.parse(holiday.date()));
            ps.setString(4, holiday.name());
        });
    }

    private void insertIncident(ExportIncidentResponse incident) {
        jdbc.update("""
                INSERT INTO incident (id, on_call_period_id, name, start_date_time, end_date_time, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, ps -> {
            ps.setLong(1, incident.id());
            ps.setLong(2, incident.onCallPeriodId());
            ps.setString(3, incident.name());
            setDateTime(ps, 4, incident.startDateTime());
            setDateTime(ps, 5, incident.endDateTime());
            setDateTime(ps, 6, incident.createdAt());
        });
    }

    private static void setDateTime(PreparedStatement ps, int index, String value) throws SQLException {
        if (value == null) {
            ps.setNull(index, Types.TIMESTAMP);
            return;
        }
        ps.setObject(index, LocalDateTime.parse(value));
    }

    private static void setTime(PreparedStatement ps, int index, String value) throws SQLException {
        if (value == null) {
            ps.setNull(index, Types.TIME);
            return;
        }
        ps.setObject(index, LocalTime.parse(value));
    }
}
