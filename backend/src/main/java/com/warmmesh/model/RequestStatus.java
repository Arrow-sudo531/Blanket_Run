package com.warmmesh.model;

/** Claimed deliveries commit demand, and verified deliveries fulfil it. */
public enum RequestStatus {
    OPEN,
    PARTIALLY_COMMITTED,
    FULLY_COMMITTED,
    PARTIALLY_FULFILLED,
    FULFILLED,
    CANCELLED;

    /** Active requests count as demand and can still be changed. */
    public boolean isActive() {
        return this != FULFILLED && this != CANCELLED;
    }

    /** The status that follows from the quantities of a request that has not been cancelled. */
    public static RequestStatus of(long requested, long committed, long fulfilled) {
        if (fulfilled == requested) {
            return FULFILLED;
        }
        if (fulfilled > 0) {
            return PARTIALLY_FULFILLED;
        }
        if (committed == requested) {
            return FULLY_COMMITTED;
        }
        return committed > 0 ? PARTIALLY_COMMITTED : OPEN;
    }
}
