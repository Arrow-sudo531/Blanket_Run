package com.warmmesh.service;

import com.warmmesh.exception.ApiException;
import com.warmmesh.model.Shelter;
import com.warmmesh.model.UserProfile;
import com.warmmesh.repository.ShelterRepository;

import java.util.Objects;

/**
 * Decides which shelters a user may touch: administrators, all of their organization's; shelter
 * managers, only the one named in their own profile. Shelter IDs sent by clients are checked here.
 */
final class ShelterAccess {

    private final ShelterRepository shelters;

    ShelterAccess(ShelterRepository shelters) {
        this.shelters = shelters;
    }

    /** The only shelter the user may see, or null when they may see all of the organization's. */
    static String onlyShelter(UserProfile user) {
        return switch (user.role()) {
            case ADMIN -> null;
            case SHELTER -> {
                if (user.shelterId() == null) {
                    throw ApiException.forbidden("NO_SHELTER_ASSIGNED",
                            "Your account is not linked to a shelter yet. Contact an administrator.");
                }
                yield user.shelterId();
            }
            default -> throw ApiException.forbidden("FORBIDDEN", "You do not have permission to do this.");
        };
    }

    /** The shelter, or a 404 that does not reveal whether a shelter out of reach exists. */
    Shelter require(UserProfile user, String shelterId) {
        String only = onlyShelter(user);
        Shelter shelter = only == null || only.equals(shelterId)
                ? shelters.find(user.organizationId(), shelterId) : null;
        if (shelter == null) {
            throw ApiException.notFound("Shelter not found.");
        }
        return shelter;
    }

    static boolean mayUse(UserProfile user, String shelterId) {
        String only = onlyShelter(user);
        return only == null || Objects.equals(only, shelterId);
    }
}
