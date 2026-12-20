package com.warmmesh.dto;

import com.warmmesh.model.ApplicationStatus;
import com.warmmesh.model.DocumentKind;
import com.warmmesh.model.ShelterApplication;

import java.util.List;
import java.util.function.Function;

public record ShelterApplicationResponse(
        String applicantId,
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

    /** @param url shows the file for a few minutes; null in lists */
    public record Document(String documentId, DocumentKind kind, String contentType, String url) {
    }

    public static ShelterApplicationResponse of(
            ShelterApplication a, Function<ShelterApplication.Document, String> urlOf) {
        return new ShelterApplicationResponse(a.userId(), a.applicantName(), a.applicantEmail(), a.shelter(),
                a.documents().stream().map(d -> new Document(
                        d.documentId(), d.kind(), d.contentType(), urlOf.apply(d))).toList(),
                a.status(), a.reason(), a.submittedAt(), a.decidedAt(), a.decidedByName(), a.shelterId(),
                a.version());
    }
}
