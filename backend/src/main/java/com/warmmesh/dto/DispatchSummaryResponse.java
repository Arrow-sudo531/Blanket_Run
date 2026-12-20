package com.warmmesh.dto;

import com.warmmesh.model.DeliveryStatus;

import java.util.List;

/**
 * @param blockedOrders       pending orders that cannot be claimed at the moment
 * @param reservedQuantity    items held at centres for claimed deliveries
 * @param inTransitQuantity   items that were collected and are not verified yet
 * @param availableVolunteers approved, available and without a delivery
 */
public record DispatchSummaryResponse(
        long totalOrders,
        List<StatusCount> byStatus,
        long blockedOrders,
        long reservedQuantity,
        long inTransitQuantity,
        long registeredVolunteers,
        long approvedVolunteers,
        long availableVolunteers,
        String generatedAt) {

    public record StatusCount(DeliveryStatus status, long deliveries) {
    }
}
