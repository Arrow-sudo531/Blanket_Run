package com.warmmesh.repository;

import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Conversions between Java values and DynamoDB attributes. */
final class Attributes {

    private Attributes() {
    }

    static AttributeValue of(Object value) {
        return switch (value) {
            case null -> AttributeValue.fromNul(true);
            case Boolean b -> AttributeValue.fromBool(b);
            case Number n -> AttributeValue.fromN(n.toString());
            case Map<?, ?> m -> {
                Map<String, AttributeValue> converted = new LinkedHashMap<>();
                m.forEach((k, v) -> converted.put(k.toString(), of(v)));
                yield AttributeValue.fromM(converted);
            }
            case Collection<?> c -> AttributeValue.fromL(c.stream().map(Attributes::of).toList());
            default -> AttributeValue.fromS(value.toString());
        };
    }

    static Object toJava(AttributeValue value) {
        return switch (value.type()) {
            case S -> value.s();
            case N -> {
                BigDecimal number = new BigDecimal(value.n());
                if (number.stripTrailingZeros().scale() <= 0) {
                    yield number.longValueExact();
                }
                yield number.doubleValue();
            }
            case BOOL -> value.bool();
            case M -> {
                Map<String, Object> converted = new LinkedHashMap<>();
                value.m().forEach((k, v) -> converted.put(k, toJava(v)));
                yield converted;
            }
            case L -> value.l().stream().map(Attributes::toJava).toList();
            default -> null;
        };
    }

    /** Builds an item from alternating names and values, leaving out null values. */
    static Map<String, AttributeValue> item(Object... namesAndValues) {
        Map<String, AttributeValue> item = new LinkedHashMap<>();
        for (int i = 0; i < namesAndValues.length; i += 2) {
            if (namesAndValues[i + 1] != null) {
                item.put((String) namesAndValues[i], of(namesAndValues[i + 1]));
            }
        }
        return item;
    }

    static String string(Map<String, AttributeValue> item, String name) {
        AttributeValue value = item.get(name);
        return value == null ? null : value.s();
    }

    static long number(Map<String, AttributeValue> item, String name) {
        AttributeValue value = item.get(name);
        return value == null ? 0 : Long.parseLong(value.n());
    }

    static double decimal(Map<String, AttributeValue> item, String name) {
        return Double.parseDouble(item.get(name).n());
    }

    static List<String> strings(Map<String, AttributeValue> item, String name) {
        AttributeValue value = item.get(name);
        return value == null ? List.of() : value.l().stream().map(AttributeValue::s).toList();
    }
}
