package io.github.cskwork.finlab.plan.web.validation;

import java.time.Instant;

/** Request bodies whose optional end date must not precede the start date. */
public interface PlanDates {
    Instant startDate();
    Instant endDate();
}
