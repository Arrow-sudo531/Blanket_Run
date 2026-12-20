package com.warmmesh.service;

import com.warmmesh.exception.ApiException;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Objects;

/** Collects the changed fields of an update for its audit event. */
final class Changes {

    private final Map<String, Object> changes = new LinkedHashMap<>();

    Changes compare(String field, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            Map<String, Object> change = new LinkedHashMap<>();
            change.put("from", before);
            change.put("to", after);
            changes.put(field, change);
        }
        return this;
    }

    /** Notes that a personal detail changed, without copying it. */
    Changes compareRedacted(String field, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.put(field, Map.of("redacted", true));
        }
        return this;
    }

    boolean isEmpty() {
        return changes.isEmpty();
    }

    Map<String, Object> toMap() {
        return changes;
    }

    /** Refuses an update that was prepared from an older version of the record. */
    static void requireVersion(Long sent, long current) {
        if (sent == null) {
            throw ApiException.validation(Map.of("version", "Send the version you last read."));
        }
        if (sent != current) {
            throw stale();
        }
    }

    static ApiException stale() {
        return ApiException.conflict("STALE_VERSION",
                "Someone else changed this record while you were editing. Load the latest details and try again.");
    }

    static <T> T or(T requested, T current) {
        return requested == null ? current : requested;
    }
}
