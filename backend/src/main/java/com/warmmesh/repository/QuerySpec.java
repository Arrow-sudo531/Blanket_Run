package com.warmmesh.repository;

import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** A query on one index: partition key, optional sort-key range, and equality filters. */
final class QuerySpec {

    final String table;
    final String index;
    final String partitionName;
    final String partitionValue;
    final List<String> keyConditions = new ArrayList<>();
    final List<String> filters = new ArrayList<>();
    final Map<String, String> names = new LinkedHashMap<>();
    final Map<String, AttributeValue> values = new LinkedHashMap<>();
    boolean ascending;

    QuerySpec(String table, String index, String partitionName, String partitionValue) {
        this.table = table;
        this.index = index;
        this.partitionName = partitionName;
        this.partitionValue = partitionValue;
        keyConditions.add(bind(partitionName, "=", partitionValue));
    }

    /** Inclusive bounds; either may be null. */
    QuerySpec between(String sortKey, String from, String to) {
        if (from != null && to != null) {
            names.put("#" + sortKey, sortKey);
            values.put(":from", AttributeValue.fromS(from));
            values.put(":to", AttributeValue.fromS(to));
            keyConditions.add("#" + sortKey + " BETWEEN :from AND :to");
        } else if (from != null) {
            keyConditions.add(bind(sortKey, ">=", from));
        } else if (to != null) {
            keyConditions.add(bind(sortKey, "<=", to));
        }
        return this;
    }

    /** Adds an equality filter; a null value means "any". */
    QuerySpec filter(String name, Object value) {
        if (value != null) {
            filters.add(bind(name, "=", value));
        }
        return this;
    }

    /** Keeps items whose attribute has one of the values; an empty collection means "any". */
    QuerySpec filterIn(String name, Collection<?> allowed) {
        if (!allowed.isEmpty()) {
            List<String> placeholders = new ArrayList<>();
            for (Object value : allowed) {
                String placeholder = ":" + name + placeholders.size();
                placeholders.add(placeholder);
                values.put(placeholder, Attributes.of(value));
            }
            names.put("#" + name, name);
            filters.add("#" + name + " IN (" + String.join(", ", placeholders) + ")");
        }
        return this;
    }

    QuerySpec ascending(boolean value) {
        this.ascending = value;
        return this;
    }

    private String bind(String name, String operator, Object value) {
        names.put("#" + name, name);
        values.put(":" + name, Attributes.of(value));
        return "#" + name + " " + operator + " :" + name;
    }
}
