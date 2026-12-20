package com.warmmesh.service;

import com.warmmesh.dto.Page;
import com.warmmesh.dto.ProposeReallocationRequest;
import com.warmmesh.dto.ReallocationPlanResponse;
import com.warmmesh.dto.ReasonRequest;
import com.warmmesh.dto.VersionedRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryIssue;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.ReallocationPlan;
import com.warmmesh.model.ReallocationPlan.Destination;
import com.warmmesh.model.ReallocationPlan.Status;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.ShelterStatus;
import com.warmmesh.model.UserProfile;
import com.warmmesh.model.Volunteer;
import com.warmmesh.repository.ReallocationPlanRepository;
import com.warmmesh.service.DispatchStore.Step;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Stream;

import static com.warmmesh.service.DispatchStore.requireNoPlan;
import static com.warmmesh.service.DispatchStore.requireState;

/**
 * New destinations for supplies that have already been collected. An administrator chooses them, and
 * the volunteer who has the supplies accepts. Only then do commitments move: the original delivery is
 * superseded by one delivery for each destination. Stock stays in transit throughout.
 */
public final class ReallocationService {

    private static final int MAX_DESTINATIONS = 5;

    private final DispatchStore store;
    private final ReallocationPlanRepository plans;

    public ReallocationService(DispatchStore store, ReallocationPlanRepository plans) {
        this.store = store;
        this.plans = plans;
    }

    public Page<ReallocationPlanResponse> list(
            UserProfile actor, String deliveryId, Status status, int limit, String cursor) {
        Page<ReallocationPlan> page = plans.page(actor.organizationId(), deliveryId, status, limit, cursor);
        return new Page<>(views(page.items()), page.nextCursor());
    }

    public ReallocationPlanResponse get(UserProfile user, String planId) {
        return view(require(user, planId));
    }

    /** Holds the delivery under review until the plan is accepted or withdrawn. */
    public Created<ReallocationPlanResponse> propose(
            Caller caller, ProposeReallocationRequest body, IdempotencyKey key) {
        UserProfile actor = caller.user();
        List<ProposeReallocationRequest.Destination> wanted =
                body.destinations() == null ? List.of() : body.destinations();
        Validator v = new Validator();
        String deliveryId = v.text("deliveryId", body.deliveryId(), 1, 64);
        String reason = v.text("reason", body.reason(), 5, 500);
        if (wanted.isEmpty() || wanted.size() > MAX_DESTINATIONS) {
            v.reject("destinations", "Choose from 1 to " + MAX_DESTINATIONS + " destinations.");
        }
        if (wanted.stream().map(ProposeReallocationRequest.Destination::requestId).distinct().count() < wanted.size()) {
            v.reject("destinations", "Choose each request only once.");
        }
        for (int i = 0; i < wanted.size(); i++) {
            v.text("destinations." + i + ".requestId", wanted.get(i).requestId(), 1, 64);
            v.range("destinations." + i + ".quantity", wanted.get(i).quantity(), 1, 100_000,
                    "Must be a whole number, 1 or more.");
        }
        v.throwIfInvalid();

        String planId = key.deriveId("RPL");
        Created<ReallocationPlan> created = store.run(key, Ids.fingerprint("propose", body),
                () -> require(actor, planId), eventId -> {
            Delivery before = store.require(actor, deliveryId);
            requireState(before, body.version(), "reallocated",
                    DeliveryStatus.IN_TRANSIT, DeliveryStatus.REQUIRES_REVIEW);
            requireNoPlan(before);
            if (!before.collected()) {
                throw ApiException.conflict("NOT_COLLECTED",
                        "The supplies are still at the centre. Change or cancel the delivery instead.");
            }
            List<Destination> destinations = checked(before, wanted, planId);
            String now = store.now();
            Delivery after = before.with(now, d -> {
                d.status = DeliveryStatus.REQUIRES_REVIEW;
                d.openPlanId = planId;
                d.issue = before.issue() != null ? before.issue()
                        : new DeliveryIssue(DeliveryIssue.Kind.REALLOCATION, reason, null, actor.name(), now);
            });
            ReallocationPlan plan = new ReallocationPlan(planId, actor.organizationId(), deliveryId, after.version(),
                    before.shelterId(), before.requestId(), before.itemType(), before.quantity(), destinations,
                    reason, Status.PROPOSED, actor.userId(), actor.name(), now, null, null, null, null, 1);
            return new Step<>(plan, List.of(store.deliveries().update(after, before.version()), plans.create(plan)),
                    store.event(eventId, caller, AuditAction.REALLOCATION_PROPOSED, after, details(plan), now));
        });
        return new Created<>(view(created.value()), created.replayed());
    }

    /** The delivery stays under review, so that the administrator can decide again. */
    public Created<ReallocationPlanResponse> withdraw(
            Caller caller, String planId, VersionedRequest body, IdempotencyKey key) {
        return drop(caller, planId, body.version(), key, Ids.fingerprint("withdraw", planId, body), null);
    }

    /** The volunteer cannot follow the plan. Nothing moves, and the administrator has to decide again. */
    public Created<ReallocationPlanResponse> decline(
            Caller caller, String planId, ReasonRequest body, IdempotencyKey key) {
        Validator v = new Validator();
        String reason = v.text("reason", body.reason(), 5, 500);
        v.throwIfInvalid();
        return drop(caller, planId, body.version(), key, Ids.fingerprint("decline", planId, body), reason);
    }

    /** @param declineReason null when an administrator withdraws the plan */
    private Created<ReallocationPlanResponse> drop(Caller caller, String planId, Long version, IdempotencyKey key,
                                                   String fingerprint, String declineReason) {
        boolean declined = declineReason != null;
        Created<ReallocationPlan> result = store.run(key, fingerprint,
                () -> require(caller.user(), planId), eventId -> {
            ReallocationPlan before = requireOpen(caller.user(), planId, version);
            Delivery delivery = store.require(caller.user(), before.deliveryId());
            String now = store.now();
            ReallocationPlan after =
                    closed(before, declined ? Status.DECLINED : Status.WITHDRAWN, declineReason, now);
            Map<String, Object> details = new LinkedHashMap<>(details(before));
            if (declined) {
                details.put("declineReason", declineReason);
            }
            return new Step<>(after, List.of(
                    plans.update(after, before.version()),
                    store.deliveries().update(delivery.with(now, d -> d.openPlanId = null), delivery.version())),
                    store.event(eventId, caller, declined ? AuditAction.REALLOCATION_DECLINED
                            : AuditAction.REALLOCATION_WITHDRAWN, delivery, details, now));
        });
        return new Created<>(view(result.value()), result.replayed());
    }

    /** Only the volunteer who has the supplies can accept. Demand is checked again at that moment. */
    public Created<ReallocationPlanResponse> accept(
            Caller caller, String planId, VersionedRequest body, IdempotencyKey key) {
        UserProfile user = caller.user();
        Created<ReallocationPlan> result = store.run(key, Ids.fingerprint("accept", planId, body),
                () -> require(user, planId), eventId -> {
            ReallocationPlan plan = requireOpen(user, planId, body.version());
            Delivery original = store.require(user, plan.deliveryId());
            if (original.version() != plan.originalDeliveryVersion() || !planId.equals(original.openPlanId())) {
                throw ApiException.conflict("PLAN_OUTDATED",
                        "The delivery has changed since this plan was made. Ask for a new plan.");
            }
            String now = store.now();
            List<TransactWriteItem> writes = new ArrayList<>();
            ReallocationPlan applied = closed(plan, Status.APPLIED, null, now);
            writes.add(plans.update(applied, plan.version()));
            Delivery superseded = original.with(now, d -> {
                d.status = DeliveryStatus.SUPERSEDED;
                d.issue = null;
                d.openPlanId = null;
                d.openDiscrepancyId = null;
                d.closedAt = now;
                d.closeReason = plan.reason();
            });
            writes.add(store.deliveries().update(superseded, original.version()));
            store.closeDiscrepancy(writes, caller, original, Discrepancy.Resolution.REASSIGNED, plan.reason(), now);

            Volunteer volunteer = store.volunteer(user);
            List<String> active = Stream.concat(
                    volunteer.activeDeliveryIds().stream().filter(id -> !id.equals(original.deliveryId())),
                    plan.destinations().stream().map(Destination::deliveryId)).toList();
            writes.add(store.volunteers().update(volunteer.withDeliveries(active, now), volunteer.version()));

            Map<String, Long> change = new LinkedHashMap<>();
            change.put(original.requestId(), -original.quantity());
            Set<String> shelterIds = new TreeSet<>();
            for (Destination d : plan.destinations()) {
                change.merge(d.requestId(), d.quantity(), Long::sum);
                shelterIds.add(d.shelterId());
                ShelterRequest request = request(user, d.requestId());
                writes.add(store.deliveries().create(child(original, plan, d, request, now)));
                writes.add(store.audit().append(store.event(Ids.random("EVT"), caller, AuditAction.DELIVERY_CREATED,
                        child(original, plan, d, request, now),
                        Map.of("parentDeliveryId", original.deliveryId()), now), null));
            }
            shelterIds.forEach(id -> writes.add(store.shelters().requireActive(user.organizationId(), id)));
            change.forEach((requestId, quantity) -> {
                ShelterRequest request = request(user, requestId);
                Shelter shelter = store.shelters().find(user.organizationId(), request.shelterId());
                boolean possible = quantity <= 0 || request.status().isActive() && request.openQuantity() >= quantity
                        && shelter.status() == ShelterStatus.ACTIVE;
                if (!possible) {
                    throw ApiException.conflict("DESTINATION_UNAVAILABLE",
                            shelter.name() + " no longer needs this many. Ask for a new plan.");
                }
                store.commitDemand(writes, caller, shelter, request, quantity, original.deliveryId(), now);
            });
            return new Step<>(applied, writes, store.event(eventId, caller, AuditAction.REALLOCATION_APPLIED,
                    superseded, details(plan), now));
        });
        return new Created<>(view(result.value()), result.replayed());
    }

    /** Same volunteer, same supplies, same pickup; a new destination. */
    private static Delivery child(
            Delivery original, ReallocationPlan plan, Destination d, ShelterRequest request, String now) {
        return new Delivery(d.deliveryId(), original.organizationId(), original.centreId(), d.shelterId(),
                d.requestId(), original.volunteerId(), original.itemType(), d.quantity(), d.quantity(),
                request.urgency(), request.requiredBy(), original.pickupInstructions(), null, null,
                DeliveryStatus.IN_TRANSIT, null, null, original.deliveryId(), plan.proposedBy(),
                plan.proposedByName(), now, original.claimedAt(), original.pickedUpAt(), original.pickedUpByName(),
                null, null, null, null, null, null, null, null, now, 1);
    }

    private List<Destination> checked(
            Delivery delivery, List<ProposeReallocationRequest.Destination> wanted, String planId) {
        Validator v = new Validator();
        List<Destination> destinations = new ArrayList<>();
        for (int i = 0; i < wanted.size(); i++) {
            String field = "destinations." + i + ".";
            int quantity = wanted.get(i).quantity();
            ShelterRequest request =
                    store.requests().find(delivery.organizationId(), wanted.get(i).requestId());
            if (request == null) {
                v.reject(field + "requestId", "Supply request not found.");
                continue;
            }
            boolean original = request.requestId().equals(delivery.requestId());
            Shelter shelter = store.shelters().find(delivery.organizationId(), request.shelterId());
            if (request.itemType() != delivery.itemType()) {
                v.reject(field + "requestId", "This request is for a different item.");
            } else if (!request.status().isActive() || shelter.status() != ShelterStatus.ACTIVE) {
                v.reject(field + "requestId", "This request is closed, or its shelter is inactive.");
            } else if (!original && request.openQuantity() < quantity) {
                v.reject(field + "quantity", "Only " + request.openQuantity() + " are outstanding.");
            }
            destinations.add(new Destination(request.shelterId(), request.requestId(), quantity,
                    Ids.derived("DEL", planId, "" + i)));
        }
        v.throwIfInvalid();
        long total = destinations.stream().mapToLong(Destination::quantity).sum();
        if (total != delivery.quantity()) {
            v.reject("destinations", "The quantities add up to " + total + ", but " + delivery.quantity()
                    + " are in transit.");
        } else if (destinations.size() == 1 && destinations.getFirst().requestId().equals(delivery.requestId())) {
            v.reject("destinations", "This is the current destination.");
        }
        v.throwIfInvalid();
        return destinations;
    }

    private ReallocationPlan require(UserProfile user, String planId) {
        ReallocationPlan plan = plans.find(user.organizationId(), planId);
        if (plan == null) {
            throw ApiException.notFound("Reallocation plan not found.");
        }
        store.require(user, plan.deliveryId());
        return plan;
    }

    private ReallocationPlan requireOpen(UserProfile user, String planId, Long version) {
        ReallocationPlan plan = require(user, planId);
        if (plan.status() != Status.PROPOSED) {
            throw ApiException.conflict("PLAN_CLOSED", "This plan has already been "
                    + (plan.status() == Status.APPLIED ? "accepted" : plan.status().name().toLowerCase(Locale.ROOT))
                    + ".");
        }
        Changes.requireVersion(version, plan.version());
        return plan;
    }

    private ShelterRequest request(UserProfile user, String requestId) {
        return store.requests().find(user.organizationId(), requestId);
    }

    private static ReallocationPlan closed(ReallocationPlan p, Status status, String declineReason, String now) {
        String applied = status == Status.APPLIED ? now : null;
        return new ReallocationPlan(p.planId(), p.organizationId(), p.deliveryId(), p.originalDeliveryVersion(),
                p.originalShelterId(), p.originalRequestId(), p.itemType(), p.quantity(), p.destinations(),
                p.reason(), status, p.proposedBy(), p.proposedByName(), p.createdAt(), applied, applied, now,
                declineReason, p.version() + 1);
    }

    private Map<String, Object> details(ReallocationPlan plan) {
        Map<String, Shelter> shelters =
                store.shelters().findAll(plan.destinations().stream().map(Destination::shelterId).toList());
        return Map.of("planId", plan.planId(), "reason", plan.reason(),
                "destinations", plan.destinations().stream().map(d -> Map.of(
                        "shelterName", shelters.get(d.shelterId()).name(), "quantity", d.quantity(),
                        "deliveryId", d.deliveryId())).toList());
    }

    private ReallocationPlanResponse view(ReallocationPlan plan) {
        return views(List.of(plan)).getFirst();
    }

    private List<ReallocationPlanResponse> views(List<ReallocationPlan> list) {
        Map<String, Shelter> shelters = store.shelters().findAll(list.stream().flatMap(p -> Stream.concat(
                Stream.of(p.originalShelterId()), p.destinations().stream().map(Destination::shelterId))).toList());
        return list.stream().map(p -> ReallocationPlanResponse.of(p, shelters)).toList();
    }
}
