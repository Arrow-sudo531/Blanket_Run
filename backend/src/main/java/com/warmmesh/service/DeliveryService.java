package com.warmmesh.service;

import com.warmmesh.dto.AuditEventResponse;
import com.warmmesh.dto.ConfirmPickupRequest;
import com.warmmesh.dto.ConfirmReturnRequest;
import com.warmmesh.dto.CreateDeliveryRequest;
import com.warmmesh.dto.DeliveryResponse;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.ReasonRequest;
import com.warmmesh.dto.ReportDisruptionRequest;
import com.warmmesh.dto.ReportLowerNeedRequest;
import com.warmmesh.dto.SupplyRequestResponse;
import com.warmmesh.dto.UpdateDeliveryRequest;
import com.warmmesh.dto.VersionedRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryIssue;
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
import com.warmmesh.model.VolunteerApproval;
import com.warmmesh.model.VolunteerAvailability;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DeliveryRepository;
import com.warmmesh.service.DispatchStore.Step;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiFunction;

import static com.warmmesh.model.DeliveryStatus.AWAITING_VERIFICATION;
import static com.warmmesh.model.DeliveryStatus.CANCELLED;
import static com.warmmesh.model.DeliveryStatus.CLAIMED;
import static com.warmmesh.model.DeliveryStatus.IN_TRANSIT;
import static com.warmmesh.model.DeliveryStatus.PENDING;
import static com.warmmesh.model.DeliveryStatus.REQUIRES_REVIEW;
import static com.warmmesh.service.Changes.or;
import static com.warmmesh.service.DispatchStore.requireNoPlan;
import static com.warmmesh.service.DispatchStore.requireState;

/**
 * The life of a delivery. Publishing an order reserves nothing. Claiming it reserves stock and commits
 * demand; pickup moves the reservation into transit. No step here marks supplies as delivered: only
 * {@link VerificationService} does, for the shelter that received them.
 */
public final class DeliveryService {

    private static final int MAX_QUANTITY = 100_000;

    private final DispatchStore store;
    private final ShelterAccess access;

    public DeliveryService(DispatchStore store) {
        this.store = store;
        this.access = new ShelterAccess(store.shelters());
    }

    public Page<DeliveryResponse> list(UserProfile actor, DeliveryRepository.Filter filter, int limit, String cursor) {
        Page<Delivery> page = store.deliveries().page(actor.organizationId(), filter, limit, cursor);
        return new Page<>(store.views(actor, page.items()), page.nextCursor());
    }

    /** Orders the volunteer could claim: they fit the vehicle, the stock and the demand at this moment. */
    public Page<DeliveryResponse> available(UserProfile user, int limit, String cursor) {
        Volunteer volunteer = approved(user);
        Page<DeliveryResponse> page = list(user, new DeliveryRepository.Filter(
                PENDING, null, null, null, null, null, null, null, null), limit, cursor);
        return new Page<>(page.items().stream().filter(d -> d.problems().isEmpty()
                && d.requiredCapacity() <= volunteer.carryingCapacity()).toList(), page.nextCursor());
    }

    /** Everything the volunteer has or had. */
    public Page<DeliveryResponse> mine(UserProfile user, int limit, String cursor) {
        return list(user, new DeliveryRepository.Filter(null, null, null, null, store.volunteer(user).volunteerId(),
                null, null, null, null), limit, cursor);
    }

    /** Volunteers can also look at an order that is still open to them, without its contact details. */
    public DeliveryResponse get(UserProfile user, String deliveryId) {
        Delivery delivery = store.find(user, deliveryId);
        if (user.role() == Role.VOLUNTEER && delivery.status() == PENDING) {
            approved(user);
        } else {
            store.require(user, deliveryId);
        }
        return store.view(user, delivery);
    }

    public Page<AuditEventResponse> history(UserProfile actor, String deliveryId, int limit, String cursor) {
        store.require(actor, deliveryId);
        var page = store.audit().page(actor.organizationId(),
                new AuditRepository.Filter(Set.of(), deliveryId, null, null, null, null), limit, cursor);
        return new Page<>(page.items().stream().map(AuditEventResponse::of).toList(), page.nextCursor());
    }

    /** Publishes an order for volunteers. Stock and demand are checked, but not touched. */
    public Created<DeliveryResponse> create(Caller caller, CreateDeliveryRequest body, IdempotencyKey key) {
        UserProfile actor = caller.user();
        Validator v = new Validator();
        String centreId = v.text("centreId", body.centreId(), 1, 64);
        String requestId = v.text("requestId", body.requestId(), 1, 64);
        quantity(v, "quantity", body.quantity());
        long capacity = capacity(v, body.requiredCapacity(), body.quantity());
        String requiredBy = isBlank(body.requiredBy()) ? null
                : v.futureInstant("requiredBy", body.requiredBy(), store.clock());
        String pickup = v.optionalText("pickupInstructions", body.pickupInstructions(), 1000);
        String destination = v.optionalText("deliveryInstructions", body.deliveryInstructions(), 1000);
        String notes = v.optionalText("notes", body.notes(), 1000);
        v.throwIfInvalid();

        String deliveryId = key.deriveId("DEL");
        Created<Delivery> created = store.run(key, Ids.fingerprint("create", body),
                () -> store.find(actor, deliveryId), eventId -> {
            String now = store.now();
            Centre centre = store.centres().find(actor.organizationId(), centreId);
            ShelterRequest request = store.requests().find(actor.organizationId(), requestId);
            Validator found = new Validator();
            if (centre == null) {
                found.reject("centreId", "Collection centre not found.");
            }
            if (request == null) {
                found.reject("requestId", "Supply request not found.");
            }
            found.throwIfInvalid();
            Delivery order = new Delivery(deliveryId, actor.organizationId(), centreId, request.shelterId(), requestId,
                    null, request.itemType(), body.quantity(), capacity, or(body.priority(), request.urgency()),
                    requiredBy, pickup, destination, notes, PENDING, null, null, null, actor.userId(), actor.name(),
                    now, null, null, null, null, null, null, null, null, null, null, null, now, 1);
            requireNoProblems(order);
            return new Step<>(order, List.of(
                    store.deliveries().create(order),
                    store.centres().requireActive(actor.organizationId(), centreId),
                    store.shelters().requireActive(actor.organizationId(), request.shelterId())),
                    store.event(eventId, caller, AuditAction.DELIVERY_CREATED, order,
                            Map.of("priority", order.priority()), now));
        });
        return viewed(actor, created);
    }

    /**
     * Changes an order until its supplies are collected. After it was claimed the quantity can only go
     * down, because a volunteer agreed to it; the difference goes back to available stock and to
     * outstanding demand.
     */
    public DeliveryResponse update(Caller caller, String deliveryId, UpdateDeliveryRequest body) {
        UserProfile actor = caller.user();
        Created<Delivery> result = store.run(null, null, null, eventId -> {
            Delivery before = store.require(actor, deliveryId);
            if (before.collected()) {
                throw ApiException.conflict("INVALID_STATUS",
                        "The supplies have already been collected, so this delivery can no longer be changed.");
            }
            requireState(before, body.version(), "changed", PENDING, CLAIMED, REQUIRES_REVIEW);
            Validator v = new Validator();
            if (body.quantity() != null) {
                quantity(v, "quantity", body.quantity());
            }
            long quantity = body.quantity() == null ? before.quantity() : body.quantity();
            boolean followsQuantity = before.requiredCapacity() == before.quantity();
            long capacity = body.requiredCapacity() != null ? capacity(v, body.requiredCapacity(), (int) quantity)
                    : followsQuantity ? quantity : Math.max(quantity, before.requiredCapacity());
            if (before.status() != PENDING && quantity > before.quantity()) {
                v.reject("quantity", "A volunteer has accepted " + before.quantity() + ", so this can only be lowered.");
            }
            if (before.status() != PENDING && capacity > before.requiredCapacity()) {
                v.reject("requiredCapacity", "A volunteer has accepted this order, so this can only be lowered.");
            }
            String requiredBy = body.requiredBy() == null ? before.requiredBy()
                    : body.requiredBy().isBlank() ? null
                    : body.requiredBy().equals(before.requiredBy()) ? before.requiredBy()
                    : v.futureInstant("requiredBy", body.requiredBy(), store.clock());
            String pickup = v.optionalText("pickupInstructions",
                    or(body.pickupInstructions(), before.pickupInstructions()), 1000);
            String destination = v.optionalText("deliveryInstructions",
                    or(body.deliveryInstructions(), before.deliveryInstructions()), 1000);
            String notes = v.optionalText("notes", or(body.notes(), before.notes()), 1000);
            v.throwIfInvalid();

            String now = store.now();
            Delivery after = before.with(now, d -> {
                d.quantity = quantity;
                d.requiredCapacity = capacity;
                d.priority = or(body.priority(), before.priority());
                d.requiredBy = requiredBy;
                d.pickupInstructions = pickup;
                d.deliveryInstructions = destination;
                d.notes = notes;
            });
            Changes changes = new Changes()
                    .compare("quantity", before.quantity(), after.quantity())
                    .compare("requiredCapacity", before.requiredCapacity(), after.requiredCapacity())
                    .compare("priority", before.priority(), after.priority())
                    .compare("requiredBy", before.requiredBy(), after.requiredBy())
                    .compare("pickupInstructions", before.pickupInstructions(), after.pickupInstructions())
                    .compare("deliveryInstructions", before.deliveryInstructions(), after.deliveryInstructions())
                    .compare("notes", before.notes(), after.notes());
            if (changes.isEmpty()) {
                return new Step<>(before, List.of(), null);
            }
            List<TransactWriteItem> writes = new ArrayList<>(List.of(
                    store.deliveries().update(after, before.version())));
            if (before.status() != PENDING) {
                release(writes, caller, before, before.quantity() - quantity, now);
            } else if (quantity != before.quantity()) {
                requireNoProblems(after);
            }
            return new Step<>(after, writes, store.event(eventId, caller, AuditAction.DELIVERY_UPDATED, after,
                    Map.of("changes", changes.toMap()), now));
        });
        return store.view(actor, result.value());
    }

    /**
     * Gives the order to the calling volunteer, reserves the stock and commits the demand, all at once.
     * Each condition is checked by DynamoDB as part of the write, so of two volunteers who claim at the
     * same time exactly one succeeds.
     */
    public Created<DeliveryResponse> claim(Caller caller, String deliveryId, VersionedRequest body, IdempotencyKey key) {
        UserProfile user = caller.user();
        return viewed(user, store.run(key, Ids.fingerprint("claim", deliveryId, body),
                () -> store.require(user, deliveryId), eventId -> {
            Volunteer volunteer = approved(user);
            Delivery before = store.find(user, deliveryId);
            if (before.status() != PENDING) {
                throw ApiException.conflict("DELIVERY_UNAVAILABLE", "This delivery is no longer available.");
            }
            Changes.requireVersion(body.version(), before.version());
            if (volunteer.availability() != VolunteerAvailability.AVAILABLE) {
                throw ApiException.conflict("VOLUNTEER_UNAVAILABLE",
                        "You are marked as unavailable. Change that before you claim a delivery.");
            }
            if (!volunteer.activeDeliveryIds().isEmpty()) {
                throw ApiException.conflict("VOLUNTEER_BUSY", "Finish your current delivery before you claim another.");
            }
            if (volunteer.carryingCapacity() < before.requiredCapacity()) {
                throw ApiException.conflict("CAPACITY_EXCEEDED", "This delivery needs room for "
                        + before.requiredCapacity() + " items, and you can carry " + volunteer.carryingCapacity() + ".");
            }
            requireNoProblems(before);
            String now = store.now();
            Delivery after = before.with(now, d -> {
                d.status = CLAIMED;
                d.volunteerId = volunteer.volunteerId();
                d.claimedAt = now;
            });
            List<TransactWriteItem> writes = new ArrayList<>(List.of(
                    store.deliveries().update(after, before.version()),
                    store.volunteers().update(volunteer.withDeliveries(List.of(deliveryId), now), volunteer.version()),
                    store.inventory().reserve(before.centreId(), before.itemType(), before.quantity(), now),
                    store.centres().requireActive(before.organizationId(), before.centreId()),
                    store.shelters().requireActive(before.organizationId(), before.shelterId())));
            store.commitDemand(writes, caller, shelter(before), request(before), before.quantity(), deliveryId, now);
            return new Step<>(after, writes, store.event(eventId, caller, AuditAction.DELIVERY_CLAIMED, after,
                    Map.of("volunteerId", volunteer.volunteerId(), "volunteerName", volunteer.name()), now));
        }));
    }

    /** A count that differs from the order changes no stock: it opens a review instead. */
    public Created<DeliveryResponse> confirmPickup(
            Caller caller, String deliveryId, ConfirmPickupRequest body, IdempotencyKey key) {
        Validator v = new Validator();
        v.range("quantityCollected", body.quantityCollected(), 0, MAX_QUANTITY, "Must be a whole number, 0 or more.");
        v.throwIfInvalid();
        return act(caller, "pickup", deliveryId, body, key, (before, eventId) -> {
            requireState(before, body.version(), "picked up", CLAIMED);
            String now = store.now();
            Volunteer volunteer = volunteer(before);
            if (volunteer.approvalStatus() != VolunteerApproval.APPROVED
                    || !volunteer.activeDeliveryIds().contains(deliveryId)) {
                throw ApiException.conflict("VOLUNTEER_NOT_VALID",
                        "The volunteer is no longer approved for this delivery. Cancel it to release the supplies.");
            }
            if (shelter(before).status() != ShelterStatus.ACTIVE) {
                throw ApiException.conflict("SHELTER_INACTIVE",
                        "The shelter is inactive, so the supplies should not leave. Cancel the delivery instead.");
            }
            if (body.quantityCollected() != before.quantity()) {
                return review(caller, before, eventId, now, DeliveryIssue.Kind.PICKUP_DISCREPANCY,
                        body.quantityCollected() + " counted at pickup instead of " + before.quantity() + ".",
                        (long) body.quantityCollected());
            }
            Delivery after = before.with(now, d -> {
                d.status = IN_TRANSIT;
                d.pickedUpAt = now;
                d.pickedUpByName = caller.user().name();
            });
            return new Step<>(after, List.of(
                    store.deliveries().update(after, before.version()),
                    store.shelters().requireActive(before.organizationId(), before.shelterId()),
                    store.inventory().pickUp(before.centreId(), before.itemType(), before.quantity(), now)),
                    store.event(eventId, caller, AuditAction.DELIVERY_PICKED_UP, after,
                            Map.of("quantityCollected", body.quantityCollected()), now));
        });
    }

    /** The volunteer is at the shelter. The supplies stay in transit until the handover is verified. */
    public Created<DeliveryResponse> arrived(Caller caller, String deliveryId, VersionedRequest body, IdempotencyKey key) {
        return act(caller, "arrived", deliveryId, body, key, (before, eventId) -> {
            requireState(before, body.version(), "reported as arrived", IN_TRANSIT);
            String now = store.now();
            Delivery after = before.with(now, d -> {
                d.status = AWAITING_VERIFICATION;
                d.arrivedAt = now;
            });
            return new Step<>(after, List.of(store.deliveries().update(after, before.version())),
                    store.event(eventId, caller, AuditAction.DELIVERY_ARRIVED, after, Map.of(), now));
        });
    }

    public Created<DeliveryResponse> reportDisruption(
            Caller caller, String deliveryId, ReportDisruptionRequest body, IdempotencyKey key) {
        Validator v = new Validator();
        String reason = v.text("reason", body.reason(), 5, 500);
        DeliveryIssue.Disruption disruption = disruption(v, body);
        v.throwIfInvalid();
        return act(caller, "disruption", deliveryId, body, key, (before, eventId) -> {
            if (caller.user().role() == Role.ADMIN && before.status() == AWAITING_VERIFICATION) {
                // The way out when the shelter cannot verify at all, for example because it has closed.
                requireState(before, body.version(), "reported as disrupted", AWAITING_VERIFICATION);
            } else {
                requireState(before, body.version(), "reported as disrupted", CLAIMED, IN_TRANSIT);
            }
            return review(caller, before, eventId, store.now(), DeliveryIssue.Kind.DISRUPTION, reason, null,
                    disruption);
        });
    }

    private static DeliveryIssue.Disruption disruption(Validator v, ReportDisruptionRequest body) {
        boolean located = body.latitude() != null || body.longitude() != null;
        if (located) {
            v.range("latitude", body.latitude(), -90, 90, "Must be from -90 to 90.");
            v.range("longitude", body.longitude(), -180, 180, "Must be from -180 to 180.");
        }
        if (body.estimatedDelayMinutes() != null) {
            v.range("estimatedDelayMinutes", body.estimatedDelayMinutes(), 1, 10_080,
                    "Must be a whole number of minutes, at most one week.");
        }
        if (body.type() == null) {
            if (located || body.estimatedDelayMinutes() != null) {
                v.required("type", null);
            }
            return null;
        }
        return new DeliveryIssue.Disruption(body.type(), body.latitude(), body.longitude(),
                body.estimatedDelayMinutes());
    }

    /** Ends a review without changing anything, so that the delivery carries on where it stopped. */
    public Created<DeliveryResponse> resolve(Caller caller, String deliveryId, ReasonRequest body, IdempotencyKey key) {
        String reason = reason(body.reason());
        return act(caller, "resolve", deliveryId, body, key, (before, eventId) -> {
            requireState(before, body.version(), "resumed", REQUIRES_REVIEW);
            requireNoPlan(before);
            if (before.openDiscrepancyId() != null) {
                throw ApiException.conflict("DISCREPANCY_OPEN",
                        "The shelter reported a different count. Resolve that under QR Verification first.");
            }
            String now = store.now();
            Delivery after = before.with(now, d -> {
                d.status = before.arrivedAt() != null ? AWAITING_VERIFICATION
                        : before.collected() ? IN_TRANSIT : CLAIMED;
                d.issue = null;
            });
            return new Step<>(after, List.of(store.deliveries().update(after, before.version())),
                    store.event(eventId, caller, AuditAction.DELIVERY_REVIEW_CLOSED, after,
                            Map.of("reason", reason), now));
        });
    }

    /** Cancels an order before pickup. A reservation is released, and the volunteer is free again. */
    public Created<DeliveryResponse> cancel(Caller caller, String deliveryId, ReasonRequest body, IdempotencyKey key) {
        String reason = reason(body.reason());
        return act(caller, "cancel", deliveryId, body, key, (before, eventId) -> {
            if (before.collected() && before.status().isOpen()) {
                throw ApiException.conflict("ALREADY_COLLECTED", "The supplies have already left the collection centre. "
                        + "They have to be returned or reallocated instead.");
            }
            requireState(before, body.version(), "cancelled", PENDING, CLAIMED, REQUIRES_REVIEW);
            String now = store.now();
            List<TransactWriteItem> writes = new ArrayList<>();
            Delivery after = closed(before, reason, now);
            writes.add(store.deliveries().update(after, before.version()));
            if (before.status() != PENDING) {
                release(writes, caller, before, before.quantity(), now);
                free(writes, before, now);
            }
            return new Step<>(after, writes, store.event(eventId, caller, AuditAction.DELIVERY_CANCELLED, after,
                    Map.of("reason", reason, "released", before.status() != PENDING), now));
        });
    }

    /** Collected supplies are back at their centre. Items that are missing leave stock as an adjustment. */
    public Created<DeliveryResponse> confirmReturn(
            Caller caller, String deliveryId, ConfirmReturnRequest body, IdempotencyKey key) {
        Validator v = new Validator();
        v.range("quantityReturned", body.quantityReturned(), 0, MAX_QUANTITY, "Must be a whole number, 0 or more.");
        String reason = v.text("reason", body.reason(), 5, 500);
        v.throwIfInvalid();
        return act(caller, "return", deliveryId, body, key, (before, eventId) -> {
            requireState(before, body.version(), "returned", REQUIRES_REVIEW);
            requireNoPlan(before);
            if (!before.collected()) {
                throw ApiException.conflict("INVALID_STATUS",
                        "The supplies never left the collection centre. Cancel the delivery instead.");
            }
            if (body.quantityReturned() > before.quantity()) {
                throw ApiException.validation(Map.of("quantityReturned",
                        "Only " + before.quantity() + " were collected."));
            }
            String now = store.now();
            List<TransactWriteItem> writes = new ArrayList<>();
            Delivery after = closed(before, reason, now);
            writes.add(store.deliveries().update(after, before.version()));
            writes.add(store.inventory().takeBack(before.centreId(), before.itemType(), before.quantity(),
                    body.quantityReturned(), now));
            store.commitDemand(writes, caller, shelter(before), request(before), -before.quantity(), deliveryId, now);
            store.closeDiscrepancy(writes, caller, before, Discrepancy.Resolution.RETURNED, reason, now);
            free(writes, before, now);
            return new Step<>(after, writes, store.event(eventId, caller, AuditAction.DELIVERY_RETURNED, after,
                    Map.of("quantityReturned", body.quantityReturned(),
                            "missing", before.quantity() - body.quantityReturned(), "reason", reason), now));
        });
    }

    /**
     * A shelter needs less than is already committed. Nothing is released here: enough of the deliveries
     * on their way are put under review, those still at the centre first, and an administrator decides.
     */
    public Created<SupplyRequestResponse> reportLowerNeed(
            Caller caller, String requestId, ReportLowerNeedRequest body, IdempotencyKey key) {
        UserProfile user = caller.user();
        Validator v = new Validator();
        v.range("neededQuantity", body.neededQuantity(), 0, MAX_QUANTITY, "Must be a whole number, 0 or more.");
        String reason = v.text("reason", body.reason(), 5, 500);
        v.throwIfInvalid();
        Created<ShelterRequest> result = store.run(key, Ids.fingerprint("lowerNeed", requestId, body),
                () -> requireRequest(user, requestId), eventId -> {
            ShelterRequest request = requireRequest(user, requestId);
            Changes.requireVersion(body.version(), request.version());
            long settled = request.committedQuantity() + request.fulfilledQuantity();
            if (!request.status().isActive() || body.neededQuantity() >= settled) {
                throw ApiException.conflict("EDIT_REQUEST_INSTEAD",
                        "No deliveries have to change for this. Change the quantity of the request instead.");
            }
            List<Delivery> open = store.deliveries().ofRequest(requestId).stream()
                    .filter(d -> d.status().isOpen()).toList();
            long excess = settled - body.neededQuantity() - open.stream()
                    .filter(d -> d.status() == REQUIRES_REVIEW).mapToLong(Delivery::quantity).sum();
            List<Delivery> flagged = new ArrayList<>();
            for (Delivery d : open.stream().filter(d -> d.status() == CLAIMED || d.status() == IN_TRANSIT)
                    .sorted(Comparator.comparing(Delivery::status)).toList()) {
                if (excess > 0) {
                    flagged.add(d);
                    excess -= d.quantity();
                }
            }
            if (flagged.isEmpty()) {
                throw ApiException.conflict("NOTHING_TO_REVIEW",
                        "The deliveries for this request are already under review, or have arrived.");
            }
            String now = store.now();
            List<TransactWriteItem> writes = new ArrayList<>();
            for (Delivery d : flagged) {
                Step<Delivery> review = review(caller, d, Ids.random("EVT"), now, DeliveryIssue.Kind.DEMAND_CHANGE,
                        reason, (long) body.neededQuantity());
                writes.addAll(review.writes());
                writes.add(store.audit().append(review.event(), null));
            }
            Shelter shelter = access.require(user, request.shelterId());
            return new Step<>(request, writes, caller.event(eventId, EntityType.SHELTER_REQUEST, requestId,
                    AuditAction.REQUEST_LOWER_NEED_REPORTED, shelter, Map.of("itemType", request.itemType(),
                            "quantity", body.neededQuantity(), "committed", settled, "reason", reason), now));
        });
        return new Created<>(SupplyRequestResponse.of(result.value(),
                access.require(user, result.value().shelterId())), result.replayed());
    }

    /** One step on a delivery that the caller may see. The step gets the delivery as it is now. */
    private Created<DeliveryResponse> act(Caller caller, String action, String deliveryId, Object body,
                                          IdempotencyKey key, BiFunction<Delivery, String, Step<Delivery>> step) {
        return viewed(caller.user(), store.run(key, Ids.fingerprint(action, deliveryId, body),
                () -> store.require(caller.user(), deliveryId),
                eventId -> step.apply(store.require(caller.user(), deliveryId), eventId)));
    }

    private Created<DeliveryResponse> viewed(UserProfile user, Created<Delivery> result) {
        return new Created<>(store.view(user, result.value()), result.replayed());
    }

    private Step<Delivery> review(Caller caller, Delivery before, String eventId, String now,
                                  DeliveryIssue.Kind kind, String details, Long quantity) {
        return review(caller, before, eventId, now, kind, details, quantity, null);
    }

    private Step<Delivery> review(Caller caller, Delivery before, String eventId, String now,
                                  DeliveryIssue.Kind kind, String details, Long quantity,
                                  DeliveryIssue.Disruption disruption) {
        // Reviews started by a shelter are read by volunteers, and the other way round, so no names cross over.
        String by = caller.user().role() == Role.SHELTER ? "The shelter" : caller.user().name();
        Delivery after = before.with(now, d -> {
            d.status = REQUIRES_REVIEW;
            d.issue = new DeliveryIssue(kind, details, quantity, by, now, disruption);
        });
        Map<String, Object> more = new LinkedHashMap<>(Map.of("kind", kind, "reason", details));
        if (quantity != null) {
            more.put("reportedQuantity", quantity);
        }
        if (disruption != null) {
            // The position is left out: history is kept for good, and the review shows it while it matters.
            more.put("disruptionType", disruption.type());
        }
        return new Step<>(after, List.of(store.deliveries().update(after, before.version())),
                store.event(eventId, caller, AuditAction.DELIVERY_REVIEW_OPENED, after, more, now));
    }

    private static Delivery closed(Delivery before, String reason, String now) {
        return before.with(now, d -> {
            d.status = CANCELLED;
            d.issue = null;
            d.openDiscrepancyId = null;
            d.closedAt = now;
            d.closeReason = reason;
        });
    }

    /** Gives part or all of a reservation back to available stock and to outstanding demand. */
    private void release(List<TransactWriteItem> writes, Caller caller, Delivery d, long quantity, String now) {
        if (quantity > 0) {
            writes.add(store.inventory().release(d.centreId(), d.itemType(), quantity, now));
            store.commitDemand(writes, caller, shelter(d), request(d), -quantity, d.deliveryId(), now);
        }
    }

    private void free(List<TransactWriteItem> writes, Delivery d, String now) {
        Volunteer volunteer = volunteer(d);
        writes.add(store.volunteers().update(volunteer.without(d.deliveryId(), now), volunteer.version()));
    }

    private Volunteer approved(UserProfile user) {
        Volunteer volunteer = store.volunteer(user);
        if (volunteer.approvalStatus() != VolunteerApproval.APPROVED) {
            throw ApiException.forbidden("VOLUNTEER_NOT_APPROVED",
                    "An administrator has to approve you before you can take deliveries.");
        }
        return volunteer;
    }

    private void requireNoProblems(Delivery order) {
        List<DeliveryProblem> problems = store.problems(order);
        if (problems.isEmpty()) {
            return;
        }
        DeliveryProblem first = problems.getFirst();
        String figures = switch (first) {
            case EXCEEDS_DEMAND -> " Outstanding: " + request(order).openQuantity() + ".";
            case INSUFFICIENT_STOCK -> " Available: " + available(order.centreId(), order.itemType()) + ".";
            default -> "";
        };
        throw ApiException.conflict(first.name(), first.message() + figures);
    }

    private long available(String centreId, ItemType itemType) {
        InventoryRecord stock = store.inventory().find(centreId, itemType);
        return stock == null ? 0 : stock.available();
    }

    private ShelterRequest requireRequest(UserProfile user, String requestId) {
        ShelterRequest request = store.requests().find(user.organizationId(), requestId);
        if (request == null || !ShelterAccess.mayUse(user, request.shelterId())) {
            throw ApiException.notFound("Request not found.");
        }
        return request;
    }

    private ShelterRequest request(Delivery d) {
        return store.requests().find(d.organizationId(), d.requestId());
    }

    private Shelter shelter(Delivery d) {
        return store.shelters().find(d.organizationId(), d.shelterId());
    }

    private Volunteer volunteer(Delivery d) {
        return store.volunteers().find(d.organizationId(), d.volunteerId());
    }

    private static String reason(String value) {
        Validator v = new Validator();
        String reason = v.text("reason", value, 5, 500);
        v.throwIfInvalid();
        return reason;
    }

    private static void quantity(Validator v, String field, Integer value) {
        v.range(field, value, 1, MAX_QUANTITY, "Must be a whole number from 1 to 100,000.");
    }

    private static long capacity(Validator v, Integer capacity, Integer quantity) {
        if (capacity == null) {
            return quantity == null ? 0 : quantity;
        }
        quantity(v, "requiredCapacity", capacity);
        if (quantity != null && capacity < quantity) {
            v.reject("requiredCapacity", "Must be at least the delivery quantity.");
        }
        return capacity;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
