package com.warmmesh.dto;

import com.warmmesh.model.DeliveryReceipt;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.ItemType;

public record DeliveryReceiptResponse(
        String receiptId,
        String deliveryId,
        String parentDeliveryId,
        String requestId,
        String centreId,
        String centreName,
        String shelterId,
        String shelterName,
        String volunteerId,
        String volunteerName,
        ItemType itemType,
        long expectedQuantity,
        long receivedQuantity,
        String pickedUpAt,
        String arrivedAt,
        String verifiedAt,
        String verifiedByName,
        String verificationMethod,
        DeliveryStatus status) {

    public static DeliveryReceiptResponse of(DeliveryReceipt r) {
        return new DeliveryReceiptResponse(r.receiptId(), r.deliveryId(), r.parentDeliveryId(), r.requestId(),
                r.centreId(), r.centreName(), r.shelterId(), r.shelterName(), r.volunteerId(), r.volunteerName(),
                r.itemType(), r.expectedQuantity(), r.receivedQuantity(), r.pickedUpAt(), r.arrivedAt(),
                r.verifiedAt(), r.verifiedByName(), "QR", DeliveryStatus.DELIVERED);
    }
}
