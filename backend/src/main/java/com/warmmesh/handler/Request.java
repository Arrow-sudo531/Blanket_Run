package com.warmmesh.handler;

import com.warmmesh.exception.ApiException;
import com.warmmesh.model.UserProfile;
import com.warmmesh.service.Caller;
import com.warmmesh.service.IdempotencyKey;
import com.warmmesh.util.Json;

import java.util.Arrays;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * A decoded request.
 *
 * @param subject ID of the signed-in account; null on public routes
 * @param user    their profile; null on routes that need none
 * @param headers keyed by lower-case name
 * @param id      the API request ID that also appears in the logs
 */
public record Request(
        String subject,
        UserProfile user,
        Map<String, String> pathParameters,
        Map<String, String> query,
        Map<String, String> headers,
        String body,
        String id) {

    private static final int DEFAULT_LIMIT = 50;
    private static final int MAX_LIMIT = 200;

    public String path(String name) {
        return pathParameters.get(name);
    }

    /** Null when absent or blank. */
    public String query(String name) {
        String value = query.get(name);
        return value == null || value.isBlank() ? null : value.trim();
    }

    public <E extends Enum<E>> E query(String name, Class<E> type) {
        String value = query(name);
        return value == null ? null : parse(name, value, type);
    }

    /** A comma-separated list; empty when absent. */
    public <E extends Enum<E>> Set<E> queryAll(String name, Class<E> type) {
        String value = query(name);
        return value == null ? Set.of()
                : Arrays.stream(value.split(",")).map(v -> parse(name, v.trim(), type)).collect(Collectors.toSet());
    }

    private static <E extends Enum<E>> E parse(String name, String value, Class<E> type) {
        return Arrays.stream(type.getEnumConstants())
                .filter(e -> e.name().equals(value))
                .findFirst()
                .orElseThrow(() -> ApiException.validation(Map.of(name, "Must be one of: "
                        + Arrays.stream(type.getEnumConstants()).map(Enum::name).collect(Collectors.joining(", "))
                        + ".")));
    }

    public int limit() {
        String value = query("limit");
        try {
            int limit = value == null ? DEFAULT_LIMIT : Integer.parseInt(value);
            if (limit >= 1 && limit <= MAX_LIMIT) {
                return limit;
            }
        } catch (NumberFormatException e) {
            // Reported below, together with the out-of-range case.
        }
        throw ApiException.validation(Map.of("limit", "Must be from 1 to " + MAX_LIMIT + "."));
    }

    public IdempotencyKey idempotencyKey() {
        return new IdempotencyKey(user, headers.get("idempotency-key"));
    }

    public Caller caller() {
        return new Caller(user, id);
    }

    public <T> T body(Class<T> type) {
        return Json.readBody(body, type);
    }
}
