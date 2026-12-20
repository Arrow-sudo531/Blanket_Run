package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import com.warmmesh.model.Centre;
import com.warmmesh.model.CentreStatus;
import com.warmmesh.model.PickupHours;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

public final class CentreRepository {

    private static final String BY_ORGANIZATION = "organizationId-createdAt-index";
    private static final int FULL_SCAN_PAGE = 200;

    private final DynamoGateway gateway;
    private final String table;

    public CentreRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Null when the centre does not exist or belongs to another organization. */
    public Centre find(String organizationId, String centreId) {
        var item = gateway.get(table, key(centreId));
        Centre centre = item == null ? null : fromItem(item);
        return centre != null && centre.organizationId().equals(organizationId) ? centre : null;
    }

    public Map<String, Centre> findAll(Collection<String> centreIds) {
        Map<String, Centre> centres = new LinkedHashMap<>();
        gateway.getAll(table, centreIds.stream().distinct().map(CentreRepository::key).toList())
                .forEach(item -> {
                    Centre centre = fromItem(item);
                    centres.put(centre.centreId(), centre);
                });
        return centres;
    }

    /**
     * Newest first. The index supplies only the order and the IDs; the centres themselves are read
     * consistently from the table, so an edit is visible as soon as it succeeds.
     */
    public Page<Centre> page(String organizationId, int limit, String cursor) {
        var ids = gateway.query(
                new QuerySpec(table, BY_ORGANIZATION, "organizationId", organizationId), limit, cursor);
        List<String> centreIds = ids.items().stream().map(i -> Attributes.string(i, "centreId")).toList();
        Map<String, Centre> centres = findAll(centreIds);
        return new Page<>(centreIds.stream().map(centres::get).filter(Objects::nonNull).toList(), ids.nextCursor());
    }

    public List<Centre> all(String organizationId) {
        List<Centre> centres = new ArrayList<>();
        String cursor = null;
        do {
            Page<Centre> page = page(organizationId, FULL_SCAN_PAGE, cursor);
            centres.addAll(page.items());
            cursor = page.nextCursor();
        } while (cursor != null);
        return centres;
    }

    /** @param requestFingerprint kept with the centre to recognise a reused idempotency key */
    public TransactWriteItem create(Centre centre, String requestFingerprint) {
        Map<String, AttributeValue> item = toItem(centre);
        item.put("requestFingerprint", AttributeValue.fromS(requestFingerprint));
        return TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(centreId)")).build();
    }

    public String requestFingerprint(String centreId) {
        return Attributes.string(gateway.get(table, key(centreId)), "requestFingerprint");
    }

    /** Writes the editable fields, only if the stored version is still {@code expectedVersion}. */
    public TransactWriteItem update(Centre centre, long expectedVersion) {
        Map<String, AttributeValue> item = toItem(centre);
        List<String> assignments = new ArrayList<>();
        Map<String, String> names = new LinkedHashMap<>();
        Map<String, AttributeValue> values = new LinkedHashMap<>();
        for (String field : List.of("name", "address", "latitude", "longitude", "coordinatorName",
                "contactNumber", "pickupHours", "status", "version", "updatedAt")) {
            assignments.add("#" + field + " = :" + field);
            names.put("#" + field, field);
            values.put(":" + field, item.get(field));
        }
        values.put(":expected", Attributes.of(expectedVersion));
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(centre.centreId()))
                .updateExpression("SET " + String.join(", ", assignments))
                .conditionExpression("#version = :expected")
                .expressionAttributeNames(names)
                .expressionAttributeValues(values)).build();
    }

    /** Fails the transaction unless the centre belongs to the organization. */
    public TransactWriteItem requireOwned(String organizationId, String centreId) {
        return TransactWriteItem.builder().conditionCheck(c -> c.tableName(table).key(key(centreId))
                .conditionExpression("organizationId = :org")
                .expressionAttributeValues(Attributes.item(":org", organizationId))).build();
    }

    /** Fails the transaction unless the centre belongs to the organization and is active. */
    public TransactWriteItem requireActive(String organizationId, String centreId) {
        return TransactWriteItem.builder().conditionCheck(c -> c.tableName(table).key(key(centreId))
                .conditionExpression("organizationId = :org AND #status = :active")
                .expressionAttributeNames(Map.of("#status", "status"))
                .expressionAttributeValues(
                        Attributes.item(":org", organizationId, ":active", CentreStatus.ACTIVE))).build();
    }

    private static Map<String, AttributeValue> key(String centreId) {
        return Attributes.item("centreId", centreId);
    }

    private static Map<String, AttributeValue> toItem(Centre c) {
        return Attributes.item(
                "centreId", c.centreId(),
                "organizationId", c.organizationId(),
                "name", c.name(),
                "address", c.address(),
                "latitude", c.latitude(),
                "longitude", c.longitude(),
                "coordinatorName", c.coordinatorName(),
                "contactNumber", c.contactNumber(),
                "pickupHours", Map.of("open", c.pickupHours().open(), "close", c.pickupHours().close()),
                "status", c.status(),
                "version", c.version(),
                "createdAt", c.createdAt(),
                "updatedAt", c.updatedAt());
    }

    private static Centre fromItem(Map<String, AttributeValue> item) {
        Map<String, AttributeValue> hours = item.get("pickupHours").m();
        return new Centre(
                Attributes.string(item, "centreId"),
                Attributes.string(item, "organizationId"),
                Attributes.string(item, "name"),
                Attributes.string(item, "address"),
                Attributes.decimal(item, "latitude"),
                Attributes.decimal(item, "longitude"),
                Attributes.string(item, "coordinatorName"),
                Attributes.string(item, "contactNumber"),
                new PickupHours(Attributes.string(hours, "open"), Attributes.string(hours, "close")),
                CentreStatus.valueOf(Attributes.string(item, "status")),
                Attributes.number(item, "version"),
                Attributes.string(item, "createdAt"),
                Attributes.string(item, "updatedAt"));
    }
}
