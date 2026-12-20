package com.warmmesh.dto;

import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.PickupHours;

public record CentreResponse(
        String centreId,
        String name,
        String address,
        double latitude,
        double longitude,
        String coordinatorName,
        String contactNumber,
        PickupHours pickupHours,
        CentreStatus status,
        long version,
        String createdAt,
        String updatedAt,
        StockTotals inventory) {

    public static CentreResponse of(Centre c, StockTotals inventory) {
        return new CentreResponse(c.centreId(), c.name(), c.address(), c.latitude(), c.longitude(),
                c.coordinatorName(), c.contactNumber(), c.pickupHours(), c.status(), c.version(),
                c.createdAt(), c.updatedAt(), inventory);
    }
}
