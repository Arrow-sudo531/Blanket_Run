package com.warmmesh.dto;

import java.util.Map;

/** The single error shape returned by every endpoint. */
public record ErrorResponse(Detail error) {

    /** @param fields validation messages keyed by request field; empty for other errors */
    public record Detail(String code, String message, Map<String, String> fields, String requestId) {
    }
}
