package com.warmmesh.dto;

import com.warmmesh.model.DocumentKind;

import java.util.List;

/** @param version of the application being replaced; 0 for the first one */
public record SubmitApplicationRequest(RegisterShelterRequest shelter, List<Document> documents, Long version) {

    public record Document(String documentId, DocumentKind kind) {
    }
}
