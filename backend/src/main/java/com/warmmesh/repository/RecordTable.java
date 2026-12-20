package com.warmmesh.repository;

import com.warmmesh.dto.Page;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;

/**
 * The operations shared by tables of editable records that have one ID and a version. Indexes supply
 * only IDs and order; records are always read consistently from the table, so an edit is visible as
 * soon as it succeeds.
 *
 * @param optional attributes that may be missing, and so have to be removed when a value is cleared
 */
record RecordTable<T>(
        DynamoGateway gateway,
        String table,
        String idName,
        Set<String> optional,
        Function<T, Map<String, AttributeValue>> toItem,
        Function<Map<String, AttributeValue>, T> fromItem) {

    private static final int FULL_READ_PAGE = 200;

    /** Null when the record does not exist. */
    T find(String id) {
        var item = gateway.get(table, key(id));
        return item == null ? null : fromItem.apply(item);
    }

    Map<String, T> findAll(Collection<String> ids) {
        Map<String, T> records = new LinkedHashMap<>();
        gateway.getAll(table, ids.stream().distinct().map(this::key).toList())
                .forEach(item -> records.put(Attributes.string(item, idName), fromItem.apply(item)));
        return records;
    }

    Page<T> page(QuerySpec spec, int limit, String cursor) {
        var found = gateway.query(spec, limit, cursor);
        List<String> ids = found.items().stream().map(i -> Attributes.string(i, idName)).toList();
        Map<String, T> records = findAll(ids);
        return new Page<>(ids.stream().map(records::get).filter(Objects::nonNull).toList(), found.nextCursor());
    }

    List<T> all(QuerySpec spec) {
        List<T> records = new ArrayList<>();
        String cursor = null;
        do {
            Page<T> page = page(spec, FULL_READ_PAGE, cursor);
            records.addAll(page.items());
            cursor = page.nextCursor();
        } while (cursor != null);
        return records;
    }

    /**
     * Fails the transaction if a record with this ID exists.
     *
     * @param requestFingerprint kept with the record to recognise a reused idempotency key
     */
    TransactWriteItem create(T created, String requestFingerprint) {
        Map<String, AttributeValue> item = new LinkedHashMap<>(toItem.apply(created));
        item.put("requestFingerprint", AttributeValue.fromS(requestFingerprint));
        return TransactWriteItem.builder().put(p -> p.tableName(table).item(item)
                .conditionExpression("attribute_not_exists(" + idName + ")")).build();
    }

    String requestFingerprint(String id) {
        return Attributes.string(gateway.get(table, key(id)), "requestFingerprint");
    }

    /** Writes every field of the record, only if the stored version is still {@code expectedVersion}. */
    TransactWriteItem update(T updated, long expectedVersion) {
        Map<String, AttributeValue> item = new LinkedHashMap<>(toItem.apply(updated));
        AttributeValue id = item.remove(idName);
        List<String> assignments = new ArrayList<>();
        Map<String, String> names = new LinkedHashMap<>();
        Map<String, AttributeValue> values = new LinkedHashMap<>();
        item.forEach((field, value) -> {
            assignments.add("#" + field + " = :" + field);
            names.put("#" + field, field);
            values.put(":" + field, value);
        });
        List<String> cleared = optional.stream().filter(field -> !item.containsKey(field)).sorted().toList();
        cleared.forEach(field -> names.put("#" + field, field));
        values.put(":expected", Attributes.of(expectedVersion));
        String expression = "SET " + String.join(", ", assignments)
                + (cleared.isEmpty() ? "" : " REMOVE #" + String.join(", #", cleared));
        return TransactWriteItem.builder().update(u -> u.tableName(table).key(Map.of(idName, id))
                .updateExpression(expression)
                .conditionExpression("#version = :expected")
                .expressionAttributeNames(names)
                .expressionAttributeValues(values)).build();
    }

    private Map<String, AttributeValue> key(String id) {
        return Attributes.item(idName, id);
    }
}
