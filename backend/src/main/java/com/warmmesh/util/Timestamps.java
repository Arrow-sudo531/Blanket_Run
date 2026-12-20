package com.warmmesh.util;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

public final class Timestamps {

    /** Fixed width, so that string order in DynamoDB sort keys is chronological order. */
    private static final DateTimeFormatter FORMAT =
            DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

    private Timestamps() {
    }

    public static String now(Clock clock) {
        return FORMAT.format(clock.instant());
    }

    /**
     * Converts an ISO instant to the stored format, so that string comparison is valid.
     *
     * @throws java.time.format.DateTimeParseException if it is not a UTC date and time
     */
    public static String normalize(String instant) {
        return FORMAT.format(Instant.parse(instant));
    }
}
