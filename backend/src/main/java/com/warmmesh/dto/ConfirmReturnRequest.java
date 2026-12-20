package com.warmmesh.dto;

/** @param quantityReturned what was counted back in; missing items become a stock adjustment */
public record ConfirmReturnRequest(Integer quantityReturned, String reason, Long version) {
}
