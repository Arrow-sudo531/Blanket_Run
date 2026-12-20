package com.warmmesh.util;

import com.warmmesh.exception.ApiException;
import com.warmmesh.model.PickupHours;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Collects every field problem in a request so that they can be reported together. */
public final class Validator {

    private static final Pattern TIME = Pattern.compile("([01]\\d|2[0-3]):[0-5]\\d");
    private static final Pattern PHONE = Pattern.compile("\\+?[0-9][0-9 ()-]{5,18}[0-9]");

    private static final Pattern EMAIL = Pattern.compile("[^\\s@]+@[^\\s@]+\\.[^\\s@]+");
    private static final Pattern POSTAL_CODE = Pattern.compile("[1-9][0-9]{5}");

    private final Map<String, String> errors = new LinkedHashMap<>();

    public <T> T required(String field, T value) {
        if (value == null) {
            reject(field, "This field is required.");
        }
        return value;
    }

    /** Trims the value and checks its length. */
    public String text(String field, String value, int min, int max) {
        String trimmed = value == null ? "" : value.trim();
        if (trimmed.isEmpty()) {
            reject(field, "This field is required.");
        } else if (trimmed.length() < min) {
            reject(field, "Must be at least " + min + " characters.");
        } else if (trimmed.length() > max) {
            reject(field, "Must be at most " + max + " characters.");
        }
        return trimmed;
    }

    /** Like {@link #text}, but blank becomes null. */
    public String optionalText(String field, String value, int max) {
        return value == null || value.isBlank() ? null : text(field, value, 1, max);
    }

    public void range(String field, Number value, double min, double max, String message) {
        if (required(field, value) != null && !(value.doubleValue() >= min && value.doubleValue() <= max)) {
            reject(field, message);
        }
    }

    public String phone(String field, String value) {
        String trimmed = text(field, value, 7, 20);
        if (!PHONE.matcher(trimmed).matches()) {
            reject(field, "Enter a valid phone number.");
        }
        return trimmed;
    }

    public String email(String field, String value) {
        String trimmed = text(field, value, 3, 254);
        if (!EMAIL.matcher(trimmed).matches()) {
            reject(field, "Enter a valid email address.");
        }
        return trimmed;
    }

    public String postalCode(String field, String value) {
        String trimmed = text(field, value, 6, 6);
        if (!POSTAL_CODE.matcher(trimmed).matches()) {
            reject(field, "Enter a 6-digit PIN code.");
        }
        return trimmed;
    }

    /** Returns the time in the stored format, or null after recording an error. */
    public String futureInstant(String field, String value, Clock clock) {
        try {
            String normalized = Timestamps.normalize(value);
            if (normalized.compareTo(Timestamps.now(clock)) > 0) {
                return normalized;
            }
            reject(field, "Must be in the future.");
        } catch (DateTimeParseException e) {
            reject(field, "Must be a UTC date and time, such as 2026-01-31T00:00:00Z.");
        }
        return null;
    }

    public void hours(String field, PickupHours hours) {
        if (required(field, hours) == null) {
            return;
        }
        boolean openValid = time(field + ".open", hours.open());
        boolean closeValid = time(field + ".close", hours.close());
        if (openValid && closeValid && hours.open().compareTo(hours.close()) >= 0) {
            reject(field + ".close", "Closing time must be after opening time.");
        }
    }

    private boolean time(String field, String value) {
        boolean valid = value != null && TIME.matcher(value).matches();
        if (!valid) {
            reject(field, "Enter a time as HH:mm.");
        }
        return valid;
    }

    /** Returns the parsed date, or null after recording an error. */
    public LocalDate date(String field, String value) {
        try {
            if (value != null && value.length() == 10) {
                return LocalDate.parse(value);
            }
        } catch (DateTimeParseException e) {
            // Reported below, together with the wrong-length case.
        }
        reject(field, "Enter a date as YYYY-MM-DD.");
        return null;
    }

    /** "Future" is judged in the earliest time zone, so nobody's own today is refused. */
    public void pastOrToday(String field, String value, Clock clock) {
        LocalDate date = date(field, value);
        if (date != null && date.isAfter(LocalDate.ofInstant(clock.instant(), ZoneOffset.ofHours(14)))) {
            reject(field, "The date cannot be in the future.");
        }
    }

    /** The first problem found with a field is the one reported. */
    public void reject(String field, String message) {
        errors.putIfAbsent(field, message);
    }

    public void throwIfInvalid() {
        if (!errors.isEmpty()) {
            throw ApiException.validation(errors);
        }
    }
}
