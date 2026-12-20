package com.warmmesh.model;

/** Opening and closing time as 24-hour {@code HH:mm} in the centre's local time. */
public record PickupHours(String open, String close) {
}
