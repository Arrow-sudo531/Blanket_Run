package com.warmmesh.service;

import com.warmmesh.model.AuditAction;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.UserProfile;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Who is calling, and in which API request.
 *
 * @param correlationId recorded with audit events, so that they can be matched to log lines
 */
public record Caller(UserProfile user, String correlationId) {

    /** An audit event about a shelter or one of its requests. The shelter's name is added to the details. */
    AuditEvent event(String eventId, EntityType entityType, String entityId, AuditAction action,
                     Shelter shelter, Map<String, Object> details, String now) {
        Map<String, Object> all = new LinkedHashMap<>();
        all.put("shelterName", shelter.name());
        all.putAll(details);
        return new AuditEvent(eventId, user.organizationId(), entityType, entityId, action, user.userId(),
                user.name(), all, now, shelter.shelterId(), correlationId);
    }
}
