package com.warmmesh.dto;

/**
 * @param verificationCode what the QR code holds; this is the only time it is shown
 * @param validForSeconds  for a countdown that does not depend on the clock of the phone
 */
public record VerificationCodeResponse(String deliveryId, String verificationCode, String expiresAt,
                                       long validForSeconds) {
}
