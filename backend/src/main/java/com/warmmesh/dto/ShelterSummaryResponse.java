package com.warmmesh.dto;

import java.util.List;

/** Everything except {@code totalShelters} covers active shelters only. */
public record ShelterSummaryResponse(
        long totalShelters,
        long activeShelters,
        long reportedOccupants,
        long capacity,
        long activeRequests,
        long criticalRequests,
        long outstandingQuantity,
        List<CategoryDemand> byCategory,
        String generatedAt) {
}
