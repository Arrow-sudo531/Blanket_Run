package com.warmmesh.service;

import com.warmmesh.dto.LinkManagerRequest;
import com.warmmesh.dto.Page;
import com.warmmesh.dto.ShelterManagerResponse;
import com.warmmesh.exception.ApiException;
import com.warmmesh.model.AuditAction;
import com.warmmesh.model.EntityType;
import com.warmmesh.model.Role;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.AuditRepository;
import com.warmmesh.repository.DynamoGateway;
import com.warmmesh.repository.ShelterRepository;
import com.warmmesh.repository.UserRepository;
import com.warmmesh.util.Ids;
import com.warmmesh.util.Timestamps;
import software.amazon.awssdk.services.dynamodb.model.TransactWriteItem;
import software.amazon.awssdk.services.dynamodb.model.TransactionCanceledException;

import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/** Lets administrators decide which shelter a manager's account works with. */
public final class ShelterManagerService {

    private final DynamoGateway gateway;
    private final UserRepository users;
    private final ShelterRepository shelters;
    private final AuditRepository audit;
    private final Clock clock;
    private final ShelterAccess access;

    public ShelterManagerService(DynamoGateway gateway, UserRepository users, ShelterRepository shelters,
                                 AuditRepository audit, Clock clock) {
        this.gateway = gateway;
        this.users = users;
        this.shelters = shelters;
        this.audit = audit;
        this.clock = clock;
        this.access = new ShelterAccess(shelters);
    }

    public Page<ShelterManagerResponse> list(UserProfile actor) {
        return new Page<>(users.managers(actor.organizationId()).stream()
                .sorted(Comparator.comparing(UserProfile::name)).map(ShelterManagerResponse::of).toList(), null);
    }

    /**
     * Takes effect with the manager's next request, because their profile is read for each one.
     * Moving an account takes two steps, so that nobody loses access to a shelter unnoticed.
     */
    public ShelterManagerResponse link(Caller caller, String userId, LinkManagerRequest request) {
        String organizationId = caller.user().organizationId();
        if (request.shelterId() == null) {
            throw ApiException.validation(
                    Map.of("shelterId", "Choose a shelter, or send an empty value to remove the link."));
        }
        UserProfile manager = users.find(userId);
        if (manager == null || !manager.organizationId().equals(organizationId) || manager.role() != Role.SHELTER) {
            throw ApiException.notFound("Shelter manager not found.");
        }
        String shelterId = request.shelterId().isBlank() ? null : request.shelterId();
        Shelter shelter = shelterId == null ? null : access.require(caller.user(), shelterId);
        if (shelterId == null ? manager.shelterId() == null : shelterId.equals(manager.shelterId())) {
            return ShelterManagerResponse.of(manager);
        }
        if (shelterId != null && manager.shelterId() != null) {
            throw ApiException.conflict("MANAGER_ALREADY_LINKED",
                    "This account is linked to another shelter. Remove that link first.");
        }
        if (shelter == null) {
            shelter = shelters.find(organizationId, manager.shelterId());
        }
        List<TransactWriteItem> writes = new ArrayList<>(List.of(users.link(manager, shelterId)));
        // Null only if an operator linked the account to a shelter that does not exist.
        if (shelter != null) {
            writes.add(audit.append(caller.event(Ids.random("EVT"), EntityType.SHELTER, shelter.shelterId(),
                    shelterId == null ? AuditAction.SHELTER_MANAGER_UNLINKED : AuditAction.SHELTER_MANAGER_LINKED,
                    shelter, Map.of("managerUserId", userId), Timestamps.now(clock)), null));
        }
        try {
            gateway.transact(writes);
        } catch (TransactionCanceledException e) {
            throw DynamoGateway.conditionFailed(e, 0) ? Changes.stale() : e;
        }
        return new ShelterManagerResponse(userId, manager.name(), manager.email(), shelterId);
    }
}
