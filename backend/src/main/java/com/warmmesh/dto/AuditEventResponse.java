package com.warmmesh.dto;

import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.EntityType;

import java.util.Map;

public record AuditEventResponse(
        String eventId,
        EntityType entityType,
        String entityId,
        AuditAction action,
        String performedBy,
        String performedByName,
        Map<String, Object> details,
        String timestamp,
        String shelterId,
        String correlationId) {

    public static AuditEventResponse of(AuditEvent e) {
        return new AuditEventResponse(e.eventId(), e.entityType(), e.entityId(), e.action(),
                e.performedBy(), e.performedByName(), e.details(), e.timestamp(), e.shelterId(),
                e.correlationId());
    }
}
