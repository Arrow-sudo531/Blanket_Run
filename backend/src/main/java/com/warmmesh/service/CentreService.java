package com.warmmesh.service;

import com.warmmesh.dto.CentreResponse;
import com.warmmesh.dto.CreateCentreRequest;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.StockTotals;
import com.warmmesh.dto.UpdateCentreRequest;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.PickupHours;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.CentreRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.InventoryRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import com.warmmesh.util.Validator;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/** Collection centres. Centres are deactivated, never deleted, so their records keep their context. */
public final class CentreService {

    private final DynamoGateway gateway;
    private final CentreRepository centres;
    private final InventoryRepository inventory;
    private final AuditRepository audit;
    private final Clock clock;

    public CentreService(DynamoGateway gateway, CentreRepository centres, InventoryRepository inventory,
                         AuditRepository audit, Clock clock) {
        this.gateway = gateway;
        this.centres = centres;
        this.inventory = inventory;
        this.audit = audit;
        this.clock = clock;
    }

    /** @param status null for any; a filtered page may hold fewer than {@code limit} centres */
    public Page<CentreResponse> list(UserProfile actor, CentreStatus status, int limit, String cursor) {
        Page<Centre> page = centres.page(actor.organizationId(), limit, cursor);
        List<Centre> matching = page.items().stream()
                .filter(c -> status == null || c.status() == status).toList();
        Map<String, List<InventoryRecord>> stock = inventory
                .forCentres(matching.stream().map(Centre::centreId).toList()).stream()
                .collect(Collectors.groupingBy(InventoryRecord::centreId));
        return new Page<>(matching.stream()
                .map(c -> CentreResponse.of(c, StockTotals.of(stock.getOrDefault(c.centreId(), List.of()))))
                .toList(), page.nextCursor());
    }

    public CentreResponse get(UserProfile actor, String centreId) {
        return withStock(require(actor, centreId));
    }

    public Created<CentreResponse> create(UserProfile actor, CreateCentreRequest request, IdempotencyKey key) {
        String now = Timestamps.now(clock);
        Centre centre = validated(new Centre(key.deriveId("CTR"), actor.organizationId(), request.name(),
                request.address(), orNaN(request.latitude()), orNaN(request.longitude()),
                request.coordinatorName(), request.contactNumber(), request.pickupHours(),
                CentreStatus.ACTIVE, 1, now, now));
        String fingerprint = Ids.fingerprint(centre.name(), centre.address(), centre.latitude(),
                centre.longitude(), centre.coordinatorName(), centre.contactNumber(), centre.pickupHours());
        AuditEvent event = new AuditEvent(Ids.derived("EVT", centre.centreId()), actor.organizationId(),
                EntityType.COLLECTION_CENTRE, centre.centreId(), AuditAction.CENTRE_CREATED,
                actor.userId(), actor.name(), Map.of("centreName", centre.name()), now);
        try {
            gateway.transact(List.of(centres.create(centre, fingerprint), audit.append(event, null)));
            return new Created<>(CentreResponse.of(centre, StockTotals.of(List.of())), false);
        } catch (TransactionCanceledException e) {
            if (!DynamoGateway.conditionFailed(e, 0)) {
                throw e;
            }
            IdempotencyKey.requireSameRequest(centres.requestFingerprint(centre.centreId()), fingerprint);
            return new Created<>(get(actor, centre.centreId()), true);
        }
    }

    public CentreResponse update(UserProfile actor, String centreId, UpdateCentreRequest request) {
        Centre before = require(actor, centreId);
        if (request.version() != null && request.version() != before.version()) {
            throw staleVersion();
        }
        String now = Timestamps.now(clock);
        Centre after = validated(new Centre(centreId, before.organizationId(),
                or(request.name(), before.name()),
                or(request.address(), before.address()),
                or(request.latitude(), before.latitude()),
                or(request.longitude(), before.longitude()),
                or(request.coordinatorName(), before.coordinatorName()),
                or(request.contactNumber(), before.contactNumber()),
                or(request.pickupHours(), before.pickupHours()),
                or(request.status(), before.status()),
                before.version() + 1, before.createdAt(), now));

        Map<String, Object> changes = changes(before, after);
        if (changes.isEmpty()) {
            return withStock(before);
        }
        AuditEvent event = new AuditEvent(Ids.random("EVT"), actor.organizationId(),
                EntityType.COLLECTION_CENTRE, centreId, AuditAction.CENTRE_UPDATED,
                actor.userId(), actor.name(), Map.of("centreName", after.name(), "changes", changes), now);
        try {
            gateway.transact(List.of(centres.update(after, before.version()), audit.append(event, null)));
        } catch (TransactionCanceledException e) {
            throw DynamoGateway.conditionFailed(e, 0) ? staleVersion() : e;
        }
        return withStock(after);
    }

    private Centre require(UserProfile actor, String centreId) {
        Centre centre = centres.find(actor.organizationId(), centreId);
        if (centre == null) {
            throw ApiException.notFound("Collection centre not found.");
        }
        return centre;
    }

    private CentreResponse withStock(Centre centre) {
        return CentreResponse.of(centre, StockTotals.of(inventory.forCentres(List.of(centre.centreId()))));
    }

    private static Centre validated(Centre c) {
        Validator v = new Validator();
        String name = v.text("name", c.name(), 2, 120);
        String address = v.text("address", c.address(), 5, 300);
        v.range("latitude", c.latitude(), -90, 90, "Must be between -90 and 90.");
        v.range("longitude", c.longitude(), -180, 180, "Must be between -180 and 180.");
        String coordinator = v.text("coordinatorName", c.coordinatorName(), 2, 120);
        String contact = v.phone("contactNumber", c.contactNumber());
        v.hours("pickupHours", c.pickupHours());
        v.throwIfInvalid();
        return new Centre(c.centreId(), c.organizationId(), name, address, c.latitude(), c.longitude(),
                coordinator, contact, c.pickupHours(), c.status(), c.version(), c.createdAt(), c.updatedAt());
    }

    /** Before and after values by field. Personal details are noted as changed but not copied. */
    private static Map<String, Object> changes(Centre before, Centre after) {
        Map<String, Object> changes = new LinkedHashMap<>();
        compare(changes, "name", before.name(), after.name());
        compare(changes, "address", before.address(), after.address());
        compare(changes, "latitude", before.latitude(), after.latitude());
        compare(changes, "longitude", before.longitude(), after.longitude());
        compare(changes, "pickupHours", hours(before.pickupHours()), hours(after.pickupHours()));
        compare(changes, "status", before.status().name(), after.status().name());
        if (!before.coordinatorName().equals(after.coordinatorName())) {
            changes.put("coordinatorName", Map.of("redacted", true));
        }
        if (!before.contactNumber().equals(after.contactNumber())) {
            changes.put("contactNumber", Map.of("redacted", true));
        }
        return changes;
    }

    private static void compare(Map<String, Object> changes, String field, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.put(field, Map.of("from", before, "to", after));
        }
    }

    private static String hours(PickupHours hours) {
        return hours.open() + "-" + hours.close();
    }

    private static ApiException staleVersion() {
        return ApiException.conflict("STALE_VERSION",
                "Someone else changed this centre. Reload it and apply your changes again.");
    }

    private static <T> T or(T requested, T current) {
        return requested == null ? current : requested;
    }

    /** NaN fails the range check, which reports a missing coordinate against its field. */
    private static double orNaN(Double value) {
        return value == null ? Double.NaN : value;
    }
}
