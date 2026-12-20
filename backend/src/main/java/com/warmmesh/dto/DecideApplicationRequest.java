package com.warmmesh.dto;

/**
 * @param reason  required for a rejection; the applicant can read it
 * @param version the version the administrator reviewed
 */
public record DecideApplicationRequest(Decision decision, String reason, Long version) {

    public enum Decision {
        APPROVE,
        REJECT
    }
}
