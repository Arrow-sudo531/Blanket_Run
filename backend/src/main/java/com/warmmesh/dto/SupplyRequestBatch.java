package com.warmmesh.dto;

import java.util.List;

public record SupplyRequestBatch(String requestBatchId, List<SupplyRequestResponse> items) {
}
