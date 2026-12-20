package com.warmmesh.dto;

import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.ItemType;

/**
 * @param difference     reported minus expected, so negative when items are missing
 * @param deliveryStatus of the delivery now
 */
public record DiscrepancyResponse(
        String discrepancyId,
        String deliveryId,
        DeliveryStatus deliveryStatus,
        String shelterId,
        String shelterName,
        String centreName,
        String volunteerId,
        String volunteerName,
        ItemType itemType,
        long expectedQuantity,
        long reportedQuantity,
        long difference,
        Discrepancy.Reason reason,
        String condition,
        Discrepancy.Custody custody,
        String notes,
        Discrepancy.Status status,
        String reportedByName,
        String createdAt,
        Discrepancy.Resolution resolution,
        String resolutionDetails,
        String resolvedByName,
        String resolvedAt,
        long version) {

    public static DiscrepancyResponse of(Discrepancy d, DeliveryStatus deliveryStatus) {
        return new DiscrepancyResponse(d.discrepancyId(), d.deliveryId(), deliveryStatus, d.shelterId(),
                d.shelterName(), d.centreName(), d.volunteerId(), d.volunteerName(), d.itemType(),
                d.expectedQuantity(), d.reportedQuantity(), d.reportedQuantity() - d.expectedQuantity(), d.reason(),
                d.condition(), d.custody(), d.notes(), d.status(), d.reportedByName(), d.createdAt(), d.resolution(),
                d.resolutionDetails(), d.resolvedByName(), d.resolvedAt(), d.version());
    }
}
