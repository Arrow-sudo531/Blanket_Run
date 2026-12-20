package com.warmmesh.dto;

/** @param shelterId the shelter to link, or an empty string to remove the link */
public record LinkManagerRequest(String shelterId) {
}
