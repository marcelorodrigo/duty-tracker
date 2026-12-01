package com.github.marcelorodrigo.dutytracker.usecase.validator.exportdata;

import com.github.marcelorodrigo.dutytracker.usecase.request.exportdata.ExportDataRequest;
import com.github.marcelorodrigo.dutytracker.usecase.validator.RequestValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ExportDataValidator implements RequestValidator<ExportDataRequest> {

    @Override
    public void validate(ExportDataRequest request) {
        // No validation needed for an empty request
    }
}
