package com.github.marcelorodrigo.dutytracker.usecase.exportdata;

import com.github.marcelorodrigo.dutytracker.gateway.compensation.CompensationRateGateway;
import com.github.marcelorodrigo.dutytracker.gateway.incident.IncidentGateway;
import com.github.marcelorodrigo.dutytracker.gateway.oncall.HolidayGateway;
import com.github.marcelorodrigo.dutytracker.gateway.oncall.OnCallPeriodGateway;
import com.github.marcelorodrigo.dutytracker.gateway.profile.EngineerProfileGateway;
import com.github.marcelorodrigo.dutytracker.usecase.UseCase;
import com.github.marcelorodrigo.dutytracker.usecase.request.exportdata.ExportDataRequest;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import com.github.marcelorodrigo.dutytracker.usecase.validator.exportdata.ExportDataValidator;
import java.time.Clock;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reads the whole application state in one repeatable-read snapshot, so a row written between two
 * of the five reads cannot produce a document whose relationships do not hold.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ExportDataUseCase implements UseCase<ExportDataRequest, ExportDataResponse> {

    private final EngineerProfileGateway profileGateway;
    private final CompensationRateGateway compensationRateGateway;
    private final OnCallPeriodGateway onCallPeriodGateway;
    private final HolidayGateway holidayGateway;
    private final IncidentGateway incidentGateway;
    private final ExportResponseMapper responseMapper;
    private final ExportDataValidator validator;
    private final Clock clock;

    @Override
    public ExportDataResponse execute(ExportDataRequest request) {
        validator.validate(request);
        return responseMapper.toResponse(
                profileGateway.find().orElse(null),
                compensationRateGateway.findAll(),
                onCallPeriodGateway.findAll(),
                holidayGateway.findAll(),
                incidentGateway.findAll(),
                LocalDateTime.now(clock));
    }
}
