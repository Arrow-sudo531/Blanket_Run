package com.warmmesh.dto;

/** @param version the version of the record that the caller last read */
public record VersionedRequest(Long version) {
}
