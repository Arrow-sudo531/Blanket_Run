package com.warmmesh.model;

import java.util.List;

/**
 * An immutable donation receipt.
 *
 * @param photoKeys          reserved for S3 object keys; always empty until photo upload ships
 * @param requestFingerprint hash of the original request, used to detect a reused idempotency key
 */
public record Donation(
        String donationId,
        String organizationId,
        String centreId,
        ItemType itemType,
        long quantity,
        DonationCondition condition,
        String donorName,
        String notes,
        List<String> photoKeys,
        String receivedAt,
        String recordedBy,
        String recordedByName,
        String createdAt,
        String requestFingerprint) {
}
