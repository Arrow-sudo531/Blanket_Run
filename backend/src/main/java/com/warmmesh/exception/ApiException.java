package com.warmmesh.exception;

import java.util.Map;

/** An expected failure with a message that is safe to show to the caller. */
public class ApiException extends RuntimeException {

    private final int status;
    private final String code;
    private final transient Map<String, String> fields;

    public ApiException(int status, String code, String message, Map<String, String> fields) {
        super(message);
        this.status = status;
        this.code = code;
        this.fields = fields;
    }

    public static ApiException badRequest(String code, String message) {
        return new ApiException(400, code, message, Map.of());
    }

    public static ApiException validation(Map<String, String> fields) {
        return new ApiException(400, "VALIDATION_FAILED", "Some fields need attention.", fields);
    }

    public static ApiException unauthorized(String message) {
        return new ApiException(401, "UNAUTHENTICATED", message, Map.of());
    }

    public static ApiException forbidden(String code, String message) {
        return new ApiException(403, code, message, Map.of());
    }

    public static ApiException notFound(String message) {
        return new ApiException(404, "NOT_FOUND", message, Map.of());
    }

    public static ApiException conflict(String code, String message) {
        return new ApiException(409, code, message, Map.of());
    }

    public int status() {
        return status;
    }

    public String code() {
        return code;
    }

    public Map<String, String> fields() {
        return fields;
    }
}
