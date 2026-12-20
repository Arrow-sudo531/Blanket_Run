package com.warmmesh.dto;

import com.warmmesh.model.ItemType;
import com.warmmesh.model.RequestStatus;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.UrgencyLevel;

public record SupplyRequestResponse(
        String requestId,
        String requestBatchId,
        String shelterId,
        String shelterName,
        ShelterStatus shelterStatus,
        ItemType itemType,
        long requestedQuantity,
        long openQuantity,
        long committedQuantity,
        long fulfilledQuantity,
        UrgencyLevel urgency,
        String requiredBy,
        String reason,
        String notes,
        RequestStatus status,
        String createdBy,
        String createdByName,
        String updatedBy,
        String updatedByName,
        String createdAt,
        String updatedAt,
        long version) {

    public static SupplyRequestResponse of(ShelterRequest r, Shelter shelter) {
        return new SupplyRequestResponse(r.requestId(), r.requestBatchId(), r.shelterId(), shelter.name(),
                shelter.status(), r.itemType(), r.requestedQuantity(), r.openQuantity(), r.committedQuantity(),
                r.fulfilledQuantity(), r.urgency(), r.requiredBy(), r.reason(), r.notes(), r.status(),
                r.createdBy(), r.createdByName(), r.updatedBy(), r.updatedByName(), r.createdAt(),
                r.updatedAt(), r.version());
    }
}
