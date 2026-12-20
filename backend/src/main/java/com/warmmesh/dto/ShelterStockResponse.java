package com.warmmesh.dto;

import com.warmmesh.model.ItemType;
import com.warmmesh.model.ShelterStock;

import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

public record ShelterStockResponse(String shelterId, List<Item> items) {

    /** @param reportedAt null when this item type was never reported; its quantity is then 0 */
    public record Item(ItemType itemType, long usableQuantity, String reportedByName, String reportedAt,
                       long version) {
    }

    /** One entry for every item type, in a fixed order. */
    public static List<Item> itemsOf(Collection<ShelterStock> records) {
        Map<ItemType, ShelterStock> byType = records.stream()
                .collect(Collectors.toMap(ShelterStock::itemType, Function.identity()));
        return Arrays.stream(ItemType.values()).map(type -> {
            ShelterStock s = byType.get(type);
            return s == null ? new Item(type, 0, null, null, 0)
                    : new Item(type, s.usableQuantity(), s.reportedByName(), s.reportedAt(), s.version());
        }).toList();
    }
}
