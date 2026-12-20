package com.warmmesh.model;

/**
 * A shelter counted something else than the delivery says. The delivery waits under review, and its
 * supplies stay in transit, until an administrator has resolved this.
 *
 * @param reportedQuantity usable items the shelter counted
 * @param custody          who has the supplies in the meantime
 */
public record Discrepancy(
        String discrepancyId,
        String organizationId,
        String deliveryId,
        String shelterId,
        String shelterName,
        String centreName,
        String volunteerId,
        String volunteerName,
        ItemType itemType,
        long expectedQuantity,
        long reportedQuantity,
        Reason reason,
        String condition,
        Custody custody,
        String notes,
        Status status,
        String reportedBy,
        String reportedByName,
        String createdAt,
        Resolution resolution,
        String resolutionDetails,
        String resolvedBy,
        String resolvedByName,
        String resolvedAt,
        long version) {

    public enum Reason {
        MISSING,
        DAMAGED,
        INCORRECT_ITEM,
        PARTIAL_DELIVERY,
        UNEXPECTED_ADDITIONAL,
        COUNTING,
        OTHER;

        /** Whether the report makes sense although the number is as expected. */
        public boolean allowsExpectedQuantity() {
            return this == INCORRECT_ITEM || this == OTHER;
        }
    }

    public enum Custody {
        AT_SHELTER,
        WITH_VOLUNTEER,
        SPLIT,
        UNKNOWN
    }

    public enum Status {
        OPEN,
        RESOLVED
    }

    /** RETURNED and REASSIGNED follow from the steps that do it, and cannot be chosen. */
    public enum Resolution {
        RECOUNT,
        QUANTITY_CORRECTED,
        RETURNED,
        REASSIGNED
    }

    public Discrepancy resolved(Resolution how, String details, UserProfile by, String now) {
        return new Discrepancy(discrepancyId, organizationId, deliveryId, shelterId, shelterName, centreName,
                volunteerId, volunteerName, itemType, expectedQuantity, reportedQuantity, reason, condition, custody,
                notes, Status.RESOLVED, reportedBy, reportedByName, createdAt, how, details, by.userId(), by.name(),
                now, version + 1);
    }
}
