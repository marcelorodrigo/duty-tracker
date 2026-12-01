package com.github.marcelorodrigo.dutytracker.usecase.response.exportdata;

import java.util.List;

public record ExportProfileResponse(
        Long id,
        List<String> workingDays,
        String workStartTime,
        String workEndTime,
        String hourlyRate,
        String standbyWeekdaySaturdayPercentage,
        String standbyWeekdaySundayHolidayPercentage,
        String calendarFeedUrl,
        String createdAt) {}
