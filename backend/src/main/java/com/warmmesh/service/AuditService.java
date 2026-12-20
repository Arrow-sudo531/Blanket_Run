package com.warmmesh.service;

import com.warmmesh.dto.AuditEventResponse;
import com.warmmesh.dto.Page;
import com.warmmesh.model.AuditEvent;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.ShelterRepository;

public final class AuditService {

    private final AuditRepository audit;
    private final ShelterAccess access;

    public AuditService(AuditRepository audit, ShelterRepository shelters) {
        this.audit = audit;
        this.access = new ShelterAccess(shelters);
    }

    /** Events about one shelter and its requests. */
    public Page<AuditEventResponse> listForShelter(
            UserProfile actor, AuditRepository.Filter filter, int limit, String cursor) {
        access.require(actor, filter.shelterId());
        return list(actor, filter, limit, cursor);
    }

    public Page<AuditEventResponse> list(
            UserProfile actor, AuditRepository.Filter filter, int limit, String cursor) {
        Page<AuditEvent> page = audit.page(actor.organizationId(), filter, limit, cursor);
        return new Page<>(page.items().stream().map(AuditEventResponse::of).toList(), page.nextCursor());
    }
}
