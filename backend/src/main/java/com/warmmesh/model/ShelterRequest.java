package com.warmmesh.model;

/**
 * A shelter's demand for one item type, in addition to what it already has.
 *
 * @param requestBatchId shared by requests that were submitted together
 * @param requiredBy     UTC time in the stored format, or null when there is no deadline
 */
public record ShelterRequest(
        String requestId,
        String requestBatchId,
        String organizationId,
        String shelterId,
        ItemType itemType,
        long requestedQuantity,
        long openQuantity,
        long committedQuantity,
        long fulfilledQuantity,
        UrgencyLevel urgency,
        String requiredBy,
        String reason,
        String notes,
        RequestStatus status,
        String createdBy,
        String createdByName,
        String updatedBy,
        String updatedByName,
        String createdAt,
        String updatedAt,
        long version) {

    /**
     * Moves outstanding demand to committed when a delivery is claimed, or back when {@code change} is
     * negative. Who last edited the request stays the same.
     */
    public ShelterRequest commit(long change, String now) {
        long committed = committedQuantity + change;
        return new ShelterRequest(requestId, requestBatchId, organizationId, shelterId, itemType, requestedQuantity,
                openQuantity - change, committed, fulfilledQuantity, urgency, requiredBy, reason, notes,
                RequestStatus.of(requestedQuantity, committed, fulfilledQuantity), createdBy, createdByName,
                updatedBy, updatedByName, createdAt, now, version + 1);
    }

    /** A delivery was verified: committed demand is met. What is still outstanding stays outstanding. */
    public ShelterRequest fulfil(long quantity, String now) {
        long committed = committedQuantity - quantity;
        long fulfilled = fulfilledQuantity + quantity;
        return new ShelterRequest(requestId, requestBatchId, organizationId, shelterId, itemType, requestedQuantity,
                openQuantity, committed, fulfilled, urgency, requiredBy, reason, notes,
                RequestStatus.of(requestedQuantity, committed, fulfilled), createdBy, createdByName,
                updatedBy, updatedByName, createdAt, now, version + 1);
    }

    /** {@code requestedQuantity = openQuantity + committedQuantity + fulfilledQuantity}. */
    public boolean isConsistent() {
        return openQuantity >= 0 && committedQuantity >= 0 && fulfilledQuantity >= 0
                && requestedQuantity == openQuantity + committedQuantity + fulfilledQuantity;
    }
}
