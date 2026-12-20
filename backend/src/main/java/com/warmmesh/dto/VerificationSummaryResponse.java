package com.warmmesh.dto;

import com.warmmesh.model.ItemType;

import java.util.List;

/** @param verifiedItems items that shelters have confirmed, by type */
public record VerificationSummaryResponse(
        long awaitingVerification,
        long verifiedDeliveries,
        long reportedDiscrepancies,
        long openDiscrepancies,
        List<ItemQuantity> verifiedItems,
        String generatedAt) {

    public record ItemQuantity(ItemType itemType, long quantity) {
    }
}
