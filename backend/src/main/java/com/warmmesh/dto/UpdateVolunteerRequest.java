package com.warmmesh.dto;

import com.warmmesh.model.VehicleType;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;

/** Partial update by an administrator: a null field is left unchanged. */
public record UpdateVolunteerRequest(
        String contactNumber,
        VehicleType vehicleType,
        Integer carryingCapacity,
        String serviceArea,
        VolunteerAvailability availability,
        VolunteerApproval approvalStatus,
        Long version) {
}
