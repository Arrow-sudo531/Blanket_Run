package com.warmmesh.dto;

import java.util.List;

public record CentreInventoryResponse(CentreResponse centre, List<InventoryItemResponse> items) {
}
