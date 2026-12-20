package com.warmmesh.repository;

import com.warmmesh.model.ItemType;
import com.warmmesh.model.ShelterStock;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/** Supplies that shelters reported or received. Nothing here reads or writes collection centre inventory. */
public final class ShelterStockRepository {

    private final DynamoGateway gateway;
    private final String table;

    public ShelterStockRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Every report for the given shelters, read consistently by key (shelters x item types). */
    public List<ShelterStock> forShelters(Collection<String> shelterIds) {
        List<Map<String, AttributeValue>> keys = new ArrayList<>();
        for (String shelterId : shelterIds) {
            for (ItemType itemType : ItemType.values()) {
                keys.add(Attributes.item("shelterId", shelterId, "itemType", itemType));
            }
        }
        return gateway.getAll(table, keys).stream().map(ShelterStockRepository::fromItem).toList();
    }

    /** Stores the new quantity, only if the one it replaces is still at the version before it. */
    public TransactWriteItem put(ShelterStock s) {
        Map<String, AttributeValue> item = Attributes.item(
                "shelterId", s.shelterId(),
                "itemType", s.itemType(),
                "organizationId", s.organizationId(),
                "usableQuantity", s.usableQuantity(),
                "reportedBy", s.reportedBy(),
                "reportedByName", s.reportedByName(),
                "reportedAt", s.reportedAt(),
                "version", s.version());
        return TransactWriteItem.builder().put(p -> {
            p.tableName(table).item(item);
            if (s.version() == 1) {
                p.conditionExpression("attribute_not_exists(shelterId)");
            } else {
                p.conditionExpression("#version = :expected")
                        .expressionAttributeNames(Map.of("#version", "version"))
                        .expressionAttributeValues(Attributes.item(":expected", s.version() - 1));
            }
        }).build();
    }

    private static ShelterStock fromItem(Map<String, AttributeValue> item) {
        return new ShelterStock(
                Attributes.string(item, "shelterId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.string(item, "organizationId"),
                Attributes.number(item, "usableQuantity"),
                Attributes.string(item, "reportedBy"),
                Attributes.string(item, "reportedByName"),
                Attributes.string(item, "reportedAt"),
                Attributes.number(item, "version"));
    }
}
