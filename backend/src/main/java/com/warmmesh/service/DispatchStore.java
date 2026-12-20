package com.warmmesh.service;

import com.warmmesh.dto.DeliveryResponse;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryProblem;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.Role;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.Volunteer;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.CentreRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.repository.DiscrepancyRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.InventoryRepository;
import com.warmmesh.repository.ShelterRepository;
import com.warmmesh.repository.ShelterRequestRepository;
import com.warmmesh.repository.VolunteerRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/** What the dispatch services share: loading, the transaction loop, and the records of each change. */
public record DispatchStore(
        DynamoGateway gateway,
        DeliveryRepository deliveries,
        VolunteerRepository volunteers,
        CentreRepository centres,
        ShelterRepository shelters,
        ShelterRequestRepository requests,
        InventoryRepository inventory,
        DiscrepancyRepository discrepancies,
        AuditRepository audit,
        Clock clock) {

    private static final int MAX_ATTEMPTS = 15;

    /** What a step would change, worked out from the records as they were just read. */
    record Step<T>(T result, List<TransactWriteItem> writes, AuditEvent event) {
    }

    String now() {
        return Timestamps.now(clock);
    }

    /**
     * Plans a step and writes all of it, or nothing. When a condition fails, because a record changed
     * after it was read, the step is planned again: it then either fits the new state or is refused with
     * the reason. The audit event's ID is derived from the idempotency key, so the event doubles as the
     * record that the step was applied.
     *
     * @param key     null for edits, which a version protects from being repeated
     * @param current the result to return when an earlier identical request did the work
     * @param plan    gets the ID for the audit event; must read everything it depends on again
     */
    <T> Created<T> run(IdempotencyKey key, String fingerprint, Supplier<T> current, Function<String, Step<T>> plan) {
        String eventId = key == null ? Ids.random("EVT") : key.deriveId("EVT");
        for (int attempt = 1; ; attempt++) {
            String earlier = key == null ? null : audit.requestFingerprint(eventId);
            if (earlier != null) {
                IdempotencyKey.requireSameRequest(earlier, fingerprint);
                return new Created<>(current.get(), true);
            }
            Step<T> step = plan.apply(eventId);
            if (step.writes().isEmpty()) {
                return new Created<>(step.result(), false);
            }
            List<TransactWriteItem> writes = new ArrayList<>(step.writes());
            writes.add(audit.append(step.event(), key == null ? null : fingerprint));
            try {
                gateway.transact(writes);
                return new Created<>(step.result(), false);
            } catch (TransactionCanceledException e) {
                if (attempt == MAX_ATTEMPTS) {
                    throw ApiException.conflict("CONCURRENT_UPDATE",
                            "These records are being changed by others. Please try again.");
                }
                DynamoGateway.backOff(Math.min(attempt, 4));
            }
        }
    }

    Delivery find(UserProfile user, String deliveryId) {
        Delivery delivery = deliveries.find(user.organizationId(), deliveryId);
        if (delivery == null) {
            throw ApiException.notFound("Delivery not found.");
        }
        return delivery;
    }

    /** Volunteers get only deliveries they have or had; others look as if they did not exist. */
    Delivery require(UserProfile user, String deliveryId) {
        Delivery delivery = find(user, deliveryId);
        if (user.role() != Role.ADMIN && !hasDelivery(user, delivery)) {
            throw ApiException.notFound("Delivery not found.");
        }
        return delivery;
    }

    static boolean hasDelivery(UserProfile user, Delivery delivery) {
        return user.role() == Role.VOLUNTEER
                && VolunteerRepository.idOf(user.userId()).equals(delivery.volunteerId());
    }

    /** The caller's own volunteer record. It is found through their account, never through the request. */
    Volunteer volunteer(UserProfile user) {
        Volunteer volunteer = volunteers.find(user.organizationId(), VolunteerRepository.idOf(user.userId()));
        if (volunteer == null) {
            throw ApiException.forbidden("VOLUNTEER_NOT_REGISTERED",
                    "Your volunteer details have not been registered yet. Contact an administrator.");
        }
        return volunteer;
    }

    /** Refuses a step that does not follow from the current status, or that was decided on older details. */
    static void requireState(Delivery d, Long version, String step, DeliveryStatus... allowed) {
        if (!Arrays.asList(allowed).contains(d.status())) {
            throw ApiException.conflict("INVALID_STATUS", "This delivery is "
                    + d.status().name().toLowerCase(Locale.ROOT).replace('_', ' ') + ", so it cannot be " + step + ".");
        }
        Changes.requireVersion(version, d.version());
    }

    static void requireNoPlan(Delivery d) {
        if (d.openPlanId() != null) {
            throw ApiException.conflict("REALLOCATION_OPEN",
                    "A reallocation is waiting for the volunteer's answer. Withdraw it first.");
        }
    }

    /**
     * Moves outstanding demand to committed, or back when {@code change} is negative, and records it in
     * the history of the request. Shelter managers can read that history, so volunteers are not named.
     */
    void commitDemand(List<TransactWriteItem> writes, Caller caller, Shelter shelter, ShelterRequest request,
                      long change, String deliveryId, String now) {
        if (change == 0) {
            return;
        }
        writes.add(requests.update(request.commit(change, now), request.version()));
        UserProfile user = caller.user();
        Caller shown = user.role() != Role.VOLUNTEER ? caller : new Caller(new UserProfile(user.userId(),
                "A volunteer", null, user.role(), user.organizationId(), null, null), caller.correlationId());
        writes.add(audit.append(shown.event(Ids.random("EVT"), EntityType.SHELTER_REQUEST, request.requestId(),
                change > 0 ? AuditAction.REQUEST_COMMITTED : AuditAction.REQUEST_RELEASED, shelter,
                Map.of("itemType", request.itemType(), "quantity", Math.abs(change), "deliveryId", deliveryId),
                now), null));
    }

    /** Settles the shelter's report together with the step that decides what happens to the supplies. */
    void closeDiscrepancy(List<TransactWriteItem> writes, Caller caller, Delivery delivery,
                          Discrepancy.Resolution resolution, String details, String now) {
        if (delivery.openDiscrepancyId() == null) {
            return;
        }
        Discrepancy open = discrepancies.find(delivery.organizationId(), delivery.openDiscrepancyId());
        writes.add(discrepancies.update(open.resolved(resolution, details, caller.user(), now), open.version()));
        writes.add(audit.append(event(Ids.random("EVT"), caller, AuditAction.DISCREPANCY_RESOLVED, delivery,
                Map.of("discrepancyId", open.discrepancyId(), "resolution", resolution, "reason", details), now),
                null));
    }

    /** An event for the delivery's own history, which only administrators can read. */
    AuditEvent event(String eventId, Caller caller, AuditAction action, Delivery d, Map<String, Object> more, String now) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("itemType", d.itemType());
        details.put("quantity", d.quantity());
        details.put("centreId", d.centreId());
        details.put("centreName", centres.find(d.organizationId(), d.centreId()).name());
        details.put("shelterName", shelters.find(d.organizationId(), d.shelterId()).name());
        details.putAll(more);
        return new AuditEvent(eventId, d.organizationId(), EntityType.DELIVERY, d.deliveryId(), action,
                caller.user().userId(), caller.user().name(), details, now, null, caller.correlationId());
    }

    DeliveryResponse view(UserProfile reader, Delivery delivery) {
        return views(reader, List.of(delivery)).getFirst();
    }

    /** Contact details are shown to administrators, and to the volunteer while the delivery is under way. */
    List<DeliveryResponse> views(UserProfile reader, List<Delivery> list) {
        Map<String, Centre> centresById = centres.findAll(list.stream().map(Delivery::centreId).toList());
        Map<String, Shelter> sheltersById = shelters.findAll(list.stream().map(Delivery::shelterId).toList());
        Map<String, Volunteer> volunteersById = volunteers.findAll(
                list.stream().map(Delivery::volunteerId).filter(Objects::nonNull).toList());
        List<Delivery> pending = list.stream().filter(d -> d.status() == DeliveryStatus.PENDING).toList();
        Map<String, ShelterRequest> requestsById = new LinkedHashMap<>();
        requests.findAll(pending.stream().map(Delivery::requestId).distinct().toList())
                .forEach(r -> requestsById.put(r.requestId(), r));
        Map<String, Map<ItemType, Long>> available = inventory.forCentres(
                        pending.stream().map(Delivery::centreId).distinct().toList()).stream()
                .collect(Collectors.groupingBy(InventoryRecord::centreId,
                        Collectors.toMap(InventoryRecord::itemType, InventoryRecord::available)));
        boolean admin = reader.role() == Role.ADMIN;
        return list.stream().map(d -> {
            Centre centre = centresById.get(d.centreId());
            Shelter shelter = sheltersById.get(d.shelterId());
            boolean own = hasDelivery(reader, d);
            List<DeliveryProblem> problems = d.status() != DeliveryStatus.PENDING ? List.of()
                    : problems(d, centre, shelter, requestsById.get(d.requestId()),
                            available.getOrDefault(d.centreId(), Map.of()).getOrDefault(d.itemType(), 0L));
            return DeliveryResponse.of(d, centre, shelter, admin || own ? volunteersById.get(d.volunteerId()) : null,
                    problems, admin || own && d.status().isOpen(), admin);
        }).toList();
    }

    /** Why the order could not be claimed, from records that were just read. */
    List<DeliveryProblem> problems(Delivery d) {
        InventoryRecord stock = inventory.find(d.centreId(), d.itemType());
        return problems(d, centres.find(d.organizationId(), d.centreId()),
                shelters.find(d.organizationId(), d.shelterId()), requests.find(d.organizationId(), d.requestId()),
                stock == null ? 0 : stock.available());
    }

    private static List<DeliveryProblem> problems(
            Delivery d, Centre centre, Shelter shelter, ShelterRequest request, long available) {
        List<DeliveryProblem> problems = new ArrayList<>();
        if (centre.status() != CentreStatus.ACTIVE) {
            problems.add(DeliveryProblem.CENTRE_INACTIVE);
        }
        if (shelter.status() != ShelterStatus.ACTIVE) {
            problems.add(DeliveryProblem.SHELTER_INACTIVE);
        }
        if (!request.status().isActive()) {
            problems.add(DeliveryProblem.REQUEST_CLOSED);
        } else if (request.openQuantity() < d.quantity()) {
            problems.add(DeliveryProblem.EXCEEDS_DEMAND);
        }
        if (available < d.quantity()) {
            problems.add(DeliveryProblem.INSUFFICIENT_STOCK);
        }
        return problems;
    }
}
