package com.warmmesh.dto;

/**
 * @param open      whether volunteers can apply at the moment
 * @param volunteer what they applied with, and the decision; null before they apply
 */
public record VolunteerApplicantResponse(String name, String email, boolean open, VolunteerResponse volunteer) {
}
