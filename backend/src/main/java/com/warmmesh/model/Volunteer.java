package com.warmmesh.model;

import java.util.List;

/**
 * @param carryingCapacity  the most items the volunteer can carry at once
 * @param activeDeliveryIds empty, or one delivery; several only after that delivery was split
 */
public record Volunteer(
        String volunteerId,
        String organizationId,
        String userId,
        String name,
        String email,
        String contactNumber,
        VehicleType vehicleType,
        long carryingCapacity,
        String serviceArea,
        VolunteerAvailability availability,
        VolunteerApproval approvalStatus,
        List<String> activeDeliveryIds,
        String createdAt,
        String updatedAt,
        long version) {

    public Volunteer withDeliveries(List<String> deliveryIds, String now) {
        return new Volunteer(volunteerId, organizationId, userId, name, email, contactNumber, vehicleType,
                carryingCapacity, serviceArea, availability, approvalStatus, deliveryIds, createdAt, now,
                version + 1);
    }

    public Volunteer without(String deliveryId, String now) {
        return withDeliveries(activeDeliveryIds.stream().filter(id -> !id.equals(deliveryId)).toList(), now);
    }
}
