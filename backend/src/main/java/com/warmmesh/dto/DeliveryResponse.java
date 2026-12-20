package com.warmmesh.dto;

import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryIssue;
import com.warmmesh.model.DeliveryProblem;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.PickupHours;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.UrgencyLevel;
import com.warmmesh.model.VehicleType;
import com.warmmesh.model.Volunteer;
import com.warmmesh.util.Geo;

import java.util.List;

/**
 * @param problems       why a pending order cannot be claimed at the moment; empty for other deliveries
 * @param straightLineKm not a distance by road
 */
public record DeliveryResponse(
        String deliveryId,
        DeliveryStatus status,
        ItemType itemType,
        long quantity,
        long requiredCapacity,
        UrgencyLevel priority,
        String requiredBy,
        String pickupInstructions,
        String deliveryInstructions,
        String notes,
        String requestId,
        Place centre,
        Place shelter,
        double straightLineKm,
        Assigned volunteer,
        List<DeliveryProblem> problems,
        DeliveryIssue issue,
        String openPlanId,
        String parentDeliveryId,
        String createdByName,
        String createdAt,
        String claimedAt,
        String pickedUpAt,
        String pickedUpByName,
        String arrivedAt,
        String completedAt,
        String closedAt,
        String closeReason,
        Long receivedQuantity,
        String verifiedByName,
        String openDiscrepancyId,
        String updatedAt,
        long version) {

    /** Contact details are null for volunteers who do not have the delivery. */
    public record Place(String id, String name, String address, double latitude, double longitude, boolean active,
                        PickupHours hours, String contactName, String contactNumber) {

        static Place of(Centre c, boolean contacts) {
            return new Place(c.centreId(), c.name(), c.address(), c.latitude(), c.longitude(),
                    c.status() == CentreStatus.ACTIVE, c.pickupHours(),
                    contacts ? c.coordinatorName() : null, contacts ? c.contactNumber() : null);
        }

        static Place of(Shelter s, boolean contacts) {
            return new Place(s.shelterId(), s.name(), addressOf(s), s.latitude(), s.longitude(),
                    s.status() == ShelterStatus.ACTIVE, s.deliveryHours(),
                    contacts ? s.managerName() : null, contacts ? s.contactNumber() : null);
        }
    }

    public record Assigned(String volunteerId, String name, VehicleType vehicleType, long carryingCapacity,
                           String contactNumber) {
    }

    public static String addressOf(Shelter s) {
        return s.address() + ", " + s.city() + ", " + s.state() + " " + s.postalCode();
    }

    /**
     * @param contacts whether the reader may see who to call
     * @param internal whether the reader may see what is meant for administrators only
     */
    public static DeliveryResponse of(Delivery d, Centre c, Shelter s, Volunteer v, List<DeliveryProblem> problems,
                                      boolean contacts, boolean internal) {
        return new DeliveryResponse(d.deliveryId(), d.status(), d.itemType(), d.quantity(), d.requiredCapacity(),
                d.priority(), d.requiredBy(), d.pickupInstructions(), d.deliveryInstructions(),
                internal ? d.notes() : null, d.requestId(), Place.of(c, contacts), Place.of(s, contacts),
                Geo.straightLineKm(c.latitude(), c.longitude(), s.latitude(), s.longitude()),
                v == null ? null : new Assigned(v.volunteerId(), v.name(), v.vehicleType(), v.carryingCapacity(),
                        v.contactNumber()),
                problems, d.issue(), d.openPlanId(), d.parentDeliveryId(), internal ? d.createdByName() : null,
                d.createdAt(), d.claimedAt(), d.pickedUpAt(), internal ? d.pickedUpByName() : null, d.arrivedAt(),
                d.completedAt(), d.closedAt(), d.closeReason(), d.receivedQuantity(), d.verifiedByName(),
                internal ? d.openDiscrepancyId() : null, d.updatedAt(), d.version());
    }
}
