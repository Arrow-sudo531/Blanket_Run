package com.warmmesh.repository;

import com.warmmesh.model.InventoryRecord;
import com.warmmesh.model.ItemType;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * Counters change only through the arithmetic below, inside a transaction that also writes the
 * record explaining the change. Nothing here can set a counter to an arbitrary value.
 */
public final class InventoryRepository {

    private final DynamoGateway gateway;
    private final String table;

    public InventoryRepository(DynamoGateway gateway, String table) {
        this.gateway = gateway;
        this.table = table;
    }

    /** Null when nothing of this type has ever been received at the centre. */
    public InventoryRecord find(String centreId, ItemType itemType) {
        var item = gateway.get(table, key(centreId, itemType));
        return item == null ? null : fromItem(item);
    }

    /** Every record for the given centres, read consistently by key (centres x item types). */
    public List<InventoryRecord> forCentres(Collection<String> centreIds) {
        List<Map<String, AttributeValue>> keys = new ArrayList<>();
        for (String centreId : centreIds) {
            for (ItemType itemType : ItemType.values()) {
                keys.add(key(centreId, itemType));
            }
        }
        return gateway.getAll(table, keys).stream().map(InventoryRepository::fromItem).toList();
    }

    /** Adds a received quantity to totalReceived and available, creating the record if needed. */
    public TransactWriteItem receive(
            String organizationId, String centreId, ItemType itemType, long quantity, String now) {
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(centreId, itemType))
                .updateExpression("SET organizationId = :org, updatedAt = :now, "
                        + "reserved = if_not_exists(reserved, :zero), "
                        + "inTransit = if_not_exists(inTransit, :zero), "
                        + "delivered = if_not_exists(delivered, :zero), "
                        + "netAdjustments = if_not_exists(netAdjustments, :zero) "
                        + "ADD totalReceived :quantity, available :quantity, version :one")
                .expressionAttributeValues(Attributes.item(
                        ":org", organizationId, ":now", now, ":zero", 0, ":one", 1, ":quantity", quantity))).build();
    }

    /** Applies a signed correction; the condition keeps the available quantity non-negative. */
    public TransactWriteItem adjust(String centreId, ItemType itemType, long change, String now) {
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(centreId, itemType))
                .updateExpression("SET updatedAt = :now ADD available :change, netAdjustments :change, version :one")
                .conditionExpression("attribute_exists(centreId) AND available >= :needed")
                .expressionAttributeValues(Attributes.item(
                        ":now", now, ":change", change, ":one", 1, ":needed", Math.max(0, -change)))).build();
    }

    /** A delivery was claimed. Fails the transaction if fewer are available. */
    public TransactWriteItem reserve(String centreId, ItemType itemType, long quantity, String now) {
        return move(centreId, itemType, now, "available", quantity, "available :less, reserved :more", quantity);
    }

    /** A reservation ended before pickup. */
    public TransactWriteItem release(String centreId, ItemType itemType, long quantity, String now) {
        return move(centreId, itemType, now, "reserved", quantity, "reserved :less, available :more", quantity);
    }

    /** Reserved supplies left the centre. */
    public TransactWriteItem pickUp(String centreId, ItemType itemType, long quantity, String now) {
        return move(centreId, itemType, now, "reserved", quantity, "reserved :less, inTransit :more", quantity);
    }

    /** A shelter confirmed that it has the supplies. They left the available stock when they were claimed. */
    public TransactWriteItem deliver(String centreId, ItemType itemType, long quantity, String now) {
        return move(centreId, itemType, now, "inTransit", quantity, "inTransit :less, delivered :more", quantity);
    }

    /** Supplies in transit turned out to be missing. They are recorded as a negative adjustment. */
    public TransactWriteItem writeOff(String centreId, ItemType itemType, long quantity, String now) {
        return move(centreId, itemType, now, "inTransit", quantity, "inTransit :less, netAdjustments :missing", 0);
    }

    /** Supplies in transit came back. Any that are missing are recorded as a negative adjustment. */
    public TransactWriteItem takeBack(String centreId, ItemType itemType, long quantity, long returned, String now) {
        return move(centreId, itemType, now, "inTransit", quantity, "inTransit :less, available :more"
                + (returned == quantity ? "" : ", netAdjustments :missing"), returned);
    }

    /** Takes {@code quantity} from the counter {@code from}, only if it holds that many. */
    private TransactWriteItem move(String centreId, ItemType itemType, String now, String from, long quantity,
                                   String additions, long more) {
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(key(centreId, itemType))
                .updateExpression("SET updatedAt = :now ADD version :one, " + additions)
                .conditionExpression(from + " >= :quantity")
                .expressionAttributeValues(Attributes.item(":now", now, ":one", 1, ":quantity", quantity,
                        ":less", -quantity, ":more", additions.contains(":more") ? more : null,
                        ":missing", more == quantity ? null : more - quantity))).build();
    }

    private static Map<String, AttributeValue> key(String centreId, ItemType itemType) {
        return Attributes.item("centreId", centreId, "itemType", itemType);
    }

    private static InventoryRecord fromItem(Map<String, AttributeValue> item) {
        return new InventoryRecord(
                Attributes.string(item, "centreId"),
                ItemType.valueOf(Attributes.string(item, "itemType")),
                Attributes.string(item, "organizationId"),
                Attributes.number(item, "totalReceived"),
                Attributes.number(item, "available"),
                Attributes.number(item, "reserved"),
                Attributes.number(item, "inTransit"),
                Attributes.number(item, "delivered"),
                Attributes.number(item, "netAdjustments"),
                Attributes.number(item, "version"),
                Attributes.string(item, "updatedAt"));
    }
}
