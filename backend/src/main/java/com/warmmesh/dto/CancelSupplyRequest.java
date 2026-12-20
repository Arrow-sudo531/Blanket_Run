package com.warmmesh.dto;

/** @param reason optional; kept in the audit history */
public record CancelSupplyRequest(String reason, Long version) {
}
