package com.warmmesh.dto;

import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.ItemType;

import java.util.List;

public record InventorySummaryResponse(
        StockTotals totals,
        long activeCentres,
        long totalCentres,
        List<CategoryStock> byCategory,
        List<CentreStock> byCentre,
        String generatedAt) {

    public record CategoryStock(ItemType itemType, StockTotals totals) {
    }

    public record CentreStock(String centreId, String centreName, CentreStatus status, StockTotals totals) {
    }
}
