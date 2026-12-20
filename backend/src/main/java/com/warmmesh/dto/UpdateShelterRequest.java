package com.warmmesh.dto;

import com.warmmesh.model.PickupHours;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.ShelterType;

/**
 * Partial update: a null field is left unchanged, and an empty string clears an optional one.
 *
 * @param version the version the client last read; the update is refused if it is out of date
 */
public record UpdateShelterRequest(
        String name,
        ShelterType shelterType,
        String organizationName,
        String description,
        String address,
        String city,
        String state,
        String postalCode,
        Double latitude,
        Double longitude,
        String managerName,
        String managerEmail,
        String contactNumber,
        PickupHours deliveryHours,
        Integer capacity,
        ShelterStatus status,
        Long version) {
}
