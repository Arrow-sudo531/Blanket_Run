package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.Delivery;
import com.warmmesh.model.DeliveryIssue;
import com.warmmesh.model.DeliveryStatus;
import com.warmmesh.model.DisruptionType;
import com.warmmesh.model.ItemType;
import com.warmmesh.model.UrgencyLevel;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** There is deliberately no delete: cancelled and superseded deliveries keep their history. */
public final class DeliveryRepository {

    /** Null fields mean "any"; bounds are inclusive creation times in the stored format. */
    public record Filter(DeliveryStatus status, String centreId, String shelterId, String requestId,
                         String volunteerId, ItemType itemType, UrgencyLevel priority, String from, String to) {

        boolean matches(Delivery d) {
            return (status == null || d.status() == status)
                    && (centreId == null || centreId.equals(d.centreId()))
                    && (shelterId == null || shelterId.equals(d.shelterId()))
                    && (requestId == null || requestId.equals(d.requestId()))
                    && (volunteerId == null || volunteerId.equals(d.volunteerId()))
                    && (itemType == null || d.itemType() == itemType)
                    && (priority == null || d.priority() == priority);
        }
    }

    private final DynamoGateway gateway;
    private final String table;
    private final RecordTable<Delivery> deliveries;

    public DeliveryRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
        this.deliveries = new RecordTable<>(gateway, table, "deliveryId",
                Set.of("volunteerId", "requiredBy", "pickupInstructions", "deliveryInstructions", "notes", "issue",
                        "openPlanId", "claimedAt", "pickedUpAt", "pickedUpByName", "arrivedAt", "completedAt",
                        "closedAt", "closeReason", "receivedQuantity", "verifiedBy", "verifiedByName",
                        "openDiscrepancyId"),
                DeliveryRepository::toItem, DeliveryRepository::fromItem);
    }

    /** Null when the delivery does not exist or belongs to another organization. */
    public Delivery find(String organizationId, String deliveryId) {
        Delivery delivery = deliveries.find(deliveryId);
        return delivery != null && delivery.organizationId().equals(organizationId) ? delivery : null;
    }

    /**
     * Newest first, from the narrowest index. The filters are checked against the current records, so a
     * page may hold fewer than {@code limit} deliveries while more remain.
     */
    public Page<Delivery> page(String organizationId, Filter f, int limit, String cursor) {
        QuerySpec spec = f.requestId() != null ? by("requestId", f.requestId())
                : f.volunteerId() != null ? by("volunteerId", f.volunteerId())
                : f.shelterId() != null ? by("shelterId", f.shelterId())
                : f.centreId() != null ? by("centreId", f.centreId())
                : f.status() != null ? by("organizationStatus", organizationStatus(organizationId, f.status()))
                : by("organizationId", organizationId);
        Page<Delivery> page = deliveries.page(spec.between("createdAt", f.from(), f.to()), limit, cursor);
        return new Page<>(page.items().stream()
                .filter(d -> d.organizationId().equals(organizationId) && f.matches(d)).toList(), page.nextCursor());
    }

    /** Every delivery of the organization that is not closed. */
    public List<Delivery> open(String organizationId) {
        // Keyed by ID: a delivery whose status is changing can briefly appear under two statuses.
        Map<String, Delivery> open = new LinkedHashMap<>();
        DeliveryStatus.open().stream()
                .flatMap(s -> deliveries.all(by("organizationStatus", organizationStatus(organizationId, s))).stream())
                .filter(d -> d.status().isOpen())
                .forEach(d -> open.put(d.deliveryId(), d));
        return List.copyOf(open.values());
    }

    /** Every delivery ever made for the request, newest first. */
    public List<Delivery> ofRequest(String requestId) {
        return deliveries.all(by("requestId", requestId));
    }

    public long count(String organizationId, DeliveryStatus status) {
        return gateway.count(by("organizationStatus", organizationStatus(organizationId, status)));
    }

    public TransactWriteItem create(Delivery delivery) {
        return deliveries.create(delivery, "");
    }

    public TransactWriteItem update(Delivery delivery, long expectedVersion) {
        return deliveries.update(delivery, expectedVersion);
    }

    private QuerySpec by(String attribute, String value) {
        return new QuerySpec(table, attribute + "-createdAt-index", attribute, value);
    }

    /** Partitions the status index by organization too, so that tenants stay apart in it. */
    private static String organizationStatus(String organizationId, DeliveryStatus status) {
        return organizationId + "#" + status;
    }

    private static Map<String, AttributeValue> toItem(Delivery d) {
        return Attributes.item(
                "deliveryId", d.deliveryId(),
                "organizationId", d.organizationId(),
                "organizationStatus", organizationStatus(d.organizationId(), d.status()),
                "centreId", d.centreId(),
                "shelterId", d.shelterId(),
                "requestId", d.requestId(),
                "volunteerId", d.volunteerId(),
                "itemType", d.itemType(),
                "quantity", d.quantity(),
                "requiredCapacity", d.requiredCapacity(),
                "priority", d.priority(),
                "requiredBy", d.requiredBy(),
                "pickupInstructions", d.pickupInstructions(),
                "deliveryInstructions", d.deliveryInstructions(),
                "notes", d.notes(),
                "status", d.status(),
                "issue", d.issue() == null ? null : toMap(d.issue()),
                "openPlanId", d.openPlanId(),
                "parentDeliveryId", d.parentDeliveryId(),
                "createdBy", d.createdBy(),
                "createdByName", d.createdByName(),
                "createdAt", d.createdAt(),
                "claimedAt", d.claimedAt(),
                "pickedUpAt", d.pickedUpAt(),
                "pickedUpByName", d.pickedUpByName(),
                "arrivedAt", d.arrivedAt(),
                "completedAt", d.completedAt(),
                "closedAt", d.closedAt(),
                "closeReason", d.closeReason(),
                "receivedQuantity", d.receivedQuantity(),
                "verifiedBy", d.verifiedBy(),
                "verifiedByName", d.verifiedByName(),
                "openDiscrepancyId", d.openDiscrepancyId(),
                "updatedAt", d.updatedAt(),
                "version", d.version());
    }

    private static Map<String, Object> toMap(DeliveryIssue issue) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("kind", issue.kind());
        map.put("details", issue.details());
        if (issue.quantity() != null) {
            map.put("quantity", issue.quantity());
        }
        map.put("raisedByName", issue.raisedByName());
        map.put("raisedAt", issue.raisedAt());
        DeliveryIssue.Disruption disruption = issue.disruption();
        if (disruption != null) {
            Map<String, Object> more = new LinkedHashMap<>(Map.of("type", disruption.type()));
            if (disruption.latitude() != null) {
                more.put("latitude", disruption.latitude());
                more.put("longitude", disruption.longitude());
            }
            if (disruption.estimatedDelayMinutes() != null) {
                more.put("estimatedDelayMinutes", disruption.estimatedDelayMinutes());
            }
            map.put("disruption", more);
        }
        return map;
    }

    private static DeliveryIssue issue(Map<String, AttributeValue> item) {
        return new DeliveryIssue(
                DeliveryIssue.Kind.valueOf(Attributes.string(item, "kind")),
                Attributes.string(item, "details"),
                item.containsKey("quantity") ? Attributes.number(item, "quantity") : null,
                Attributes.string(item, "raisedByName"),
                Attributes.string(item, "raisedAt"),
                item.containsKey("disruption") ? disruption(item.get("disruption").m()) : null);
    }

    private static DeliveryIssue.Disruption disruption(Map<String, AttributeValue> item) {
        boolean located = item.containsKey("latitude");
        return new DeliveryIssue.Disruption(
                DisruptionType.valueOf(Attributes.string(item, "type")),
                located ? Attributes.decimal(item, "latitude") : null,
                located ? Attributes.decimal(item, "longitude") : null,
                item.containsKey("estimatedDelayMinutes")
                        ? (int) Attributes.number(item, "estimatedDelayMinutes") : null);
    }

    private static Delivery fromItem(Map<String, AttributeValue> item) {
        return new Delivery(
                Attributes.string(item, "deliveryId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "centreId"),
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "requestId"),
                Attributes.string(item, "volunteerId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.number(item, "quantity"),
                Attributes.number(item, "requiredCapacity"),
                UrgencyLevel.valueOf(Attributes.string(item, "priority")),
                Attributes.string(item, "requiredBy"),
                Attributes.string(item, "pickupInstructions"),
                Attributes.string(item, "deliveryInstructions"),
                Attributes.string(item, "notes"),
                DeliveryStatus.valueOf(Attributes.string(item, "status")),
                item.containsKey("issue") ? issue(item.get("issue").m()) : null,
                Attributes.string(item, "openPlanId"),
                Attributes.string(item, "parentDeliveryId"),
                Attributes.string(item, "createdBy"),
                Attributes.string(item, "createdByName"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "claimedAt"),
                Attributes.string(item, "pickedUpAt"),
                Attributes.string(item, "pickedUpByName"),
                Attributes.string(item, "arrivedAt"),
                Attributes.string(item, "completedAt"),
                Attributes.string(item, "closedAt"),
                Attributes.string(item, "closeReason"),
                item.containsKey("receivedQuantity") ? Attributes.number(item, "receivedQuantity") : null,
                Attributes.string(item, "verifiedBy"),
                Attributes.string(item, "verifiedByName"),
                Attributes.string(item, "openDiscrepancyId"),
                Attributes.string(item, "updatedAt"),
                Attributes.number(item, "version"));
    }
}
