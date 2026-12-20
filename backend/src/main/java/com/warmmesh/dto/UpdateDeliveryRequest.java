package com.warmmesh.dto;

import com.warmmesh.model.UrgencyLevel;

/** Partial update: a null field is left unchanged, and an empty string clears an optional one. */
public record UpdateDeliveryRequest(
        Integer quantity,
        Integer requiredCapacity,
        UrgencyLevel priority,
        String requiredBy,
        String pickupInstructions,
        String deliveryInstructions,
        String notes,
        Long version) {
}
