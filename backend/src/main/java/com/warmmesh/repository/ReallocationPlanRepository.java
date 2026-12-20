package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.ReallocationPlan;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.List;
import java.util.Map;
import java.util.Set;

public final class ReallocationPlanRepository {

    private final String table;
    private final RecordTable<ReallocationPlan> plans;

    public ReallocationPlanRepository(DynamoGateway gateway, String table) {
        this.table = table;
        this.plans = new RecordTable<>(gateway, table, "planId", Set.of("acceptedAt", "appliedAt", "closedAt", "declineReason"),
                ReallocationPlanRepository::toItem, ReallocationPlanRepository::fromItem);
    }

    /** Null when the plan does not exist or belongs to another organization. */
    public ReallocationPlan find(String organizationId, String planId) {
        ReallocationPlan plan = plans.find(planId);
        return plan != null && plan.organizationId().equals(organizationId) ? plan : null;
    }

    /** Newest first. Null filters mean "any"; a filtered page may hold fewer than {@code limit} plans. */
    public Page<ReallocationPlan> page(
            String organizationId, String deliveryId, ReallocationPlan.Status status, int limit, String cursor) {
        Page<ReallocationPlan> page = plans.page(deliveryId == null
                ? new QuerySpec(table, "organizationId-createdAt-index", "organizationId", organizationId)
                : new QuerySpec(table, "deliveryId-createdAt-index", "deliveryId", deliveryId), limit, cursor);
        return new Page<>(page.items().stream().filter(p -> p.organizationId().equals(organizationId)
                && (status == null || p.status() == status)).toList(), page.nextCursor());
    }

    public TransactWriteItem create(ReallocationPlan plan) {
        return plans.create(plan, "");
    }

    public TransactWriteItem update(ReallocationPlan plan, long expectedVersion) {
        return plans.update(plan, expectedVersion);
    }

    private static Map<String, AttributeValue> toItem(ReallocationPlan p) {
        return Attributes.item(
                "planId", p.planId(),
                "organizationId", p.organizationId(),
                "deliveryId", p.deliveryId(),
                "originalDeliveryVersion", p.originalDeliveryVersion(),
                "originalShelterId", p.originalShelterId(),
                "originalRequestId", p.originalRequestId(),
                "itemType", p.itemType(),
                "quantity", p.quantity(),
                "destinations", p.destinations().stream().map(d -> Map.of("shelterId", d.shelterId(),
                        "requestId", d.requestId(), "quantity", d.quantity(), "deliveryId", d.deliveryId())).toList(),
                "reason", p.reason(),
                "status", p.status(),
                "proposedBy", p.proposedBy(),
                "proposedByName", p.proposedByName(),
                "createdAt", p.createdAt(),
                "acceptedAt", p.acceptedAt(),
                "appliedAt", p.appliedAt(),
                "closedAt", p.closedAt(),
                "declineReason", p.declineReason(),
                "version", p.version());
    }

    private static ReallocationPlan fromItem(Map<String, AttributeValue> item) {
        List<ReallocationPlan.Destination> destinations = item.get("destinations").l().stream()
                .map(AttributeValue::m)
                .map(d -> new ReallocationPlan.Destination(Attributes.string(d, "shelterId"),
                        Attributes.string(d, "requestId"), Attributes.number(d, "quantity"),
                        Attributes.string(d, "deliveryId"))).toList();
        return new ReallocationPlan(
                Attributes.string(item, "planId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "deliveryId"),
                Attributes.number(item, "originalDeliveryVersion"),
                Attributes.string(item, "originalShelterId"),
                Attributes.string(item, "originalRequestId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.number(item, "quantity"),
                destinations,
                Attributes.string(item, "reason"),
                ReallocationPlan.Status.valueOf(Attributes.string(item, "status")),
                Attributes.string(item, "proposedBy"),
                Attributes.string(item, "proposedByName"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "acceptedAt"),
                Attributes.string(item, "appliedAt"),
                Attributes.string(item, "closedAt"),
                Attributes.string(item, "declineReason"),
                Attributes.number(item, "version"));
    }
}
