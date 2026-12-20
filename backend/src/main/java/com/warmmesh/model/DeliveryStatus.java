package com.warmmesh.model;

import java.util.Arrays;
import java.util.List;

/**
 * PENDING, CLAIMED, IN_TRANSIT, AWAITING_VERIFICATION, then DELIVERED, which only the
 * receiving shelter can set, by verifying the handover. REQUIRES_REVIEW pauses a claimed or collected delivery until an
 * administrator decides. SUPERSEDED deliveries were replaced by others in a reallocation.
 */
public enum DeliveryStatus {
    PENDING,
    CLAIMED,
    IN_TRANSIT,
    AWAITING_VERIFICATION,
    REQUIRES_REVIEW,
    DELIVERED,
    CANCELLED,
    SUPERSEDED;

    /** Whether anything can still happen to the delivery. */
    public boolean isOpen() {
        return this != DELIVERED && this != CANCELLED && this != SUPERSEDED;
    }

    public static List<DeliveryStatus> open() {
        return Arrays.stream(values()).filter(DeliveryStatus::isOpen).toList();
    }
}
