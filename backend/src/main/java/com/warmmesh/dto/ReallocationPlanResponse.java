package com.warmmesh.dto;

import com.warmmesh.model.ItemType;
import com.warmmesh.model.ReallocationPlan;
import com.warmmesh.model.Shelter;

import java.util.List;
import java.util.Map;

public record ReallocationPlanResponse(
        String planId,
        String deliveryId,
        long originalDeliveryVersion,
        Destination original,
        List<Destination> destinations,
        ItemType itemType,
        long quantity,
        String reason,
        ReallocationPlan.Status status,
        String proposedByName,
        String createdAt,
        String acceptedAt,
        String appliedAt,
        String closedAt,
        String declineReason,
        long version) {

    /** @param deliveryId the delivery for this part; null until the plan is applied */
    public record Destination(String shelterId, String shelterName, String address, double latitude,
                              double longitude, String requestId, long quantity, String deliveryId) {

        private static Destination of(Shelter s, String requestId, long quantity, String deliveryId) {
            return new Destination(s.shelterId(), s.name(), DeliveryResponse.addressOf(s), s.latitude(),
                    s.longitude(), requestId, quantity, deliveryId);
        }
    }

    public static ReallocationPlanResponse of(ReallocationPlan p, Map<String, Shelter> shelters) {
        boolean applied = p.status() == ReallocationPlan.Status.APPLIED;
        return new ReallocationPlanResponse(p.planId(), p.deliveryId(), p.originalDeliveryVersion(),
                Destination.of(shelters.get(p.originalShelterId()), p.originalRequestId(), p.quantity(),
                        p.deliveryId()),
                p.destinations().stream().map(d -> Destination.of(shelters.get(d.shelterId()), d.requestId(),
                        d.quantity(), applied ? d.deliveryId() : null)).toList(),
                p.itemType(), p.quantity(), p.reason(), p.status(), p.proposedByName(), p.createdAt(),
                p.acceptedAt(), p.appliedAt(), p.closedAt(), p.declineReason(), p.version());
    }
}
