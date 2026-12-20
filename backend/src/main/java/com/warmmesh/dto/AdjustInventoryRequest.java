package com.warmmesh.dto;

import com.warmmesh.model.ItemType;

/** @param change signed correction applied to the available quantity */
public record AdjustInventoryRequest(String centreId, ItemType itemType, Integer change, String reason) {
}
