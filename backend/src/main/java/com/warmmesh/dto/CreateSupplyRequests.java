package com.warmmesh.dto;

import com.warmmesh.model.ItemType;
import com.warmmesh.model.UrgencyLevel;

import java.util.List;

/** One submission. Each item becomes a request of its own, and they share a batch ID. */
public record CreateSupplyRequests(
        String shelterId,
        List<Item> items,
        UrgencyLevel urgency,
        String requiredBy,
        String reason,
        String notes) {

    public record Item(ItemType itemType, Integer requestedQuantity) {
    }
}
