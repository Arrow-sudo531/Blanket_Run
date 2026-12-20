package com.warmmesh.dto;

/** @param neededQuantity the total the shelter still needs, which is below what is already committed */
public record ReportLowerNeedRequest(Integer neededQuantity, String reason, Long version) {
}
