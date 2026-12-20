package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.EntityType;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.Map;
import java.util.Set;

/** Append-only: there is deliberately no update or delete, and the Lambda role grants neither. */
public final class AuditRepository {

    private static final String BY_ORGANIZATION = "organizationId-timestamp-index";
    private static final String BY_ENTITY = "entityId-timestamp-index";
    private static final String BY_SHELTER = "shelterId-timestamp-index";

    /**
     * Null or empty fields mean "any"; bounds are inclusive timestamps in the stored format.
     *
     * @param shelterId matches events about the shelter itself and about its requests
     */
    public record Filter(Set<EntityType> entityTypes, String entityId, String shelterId, AuditAction action,
                         String from, String to) {
    }

    private final DynamoGateway gateway;
    private final String table;

    public AuditRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Newest first. */
    public Page<AuditEvent> page(String organizationId, Filter filter, int limit, String cursor) {
        QuerySpec spec;
        if (filter.entityId() != null) {
            spec = new QuerySpec(table, BY_ENTITY, "entityId", filter.entityId())
                    .filter("organizationId", organizationId);
        } else if (filter.shelterId() != null) {
            spec = new QuerySpec(table, BY_SHELTER, "shelterId", filter.shelterId())
                    .filter("organizationId", organizationId);
        } else {
            spec = new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId);
        }
        spec.between("timestamp", filter.from(), filter.to())
                .filterIn("entityType", filter.entityTypes())
                .filter("action", filter.action());
        var page = gateway.query(spec, limit, cursor);
        return new Page<>(page.items().stream().map(AuditRepository::fromItem).toList(), page.nextCursor());
    }

    /** @param requestFingerprint set only when the event ID doubles as an idempotency record */
    public TransactWriteItem append(AuditEvent e, String requestFingerprint) {
        Map<String, AttributeValue> item = Attributes.item(
                "eventId", e.eventId(),
                "organizationId", e.organizationId(),
                "entityType", e.entityType(),
                "entityId", e.entityId(),
                "action", e.action(),
                "performedBy", e.performedBy(),
                "performedByName", e.performedByName(),
                "details", e.details(),
                "timestamp", e.timestamp(),
                "shelterId", e.shelterId(),
                "correlationId", e.correlationId(),
                "requestFingerprint", requestFingerprint);
        return TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(eventId)")).build();
    }

    /** Null when there is no such event. */
    public AuditEvent find(String eventId) {
        var item = gateway.get(table, Attributes.item("eventId", eventId));
        return item == null ? null : fromItem(item);
    }

    /** Null when there is no such event. */
    public String requestFingerprint(String eventId) {
        var item = gateway.get(table, Attributes.item("eventId", eventId));
        return item == null ? null : Attributes.string(item, "requestFingerprint");
    }

    @SuppressWarnings("unchecked")
    private static AuditEvent fromItem(Map<String, AttributeValue> item) {
        return new AuditEvent(
                Attributes.string(item, "eventId"),
                Attributes.string(item, "organizationId"),
                EntityType.valueOf(Attributes.string(item, "entityType")),
                Attributes.string(item, "entityId"),
                AuditAction.valueOf(Attributes.string(item, "action")),
                Attributes.string(item, "performedBy"),
                Attributes.string(item, "performedByName"),
                (Map<String, Object>) Attributes.toJava(item.get("details")),
                Attributes.string(item, "timestamp"),
                Attributes.string(item, "shelterId"),
                Attributes.string(item, "correlationId"));
    }
}
