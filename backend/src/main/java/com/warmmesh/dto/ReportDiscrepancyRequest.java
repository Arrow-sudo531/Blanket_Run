package com.warmmesh.dto;

import com.warmmesh.model.Discrepancy;

/**
 * @param reportedQuantity usable items that were counted
 * @param condition        the state of the supplies, if it matters
 */
public record ReportDiscrepancyRequest(
        String verificationCode,
        Long expectedDeliveryVersion,
        Integer reportedQuantity,
        Discrepancy.Reason reason,
        String condition,
        Discrepancy.Custody custody,
        String notes) {
}
