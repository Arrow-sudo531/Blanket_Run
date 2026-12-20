package com.warmmesh.dto;

import com.warmmesh.model.PickupHours;

public record CreateCentreRequest(
        String name,
        String address,
        Double latitude,
        Double longitude,
        String coordinatorName,
        String contactNumber,
        PickupHours pickupHours) {
}
