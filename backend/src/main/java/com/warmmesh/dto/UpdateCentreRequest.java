package com.warmmesh.dto;

import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.PickupHours;

/**
 * Partial update: a null field is left unchanged.
 *
 * @param version the version the client last read; the update is refused if it is out of date
 */
public record UpdateCentreRequest(
        String name,
        String address,
        Double latitude,
        Double longitude,
        String coordinatorName,
        String contactNumber,
        PickupHours pickupHours,
        CentreStatus status,
        Long version) {
}
