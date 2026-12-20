package com.warmmesh.service;

import com.warmmesh.model.Role;

/** The sign-in accounts, which exist before a person has any access to WarmMesh. */
public interface AccountDirectory {

    record Account(String userId, String name, String email) {
    }

    Account find(String userId);

    /** The account with this confirmed email address, or null. */
    Account findByEmail(String email);

    /** Adds the account to the group of a role. Repeating it changes nothing. */
    void grant(String userId, Role role);
}
