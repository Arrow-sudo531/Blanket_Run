package com.warmmesh.dto;

import com.warmmesh.model.DisruptionType;

/**
 * @param type                  may be left out, and then nothing but the reason is recorded
 * @param latitude              with longitude, where the volunteer is, if they agreed to send it
 * @param estimatedDelayMinutes if known
 */
public record ReportDisruptionRequest(
        String reason,
        DisruptionType type,
        Double latitude,
        Double longitude,
        Integer estimatedDelayMinutes,
        Long version) {
}
