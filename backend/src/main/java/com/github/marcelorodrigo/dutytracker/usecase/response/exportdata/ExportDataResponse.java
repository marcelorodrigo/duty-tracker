package com.github.marcelorodrigo.dutytracker.usecase.response.exportdata;

import java.util.List;

/**
 * Whole application state in one versioned document.
 *
 * <p>Every temporal and decimal value is a pre-formatted string: the wire format must stay stable
 * across releases and must not depend on Jackson configuration, and a decimal sent as a JSON number
 * would lose its scale before an importer reads it.
 */
public record ExportDataResponse(
        int formatVersion,
        String exportedAt,
        ExportProfileResponse profile,
        List<ExportCompensationRateResponse> compensationRates,
        List<ExportOnCallPeriodResponse> onCallPeriods,
        List<ExportHolidayResponse> holidays,
        List<ExportIncidentResponse> incidents) {

    /** Version of the envelope shape. Importers must reject versions they do not know. */
    public static final int FORMAT_VERSION = 1;
}
