package com.github.marcelorodrigo.dutytracker.usecase.response.exportdata;

public record ExportHolidayResponse(Long id, Long onCallPeriodId, String date, String name) {}
