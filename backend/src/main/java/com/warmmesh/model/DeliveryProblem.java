package com.warmmesh.model;

/** Why an unclaimed order could not be claimed right now. Worked out from current records, never stored. */
public enum DeliveryProblem {
    CENTRE_INACTIVE("The collection centre is inactive."),
    SHELTER_INACTIVE("The shelter is inactive."),
    REQUEST_CLOSED("The supply request is closed."),
    EXCEEDS_DEMAND("The shelter no longer needs this many."),
    INSUFFICIENT_STOCK("The collection centre does not have this many available.");

    private final String message;

    DeliveryProblem(String message) {
        this.message = message;
    }

    public String message() {
        return message;
    }
}
