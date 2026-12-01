package com.github.marcelorodrigo.dutytracker.usecase.response.exportdata;

public record ExportIncidentResponse(
        Long id, Long onCallPeriodId, String name, String startDateTime, String endDateTime, String createdAt) {}
