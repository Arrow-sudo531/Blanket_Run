package com.warmmesh.model;

/**
 * Proof of a handover, written once and never changed. Names are kept as they were at that moment.
 *
 * @param parentDeliveryId the delivery this one replaced in a reallocation, or null
 */
public record DeliveryReceipt(
        String deliveryId,
        String receiptId,
        String organizationId,
        String centreId,
        String centreName,
        String shelterId,
        String shelterName,
        String volunteerId,
        String volunteerName,
        String requestId,
        String parentDeliveryId,
        ItemType itemType,
        long expectedQuantity,
        long receivedQuantity,
        String pickedUpAt,
        String arrivedAt,
        String verifiedAt,
        String verifiedBy,
        String verifiedByName) {
}
