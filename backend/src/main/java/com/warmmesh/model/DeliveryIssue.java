package com.warmmesh.model;

/**
 * Why a delivery is under review.
 *
 * @param quantity   the number counted at pickup or on arrival, or the number the shelter still needs; or null
 * @param disruption more about a problem on the way; null for other kinds, and when no type was given
 */
public record DeliveryIssue(Kind kind, String details, Long quantity, String raisedByName, String raisedAt,
                            Disruption disruption) {

    public DeliveryIssue(Kind kind, String details, Long quantity, String raisedByName, String raisedAt) {
        this(kind, details, quantity, raisedByName, raisedAt, null);
    }

    public enum Kind {
        PICKUP_DISCREPANCY,
        DISRUPTION,
        DEMAND_CHANGE,
        REALLOCATION,
        RECEIPT_DISCREPANCY
    }

    /** @param latitude where the volunteer was, only if they chose to send it; both or neither are set */
    public record Disruption(DisruptionType type, Double latitude, Double longitude, Integer estimatedDelayMinutes) {
    }
}
