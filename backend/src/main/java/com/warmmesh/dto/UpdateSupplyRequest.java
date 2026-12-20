package com.warmmesh.dto;

import com.warmmesh.model.UrgencyLevel;

/**
 * Partial update: a null field is left unchanged, and an empty string clears {@code requiredBy} or
 * {@code notes}.
 *
 * @param version the version the client last read; the update is refused if it is out of date
 */
public record UpdateSupplyRequest(
        Integer requestedQuantity,
        UrgencyLevel urgency,
        String requiredBy,
        String reason,
        String notes,
        Long version) {
}
