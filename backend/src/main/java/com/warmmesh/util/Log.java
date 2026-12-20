package com.warmmesh.util;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * One JSON object per line on stdout, which Lambda forwards to CloudWatch Logs.
 * Callers pass identifiers only: never tokens, names, contact details, or request bodies.
 */
public final class Log {

    private Log() {
    }

    public static void info(String message, Map<String, ?> fields) {
        write("INFO", message, fields, null);
    }

    public static void error(String message, Map<String, ?> fields, Throwable cause) {
        write("ERROR", message, fields, cause);
    }

    private static void write(String level, String message, Map<String, ?> fields, Throwable cause) {
        Map<String, Object> line = new LinkedHashMap<>();
        line.put("level", level);
        line.put("message", message);
        line.putAll(fields);
        if (cause != null) {
            line.put("errorType", cause.getClass().getName());
            line.put("errorMessage", cause.getMessage());
            line.put("stack", Arrays.stream(cause.getStackTrace()).limit(12)
                    .map(StackTraceElement::toString).toList());
        }
        System.out.println(Json.write(line));
    }
}
