package com.warmmesh.service;

import com.warmmesh.exception.ApiException;
import com.warmmesh.model.UserProfile;
import com.warmmesh.util.Ids;

import java.util.regex.Pattern;

/** The caller's Idempotency-Key, scoped to the caller so that keys cannot clash between users. */
public record IdempotencyKey(UserProfile actor, String value) {

    private static final Pattern FORMAT = Pattern.compile("[A-Za-z0-9_-]{8,128}");

    public IdempotencyKey {
        if (value == null || !FORMAT.matcher(value).matches()) {
            throw ApiException.badRequest("IDEMPOTENCY_KEY_REQUIRED",
                    "Send an Idempotency-Key header of 8 to 128 letters, digits, hyphens or underscores.");
        }
    }

    public String deriveId(String prefix) {
        return Ids.derived(prefix, prefix, actor.organizationId(), actor.userId(), value);
    }

    /** Refuses to treat a different request as a retry of the first. */
    static void requireSameRequest(String stored, String current) {
        if (!current.equals(stored)) {
            throw ApiException.conflict("IDEMPOTENCY_KEY_REUSED",
                    "This form was already submitted with different details, and that submission was recorded.");
        }
    }
}
