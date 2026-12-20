package com.warmmesh.service;

import com.warmmesh.dto.AdjustInventoryRequest;
import com.warmmesh.dto.CentreInventoryResponse;
import com.warmmesh.dto.CentreResponse;
import com.warmmesh.dto.InventoryItemResponse;
import com.warmmesh.dto.InventorySummaryResponse;
import com.warmmesh.dto.InventorySummaryResponse.CategoryStock;
import com.warmmesh.dto.InventorySummaryResponse.CentreStock;
import com.warmmesh.dto.StockTotals;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;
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
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

public final class InventoryService {

    public enum Availability {
        IN_STOCK,
        OUT_OF_STOCK
    }

    private static final int MAX_CHANGE = 100_000;

    private final DynamoGateway gateway;
    private final CentreRepository centres;
    private final InventoryRepository inventory;
    private final AuditRepository audit;
    private final Clock clock;

    public InventoryService(DynamoGateway gateway, CentreRepository centres, InventoryRepository inventory,
                            AuditRepository audit, Clock clock) {
        this.gateway = gateway;
        this.centres = centres;
        this.inventory = inventory;
        this.audit = audit;
        this.clock = clock;
    }

    /** All matching records. The result is bounded by centres x item types, so it is not paged. */
    public List<InventoryItemResponse> list(
            UserProfile actor, String centreId, ItemType itemType, Availability availability) {
        List<Centre> scope = centreId == null
                ? centres.all(actor.organizationId())
                : List.of(requireCentre(actor, centreId));
        return items(scope).stream()
                .filter(i -> itemType == null || i.itemType() == itemType)
                .filter(i -> availability == null || (availability == Availability.IN_STOCK) == (i.available() > 0))
                .toList();
    }

    public CentreInventoryResponse forCentre(UserProfile actor, String centreId) {
        Centre centre = requireCentre(actor, centreId);
        List<InventoryRecord> records = inventory.forCentres(List.of(centreId));
        return new CentreInventoryResponse(
                CentreResponse.of(centre, StockTotals.of(records)), toItems(records, Map.of(centreId, centre)));
    }

    public InventorySummaryResponse summary(UserProfile actor) {
        List<Centre> all = centres.all(actor.organizationId());
        List<InventoryRecord> records = inventory.forCentres(all.stream().map(Centre::centreId).toList());
        Map<ItemType, List<InventoryRecord>> byItem =
                records.stream().collect(Collectors.groupingBy(InventoryRecord::itemType));
        Map<String, List<InventoryRecord>> byCentre =
                records.stream().collect(Collectors.groupingBy(InventoryRecord::centreId));
        return new InventorySummaryResponse(
                StockTotals.of(records),
                all.stream().filter(c -> c.status() == CentreStatus.ACTIVE).count(),
                all.size(),
                Arrays.stream(ItemType.values())
                        .map(t -> new CategoryStock(t, StockTotals.of(byItem.getOrDefault(t, List.of())))).toList(),
                all.stream().map(c -> new CentreStock(c.centreId(), c.name(), c.status(),
                        StockTotals.of(byCentre.getOrDefault(c.centreId(), List.of())))).toList(),
                Timestamps.now(clock));
    }

    /**
     * Corrects the available quantity by a signed amount. The audit event ID is derived from the
     * idempotency key, so the event doubles as the record that this correction was applied.
     */
    public Created<InventoryItemResponse> adjust(
            UserProfile actor, AdjustInventoryRequest request, IdempotencyKey key) {
        Validator v = new Validator();
        String centreId = v.text("centreId", request.centreId(), 1, 64);
        v.required("itemType", request.itemType());
        v.range("change", request.change(), -MAX_CHANGE, MAX_CHANGE,
                "Must be a whole number from -100,000 to 100,000.");
        if (request.change() != null && request.change() == 0) {
            v.reject("change", "The change cannot be zero.");
        }
        String reason = v.text("reason", request.reason(), 5, 500);
        v.throwIfInvalid();

        ItemType itemType = request.itemType();
        String now = Timestamps.now(clock);
        String fingerprint = Ids.fingerprint(centreId, itemType, request.change(), reason);
        AuditEvent event = new AuditEvent(key.deriveId("ADJ"), actor.organizationId(), EntityType.INVENTORY,
                centreId + ":" + itemType, AuditAction.INVENTORY_ADJUSTED, actor.userId(), actor.name(),
                Map.of("centreId", centreId, "itemType", itemType, "change", request.change(), "reason", reason),
                now);
        boolean replayed = false;
        try {
            gateway.transact(List.of(
                    audit.append(event, fingerprint),
                    centres.requireOwned(actor.organizationId(), centreId),
                    inventory.adjust(centreId, itemType, request.change(), now)));
        } catch (TransactionCanceledException e) {
            if (DynamoGateway.conditionFailed(e, 0)) {
                IdempotencyKey.requireSameRequest(audit.requestFingerprint(event.eventId()), fingerprint);
                replayed = true;
            } else if (DynamoGateway.conditionFailed(e, 1)) {
                throw ApiException.notFound("Collection centre not found.");
            } else if (DynamoGateway.conditionFailed(e, 2)) {
                throw refusedAdjustment(inventory.find(centreId, itemType));
            } else {
                throw e;
            }
        }
        return new Created<>(InventoryItemResponse.of(
                inventory.find(centreId, itemType), requireCentre(actor, centreId)), replayed);
    }

    private static ApiException refusedAdjustment(InventoryRecord current) {
        return current == null
                ? ApiException.notFound("This centre has never received that item, so there is nothing to adjust.")
                : ApiException.conflict("INSUFFICIENT_STOCK",
                        "Only " + current.available() + " available; stock cannot go below zero.");
    }

    private Centre requireCentre(UserProfile actor, String centreId) {
        Centre centre = centres.find(actor.organizationId(), centreId);
        if (centre == null) {
            throw ApiException.notFound("Collection centre not found.");
        }
        return centre;
    }

    private List<InventoryItemResponse> items(List<Centre> scope) {
        Map<String, Centre> byId = scope.stream().collect(Collectors.toMap(Centre::centreId, Function.identity()));
        return toItems(inventory.forCentres(byId.keySet()), byId);
    }

    private static List<InventoryItemResponse> toItems(List<InventoryRecord> records, Map<String, Centre> centres) {
        return records.stream()
                .map(r -> InventoryItemResponse.of(r, centres.get(r.centreId())))
                .sorted(Comparator.comparing(InventoryItemResponse::centreName)
                        .thenComparing(InventoryItemResponse::centreId)
                        .thenComparing(InventoryItemResponse::itemType))
                .toList();
    }
}
