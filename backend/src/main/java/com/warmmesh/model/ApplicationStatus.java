package com.warmmesh.model;

/** Only an administrator's decision leads out of PENDING; a rejected application can be submitted again. */
public enum ApplicationStatus {
    PENDING,
    APPROVED,
    REJECTED
}
