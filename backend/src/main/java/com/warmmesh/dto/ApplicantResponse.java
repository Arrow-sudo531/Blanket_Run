package com.warmmesh.dto;

/**
 * What a signed-in person without access can see.
 *
 * @param open        whether applications are accepted at the moment
 * @param application null before the first one
 */
public record ApplicantResponse(String name, String email, boolean open, ShelterApplicationResponse application) {
}
