package com.warmmesh.model;

import java.util.List;

/**
 * A proposal to take supplies that are already in transit to one or more other requests. Nothing moves
 * until the volunteer who has them accepts.
 *
 * @param originalDeliveryVersion the delivery must still have this version when the plan is accepted
 * @param closedAt                when the plan was applied, declined or withdrawn
 * @param declineReason           what the volunteer said when they declined
 */
public record ReallocationPlan(
        String planId,
        String organizationId,
        String deliveryId,
        long originalDeliveryVersion,
        String originalShelterId,
        String originalRequestId,
        ItemType itemType,
        long quantity,
        List<Destination> destinations,
        String reason,
        Status status,
        String proposedBy,
        String proposedByName,
        String createdAt,
        String acceptedAt,
        String appliedAt,
        String closedAt,
        String declineReason,
        long version) {

    /** @param deliveryId the delivery that accepting the plan creates for this part */
    public record Destination(String shelterId, String requestId, long quantity, String deliveryId) {
    }

    public enum Status {
        PROPOSED,
        APPLIED,
        DECLINED,
        WITHDRAWN
    }
}
