package com.warmmesh.dto;

import com.warmmesh.model.UserProfile;

/** @param shelterId null when the account is not linked to a shelter */
public record ShelterManagerResponse(String userId, String name, String email, String shelterId) {

    public static ShelterManagerResponse of(UserProfile user) {
        return new ShelterManagerResponse(user.userId(), user.name(), user.email(), user.shelterId());
    }
}
