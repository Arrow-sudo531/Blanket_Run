package com.warmmesh.dto;

import com.warmmesh.model.Donation;
import com.warmmesh.model.DonationCondition;
import com.warmmesh.model.ItemType;

import java.util.List;

public record DonationResponse(
        String donationId,
        String centreId,
        String centreName,
        ItemType itemType,
        long quantity,
        DonationCondition condition,
        String donorName,
        String notes,
        List<String> photoKeys,
        String receivedAt,
        String recordedBy,
        String recordedByName,
        String createdAt) {

    public static DonationResponse of(Donation d, String centreName) {
        return new DonationResponse(d.donationId(), d.centreId(), centreName, d.itemType(), d.quantity(),
                d.condition(), d.donorName(), d.notes(), d.photoKeys(), d.receivedAt(), d.recordedBy(),
                d.recordedByName(), d.createdAt());
    }
}
