package com.warmmesh.dto;

/** A step that has to be explained, such as a cancellation or a problem on the way. */
public record ReasonRequest(String reason, Long version) {
}
