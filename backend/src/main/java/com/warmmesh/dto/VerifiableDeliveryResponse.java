package com.warmmesh.dto;

import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.ItemType;

/** What the receiving shelter checks before it confirms. Everything comes from the stored records. */
public record VerifiableDeliveryResponse(
        String deliveryId,
        DeliveryStatus status,
        String centreName,
        String shelterName,
        String volunteerName,
        ItemType itemType,
        long expectedQuantity,
        String pickedUpAt,
        String arrivedAt,
        String codeExpiresAt,
        long version) {
}
