package com.warmmesh.dto;

/** @param expectedDeliveryVersion the version that validating the code returned */
public record ConfirmReceiptRequest(String verificationCode, Integer receivedQuantity, Long expectedDeliveryVersion) {
}
