package com.warmmesh.unit;

import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class InventoryRecordTest {

    private static InventoryRecord record(long received, long available, long reserved, long adjustments) {
        return new InventoryRecord("c", ItemType.BLANKETS, "o", received, available, reserved, 0, 0, adjustments, 1, "");
    }

    @Test
    void theInvariantCoversEveryCounter() {
        assertTrue(record(100, 70, 20, -10).isConsistent());
        assertFalse(record(100, 80, 20, -10).isConsistent());
        assertFalse(record(10, -5, 15, 0).isConsistent());
    }
}
