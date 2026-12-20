package com.warmmesh.model;

/**
 * Server-side profile. Role, organization and shelter are read from here, never from the client.
 *
 * @param shelterId the shelter a SHELTER user manages; null for other roles
 */
public record UserProfile(
        String userId,
        String name,
        String email,
        Role role,
        String organizationId,
        String shelterId,
        String createdAt) {
}
