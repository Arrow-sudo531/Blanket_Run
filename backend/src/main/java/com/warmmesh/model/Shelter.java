package com.warmmesh.model;

/** @param expectedOccupancy null when no estimate has been given */
public record Shelter(
        String shelterId,
        String organizationId,
        String name,
        ShelterType shelterType,
        String organizationName,
        String description,
        String address,
        String city,
        String state,
        String postalCode,
        double latitude,
        double longitude,
        String managerName,
        String managerEmail,
        String contactNumber,
        PickupHours deliveryHours,
        long capacity,
        long currentOccupancy,
        Long expectedOccupancy,
        String occupancyUpdatedAt,
        ShelterStatus status,
        long version,
        String createdAt,
        String updatedAt) {
}
