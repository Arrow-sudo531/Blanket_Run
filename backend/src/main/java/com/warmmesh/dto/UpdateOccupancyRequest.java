package com.warmmesh.dto;

/** A complete occupancy report: a null {@code expectedOccupancy} clears the previous estimate. */
public record UpdateOccupancyRequest(Integer currentOccupancy, Integer expectedOccupancy, Long version) {
}
