package com.github.marcelorodrigo.dutytracker.gateway.oncall;

import com.github.marcelorodrigo.dutytracker.domain.OnCallPeriod;
import com.github.marcelorodrigo.dutytracker.usecase.request.PaginationRequest;
import com.github.marcelorodrigo.dutytracker.usecase.response.PageResult;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface OnCallPeriodGateway {
    OnCallPeriod save(OnCallPeriod period);

    Optional<OnCallPeriod> findById(Long id);

    PageResult<OnCallPeriod> findAll(PaginationRequest pagination);

    /** Every row, ordered by id, for whole-state reads such as the export. */
    List<OnCallPeriod> findAll();

    void deleteById(Long id);

    boolean existsOverlapping(LocalDateTime start, LocalDateTime end, Long excludeId);
}
