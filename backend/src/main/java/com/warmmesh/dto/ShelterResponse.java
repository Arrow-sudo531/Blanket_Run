package com.warmmesh.dto;

import com.warmmesh.model.PickupHours;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.ShelterStock;
import com.warmmesh.model.ShelterType;

import java.util.Collection;
import java.util.List;

public record ShelterResponse(
        String shelterId,
        String name,
        ShelterType shelterType,
        String organizationName,
        String description,
        String address,
        String city,
        String state,
        String postalCode,
        double latitude,
        double longitude,
        String managerName,
        String managerEmail,
        String contactNumber,
        PickupHours deliveryHours,
        long capacity,
        long currentOccupancy,
        Long expectedOccupancy,
        String occupancyUpdatedAt,
        ShelterStatus status,
        long version,
        String createdAt,
        String updatedAt,
        List<ShelterStockResponse.Item> stock,
        Demand demand) {

    /** Counts this shelter's active requests only. */
    public record Demand(long activeRequests, long outstandingQuantity) {
    }

    public static ShelterResponse of(
            Shelter s, Collection<ShelterStock> stock, Collection<ShelterRequest> activeRequests) {
        return new ShelterResponse(s.shelterId(), s.name(), s.shelterType(), s.organizationName(),
                s.description(), s.address(), s.city(), s.state(), s.postalCode(), s.latitude(), s.longitude(),
                s.managerName(), s.managerEmail(), s.contactNumber(), s.deliveryHours(), s.capacity(),
                s.currentOccupancy(), s.expectedOccupancy(), s.occupancyUpdatedAt(), s.status(), s.version(),
                s.createdAt(), s.updatedAt(), ShelterStockResponse.itemsOf(stock),
                new Demand(activeRequests.size(),
                        activeRequests.stream().mapToLong(ShelterRequest::openQuantity).sum()));
    }
}
