package com.warmmesh.model;

import java.util.Map;

/**
 * @param shelterId     the shelter the event concerns, including events about its requests; otherwise null
 * @param correlationId ID of the API request that caused the event, as found in the logs; may be null
 */
public record AuditEvent(
        String eventId,
        String organizationId,
        EntityType entityType,
        String entityId,
        AuditAction action,
        String performedBy,
        String performedByName,
        Map<String, Object> details,
        String timestamp,
        String shelterId,
        String correlationId) {

    /** An event that does not concern a shelter. */
    public AuditEvent(String eventId, String organizationId, EntityType entityType, String entityId,
                      AuditAction action, String performedBy, String performedByName,
                      Map<String, Object> details, String timestamp) {
        this(eventId, organizationId, entityType, entityId, action, performedBy, performedByName, details,
                timestamp, null, null);
    }
}
