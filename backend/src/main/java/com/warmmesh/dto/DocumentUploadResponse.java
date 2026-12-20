package com.warmmesh.dto;

/** @param uploadUrl accepts one PUT of the announced type and size, for a few minutes */
public record DocumentUploadResponse(String documentId, String uploadUrl) {
}
