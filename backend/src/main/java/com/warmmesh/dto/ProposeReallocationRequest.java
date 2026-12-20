package com.warmmesh.dto;

import java.util.List;

/**
 * @param destinations one to change the destination, several to split the delivery; the quantities must
 *                     add up to everything that is in transit
 * @param version      the version of the delivery that the caller last read
 */
public record ProposeReallocationRequest(
        String deliveryId, List<Destination> destinations, String reason, Long version) {

    public record Destination(String requestId, Integer quantity) {
    }
}
