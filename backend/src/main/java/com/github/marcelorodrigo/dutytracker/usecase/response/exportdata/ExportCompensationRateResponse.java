package com.github.marcelorodrigo.dutytracker.usecase.response.exportdata;

import com.github.marcelorodrigo.dutytracker.domain.OvertimeDayType;
import com.github.marcelorodrigo.dutytracker.domain.RateCategory;

public record ExportCompensationRateResponse(
        Long id,
        RateCategory rateCategory,
        OvertimeDayType overtimeDayType,
        String label,
        String timeFrom,
        String timeTo,
        String percentage) {}
