package com.warmmesh.dto;

import com.warmmesh.model.UrgencyLevel;

/**
 * The shelter and the item come from the supply request.
 *
 * @param requiredCapacity the quantity when left out
 * @param priority         the urgency of the supply request when left out
 */
public record CreateDeliveryRequest(
        String centreId,
        String requestId,
        Integer quantity,
        Integer requiredCapacity,
        UrgencyLevel priority,
        String requiredBy,
        String pickupInstructions,
        String deliveryInstructions,
        String notes) {
}
