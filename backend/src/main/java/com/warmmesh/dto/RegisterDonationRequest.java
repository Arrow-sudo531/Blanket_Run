package com.warmmesh.dto;

import com.warmmesh.model.DonationCondition;
import com.warmmesh.model.ItemType;

public record RegisterDonationRequest(
        String centreId,
        ItemType itemType,
        Integer quantity,
        DonationCondition condition,
        String donorName,
        String receivedAt,
        String notes) {
}
