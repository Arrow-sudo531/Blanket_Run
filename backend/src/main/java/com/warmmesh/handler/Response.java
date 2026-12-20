package com.warmmesh.handler;

import com.warmmesh.service.Created;

import java.util.Map;

public record Response(int status, Object body, Map<String, String> headers) {

    static Response ok(Object body) {
        return new Response(200, body, Map.of());
    }

    /** 201 when this request did the work, 200 when an earlier identical one already had. */
    static Response created(Created<?> result) {
        return result.replayed() ? done(result) : new Response(201, result.value(), Map.of());
    }

    /** 200 either way, for a command that creates nothing; a replay is marked as one. */
    static Response done(Created<?> result) {
        return new Response(200, result.value(),
                result.replayed() ? Map.of("Idempotency-Replayed", "true") : Map.of());
    }
}
