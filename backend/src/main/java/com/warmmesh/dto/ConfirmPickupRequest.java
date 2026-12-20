package com.warmmesh.dto;

/** @param quantityCollected what was physically counted; a different number than expected opens a review */
public record ConfirmPickupRequest(Integer quantityCollected, Long version) {
}
