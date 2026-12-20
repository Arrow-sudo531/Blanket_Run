package com.warmmesh.dto;

import com.warmmesh.model.VehicleType;
import com.warmmesh.model.Volunteer;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;

import java.util.List;

public record VolunteerResponse(
        String volunteerId,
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

    public static VolunteerResponse of(Volunteer v) {
        return new VolunteerResponse(v.volunteerId(), v.userId(), v.name(), v.email(), v.contactNumber(),
                v.vehicleType(), v.carryingCapacity(), v.serviceArea(), v.availability(), v.approvalStatus(),
                v.activeDeliveryIds(), v.createdAt(), v.updatedAt(), v.version());
    }
}
