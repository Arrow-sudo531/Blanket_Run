package com.warmmesh.model;

public record Centre(
        String centreId,
        String organizationId,
        String name,
        String address,
        double latitude,
        double longitude,
        String coordinatorName,
        String contactNumber,
        PickupHours pickupHours,
        CentreStatus status,
        long version,
        String createdAt,
        String updatedAt) {
}
