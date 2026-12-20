package com.warmmesh.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.PickupHours;
import com.warmmesh.model.ShelterType;

import java.util.List;

/**
 * The shelter in an application. Fields without a value are left out when the application is stored.
 *
 * @param stock  supplies already on site; item types left out count as never reported
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record RegisterShelterRequest(
        String name,
        ShelterType shelterType,
        String organizationName,
        String description,
        String address,
        String city,
        String state,
        String postalCode,
        Double latitude,
        Double longitude,
        String managerName,
        String managerEmail,
        String contactNumber,
        PickupHours deliveryHours,
        Integer capacity,
        Integer currentOccupancy,
        Integer expectedOccupancy,
        List<Stock> stock) {

    public record Stock(ItemType itemType, Integer usableQuantity) {
    }
}
