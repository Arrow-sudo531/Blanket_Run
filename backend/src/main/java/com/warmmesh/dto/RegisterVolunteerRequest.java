package com.warmmesh.dto;

import com.warmmesh.model.VehicleType;
import com.warmmesh.model.VolunteerApproval;

/**
 * @param email          of a sign-in account that exists already
 * @param approvalStatus PENDING when left out
 */
public record RegisterVolunteerRequest(
        String email,
        String contactNumber,
        VehicleType vehicleType,
        Integer carryingCapacity,
        String serviceArea,
        VolunteerApproval approvalStatus) {
}
