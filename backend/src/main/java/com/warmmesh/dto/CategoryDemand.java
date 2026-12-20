package com.warmmesh.dto;

import com.warmmesh.model.ItemType;
import com.warmmesh.model.ShelterRequest;

import java.util.Arrays;
import java.util.Collection;
import java.util.List;

/** Active requests for one item type. */
public record CategoryDemand(ItemType itemType, long activeRequests, long outstandingQuantity) {

    /** One entry for every item type, in a fixed order. */
    public static List<CategoryDemand> of(Collection<ShelterRequest> activeRequests) {
        return Arrays.stream(ItemType.values()).map(type -> {
            List<ShelterRequest> matching = activeRequests.stream().filter(r -> r.itemType() == type).toList();
            return new CategoryDemand(type, matching.size(),
                    matching.stream().mapToLong(ShelterRequest::openQuantity).sum());
        }).toList();
    }
}
