package com.warmmesh.dto;

import com.warmmesh.model.Discrepancy;

/** @param resolution RECOUNT or QUANTITY_CORRECTED; the others follow from a return or a reallocation */
public record ResolveDiscrepancyRequest(Discrepancy.Resolution resolution, String details, Long version) {
}
