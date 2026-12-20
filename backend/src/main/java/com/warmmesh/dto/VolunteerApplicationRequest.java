package com.warmmesh.dto;

import com.warmmesh.model.VehicleType;

/** @param version 0 for a first application, otherwise the version that was last read */
public record VolunteerApplicationRequest(
        String contactNumber,
        VehicleType vehicleType,
        Integer carryingCapacity,
        String serviceArea,
        Long version) {
}
