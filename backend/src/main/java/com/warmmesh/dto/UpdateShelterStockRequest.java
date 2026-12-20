package com.warmmesh.dto;

import com.warmmesh.model.ItemType;

import java.util.List;

/** Item types that are left out stay unchanged. */
public record UpdateShelterStockRequest(List<Item> items) {

    /** @param version the version last read; 0 for an item type that was never reported */
    public record Item(ItemType itemType, Integer usableQuantity, Long version) {
    }
}
