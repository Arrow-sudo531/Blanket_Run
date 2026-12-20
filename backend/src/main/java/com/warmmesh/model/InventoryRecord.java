package com.warmmesh.model;

/** Stock counters for one item type at one centre. */
public record InventoryRecord(
        String centreId,
        ItemType itemType,
        String organizationId,
        long totalReceived,
        long available,
        long reserved,
        long inTransit,
        long delivered,
        long netAdjustments,
        long version,
        String updatedAt) {

    /** {@code totalReceived + netAdjustments = available + reserved + inTransit + delivered}. */
    public boolean isConsistent() {
        return available >= 0 && reserved >= 0 && inTransit >= 0 && delivered >= 0
                && totalReceived + netAdjustments == available + reserved + inTransit + delivered;
    }
}
