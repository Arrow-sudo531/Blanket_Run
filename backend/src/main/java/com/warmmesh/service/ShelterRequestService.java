package com.warmmesh.service;

import com.warmmesh.dto.AuditEventResponse;
import com.warmmesh.dto.CancelSupplyRequest;
import com.warmmesh.dto.CategoryDemand;
import com.warmmesh.dto.CreateSupplyRequests;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.RequestSummaryResponse;
import com.warmmesh.dto.RequestSummaryResponse.StatusCount;
import com.warmmesh.dto.RequestSummaryResponse.UrgencyCount;
import com.warmmesh.dto.SupplyRequestBatch;
import com.warmmesh.dto.SupplyRequestResponse;
import com.warmmesh.dto.UpdateSupplyRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.RequestStatus;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.ShelterRequest;
import com.warmmesh.model.UrgencyLevel;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.ShelterRepository;
import com.warmmesh.repository.ShelterRequestRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;

import static com.warmmesh.service.Changes.or;

/**
 * Records what shelters need. It never reads or writes collection centre inventory: matching demand
 * to stock belongs to allocation and dispatch.
 */
public final class ShelterRequestService {

    private static final int MAX_QUANTITY = 100_000;

    private final DynamoGateway gateway;
    private final ShelterRepository shelters;
    private final ShelterRequestRepository requests;
    private final AuditRepository audit;
    private final Clock clock;
    private final ShelterAccess access;

    public ShelterRequestService(DynamoGateway gateway, ShelterRepository shelters,
                                 ShelterRequestRepository requests, AuditRepository audit, Clock clock) {
        this.gateway = gateway;
        this.shelters = shelters;
        this.requests = requests;
        this.audit = audit;
        this.clock = clock;
        this.access = new ShelterAccess(shelters);
    }

    public Page<SupplyRequestResponse> list(
            UserProfile actor, ShelterRequestRepository.Filter filter, int limit, String cursor) {
        String shelterId = or(filter.shelterId(), ShelterAccess.onlyShelter(actor));
        if (shelterId != null) {
            access.require(actor, shelterId);
        }
        Page<ShelterRequest> page = requests.page(actor.organizationId(), new ShelterRequestRepository.Filter(
                shelterId, filter.status(), filter.itemType(), filter.urgency(), filter.from(), filter.to()),
                limit, cursor);
        Map<String, Shelter> byId = shelters.findAll(page.items().stream().map(ShelterRequest::shelterId).toList());
        return new Page<>(page.items().stream()
                .map(r -> SupplyRequestResponse.of(r, byId.get(r.shelterId()))).toList(), page.nextCursor());
    }

    public SupplyRequestResponse get(UserProfile actor, String requestId) {
        return withShelter(require(actor, requestId));
    }

    public Page<AuditEventResponse> history(UserProfile actor, String requestId, int limit, String cursor) {
        require(actor, requestId);
        var page = audit.page(actor.organizationId(),
                new AuditRepository.Filter(Set.of(), requestId, null, null, null, null), limit, cursor);
        return new Page<>(page.items().stream().map(AuditEventResponse::of).toList(), page.nextCursor());
    }

    public RequestSummaryResponse summary(UserProfile actor) {
        String shelterId = ShelterAccess.onlyShelter(actor);
        List<ShelterRequest> active;
        Map<RequestStatus, Long> closed = new LinkedHashMap<>();
        if (shelterId == null) {
            active = requests.active(actor.organizationId());
            Arrays.stream(RequestStatus.values()).filter(s -> !s.isActive())
                    .forEach(s -> closed.put(s, requests.count(actor.organizationId(), s)));
        } else {
            access.require(actor, shelterId);
            List<ShelterRequest> all = requests.ofShelter(shelterId);
            active = all.stream().filter(r -> r.status().isActive()).toList();
            Arrays.stream(RequestStatus.values()).filter(s -> !s.isActive())
                    .forEach(s -> closed.put(s, all.stream().filter(r -> r.status() == s).count()));
        }
        return new RequestSummaryResponse(
                active.size(),
                active.stream().mapToLong(ShelterRequest::openQuantity).sum(),
                Arrays.stream(RequestStatus.values()).map(s -> new StatusCount(s, closed.containsKey(s)
                        ? closed.get(s) : active.stream().filter(r -> r.status() == s).count())).toList(),
                Arrays.stream(UrgencyLevel.values()).map(u -> new UrgencyCount(u,
                        active.stream().filter(r -> r.urgency() == u).count())).toList(),
                CategoryDemand.of(active),
                Timestamps.now(clock));
    }

    /**
     * Stores one request for each item, with its audit event, in one transaction. IDs are derived
     * from the idempotency key and the item's position, so a retry always collides with the first
     * request of the original submission.
     */
    public Created<SupplyRequestBatch> create(Caller caller, CreateSupplyRequests request, IdempotencyKey key) {
        UserProfile actor = caller.user();
        Validator v = new Validator();
        String shelterId = v.text("shelterId", request.shelterId(), 1, 64);
        List<CreateSupplyRequests.Item> items = or(request.items(), List.of());
        if (items.isEmpty()) {
            v.reject("items", "Request at least one item.");
        }
        ShelterService.requireDistinct(v, "items", items, CreateSupplyRequests.Item::itemType);
        for (int i = 0; i < items.size(); i++) {
            v.required("items." + i + ".itemType", items.get(i).itemType());
            quantity(v, "items." + i + ".requestedQuantity", items.get(i).requestedQuantity());
        }
        v.required("urgency", request.urgency());
        String requiredBy = isBlank(request.requiredBy()) ? null
                : v.futureInstant("requiredBy", request.requiredBy(), clock);
        String reason = v.text("reason", request.reason(), 5, 500);
        String notes = v.optionalText("notes", request.notes(), 1000);
        v.throwIfInvalid();

        String batchId = key.deriveId("BAT");
        List<String> ids = IntStream.range(0, items.size()).mapToObj(i -> Ids.derived("REQ", batchId, "" + i)).toList();
        String fingerprint = Ids.fingerprint(request);
        Shelter shelter = access.require(actor, shelterId);
        String now = Timestamps.now(clock);
        List<TransactWriteItem> writes = new ArrayList<>();
        List<ShelterRequest> created = new ArrayList<>();
        for (int i = 0; i < items.size(); i++) {
            long quantity = items.get(i).requestedQuantity();
            ShelterRequest r = new ShelterRequest(ids.get(i), batchId, actor.organizationId(), shelterId,
                    items.get(i).itemType(), quantity, quantity, 0, 0, request.urgency(), requiredBy, reason, notes,
                    RequestStatus.OPEN, actor.userId(), actor.name(), actor.userId(), actor.name(), now, now, 1);
            created.add(r);
            writes.add(requests.create(r, fingerprint));
        }
        writes.add(shelters.requireActive(actor.organizationId(), shelterId));
        for (ShelterRequest r : created) {
            Map<String, Object> details = new LinkedHashMap<>(Map.of("itemType", r.itemType(),
                    "requestedQuantity", r.requestedQuantity(), "urgency", r.urgency(), "reason", reason,
                    "requestBatchId", batchId));
            details.put("requiredBy", requiredBy);
            writes.add(audit.append(caller.event(Ids.derived("EVT", r.requestId()), EntityType.SHELTER_REQUEST,
                    r.requestId(), AuditAction.REQUEST_CREATED, shelter, details, now), null));
        }
        try {
            gateway.transact(writes);
        } catch (TransactionCanceledException e) {
            // Checked first: a retry must succeed even if the shelter was deactivated in between.
            if (DynamoGateway.conditionFailed(e, 0)) {
                IdempotencyKey.requireSameRequest(requests.requestFingerprint(ids.getFirst()), fingerprint);
                return new Created<>(batch(batchId, requests.findAll(ids), shelter), true);
            }
            if (DynamoGateway.conditionFailed(e, items.size())) {
                throw shelterInactive();
            }
            throw e;
        }
        return new Created<>(batch(batchId, created, shelter), false);
    }

    /**
     * Changes an active request and recalculates what is still outstanding. Quantities that are
     * already committed or fulfilled cannot be undone here.
     */
    public SupplyRequestResponse update(Caller caller, String requestId, UpdateSupplyRequest request) {
        ShelterRequest before = require(caller.user(), requestId);
        Validator v = new Validator();
        if (request.requestedQuantity() != null) {
            quantity(v, "requestedQuantity", request.requestedQuantity());
        }
        String requiredBy = before.requiredBy();
        if (request.requiredBy() != null) {
            requiredBy = isBlank(request.requiredBy()) ? null : deadline(v, request.requiredBy(), before.requiredBy());
        }
        String reason = v.text("reason", or(request.reason(), before.reason()), 5, 500);
        String notes = v.optionalText("notes", or(request.notes(), before.notes()), 1000);
        v.throwIfInvalid();
        Changes.requireVersion(request.version(), before.version());
        requireActive(before);

        long requested = request.requestedQuantity() == null
                ? before.requestedQuantity() : request.requestedQuantity();
        long settled = before.committedQuantity() + before.fulfilledQuantity();
        if (requested < settled) {
            throw ApiException.conflict("QUANTITY_BELOW_COMMITTED", settled + " of this request "
                    + (settled == 1 ? "is" : "are") + " already committed or delivered, so it cannot be reduced below that. "
                    + "Report the lower need instead, so that the deliveries are reviewed.");
        }
        ShelterRequest after = changed(caller, before, requested, requested - settled,
                or(request.urgency(), before.urgency()), requiredBy, reason, notes,
                RequestStatus.of(requested, before.committedQuantity(), before.fulfilledQuantity()));
        Changes changes = new Changes()
                .compare("requestedQuantity", before.requestedQuantity(), after.requestedQuantity())
                .compare("openQuantity", before.openQuantity(), after.openQuantity())
                .compare("urgency", before.urgency(), after.urgency())
                .compare("requiredBy", before.requiredBy(), after.requiredBy())
                .compare("reason", before.reason(), after.reason())
                .compare("notes", before.notes(), after.notes())
                .compare("status", before.status(), after.status());
        if (changes.isEmpty()) {
            return withShelter(before);
        }
        Shelter shelter = access.require(caller.user(), before.shelterId());
        try {
            gateway.transact(List.of(
                    requests.update(after, before.version()),
                    shelters.requireActive(shelter.organizationId(), shelter.shelterId()),
                    audit.append(caller.event(Ids.random("EVT"), EntityType.SHELTER_REQUEST, requestId,
                            AuditAction.REQUEST_UPDATED, shelter,
                            Map.of("itemType", after.itemType(), "changes", changes.toMap()), after.updatedAt()), null)));
        } catch (TransactionCanceledException e) {
            if (DynamoGateway.conditionFailed(e, 0)) {
                throw Changes.stale();
            }
            throw DynamoGateway.conditionFailed(e, 1) ? shelterInactive() : e;
        }
        return SupplyRequestResponse.of(after, shelter);
    }

    /**
     * Closes a request that nothing has been committed to. Its quantities stay as they were. The
     * audit event ID is derived from the idempotency key, so the event doubles as the record that
     * this cancellation was applied.
     */
    public Created<SupplyRequestResponse> cancel(
            Caller caller, String requestId, CancelSupplyRequest request, IdempotencyKey key) {
        ShelterRequest before = require(caller.user(), requestId);
        Validator v = new Validator();
        String reason = v.optionalText("reason", request.reason(), 500);
        v.throwIfInvalid();
        String eventId = key.deriveId("EVT");
        String fingerprint = Ids.fingerprint(requestId, request);
        String earlier = audit.requestFingerprint(eventId);
        if (earlier != null) {
            IdempotencyKey.requireSameRequest(earlier, fingerprint);
            return new Created<>(withShelter(before), true);
        }
        Changes.requireVersion(request.version(), before.version());
        requireActive(before);
        if (before.committedQuantity() + before.fulfilledQuantity() > 0) {
            throw ApiException.conflict("REQUEST_COMMITTED",
                    "Supplies are already committed to this request, so it cannot be cancelled here.");
        }
        ShelterRequest after = changed(caller, before, before.requestedQuantity(), before.openQuantity(),
                before.urgency(), before.requiredBy(), before.reason(), before.notes(), RequestStatus.CANCELLED);
        Shelter shelter = access.require(caller.user(), before.shelterId());
        Map<String, Object> details = new LinkedHashMap<>(
                Map.of("itemType", before.itemType(), "requestedQuantity", before.requestedQuantity()));
        details.put("reason", reason);
        details.put("changes", new Changes().compare("status", before.status(), after.status()).toMap());
        try {
            gateway.transact(List.of(
                    requests.update(after, before.version()),
                    audit.append(caller.event(eventId, EntityType.SHELTER_REQUEST, requestId,
                            AuditAction.REQUEST_CANCELLED, shelter, details, after.updatedAt()), fingerprint)));
        } catch (TransactionCanceledException e) {
            throw DynamoGateway.conditionFailed(e, 0) ? Changes.stale() : e;
        }
        return new Created<>(SupplyRequestResponse.of(after, shelter), false);
    }

    private ShelterRequest require(UserProfile actor, String requestId) {
        ShelterRequest request = requests.find(actor.organizationId(), requestId);
        if (request == null || !ShelterAccess.mayUse(actor, request.shelterId())) {
            throw ApiException.notFound("Request not found.");
        }
        return request;
    }

    private SupplyRequestResponse withShelter(ShelterRequest request) {
        return SupplyRequestResponse.of(request, shelters.find(request.organizationId(), request.shelterId()));
    }

    private ShelterRequest changed(Caller caller, ShelterRequest r, long requested, long open, UrgencyLevel urgency,
                                   String requiredBy, String reason, String notes, RequestStatus status) {
        return new ShelterRequest(r.requestId(), r.requestBatchId(), r.organizationId(), r.shelterId(), r.itemType(),
                requested, open, r.committedQuantity(), r.fulfilledQuantity(), urgency, requiredBy, reason, notes,
                status, r.createdBy(), r.createdByName(), caller.user().userId(), caller.user().name(),
                r.createdAt(), Timestamps.now(clock), r.version() + 1);
    }

    /** A deadline that has passed may stay as it is, but a new one has to be in the future. */
    private String deadline(Validator v, String requested, String current) {
        return requested.equals(current) ? current : v.futureInstant("requiredBy", requested, clock);
    }

    private static void requireActive(ShelterRequest request) {
        if (!request.status().isActive()) {
            throw ApiException.conflict("REQUEST_CLOSED", "This request is "
                    + request.status().name().toLowerCase(Locale.ROOT) + " and can no longer be changed.");
        }
    }

    private static SupplyRequestBatch batch(String batchId, List<ShelterRequest> requests, Shelter shelter) {
        return new SupplyRequestBatch(batchId,
                requests.stream().map(r -> SupplyRequestResponse.of(r, shelter)).toList());
    }

    private static void quantity(Validator v, String field, Integer value) {
        v.range(field, value, 1, MAX_QUANTITY, "Must be a whole number from 1 to 100,000.");
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static ApiException shelterInactive() {
        return ApiException.conflict("SHELTER_INACTIVE",
                "This shelter is inactive, so its requests cannot be added to or changed.");
    }
}
