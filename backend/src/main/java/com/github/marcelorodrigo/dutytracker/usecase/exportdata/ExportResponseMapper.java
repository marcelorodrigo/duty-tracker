package com.github.marcelorodrigo.dutytracker.usecase.exportdata;

import static java.util.Comparator.comparingInt;

import com.github.marcelorodrigo.dutytracker.domain.CompensationRate;
import com.github.marcelorodrigo.dutytracker.domain.EngineerProfile;
import com.github.marcelorodrigo.dutytracker.domain.Holiday;
import com.github.marcelorodrigo.dutytracker.domain.Incident;
import com.github.marcelorodrigo.dutytracker.domain.OnCallPeriod;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportCompensationRateResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportHolidayResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportIncidentResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportOnCallPeriodResponse;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportProfileResponse;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;
import org.mapstruct.ReportingPolicy;

/**
 * Renders the application state as the export wire format.
 *
 * <p>Formatting lives here, not in Jackson configuration, because the export document is a frozen
 * contract. Temporal values are ISO-8601 Europe/Amsterdam wall-clock that lose nothing: a value on
 * a whole minute renders as {@code 2026-01-05T14:00}, and one carrying seconds or a fraction of a
 * second renders them too, because {@code createdAt} must survive the round trip unchanged.
 * Decimals render as plain strings that keep the scale stored in the database.
 */
@Mapper(componentModel = "spring", unmappedTargetPolicy = ReportingPolicy.ERROR)
public interface ExportResponseMapper {

    /** Renders values that end on a whole minute exactly as the contract example does. */
    DateTimeFormatter MINUTE_DATE_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

    DateTimeFormatter MINUTE_TIME = DateTimeFormatter.ofPattern("HH:mm");
    /** Renders the sub-minute part only when the stored value has one, so nothing is lost. */
    DateTimeFormatter ISO_DATE_TIME = DateTimeFormatter.ISO_LOCAL_DATE_TIME;

    DateTimeFormatter ISO_TIME = DateTimeFormatter.ISO_LOCAL_TIME;

    @Mapping(target = "workingDays", source = "workingDays", qualifiedByName = "dayNames")
    @Mapping(target = "workStartTime", source = "workStartTime", qualifiedByName = "time")
    @Mapping(target = "workEndTime", source = "workEndTime", qualifiedByName = "time")
    @Mapping(target = "hourlyRate", source = "hourlyRate", qualifiedByName = "decimal")
    @Mapping(
            target = "standbyWeekdaySaturdayPercentage",
            source = "standbyWeekdaySaturdayPercentage",
            qualifiedByName = "decimal")
    @Mapping(
            target = "standbyWeekdaySundayHolidayPercentage",
            source = "standbyWeekdaySundayHolidayPercentage",
            qualifiedByName = "decimal")
    @Mapping(target = "createdAt", source = "createdAt", qualifiedByName = "dateTime")
    ExportProfileResponse toProfileResponse(EngineerProfile profile);

    @Mapping(target = "timeFrom", source = "timeFrom", qualifiedByName = "time")
    @Mapping(target = "timeTo", source = "timeTo", qualifiedByName = "time")
    @Mapping(target = "percentage", source = "percentage", qualifiedByName = "decimal")
    ExportCompensationRateResponse toCompensationRateResponse(CompensationRate rate);

    @Mapping(target = "startDateTime", source = "startDateTime", qualifiedByName = "dateTime")
    @Mapping(target = "endDateTime", source = "endDateTime", qualifiedByName = "dateTime")
    @Mapping(target = "createdAt", source = "createdAt", qualifiedByName = "dateTime")
    ExportOnCallPeriodResponse toOnCallPeriodResponse(OnCallPeriod period);

    @Mapping(target = "date", source = "date", qualifiedByName = "date")
    ExportHolidayResponse toHolidayResponse(Holiday holiday);

    @Mapping(target = "startDateTime", source = "startDateTime", qualifiedByName = "dateTime")
    @Mapping(target = "endDateTime", source = "endDateTime", qualifiedByName = "dateTime")
    @Mapping(target = "createdAt", source = "createdAt", qualifiedByName = "dateTime")
    ExportIncidentResponse toIncidentResponse(Incident incident);

    default ExportDataResponse toResponse(
            EngineerProfile profile,
            List<CompensationRate> compensationRates,
            List<OnCallPeriod> onCallPeriods,
            List<Holiday> holidays,
            List<Incident> incidents,
            LocalDateTime exportedAt) {
        return new ExportDataResponse(
                ExportDataResponse.FORMAT_VERSION,
                toExportedAt(exportedAt),
                profile == null ? null : toProfileResponse(profile),
                compensationRates.stream().map(this::toCompensationRateResponse).toList(),
                onCallPeriods.stream().map(this::toOnCallPeriodResponse).toList(),
                holidays.stream().map(this::toHolidayResponse).toList(),
                incidents.stream().map(this::toIncidentResponse).toList());
    }

    /** Export metadata is deliberately minute-precision: two exports in one minute must match. */
    default String toExportedAt(LocalDateTime exportedAt) {
        return exportedAt == null ? null : MINUTE_DATE_TIME.format(exportedAt);
    }

    @Named("dayNames")
    default List<String> dayNames(Set<DayOfWeek> workingDays) {
        if (workingDays == null) {
            return List.of();
        }
        return workingDays.stream()
                .sorted(comparingInt(DayOfWeek::getValue))
                .map(DayOfWeek::name)
                .toList();
    }

    @Named("dateTime")
    default String dateTime(LocalDateTime value) {
        if (value == null) {
            return null;
        }
        return hasSubMinutePart(value) ? ISO_DATE_TIME.format(value) : MINUTE_DATE_TIME.format(value);
    }

    @Named("date")
    default String date(LocalDate value) {
        return value == null ? null : DateTimeFormatter.ISO_LOCAL_DATE.format(value);
    }

    @Named("time")
    default String time(LocalTime value) {
        if (value == null) {
            return null;
        }
        return hasSubMinutePart(value) ? ISO_TIME.format(value) : MINUTE_TIME.format(value);
    }

    @Named("decimal")
    default String decimal(BigDecimal value) {
        return value == null ? null : value.toPlainString();
    }

    private static boolean hasSubMinutePart(LocalDateTime value) {
        return value.getSecond() != 0 || value.getNano() != 0;
    }

    private static boolean hasSubMinutePart(LocalTime value) {
        return value.getSecond() != 0 || value.getNano() != 0;
    }
}
