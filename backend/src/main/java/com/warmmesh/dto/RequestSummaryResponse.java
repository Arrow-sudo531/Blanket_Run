package com.warmmesh.dto;

import com.warmmesh.model.RequestStatus;
import com.warmmesh.model.UrgencyLevel;

import java.util.List;

/** Covers the same requests that the caller can list. Only active ones count as outstanding. */
public record RequestSummaryResponse(
        long activeRequests,
        long outstandingQuantity,
        List<StatusCount> byStatus,
        List<UrgencyCount> activeByUrgency,
        List<CategoryDemand> byCategory,
        String generatedAt) {

    public record StatusCount(RequestStatus status, long requests) {
    }

    public record UrgencyCount(UrgencyLevel urgency, long requests) {
    }
}
