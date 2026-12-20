package com.warmmesh.dto;

import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;

public record InventoryItemResponse(
        String centreId,
        String centreName,
        CentreStatus centreStatus,
        ItemType itemType,
        long totalReceived,
        long available,
        long reserved,
        long inTransit,
        long delivered,
        long netAdjustments,
        long version,
        String updatedAt) {

    public static InventoryItemResponse of(InventoryRecord r, Centre centre) {
        return new InventoryItemResponse(r.centreId(), centre.name(), centre.status(), r.itemType(),
                r.totalReceived(), r.available(), r.reserved(), r.inTransit(), r.delivered(),
                r.netAdjustments(), r.version(), r.updatedAt());
    }
}
