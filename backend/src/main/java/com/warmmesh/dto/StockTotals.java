package com.warmmesh.dto;

import com.warmmesh.model.InventoryRecord;

import java.util.Collection;

public record StockTotals(
        long totalReceived,
        long available,
        long reserved,
        long inTransit,
        long delivered,
        long netAdjustments) {

    public static StockTotals of(Collection<InventoryRecord> records) {
        long received = 0;
        long available = 0;
        long reserved = 0;
        long inTransit = 0;
        long delivered = 0;
        long adjustments = 0;
        for (InventoryRecord r : records) {
            received += r.totalReceived();
            available += r.available();
            reserved += r.reserved();
            inTransit += r.inTransit();
            delivered += r.delivered();
            adjustments += r.netAdjustments();
        }
        return new StockTotals(received, available, reserved, inTransit, delivered, adjustments);
    }
}
