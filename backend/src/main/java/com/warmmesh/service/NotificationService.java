package com.warmmesh.service;

import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.Volunteer;
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.repository.DeviceRepository;
import com.warmmesh.repository.VolunteerRepository;

import java.time.Clock;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Tells volunteers about things that others did. It starts from stored audit events, which exist only
 * if their transaction succeeded, and handles each of them once. A notification never carries contact
 * details, because it shows on a locked phone.
 */
public final class NotificationService {

    private record Note(List<Volunteer> to, String title, String body, Map<String, String> data) {
    }

    private final AuditRepository audit;
    private final DeliveryRepository deliveries;
    private final VolunteerRepository volunteers;
    private final DeviceRepository devices;
    private final PushSender sender;
    private final Clock clock;

    public NotificationService(AuditRepository audit, DeliveryRepository deliveries, VolunteerRepository volunteers,
                               DeviceRepository devices, PushSender sender, Clock clock) {
        this.audit = audit;
        this.deliveries = deliveries;
        this.volunteers = volunteers;
        this.devices = devices;
        this.sender = sender;
        this.clock = clock;
    }

    /** Safe to repeat. Throws if the push service could not be reached, and then nothing was sent. */
    public void handle(String eventId) {
        AuditEvent event = audit.find(eventId);
        Note note = event == null ? null : note(event);
        if (note == null) {
            return;
        }
        List<PushSender.Message> messages = note.to().stream()
                .filter(v -> !v.userId().equals(event.performedBy()))
                .flatMap(v -> devices.tokens(v.userId()).stream())
                .map(token -> new PushSender.Message(token, note.title(), note.body(), note.data())).toList();
        if (messages.isEmpty() || !devices.markSent(eventId, clock.instant())) {
            return;
        }
        try {
            sender.send(messages).forEach(devices::forget);
        } catch (RuntimeException e) {
            devices.unmarkSent(eventId);
            throw e;
        }
    }

    private Note note(AuditEvent event) {
        return switch (event.entityType()) {
            case VOLUNTEER -> aboutVolunteer(event);
            case DELIVERY -> aboutDelivery(event);
            default -> null;
        };
    }

    private Note aboutVolunteer(AuditEvent event) {
        if (event.action() != AuditAction.VOLUNTEER_UPDATED
                || !(event.details().get("changes") instanceof Map<?, ?> changes)
                || !(changes.get("approvalStatus") instanceof Map<?, ?> approval)) {
            return null;
        }
        Volunteer volunteer = volunteers.find(event.organizationId(), event.entityId());
        boolean approved = VolunteerApproval.APPROVED.name().equals(approval.get("to"));
        return volunteer == null ? null : new Note(List.of(volunteer),
                approved ? "You are approved" : "Your volunteer account changed",
                approved ? "You can now claim deliveries." : "Open WarmMesh to see its status.",
                Map.of("type", "ACCOUNT"));
    }

    private Note aboutDelivery(AuditEvent event) {
        Delivery delivery = deliveries.find(event.organizationId(), event.entityId());
        if (delivery == null) {
            return null;
        }
        Map<String, Object> details = event.details();
        String supplies = delivery.quantity() + " " + name(delivery.itemType());
        String to = supplies + " for " + details.get("shelterName");
        if (event.action() == AuditAction.DELIVERY_CREATED) {
            return details.containsKey("parentDeliveryId") || delivery.status() != DeliveryStatus.PENDING ? null
                    : new Note(volunteers.all(event.organizationId()).stream().filter(v -> couldClaim(v, delivery))
                            .toList(), "New delivery available", to, opens(delivery));
        }
        Volunteer volunteer = delivery.volunteerId() == null ? null
                : volunteers.find(event.organizationId(), delivery.volunteerId());
        if (volunteer == null) {
            return null;
        }
        String title = switch (event.action()) {
            case DELIVERY_PICKED_UP -> "Pickup confirmed";
            case DELIVERY_UPDATED -> "Delivery details changed";
            case DELIVERY_REVIEW_OPENED -> "Delivery paused for review";
            case DELIVERY_REVIEW_CLOSED -> "You can continue your delivery";
            case DELIVERY_CANCELLED -> "Delivery cancelled";
            case DELIVERY_RETURNED -> "Return confirmed";
            case DELIVERY_VERIFIED -> "Delivery verified";
            case DISCREPANCY_REPORTED -> "The shelter counted something else";
            // A return or a new destination settles it too, and sends its own message.
            case DISCREPANCY_RESOLVED -> delivery.status() == DeliveryStatus.AWAITING_VERIFICATION
                    ? "Show the shelter a new code" : null;
            case REALLOCATION_PROPOSED -> "Your delivery assignment has changed";
            case REALLOCATION_WITHDRAWN -> "The new destination was withdrawn";
            default -> null;
        };
        return title == null ? null : new Note(List.of(volunteer), title,
                event.action() == AuditAction.REALLOCATION_PROPOSED
                        ? "Review the new destinations for " + supplies + "." : to,
                event.action() == AuditAction.REALLOCATION_PROPOSED
                        ? Map.of("type", "REALLOCATION", "planId", String.valueOf(details.get("planId")))
                        : opens(delivery));
    }

    private static boolean couldClaim(Volunteer v, Delivery delivery) {
        return v.approvalStatus() == VolunteerApproval.APPROVED
                && v.availability() == VolunteerAvailability.AVAILABLE && v.activeDeliveryIds().isEmpty()
                && v.carryingCapacity() >= delivery.requiredCapacity();
    }

    private static Map<String, String> opens(Delivery delivery) {
        return Map.of("type", "DELIVERY", "deliveryId", delivery.deliveryId());
    }

    private static String name(ItemType itemType) {
        return itemType.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }
}
