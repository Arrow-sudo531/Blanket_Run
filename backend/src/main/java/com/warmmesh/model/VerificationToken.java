package com.warmmesh.model;

/**
 * The current code of a delivery. Asking for a new one replaces the record, so at most one code works.
 *
 * @param tokenHash       SHA-256 of the secret part; the secret itself is never stored
 * @param deliveryVersion the code stops working when the delivery changes in any way
 * @param usedBy          the shelter manager who confirmed receipt with it
 */
public record VerificationToken(
        String deliveryId,
        String generationId,
        String tokenHash,
        String shelterId,
        String volunteerId,
        long deliveryVersion,
        Status status,
        String createdAt,
        String expiresAt,
        String usedAt,
        String usedBy) {

    /** EXPIRED is never stored: an ACTIVE code counts as expired once its time has passed. */
    public enum Status {
        ACTIVE,
        USED,
        EXPIRED,
        REVOKED
    }

    public Status statusAt(String now) {
        return status == Status.ACTIVE && expiresAt.compareTo(now) <= 0 ? Status.EXPIRED : status;
    }
}
