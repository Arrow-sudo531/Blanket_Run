package com.warmmesh.dto;

import com.warmmesh.model.VolunteerAvailability;

/** What volunteers may change themselves. Approval, vehicle and capacity are for administrators. */
public record UpdateOwnVolunteerRequest(
        String contactNumber,
        String serviceArea,
        VolunteerAvailability availability,
        Long version) {
}
