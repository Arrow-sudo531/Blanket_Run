package com.warmmesh.dto;

import com.warmmesh.model.ItemType;

import java.util.List;

public record DemandOverviewResponse(List<Item> items, String generatedAt) {

    /**
     * @param availableStock            available at active collection centres
     * @param outstandingDemand         open quantity of active requests from active shelters
     * @param stockAtInactiveCentres    available but not counted, because the centre is inactive
     * @param demandAtInactiveShelters  open but not counted, because the shelter is inactive
     * @param onSiteAtShelters          already at active shelters; never part of the available stock
     */
    public record Item(
            ItemType itemType,
            long availableStock,
            long outstandingDemand,
            long supplyGap,
            long surplus,
            long activeRequests,
            long stockAtInactiveCentres,
            long demandAtInactiveShelters,
            long onSiteAtShelters) {
    }
}
