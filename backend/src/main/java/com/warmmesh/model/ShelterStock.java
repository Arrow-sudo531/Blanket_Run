package com.warmmesh.model;

/**
 * What a shelter last reported having on site, plus the deliveries it verified since. This is separate from {@link InventoryRecord}, which
 * counts donations held at collection centres.
 */
public record ShelterStock(
        String shelterId,
        ItemType itemType,
        String organizationId,
        long usableQuantity,
        String reportedBy,
        String reportedByName,
        String reportedAt,
        long version) {
}
