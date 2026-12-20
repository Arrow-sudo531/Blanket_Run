package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.Discrepancy;
import com.warmmesh.model.ItemType;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Map;
import java.util.Set;

public final class DiscrepancyRepository {

    private final DynamoGateway gateway;
    private final String table;
    private final RecordTable<Discrepancy> discrepancies;

    public DiscrepancyRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
        this.discrepancies = new RecordTable<>(gateway, table, "discrepancyId",
                Set.of("condition", "notes", "resolution", "resolutionDetails", "resolvedBy", "resolvedByName",
                        "resolvedAt"),
                DiscrepancyRepository::toItem, DiscrepancyRepository::fromItem);
    }

    /** Null when it does not exist or belongs to another organization. */
    public Discrepancy find(String organizationId, String discrepancyId) {
        Discrepancy found = discrepancies.find(discrepancyId);
        return found != null && found.organizationId().equals(organizationId) ? found : null;
    }

    /** Newest first; null filters mean "any". */
    public Page<Discrepancy> page(
            String organizationId, Discrepancy.Status status, String deliveryId, int limit, String cursor) {
        QuerySpec spec = deliveryId != null ? by("deliveryId", deliveryId)
                : status != null ? by("organizationStatus", organizationStatus(organizationId, status))
                : by("organizationId", organizationId);
        Page<Discrepancy> page = discrepancies.page(spec, limit, cursor);
        return new Page<>(page.items().stream().filter(d -> d.organizationId().equals(organizationId)
                && (status == null || d.status() == status)).toList(), page.nextCursor());
    }

    public long count(String organizationId, Discrepancy.Status status) {
        return gateway.count(by("organizationStatus", organizationStatus(organizationId, status)));
    }

    public TransactWriteItem create(Discrepancy discrepancy) {
        return discrepancies.create(discrepancy, "");
    }

    public TransactWriteItem update(Discrepancy discrepancy, long expectedVersion) {
        return discrepancies.update(discrepancy, expectedVersion);
    }

    private QuerySpec by(String attribute, String value) {
        return new QuerySpec(table, attribute + "-createdAt-index", attribute, value);
    }

    private static String organizationStatus(String organizationId, Discrepancy.Status status) {
        return organizationId + "#" + status;
    }

    private static Map<String, AttributeValue> toItem(Discrepancy d) {
        return Attributes.item(
                "discrepancyId", d.discrepancyId(),
                "organizationId", d.organizationId(),
                "organizationStatus", organizationStatus(d.organizationId(), d.status()),
                "deliveryId", d.deliveryId(),
                "shelterId", d.shelterId(),
                "shelterName", d.shelterName(),
                "centreName", d.centreName(),
                "volunteerId", d.volunteerId(),
                "volunteerName", d.volunteerName(),
                "itemType", d.itemType(),
                "expectedQuantity", d.expectedQuantity(),
                "reportedQuantity", d.reportedQuantity(),
                "reason", d.reason(),
                "condition", d.condition(),
                "custody", d.custody(),
                "notes", d.notes(),
                "status", d.status(),
                "reportedBy", d.reportedBy(),
                "reportedByName", d.reportedByName(),
                "createdAt", d.createdAt(),
                "resolution", d.resolution(),
                "resolutionDetails", d.resolutionDetails(),
                "resolvedBy", d.resolvedBy(),
                "resolvedByName", d.resolvedByName(),
                "resolvedAt", d.resolvedAt(),
                "version", d.version());
    }

    private static Discrepancy fromItem(Map<String, AttributeValue> item) {
        String resolution = Attributes.string(item, "resolution");
        return new Discrepancy(
                Attributes.string(item, "discrepancyId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "deliveryId"),
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "shelterName"),
                Attributes.string(item, "centreName"),
                Attributes.string(item, "volunteerId"),
                Attributes.string(item, "volunteerName"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.number(item, "expectedQuantity"),
                Attributes.number(item, "reportedQuantity"),
                Discrepancy.Reason.valueOf(Attributes.string(item, "reason")),
                Attributes.string(item, "condition"),
                Discrepancy.Custody.valueOf(Attributes.string(item, "custody")),
                Attributes.string(item, "notes"),
                Discrepancy.Status.valueOf(Attributes.string(item, "status")),
                Attributes.string(item, "reportedBy"),
                Attributes.string(item, "reportedByName"),
                Attributes.string(item, "createdAt"),
                resolution == null ? null : Discrepancy.Resolution.valueOf(resolution),
                Attributes.string(item, "resolutionDetails"),
                Attributes.string(item, "resolvedBy"),
                Attributes.string(item, "resolvedByName"),
                Attributes.string(item, "resolvedAt"),
                Attributes.number(item, "version"));
    }
}
