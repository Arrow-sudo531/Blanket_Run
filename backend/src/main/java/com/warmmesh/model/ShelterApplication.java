package com.warmmesh.model;

import com.warmmesh.dto.RegisterShelterRequest;

import java.util.List;

/**
 * A request to open a shelter account. Each account has at most one, so its ID is the user ID.
 *
 * @param shelter       the details as entered; the shelter itself is created on approval
 * @param reason        why it was rejected; otherwise null
 * @param decidedAt     null until an administrator has decided
 * @param shelterId     the shelter created on approval; otherwise null
 */
public record ShelterApplication(
        String userId,
        String organizationId,
        String applicantName,
        String applicantEmail,
        RegisterShelterRequest shelter,
        List<Document> documents,
        ApplicationStatus status,
        String reason,
        String submittedAt,
        String decidedAt,
        String decidedByName,
        String shelterId,
        long version) {

    /** @param contentType as checked when the file was stored */
    public record Document(String documentId, DocumentKind kind, String contentType) {
    }
}
