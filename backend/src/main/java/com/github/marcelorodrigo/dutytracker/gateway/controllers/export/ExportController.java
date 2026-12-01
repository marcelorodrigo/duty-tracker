package com.github.marcelorodrigo.dutytracker.gateway.controllers.export;

import com.github.marcelorodrigo.dutytracker.gateway.api.ExportApi;
import com.github.marcelorodrigo.dutytracker.usecase.exportdata.ExportDataUseCase;
import com.github.marcelorodrigo.dutytracker.usecase.request.exportdata.ExportDataRequest;
import com.github.marcelorodrigo.dutytracker.usecase.response.exportdata.ExportDataResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@Slf4j
public class ExportController implements ExportApi {
    private final ExportDataUseCase exportData;

    @Override
    public ResponseEntity<ExportDataResponse> exportData() {
        var response = exportData.execute(new ExportDataRequest());
        log.atInfo()
                .addKeyValue("formatVersion", response.formatVersion())
                .addKeyValue("onCallPeriods", response.onCallPeriods().size())
                .addKeyValue("incidents", response.incidents().size())
                .log("Application state exported");
        return ResponseEntity.ok(response);
    }
}
