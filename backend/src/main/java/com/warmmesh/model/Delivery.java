package com.warmmesh.model;

import java.util.function.Consumer;

/**
 * Supplies that go from one centre to one shelter, for one of its requests. A pending delivery is an
 * offer to volunteers and reserves nothing.
 *
 * @param volunteerId      kept after the delivery is closed, as a record of who had it
 * @param requiredCapacity the number of items a volunteer must be able to carry; at least the quantity
 * @param pickedUpAt       set once the supplies have left the centre, whatever the status
 * @param completedAt      for verified deliveries only
 * @param closedAt         when it was cancelled, returned or superseded
 * @param openPlanId       a reallocation that waits for the volunteer's answer
 * @param receivedQuantity for verified deliveries only, like {@code verifiedBy}
 * @param openDiscrepancyId a shelter's report that an administrator still has to resolve
 * @param parentDeliveryId the delivery this one replaces
 */
public record Delivery(
        String deliveryId,
        String organizationId,
        String centreId,
        String shelterId,
        String requestId,
        String volunteerId,
        ItemType itemType,
        long quantity,
        long requiredCapacity,
        UrgencyLevel priority,
        String requiredBy,
        String pickupInstructions,
        String deliveryInstructions,
        String notes,
        DeliveryStatus status,
        DeliveryIssue issue,
        String openPlanId,
        String parentDeliveryId,
        String createdBy,
        String createdByName,
        String createdAt,
        String claimedAt,
        String pickedUpAt,
        String pickedUpByName,
        String arrivedAt,
        String completedAt,
        String closedAt,
        String closeReason,
        Long receivedQuantity,
        String verifiedBy,
        String verifiedByName,
        String openDiscrepancyId,
        String updatedAt,
        long version) {

    /** Whether the supplies have left the centre, so that they count as in transit and not as reserved. */
    public boolean collected() {
        return pickedUpAt != null;
    }

    /** The next version of this delivery, with some fields changed. */
    public Delivery with(String now, Consumer<Draft> change) {
        Draft d = new Draft(this);
        change.accept(d);
        return new Delivery(deliveryId, organizationId, centreId, shelterId, requestId, d.volunteerId, itemType,
                d.quantity, d.requiredCapacity, d.priority, d.requiredBy, d.pickupInstructions,
                d.deliveryInstructions, d.notes, d.status, d.issue, d.openPlanId, parentDeliveryId, createdBy,
                createdByName, createdAt, d.claimedAt, d.pickedUpAt, d.pickedUpByName, d.arrivedAt,
                d.completedAt, d.closedAt, d.closeReason, d.receivedQuantity, d.verifiedBy, d.verifiedByName,
                d.openDiscrepancyId, now, version + 1);
    }

    /** The fields that may change. Places, request and item are fixed for the life of a delivery. */
    public static final class Draft {
        public String volunteerId;
        public long quantity;
        public long requiredCapacity;
        public UrgencyLevel priority;
        public String requiredBy;
        public String pickupInstructions;
        public String deliveryInstructions;
        public String notes;
        public DeliveryStatus status;
        public DeliveryIssue issue;
        public String openPlanId;
        public String claimedAt;
        public String pickedUpAt;
        public String pickedUpByName;
        public String arrivedAt;
        public String closedAt;
        public String closeReason;
        public String completedAt;
        public Long receivedQuantity;
        public String verifiedBy;
        public String verifiedByName;
        public String openDiscrepancyId;

        private Draft(Delivery d) {
            volunteerId = d.volunteerId;
            quantity = d.quantity;
            requiredCapacity = d.requiredCapacity;
            priority = d.priority;
            requiredBy = d.requiredBy;
            pickupInstructions = d.pickupInstructions;
            deliveryInstructions = d.deliveryInstructions;
            notes = d.notes;
            status = d.status;
            issue = d.issue;
            openPlanId = d.openPlanId;
            claimedAt = d.claimedAt;
            pickedUpAt = d.pickedUpAt;
            pickedUpByName = d.pickedUpByName;
            arrivedAt = d.arrivedAt;
            closedAt = d.closedAt;
            closeReason = d.closeReason;
            completedAt = d.completedAt;
            receivedQuantity = d.receivedQuantity;
            verifiedBy = d.verifiedBy;
            verifiedByName = d.verifiedByName;
            openDiscrepancyId = d.openDiscrepancyId;
        }
    }
}
